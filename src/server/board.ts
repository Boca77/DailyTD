// The friends board: groups of players who compare the day's scores. Nobody signs in; a group is
// known by its code and a player by a secret their browser made up. A score is never taken at
// its word: the player's moves are played again here, and that result counts.
import { createHash } from 'node:crypto';
import { DEFENDERS } from '../game/config';
import { dailyOf, isWeek, weekKey } from '../game/daily';
import type { Move } from '../game/game';
import { POWERS } from '../game/powers';
import { replay } from '../game/replay';
import { stageOf } from '../game/stage';
import { CODE, NAME_MAX, type BoardView, type Entry } from '../friends/shape';

type Group = { members: Record<string, { name: string; seen: string }>; days: Record<string, Record<string, Entry>> };
/** Where groups are kept. `put` fails (false) if someone else wrote in the meantime. */
export type Store = {
  get(key: string): Promise<{ group: Group; tag: string } | null>;
  put(key: string, group: Group, tag: string | null): Promise<boolean>;
};

export const KEEP_DAYS = 7;
const MOST_MEMBERS = 40, IDLE_DAYS = 45, MOST_MOVES = 1000, MOST_BYTES = 50000, KEEP_WEEKS = 14;

class Refused extends Error { constructor(readonly status: number, message: string) { super(message); } }
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

const dayAt = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const daysBefore = (day: string, n: number) => dayAt(Date.parse(day + 'T00:00:00Z') - n * 86400000);

function view(g: Group): BoardView {
  return { days: g.days, members: Object.entries(g.members).map(([id, m]) => ({ id, name: m.name })) };
}

/** Moves exactly as a game writes them down; anything else is refused before it reaches the rules. */
function readMoves(v: unknown): Move[] {
  const bad = () => new Refused(400, 'These moves cannot be read');
  if (!Array.isArray(v) || v.length > MOST_MOVES) throw bad();
  const num = (x: unknown, most = 5000) => Number.isInteger(x) && (x as number) >= -most && (x as number) <= most;
  for (const m of v) {
    if (!Array.isArray(m) || m.length > 4 || !num(m[0], 1e6)) throw bad();
    const [, act, a, b] = m;
    const fine = act === 'wave' ? m.length === 2
      : act === 'place' ? num(a, 99) && a >= 0 && typeof b === 'string' && Object.hasOwn(DEFENDERS, b)
      : act === 'train' ? num(a, 99) && a >= 0 && (b === 0 || b === 1)
      : act === 'sell' ? num(a, 99) && a >= 0
      : act === 'mark' ? num(a, 1e6) && a > 0 && m.length === 3
      : act === 'card' ? typeof a === 'string' && a.length < 40
      : act === 'pick' ? typeof a === 'string' && Object.hasOwn(POWERS, a)
      : act === 'oil' || act === 'power' ? num(a) && num(b) : false;
    if (!fine) throw bad();
  }
  return v as Move[];
}

/** Letters of any language, but nothing invisible. */
function readName(v: unknown): string {
  const name = typeof v === 'string' ? [...v.normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('') : '';
  if (!name) throw new Refused(400, 'Please enter a name');
  return name;
}

async function change(store: Store, code: string, edit: (g: Group | null) => Group): Promise<Group> {
  for (let go = 0; go < 6; go++) {
    const was = await store.get(code), next = edit(was ? structuredClone(was.group) : null);
    if (await store.put(code, next, was?.tag ?? null)) return next;
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 120 * (go + 1)));
  }
  throw new Refused(503, 'The board is busy. Please try again');
}

/** Forget old days and people who have not played for a long time. */
function tidy(g: Group, today: string): Group {
  for (const day of Object.keys(g.days)) if (isWeek(day) ? day < weekKey(daysBefore(today, KEEP_WEEKS)) : day < daysBefore(today, KEEP_DAYS)) delete g.days[day];
  for (const [id, m] of Object.entries(g.members)) if (m.seen < daysBefore(today, IDLE_DAYS)) delete g.members[id];
  return g;
}

export async function board(req: Request, store: Store, now = Date.now()): Promise<Response> {
  try {
    const today = dayAt(now);
    if (req.method === 'GET') {
      const code = new URL(req.url).searchParams.get('group') ?? '';
      if (!CODE.test(code)) throw new Refused(400, 'That is not a group code');
      const got = await store.get(code);
      if (!got) throw new Refused(404, 'There is no group with this code');
      return json(200, view(got.group));
    }
    if (req.method !== 'POST') throw new Refused(405, 'Not allowed');
    const text = await req.text();
    if (text.length > MOST_BYTES) throw new Refused(413, 'Too much');
    let q: Record<string, unknown>;
    try { q = JSON.parse(text) as Record<string, unknown>; } catch { throw new Refused(400, 'Cannot be read'); }
    if (!q || typeof q !== 'object') throw new Refused(400, 'Cannot be read');
    const code = String(q.group ?? '');
    if (!CODE.test(code)) throw new Refused(400, 'That is not a group code');
    if (typeof q.id !== 'string' || !/^[\w-]{20,60}$/.test(q.id)) throw new Refused(400, 'Unknown player');
    const me = createHash('sha256').update(`daily-keep:${q.id}`).digest('hex').slice(0, 16);

    if (q.do === 'leave') {
      const g = await change(store, code, (g) => {
        if (!g) throw new Refused(404, 'There is no group with this code');
        delete g.members[me];
        for (const d of Object.values(g.days)) delete d[me];
        return g;
      });
      return json(200, { me, ...view(g) });
    }

    const name = readName(q.name);
    const enter = (g: Group) => {
      if (!g.members[me] && Object.keys(g.members).length >= MOST_MEMBERS) throw new Refused(409, 'This group is full');
      g.members[me] = { name, seen: today };
    };
    if (q.do === 'join') {
      const g = await change(store, code, (g) => {
        if (!g && !q.create) throw new Refused(404, 'There is no group with this code');
        if (g && q.create && !g.members[me]) throw new Refused(409, 'This code is taken');
        const it = tidy(g ?? { members: {}, days: {} }, today);
        enter(it);
        return it;
      });
      return json(200, { me, ...view(g) });
    }
    if (q.do === 'score') {
      const day = String(q.day ?? '');
      // somewhere on earth it is this day right now
      const near = [dayAt(now - 86400000), today, dayAt(now + 86400000)];
      if (![...near, ...near.map(weekKey)].includes(day)) throw new Refused(400, 'This siege is over');
      const moves = readMoves(q.moves), before = await store.get(code);
      if (!before) throw new Refused(404, 'There is no group with this code');
      const r = replay(stageOf(dailyOf(day)), moves, q.heroic === true && !isWeek(day));
      if (!r) throw new Refused(422, 'This siege could not be checked');
      const entry: Entry = { name, score: r.score, wave: r.wave, won: r.won, hp: r.hp, heroic: r.heroic };
      const g = await change(store, code, (g) => {
        if (!g) throw new Refused(404, 'There is no group with this code');
        tidy(g, today); // someone long away comes back in by playing
        enter(g);
        const list = (g.days[day] ??= {});
        if (!list[me] || list[me].score < entry.score) list[me] = entry; else list[me].name = name;
        return g;
      });
      return json(200, { me, ...view(g) });
    }
    throw new Refused(400, 'Cannot be read');
  } catch (e) {
    if (e instanceof Refused) return json(e.status, { error: e.message });
    console.error(e);
    return json(500, { error: 'Something went wrong' });
  }
}

/** Keeps groups only as long as the program runs; for developing. */
export function memoryStore(): Store {
  const all = new Map<string, { text: string; tag: string }>();
  let n = 0;
  return {
    async get(k) { const v = all.get(k); return v ? { group: JSON.parse(v.text) as Group, tag: v.tag } : null; },
    async put(k, g, tag) { if ((all.get(k)?.tag ?? null) !== tag) return false; all.set(k, { text: JSON.stringify(g), tag: String(++n) }); return true; },
  };
}

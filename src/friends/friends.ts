// The player's side of the friends board. Nothing is sent before the player joins a group.
import type { Move, Result } from '../game/game';
import { dayAfter, isWeek, localDateKey, weekKey } from '../game/daily';
import { CODE, CODE_SIGNS, type BoardView } from './shape';

const API = '/api/board', GROUP = 'dailykeep:v1:group', RUN = 'dailykeep:v1:run';
export type Membership = { code: string; name: string; /** secret; only the server sees it */ id: string; /** how the board calls this player */ me: string };
/** Best siege of a day or a week's challenge with every move, so it can still be sent after joining a group. */
type Run = { day: string; score: number; heroic: boolean; moves: Move[]; sent?: string };

const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') as T | null; } catch { return null; } };
const write = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or disabled */ } };

/** The day and the week each keep their best. */
const slot = (key: string) => (isWeek(key) ? `${RUN}:week` : RUN), SLOTS = [RUN, `${RUN}:week`];

export const membership = (): Membership | null => read<Membership>(GROUP);

/** The code in an invitation link (?group=ABC123). */
export function invitedTo(): string | null {
  const c = (new URLSearchParams(window.location.search).get('group') ?? '').toUpperCase();
  return CODE.test(c) ? c : null;
}
export const inviteLink = (code: string): string => `${window.location.origin}${window.location.pathname}?group=${code}`;

async function ask(body: object | null, code = ''): Promise<BoardView & { me?: string }> {
  let res: Response;
  try {
    res = await fetch(body ? API : `${API}?group=${code}`, { signal: AbortSignal.timeout(15000), ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  } catch { throw new Error('The board cannot be reached right now'); }
  // a site without the board answers with a web page
  if (!res.headers.get('content-type')?.includes('json')) throw new Error(res.status === 429 ? 'Too many tries. Wait a minute' : 'The board cannot be reached right now');
  const v = (await res.json()) as BoardView & { me?: string; error?: string };
  if (!res.ok) throw new Error(v.error ?? 'Something went wrong');
  return v;
}

const secret = () => (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''));

/** Join the group with this code, or start a new one. */
export async function join(name: string, code: string | null): Promise<BoardView> {
  const id = secret(), to = code ?? Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => CODE_SIGNS[b % CODE_SIGNS.length]).join('');
  const got = await ask({ do: 'join', group: to, id, name, create: !code });
  write(GROUP, { code: to, name: name.trim(), id, me: got.me! } satisfies Membership);
  return (await sendRun()) ?? got;
}

export async function leave(): Promise<void> {
  const m = membership();
  if (!m) return;
  await ask({ do: 'leave', group: m.code, id: m.id });
  write(GROUP, null);
  for (const s of SLOTS) { const run = read<Run>(s); if (run) write(s, { ...run, sent: undefined }); }
}

export const look = (code: string): Promise<BoardView> => ask(null, code);

/** Remember the best siege of this day or week. */
export function keepRun(day: string, r: Result, moves: Move[]): void {
  const was = read<Run>(slot(day));
  if (was?.day !== day || r.score > was.score) write(slot(day), { day, score: r.score, heroic: r.heroic, moves } satisfies Run);
}

/** Send the best sieges of the day and the week, if there is a group and it does not have them yet. */
export async function sendRun(): Promise<BoardView | null> {
  const m = membership(), yesterday = dayAfter(localDateKey(), -1);
  if (!m) return null;
  let view: BoardView | null = null;
  for (const s of SLOTS) {
    const run = read<Run>(s);
    if (!run || run.day < (isWeek(run.day) ? weekKey(yesterday) : yesterday) || run.sent === m.code) continue;
    view = await ask({ do: 'score', group: m.code, id: m.id, name: m.name, day: run.day, heroic: run.heroic, moves: run.moves });
    const now = read<Run>(s);
    if (now && now.day === run.day && now.score === run.score) write(s, { ...now, sent: m.code });
  }
  return view;
}

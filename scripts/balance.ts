// Win rates over many daily sieges, played by bots of different skill.
// Usage: npm run balance [days] [tries per day] [only rows starting with, e.g. careful,expert]      Target: "careful" wins about half.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { rng } from '../src/art/pixel';
import { DEFENDERS, ENEMIES, HEROIC, PLATE_ARMOR, WAVE_COUNT, type DefLevel, type DefType, type Level } from '../src/game/config';
import { Game } from '../src/game/game';
import { POWERS, POWER_IDS, type PowerId } from '../src/game/powers';
import type { Boon } from '../src/game/boons';
import { LAUNCH_DATE, seedFromKey } from '../src/game/daily';
import { CASTLES, FEATURES, PLACES, SEATS, SHAPES, dailyStage, findTwist, withParts, type Feature, type Place, type Shape, type Stage } from '../src/game/stage';
import { PLAIN, TWISTS, WEEKLY } from '../src/game/twists';

/** `basic`: never buys a mastery nor marks anyone. `heroic`: plays the heroic siege. `cards`: picks rewards by worth, else at random. `slip`: how far a bot misjudges a purchase. `only`: heroes it uses. `blind`: places at random, ignores the wave. `dragon: false`: never prepares for it. */
type Bot = { slip: number; oil: boolean; only?: DefType[]; blind?: boolean; dragon?: boolean; cards?: 'random' | 'gold'; heroic?: boolean; basic?: boolean };
const BOTS: Record<string, Bot> = {
  expert: { slip: 0.05, oil: true },
  careful: { slip: 0.6, oil: true },
  'careful, no oil': { slip: 0.6, oil: false },
  casual: { slip: 1.6, oil: true },
  'archers only': { slip: 0.1, oil: true, only: ['archer'] },
  'mages only': { slip: 0.1, oil: true, only: ['mage'] },
  'no ice': { slip: 0.1, oil: true, only: ['archer', 'mage'] },
  'no mage': { slip: 0.1, oil: true, only: ['archer', 'icewizard'] },
  'forgets dragon': { slip: 0.1, oil: true, dragon: false },
  'no knight': { slip: 0.6, oil: true, only: ['archer', 'mage', 'icewizard'] },
  'random cards': { slip: 0.6, oil: true, cards: 'random' },
  'only gold cards': { slip: 0.6, oil: true, cards: 'gold' },
  'no masters': { slip: 0.6, oil: true, basic: true },
  'expert, heroic': { slip: 0.05, oil: true, heroic: true },
  'careful, heroic': { slip: 0.6, oil: true, heroic: true },
  random: { slip: 0, oil: false, blind: true },
};

/** The day's stage, with one part of it swapped: a road shape, a place, a feature, a castle or a twist. */
function swapped(s: Stage, part?: string): Stage {
  if (!part || part in POWERS || part === 'no power') return s;
  if (part in SHAPES) return withParts(s, { shape: part as Shape });
  if (part in PLACES) return withParts(s, { place: part as Place });
  if (part in FEATURES) return withParts(s, { feature: part as Feature });
  if (part in CASTLES) { const seats = SEATS.filter((q) => q.size === part); return withParts(s, { seat: seats[s.seed % seats.length] }); }
  return withParts(s, { twist: findTwist(part)! });
}

function play(siege: number, bot: Bot, roll: number, forced?: string) {
  const day = new Date(`${LAUNCH_DATE}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + siege - 1);
  const stage = swapped(dailyStage(siege, seedFromKey(day.toISOString().slice(0, 10))), forced), { twist } = stage, g = new Game(stage), r = rng(siege * 1000 + roll);
  g.startAttempt(bot.heroic);
  // each day another power, unless one is asked for
  const power = forced === 'no power' || bot.blind ? null : forced && forced in POWERS ? (forced as PowerId) : POWER_IDS[siege % 3];
  if (power) g.pickPower(power);
  const types = (bot.only ?? (Object.keys(DEFENDERS) as DefType[])).filter((t) => g.allows(t));
  const step = 6, road = g.layout.path.filter((_, i) => i % step === 0), lanes = g.layout.lanes.map((l) => l.path.filter((_, i) => i % step === 0)), { flyFrom: f, gate } = g.layout;
  const line = Array.from({ length: 80 }, (_, k) => ({ x: f.x + ((gate.x - f.x) * k) / 80, y: f.y + ((gate.y - f.y) * k) / 80 }));
  const flyStep = Math.hypot(gate.x - f.x, gate.y - f.y) / 80;
  const known = new Map<string, { x: number; y: number }[]>();
  const ids = new Map<unknown, number>([[line, -1], ...lanes.map((l, i) => [l, i] as const)]);
  const reach = (pts: { x: number; y: number }[], s: { x: number; y: number }, range: number) => {
    const key = `${ids.get(pts)}:${s.x},${s.y},${range}`;
    let got = known.get(key);
    if (!got) known.set(key, (got = pts.filter((p) => Math.hypot(p.x - s.x, p.y - s.y) < range)));
    return got;
  };

  /** What holding enemies at a post is worth: the time everyone in reach gets to shoot at them, plus his own blows. */
  const holdWorth = (lv: DefLevel, spot: { x: number; y: number }): number => {
    const post = g.postOf(spot), near = g.defenders.filter((d) => d.type !== 'knight' && Math.hypot(d.x - post.x, d.y - post.y) < g.stats(d).range);
    const guns = near.reduce((a, d) => a + ((g.stats(d).dmg * 1000) / g.stats(d).cooldown) * (g.stats(d).splash ? 1.6 : 1), 0), second = g.defenders.some((d) => d.type === 'knight' && (d.post.x !== post.x || d.post.y !== post.y));
    let v = 0;
    for (let w = g.wave; w < Math.min(g.waveCount, g.wave + 2); w++) {
      const walkers = g.waves[w].spawns.filter((s) => !ENEMIES[s.type].flying), melee = walkers.reduce((a, s) => a + ENEMIES[s.type].melee, 0) / Math.max(1, walkers.length);
      const holds = Math.min(3, 1 + walkers.length / 12), time = Math.min(10, lv.hp! / (melee * Math.min(lv.block!, walkers.length))) * holds;
      v += time * (guns * 0.55 + ((lv.dmg * 1000) / lv.cooldown) * 0.8 * (lv.sweep ? 2 : 1) * (lv.execute ? 1.3 : 1)) * (lv.restMs ? 1.25 : 1);
    }
    return v * (second ? 0.8 : 8); // one good knight pays off early, more of them take spots from the shooters
  };

  /** Rough damage a hero deals to the next two waves (and the dragon as it nears), per walk past it. */
  const worth = (type: DefType, lv: DefLevel, spot: { x: number; y: number }): number => {
    let v = 0;
    if (type === 'knight') return holdWorth(lv, spot);
    const covers = lanes.map((l) => reach(l, spot, lv.range));
    const slowed = (p: { x: number; y: number }) => g.defenders.some((d) => d.type === 'icewizard' && Math.hypot(d.x - p.x, d.y - p.y) < g.stats(d).range);
    const shots = (lv.heavy ? 1 + 2 / lv.heavy : 1) * (lv.burst ? 1.15 : 1), ice = 1 + ((lv.brittle ?? 1) - 1) * 0.6 + (lv.deepEvery ? 0.45 : 0);
    const free = covers.map((c) => 1 - 0.6 * (c.filter(slowed).length / Math.max(1, c.length)));
    const guns = g.defenders.reduce((a, d) => a + (d.type === 'icewizard' ? 0 : (g.stats(d).dmg * 1000) / g.stats(d).cooldown), 0);
    for (let w = g.wave; w < Math.min(g.waveCount, g.wave + 2); w++) {
      const crowd = Math.min(2.4, 1 + g.waves[w].spawns.length / 22);
      for (const [n, s] of g.waves[w].spawns.entries()) {
        const e = ENEMIES[s.type];
        if (e.flying) continue;
        const lane = g.laneOf(w, n, s.type), len = covers[lane].length * step;
        const armor = DEFENDERS[type].magic ? 0 : (s.trait === 'plate' ? PLATE_ARMOR : e.armor) * (1 - (lv.pierce ?? 0));
        const near = lv.splash ? 1 + (crowd - 1) * (lv.splash / 20) : 1;
        const hit = (Math.min(e.hp, Math.max(0.4, lv.dmg - armor)) * near + (lv.burn ?? 0) * ((lv.burnMs ?? 0) / 1000) * crowd * 0.5) * Math.min(lv.arrows ?? 1, 1 + g.waves[w].spawns.length / 8) * shots;
        const time = len / e.speed;
        let gain = (hit * 1000 * time) / lv.cooldown;
        if (DEFENDERS[type].magic && s.trait === 'plate') gain += 14; // opens it up for the others
        if (lv.slow && s.trait !== 'calm') gain += guns * time * 0.16 * (lv.slow / (1 - lv.slow)) * (lv.splash ? 1.5 : 1) * (lv.freezeMs ? 1.2 : 1) * ice * free[lane];
        if (lv.curseMs) gain += guns * time * 0.12;
        // goblins matter less than what breaks through
        v += gain * (s.type === 'goblin' ? 0.7 : 1);
      }
    }
    return v;
  };
  /** Damage a hero does to one dragon flying past. */
  const airWorth = (type: DefType, lv: DefLevel, spot: { x: number; y: number }): number =>
    DEFENDERS[type].hitsAir ? (Math.max(0.4, lv.dmg - ENEMIES.dragon.armor * (1 - (lv.pierce ?? 0))) * (lv.arrows ? 1 + (lv.arrows - 1) : 1) * (lv.heavy ? 1 + 2 / lv.heavy : 1) * 1000 * reach(line, spot, lv.range).length * flyStep) / ENEMIES.dragon.speed / lv.cooldown : 0;
  // the dragon is known from the start: be ready for it step by step from the fifth wave on
  const dragonNeed = ENEMIES.dragon.hp * (twist.dragons ?? 1) * (twist.dragonHp ?? 1) * 1.45;
  const soonDragon = () => { // where dragons come all the time, the next one counts
    if (!twist.dragonsEvery) return 0;
    const w = Math.ceil((g.wave + 1) / twist.dragonsEvery) * twist.dragonsEvery;
    return dragonNeed * Math.min(1, (w / WAVE_COUNT) ** 2) * (w - g.wave > 2 ? 0.5 : 1);
  };
  const airShort = () => Math.max(soonDragon(), dragonNeed * Math.min(1, Math.max(0, (g.wave - 3) / 6))) - g.defenders.reduce((a, d) => a + airWorth(d.type, g.stats(d), d), 0);
  const buy = () => {
    for (let guard = 0; guard < 60; guard++) {
      const free = g.room > 0 ? g.layout.spots.map((_, i) => i).filter((i) => !g.defenderAt(i)) : [];
      const deals: { score: number; cost: number; go: () => void }[] = [];
      const value = !bot.blind && bot.dragon !== false && types.some((t) => DEFENDERS[t].hitsAir) && airShort() > 0 ? airWorth : worth;
      const luck = () => Math.exp((r() - 0.5) * 2 * bot.slip);
      for (const i of free) for (const t of types) { const cost = g.heroCost(t); deals.push({ cost, score: bot.blind ? r() : (value(t, g.statsAt(t, 0, 0, i), g.layout.spots[i]) / cost) * luck(), go: () => g.place(i, t) }); }
      for (const d of g.defenders) {
        if (d.leaves) continue;
        const cost = g.upgradeCost(d);
        if (cost === null || (d.level > 1 && (bot.basic || !g.masteryOpen || cost > g.gold))) continue; // nobody stands still to save up for a mastery
        const now = value(d.type, g.stats(d), d);
        for (const p of d.level === 1 ? ([0, 1] as const) : ([0] as const)) deals.push({ cost, score: bot.blind ? r() : ((value(d.type, g.statsAt(d.type, (d.level + 1) as Level, d.level > 1 ? d.path : p, d.spot), d) - now) / cost) * luck(), go: () => g.upgrade(d.spot, p) });
      }
      const best = deals.sort((a, b) => b.score - a.score)[0];
      if (!best || best.cost > g.gold) return; // saves up for what it wants most
      best.go();
    }
  };
  /** Rough worth of a reward card in gold, for the heroes on the field and the waves to come. */
  const cardWorth = (b: Boon): number => {
    const left = g.waveCount - g.wave, spent = (t: DefType) => g.defenders.filter((d) => d.type === t).reduce((a, d) => a + d.invested, 0), all = g.defenders.reduce((a, d) => a + d.invested, 0), soon = 1 + left * 0.06;
    let v = (b.gold ?? 0) + (b.hearts ?? 0) * (g.hp < 10 ? 25 : 9) - (b.more ?? 0) * 180 * (g.wave / 4);
    for (const t of Object.keys(DEFENDERS) as DefType[]) v += spent(t) * ((b.dmg?.[t] ?? 1) - 1 + 1 / (b.cooldown?.[t] ?? 1) - 1) * soon;
    v += spent('knight') * ((b.knightHp ?? 1) - 1) * 0.6 * soon + spent('icewizard') * ((b.slowMs ?? 1) - 1) * 0.6 * soon + all * ((b.range ?? 1) - 1) * 1.6 * soon + spent('archer') * (b.pierce ?? 0) * 0.6 * soon;
    v += g.defenders.filter((d) => g.layout.high[d.spot] && d.type !== 'knight').reduce((a, d) => a + d.invested, 0) * ((b.highDmg ?? 1) - 1) * soon + spent('archer') * ((b.dragonDmg ?? 1) - 1) * (left < 5 ? 1 : 0.6);
    v += (bot.oil ? 60 : 0) * ((1 - (b.oilEvery ?? 1)) * 3 + ((b.oilRadius ?? 1) - 1) * 2.5) + (b.guard ?? 0) * left * 8 + all * (1 - (b.walk ?? 1)) * 1.4 * soon + (b.bounty ?? 0) * left * 14 + (1 - (b.trainCost ?? 1)) * left * 70;
    return v;
  };
  const lost = Array<number>(WAVE_COUNT + HEROIC.waves).fill(0);
  const cards: string[] = [];
  let hp = g.hp, tick = 0, wave = 0;
  while (g.phase === 'build' || g.phase === 'wave') {
    if (g.phase === 'build') {
      if (g.offer) {
        const of = g.offer, pick = bot.blind || bot.cards === 'random' ? of[Math.floor(r() * 3)] : bot.cards === 'gold' ? of[2] : [...of].map((b) => ({ b, v: cardWorth(b) * Math.exp((r() - 0.5) * bot.slip) })).sort((a, b) => b.v - a.v)[0].b;
        cards.push(pick.id); g.choose(pick.id);
      }
      buy(); wave = g.wave; g.startWave(); }
    g.update(60);
    lost[wave] += Math.max(0, hp - g.hp); hp = g.hp;
    if (g.phase !== 'wave' || ++tick % 25) continue;
    if (tick % 100 === 0) buy();
    // healers first, whoever is about to get through before them
    if (!bot.basic && !bot.blind && bot.slip < 1 && !g.focus) { const s = g.enemies.find((e) => e.trait === 'shaman' && e.s > 40); if (s) g.mark(s.id); }
    if (bot.oil && g.oilCd <= 0) { // where it catches the most, once it catches enough
      let at = null as { x: number; y: number } | null, most = g.enemies.some((e) => !e.flying && g.left(e) < 140) ? 8 : 45;
      for (const p of road) { const v = g.enemies.filter((e) => !e.flying && Math.hypot(e.x - p.x, e.y - p.y) < 28).reduce((a, e) => a + Math.min(e.hp, 25), 0); if (v > most) { most = v; at = p; } }
      if (at) g.pourOil(at.x, at.y);
    }
    // the great power waits for a crowd that is dangerous, or for the last moment
    if (g.powerReady && tick % 50 === 0) {
      const near = g.enemies.filter((e) => g.left(e) < 170).reduce((a, e) => a + ENEMIES[e.type].damage, 0), late = g.wave % 5 === 4 || g.wave >= g.waveCount - 1;
      let at = road[0], most = 0;
      for (const p of road) { const v = g.enemies.filter((e) => Math.hypot(e.x - p.x, e.y - p.y) < 42).reduce((a, e) => a + Math.min(e.hp, 40), 0); if (v > most) { most = v; at = p; } }
      if (near >= Math.min(g.hp, 8) || (late && most > 150)) g.usePower(at.x, at.y);
    }
  }
  return { won: g.result!.won, hp: g.result!.hp, wave: g.result!.wave, lost, twist: twist.id, cards, heroes: g.defenders.map((d) => `${d.type}${d.level > 1 ? `/${DEFENDERS[d.type].paths[d.path].name}${d.level > 2 ? '*' : ''}` : ''}`) };
}

const self = fileURLToPath(import.meta.url), args = process.argv.slice(2);
if (args[0] === '--part') {
  const [, name, from, to, tries] = args, [bot, twist] = name.split('@'), out = [];
  for (let s = +from; s < +to; s++) for (let k = 0; k < +tries; k++) out.push(play(s, BOTS[bot], k, twist));
  process.stdout.write(JSON.stringify(out));
} else {
  const days = Number(args[0] ?? 24), tries = Number(args[1] ?? 1), size = Math.max(12, Math.ceil(days / 4)), FIRST = 8;
  // the last rows play every twist, road, feature, place and castle on the same days, so that they compare fairly
  const only = args[2]?.split(',');
  const ROWS = [...Object.keys(BOTS), ...[...[PLAIN, ...TWISTS, ...WEEKLY].map((t) => t.id), ...Object.keys(SHAPES), ...Object.keys(FEATURES), ...Object.keys(PLACES), ...Object.keys(CASTLES), 'no power', ...POWER_IDS].map((p) => `careful@${p}`)].filter((r) => !only || only.some((q) => r.startsWith(q)));
  const jobs = ROWS.flatMap((name) => Array.from({ length: Math.ceil(days / size) }, (_, k) => ({ name, from: FIRST + k * size, to: FIRST + Math.min(days, (k + 1) * size) })));
  const got: Record<string, ReturnType<typeof play>[]> = {};
  const next = async (): Promise<void> => {
    const j = jobs.shift();
    if (!j) return;
    const text = await new Promise<string>((ok, no) => {
      let s = '';
      const p = spawn(process.execPath, [...process.execArgv, self, '--part', j.name, String(j.from), String(j.to), String(tries)], { stdio: ['ignore', 'pipe', 'inherit'] });
      p.stdout.on('data', (d) => (s += d)).on('end', () => (s ? ok(s) : no(new Error(`${j.name} failed`))));
    });
    (got[j.name] ??= []).push(...JSON.parse(text));
    return next();
  };
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism()) }, next));
  const pct = (a: number, b: number) => `${Math.round((100 * a) / Math.max(1, b))}%`.padStart(4);
  console.log(`${days} days from siege ${FIRST}, ${tries} tries each\n${'player'.padEnd(17)}wins  hearts left  hearts lost per wave (average)`);
  for (const name of ROWS) {
    const rs = got[name], won = rs.filter((q) => q.won);
    console.log(name.replace('careful@', '  ').padEnd(17), pct(won.length, rs.length), (won.reduce((a, q) => a + q.hp, 0) / Math.max(1, won.length)).toFixed(1).padStart(8), '     ', Array.from({ length: WAVE_COUNT + (BOTS[name]?.heroic ? HEROIC.waves : 0) }, (_, w) => (rs.reduce((a, q) => a + q.lost[w], 0) / rs.length).toFixed(1).padStart(4)).join(' '));
  }
  const all = [...(got.careful ?? []), ...(got.expert ?? [])];
  if (!all.length) process.exit();
  const used: Record<string, number> = {};
  for (const q of all) for (const h of q.heroes) used[h] = (used[h] ?? 0) + 1 / all.length;
  const taken: Record<string, number> = {};
  for (const q of all) for (const h of q.cards) taken[h] = (taken[h] ?? 0) + 1 / all.length;
  console.log('\ncards taken (careful, expert):', Object.entries(taken).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', '));
  console.log('\nheroes at the end (careful, expert):', Object.entries(used).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', '));
}

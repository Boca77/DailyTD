import { rng } from '../art/pixel';
import { ENEMIES, HEROIC, TRAITS, WARLORD_WAVE, WAVE_COUNT, type EnemyType, type Look, type Trait } from './config';
import { CHOOSES, type Shape } from './stage';
import { PLAIN, type Twist } from './twists';

export type Spawn = { type: EnemyType; look: Look; trait: Trait | null; delay: number };
export type Wave = { spawns: Spawn[] };
type Walker = 'goblin' | 'orc' | 'cyclops';

/** What a wave is mostly made of, so each asks for a different defence. */
const THEMES: Record<string, Record<Walker, number>> = {
  mixed: { goblin: 1, orc: 1, cyclops: 0.5 },
  swarm: { goblin: 4, orc: 0.6, cyclops: 0.1 },
  march: { goblin: 0.5, orc: 2.4, cyclops: 0.2 },
  giants: { goblin: 0.8, orc: 0.4, cyclops: 1.6 },
};
/** Strength of a wave, in enemy costs. */
const budgetOf = (w: number) => 17 + w * 12.5 + w * w * 3.2;

/** Seeded wave list. Each wave spends a growing budget on enemies. The last few belong to the heroic siege. */
export function generateWaves(seed: number, twist: Twist = PLAIN): Wave[] {
  let r = rng(seed ^ 0x9e3779b9);
  const waves: Wave[] = [];
  let last = '';
  for (let w = 1; w <= WAVE_COUNT + HEROIC.waves; w++) {
    if (w === WAVE_COUNT + 1) r = rng(seed ^ 0x51ab3c77);
    const finale = w === WAVE_COUNT || w === WAVE_COUNT + HEROIC.waves;
    let budget = budgetOf(w) * (twist.budget ?? 1);
    if (finale) budget *= 0.6; // the dragon is the main threat
    if (w === WARLORD_WAVE) budget *= 0.7;
    const names = Object.keys(THEMES).filter((n) => n !== last && (n !== 'giants' || w >= 6));
    const theme = w < 3 ? 'mixed' : w === WARLORD_WAVE ? 'march' : names[Math.floor(r() * names.length)];
    last = theme;
    const pool = (['goblin', 'orc', 'cyclops'] as const).filter((t) => w >= { goblin: 1, orc: 2, cyclops: 4 }[t]);
    const list: Omit<Spawn, 'delay'>[] = [];
    const add = (type: Walker, trait: Trait | null) => {
      const plain: Look[] = type === 'goblin' ? [0, 2] : type === 'orc' ? [0] : [0, 1];
      list.push({ type, trait, look: trait ? TRAITS[trait].look : plain[Math.floor(r() * plain.length)] });
      budget -= trait ? TRAITS[trait].cost : ENEMIES[type].cost;
    };
    // a new trait always shows itself in its first wave, where the preview explains it
    for (const [k, s] of Object.entries(TRAITS)) if (s.from === w) add(s.type as Walker, k as Trait);
    while (budget >= ENEMIES.goblin.cost) {
      const can = pool.filter((t) => ENEMIES[t].cost <= budget), weight = (t: Walker) => THEMES[theme][t] * (twist.share?.[t] ?? 1);
      let x = r() * can.reduce((a, t) => a + weight(t), 0);
      const type = can.find((t) => (x -= weight(t)) < 0) ?? can[0];
      let trait: Trait | null = null, roll = r();
      for (const [k, s] of Object.entries(TRAITS)) {
        if (s.type !== type || w < s.from || s.cost > budget) continue;
        const share = (k === 'plate' ? twist.plates : k === 'thief' ? twist.thieves : undefined) ?? s.share;
        if (roll < share) { trait = k as Trait; break; }
        roll -= share;
      }
      add(type, trait);
    }
    // forced ones came first: mix the order
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    const hurry = Math.max(0.6, 1 - w * 0.035);
    const spawns: Spawn[] = list.map((s) => ({ ...s, delay: hurry * (s.type === 'goblin' ? 650 + r() * 400 : s.type === 'orc' ? 1000 + r() * 500 : 1900 + r() * 600) }));
    if (w === WARLORD_WAVE || w === WAVE_COUNT + 2) spawns.splice(Math.floor(spawns.length / 3), 0, { type: 'warlord', look: 0, trait: null, delay: 1500 });
    if (twist.dragonsEvery && !finale && w % twist.dragonsEvery === 0) spawns.splice(Math.floor(spawns.length / 2), 0, { type: 'dragon', look: 0, trait: null, delay: 1500 });
    if (finale) for (let k = 0; k < (twist.dragons ?? 1); k++) spawns.splice(Math.floor((spawns.length * (k + 1)) / ((twist.dragons ?? 1) + 1)), 0, { type: 'dragon', look: 0, trait: null, delay: 2500 });
    if (spawns.length) spawns[0].delay = 400;
    waves.push({ spawns });
  }
  return waves;
}

/** Which roads each wave walks on. Where they split only for a while, every wave uses them all. */
export function planLanes(seed: number, shape: Shape, lanes: number, waves: number): number[][] {
  const r = rng(seed ^ 0x1a4e5), all = Array.from({ length: lanes }, (_, i) => i);
  let last = -1;
  return Array.from({ length: waves }, (_, w) => {
    if (lanes === 1 || shape === 'shortcut') return all;
    if (!CHOOSES.includes(shape)) return w ? all : [Math.floor(r() * lanes)]; // the first wave keeps to one arm
    const many = w < 2 ? 1 : w === WAVE_COUNT - 1 ? lanes : 1 + Math.floor(r() * r() * 1.8 * lanes);
    if (many >= lanes) { last = -1; return all; }
    const first = [...all].filter((l) => l !== last)[Math.floor(r() * (last < 0 ? lanes : lanes - 1))]; // rarely the same road twice
    last = many === 1 ? first : -1;
    return many === 1 ? [first] : all.filter((l) => l !== first);
  });
}

export type WaveGroup = { type: EnemyType; trait: Trait | null; look: Look; count: number };
/** A wave at a glance: how many of each kind, plain ones first. */
export function groupsOf(wave: Wave): WaveGroup[] {
  const out: WaveGroup[] = [];
  for (const s of wave.spawns) {
    const g = out.find((q) => q.type === s.type && q.trait === s.trait);
    if (g) g.count++; else out.push({ type: s.type, trait: s.trait, look: s.trait ? s.look : 0, count: 1 });
  }
  const rank = (g: WaveGroup) => ['goblin', 'orc', 'cyclops', 'warlord', 'dragon'].indexOf(g.type) * 10 + (g.trait ? g.look : 0);
  return out.sort((a, b) => rank(a) - rank(b));
}

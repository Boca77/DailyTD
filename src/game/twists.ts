// One extra rule a day, the same for every player. Each gives something and takes something,
// so a day feels different without being much easier or harder (check with `npm run balance`).
import type { DefType, EnemyType } from './config';

export type Season = 'summer' | 'autumn' | 'winter' | 'spring';
export type Twist = {
  id: string; name: string; text: string;
  startGold?: number;
  /** multipliers; 1 when left out */
  waveGold?: number; heroCost?: number; upgradeCost?: number; range?: number; slowMs?: number;
  /** size of every wave */
  budget?: number;
  /** wait and burning time of the castle's oil */
  oilEvery?: number; oilMs?: number;
  /** how often each enemy is picked, and how fast it walks */
  share?: Partial<Record<EnemyType, number>>; speed?: Partial<Record<EnemyType, number>>;
  /** share of orcs in plate */
  plates?: number;
  dragons?: number; dragonHp?: number;
  /** share of goblins that are cutpurses, and how much more each takes */
  thieves?: number; theft?: number;
  /** a dragon comes in every wave divisible by this, not only in the last */
  dragonsEvery?: number;
  /** health of all enemies but dragons */
  might?: number;
  /** kinds of heroes that may be placed, and how many at once */
  heroes?: DefType[]; most?: number; noTraining?: boolean;
  /** time between shots and blows */
  haste?: number;
  /** hearts at the start; gold for enemies */
  hearts?: number; killGold?: number;
  /** price of one kind of hero */
  sale?: Partial<Record<DefType, number>>;
};

const ANY: Twist[] = [
  { id: 'goblin-rush', name: 'Goblin rush', text: 'Far more goblins than usual, and they run faster. Holding a wave pays only half.', share: { goblin: 4 }, speed: { goblin: 1.3 }, waveGold: 0.5 },
  { id: 'lean-treasury', name: 'Lean treasury', text: 'You start with less gold, but every wave you hold pays more.', startGold: 110, waveGold: 1.45 },
  { id: 'two-dragons', name: 'Two dragons', text: 'Two young dragons come at the end instead of one.', dragons: 2, dragonHp: 0.53 },
  { id: 'iron-legion', name: 'Iron legion', text: 'Most orcs wear plate. Mages cost less today.', plates: 0.75, sale: { mage: 0.8 } },
];
const SEASONAL: Record<Season, Twist> = {
  summer: { id: 'dry-heat', name: 'Dry heat', text: 'Boiling oil burns longer, but ice melts sooner.', oilMs: 1.7, slowMs: 0.7 },
  autumn: { id: 'thick-fog', name: 'Thick fog', text: 'Heroes see less far, but cost less.', range: 0.94, heroCost: 0.75 },
  winter: { id: 'hard-frost', name: 'Hard frost', text: 'Ice slows for longer, but the waves are larger.', slowMs: 1.5, budget: 1.05 },
  spring: { id: 'fresh-recruits', name: 'Fresh recruits', text: 'Heroes cost less, but training them costs more.', heroCost: 0.65, upgradeCost: 1.12 },
};
export const TWISTS: Twist[] = [...ANY, ...Object.values(SEASONAL)];
/** Rules for the weekly challenge, far stranger than a day's. `might` makes up for them: about as hard as a daily siege (check with scripts/balance.ts). */
export const WEEKLY: Twist[] = [
  { id: 'the-few', name: 'The few', text: 'Only six heroes may stand at once, but training costs half.', most: 6, upgradeCost: 0.5, might: 1.75 },
  { id: 'dragon-season', name: 'Dragon season', text: 'A young dragon comes with every third wave, each bigger than the last.', dragonsEvery: 3, dragonHp: 0.9, might: 1.0 },
  { id: 'bows-and-blades', name: 'Bows and blades', text: 'No magic this week. Only archers and knights fight, and few orcs wear plate.', heroes: ['archer', 'knight'], plates: 0.06, might: 0.96 },
  { id: 'stampede', name: 'Stampede', text: 'All enemies run. Heroes shoot and strike much faster.', speed: { goblin: 1.7, orc: 1.7, cyclops: 1.7, warlord: 1.5, dragon: 1.3 }, haste: 0.62, might: 0.98 },
  { id: 'thieves-guild', name: "Thieves' guild", text: 'Half of all goblins are cutpurses, and they take twice as much. Beaten enemies drop a quarter more.', thieves: 0.5, theft: 2, killGold: 1.25, share: { goblin: 2 }, might: 1.3 },
  { id: 'glass-gate', name: 'Glass gate', text: 'The gate has only three hearts, but you start with far more gold.', hearts: 3, startGold: 320, might: 1.01 },
  { id: 'giants-march', name: "Giants' march", text: 'Giants fill the later waves. They are slow, and they pay well.', share: { cyclops: 9, goblin: 0.4, orc: 0.4 }, killGold: 1.2, might: 0.88 },
  { id: 'raw-recruits', name: 'Raw recruits', text: 'Nobody can be trained. But heroes cost much less, shoot far faster, and the dragon is young.', noTraining: true, heroCost: 0.6, haste: 0.6, dragonHp: 0.5, might: 0.28 },
];
export const PLAIN: Twist = { id: 'plain', name: '', text: '' };

/** The twist of the n-th siege (from 1): every fifth day belongs to the season, the others rotate. */
export function twistFor(siege: number, season: Season): Twist {
  const k = (siege - 1) % (ANY.length + 1);
  return k === 0 ? SEASONAL[season] : ANY[k - 1];
}

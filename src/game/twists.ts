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
export const PLAIN: Twist = { id: 'plain', name: '', text: '' };

/** The twist of the n-th siege (from 1): every fifth day belongs to the season, the others rotate. */
export function twistFor(siege: number, season: Season): Twist {
  const k = (siege - 1) % (ANY.length + 1);
  return k === 0 ? SEASONAL[season] : ANY[k - 1];
}

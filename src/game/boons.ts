// The reward after each wave: one of three cards. Everyone is offered the same cards on a day,
// one for the heroes, one for the castle, one for the purse. The same card can come twice and stacks.
import { rng } from '../art/pixel';
import type { DefType } from './config';

type PerHero = Partial<Record<DefType, number>>;
export type Boon = {
  id: string; name: string; text: string; group: 'heroes' | 'castle' | 'gold';
  /** multipliers; 1 when left out */
  dmg?: PerHero; cooldown?: PerHero; range?: number; slowMs?: number; knightHp?: number; highDmg?: number; dragonDmg?: number;
  oilEvery?: number; oilRadius?: number; trainCost?: number; walk?: number;
  /** added up */
  pierce?: number; bounty?: number; guard?: number;
  /** given at once */
  gold?: number; hearts?: number;
  /** makes the next wave this much bigger */
  more?: number;
};

export const BOONS: Boon[] = [
  { id: 'quick-hands', group: 'heroes', name: 'Quick hands', text: 'Archers shoot 15% faster.', cooldown: { archer: 0.87 } },
  { id: 'rune-stones', group: 'heroes', name: 'Rune stones', text: 'Mages do 20% more damage.', dmg: { mage: 1.2 } },
  { id: 'long-winter', group: 'heroes', name: 'Long winter', text: 'Ice slows 25% longer and does 30% more damage.', slowMs: 1.25, dmg: { icewizard: 1.3 } },
  { id: 'forged-mail', group: 'heroes', name: 'Forged mail', text: 'Knights have 40% more health and hit 20% harder.', knightHp: 1.4, dmg: { knight: 1.2 } },
  { id: 'watchfires', group: 'heroes', name: 'Watchfires', text: 'All heroes reach 7% farther.', range: 1.07 },
  { id: 'bodkins', group: 'heroes', name: 'Bodkin points', text: 'Arrows ignore a fifth of all armour.', pierce: 0.2 },
  { id: 'dragonbane', group: 'heroes', name: 'Dragonbane', text: 'Heroes do 20% more damage to dragons.', dragonDmg: 1.2 },
  { id: 'hill-forts', group: 'heroes', name: 'Hill forts', text: 'Heroes on high ground do 20% more damage.', highDmg: 1.2 },
  { id: 'hot-coals', group: 'castle', name: 'Hot coals', text: 'Oil heats up 25% faster.', oilEvery: 0.75 },
  { id: 'wide-cauldron', group: 'castle', name: 'Wide cauldron', text: 'Oil covers a quarter more road.', oilRadius: 1.25 },
  { id: 'masons', group: 'castle', name: 'Masons', text: 'The keep gains 4 hearts.', hearts: 4 },
  { id: 'gate-guard', group: 'castle', name: 'Gate guard', text: 'In every wave, the first enemy to get through does no harm. Not the dragon.', guard: 1 },
  { id: 'caltrops', group: 'castle', name: 'Caltrops', text: 'Enemies on the road walk 5% slower.', walk: 0.95 },
  { id: 'tax-chest', group: 'gold', name: 'Tax chest', text: '60 gold now.', gold: 60 },
  { id: 'bounty', group: 'gold', name: 'Bounty', text: '1 more gold for every enemy defeated.', bounty: 1 },
  { id: 'drill-yard', group: 'gold', name: 'Drill yard', text: 'Training heroes costs 12% less.', trainCost: 0.88 },
  { id: 'blood-money', group: 'gold', name: 'Blood money', text: '110 gold now, but the next wave is a quarter bigger.', gold: 110, more: 0.25 },
];

/** Three cards for after each wave. */
export function generateOffers(seed: number, waves: number): Boon[][] {
  const r = rng(seed ^ 0x3d20adea);
  const decks = (['heroes', 'castle', 'gold'] as const).map((g) => ({ all: BOONS.filter((b) => b.group === g), left: [] as Boon[] }));
  return Array.from({ length: waves }, () => decks.map((d) => {
    if (!d.left.length) d.left = [...d.all];
    return d.left.splice(Math.floor(r() * d.left.length), 1)[0];
  }));
}

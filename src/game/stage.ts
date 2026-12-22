// What makes one day's siege different from another: the shape of the road, the place it
// runs through, something special on it, the season, a landmark and an extra rule. All are
// dealt from the siege number, so everyone meets the same stage on the same day.
import { rng } from '../art/pixel';
import { isWeek, type Daily } from './daily';
import { PLAIN, TWISTS, WEEKLY, twistFor, type Season, type Twist } from './twists';

export type Shape =
  | 'winding' | 'switchbacks' | 'hairpins' | 'charge' | 'lake' | 'stairs' | 'zigzag' | 'flank' | 'horseshoe'
  | 'fork' | 'crossroads' | 'tworoads' | 'trident' | 'sideroad' | 'shortcut' | 'braid';
export type Place = 'meadow' | 'forest' | 'farmland' | 'village' | 'marsh' | 'pass' | 'ruins' | 'moor' | 'camp';
export type Feature = 'none' | 'bridge' | 'mud' | 'paved' | 'tar' | 'shrine';
export type Landmark = 'windmill' | 'chapel' | 'watchtower';
/** How large the castle is built. */
export type CastleSize = 'keep' | 'castle' | 'fortress';
/** The castle, and where its gate stands: steps from the usual place on the upright map. */
export type Seat = { size: CastleSize; x: number; y: number };

/** `half` is half its width, `up` its height above the road, `avenue` the straight road before the gate. In world px. */
export const CASTLES: Record<CastleSize, { half: number; up: number; avenue: number }> = {
  keep: { half: 84, up: 160, avenue: 74 }, castle: { half: 112, up: 186, avenue: 92 }, fortress: { half: 142, up: 212, avenue: 116 },
};
/** Small castles may stand far off to one side; the largest needs the middle. On wide screens x moves it down, y to the left. */
export const SEATS: readonly Seat[] = [
  { size: 'castle', x: 0, y: 0 }, { size: 'keep', x: -66, y: 34 }, { size: 'fortress', x: 0, y: 6 }, { size: 'castle', x: 58, y: 8 }, { size: 'keep', x: 80, y: 6 },
  { size: 'castle', x: -44, y: 22 }, { size: 'fortress', x: 36, y: 10 }, { size: 'keep', x: 26, y: 46 }, { size: 'castle', x: 34, y: 34 },
];

/** `text` tells the player what the road asks of them. `might` scales enemy health, so that every road is won about as often (check with scripts/balance.ts). */
export const SHAPES: Record<Shape, { name: string; text: string; might: number; /** extra gold at the start, for roads that must be held in two places */ purse?: number }> = {
  winding: { name: 'Winding Road', text: 'One road in wide bends.', might: 1.1 },
  switchbacks: { name: 'Switchbacks', text: 'The road folds back on itself. A hero between two stretches covers both.', might: 1.26 },
  hairpins: { name: 'Hairpins', text: 'The road runs up, down and up again. Heroes in the middle see enemies three times.', might: 1.45 },
  charge: { name: 'Straight Charge', text: 'A short, straight road. Enemies are weaker, but soon at the gate.', might: 0.98 },
  lake: { name: 'Lakeside', text: 'One great curve around the water.', might: 0.95 },
  stairs: { name: 'Steps', text: 'The road climbs in long steps, with good corners to hold.', might: 1.1 },
  zigzag: { name: 'Zigzag', text: 'The road swings from side to side all the way up.', might: 1.22 },
  flank: { name: 'Flank', text: 'Enemies come in from the side.', might: 1.06 },
  horseshoe: { name: 'Horseshoe', text: 'Enemies appear beside the castle and march the long way round.', might: 1.05 },
  fork: { name: 'Fork', text: 'The road splits and joins again. Hold the join, or guard both arms.', might: 0.77, purse: 100 },
  crossroads: { name: 'Crossroads', text: 'Two roads meet in the middle and part again. Every enemy passes the crossing.', might: 0.83, purse: 100 },
  tworoads: { name: 'Two Roads', text: 'Two roads meet before the castle. Red arrows show which one the next wave takes.', might: 0.69, purse: 100 },
  trident: { name: 'Three Roads', text: 'Three roads lead to the gate. Red arrows show which ones the next wave takes.', might: 0.6, purse: 160 },
  sideroad: { name: 'Side Road', text: 'A second road joins from the side. Red arrows show which one the next wave takes.', might: 0.65, purse: 140 },
  shortcut: { name: 'Short Cut', text: 'Goblins take the short cut. Everyone else takes the long road.', might: 0.77, purse: 100 },
  braid: { name: 'Braided Road', text: 'The road splits and joins twice.', might: 0.9, purse: 100 },
};
export const PLACES: Record<Place, { name: string; /** how much the land rises and falls */ hills: number }> = {
  meadow: { name: 'Meadow', hills: 1 }, forest: { name: 'Forest', hills: 0.9 }, farmland: { name: 'Farmland', hills: 0.6 }, village: { name: 'Village', hills: 0.7 }, marsh: { name: 'Marsh', hills: 0.3 },
  pass: { name: 'Mountain', hills: 1.25 }, ruins: { name: 'Ruined', hills: 0.9 }, moor: { name: 'Moorland', hills: 1.1 }, camp: { name: 'Old Camp', hills: 0.8 },
};
export const FEATURES: Record<Feature, { name: string; text: string }> = {
  none: { name: '', text: '' },
  bridge: { name: 'Bridge', text: 'Enemies slow down and crowd together on the bridge.' },
  mud: { name: 'Deep mud', text: 'Everyone who walks through the mud slows down.' },
  paved: { name: 'Old paving', text: 'Enemies run on the paved stretch.' },
  tar: { name: 'Tar pit', text: 'Oil poured on the tar burns twice as long.' },
  shrine: { name: 'Old shrine', text: 'A hero on the shrine hits a quarter harder. Not knights.' },
};
/** How fast enemies walk there. */
export const ZONE_PACE = { bridge: 0.6, mud: 0.6, paved: 1.4, tar: 1 };
export const SHRINE_DMG = 1.25;
export const TAR_BURN = 2;
/** Shapes where the roads used change from wave to wave. */
export const CHOOSES: readonly Shape[] = ['tworoads', 'trident', 'sideroad'];

export type Stage = { seed: number; shape: Shape; place: Place; feature: Feature; season: Season; landmark: Landmark; seat: Seat; /** the castle stands on the left of wide screens */ left: boolean; twist: Twist; name: string };

const keys = <T extends string>(o: Record<T, unknown>) => Object.keys(o) as T[];
const SEASONS: Season[] = ['summer', 'autumn', 'winter', 'spring'];
const LANDMARKS: Landmark[] = ['windmill', 'chapel', 'watchtower'];
/** A quarter of all days have nothing special on the road. */
const FEATURE_DECK: Feature[] = ['none', 'bridge', 'mud', 'shrine', 'none', 'paved', 'tar', 'bridge'];

/** The n-th card (from 0) of a deck that is shuffled anew each time it runs out. Never the same card twice in a row. */
export function deal<T>(cards: readonly T[], n: number, salt: number): T {
  const shuffled = (round: number): T[] => {
    const r = rng((salt + round * 7919) >>> 0), d = [...cards];
    for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
    return d;
  };
  const round = Math.floor(n / cards.length), deck = shuffled(round);
  // the first card of a new deck must differ from the last of the old one
  if (round && deck[0] === shuffled(round - 1)[cards.length - 1]) { const k = deck.findIndex((c) => c !== deck[0]); [deck[0], deck[k]] = [deck[k], deck[0]]; }
  return deck[n % cards.length];
}

/** The horseshoe has no room for a river. */
const named = (s: Omit<Stage, 'name'>): Stage => ({ ...s, feature: s.shape === 'horseshoe' && s.feature === 'bridge' ? 'mud' : s.feature, name: `${PLACES[s.place].name} ${SHAPES[s.shape].name}` });

/** The stage of the n-th daily siege (from 1). */
export function dailyStage(siege: number, seed: number): Stage {
  const n = siege - 1, season = SEASONS[n % SEASONS.length];
  return named({
    seed, season, twist: twistFor(siege, season), landmark: LANDMARKS[n % LANDMARKS.length],
    shape: deal(keys(SHAPES), n, 0x5a1e), place: deal(keys(PLACES), n, 0x91ac), feature: deal(FEATURE_DECK, n, 0xfea7), seat: deal(SEATS, n, 0x5ea7), left: deal([false, true, false, true, true, false], n, 0x1ef7),
  });
}

/** The stage of the n-th weekly challenge (from 1): any stage, with one of the strange rules. */
export function weeklyStage(week: number, seed: number): Stage {
  return withParts(randomStage(seed), { twist: deal(WEEKLY, week - 1, 0x3ee6) });
}

/** The stage of a day's siege or a week's challenge. */
export const stageOf = (d: Daily): Stage => (isWeek(d.key) ? weeklyStage(d.siege, d.seed) : dailyStage(d.siege, d.seed));

/** Any stage at all, from its number alone. */
export function randomStage(seed: number): Stage {
  const r = rng(seed ^ 0x3d0f), pick = <T>(a: readonly T[]): T => a[Math.floor(r() * a.length)];
  for (let k = 0; k < 4; k++) r();
  const season = pick(SEASONS), shape = pick(keys(SHAPES)), place = pick(keys(PLACES)), feature = pick(FEATURE_DECK), landmark = pick(LANDMARKS), seat = pick(SEATS), left = r() < 0.5;
  return named({ seed, season, shape, place, feature, landmark, seat, left, twist: r() < 0.4 ? PLAIN : twistFor(1 + Math.floor(r() * 5), season) });
}

/** The same stage with parts of it swapped, for previews and measurements. */
export const withParts = (s: Stage, p: Partial<Omit<Stage, 'name'>>): Stage => named({ ...s, ...p });
export const findTwist = (id: string): Twist | undefined => [PLAIN, ...TWISTS, ...WEEKLY].find((t) => t.id === id);

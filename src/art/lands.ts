// The country a siege is fought in. Seasons and landmark buildings rotate separately
// and the place (forest, marsh, village ...) is dealt on its own, see src/game/stage.ts.
// Looks only: the rules know a place just by how hilly it is.
import type { Landmark, Place } from '../game/stage';
import { PixelCanvas, makeNoise, mix, type LitCanvas, type Ramp } from './pixel';
import { C } from './palette';
import type { CritterKind } from './critters';

export const SEASONS = ['summer', 'autumn', 'winter', 'spring'] as const;
export type { Landmark, Place };
export type Season = (typeof SEASONS)[number];
type LeafKey = 'leafPine' | 'leafDeep' | 'leafGreen' | 'leafAutumn';

export type Look = {
  season: Season;
  grass: Ramp; dirt: Ramp; water: Ramp;
  leaves: Record<LeafKey, Ramp>;
  /** how often a tree is one of the odd-coloured ones (`leafAutumn`) */
  accent: number;
  /** broad-leaved trees have lost their leaves */
  bare: boolean;
  snow: boolean;
  /** cottage roofs */
  roofs: [Ramp, Ramp];
  /** petal colours in the grass; none in winter */
  flowers: readonly string[];
  /** fallen leaves under the trees */
  litter: readonly string[];
  /** what drifts from the trees, and the pause between two of them in ms */
  falling: Ramp[]; fallMs: number;
  /** tint of the far wooded hills and of the daytime sky, with its strength */
  hills: [string, number]; sky: [string, number];
};

export const SNOW: Ramp = ['#e6e9e4', '#d0d7d8', '#b3bfc6', '#8d9caa', '#697888', '#485462', '#2b333d'];
const FROST: Ramp = ['#dde3e1', '#b4c0c5', '#7d8f97', '#43534f', '#28352f', '#1c2523', '#12171a'];

const LOOKS: Record<Season, Look> = {
  summer: {
    season: 'summer', grass: C.grass, dirt: C.dirt, water: C.water,
    leaves: { leafPine: C.leafPine, leafDeep: C.leafDeep, leafGreen: C.leafGreen, leafAutumn: C.leafAutumn }, accent: 0.03, bare: false, snow: false,
    roofs: [C.roofTile, C.thatch], flowers: [C.bone[1], C.gold[1], C.bone[2], C.cloth[1]], litter: [], falling: [C.leafGreen, C.leafAutumn], fallMs: 420,
    hills: ['#5e6c44', 0], sky: ['#ffffff', 0],
  },
  autumn: {
    season: 'autumn', dirt: C.dirt, water: C.water,
    grass: ['#b0934f', '#8f733c', '#705a32', '#54462a', '#3e3525', '#2c2722', '#1c1c1d'],
    leaves: {
      leafPine: C.leafPine,
      leafGreen: ['#c79a45', '#a07832', '#77592a', '#544025', '#392e22', '#27211e', '#171619'],
      leafDeep: ['#b8683a', '#93492c', '#6d3626', '#4c2923', '#33211f', '#22191b', '#161417'],
      leafAutumn: ['#b04a34', '#8a332a', '#652724', '#461f20', '#30191c', '#20161a', '#151316'],
    }, accent: 0.14, bare: false, snow: false,
    roofs: [C.thatch, C.slate], flowers: ['#b8683a', '#c79a45', '#93492c', C.bone[2]], litter: ['#b8683a', '#93492c', '#c79a45', '#a07832', '#6d3626'],
    falling: [], fallMs: 170, hills: ['#7c5630', 0.55], sky: ['#c9cdc6', 0.1],
  },
  winter: {
    season: 'winter', grass: SNOW, water: ['#dfe7e8', '#c2d0d6', '#a3b6c1', '#859cac', '#67808f', '#4b606f', '#303e4a'],
    dirt: ['#d3c8b6', '#b5a792', '#928473', '#716559', '#504944', '#302d2e'],
    leaves: { leafPine: FROST, leafDeep: FROST, leafGreen: FROST, leafAutumn: FROST }, accent: 0.03, bare: true, snow: true,
    roofs: [C.roofTile, C.thatch], flowers: [], litter: [], falling: [], fallMs: 1e9, hills: ['#a9b6bd', 0.6], sky: ['#c3cdd2', 0.42],
  },
  spring: {
    season: 'spring', dirt: C.dirt, water: C.water,
    grass: ['#a3ae58', '#7e8f45', '#5f7438', '#465831', '#33432c', '#263128', '#1a2122'],
    leaves: {
      leafPine: C.leafPine,
      leafGreen: ['#aeb65a', '#869544', '#617437', '#44562f', '#2f3e29', '#212c25', '#15191b'],
      leafDeep: ['#96a34e', '#6f823d', '#506433', '#394a2d', '#293629', '#1d2624', '#14181a'],
      leafAutumn: ['#ecdacd', '#d6b5aa', '#b08a84', '#7f6465', '#524548', '#343033', '#1c1c20'], // fruit trees in blossom
    }, accent: 0.3, bare: false, snow: false,
    roofs: [C.slate, C.roofTile], flowers: [C.bone[1], '#d6b5aa', C.gold[1], '#9d8db0', C.bone[1]], litter: [], falling: [], fallMs: 300, hills: ['#6f8550', 0.45], sky: ['#ffffff', 0.06],
  },
};
LOOKS.autumn.falling = [LOOKS.autumn.leaves.leafDeep, LOOKS.autumn.leaves.leafGreen, LOOKS.autumn.leaves.leafAutumn];
LOOKS.spring.falling = [LOOKS.spring.leaves.leafAutumn];

export type Relic = 'shed' | 'stall' | 'garden' | 'laundry' | 'stores' | 'boat' | 'signpost' | 'cairn' | 'arch' | 'pillar' | 'wall' | 'stones' | 'tent' | 'cart' | 'well' | 'scarecrow' | 'campfire' | 'banner' | 'yard' | 'crag' | 'reeds' | 'log' | 'stump';
/** How a place differs from open meadow. */
export type PlaceLook = {
  /** tints, with their strength */
  grass?: [string, number]; dirt?: [string, number]; water?: [string, number];
  /** share of the ground under trees (0.47 = meadow; higher is more open), and share of pines */
  grove: number; pines: number;
  /** most trees stand leafless */
  dead?: boolean;
  cottages: number; landmark: boolean; pasture: boolean; ponds: number; fields: number; lanterns: boolean;
  /** compared with the meadow */
  rocks: number; ledges: number; peaks: number;
  meadows: number; flowers?: readonly string[]; scrub?: Ramp;
  /** how much of the turf is worn away (0 = little), how boggy it is (0 = dry), and ferns under the trees */
  worn?: number; wet?: number; ferns?: number;
  /** animals seen about the place */
  critters: [CritterKind, number][];
  /** what stands about, in order of importance */
  relics: [Relic, number][];
};
const MEADOW: PlaceLook = { grove: 0.47, pines: 0.52, cottages: 2, landmark: true, pasture: true, ponds: 1, fields: 0, lanterns: true, rocks: 1, ledges: 1, peaks: 1, meadows: 7, critters: [['hen', 3], ['deer', 1]], relics: [['shed', 1], ['garden', 1], ['signpost', 1], ['stores', 1], ['laundry', 1], ['boat', 1], ['yard', 1], ['log', 2], ['stump', 2]] };
const HEATHER: Ramp = ['#c8a2b8', '#a87f9c', '#83607c', '#5f475d', '#423443', '#2b2630', '#19181d'];
export const PLACE_LOOKS: Record<Place, PlaceLook> = {
  meadow: MEADOW,
  forest: { ...MEADOW, grass: ['#33502e', 0.22], grove: 0.42, pines: 0.68, cottages: 1, landmark: false, pasture: false, meadows: 3, ferns: 1, critters: [['deer', 3], ['crow', 2]], relics: [['shed', 1], ['signpost', 1], ['boat', 1], ['log', 4], ['stump', 6], ['stores', 1]] },
  farmland: { ...MEADOW, grass: ['#b39a42', 0.16], grove: 0.58, pines: 0.2, fields: 5, rocks: 0.4, ledges: 0.5, worn: 0.2, critters: [['hen', 4], ['crow', 4]], relics: [['shed', 2], ['garden', 1], ['scarecrow', 2], ['cart', 1], ['yard', 2], ['stores', 1], ['signpost', 1], ['laundry', 1]] },
  village: { ...MEADOW, grove: 0.57, pines: 0.35, cottages: 5, pasture: false, rocks: 0.4, ledges: 0.6, worn: 0.3, meadows: 5, critters: [['hen', 5]], relics: [['well', 1], ['shed', 4], ['stall', 2], ['garden', 2], ['laundry', 1], ['stores', 2], ['cart', 1], ['yard', 1], ['signpost', 1]] },
  marsh: { ...MEADOW, grass: ['#4b5a48', 0.42], dirt: ['#4e4336', 0.36], water: ['#4f6152', 0.62], grove: 0.53, pines: 0.3, dead: true, cottages: 0, landmark: false, pasture: false, ponds: 5, rocks: 0.5, ledges: 0.3, meadows: 2, wet: 1, critters: [['heron', 3], ['crow', 2]], relics: [['reeds', 18], ['boat', 1], ['signpost', 1], ['log', 3], ['stump', 3]] },
  pass: { ...MEADOW, grass: ['#70766c', 0.42], dirt: ['#97938b', 0.42], grove: 0.54, pines: 0.97, cottages: 0, pasture: false, ponds: 1, rocks: 3, ledges: 1.35, peaks: 1.7, meadows: 2, worn: 0.8, critters: [['deer', 2], ['crow', 2]], relics: [['crag', 7], ['cairn', 3], ['signpost', 1], ['log', 1], ['stump', 2]] },
  ruins: { ...MEADOW, grass: ['#4c5c34', 0.2], grove: 0.52, cottages: 0, pasture: false, rocks: 1.6, meadows: 4, worn: 0.4, critters: [['crow', 4], ['deer', 1]], relics: [['arch', 2], ['pillar', 7], ['wall', 4]] },
  moor: { ...MEADOW, grass: ['#7a5d63', 0.3], grove: 0.63, pines: 0.6, cottages: 1, landmark: false, rocks: 1.7, meadows: 16, flowers: ['#a98a9c', '#8f6f92', '#c2a3b4', '#85667c'], scrub: HEATHER, worn: 0.4, critters: [['crow', 4], ['deer', 2]], relics: [['stones', 9], ['cairn', 2], ['signpost', 1], ['log', 1]] },
  camp: { ...MEADOW, grass: ['#6c6038', 0.24], dirt: ['#7a6248', 0.2], grove: 0.54, pines: 0.6, cottages: 0, landmark: false, pasture: false, meadows: 2, worn: 0.9, critters: [['crow', 3]], relics: [['campfire', 1], ['tent', 5], ['stores', 2], ['cart', 1], ['banner', 4], ['laundry', 1], ['signpost', 1], ['stump', 4]] },
};

export type Land = Look & { id: string; place: Place; site: PlaceLook; landmark: Landmark; dress: <T extends PixelCanvas>(pc: T) => T };

/** Colours of ordinary art -> the same tone in this season. */
function swaps(look: Look): Map<string, string> {
  const m = new Map<string, string>();
  const pair = (from: Ramp, to: Ramp) => { if (from !== to) from.forEach((c, i) => m.set(c, to[Math.min(to.length - 1, i)])); };
  pair(C.moss, look.grass);
  for (const k of ['leafDeep', 'leafPine', 'leafGreen'] as const) pair(C[k], look.leaves[k]);
  return m;
}

/** Snow lies on whatever faces the sky, and in broken sheets on roofs. */
function settle(pc: PixelCanvas): void {
  const glow = (pc as LitCanvas).emissive as PixelCanvas | undefined, lie = makeNoise(pc.w * 7 + pc.h), src = pc.data.slice(), cap = pc.h > 30 ? 3.6 : 2.2;
  const roof = new Map<string, number>();
  for (const r of [C.roofTile, C.thatch, C.slate]) r.slice(0, 4).forEach((c, i) => roof.set(c, i));
  const solid = (x: number, y: number) => y < pc.h && src[y * pc.w + x] !== null;
  for (let x = 0; x < pc.w; x++) for (let y = 0; y < pc.h; y++) {
    if (!solid(x, y) || (glow && glow.data[y * pc.w + x] !== null)) continue;
    const tone = roof.get(src[y * pc.w + x]!);
    // sheets of snow follow the courses; dark joints, shaded slopes and warm patches stay bare
    const melt = lie(x / 6, y / 2.6) * 0.6 + lie(x / 17 + 9, y / 13) * 0.4;
    if (tone !== undefined && melt > 0.2 + tone * 0.085) pc.set(x, y, SNOW[Math.min(4, tone + (lie(x / 2, y / 1.5) > 0.62 ? 1 : 0))]);
    if ((y > 0 && src[(y - 1) * pc.w + x] !== null) || !solid(x, y + 1) || !solid(x, y + 2)) continue;
    const deep = 1 + Math.round(lie(x / 3.5, y / 6 + 30) * cap);
    for (let k = 0; k < deep && solid(x, y + k + 1); k++) pc.set(x, y + k, SNOW[k === 0 ? 0 : k === deep - 1 ? 3 : 1]);
  }
}

export function landOf(season: Season, landmark: Landmark, place: Place = 'meadow'): Land {
  const plain = LOOKS[season], site = PLACE_LOOKS[place];
  // snow covers most of what makes the soil different
  const tint = (ramp: Ramp, by?: [string, number]): Ramp => (by ? ramp.map((c, i) => mix(c, mix(by[0], i < 2 ? '#e8dcb8' : '#15181b', i < 2 ? 0.3 - i * 0.12 : Math.min(0.92, (i - 1) * 0.17)), by[1] * (plain.snow ? 0.3 : 1))) as unknown as Ramp : ramp);
  const look: Look = { ...plain, grass: tint(plain.grass, site.grass), dirt: tint(plain.dirt, site.dirt), water: tint(plain.water, site.water), bare: plain.bare || !!site.dead, flowers: plain.flowers.length ? site.flowers ?? plain.flowers : [] };
  const map = season === 'summer' && !site.grass ? null : swaps(look);
  return {
    ...look, landmark, place, site, id: `${season} ${landmark} ${place}`,
    dress: (pc) => {
      if (map) for (let i = 0; i < pc.data.length; i++) { const c = pc.data[i], n = c && map.get(c); if (n) pc.data[i] = n; }
      if (look.snow) settle(pc);
      return pc;
    },
  };
}

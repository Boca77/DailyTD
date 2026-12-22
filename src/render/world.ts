// Decides where the scenery stands: groves, buildings, ponds, lanterns, clutter.
// Everything is placed in view px and keeps clear of the road, the defender spots,
// the castle and the HUD, so nothing hides the fight.
import { fbm, makeNoise, rng, type PixelCanvas } from '../art/pixel';
import { C } from '../art/palette';
import type { Land, Relic } from '../art/lands';
import { arch, banner, campfire, cart, pillar, scarecrow, shrineStone, standingStone, tent, wall, well } from '../art/relics';
import { boat, cairn, garden, laundry, outcrop, shed, signpost, stall, stores } from '../art/homestead';
import type { CritterKind } from '../art/critters';
import { beehives, chapel, pumpkins, watchtower, woodpile } from '../art/landmarks';
import { rock, tree, type TreeKind } from '../art/foliage';
import { cottage, fence, haystack, lantern, log, reeds, stump, windmill } from '../art/props';
import type { Pt } from '../game/layout';
import { toImage, type Img } from './spriteCache';
import { airAt, pondAt, type Pond, type Shadow } from './terrain';

export type Rect = { x: number; y: number; w: number; h: number };
export type Prop = Pt & {
  /** one image, or several bending in the wind */
  imgs: Img[];
  /** wind phase */
  phase: number;
  kind: 'tree' | 'cottage' | 'windmill' | 'lantern' | 'thing';
  /** sheds leaves or petals */
  sheds?: boolean;
  glow?: Img | null;
  lights?: { x: number; y: number; r: number; color: string }[];
};
export type World = {
  props: Prop[];
  ponds: Pond[];
  meadows: (Pt & { r: number })[];
  pasture: Pt | null;
  shadows: Shadow[];
  /** ground that has to stay level: under buildings, pond and pasture */
  flat: Rect[];
  /** ploughed land */
  fields: Rect[];
  /** trodden ways from doors to the road */
  paths: Pt[][];
  /** where animals live */
  critters: (Pt & { kind: CritterKind })[];
};

type TreeArt = { imgs: Img[]; w: number; h: number; kind: TreeKind; /** one of the odd-coloured ones */ accent: boolean };
type Leaf = keyof Land['leaves'];
type Built = { img: Img; glow: Img; lights: NonNullable<Prop['lights']>; w: number; h: number };
export type Scenery = {
  trees: TreeArt[]; far: TreeArt[]; front: Img[]; rocks: Img[];
  /** the same picture seen through more air, step 0 (clear) to 4 */
  through: (img: Img, step: number, haze: string) => Img;
  cottages: Built[]; landmark: Built; lantern: Built;
  /** what people keep outside in this season */
  yard: Img;
  relics: Record<Relic, Built[]>;
  shrine: Built;
  land: Land;
  fence: Img; haystack: Img; stump: Img; log: Img; reeds: Img[];
  /** gives all picture memory back */
  dispose: () => void;
};

/** Bend a tree: each row slides sideways more the higher it is above the roots. */
function bent(img: Img, amount: number): Img {
  const cv = document.createElement('canvas');
  cv.width = img.width + 4; cv.height = img.height;
  const g = cv.getContext('2d')!;
  for (let y = 0; y < img.height; y++) {
    const k = 1 - y / img.height;
    g.drawImage(img, 0, y, img.width, 1, 2 + Math.round(amount * k * k * 1.6), y, img.width, 1);
  }
  return cv;
}
export const SWAY = [-1, 0, 1];

/** Lay a flat veil of colour over a picture; edges stay hard. */
function veil(img: Img, colour: string, amount: number): Img {
  const cv = document.createElement('canvas');
  cv.width = img.width; cv.height = img.height;
  const g = cv.getContext('2d')!;
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = amount;
  g.fillStyle = colour;
  g.fillRect(0, 0, cv.width, cv.height);
  return cv;
}

/** Paints every kind of tree, building and prop once. Yields between them. */
export function* buildScenery(land: Land): Generator<void, Scenery> {
  const kept: Img[] = [], keep = (img: Img): Img => { kept.push(img); return img; };
  const veiled = new Map<Img, Map<string, Img>>();
  const through = (img: Img, step: number, haze: string): Img => {
    if (step <= 0) return img;
    let set = veiled.get(img);
    if (!set) veiled.set(img, (set = new Map()));
    let out = set.get(haze + step);
    if (!out) set.set(haze + step, (out = keep(veil(img, haze, step * 0.085))));
    return out;
  };
  const flatImg = (pc: PixelCanvas) => keep(toImage(land.dress(pc)));
  const lit = (pc: PixelCanvas & { emissive: PixelCanvas; lights: Built['lights'] }): Built => ({ img: flatImg(pc), glow: keep(toImage(pc.emissive)), lights: pc.lights, w: pc.w, h: pc.h });
  const art = (shape: TreeKind, leaf: Leaf, seed: number, size: number): TreeArt => {
    const kind = land.bare && (shape === 'oak' || shape === 'tall') ? 'bare' : shape;
    const pc = tree(kind, land.leaves[leaf], seed, size);
    const img = toImage(pc);
    return { imgs: SWAY.map((a) => keep(bent(img, a))), w: pc.w, h: pc.h, kind, accent: leaf === 'leafAutumn' };
  };
  const all = function* (specs: [TreeKind, Leaf, number, number][]) {
    const out: TreeArt[] = [];
    for (const q of specs) { out.push(art(...q)); yield; }
    return out;
  };
  // sized against a 52 px hero: grown trees stand about twice as tall
  const trees = yield* all([
    ['pine', 'leafPine', 1, 1.2], ['pine', 'leafPine', 2, 1.45], ['pine', 'leafPine', 3, 1.7],
    ['oak', 'leafDeep', 4, 1.3], ['oak', 'leafDeep', 5, 1.5], ['oak', 'leafGreen', 6, 1.4], ['oak', 'leafGreen', 7, 1.15],
    ['tall', 'leafGreen', 8, 1.3], ['tall', 'leafDeep', 9, 1.5], ['oak', 'leafAutumn', 10, 1.2], ['tall', 'leafAutumn', 11, 1.2],
    // young trees fill the gaps the big ones cannot
    ['pine', 'leafPine', 16, 0.75], ['pine', 'leafPine', 17, 0.95], ['oak', 'leafGreen', 18, 0.8], ['oak', 'leafDeep', 19, 0.95], ['tall', 'leafGreen', 20, 0.85],
    ['bush', 'leafDeep', 12, 1.05], ['bush', 'leafGreen', 13, 1.3], ['bush', 'leafPine', 14, 0.9], ['bush', 'leafAutumn', 15, 0.95],
  ]);
  const far = yield* all([['pine', 'leafPine', 21, 0.4], ['pine', 'leafPine', 22, 0.5], ['oak', 'leafDeep', 23, 0.42], ['pine', 'leafPine', 24, 0.62], ['pine', 'leafPine', 25, 0.78], ['oak', 'leafDeep', 26, 0.62]]);
  const houses = [lit(cottage(1, land.roofs[0]))];
  yield;
  houses.push(lit(cottage(2, land.roofs[1])));
  yield;
  // only what this place needs is painted
  const has = (k: Relic) => land.site.relics.some(([q]) => q === k), made = (k: Relic, list: () => (PixelCanvas & { emissive: PixelCanvas; lights: Built['lights'] })[]): Built[] => (has(k) ? list().map(lit) : []);
  const arches = made('arch', () => [arch()]);
  yield;
  const tents = made('tent', () => [tent(1), tent(2), tent(3)]);
  yield;
  const relics: Scenery['relics'] = {
    arch: arches, tent: tents, pillar: made('pillar', () => [pillar(1, 52), pillar(2, 30), pillar(3, 42), pillar(4, 20)]), wall: made('wall', () => [wall(5), wall(9)]),
    stones: made('stones', () => [standingStone(3, 48), standingStone(5, 36), standingStone(8, 42)]), cart: made('cart', () => [cart()]), well: made('well', () => [well()]), scarecrow: made('scarecrow', () => [scarecrow()]),
    campfire: made('campfire', () => [campfire()]), banner: made('banner', () => [banner(1), banner(3)]), crag: made('crag', () => [outcrop(1, 92, 74), outcrop(2, 120, 58), outcrop(4, 80, 44), outcrop(3, 66, 90), outcrop(7, 104, 66), outcrop(9, 58, 38)]),
    log: [lit(log())], stump: [lit(stump())], reeds: made('reeds', () => [reeds(4), reeds(5), reeds(6)]), yard: [],
    shed: made('shed', () => [shed(1, C.thatch), shed(2, land.roofs[0])]), stall: made('stall', () => [stall()]), garden: made('garden', () => [garden()]), laundry: made('laundry', () => [laundry()]),
    stores: made('stores', () => [stores()]), boat: made('boat', () => [boat()]), signpost: made('signpost', () => [signpost()]), cairn: made('cairn', () => [cairn(3), cairn(6)]),
  };
  yield;
  const landmark = lit(land.landmark === 'windmill' ? windmill(land.snow ? C.thatch : undefined) : land.landmark === 'chapel' ? chapel() : watchtower());
  yield;
  return {
    trees, far, landmark, land, relics, shrine: lit(shrineStone()),
    yard: flatImg({ summer: haystack, autumn: pumpkins, winter: woodpile, spring: beehives }[land.season]()),
    // leaves close to the eye, almost black against the lit field behind them
    front: [[31, 2.5], [32, 3.1], [33, 2]].map(([sd, size]) => veil(toImage(tree('bush', land.leaves.leafDeep, sd, size)), '#12161a', 0.5)),
    through,
    rocks: [rock(1, 1.2), rock(2, 1.7), rock(3, 0.9), rock(4, 2.6), rock(5, 2.1)].map(flatImg),
    cottages: houses,
    lantern: lit(lantern()),
    fence: flatImg(fence(3)), haystack: flatImg(haystack()), stump: flatImg(stump()), log: flatImg(log()),
    reeds: [1, 2, 3].map((s) => flatImg(reeds(s))),
    dispose: () => { for (const img of kept) { (img as HTMLCanvasElement).width = 0; (img as HTMLCanvasElement).height = 0; } kept.length = 0; veiled.clear(); },
  };
}

/** Room kept for the sheep. */
export const PASTURE = { w: 100, h: 50 };

export type Site = {
  seed: number; W: number; H: number; groundTop: number; haze: string;
  /** bridges with the direction of the road, the shrine's spot, and open water with the room around it */
  bridges: (Pt & { dx: number; dy: number })[]; shrine: Pt | null; lake: (Pt & { r: number }) | null;
  gate: Pt; castle: { half: number; up: number }; spots: Pt[]; road: Pt[]; roadHalf: number;
  distAt: (x: number, y: number) => number;
  /** middle of the river, and whether a point is in it or on its bank */
  river: Pt[]; inRiver: (x: number, y: number) => boolean;
  /** steepness of the ground, 0 = level */
  slopeAt: (x: number, y: number) => number;
  /** HUD areas to keep buildings out of */
  avoid: Rect[];
  /** the wave panel at the top; buildings keep out of it while there is room elsewhere */
  panel: Rect;
};

const hits = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export function plantWorld(s: Site, art: Scenery): World {
  const { W, H, groundTop, gate, spots, roadHalf, distAt } = s;
  const r = rng(s.seed ^ 0x51f15e);
  const look = art.land.site, fields: Rect[] = [], props: Prop[] = [], ponds: Pond[] = [], shadows: Shadow[] = [], meadows: World['meadows'] = [];
  const taken: Rect[] = [];
  const castleBox: Rect = { x: gate.x - s.castle.half - 2, y: gate.y - s.castle.up + 36, w: s.castle.half * 2 + 4, h: s.castle.up - 30 };
  const bodies: Rect[] = spots.map((p) => ({ x: p.x - 20, y: p.y - 56, w: 40, h: 66 }));

  /** where defenders stand; a building may rise behind them but never cover this */
  const feet: Rect[] = spots.map((p) => ({ x: p.x - 20, y: p.y - 14, w: 40, h: 24 }));

  const roadClear = (b: Rect, pad: number) => {
    for (let y = b.y; y <= b.y + b.h; y += 6) for (let x = b.x; x <= b.x + b.w; x += 6) if (distAt(x, y) < roadHalf + pad) return false;
    return true;
  };
  /**
   * Best of many random tries for a building-sized thing standing at its bottom centre.
   * `crop` is the share of its width that may run off the side of the screen;
   * `tall` is its height including moving parts, which stay on screen.
   * `loose` lets it stand behind defenders and the wave panel, for days with little room.
   */
  const site = (w: number, h: number, near: Pt | null, want: (p: Pt) => number = () => 0, crop = 0, tall = h, loose = false): Pt | null => {
    let best: Pt | null = null, bestScore = -Infinity;
    for (let k = 0; k < 1400; k++) {
      const lo = w * (0.5 - crop) + 3;
      const p = { x: Math.round(lo + r() * (W - lo * 2)), y: Math.round(groundTop + 16 + r() * (H - groundTop - 22)) };
      const b = { x: p.x - w / 2, y: p.y - h, w, h: h + 4 };
      if (p.y < tall || hits(b, castleBox) || (loose ? feet : bodies).some((q) => hits(b, q)) || taken.some((q) => hits(b, q)) || (loose ? s.avoid : [...s.avoid, s.panel]).some((q) => hits(b, q)) || !roadClear(b, 5)) continue;
      if (h > 20 && p.y < gate.y - 50 && Math.abs(p.x - gate.x) < s.castle.half + w / 2) continue; // nothing tall looks over the castle
      const cut = Math.max(0, w / 2 - p.x, p.x + w / 2 - W);
      const behind = loose ? bodies.filter((q) => hits(b, q)).length * 40 : 0;
      const steep = Math.max(...[-0.4, 0, 0.4].map((k) => s.slopeAt(p.x + w * k, p.y - 6))); // people build on level ground, and water lies flat
      const score = want(p) - behind - steep * 260 + r() * 20 - cut * 1.5 - (near ? Math.hypot(p.x - near.x, (p.y - near.y) * 1.4) * 0.5 : 0);
      if (score > bestScore) { bestScore = score; best = p; }
    }
    if (best) taken.push({ x: best.x - w / 2 - 3, y: best.y - h * 0.8, w: w + 6, h: h * 0.8 + 6 });
    return best;
  };
  /** Steps of haze for something standing at y. */
  const air = (y: number) => Math.round(airAt(y, groundTop, H) * 3.4);
  /** `cast` is how far its shadow reaches, away from the sun: right and a little down. */
  const place = (p: Pt, img: Img, kind: Prop['kind'] = 'thing', b?: Built, shadow = 0.5, cast = img.height * 0.35) => {
    props.push({ ...p, imgs: [art.through(img, air(p.y), s.haze)], phase: 0, kind, glow: b?.glow, lights: b?.lights });
    if (shadow) shadows.push({ x: p.x + img.width * 0.06, y: p.y - 1, rx: img.width * shadow, ry: Math.max(3, Math.min(9, img.width * shadow * 0.3)), dx: cast, dy: cast * 0.2 });
  };

  // --- what belongs to the road itself
  for (const b of s.bridges) for (const p of railing(b, roadHalf)) props.push(p);
  if (s.shrine) { // on whichever side of its spot is farthest from the road
    const { x, y } = s.shrine, sides = [[-18, -7], [18, -7], [0, -14], [-22, 5], [22, 5]].map(([a, b]) => ({ x: x + a, y: y + b }));
    place(sides.reduce((a, b) => (distAt(b.x, b.y) > distAt(a.x, a.y) + 1 ? b : a)), art.shrine.img, 'thing', art.shrine, 0.4, 16);
  }
  const reedy = (q: Pond, n: number) => { for (let k = 0; k < n; k++) { const a = [2.6, 3.3, 3.9, 5.6, 0.3][k % 5] + (k > 4 ? 0.4 : 0), p = { x: Math.round(q.x + Math.cos(a) * q.rx * 1.05), y: Math.round(q.y + Math.sin(a) * q.ry * 1.05 + 4) }; if (distAt(p.x, p.y) > roadHalf + 9 && !feet.some((f) => hits(f, { x: p.x - 8, y: p.y - 24, w: 16, h: 26 }))) place(p, art.reeds[k % 3], 'thing', undefined, 0); } };
  const bankside = (p: Pt) => { if (p.x > 4 && p.x < W - 4 && p.y > groundTop + 16 && p.y < H + 8 && distAt(p.x, p.y) > roadHalf - 5 && !s.bridges.some((b) => Math.hypot(b.x - p.x, b.y - p.y) < 46) && !feet.some((f) => hits(f, { x: p.x - 8, y: p.y - 24, w: 16, h: 26 }))) place(p, art.reeds[Math.floor(r() * 3)], 'thing', undefined, 0); };
  const beds = makeNoise(s.seed + 91);
  for (let k = 3; k < s.river.length - 3; k += 2) for (const side of [-1, 1]) { // reeds stand in beds along the river, with open bank between
    const a = s.river[k - 3], b = s.river[k + 3], n = Math.hypot(b.x - a.x, b.y - a.y) || 1, p = s.river[k], off = 11 + r() * 7;
    if (n > 40 || beds(k / 9, side * 7 + 20) < 0.6 || r() < 0.3) continue;
    bankside({ x: Math.round(p.x - ((b.y - a.y) / n) * side * off), y: Math.round(p.y + ((b.x - a.x) / n) * side * off + 3) });
  }
  if (s.lake && s.lake.r > 24) {
    const q = { x: s.lake.x, y: s.lake.y, rx: s.lake.r, ry: s.lake.r * 0.62 };
    ponds.push(q); taken.push({ x: q.x - q.rx - 4, y: q.y - q.ry - 6, w: q.rx * 2 + 8, h: q.ry * 2 + 10 });
    reedy(q, 5);
  }

  // --- a hamlet: windmill, cottages, a pasture; and a pond in another clearing
  const lm = art.landmark, turning = art.land.landmark === 'windmill'; // sails need room beyond the picture
  const [lw, lh, lt] = turning ? [86, 120, 136] : [lm.w * 0.94, lm.h * 0.95, lm.h + 4];
  for (let k = 0; k < look.fields; k++) {
    const w = (100 + r() * 50) * (k > 1 ? 0.75 : 1), h = 38 + r() * 14, p = site(w, h, k ? fields[0] ?? null : null, undefined, 0.3, h, true);
    if (p) fields.push({ x: Math.round(p.x - w / 2), y: Math.round(p.y - h), w: Math.round(w), h: Math.round(h) });
  }
  // tall buildings keep away from the castle, so that they never dwarf it
  const apart = (p: Pt) => -Math.max(0, s.castle.half + 90 - Math.hypot(p.x - gate.x, (p.y - gate.y) * (p.y < gate.y ? 1 : 0.6))) * 1.2;
  const mill = !look.landmark ? null : site(lw, lh, null, apart, 0.2, lt) ?? site(lw, lh, null, apart, 0.2, lt, true) ?? site(lw, lh, null, apart, 0.42, lm.h - 10, true);
  /** doorsteps, for the paths */
  const doors: Pt[] = [], footing: Rect[] = [];
  const stands = (p: Pt, w: number, door: number) => { doors.push({ x: p.x + door, y: p.y + 3 }); footing.push({ x: p.x - w / 2, y: p.y - 22, w, h: 22 }); };
  if (mill) { place(mill, lm.img, turning ? 'windmill' : 'thing', lm, 0.36, 62); stands(mill, lm.w, turning ? 0 : art.land.landmark === 'chapel' ? -38 : -8); }
  let home = mill;
  for (let k = 0; k < look.cottages; k++) {
    const c = art.cottages[k % art.cottages.length];
    const p = site(c.w * 0.92, c.h * 0.95, home, undefined, 0.24) ?? (k ? null : site(c.w * 0.92, c.h * 0.95, home, undefined, 0.24, c.h, true));
    if (p) { place(p, c.img, 'cottage', c, 0.42, 44); stands(p, c.w, k % 2 ? -28 : -1); home ??= p; }
  }
  const relic = (kind: Relic, n: number) => {
    if (art.land.snow && (kind === 'garden' || kind === 'laundry')) return;
    if (kind === 'boat') { // drawn up beside the first good stretch of water
      const q = ponds.find((v) => v.rx > 30), at = q && [[-0.2, 1.25], [0.6, 1.2], [-0.9, 0.95]].map(([a, b]) => ({ x: Math.round(q.x + q.rx * a), y: Math.round(q.y + q.ry * b + 5) })).find((p) => p.x > 26 && p.x < W - 26 && p.y < H - 4 && roadClear({ x: p.x - 24, y: p.y - 20, w: 48, h: 22 }, 4) && !bodies.some((f) => hits(f, { x: p.x - 24, y: p.y - 20, w: 48, h: 22 })) && !(p.y < gate.y && Math.abs(p.x - gate.x) < s.castle.half + 26));
      if (at) { place(at, art.relics.boat[0].img); taken.push({ x: at.x - 25, y: at.y - 20, w: 50, h: 22 }); }
      return;
    }
    if (kind === 'signpost') { // where the road comes in
      const i = s.road.findIndex((p) => p.x > 34 && p.x < W - 34 && p.y > groundTop + 40 && p.y < H - 30);
      for (let k = Math.max(0, i); k < Math.min(s.road.length, i + 260); k += 5) for (const [dx, dy] of [[-30, -4], [30, -4], [0, -26]]) {
        const p: Pt = { x: Math.round(s.road[k].x + dx), y: Math.round(s.road[k].y + dy) }, b = { x: p.x - 16, y: p.y - 40, w: 32, h: 42 };
        if (p.x < 20 || p.x > W - 20 || distAt(p.x, p.y) < roadHalf + 5 || !roadClear({ x: p.x - 13, y: p.y - 38, w: 26, h: 36 }, -4) || bodies.some((q) => hits(q, b)) || taken.some((q) => hits(q, b)) || hits(b, castleBox) || s.avoid.some((q) => hits(q, b))) continue;
        place(p, art.relics.signpost[0].img, 'thing', undefined, 0.2, 18); taken.push(b); yards.push(b);
        return;
      }
      return;
    }
    if (kind === 'stones') { // set up in a ring; a few more lie further out
      const ring = site(122, 74, null) ?? site(122, 74, null, undefined, 0, 74, true);
      if (ring) {
        for (let k = 0; k < 7; k++) { if (k === 4) continue; const a = (k / 7) * 6.283 + 0.35, b = art.relics.stones[(k * 2) % 3]; place({ x: Math.round(ring.x + Math.cos(a) * 50), y: Math.round(ring.y - 13 + Math.sin(a) * 15) }, b.img, 'thing', undefined, 0.42, b.h * 0.4); }
        home ??= ring; n -= 7;
      }
    }
    const pool = kind === 'yard' ? [{ img: art.yard, w: art.yard.width, h: art.yard.height, glow: null, lights: undefined }] : art.relics[kind];
    for (let k = 0; k < n && pool.length; k++) {
      const b = pool[k % pool.length], crop = b.w > 40 && !['stall', 'garden', 'laundry', 'stores'].includes(kind) ? 0.2 : 0;
      // camps and ruins keep together, loose things lie anywhere
      const p = site(b.w + 4, b.h + 2, homely.includes(kind) ? home : null, undefined, crop) ?? (homely.includes(kind) && k < 2 ? site(b.w + 4, b.h + 2, home, undefined, crop, b.h, true) : null);
      if (!p) continue;
      place(p, b.img, 'thing', b.glow ? (b as Built) : undefined, kind === 'reeds' ? 0 : 0.42, kind === 'reeds' ? 0 : b.h * 0.4);
      if (['tent', 'campfire', 'arch', 'stones', 'shed'].includes(kind)) home ??= p;
      if (kind === 'shed') stands(p, b.w, -15);
      if (kind === 'yard') yards.push({ x: p.x - b.w / 2, y: p.y - b.h, w: b.w, h: b.h });
    }
  };
  const homely: Relic[] = ['tent', 'pillar', 'wall', 'campfire', 'stones', 'well', 'cart', 'yard', 'shed', 'stall', 'garden', 'laundry', 'stores'];
  const yards: Rect[] = [], main = look.relics.filter(([k]) => ['arch', 'campfire', 'tent', 'well', 'stones', 'crag', 'shed', 'stall'].includes(k));
  for (const [k, n] of main) relic(k, n);
  const pasture = look.pasture ? site(PASTURE.w, PASTURE.h, home, undefined, 0.25) : null;
  if (pasture) {
    place({ x: pasture.x + 28, y: pasture.y - 24 }, art.haystack);
    place({ x: pasture.x - 20, y: pasture.y - 28 }, art.fence, 'thing', undefined, 0);
  }
  const away = (p: Pt) => (look.ponds > 1 ? 0 : home ? Math.min(160, Math.hypot(p.x - home.x, p.y - home.y)) : 0);
  const sizes = [[54, 21], [40, 16], [26, 11]];
  for (let k = 0, at = 0; k < look.ponds - (s.lake || s.bridges.length ? 1 : 0) && at < 3; ) {
    const [rx, ry] = sizes[at], p = site(rx * 2 + 14, ry * 2 + 14, null, away);
    if (!p) { at++; continue; }
    k++; if (k > 1) at = Math.max(at, 1);
    const q = { x: p.x, y: p.y - ry - 5, rx, ry };
    ponds.push(q);
    reedy(q, look.ponds > 1 ? 9 : 5);
  }
  for (const [k, n] of look.relics) if (!main.some(([q]) => q === k) && !(k === 'yard' && art.land.season === 'summer' && look.pasture && n < 3)) relic(k, n);

  const flat = [castleBox, ...taken];
  const paths = tracks(doors, s, (x, y) => s.inRiver(x, y) || pondAt(ponds, x, y, 0) < 1.6 || [...footing, ...feet].some((q) => x > q.x - 3 && x < q.x + q.w + 3 && y > q.y && y < q.y + q.h) || hits(castleBox, { x, y, w: 1, h: 1 }));
  const onPath = (x: number, y: number, pad: number) => paths.some((l) => l.some((p) => Math.abs(p.x - x) < pad && Math.abs(p.y - y) < pad * 0.7));

  // --- lanterns beside the road
  let along = 90, last: Pt | null = null;
  for (let i = 4; i < s.road.length - 4; i++) {
    const a = s.road[i];
    if (last) along += Math.hypot(a.x - last.x, a.y - last.y);
    last = a;
    if (along < 128) continue;
    const b = s.road[i + 4], len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    // always on the far side, so a post never stands in front of an enemy
    const side = b.x > a.x ? -1 : 1;
    const p = { x: Math.round(a.x - ((b.y - a.y) / len) * side * (roadHalf + 7)), y: Math.round(a.y + ((b.x - a.x) / len) * side * (roadHalf + 7)) };
    if (p.x < 6 || p.y < groundTop || p.x > W - 6 || p.y > H - 4 || distAt(p.x, p.y) < roadHalf + 4) continue;
    const post = { x: p.x - 8, y: p.y - 44, w: 16, h: 46 };
    if (props.some((q) => q.kind === 'lantern' && Math.hypot(q.x - p.x, q.y - p.y) < 80) || s.bridges.some((b) => Math.hypot(b.x - p.x, b.y - p.y) < 40)) continue;
    if (bodies.some((q) => hits(post, q)) || yards.some((q) => hits(post, q)) || hits({ x: p.x - 4, y: p.y - 6, w: 8, h: 6 }, castleBox)) continue;
    along = 0;
    place(p, art.lantern.img, 'lantern', art.lantern, 0.12, 22);
    taken.push(post);
  }

  // --- groves with open meadow between them
  const grove = makeNoise(s.seed + 3), species = makeNoise(s.seed + 17);
  const trees: Pt[] = [];
  const box = (t: TreeArt, x: number, y: number): Rect => ({ x: x - t.w * 0.42, y: y - t.h * 0.95, w: t.w * 0.84, h: t.h });
  const fits = (t: TreeArt, x: number, y: number) => {
    const b = box(t, x, y);
    if (onPath(x, y, t.kind === 'bush' ? t.w * 0.5 + 3 : 9)) return false;
    if (x > castleBox.x - 8 && x < castleBox.x + castleBox.w + 8 && y > castleBox.y && y - t.h < castleBox.y + castleBox.h) return false;
    return roadClear(b, 2) && !taken.some((q) => hits(b, q)) && !bodies.some((q) => hits(b, q))
      && pondAt(ponds, x, y, 0) >= 1.9 && !ponds.some((q) => hits(b, { x: q.x - q.rx, y: q.y - q.ry, w: q.rx * 2, h: q.ry * 2 }));
  };
  const plant = (t: TreeArt, x: number, y: number) => {
    if (t.kind === 'bare' && y > H - 2) return; // without its trunk it is only a tangle of twigs
    trees.push({ x, y });
    const a = air(y);
    props.push({ x, y, imgs: a ? t.imgs.map((q) => art.through(q, a, s.haze)) : t.imgs, phase: x * 0.02 + r() * 0.6, kind: 'tree', sheds: art.land.season !== 'spring' || t.accent });
    if (t.kind === 'bush') { shadows.push({ x: x + t.w * 0.12, y: y - 1, rx: t.w * 0.5, ry: t.w * 0.17, dx: 5, dy: 1 }); return; }
    const reach = t.h * 0.42; // trunk, then the crown's own shade further off
    shadows.push({ x: x + 1, y, rx: Math.max(2, t.w * 0.07), ry: 2, dx: reach, dy: reach * 0.2 });
    shadows.push({ x: x + reach * 0.75, y: y + reach * 0.15, rx: t.w * 0.42, ry: t.w * 0.14, dx: reach * 0.7, dy: reach * 0.14 });
    shadows.push({ x: x + 2, y, rx: t.w * 0.3, ry: t.w * 0.1 });
  };
  // full-grown trees need a lot of room, so they choose their places first
  const grown = art.trees.filter((t) => t.h > 84), want = Math.round(((W * (H - groundTop)) / 14000) * Math.min(1.25, (0.47 / look.grove) ** 3));
  const accent = art.land.accent;
  for (let k = 0; k < 500 && trees.length < want; k++) {
    const odd = r() < accent, pool = grown.filter((q) => q.accent === odd), t = pool[Math.floor(r() * pool.length)], x = Math.round(r() * W), y = Math.round(groundTop + 6 + r() * (H + 40 - groundTop));
    if (airAt(y, groundTop, H) > 0.5 && t.h > 105) continue; // distance shrinks trees
    if (fits(t, x, y) && !trees.some((q) => Math.hypot(q.x - x, (q.y - y) * 1.4) < 30)) plant(t, x, y);
  }
  const cell = 17;
  for (let gy = groundTop + 4; gy < H + 46; gy += cell * 0.8) for (let gx = -8; gx < W + 16; gx += cell) {
    const x = Math.round(gx + (r() - 0.5) * cell), y = Math.round(gy + (r() - 0.5) * cell * 0.7);
    const g = fbm(grove, x / 85, y / 70, 2);
    const rim = Math.max(0, 1 - Math.min(x, W - x) / 40) * 0.12;
    const roll = r(), pickRoll = r();
    const inGrove = g + rim > look.grove;
    if (roll > (inGrove ? 0.8 : 0.34 * (0.47 / look.grove) ** 3)) continue;
    const bushy = r() < (inGrove ? 0.16 : 0.3);
    const sp = species(x / 60, y / 50);
    const pool = art.trees.filter((t) =>
      bushy ? t.kind === 'bush' && (!t.accent || pickRoll < 0.12 + accent)
        : t.kind !== 'bush' && (pickRoll < accent ? t.accent : !t.accent && (sp < (art.land.snow ? Math.max(0.7, look.pines) : look.pines) ? t.kind === 'pine' : t.kind !== 'pine')));
    // a full-grown tree if it fits, otherwise the tallest young one that does
    const first = pool[Math.floor(r() * pool.length)];
    const t = fits(first, x, y) ? first : pool.filter((q) => q.h < first.h).sort((a, b) => b.h - a.h).find((q) => fits(q, x, y));
    if (!t || trees.some((q) => Math.hypot(q.x - x, (q.y - y) * 1.5) < (bushy ? 12 : 8 + t.w * 0.22))) continue;
    plant(t, x, y);
  }
  // tree lines on the horizon, each nearer one taller and clearer than the last
  for (const [row, step, gap] of [[0, 4, 5], [1, 3, 11]]) {
    const pool = row ? art.far.slice(3) : art.far.slice(0, 3);
    for (let x = -4; x < W + 8; x += gap + r() * gap * 1.4) {
      if (fbm(grove, x / 40 + 50 + row * 9, 3, 2) < (row ? 0.47 : 0.36)) continue;
      const t = pool[Math.floor(r() * pool.length)];
      props.push({ x: Math.round(x), y: Math.round(groundTop - 1 + row * 5 + r() * 4), imgs: [art.through(t.imgs[1], step, s.haze)], phase: 0, kind: 'tree' });
    }
  }
  // dark leaves along the bottom edge frame the view
  for (let x = -10 + r() * 30; x < W + 20; x += 34 + r() * 50) {
    const img = art.front[Math.floor(r() * art.front.length)], y = H + Math.round(img.height * (0.42 + r() * 0.2));
    const b = { x: x - img.width / 2, y: y - img.height, w: img.width, h: H - y + img.height };
    const middle = Math.abs(x / W - 0.5) < 0.22 && r() < 0.6; // thickest in the corners
    if (middle || !roadClear(b, 4) || bodies.some((q) => hits(b, q)) || flat.some((q) => hits(b, q))) continue;
    props.push({ x: Math.round(x), y, imgs: [img], phase: 0, kind: 'thing' });
  }

  // --- rocks and flower meadows in what is left
  for (let k = 0; k < Math.round(((W * H) / 6500) * look.rocks); k++) {
    const img = art.rocks[Math.floor(r() * art.rocks.length)];
    const p = { x: Math.round(r() * W), y: Math.round(groundTop + 20 + r() * (H - groundTop - 20)) };
    const b = { x: p.x - img.width / 2, y: p.y - img.height, w: img.width, h: img.height };
    if (!roadClear(b, 3) || hits(b, castleBox) || taken.some((q) => hits(b, q)) || bodies.some((q) => hits(b, q)) || pondAt(ponds, p.x, p.y, 0) < 1.7 || onPath(p.x, p.y, img.width * 0.5 + 4)) continue;
    place(p, img);
  }
  for (let k = 0; k < look.meadows * 6 && meadows.length < (art.land.flowers.length ? look.meadows : 0); k++) {
    const p = { x: r() * W, y: groundTop + 25 + r() * (H - groundTop - 25), r: 14 + r() * 16 };
    if (hits({ x: p.x - 6, y: p.y - 6, w: 12, h: 12 }, castleBox) || trees.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) < p.r).length > 1) continue;
    meadows.push(p);
  }
  // --- animals keep to open ground, hens close to a door, herons at the water's edge
  const critters: World['critters'] = [];
  for (const [kind, n] of look.critters) {
    if (art.land.snow && kind !== 'deer' && kind !== 'crow') continue;
    let herd: Pt | null = null;
    for (let k = 0, left = kind === 'hen' && !doors.length ? 0 : n; k < 700 && left > 0; k++) {
      const q = ponds[Math.floor(r() * ponds.length)], door: Pt | undefined = doors[k % Math.max(1, Math.min(2, doors.length))], a = r() * 6.283;
      const from: Pt | null = kind === 'hen' ? door : herd, far = kind === 'hen' ? 54 : kind === 'deer' ? 80 : 46;
      if (kind === 'heron' && !q) break;
      const p: Pt = kind === 'heron' ? { x: q.x + Math.cos(a) * q.rx * 0.84, y: q.y + Math.sin(a) * q.ry * 0.8 } : from ? { x: from.x + Math.cos(a) * far * (0.3 + r() * 0.7), y: from.y + 5 + Math.sin(a) * far * 0.4 } : { x: 30 + r() * (W - 60), y: groundTop + 24 + r() * (H - groundTop - 40) };
      const w = kind === 'deer' ? 40 : kind === 'heron' ? 18 : 12, h = kind === 'deer' ? 38 : kind === 'heron' ? 32 : 10, b = { x: p.x - w / 2, y: p.y - h, w, h };
      if (p.x < 14 || p.x > W - 14 || p.y < groundTop + 18 || p.y > H - 8 || !roadClear(b, kind === 'deer' ? 34 : 5) || bodies.some((f) => hits(f, b)) || hits(b, castleBox) || (p.y < gate.y && Math.abs(p.x - gate.x) < s.castle.half + 24) || s.avoid.some((f) => hits(f, b)) || s.inRiver(p.x, p.y) || (kind !== 'heron' && pondAt(ponds, p.x, p.y, 0) < 1.6)) continue;
      if (critters.some((c) => Math.hypot(c.x - p.x, (c.y - p.y) * 1.6) < w * (kind === 'deer' ? 1.5 : 1.1)) || props.some((c) => c.y > p.y - 4 && Math.abs(c.x - p.x) < c.imgs[0].width * 0.45 + 3 && c.y - c.imgs[0].height < p.y) || flat.some((f) => f !== castleBox && kind !== 'heron' && hits(f, { x: b.x - 8, y: p.y - 12, w: w + 16, h: 14 }))) continue;
      critters.push({ x: p.x, y: p.y, kind }); herd ??= p; left--;
    }
  }
  props.sort((a, b) => a.y - b.y);
  return { props, ponds, meadows, pasture, shadows, flat, fields, paths, critters };
}

/** Posts and beams along both sides of a bridge, in pieces, so that walkers pass between them. */
function railing(b: Pt & { dx: number; dy: number }, half: number): Prop[] {
  const out: Prop[] = [], step = 9;
  for (const side of [-1, 1]) for (let a = -22; a <= 22; a += step) {
    const at = (k: number) => ({ x: Math.round(b.x + b.dx * k - b.dy * side * (half + 1)), y: Math.round(b.y + b.dy * k + b.dx * side * (half + 1)) });
    const p = at(a), q = at(Math.min(23, a + step)), x0 = Math.min(p.x, q.x), y0 = Math.max(p.y, q.y), cv = document.createElement('canvas');
    cv.width = Math.abs(q.x - p.x) + 3; cv.height = Math.abs(q.y - p.y) + 14;
    const g = cv.getContext('2d')!, top = (y: number) => y - y0 + cv.height - 2;
    const n = Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y), 1);
    if (a + step <= 23) for (let k = 0; k <= n; k++) for (const [up, c] of [[10, C.wood[1]], [9, C.wood[3]], [5, C.wood[2]], [4, C.wood[4]]] as const) { g.fillStyle = c; g.fillRect(Math.round(p.x + ((q.x - p.x) * k) / n) - x0, Math.round(top(p.y + ((q.y - p.y) * k) / n)) - up, 2, 1); }
    g.fillStyle = C.wood[2]; g.fillRect(p.x - x0, top(p.y) - 12, 2, 13); g.fillStyle = C.wood[4]; g.fillRect(p.x - x0 + 2, top(p.y) - 11, 1, 12); g.fillStyle = C.wood[0]; g.fillRect(p.x - x0, top(p.y) - 12, 2, 1);
    out.push({ x: x0 + cv.width / 2, y: y0, imgs: [cv], phase: 0, kind: 'thing' });
  }
  return out;
}

/** The ways people wear in the grass between their doors and the road, winding around whatever stands there. */
function tracks(doors: Pt[], s: Site, blocked: (x: number, y: number) => boolean): Pt[][] {
  if (!doors.length) return [];
  const G = 6, gw: number = Math.ceil(s.W / G) + 1, gh = Math.ceil((s.H + 8) / G) + 1, whim = makeNoise(s.seed + 97);
  const cost = new Float32Array(gw * gh).fill(1e9), toll = new Float32Array(gw * gh), next = new Int32Array(gw * gh).fill(-1), queue: number[] = [];
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) toll[j * gw + i] = j * G < s.groundTop + 8 || blocked(i * G, j * G) ? 0 : 1 + whim(i / 4, j / 3) * 2.4;
  for (const p of s.road) { const i = Math.round(p.x / G), j = Math.round(p.y / G), o = j * gw + i; if (i < 0 || j < 0 || i >= gw || j >= gh || !toll[o] || !cost[o]) continue; cost[o] = 0; queue.push(o); }
  for (let h = 0; h < queue.length; h++) { // spreads out from the road until no way gets shorter
    const o = queue[h], x = o % gw;
    for (const [dx, dy, len] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1.2], [0, -1, 1.2], [1, 1, 1.5], [-1, 1, 1.5], [1, -1, 1.5], [-1, -1, 1.5]]) {
      const n = o + dx + dy * gw;
      if (x + dx < 0 || x + dx >= gw || n < 0 || n >= gw * gh || !toll[n]) continue;
      const c = cost[o] + toll[n] * len;
      if (c < cost[n] - 0.01) { cost[n] = c; next[n] = o; queue.push(n); }
    }
  }
  const out: Pt[][] = [];
  for (const d of doors) {
    let o = Math.max(0, Math.min(gh - 1, Math.ceil(d.y / G))) * gw + Math.max(0, Math.min(gw - 1, Math.round(d.x / G)));
    if (cost[o] > 130) continue; // too far, or cut off
    let line: Pt[] = [d];
    for (; o >= 0 && line.length < 200; o = next[o]) line.push({ x: (o % gw) * G, y: Math.floor(o / gw) * G });
    for (let k = 0; k < 3; k++) line = line.map((p, i) => (i && i < line.length - 1 ? { x: (line[i - 1].x + p.x * 2 + line[i + 1].x) / 4, y: (line[i - 1].y + p.y * 2 + line[i + 1].y) / 4 } : p));
    out.push(line.flatMap((p, i) => { const q = line[Math.min(line.length - 1, i + 1)]; return [0, 0.33, 0.66].map((k) => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k })); }));
  }
  return out;
}

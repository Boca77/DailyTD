// Decides where the scenery stands: groves, buildings, ponds, lanterns, clutter.
// Everything is placed in view px and keeps clear of the road, the defender spots,
// the castle and the HUD, so nothing hides the fight.
import { fbm, makeNoise, rng, type PixelCanvas } from '../art/pixel';
import { C } from '../art/palette';
import type { Land } from '../art/lands';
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
  land: Land;
  fence: Img; haystack: Img; stump: Img; log: Img; reeds: Img[];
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
  const veiled = new Map<Img, Map<string, Img>>();
  const through = (img: Img, step: number, haze: string): Img => {
    if (step <= 0) return img;
    let set = veiled.get(img);
    if (!set) veiled.set(img, (set = new Map()));
    let out = set.get(haze + step);
    if (!out) set.set(haze + step, (out = veil(img, haze, step * 0.085)));
    return out;
  };
  const flatImg = (pc: PixelCanvas) => toImage(land.dress(pc));
  const lit = (pc: PixelCanvas & { emissive: PixelCanvas; lights: Built['lights'] }): Built => ({ img: flatImg(pc), glow: toImage(pc.emissive), lights: pc.lights, w: pc.w, h: pc.h });
  const art = (shape: TreeKind, leaf: Leaf, seed: number, size: number): TreeArt => {
    const kind = land.bare && (shape === 'oak' || shape === 'tall') ? 'bare' : shape;
    const pc = tree(kind, land.leaves[leaf], seed, size);
    const img = toImage(pc);
    return { imgs: SWAY.map((a) => bent(img, a)), w: pc.w, h: pc.h, kind, accent: leaf === 'leafAutumn' };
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
  const landmark = lit(land.landmark === 'windmill' ? windmill(land.snow ? C.thatch : undefined) : land.landmark === 'chapel' ? chapel() : watchtower());
  yield;
  return {
    trees, far, landmark, land,
    yard: flatImg({ summer: haystack, autumn: pumpkins, winter: woodpile, spring: beehives }[land.season]()),
    // leaves close to the eye, almost black against the lit field behind them
    front: [[31, 2.5], [32, 3.1], [33, 2]].map(([sd, size]) => veil(toImage(tree('bush', land.leaves.leafDeep, sd, size)), '#12161a', 0.5)),
    through,
    rocks: [rock(1, 1.2), rock(2, 1.7), rock(3, 0.9), rock(4, 2.6), rock(5, 2.1)].map(flatImg),
    cottages: houses,
    lantern: lit(lantern()),
    fence: flatImg(fence(3)), haystack: flatImg(haystack()), stump: flatImg(stump()), log: flatImg(log()),
    reeds: [1, 2, 3].map((s) => flatImg(reeds(s))),
  };
}

/** Room kept for the sheep. */
export const PASTURE = { w: 100, h: 50 };

export type Site = {
  seed: number; W: number; H: number; groundTop: number; haze: string;
  gate: Pt; spots: Pt[]; road: Pt[]; roadHalf: number;
  distAt: (x: number, y: number) => number;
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
  const props: Prop[] = [], ponds: Pond[] = [], shadows: Shadow[] = [], meadows: World['meadows'] = [];
  const taken: Rect[] = [];
  const castleBox: Rect = { x: gate.x - 114, y: gate.y - 150, w: 228, h: 156 };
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

  // --- a hamlet: windmill, cottages, a pasture; and a pond in another clearing
  const lm = art.landmark, turning = art.land.landmark === 'windmill'; // sails need room beyond the picture
  const [lw, lh, lt] = turning ? [86, 120, 136] : [lm.w * 0.94, lm.h * 0.95, lm.h + 4];
  const mill = site(lw, lh, null, undefined, 0.2, lt) ?? site(lw, lh, null, undefined, 0.2, lt, true) ?? site(lw, lh, null, undefined, 0.42, lm.h - 10, true);
  if (mill) place(mill, lm.img, turning ? 'windmill' : 'thing', lm, 0.36, 62);
  let home = mill;
  for (const [k, c] of art.cottages.entries()) {
    const p = site(c.w * 0.92, c.h * 0.95, home, undefined, 0.24) ?? (k ? null : site(c.w * 0.92, c.h * 0.95, home, undefined, 0.24, c.h, true));
    if (p) { place(p, c.img, 'cottage', c, 0.42, 44); home ??= p; }
  }
  const pasture = site(PASTURE.w, PASTURE.h, home, undefined, 0.25);
  if (pasture) {
    place({ x: pasture.x + 28, y: pasture.y - 24 }, art.haystack);
    place({ x: pasture.x - 20, y: pasture.y - 28 }, art.fence, 'thing', undefined, 0);
  }
  const yards: Rect[] = [];
  for (let k = 0; k < (art.land.season === 'summer' ? 0 : 2); k++) { const p = site(art.yard.width + 4, art.yard.height + 4, home); if (p) { place(p, art.yard); yards.push({ x: p.x - art.yard.width / 2, y: p.y - art.yard.height, w: art.yard.width, h: art.yard.height }); } }
  const away = (p: Pt) => (home ? Math.min(160, Math.hypot(p.x - home.x, p.y - home.y)) : 0);
  for (const [rx, ry] of [[54, 21], [40, 16], [26, 11]]) {
    const p = site(rx * 2 + 14, ry * 2 + 14, null, away);
    if (!p) continue;
    const q = { x: p.x, y: p.y - ry - 5, rx, ry };
    ponds.push(q);
    for (const [k, a] of [2.6, 3.3, 3.9, 5.6, 0.3].entries()) place({ x: Math.round(q.x + Math.cos(a) * q.rx * 1.05), y: Math.round(q.y + Math.sin(a) * q.ry * 1.05 + 4) }, art.reeds[k % 3], 'thing', undefined, 0);
    break;
  }
  for (const [img, n] of [[art.log, 2], [art.stump, 3]] as const) {
    for (let k = 0; k < n; k++) { const p = site(img.width + 6, img.height + 2, null); if (p) place(p, img); }
  }

  const flat = [castleBox, ...taken];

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
  const grown = art.trees.filter((t) => t.h > 84), want = Math.round((W * (H - groundTop)) / 14000);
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
    const inGrove = g + rim > 0.47;
    if (roll > (inGrove ? 0.8 : 0.34)) continue;
    const bushy = r() < (inGrove ? 0.16 : 0.3);
    const sp = species(x / 60, y / 50);
    const pool = art.trees.filter((t) =>
      bushy ? t.kind === 'bush' && (!t.accent || pickRoll < 0.12 + accent)
        : t.kind !== 'bush' && (pickRoll < accent ? t.accent : !t.accent && (sp < (art.land.bare ? 0.7 : 0.52) ? t.kind === 'pine' : t.kind !== 'pine')));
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
  for (let k = 0; k < Math.round((W * H) / 6500); k++) {
    const img = art.rocks[Math.floor(r() * art.rocks.length)];
    const p = { x: Math.round(r() * W), y: Math.round(groundTop + 20 + r() * (H - groundTop - 20)) };
    const b = { x: p.x - img.width / 2, y: p.y - img.height, w: img.width, h: img.height };
    if (!roadClear(b, 3) || hits(b, castleBox) || taken.some((q) => hits(b, q)) || bodies.some((q) => hits(b, q)) || pondAt(ponds, p.x, p.y, 0) < 1.7) continue;
    place(p, img);
  }
  for (let k = 0; k < 40 && meadows.length < (art.land.flowers.length ? 7 : 0); k++) {
    const p = { x: r() * W, y: groundTop + 25 + r() * (H - groundTop - 25), r: 14 + r() * 16 };
    if (hits({ x: p.x - 6, y: p.y - 6, w: 12, h: 12 }, castleBox) || trees.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) < p.r).length > 1) continue;
    meadows.push(p);
  }
  props.sort((a, b) => a.y - b.y);
  return { props, ponds, meadows, pasture, shadows, flat };
}

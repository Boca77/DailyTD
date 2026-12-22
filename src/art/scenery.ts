// The castle (the player's keep) and large set pieces, 3/4 top-down view.
import { LitCanvas, ditherPick, makeNoise, rng, shadeOf, type Ramp } from './pixel';
import { C } from './palette';
import { ivy, window_ } from './building';
import { cragTone, leafMass, tree } from './foliage';

/** Wall-mounted torch: flame glows and casts light. */
function torch(pc: LitCanvas, x: number, y: number, frame: number): void {
  pc.rect(x, y, 2, 4, C.wood[4]);
  pc.rect(x - 1, y, 4, 1, C.steel[4]);
  const f = frame % 2;
  pc.glow(x, y - 1, C.fire[2]); pc.glow(x + 1, y - 1, C.fire[3]);
  pc.glow(x, y - 2, C.fire[1]); pc.glow(x + 1, y - 2 - f, C.fire[2]);
  pc.glow(x + (f ? 0 : 1), y - 3 - f, C.fire[0]);
  pc.light(x + 1, y - 2, 26, C.fire[2]);
}

/** One of the 5 try banners: long and red while the try is left, a grey stub once it is lost. */
function banner(pc: LitCanvas, x: number, y: number, up: boolean, frame: number): void {
  const w = 7, h = up ? 20 : 7;
  pc.rect(x - 1, y - 1, w + 2, 1, C.wood[4]);
  pc.set(x - 2, y - 1, C.gold[1]); pc.set(x + w + 1, y - 1, C.gold[2]);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const notch = up ? h - 1 - Math.abs(3 - i) * -1 - 3 : h; // swallowtail
    if (up && j > notch) continue;
    if (!up && j >= h - 1 && i % 2) continue; // torn edge
    const fold = Math.sin((i + j * 0.25 + frame * 1.6) * 1.1) * 0.08;
    const trim = up && (i === 0 || i === w - 1);
    pc.set(x + i, y + j, ditherPick(trim ? C.gold : up ? C.cloth : C.stone, (up ? 0.36 : 0.55) + i * 0.035 + fold, x + i, y + j, 0.2));
  }
  if (up) for (const [i, j] of [[3, 5], [2, 6], [4, 6], [1, 7], [3, 7], [5, 7], [2, 8], [3, 8], [4, 8]]) pc.set(x + i, y + j, C.gold[1]); // crown
}

/** Pennant on a pole that ripples over 4 frames. */
function flag(pc: LitCanvas, x: number, y: number, frame: number, pole = 12, len = 13): void {
  pc.rect(x, y, 1, pole, C.wood[4]);
  pc.set(x, y - 1, C.gold[0]);
  for (let i = 0; i < len; i++) {
    if (i > len * 0.6 && (i * 5 + Math.floor(frame / 2)) % 4 === 0) continue; // tattered tail
    const wave = Math.round(Math.sin(i * 0.65 - (frame * Math.PI) / 2) * (0.4 + i * 0.09));
    const half = 3.2 * (1 - i / (len + 2));
    for (let j = -Math.round(half); j <= Math.round(half); j++) {
      const lit = Math.cos(i * 0.65 - (frame * Math.PI) / 2);
      pc.set(x + 1 + i, y + 3 + wave + j, ditherPick(C.cloth, 0.38 - lit * 0.16 + (j + 3) * 0.03, x + i, y + j, 0.2));
    }
  }
}

/** Darken what is already painted: the shadow a tower or roof throws on the wall behind it. */
function castShadow(pc: LitCanvas, x0: number, x1: number, y0: number, y1: number, slant = 0, amount = 0.45): void {
  for (let y = y0; y < y1; y++) {
    const dx = Math.min(1, (y - y0) / Math.max(1, slant)); // the shadow's top edge runs down to the right
    for (let x = Math.floor(x0); x < x0 + (x1 - x0) * (slant ? dx : 1); x++) {
      const c = pc.get(x, y);
      if (c) pc.set(x, y, shadeOf(c, amount * (1 - ((x - x0) / (x1 - x0)) * 0.35)));
    }
  }
}

/**
 * Weathered rubble. Every stone is one cell of a jittered grid with its own tone; joints
 * open into small black pits. `wrap` maps x around a cylinder so stones narrow at its edges.
 */
function masonry(
  pc: LitCanvas, x0: number, x1: number, y0: number, y1: number, shade: (x: number, y: number) => number, seed: number,
  opts: { mask?: (x: number, y: number) => boolean; wrap?: (x: number) => number; moss?: number } = {},
): void {
  const r = rng(seed), noise = makeNoise(seed), SW = 4.6, SH = 3.4;
  const cells = new Map<number, [number, number, number]>();
  const cell = (i: number, j: number) => {
    const k = (j + 500) * 5000 + i + 500;
    let c = cells.get(k);
    if (!c) { c = [(i + 0.5 + (j & 1 ? 0.5 : 0) + (r() - 0.5) * 0.7) * SW, (j + 0.5 + (r() - 0.5) * 0.6) * SH, r()]; cells.set(k, c); }
    return c;
  };
  for (let y = Math.floor(y0); y < y1; y++) for (let x = Math.floor(x0); x < x1; x++) {
    if (opts.mask && !opts.mask(x, y)) continue;
    const u = opts.wrap ? opts.wrap(x) : x, v = y;
    const gi = Math.floor(u / SW), gj = Math.floor(v / SH);
    let d1 = 1e9, d2 = 1e9, best: [number, number, number] = [0, 0, 0];
    for (let j = -1; j <= 1; j++) for (let i = -2; i <= 1; i++) {
      const c = cell(gi + i, gj + j);
      const d = Math.hypot((u + 0.5 - c[0]) / SW, (v + 0.5 - c[1]) / SH);
      if (d < d1) { d2 = d1; d1 = d; best = c; } else if (d < d2) d2 = d;
    }
    let t = shade(x, y) + (best[2] - 0.5) * 0.26 + (noise(u / 12, v / 12) - 0.5) * 0.24;
    if (d2 - d1 < 0.13) t += best[2] > 0.62 ? 0.38 : 0.16; // joint, here and there a pit
    else if (v + 0.5 < best[1] && u + 0.5 < best[0] + 0.6) t -= 0.1; // lit upper-left corner
    let ramp: Ramp = C.castle;
    const up = (y1 - y) / (y1 - y0); // 0 at the foot of the wall
    if (opts.moss && noise(u * 0.25 + 40, v * 0.25) * opts.moss > 0.4 + up * 0.6) { ramp = C.moss; t = 0.3 + t * 0.7; }
    pc.set(x, y, ditherPick(ramp, t, x, y, 0.3));
  }
}

/** Hard sun from the left: the lit band sits left of centre and the right third falls into black. */
const cylShadeAt = (cx: number, rx: number, base = 0.14) => (x: number) => {
  const n = (x + 0.5 - cx) / rx;
  const s = Math.max(0, Math.min(1, (n + 0.15) / 0.85));
  return base + (n < -0.8 ? 0.14 : n < -0.62 ? 0.05 : 0) + s * s * (3 - 2 * s) * 0.72;
};

/** Pointed tile roof with curved tile rows. */
function tileCone(pc: LitCanvas, cx: number, top: number, base: number, rx: number): void {
  const ry = rx * 0.32, h = base - top, sh = cylShadeAt(cx, rx, 0.16);
  for (let y = top; y <= base + ry; y++) {
    const p = Math.min(1, (y - top) / h);
    const hw = y > base ? rx * Math.sqrt(Math.max(0, 1 - ((y - base) / ry) ** 2)) : rx * (p * 0.86 + p * p * 0.14); // slight flare at the eaves
    for (let x = Math.floor(cx - hw); x < Math.ceil(cx + hw); x++) {
      const n = (x + 0.5 - cx) / Math.max(1, hw);
      const row = y - Math.round(Math.sqrt(Math.max(0, 1 - n * n)) * ry * p); // rows bend around the cone
      let t = cylShadeAt(0, 1, 0.16)(n - 0.5) * 0.9 + sh(x) * 0.1;
      if (((row % 3) + 3) % 3 === 2) t += 0.2;
      else if ((x * 7 + Math.floor(row / 3) * 5) % 5 === 0) t += 0.14;
      else if ((x * 3 + row * 11) % 7 === 0) t -= 0.12; // odd tiles catch the sun
      if (y >= base + ry - 2.5 - (1 - Math.sqrt(Math.max(0, 1 - n * n))) * ry) t += 0.16;
      pc.set(x, y, ditherPick(C.roofTile, t, x, y, 0.2));
    }
  }
}

type Tower = { x: number; rx: number; top: number; bottom: number; roof?: number; /** eaves hang over the parapet instead of rising inside it */ eaves?: boolean; seed: number; moss?: number; dim?: number; shadow?: number };

/**
 * Round tower seen slightly from above: a flared battlement ring whose far side and
 * floor are visible, with an optional tiled cone rising from inside it.
 */
function tower(pc: LitCanvas, o: Tower): void {
  const { x: cx, rx, top, bottom, seed } = o, dim = o.dim ?? 0;
  const RX = rx + 2.5, RY = RX * 0.34;
  const bow = (x: number, r: number, ry: number) => ry * Math.sqrt(Math.max(0, 1 - ((x + 0.5 - cx) / r) ** 2));
  castShadow(pc, cx + rx, cx + rx + (o.shadow ?? 9), top + 6, bottom, 12, 0.62);
  const sh = cylShadeAt(cx, rx, 0.15 + dim);
  masonry(pc, cx - rx, cx + rx, top, bottom + rx * 0.34 + 1, (x, y) => sh(x) + Math.max(0, 1 - (y - top - 6) / 9) * 0.26, seed, {
    moss: o.moss, mask: (x, y) => y <= bottom + bow(x, rx, rx * 0.34),
    wrap: (x) => Math.asin(Math.max(-1, Math.min(1, (x + 0.5 - cx) / rx))) * rx * 1.1,
  });
  // far side of the ring and the floor inside it
  const ringShade = cylShadeAt(cx, RX, 0.1 + dim);
  for (let x = Math.floor(cx - RX); x < Math.ceil(cx + RX); x++) {
    const b = bow(x, RX, RY);
    const k = Math.floor(Math.asin(Math.max(-1, Math.min(1, (x + 0.5 - cx) / RX))) * RX + 200);
    if (k % 6 < 3) for (let y = Math.round(top - b - 4); y < top; y++) pc.set(x, y, C.castle[4 + (dim > 0.05 ? 1 : 0)]);
    for (let y = Math.round(top - b); y <= top + b; y++) pc.set(x, y, C.castle[6]);
  }
  if (o.roof && !o.eaves) {
    // a short drum inside the battlements carries the cone
    masonry(pc, cx - rx * 0.72, cx + rx * 0.72, top - 7, top + 3, cylShadeAt(cx, rx * 0.72, 0.2 + dim), seed + 1);
    tileCone(pc, cx, top - o.roof, top - 7, rx * 0.95);
    pc.set(Math.floor(cx), top - o.roof - 1, C.roofTile[5]);
  }
  // near side: merlons, lit rim, corbels and the shadow under them
  for (let x = Math.floor(cx - RX); x < Math.ceil(cx + RX); x++) {
    const b = Math.round(bow(x, RX, RY)), y0 = top + b;
    const k = Math.floor(Math.asin(Math.max(-1, Math.min(1, (x + 0.5 - cx) / RX))) * RX + 200);
    const merlon = !o.eaves && k % 6 < 4, t = ringShade(x);
    for (let j = merlon ? -4 : 0; j < 5; j++) {
      const lip = j === (merlon ? -4 : 0) ? -0.16 : 0;
      const seam = (k % 6 === 3 && j < 0) || (j === 2 && k % 5 !== 0) ? 0.16 : 0;
      pc.set(x, y0 + j, ditherPick(C.castle, t + lip + seam, x, y0 + j, 0.2));
    }
    for (let j = 5; j < 8; j++) {
      const corbel = k % 4 < 2 && j < 7;
      const c = pc.get(x, y0 + j);
      if (corbel && c) pc.set(x, y0 + j, ditherPick(C.castle, t + 0.12 + (j - 5) * 0.16, x, y0 + j, 0.2));
      else if (c) pc.set(x, y0 + j, shadeOf(c, 0.7));
    }
  }
  if (o.roof && o.eaves) {
    for (let x = Math.floor(cx - RX); x < cx + RX; x++) { // shade under the eaves
      const y0 = Math.round(top + bow(x, RX, RY));
      for (let j = 0; j < 3; j++) { const c = pc.get(x, y0 + j); if (c) pc.set(x, y0 + j, shadeOf(c, 0.6 - j * 0.18)); }
    }
    tileCone(pc, cx, top - o.roof, top - 2, RX + 1.5);
    pc.set(Math.floor(cx), top - o.roof - 1, C.roofTile[5]);
  }
}

/** Straight wall with a walkway behind its battlements. */
function curtain(pc: LitCanvas, x0: number, x1: number, top: number, bottom: number, seed: number, dim = 0, moss = 0): void {
  const sh = (x: number, y: number) => 0.26 + dim + ((x - x0) / (x1 - x0)) * 0.22 + (y < top + 9 ? 0.2 : 0) + Math.max(0, (y - bottom + 12) / 12) * 0.25;
  pc.rect(x0, top - 4, x1 - x0, 4, C.castle[5]); // walkway in shade
  masonry(pc, x0, x1, top, bottom, sh, seed, { moss });
  for (let x = x0; x < x1; x++) {
    const k = x - x0, merlon = k % 7 < 4;
    for (let j = merlon ? -5 : -1; j < 3; j++) {
      const lip = j === (merlon ? -5 : -1) ? -0.16 : 0;
      pc.set(x, top + j, ditherPick(C.castle, 0.16 + dim + ((x - x0) / (x1 - x0)) * 0.12 + lip + (merlon && k % 7 === 3 && j < 0 ? 0.2 : 0), x, top + j, 0.2));
    }
    if (k % 4 < 2) pc.set(x, top + 3, C.castle[3]); else pc.set(x, top + 3, C.castle[5]);
  }
}

function slit(pc: LitCanvas, x: number, y: number, h = 5): void {
  pc.rect(x, y, 2, h, C.castle[7]);
  pc.rect(x + 2, y, 1, h, C.castle[3]);
}

/** The crag the castle stands on: upright slabs of rock breaking through dark scrub. */
function hill(pc: LitCanvas, cx: number, half: number, crown: number, foot: number): void {
  const noise = makeNoise(97), tone = cragTone(98), r = rng(99);
  const topAt = (x: number) => {
    const n = Math.abs((x + 0.5 - cx) / half);
    return crown + n ** 2.4 * (foot - crown - 6) + (noise(x / 6, 3) - 0.5) * 11 * n;
  };
  for (let x = Math.floor(cx - half); x < cx + half; x++) {
    const n = Math.abs((x + 0.5 - cx) / half), top = topAt(x);
    const bot = foot - n ** 7 * 8 + (noise(x / 5, 9) - 0.5) * 4;
    for (let y = Math.floor(top); y < bot; y++) {
      const depth = (y - top) / Math.max(1, bot - top);
      const bare = noise(x / 13 + 3, y / 12) + noise(x / 5, y / 6) * 0.3;
      if (bare > 0.52) pc.set(x, y, ditherPick(C.crag, tone(x, y) + 0.04 + depth * 0.14 + ((x - cx) / half) * 0.12, x, y, 0.35));
      else pc.set(x, y, C.leafGreen[bare > 0.42 ? 5 : 6]);
    }
  }
  // scrub fills every hollow, thickest along the foot
  const scrub: { x: number; y: number; r: number }[] = [];
  for (let k = 0; k < 520 && scrub.length < 74; k++) {
    const x = cx + (r() * 2 - 1) * (half - 5), top = topAt(x), y = top + 3 + r() * (foot - top - 6);
    if (Math.abs(x - cx) < 20 + (y - crown) * 0.05 || noise(x / 13 + 3, y / 12) > (y > foot - 14 ? 0.68 : 0.52)) continue;
    scrub.push({ x, y, r: 3 + r() * 3.4 });
  }
  leafMass(pc, scrub, C.leafGreen, 101, { density: 0.95 });
}

/** Bonfire on the open tower. */
function beacon(pc: LitCanvas, x: number, y: number, frame: number): void {
  pc.rect(x - 4, y, 9, 2, C.steel[5]); pc.rect(x - 3, y + 2, 7, 1, C.steel[4]);
  const hs = [[3, 6, 9, 11, 8, 6, 2], [2, 5, 10, 9, 10, 5, 3], [3, 7, 8, 12, 7, 6, 2], [2, 6, 9, 10, 9, 4, 3]][frame % 4];
  hs.forEach((h, i) => {
    for (let k = 0; k < h; k++) {
      const core = 1 - Math.abs(i - 3) / 4 - k / 14;
      pc.glow(x - 3 + i, y - 1 - k, C.fire[Math.max(0, Math.min(5, Math.round(4.2 - core * 5)))]);
    }
  });
  pc.light(x, y - 4, 52, C.fire[2]);
}

/**
 * Castle sprite size. anchorY is the row of the road under the hill; the gate's
 * threshold sits `climb` px above it, up the ramp.
 */
export const CASTLE = { w: 220, h: 196, anchorY: 206, climb: 40, frames: 4 };

/** Everything that never moves, painted once: the walls, and the greenery in front of them. */
type Still = { walls: LitCanvas; front: LitCanvas };
let still: Still | null = null;
type Dress = (pc: LitCanvas) => LitCanvas;
/** Paint the parts that never move ahead of time, yielding between towers. `dress` puts them in the day's season. */
export function* prepareCastle(dress: Dress = (pc) => pc): Generator<void, void> {
  const s = yield* stonework();
  still = { walls: dress(s.walls), front: dress(s.front) };
}

/** The keep on its hill. Its 5 banners show the tries left today. */
export function castle(triesLeft = 5, frame = 0): LitCanvas {
  if (!still) for (const _ of prepareCastle()); // straight through
  const { walls, front } = still!, pc = new LitCanvas(CASTLE.w, CASTLE.h);
  pc.data = walls.data.slice();
  pc.emissive.data = walls.emissive.data.slice();
  pc.lights = walls.lights.slice();
  beacon(pc, 138, 31, frame);
  flag(pc, 84, 3, frame, 10, 14);
  flag(pc, 57, 34, frame + 1, 9, 11);
  flag(pc, 174, 41, frame + 2, 9, 11);
  flag(pc, 22, 62, frame + 1, 10, 12);
  flag(pc, 200, 66, frame + 3, 10, 12);
  const gc = CASTLE.w / 2 + 1;
  torch(pc, gc - 18, 138, frame);
  torch(pc, gc + 17, 138, frame + 1);
  // the 5 try banners
  [36, 52, gc - 3, 155, 175].forEach((x, i) => banner(pc, x, i === 2 ? 97 : 136, i < triesLeft, frame + i));
  pc.paste(front, 0, 0);
  return pc;
}

function* stonework(): Generator<void, Still> {
  const { w: W, h: H } = CASTLE, cx = W / 2;
  const pc = new LitCanvas(W, H);
  const base = 164; // foot of the outer walls

  hill(pc, cx, 108, 146, 194);
  yield;

  // --- far row: tallest towers, a shade darker so the front stands out
  tower(pc, { x: 57, rx: 9, top: 66, bottom: 132, roof: 23, eaves: true, seed: 11, dim: 0.07 });
  yield;
  tower(pc, { x: 174, rx: 9, top: 74, bottom: 132, roof: 24, eaves: true, seed: 12, dim: 0.07 });
  yield;
  tower(pc, { x: 84, rx: 14, top: 42, bottom: 130, roof: 33, seed: 13, dim: 0.03, shadow: 14 });
  yield;
  tower(pc, { x: 138, rx: 17, top: 34, bottom: 130, seed: 14, dim: 0.03, shadow: 16 });
  yield;
  for (const [x, y] of [[80, 62], [86, 84], [133, 56], [142, 78], [56, 84], [173, 92]]) window_(pc, x, y, 2, 6, C.windowGlow, C.castle);
  ivy(pc, 126, 70, 44, 8); ivy(pc, 150, 92, 30, 5);

  // --- middle row: inner wall, round keep, hall
  curtain(pc, 48, 182, 104, 146, 21, 0.06, 0.2);
  yield;
  tower(pc, { x: 111, rx: 15, top: 66, bottom: 124, roof: 18, eaves: true, seed: 22, dim: 0.01, shadow: 12 });
  yield;
  window_(pc, 104, 80, 3, 6, C.windowGlow, C.castle); window_(pc, 113, 80, 3, 6, C.windowGlow, C.castle);
  tower(pc, { x: 156, rx: 9, top: 100, bottom: 146, roof: 20, eaves: true, seed: 23, shadow: 10 });
  yield;
  window_(pc, 154, 116, 2, 6, C.windowGlow, C.castle);

  // hall with a hipped tile roof, standing forward of the inner wall
  castShadow(pc, 80, 92, 108, 154, 10, 0.65);
  masonry(pc, 50, 80, 108, base, (x, y) => (x < 70 ? 0.24 : 0.72) + (y < 116 ? 0.2 : 0), 24, { moss: 0.3 });
  const eave = (x: number) => 110 - (x > 70 ? Math.round((x - 70) * 0.18) : 0);
  for (let y = 90; y <= 112; y++) for (let x = 46; x < 85; x++) {
    const p = (y - 90) / 20, l = 58 - p * 12, r2 = 68 + p * 16, ridge = 68 + p * 3;
    if (x < l || x >= r2 || y > eave(x) + 1) continue;
    const row = Math.floor((y - 90) / 3);
    const t = (x < ridge ? 0.2 + (x - l) * 0.008 : 0.7) + ((y - 90) % 3 === 2 ? 0.14 : (x + row * 2) % 4 === 0 ? 0.07 : 0) + (y >= eave(x) ? 0.14 : 0) - (y === 90 ? 0.14 : 0);
    pc.set(x, y, ditherPick(C.roofTile, t, x, y, 0.2));
  }
  castShadow(pc, 50, 80, 112, 117, 0, 0.5);
  window_(pc, 55, 118, 2, 6, C.windowGlow, C.castle); window_(pc, 63, 118, 2, 6, C.windowGlow, C.castle);

  // --- front row: outer walls, corner towers, gatehouse
  curtain(pc, 22, 64, 128, base - 2, 31, 0.02, 0.8);
  yield;
  curtain(pc, 124, 200, 128, base - 2, 32, 0.02, 0.8);
  yield;
  tower(pc, { x: 22, rx: 10, top: 98, bottom: base - 4, roof: 26, eaves: true, seed: 33, moss: 0.7 });
  yield;
  tower(pc, { x: 200, rx: 10, top: 102, bottom: base - 4, roof: 26, eaves: true, seed: 34, moss: 0.7, shadow: 0 });
  yield;
  slit(pc, 19, 118); slit(pc, 24, 138); slit(pc, 197, 122); slit(pc, 202, 142); slit(pc, 167, 142); slit(pc, 187, 142);

  // the gatehouse is sized to the people and monsters that pass through it
  masonry(pc, cx - 23, cx + 25, 94, base, (_x, y) => 0.26 + (y < 102 ? 0.1 : 0), 35);
  curtain(pc, cx - 23, cx + 25, 94, 102, 36);
  yield;
  tower(pc, { x: cx - 25, rx: 10, top: 90, bottom: base - 2, seed: 37, moss: 0.4, shadow: 7 });
  yield;
  tower(pc, { x: cx + 27, rx: 10, top: 88, bottom: base - 2, roof: 24, eaves: true, seed: 38, moss: 0.4, shadow: 11 });
  yield;
  slit(pc, cx - 27, 112); slit(pc, cx - 25, 136); slit(pc, cx + 26, 110); slit(pc, cx + 28, 134);
  ivy(pc, 141, 120, 38, 9); ivy(pc, 45, 134, 26, 15); ivy(pc, 194, 116, 40, 17); ivy(pc, 80, 114, 42, 19);

  // deep arch, half-raised portcullis and the warm courtyard behind it
  const gc = cx + 1, gT = 117, gw = 14;
  for (let y = gT; y < base; y++) for (let x = gc - gw; x < gc + gw; x++) {
    const nx = (x + 0.5 - gc) / gw;
    const archTop = gT + 12 * (1 - Math.sqrt(Math.max(0, 1 - nx * nx)));
    if (y < archTop) continue;
    if (y < archTop + 2 || Math.abs(nx) > 0.88) { pc.set(x, y, C.castle[(Math.floor(x / 2) + Math.floor(y / 3)) % 3 ? 1 : 3]); continue; }
    if (y < archTop + 4.5 || nx < -0.68) { pc.set(x, y, C.castle[6]); continue; } // thickness of the wall
    const bar = (x - gc + 21) % 5 === 0, rail = (y - gT) % 6 === 5, foot = base - 24;
    if (y < foot && (bar || rail)) pc.set(x, y, C.steel[bar ? 4 : 5]);
    else if (y < foot + 3 && bar) pc.set(x, y, C.steel[3]);
    else pc.nightGlow(x, y, C.castle[y > base - 7 ? 6 : 7], ditherPick(C.windowGlow, 0.4 + (y - gT) * 0.009 + Math.abs(nx) * 0.3, x, y, 0.4));
  }
  pc.light(gc, base - 16, 54, C.windowGlow[2]);

  // --- stony track winding down from the gate to the road
  const lump = makeNoise(55);
  for (let y = base - 1; y < H; y++) {
    const k = (y - base) / (H - base);
    const mid = gc + Math.sin(k * Math.PI) * -6, half = 13 + k * 3 + (lump(3, y / 3) - 0.5) * 3;
    for (let x = Math.floor(mid - half - 3); x <= mid + half + 2; x++) {
      const e = Math.abs(x + 0.5 - mid) / half;
      if (y > H - 6 && lump(x / 2.5, y / 2) < (y - H + 6) / 7) continue; // crumbles into the road
      if (e > 1) { pc.set(x, y, C.grass[e > 1.12 ? 4 : 5]); continue; }
      const st = lump(x / 1.7, y / 1.3);
      const t = 0.36 + (e > 0.78 ? 0.18 : 0) + (st > 0.66 ? -0.24 : st < 0.3 ? 0.24 : 0) + (k < 0.12 ? 0.25 : 0) + ((x - mid) / half) * 0.1;
      pc.set(x, y, ditherPick(C.dirt, t, x, y, 0.5));
    }
  }

  // --- greenery rooted in the crags, larger toward the viewer
  const front = new LitCanvas(W, H);
  const plant = (kind: 'pine' | 'bush', x: number, y: number, size: number, seed: number) => {
    const p = tree(kind, kind === 'pine' ? C.leafPine : C.leafGreen, seed, size);
    front.paste(p, Math.round(x - p.w / 2), Math.round(y - p.h));
  };
  plant('pine', 21, 188, 0.62, 3); plant('pine', 13, 192, 0.8, 1); plant('pine', 198, 189, 0.62, 5); plant('pine', 207, 193, 0.82, 2);
  plant('bush', 144, 178, 0.8, 21); plant('bush', 76, 180, 0.75, 22); plant('bush', 154, 188, 0.9, 23); plant('bush', 66, 190, 0.85, 24);
  plant('pine', 40, 188, 0.6, 4); plant('pine', 180, 190, 0.6, 10);
  return { walls: pc, front };
}

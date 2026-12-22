// The castle (the player's keep) and large set pieces, 3/4 top-down view.
import type { CastleSize } from '../game/stage';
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
 * Castle sprite sizes. The road under the hill runs 10 px below the picture; the gate's
 * threshold sits `climb` px above it, up the ramp.
 */
export const CASTLE = { size: { keep: { w: 168, h: 170 }, castle: { w: 220, h: 196 }, fortress: { w: 284, h: 222 } } as Record<CastleSize, { w: number; h: number }>, climb: 40, frames: 4 };

/** What moves on each castle: bonfire, flags [x, y, pole, length] and the 5 try banners [x, y]. Positions as in stonework(). */
const MOVING: Record<CastleSize, { beacon: [number, number]; flags: [number, number, number, number][]; banners: [number, number][] }> = {
  keep: { beacon: [134, 57], flags: [[90, 34, 9, 12], [41, 82, 9, 11], [179, 86, 9, 11]], banners: [[52, 138], [64, 138], [108, 97], [150, 138], [161, 138]] },
  castle: { beacon: [138, 31], flags: [[84, 3, 10, 14], [57, 34, 9, 11], [174, 41, 9, 11], [22, 62, 10, 12], [200, 66, 10, 12]], banners: [[36, 136], [52, 136], [108, 97], [155, 136], [175, 136]] },
  fortress: { beacon: [139, 7], flags: [[84, -21, 10, 15], [54, 18, 9, 12], [176, 24, 9, 12], [22, 62, 10, 12], [200, 66, 10, 12], [-14, 52, 10, 13], [234, 56, 10, 13]], banners: [[36, 136], [52, 136], [108, 97], [155, 136], [175, 136]] },
};

/** Everything that never moves, painted once: the walls, and the greenery in front of them. */
type Still = { walls: LitCanvas; front: LitCanvas };
let still: (Still & { size: CastleSize }) | null = null;
type Dress = (pc: LitCanvas) => LitCanvas;
/** Paint the parts that never move ahead of time, yielding between towers. `dress` puts them in the day's season. */
export function* prepareCastle(size: CastleSize, dress: Dress = (pc) => pc): Generator<void, void> {
  const s = yield* stonework(size);
  still = { size, walls: dress(s.walls), front: dress(s.front) };
}

/** The keep on its hill. Its 5 banners show the tries left today. */
export function castle(triesLeft = 5, frame = 0, size: CastleSize = 'castle'): LitCanvas {
  if (still?.size !== size) for (const _ of prepareCastle(size)); // straight through
  const { walls, front } = still!, { w, h } = CASTLE.size[size], pc = new LitCanvas(w, h), dx = w / 2 - 110, dy = h - 196, m = MOVING[size];
  pc.data = walls.data.slice();
  pc.emissive.data = walls.emissive.data.slice();
  pc.lights = walls.lights.slice();
  beacon(pc, m.beacon[0] + dx, m.beacon[1] + dy, frame);
  m.flags.forEach(([x, y, pole, len], i) => flag(pc, x + dx, y + dy, frame + i, pole, len));
  torch(pc, 93 + dx, 138 + dy, frame);
  torch(pc, 128 + dx, 138 + dy, frame + 1);
  m.banners.forEach(([x, y], i) => banner(pc, x + dx, y + dy, i < triesLeft, frame + i));
  pc.paste(front, 0, 0);
  return pc;
}

/** Hall with a hipped tile roof, standing forward of the inner wall. */
function hall(pc: LitCanvas, dx: number, dy: number): void {
  castShadow(pc, 80 + dx, 92 + dx, 108 + dy, 154 + dy, 10, 0.65);
  masonry(pc, 50 + dx, 80 + dx, 108 + dy, 164 + dy, (x, y) => (x - dx < 70 ? 0.24 : 0.72) + (y - dy < 116 ? 0.2 : 0), 24, { moss: 0.3 });
  const eave = (x: number) => 110 - (x > 70 ? Math.round((x - 70) * 0.18) : 0);
  for (let y = 90; y <= 112; y++) for (let x = 46; x < 85; x++) {
    const p = (y - 90) / 20, l = 58 - p * 12, r2 = 68 + p * 16, ridge = 68 + p * 3;
    if (x < l || x >= r2 || y > eave(x) + 1) continue;
    const row = Math.floor((y - 90) / 3);
    const t = (x < ridge ? 0.2 + (x - l) * 0.008 : 0.7) + ((y - 90) % 3 === 2 ? 0.14 : (x + row * 2) % 4 === 0 ? 0.07 : 0) + (y >= eave(x) ? 0.14 : 0) - (y === 90 ? 0.14 : 0);
    pc.set(x + dx, y + dy, ditherPick(C.roofTile, t, x, y, 0.2));
  }
  castShadow(pc, 50 + dx, 80 + dx, 112 + dy, 117 + dy, 0, 0.5);
  window_(pc, 55 + dx, 118 + dy, 2, 6, C.windowGlow, C.castle); window_(pc, 63 + dx, 118 + dy, 2, 6, C.windowGlow, C.castle);
}

/** Every position is given as on the 220 x 196 px castle, and moved to its place on the other two. */
function* stonework(size: CastleSize): Generator<void, Still> {
  const { w: W, h: H } = CASTLE.size[size], cx = W / 2, dx = cx - 110, dy = H - 196;
  const pc = new LitCanvas(W, H);
  const base = 164 + dy; // foot of the outer walls
  const round = (o: Tower) => tower(pc, { ...o, x: o.x + dx, top: o.top + dy, bottom: o.bottom + dy });
  const straight = (x0: number, x1: number, top: number, bottom: number, seed: number, dim: number, moss: number) => curtain(pc, x0 + dx, x1 + dx, top + dy, bottom + dy, seed, dim, moss);
  const lights = (w: number, list: number[][]) => { for (const [x, y] of list) window_(pc, x + dx, y + dy, w, 6, C.windowGlow, C.castle); };
  const slits = (list: number[][]) => { for (const [x, y] of list) slit(pc, x + dx, y + dy); };
  const green = (list: number[][]) => { for (const [x, y, len, seed] of list) ivy(pc, x + dx, y + dy, len, seed); };

  hill(pc, cx, cx - 2, 146 + dy, 194 + dy);
  yield;

  if (size === 'keep') {
    // one great tower and its stair turret behind a low ring wall
    round({ x: 90, rx: 12, top: 74, bottom: 132, roof: 31, seed: 13, dim: 0.04, shadow: 13 });
    yield;
    round({ x: 134, rx: 17, top: 60, bottom: 134, seed: 14, dim: 0.02, shadow: 14 });
    yield;
    lights(2, [[87, 92], [129, 82], [138, 100]]); green([[122, 92, 34, 8]]);
    straight(60, 164, 114, 148, 21, 0.06, 0.4);
    yield;
    straight(42, 80, 130, 162, 31, 0.02, 0.9); straight(140, 178, 130, 162, 32, 0.02, 0.9);
    yield;
    round({ x: 41, rx: 9, top: 112, bottom: 160, roof: 20, eaves: true, seed: 33, moss: 0.8 });
    yield;
    round({ x: 179, rx: 9, top: 116, bottom: 160, roof: 20, eaves: true, seed: 34, moss: 0.8, shadow: 0 });
    yield;
    slits([[38, 130], [42, 146], [177, 134], [181, 148]]);
  } else {
    if (size === 'fortress') {
      // a wider, higher back row
      round({ x: 24, rx: 11, top: 66, bottom: 140, seed: 51, dim: 0.09, shadow: 12 });
      yield;
      round({ x: 206, rx: 12, top: 60, bottom: 140, seed: 52, dim: 0.09, shadow: 12 });
      yield;
      straight(-8, 230, 104, 150, 53, 0.09, 0.3);
      yield;
      lights(2, [[22, 84], [204, 80], [207, 98]]);
    }
    const up = size === 'fortress' ? 1 : 0; // the inner towers rise higher on the fortress
    // --- far row: tallest towers, a shade darker so the front stands out
    round({ x: 57 - up * 3, rx: 9 + up, top: 66 - up * 15, bottom: 132, roof: 23, eaves: true, seed: 11, dim: 0.07 });
    yield;
    round({ x: 174 + up * 2, rx: 9 + up, top: 74 - up * 16, bottom: 132, roof: 24, eaves: true, seed: 12, dim: 0.07 });
    yield;
    round({ x: 84, rx: 14 + up, top: 42 - up * 22, bottom: 130, roof: 33 + up * 3, seed: 13, dim: 0.03, shadow: 14 });
    yield;
    round({ x: 138 + up, rx: 17 + up * 2, top: 34 - up * 24, bottom: 130, seed: 14, dim: 0.03, shadow: 16 });
    yield;
    lights(2, [[80, 62], [86, 84], [133, 56], [142, 78], [56, 84], [173, 92]]);
    green([[126, 70, 44, 8], [150, 92, 30, 5]]);

    // --- middle row: inner wall, round keep, hall
    straight(48, 182, 104, 146, 21, 0.06, 0.2);
    yield;
    round({ x: 111, rx: 15, top: 66, bottom: 124, roof: 18, eaves: true, seed: 22, dim: 0.01, shadow: 12 });
    yield;
    lights(3, [[104, 80], [113, 80]]);
    round({ x: 156, rx: 9, top: 100, bottom: 146, roof: 20, eaves: true, seed: 23, shadow: 10 });
    yield;
    lights(2, [[154, 116]]);

    hall(pc, dx, dy);

    // --- front row: outer walls, corner towers, gatehouse
    straight(22, 64, 128, 162, 31, 0.02, 0.8);
    yield;
    straight(124, 200, 128, 162, 32, 0.02, 0.8);
    yield;
    round({ x: 22, rx: 10, top: 98, bottom: 160, roof: 26, eaves: true, seed: 33, moss: 0.7 });
    yield;
    round({ x: 200, rx: 10, top: 102, bottom: 160, roof: 26, eaves: true, seed: 34, moss: 0.7, shadow: 0 });
    yield;
    slits([[19, 118], [24, 138], [197, 122], [202, 142], [167, 142], [187, 142]]);
    if (size === 'fortress') {
      // a second ring of walls to both sides
      straight(-14, 14, 124, 162, 54, 0.02, 0.9); straight(208, 234, 124, 162, 55, 0.04, 0.9);
      yield;
      round({ x: -14, rx: 13, top: 92, bottom: 161, roof: 30, eaves: true, seed: 56, moss: 0.8 });
      yield;
      round({ x: 234, rx: 13, top: 96, bottom: 161, roof: 30, eaves: true, seed: 57, moss: 0.8, shadow: 0 });
      yield;
      slits([[-18, 116], [-12, 138], [230, 120], [236, 142]]); lights(2, [[4, 138], [218, 138]]); green([[-6, 118, 40, 21], [240, 124, 32, 22]]);
    }
  }

  // the gatehouse is sized to the people and monsters that pass through it
  masonry(pc, cx - 23, cx + 25, 94 + dy, base, (_x, y) => 0.26 + (y < 102 + dy ? 0.1 : 0), 35);
  curtain(pc, cx - 23, cx + 25, 94 + dy, 102 + dy, 36);
  yield;
  round({ x: 85, rx: 10, top: 90, bottom: 162, seed: 37, moss: 0.4, shadow: 7 });
  yield;
  round({ x: 137, rx: 10, top: 88, bottom: 162, roof: 24, eaves: true, seed: 38, moss: 0.4, shadow: 11 });
  yield;
  slits([[83, 112], [85, 136], [136, 110], [138, 134]]);
  green([[141, 120, 38, 9], [80, 114, 42, 19]]);
  if (size !== 'keep') green([[45, 134, 26, 15], [194, 116, 40, 17]]);

  // deep arch, half-raised portcullis and the warm courtyard behind it
  const gc = cx + 1, gT = 117 + dy, gw = 14;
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
  const e = cx - 110; // how much further out the edges are
  plant('pine', 21 + dx - e, 188 + dy, 0.62, 3); plant('pine', 13 + dx - e, 192 + dy, 0.8, 1); plant('pine', 198 + dx + e, 189 + dy, 0.62, 5); plant('pine', 207 + dx + e, 193 + dy, 0.82, 2);
  plant('bush', 144 + dx, 178 + dy, 0.8, 21); plant('bush', 76 + dx, 180 + dy, 0.75, 22); plant('bush', 154 + dx, 188 + dy, 0.9, 23); plant('bush', 66 + dx, 190 + dy, 0.85, 24);
  if (size !== 'keep') { plant('pine', 40 + dx, 188 + dy, 0.6, 4); plant('pine', 180 + dx, 190 + dy, 0.6, 10); }
  if (size === 'fortress') { plant('pine', 16 + dx, 190 + dy, 0.7, 6); plant('pine', 206 + dx, 192 + dy, 0.7, 7); plant('bush', 24 + dx, 192 + dy, 0.9, 25); plant('bush', 196 + dx, 190 + dy, 0.85, 26); }
  return { walls: pc, front };
}

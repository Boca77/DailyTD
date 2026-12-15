// Shared painting helpers for buildings and creatures (v2 art).
import { LitCanvas, PixelCanvas, ditherPick, makeNoise, rng, type Ramp } from './pixel';
import { C } from './palette';

/** Sphere-lit blob, dithered across a long ramp. bias shifts darker (+) or lighter (-). */
export function blob(pc: PixelCanvas, cx: number, cy: number, rx: number, ry: number, ramp: Ramp, bias = 0, dither = 0.7): void {
  const x0 = Math.floor(cx - rx), x1 = Math.ceil(cx + rx);
  const y0 = Math.floor(cy - ry), y1 = Math.ceil(cy + ry);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
    const d = nx * nx + ny * ny;
    if (d > 1) continue;
    let t = 0.36 + (nx * 0.5 + ny * 0.72) * 0.4 + bias;
    if (d > 0.72 && nx * 0.5 + ny * 0.72 > 0.2) t += 0.1; // core shadow on the rim
    pc.set(x, y, ditherPick(ramp, t, x, y, dither));
  }
}

/** Filled polygon shaded by a function returning t (0 light .. 1 dark). */
export function shadedPoly(pc: PixelCanvas, pts: [number, number][], ramp: Ramp, t: (x: number, y: number) => number, dither = 0.7): void {
  pc.poly(pts, (x, y) => ditherPick(ramp, t(x, y), x, y, dither));
}

/**
 * Brick texture over a region. shade(x) gives the base tone across the
 * surface (for cylinders, darker toward the right edge).
 */
export function bricks(
  pc: PixelCanvas,
  x0: number, y0: number, w: number, h: number,
  ramp: Ramp,
  shade: (x: number, y: number) => number,
  seed: number,
  opts: { bw?: number; bh?: number; mask?: (x: number, y: number) => boolean; moss?: number } = {},
): void {
  const bw = opts.bw ?? 6, bh = opts.bh ?? 3;
  const r = rng(seed);
  const noise = makeNoise(seed);
  const tone = new Map<string, number>();
  for (let y = y0; y < y0 + h; y++) {
    const row = Math.floor((y - y0) / bh);
    const off = row % 2 ? Math.floor(bw / 2) : 0;
    for (let x = x0; x < x0 + w; x++) {
      if (opts.mask && !opts.mask(x, y)) continue;
      const col = Math.floor((x - x0 + off) / bw);
      const key = `${row},${col}`;
      if (!tone.has(key)) tone.set(key, (r() - 0.5) * 0.14);
      const lx = (x - x0 + off) % bw, ly = (y - y0) % bh;
      let t = shade(x, y) + tone.get(key)!;
      if (ly === bh - 1 || lx === bw - 1) t += 0.2; // mortar
      else if (ly === 0) t -= 0.08; // lit top edge of each brick
      let ramp2 = ramp;
      // moss creeping up from the bottom and in cracks
      const mossAmt = opts.moss ?? 0;
      if (mossAmt > 0) {
        const fromBottom = 1 - (y - y0) / h;
        if (noise(x * 0.3, y * 0.3) * mossAmt > 0.42 + fromBottom * 0.55) { ramp2 = C.leafGreen; t = t * 0.5 + 0.38; }
      }
      pc.set(x, y, ditherPick(ramp2, t, x, y, 0.5));
    }
  }
}

/** Upright cylinder shading: 0 at the lit left third, darker to the right. */
export const cylT = (cx: number, rx: number, base = 0.2, span = 0.55) => (x: number) => {
  const nx = (x + 0.5 - cx) / rx;
  return base + (nx < -0.6 ? 0.08 : 0) + Math.max(0, nx + 0.35) * span;
};

/** Conical shingle roof. apex at (cx, top), base ellipse at y=base with radius rx. */
export function coneRoof(pc: PixelCanvas, cx: number, top: number, base: number, rx: number, ramp: Ramp, seed: number): void {
  const ry = Math.max(2, rx * 0.28);
  const sh = cylT(cx, rx, 0.15, 0.6);
  const h = base - top;
  for (let y = top; y <= base + ry; y++) {
    const p = Math.min(1, (y - top) / h);
    let hw = rx * p;
    if (y > base) hw = rx * Math.sqrt(Math.max(0, 1 - ((y - base) / ry) ** 2));
    for (let x = Math.floor(cx - hw); x < Math.ceil(cx + hw); x++) {
      // shingle rows: scallops every 4px, staggered
      const row = Math.floor((y - top) / 3);
      const lx = (x + (row % 2 ? 2 : 0)) & 3;
      let t = sh(x);
      if ((y - top) % 3 === 2) t += 0.16;
      else if (lx === 0) t += 0.08;
      if ((y - top) % 3 === 0 && lx === 2) t -= 0.08;
      if (y > base - 1) t += 0.1; // eaves shadow
      pc.set(x, y, ditherPick(ramp, t, x, y, 0.5));
    }
  }
  void seed;
}

/** Arched window with warm light (glows at night). */
export function window_(pc: LitCanvas, x: number, y: number, w: number, h: number, glow: Ramp = C.windowGlow, frameRamp: Ramp = C.stone): void {
  for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) {
    const corner = j === -1 && (i === -1 || i === w);
    if (corner) continue;
    const edge = i === -1 || i === w || j === -1 || j === h;
    if (edge) pc.set(x + i, y + j, frameRamp[j === h ? 1 : 5]);
  }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const t = j / h * 0.6 + (i === w - 1 ? 0.2 : 0);
    pc.glow(x + i, y + j, ditherPick(glow, t, x + i, y + j, 0.6));
  }
  if (w >= 3) for (let j = 0; j < h; j++) pc.glow(x + Math.floor(w / 2), y + j, glow[3]); // mullion
  pc.light(x + w / 2, y + h / 2, 10 + w * 2, glow[1]);
}

/** Ivy hanging over a wall. */
export function ivy(pc: PixelCanvas, x: number, y: number, len: number, seed: number): void {
  const r = rng(seed);
  let cx = x;
  for (let k = 0; k < len; k++) {
    cx += r() < 0.3 ? (r() < 0.5 ? -1 : 1) : 0;
    const yy = y + k;
    if (pc.get(cx, yy) === null) continue;
    pc.set(cx, yy, C.leafGreen[4]);
    if (r() < 0.55) pc.set(cx + (r() < 0.5 ? -1 : 1), yy, C.leafGreen[r() < 0.5 ? 2 : 3]);
    if (r() < 0.2) pc.set(cx + (r() < 0.5 ? -2 : 2), yy, C.leafGreen[1]);
  }
}

/** Darkened ellipse under an object (contact shadow), only on empty pixels' ground. */
export function contactShadow(pc: PixelCanvas, cx: number, cy: number, rx: number, ry: number, color = '#10102860'): void {
  pc.ellipse(cx, cy, rx, ry, (nx, ny) => (nx * nx + ny * ny > 0.75 && (Math.floor(cx + nx * rx) + Math.floor(cy + ny * ry)) % 2 ? null : color));
}

// ---- structures shared by the castle and props

/** Round cobble base the tower stands on. */
export function baseRing(pc: LitCanvas, cx: number, cy: number, rx: number, ry: number): void {
  for (let y = Math.floor(cy - ry); y <= cy + ry + 2; y++) {
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
      const top = nx * nx + ny * ny <= 1;
      const side = !top && y > cy && nx * nx + ((y - 2.5 - cy) / ry) ** 2 <= 1;
      if (!top && !side) continue;
      const cob = ((x >> 1) + (y >> 1) * 3) % 4 === 0;
      const t = side ? 0.65 : 0.25 + nx * 0.2 + ny * 0.15 + (cob ? 0.14 : 0);
      pc.set(x, y, ditherPick(C.cobble, t, x, y, 0.6));
    }
  }
}

/** Brick cylinder with a rounded bottom. */
export function cylinderBody(pc: LitCanvas, cx: number, rx: number, top: number, bottom: number, ramp: Ramp, seed: number, moss = 0): void {
  const ry = rx * 0.3;
  const mask = (x: number, y: number) => {
    const nx = (x + 0.5 - cx) / rx;
    if (Math.abs(nx) > 1) return false;
    return y >= top && y <= bottom + ry * Math.sqrt(1 - nx * nx);
  };
  bricks(pc, Math.floor(cx - rx), top, Math.ceil(rx * 2) + 1, bottom - top + Math.ceil(ry) + 1, ramp, cylT(cx, rx), seed, { mask, moss });
}

export function door(pc: LitCanvas, x: number, y: number, w: number, h: number): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const arch = j < 2 && (i < 1 || i >= w - 1);
    if (arch) continue;
    const edge = i === 0 || i === w - 1 || (j === 0) || (j === 1 && (i === 1 || i === w - 2));
    const plank = i % 2 === 0;
    pc.set(x + i, y + j, edge ? C.stone[4] : ditherPick(C.wood, plank ? 0.45 : 0.62, x + i, y + j, 0.4));
  }
  pc.set(x + w - 3, y + Math.floor(h * 0.55), C.gold[1]);
}

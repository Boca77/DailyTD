import { LitCanvas, type PixelCanvas, ditherPick, makeNoise, rng, type Ramp } from './pixel';
import { C } from './palette';

export type Puff = { x: number; y: number; r: number };

/** One sprig of leaves: sunlit on top, falling into shade beneath. `tone` indexes the ramp. */
export function sprig(pc: PixelCanvas, x: number, y: number, tone: number, ramp: Ramp, big: boolean): void {
  const at = (dx: number, dy: number, t: number) => pc.set(x + dx, y + dy, ramp[Math.max(0, Math.min(ramp.length - 1, t))]);
  if (big) {
    at(0, 0, tone); at(1, 0, tone);
    at(-1, 1, tone + 1); at(0, 1, tone); at(1, 1, tone + 1); at(2, 1, tone + 2);
    at(0, 2, tone + 2); at(1, 2, tone + 3);
  } else { at(0, 0, tone); at(1, 0, tone + 1); at(0, 1, tone + 2); }
}

/**
 * Foliage the way the reference paints it: masses of near-black shade with sprigs of
 * leaves catching the sun on their upper left. The gaps between sprigs stay dark.
 */
export function leafMass(pc: PixelCanvas, puffs: Puff[], ramp: Ramp, seed: number, o: { squash?: number; density?: number; light?: number } = {}): void {
  const r = rng(seed), noise = makeNoise(seed + 1), sq = o.squash ?? 0.88, n = ramp.length;
  const top = Math.min(...puffs.map((p) => p.y - p.r)), bottom = Math.max(...puffs.map((p) => p.y + p.r));
  for (const p of [...puffs].sort((a, b) => a.y - b.y)) {
    for (let y = Math.floor(p.y - p.r); y <= p.y + p.r; y++) for (let x = Math.floor(p.x - p.r); x <= p.x + p.r; x++) {
      const nx = (x + 0.5 - p.x) / p.r, ny = (y + 0.5 - p.y) / (p.r * sq);
      if (nx * nx + ny * ny > 0.6 + noise(x * 0.8, y * 0.8) * 0.55) continue;
      pc.set(x, y, ramp[nx * 0.5 + ny * 0.8 > 0.1 ? n - 1 : n - 2]);
    }
    const sprigs = Array.from({ length: Math.round(p.r * p.r * 0.5 * (o.density ?? 1)) }, () => {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.98;
      return { nx: Math.cos(a) * d, ny: Math.sin(a) * d };
    }).sort((a, b) => a.ny - b.ny);
    for (const s of sprigs) {
      const sun = -(s.nx * 0.55 + s.ny * 0.75); // 1 facing the sun .. -1 in shade
      const y = p.y + s.ny * p.r * sq;
      const low = (y - top) / Math.max(1, bottom - top);
      const t = 3.1 - sun * 2.5 + (low - 0.45) * 2 + (r() - 0.5) * 1.8 - (o.light ?? 0);
      if (t > n - 1.6) continue;
      sprig(pc, Math.round(p.x + s.nx * p.r), Math.round(y), Math.max(0, Math.round(t)), ramp, r() < 0.7);
    }
  }
}

function trunk(pc: LitCanvas, cx: number, top: number, bottom: number, w: number, seed: number, bark: Ramp = C.bark): void {
  for (let y = top; y <= bottom; y++) {
    const flare = y > bottom - 5 ? ((y - (bottom - 5)) / 5) ** 2 * 3 : 0; // roots
    const half = w / 2 + flare, sway = Math.sin(y * 0.12 + seed) * 0.8;
    for (let x = Math.floor(cx - half + sway); x < Math.ceil(cx + half + sway); x++) {
      const nx = (x + 0.5 - (cx + sway)) / half;
      let t = 0.2 + (nx + 1) * 0.42 + Math.max(0, 1 - (y - top) / 12) * 0.45;
      if ((x * 5 + Math.floor((y + x) / 4)) % 4 === 0) t += 0.16; // bark grooves
      pc.set(x, y, ditherPick(bark, t, x, y, 0.4));
    }
  }
}

export type TreeKind = 'oak' | 'pine' | 'bush' | 'tall' | 'bare';

/** A leafless tree, twigs and all, with snow lying along its boughs. `ramp` gives the snow. */
function bare(ramp: Ramp, seed: number, u: number): LitCanvas {
  const r = rng(seed), edge = makeNoise(seed + 2), w = Math.round(62 * u), h = Math.round(72 * u), pc = new LitCanvas(w, h);
  const bough = (x: number, y: number, a: number, len: number, thick: number): void => {
    const bend = (r() - 0.5) * 0.05;
    for (let k = 0; k < len; k++) {
      if (Math.hypot((x - w / 2) / (w * 0.47), (y - h * 0.36) / (h * 0.35)) > 1 - edge(a * 3, len) * 0.22 && y < h * 0.6) return; // a rounded, ragged crown
      x += Math.cos(a); y += Math.sin(a); a += bend + (r() - 0.5) * 0.16;
      const q = thick * (1 - (k / len) * 0.4);
      if (q < 1.2) pc.set(x, y, C.bark[r() < 0.3 ? 2 : 3]);
      else for (let i = 0; i < q; i++) pc.set(x - q / 2 + i, y, ditherPick(C.bark, 0.24 + (i / q) * 0.6, x + i, y, 0.4));
    }
    if (len < 4) return;
    const n = thick > 2.4 ? 3 : 2;
    for (let k = 0; k < n; k++) {
      let b = a + (k / (n - 1) - 0.5) * (0.95 + r() * 0.5) + (r() - 0.5) * 0.3;
      b += (-Math.PI / 2 - b) * 0.07; // twigs reach up
      bough(x, y, b, len * (0.62 + r() * 0.16), thick * 0.64);
    }
  };
  trunk(pc, w / 2, Math.round(h * 0.56), h - 2, 5.6 * u, seed);
  for (const [a, len] of [[-2.4, 12], [-1.85, 13], [-1.35, 13], [-0.75, 12]]) bough(w / 2, h * (0.6 + r() * 0.03), a, len * u, 3.6 * u);
  const src = pc.data.slice();
  for (let y = 1; y < h * 0.8; y++) for (let x = 0; x < w; x++) if (src[y * w + x] && !src[(y - 1) * w + x] && r() < 0.5) pc.set(x, y, ramp[r() < 0.6 ? 0 : 1]);
  return pc;
}

export function tree(kind: TreeKind, ramp: Ramp, seed: number, size = 1): LitCanvas {
  const r = rng(seed), u = size;
  if (kind === 'bare') return bare(ramp, seed, u);
  if (kind === 'pine') {
    // a dark, ragged spire; only the left tips of its boughs catch light
    const w = Math.round(32 * u), h = Math.round(72 * u);
    const pc = new LitCanvas(w, h);
    const cx = w / 2, n = ramp.length;
    trunk(pc, cx, h - 10, h - 2, Math.max(2, 4 * u), seed);
    for (let y = 1; y < h - 5; y++) {
      const k = y / (h - 5);
      const tier = (y % Math.max(4, Math.round(8 * u))) / Math.max(4, Math.round(8 * u)); // boughs step out and back in
      const half = (w / 2 - 1) * (0.05 + k * 0.72 + tier * 0.23 * Math.min(1, k * 2));
      const l = half * (0.78 + r() * 0.24), q = half * (0.78 + r() * 0.24);
      for (let x = Math.round(cx - l); x < cx + q; x++) pc.set(x, y, ramp[x < cx - l * 0.3 ? n - 2 : n - 1]);
    }
    pc.set(Math.floor(cx), 0, ramp[n - 2]);
    for (let k = 0; k < w * h * 0.13; k++) {
      const x = Math.floor(r() * w), y = 2 + Math.floor((k / (w * h * 0.13)) * (h - 10));
      if (pc.get(x, y) === null) continue;
      const nx = (x - cx) / (w / 2);
      const t = 3.2 + nx * 4.2 + (r() - 0.5) * 2 + (y / h) * 0.7;
      if (t > n - 1.7) continue;
      const tone = Math.max(0, Math.round(t));
      // needles hang down and outward
      pc.tint(x, y, ramp[tone]); pc.tint(x - 1, y + 1, ramp[tone]); pc.tint(x, y + 1, ramp[Math.min(n - 1, tone + 1)]); pc.tint(x + 1, y + 1, ramp[Math.min(n - 1, tone + 2)]);
    }
    return pc;
  }
  if (kind === 'bush') {
    const w = Math.round(30 * u), h = Math.round(20 * u);
    const pc = new LitCanvas(w, h);
    leafMass(pc, [
      { x: 15 * u, y: 8 * u, r: 7.4 * u }, { x: 8 * u, y: 12 * u, r: 6.8 * u }, { x: 22 * u, y: 12 * u, r: 6.8 * u }, { x: 15 * u, y: 13 * u, r: 6.4 * u },
    ], ramp, seed);
    return pc;
  }
  const tall = kind === 'tall';
  const w = Math.round((tall ? 40 : 60) * u), h = Math.round((tall ? 78 : 68) * u);
  const pc = new LitCanvas(w, h);
  const cx = w / 2;
  const j = () => (r() - 0.5) * 4 * u;
  trunk(pc, cx, Math.round((tall ? 38 : 34) * u), h - 2, (tall ? 4 : 6.5) * u, seed);
  if (tall) {
    leafMass(pc, [
      { x: cx + j(), y: 12 * u, r: 10 * u }, { x: cx - 6 * u + j(), y: 23 * u, r: 11 * u }, { x: cx + 7 * u + j(), y: 26 * u, r: 10 * u },
      { x: cx - 6 * u + j(), y: 38 * u, r: 11.5 * u }, { x: cx + 6 * u + j(), y: 41 * u, r: 11 * u }, { x: cx + j(), y: 50 * u, r: 9 * u },
    ], ramp, seed);
  } else {
    for (const dir of [-1, 1]) for (let k = 0; k < 14 * u; k++) for (let b = 0; b < 2; b++) pc.set(cx + dir * k * 0.95, 51 * u - k * 0.8 + b, C.bark[dir < 0 && !b ? 2 : 4]);
    leafMass(pc, [
      { x: cx + j(), y: 14 * u, r: 13 * u }, { x: cx - 13 * u + j(), y: 21 * u + j(), r: 12 * u }, { x: cx + 13 * u + j(), y: 22 * u + j(), r: 12 * u },
      { x: cx - 19 * u, y: 33 * u + j(), r: 10 * u }, { x: cx + 19 * u, y: 34 * u + j(), r: 10 * u },
      { x: cx - 6 * u + j(), y: 33 * u, r: 12 * u }, { x: cx + 8 * u + j(), y: 37 * u, r: 11 * u },
    ], ramp, seed);
  }
  return pc;
}

/**
 * Tone of weathered crag at a pixel: upright slabs, sunlit on their rounded upper left,
 * running down into black clefts. Returns 0 (light) .. 1 (dark).
 */
export function cragTone(seed: number): (x: number, y: number) => number {
  const r = rng(seed), noise = makeNoise(seed + 5), SW = 6.5, SH = 10;
  const cells = new Map<number, [number, number, number]>();
  const cell = (i: number, j: number) => {
    const k = (j + 500) * 4000 + i + 500;
    let c = cells.get(k);
    if (!c) { c = [(i + 0.5 + (r() - 0.5) * 0.9) * SW, (j + 0.5 + (r() - 0.5) * 0.9) * SH, r()]; cells.set(k, c); }
    return c;
  };
  return (x, y) => {
    let d1 = 1e9, d2 = 1e9, b: [number, number, number] = [0, 0, 0];
    const lx = x + (noise(x / 5, y / 7) - 0.5) * 4;
    const gi = Math.floor(lx / SW), gj = Math.floor(y / SH);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const c = cell(gi + i, gj + j);
      const d = Math.hypot((lx - c[0]) / SW, (y - c[1]) / SH);
      if (d < d1) { d2 = d1; d1 = d; b = c; } else if (d < d2) d2 = d;
    }
    const ux = (lx - b[0]) / SW, uy = (y - b[1]) / SH;
    let t = 0.36 + ux * 0.62 + uy * 0.5 + (b[2] - 0.5) * 0.28 + (noise(x * 0.9, y * 0.5) - 0.5) * 0.3;
    if (d2 - d1 < 0.12) t += 0.4;
    return t;
  };
}

/** Rock outcrop with scrub growing out of its foot and clefts. */
export function rock(seed: number, size = 1): LitCanvas {
  const r = rng(seed);
  const w = Math.round(22 * size), h = Math.round(17 * size);
  const pc = new LitCanvas(w, h);
  const noise = makeNoise(seed), tone = cragTone(seed + 3);
  for (let x = 1; x < w - 1; x++) {
    const n = Math.abs((x + 0.5) / w - 0.46) * 2;
    const top = h * (0.06 + n ** 1.7 * 0.62) + (noise(x / 3.2, 2) - 0.4) * h * 0.34;
    const foot = h - 1 - n ** 3 * h * 0.2;
    for (let y = Math.max(0, Math.floor(top)); y < foot; y++) {
      const t = tone(x, y) + ((x / w) - 0.45) * 0.5 + ((y - top) / h) * 0.3 - (y - top < 2 ? 0.16 : 0);
      pc.set(x, y, ditherPick(C.crag, t, x, y, 0.35));
    }
  }
  if (size > 0.7) leafMass(pc, [
    { x: w * 0.14, y: h * 0.88, r: h * 0.2 }, { x: w * 0.55, y: h * 0.96, r: h * 0.17 }, { x: w * 0.84, y: h * 0.84, r: h * 0.22 },
    ...(r() < 0.6 ? [{ x: w * (0.3 + r() * 0.4), y: h * 0.5, r: h * 0.13 }] : []),
  ], C.leafGreen, seed + 9);
  return pc;
}

/** Small ground props drawn straight onto the terrain. */
export function grassTuft(seed: number, ramp: Ramp = C.grass): LitCanvas {
  const r = rng(seed);
  const pc = new LitCanvas(7, 6);
  const blades = 3 + Math.floor(r() * 3);
  for (let i = 0; i < blades; i++) {
    const x = 1 + Math.floor(r() * 5), hgt = 2 + Math.floor(r() * 4);
    for (let k = 0; k < hgt; k++) pc.set(x + (k > 2 ? (i % 2 ? 1 : -1) : 0), 5 - k, k === hgt - 1 ? ramp[1] : ramp[3 + (k === 0 ? 1 : 0)]);
  }
  return pc;
}

export function flower(seed: number, petals: readonly string[] = [C.bone[1], C.gold[1], C.bone[2], C.cloth[1]]): LitCanvas {
  const r = rng(seed);
  const pc = new LitCanvas(5, 6);
  const petal = petals[Math.floor(r() * petals.length)];
  pc.set(2, 3, C.grass[2]); pc.set(2, 4, C.grass[4]);
  pc.set(2, 2, petal); if (r() < 0.4) pc.set(1, 1, petal);
  return pc;
}

export function mushroom(seed: number): LitCanvas {
  const r = rng(seed);
  const pc = new LitCanvas(6, 6);
  const cap = r() < 0.5 ? C.cloth : C.gold;
  pc.rect(2, 3, 2, 3, C.bone[1]);
  pc.rect(0, 1, 6, 2, cap[2]);
  pc.rect(1, 0, 4, 1, cap[1]);
  pc.set(1, 1, C.white); pc.set(4, 2, cap[3]);
  return pc;
}

import { LitCanvas, ditherPick, makeNoise, rng, selectiveOutline, type Ramp } from './pixel';
import { C } from './palette';

type Puff = { x: number; y: number; r: number };

/**
 * Paint a canopy as a few big rounded masses of leaves. Each mass is lit from the
 * upper left, and its surface is broken into small overlapping leaf shapes that share
 * one tone each, so trees read as clean volumes instead of noise.
 */
function canopy(pc: LitCanvas, puffs: Puff[], ramp: Ramp, seed: number): void {
  const r = rng(seed);
  const noise = makeNoise(seed + 1);
  const top = Math.min(...puffs.map((p) => p.y - p.r)), bottom = Math.max(...puffs.map((p) => p.y + p.r));
  const left = Math.min(...puffs.map((p) => p.x - p.r)), right = Math.max(...puffs.map((p) => p.x + p.r));
  // leaf cells: a jittered, staggered grid; the nearest centre owns the pixel
  const CW = 4, CH = 3;
  const cells = new Map<number, [number, number, number]>();
  const leafAt = (cx: number, cy: number) => {
    const key = cy * 1000 + cx;
    let c = cells.get(key);
    if (!c) {
      c = [(cx + 0.5 + (cy & 1 ? 0.5 : 0) + (r() - 0.5) * 0.7) * CW, (cy + 0.5 + (r() - 0.5) * 0.6) * CH, r()];
      cells.set(key, c);
    }
    return c;
  };
  const leaf = (x: number, y: number) => {
    const gx = Math.floor(x / CW), gy = Math.floor(y / CH);
    let best = 1e9, bx = 0, by = 0, tone = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const c = leafAt(gx + i, gy + j);
      const d = (x - c[0]) ** 2 + ((y - c[1]) * 1.3) ** 2;
      if (d < best) { best = d; bx = c[0]; by = c[1]; tone = c[2]; }
    }
    return { bx, by, tone, low: y - by > 0.9 };
  };
  const inside = (p: Puff, x: number, y: number) => {
    const nx = (x - p.x) / p.r, ny = (y - p.y) / (p.r * 0.92);
    return nx * nx + ny * ny;
  };
  const order = [...puffs].sort((a, b) => a.y - b.y);
  for (const p of order) {
    for (let y = Math.floor(p.y - p.r - 2); y <= p.y + p.r + 2; y++) {
      for (let x = Math.floor(p.x - p.r - 2); x <= p.x + p.r + 2; x++) {
        const l = leaf(x + 0.5, y + 0.5);
        // whole leaves are in or out, which gives a leafy silhouette
        const d2 = inside(p, l.bx, l.by);
        if (d2 > 1) continue;
        const nx = (l.bx - p.x) / p.r, ny = (l.by - p.y) / p.r;
        const gy = (l.by - top) / (bottom - top), gx = (l.bx - left) / (right - left);
        let t = 0.42 + nx * 0.2 + ny * 0.3 + (gy - 0.45) * 0.34 + (gx - 0.5) * 0.12;
        t += (l.tone - 0.5) * 0.15 + (noise(l.bx / 7, l.by / 7) - 0.5) * 0.12;
        if (l.low) t += 0.1; // each leaf shades the one below it
        if (d2 > 0.72 && ny > 0.25) t += 0.12; // dark underside separates the masses
        pc.set(x, y, ditherPick(ramp, Math.max(0.09, t), x, y, 0.12));
      }
    }
  }
}

function trunk(pc: LitCanvas, cx: number, top: number, bottom: number, w: number, seed: number, bark: Ramp = C.bark, birch = false): void {
  const r = rng(seed);
  for (let y = top; y <= bottom; y++) {
    const flare = y > bottom - 5 ? ((y - (bottom - 5)) / 5) ** 2 * 3 : 0; // roots
    const half = w / 2 + flare;
    const sway = Math.sin(y * 0.12 + seed) * 0.7;
    for (let x = Math.floor(cx - half + sway); x < Math.ceil(cx + half + sway); x++) {
      const nx = (x + 0.5 - (cx + sway)) / half; // -1 .. 1
      let t = 0.2 + (nx + 1) * 0.3 + Math.max(0, 1 - (y - top) / 10) * 0.35;
      if (!birch && (x * 5 + Math.floor((y + x) / 4)) % 4 === 0) t += 0.14; // bark grooves
      if (birch && (y * 7 + seed) % 6 === 0 && nx < 0.4 + r() * 0.4) t = 0.95;
      pc.set(x, y, ditherPick(bark, t, x, y, 0.3));
    }
  }
}

export type TreeKind = 'oak' | 'pine' | 'bush' | 'tall';

export function tree(kind: TreeKind, ramp: Ramp, seed: number, size = 1): LitCanvas {
  const r = rng(seed);
  if (kind === 'pine') {
    const w = Math.round(34 * size), h = Math.round(68 * size);
    const pc = new LitCanvas(w, h);
    const cx = w / 2;
    trunk(pc, cx, h - 13, h - 2, 5, seed);
    // boughs from the bottom up, each a drooping skirt with a ragged, snow-free hem
    const tiers = 6;
    for (let i = 0; i < tiers; i++) {
      const k = i / (tiers - 1);
      const half = (w / 2 - 1) * (1 - k * 0.74);
      const base = h - 9 - k * (h - 24);
      const height = (h / tiers) * 1.55;
      for (let x = Math.floor(cx - half); x < Math.ceil(cx + half); x++) {
        const nx = (x + 0.5 - cx) / half;
        const hem = base + (1 - nx * nx) * 3 + ((x + i * 2) % 3 === 0 ? 2 : (x + i) % 3 === 1 ? 1 : 0);
        const roof = base - height * (1 - Math.abs(nx) ** 0.85);
        for (let y = Math.floor(roof); y <= hem; y++) {
          const p = (y - roof) / Math.max(1, hem - roof);
          let t = 0.4 + nx * 0.22 + p * 0.22 - k * 0.1;
          if (p < 0.4 && i < tiers - 1) t += 0.22 * (1 - p / 0.4); // shadow of the bough above
          if ((x + Math.floor(y / 2) * 2 + i) % 4 === 0) t -= 0.12; // needles catching light
          if (y >= hem - 1) t += 0.16;
          pc.set(x, y, ditherPick(ramp, t, x, y, 0.15));
        }
      }
    }
    selectiveOutline(pc, 0.5);
    return pc;
  }
  if (kind === 'bush') {
    const w = Math.round(28 * size), h = Math.round(19 * size);
    const pc = new LitCanvas(w, h);
    const u = w / 28;
    canopy(pc, [
      { x: 14 * u, y: 8.5 * u, r: 7.8 * u }, { x: 7.5 * u, y: 11 * u, r: 7 * u },
      { x: 20.5 * u, y: 11 * u, r: 7 * u }, { x: 14 * u, y: 12 * u, r: 6.6 * u },
    ], ramp, seed);
    if (r() < 0.6) {
      const c = r() < 0.5 ? C.cloth[1] : C.white; // berries or blossom
      for (let i = 0; i < 6; i++) {
        const x = 4 + Math.floor(r() * (w - 8)), y = 4 + Math.floor(r() * (h - 9));
        if (pc.get(x, y)) pc.set(x, y, c);
      }
    }
    selectiveOutline(pc, 0.5);
    return pc;
  }
  const tall = kind === 'tall';
  const w = Math.round((tall ? 36 : 58) * size), h = Math.round((tall ? 76 : 66) * size);
  const pc = new LitCanvas(w, h);
  const cx = w / 2, u = size;
  const j = () => (r() - 0.5) * 3 * u;
  trunk(pc, cx, Math.round((tall ? 40 : 34) * u), h - 2, (tall ? 4 : 7) * u, seed, tall ? C.bone : C.bark, tall);
  if (tall) {
    canopy(pc, [
      { x: cx + j(), y: 12 * u, r: 9.5 * u }, { x: cx - 5 * u + j(), y: 22 * u, r: 10 * u }, { x: cx + 6 * u + j(), y: 25 * u, r: 9.5 * u },
      { x: cx - 5 * u + j(), y: 36 * u, r: 10.5 * u }, { x: cx + 5 * u + j(), y: 39 * u, r: 10.5 * u }, { x: cx + j(), y: 46 * u, r: 9 * u },
    ], ramp, seed);
  } else {
    // two limbs holding the lower masses, visible in the gaps
    for (const dir of [-1, 1]) {
      for (let k = 0; k < 14 * u; k++) for (let b = 0; b < 2; b++) pc.set(cx + dir * k * 0.95, 50 * u - k * 0.8 + b, C.bark[b ? 5 : 3]);
    }
    canopy(pc, [
      { x: cx + j(), y: 14 * u, r: 12 * u }, { x: cx - 13 * u + j(), y: 20 * u + j(), r: 11 * u }, { x: cx + 13 * u + j(), y: 21 * u + j(), r: 11 * u },
      { x: cx - 18 * u, y: 31 * u + j(), r: 9.5 * u }, { x: cx + 18 * u, y: 32 * u + j(), r: 9.5 * u },
      { x: cx - 6 * u + j(), y: 31 * u, r: 11 * u }, { x: cx + 8 * u + j(), y: 34 * u, r: 10.5 * u },
    ], ramp, seed);
  }
  selectiveOutline(pc, 0.5);
  return pc;
}

/** Mossy rock. */
export function rock(seed: number, size = 1): LitCanvas {
  const r = rng(seed);
  const w = Math.round(16 * size), h = Math.round(11 * size);
  const pc = new LitCanvas(w, h);
  const noise = makeNoise(seed);
  const stone = C.crag as Ramp;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (x + 0.5 - w / 2) / (w / 2), ny = (y + 0.5 - h * 0.6) / (h * 0.6);
    if (nx * nx + ny * ny * (ny < 0 ? 1.4 : 0.8) > 0.8 + noise(x * 0.7, y * 0.7) * 0.25) continue;
    let t = 0.3 + nx * 0.25 + ny * 0.3;
    if (ny < -0.2 && noise(x * 0.4 + 9, y * 0.4) > 0.55) { pc.set(x, y, ditherPick(C.moss as Ramp, t, x, y)); continue; }
    pc.set(x, y, ditherPick(stone, t + (r() - 0.5) * 0.06, x, y, 0.7));
  }
  selectiveOutline(pc, 0.55);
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

export function flower(seed: number): LitCanvas {
  const r = rng(seed);
  const pc = new LitCanvas(5, 6);
  const petal = [C.white, C.cloth[1], C.gold[1], C.arcane[1], C.ice[2]][Math.floor(r() * 5)];
  pc.set(2, 5, C.grass[4]); pc.set(2, 4, C.grass[3]); pc.set(2, 3, C.grass[3]);
  pc.set(1, 1, petal); pc.set(3, 1, petal); pc.set(2, 0, petal); pc.set(2, 2, petal);
  pc.set(2, 1, C.gold[1]);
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

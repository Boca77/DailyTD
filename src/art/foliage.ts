import { LitCanvas, ditherPick, makeNoise, rng, selectiveOutline, type Ramp } from './pixel';
import { C } from './palette';

type Clump = { x: number; y: number; r: number };

/**
 * Paint a canopy out of many small leaf clumps. Each clump is lit from the
 * upper left on its own, and the whole canopy darkens toward the bottom, which
 * gives the layered, bushy look of hand-painted pixel trees.
 */
function canopy(pc: LitCanvas, cx: number, cy: number, rx: number, ry: number, ramp: Ramp, seed: number, density = 1): void {
  const r = rng(seed);
  const noise = makeNoise(seed + 1);
  const clumps: Clump[] = [];
  const count = Math.round(((rx * ry) / 14) * density);
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r());
    clumps.push({
      x: cx + Math.cos(a) * d * (rx - 3),
      y: cy + Math.sin(a) * d * (ry - 3),
      r: 3.2 + r() * 3.4,
    });
  }
  // back to front: higher clumps first so lower ones overlap them
  clumps.sort((a, b) => a.y - b.y);
  for (const k of clumps) {
    const gy = (k.y - (cy - ry)) / (2 * ry); // 0 top .. 1 bottom
    const gx = (k.x - cx) / rx; // -1 left .. 1 right
    const x0 = Math.floor(k.x - k.r - 1), x1 = Math.ceil(k.x + k.r + 1);
    const y0 = Math.floor(k.y - k.r - 1), y1 = Math.ceil(k.y + k.r + 1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const nx = (x + 0.5 - k.x) / k.r, ny = (y + 0.5 - k.y) / k.r;
        const d2 = nx * nx + ny * ny;
        // leafy, jagged rim
        const jag = 0.7 + noise(x * 1.6, y * 1.6) * 0.6;
        if (d2 > jag) continue;
        const local = nx * 0.55 + ny * 0.8; // -1 lit .. 1 shadow
        let t = 0.3 + local * 0.3 + gy * 0.42 + gx * 0.1;
        t += (noise(x * 0.5 + 50, y * 0.5) - 0.5) * 0.16;
        const leaf = noise(x * 1.9 + 100, y * 1.9);
        if (leaf > 0.72) t -= 0.13; else if (leaf < 0.22) t += 0.16;
        if (d2 > jag - 0.18 && local > 0.1) t += 0.12; // shadowed underside rim
        pc.set(x, y, ditherPick(ramp, t, x, y, 0.8));
      }
    }
    // a few bright leaf glints on the lit side of upper clumps
    if (gy < 0.55 && r() < 0.8) {
      const lx = Math.round(k.x - k.r * 0.45), ly = Math.round(k.y - k.r * 0.5);
      pc.set(lx, ly, ramp[0]);
      if (r() < 0.5) pc.set(lx + 1, ly, ramp[1]);
    }
  }
}

function trunk(pc: LitCanvas, cx: number, top: number, bottom: number, w: number, seed: number): void {
  const r = rng(seed);
  const bark = C.bark as Ramp;
  for (let y = top; y <= bottom; y++) {
    const flare = y > bottom - 4 ? (y - (bottom - 4)) * 0.9 : 0; // roots
    const half = w / 2 + flare;
    const sway = Math.sin(y * 0.15 + seed) * 0.6;
    for (let x = Math.floor(cx - half + sway); x < Math.ceil(cx + half + sway); x++) {
      const nx = (x + 0.5 - (cx + sway)) / half; // -1 .. 1
      let t = 0.25 + (nx + 1) * 0.32 + (y < top + 6 ? 0.25 : 0);
      if ((x * 7 + Math.floor(y / 3)) % 5 === 0) t += 0.15; // bark grooves
      pc.set(x, y, ditherPick(bark, t, x, y, 0.6));
    }
  }
  // a couple of branches into the canopy
  for (let i = 0; i < 2; i++) {
    const dir = i === 0 ? -1 : 1;
    let x = cx, y = top + 4 + r() * 4;
    for (let k = 0; k < 6; k++) {
      pc.set(Math.round(x), Math.round(y), bark[2]);
      x += dir * 0.9;
      y -= 0.8;
    }
  }
}

export type TreeKind = 'oak' | 'pine' | 'bush' | 'tall';

export function tree(kind: TreeKind, ramp: Ramp, seed: number, size = 1): LitCanvas {
  const r = rng(seed);
  if (kind === 'pine') {
    const w = Math.round(30 * size), h = Math.round(56 * size);
    const pc = new LitCanvas(w, h);
    const cx = w / 2;
    trunk(pc, cx, h - 12, h - 2, 4, seed);
    const tiers = 5;
    const noise = makeNoise(seed);
    for (let i = 0; i < tiers; i++) {
      const base = h - 10 - i * ((h - 16) / tiers);
      const half = (w / 2 - 1) * (1 - i / (tiers + 1.2));
      const top = base - (h - 10) / tiers - 6;
      for (let y = Math.floor(top); y <= base; y++) {
        const p = (y - top) / (base - top);
        const hw = half * p;
        for (let x = Math.floor(cx - hw); x < Math.ceil(cx + hw); x++) {
          const nx = (x + 0.5 - cx) / (hw || 1);
          const edge = y > base - 2 && (x + y) % 3 === 0;
          if (edge && noise(x, y) > 0.5) continue; // ragged tier bottom
          let t = 0.3 + nx * 0.28 + p * 0.3 + (i === 0 ? 0.08 : 0);
          t += (noise(x * 0.6, y * 0.6) - 0.5) * 0.2;
          pc.set(x, y, ditherPick(ramp, t, x, y, 0.8));
        }
      }
      pc.set(Math.round(cx - half * 0.4), Math.round(base - 3), ramp[0]);
    }
    selectiveOutline(pc, 0.55);
    return pc;
  }
  if (kind === 'bush') {
    const w = Math.round(26 * size), h = Math.round(18 * size);
    const pc = new LitCanvas(w, h);
    canopy(pc, w / 2, h / 2 + 1, w / 2 - 1, h / 2 - 1, ramp, seed, 1.3);
    // berries or flowers sometimes
    if (r() < 0.5) {
      for (let i = 0; i < 4; i++) {
        const x = 4 + Math.floor(r() * (w - 8)), y = 3 + Math.floor(r() * (h - 8));
        if (pc.get(x, y)) pc.set(x, y, r() < 0.5 ? C.cloth[1] : C.white);
      }
    }
    selectiveOutline(pc, 0.55);
    return pc;
  }
  const tall = kind === 'tall';
  const w = Math.round((tall ? 40 : 50) * size), h = Math.round((tall ? 74 : 62) * size);
  const pc = new LitCanvas(w, h);
  const crx = w / 2 - 1, cry = (tall ? h * 0.36 : h * 0.37);
  const ccy = cry + 1;
  trunk(pc, w / 2, Math.round(ccy), h - 2, tall ? 5 : 6, seed);
  canopy(pc, w / 2, ccy, crx, cry, ramp, seed);
  selectiveOutline(pc, 0.55);
  return pc;
}

/** Mossy rock. */
export function rock(seed: number, size = 1): LitCanvas {
  const r = rng(seed);
  const w = Math.round(16 * size), h = Math.round(11 * size);
  const pc = new LitCanvas(w, h);
  const noise = makeNoise(seed);
  const stone = C.stone as Ramp;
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

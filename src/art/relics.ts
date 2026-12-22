// What people left behind, or live beside, in the different places a siege is fought in.
// Same rules as props.ts: sun from the upper left, sized against a 52 px hero, worn and plain.
import { LitCanvas, ditherPick, makeNoise, rng, selectiveOutline, type Ramp } from './pixel';
import { C } from './palette';
import { ivy } from './building';

const CANVAS: Ramp = ['#d9c8a4', '#b9a37e', '#94805f', '#6f5f49', '#4e443a', '#35302d', '#211f20'];
const HIDE: Ramp = ['#b58a62', '#926a4a', '#6f4f39', '#523b2e', '#3b2d27', '#282121', '#1a181a'];

/** Tone of weathered masonry: courses with dark joints and stains. */
function masonry(seed: number, bw = 8, bh = 5): (u: number, v: number) => number {
  const r = rng(seed), tone = Array.from({ length: 401 }, () => r()), stain = makeNoise(seed + 3);
  return (u, v) => {
    const row = Math.floor(v / bh), a = u + (row & 1 ? bw / 2 : 0), col = Math.floor(a / bw);
    return (tone[(((row * 37 + col * 11) % 401) + 401) % 401] - 0.5) * 0.24 + (v - row * bh < 1 || a - col * bw < 1 ? 0.22 : 0) + (stain(u / 8, v / 6) - 0.5) * 0.22;
  };
}
/** Stones lying in the grass at the foot of something. */
function rubble(pc: LitCanvas, r: () => number, x0: number, x1: number, y: number, n: number): void {
  for (let k = 0; k < n; k++) {
    const x = x0 + r() * (x1 - x0), w = 2 + r() * 3, h = 1.6 + r() * 1.6;
    pc.ellipse(x, y - r() * 3, w, h, (nx, ny) => ditherPick(C.castle, 0.3 + nx * 0.28 + ny * 0.34, x + nx * w, ny * h, 0.4));
  }
}

/** A column, broken off at some height. */
export function pillar(seed: number, tall = 46): LitCanvas {
  const pc = new LitCanvas(26, tall + 10), r = rng(seed), stone = masonry(seed, 40, 12), nz = makeNoise(seed), B = tall + 4;
  for (let x = 0; x < 26; x++) for (let y = 0; y < B; y++) {
    const n = (x + 0.5 - 11) / 6.5, top = 3 + nz(x / 2.4, 3) * 9 + (x - 4) * 0.35;
    if (Math.abs(n) >= 1 || y < top) continue;
    const flute = Math.abs(((Math.asin(n) * 4.2 + 40) % 1) - 0.5) > 0.34 ? 0.13 : 0;
    pc.set(x, y, ditherPick(C.castle, 0.14 + Math.max(0, n + 0.3) * 0.5 + flute + stone(x, y) - (y - top < 2 ? 0.14 : 0), x, y, 0.3));
  }
  for (const [w, y, h] of [[9, B - 5, 3], [11, B - 2, 4]]) for (let x = 11 - w; x < 11 + w; x++) for (let j = 0; j < h; j++) pc.set(x, y + j, ditherPick(C.castle, j === 0 ? 0.06 : 0.24 + ((x - 11 + w) / (w * 2)) * 0.36, x, y + j, 0.3));
  rubble(pc, r, 2, 25, B + 4, 5);
  ivy(pc, 7 + Math.floor(r() * 5), 12, tall - 8, seed + 4);
  selectiveOutline(pc, 0.6);
  return pc;
}

/** A gate arch with nothing behind it any more. */
export function arch(): LitCanvas {
  const pc = new LitCanvas(84, 88), stone = masonry(41), nz = makeNoise(42), B = 80;
  for (let x = 0; x < 78; x++) for (let y = 0; y < B; y++) {
    const top = 6 + Math.max(0, x - 40) * 0.42 + (Math.floor(nz(x / 6, 2) * 5) - 2) * 4 + (x < 8 ? (8 - x) * 2 : 0);
    const inner = Math.hypot((x - 36) / 19, Math.min(0, y - 42) / 22);
    if (y < top || x < 4 || x > 71 || (inner < 1 && y > 18)) continue;
    const ring = inner < 1.3 && y < 44;
    const wedge = Math.abs(((Math.atan2(y - 42, x - 36) * 5.5 + 60) % 1) - 0.5) > 0.4 ? 0.22 : 0;
    pc.set(x, y, ditherPick(C.castle, 0.16 + (x > 55 ? 0.1 : 0) + (ring ? wedge - 0.04 : stone(x, y)) + (y - top < 2 ? -0.12 : 0) + Math.max(0, (y - B + 14) / 14) * 0.16, x, y, 0.3));
  }
  // thickness of the wall, seen on the shaded side
  for (let y = 0; y < B; y++) for (let k = 0; k < 7; k++) {
    const inX = 17 + k, edge = Math.hypot((inX - 36) / 19, Math.min(0, y - 42) / 22);
    if (y > 18 && edge < 1 && edge > 0.5 + (y > 42 ? 0 : 0.1) && y < B - k * 0.3 && y > 34) pc.set(inX, y, ditherPick(C.castle, 0.66 + stone(k, y) * 0.6, inX, y, 0.3));
    const c = pc.get(71, y); if (c) pc.set(72 + k, Math.round(y - k * 0.34), ditherPick(C.castle, 0.62 + stone(k, y) * 0.7, k, y, 0.3));
  }
  rubble(pc, rng(6), 4, 82, B + 5, 13);
  for (const [x, y, l, s] of [[8, 22, 50, 2], [13, 30, 40, 5], [58, 24, 44, 8], [64, 34, 40, 3], [34, 10, 12, 9]]) ivy(pc, x, y, l, s);
  selectiveOutline(pc, 0.6);
  return pc;
}

/** What is left of a wall, knee to chest high. */
export function wall(seed: number): LitCanvas {
  const pc = new LitCanvas(58, 40), stone = masonry(seed), nz = makeNoise(seed), B = 34, r = rng(seed);
  for (let x = 2; x < 52; x++) {
    const top = Math.round(6 + Math.abs(x - 18) * 0.42 + (Math.floor(nz(x / 7, 5) * 4) - 1) * 4);
    for (let y = top; y < B; y++) pc.set(x, y, ditherPick(C.castle, 0.16 + (y - top < 3 ? -0.1 : 0.06) + stone(x, y) + Math.max(0, (y - B + 9) / 9) * 0.2, x, y, 0.3));
  }
  rubble(pc, r, 4, 56, B + 3, 9);
  ivy(pc, 12, 8, 24, seed); ivy(pc, 30, 14, 18, seed + 2);
  selectiveOutline(pc, 0.6);
  return pc;
}

/** A tall grey stone set up long ago. */
export function standingStone(seed: number, tall = 44): LitCanvas {
  const w = 24, pc = new LitCanvas(w, tall + 5), nz = makeNoise(seed), lean = (rng(seed)() - 0.5) * 0.14;
  for (let y = 0; y < tall + 2; y++) for (let x = 0; x < w; x++) {
    const c = 11 + lean * (tall - y), half = 5.2 + (y / tall) * 3 + (nz(3, y / 6) - 0.5) * 2.4 - Math.max(0, 5 - y) * 0.9, n = (x + 0.5 - c) / half;
    if (Math.abs(n) >= 1 || y < 1 + nz(x / 4, 1) * 4) continue;
    const moss = nz(x / 4 + 20, y / 5) > 0.7 && n < 0.3;
    pc.set(x, y, ditherPick(moss ? C.moss : C.stone, moss ? 0.3 + n * 0.3 : 0.26 + Math.max(-0.1, n) * 0.46 + (nz(x / 2.6, y / 3.4) - 0.5) * 0.42 + (y > tall - 6 ? 0.14 : 0), x, y, 0.35));
  }
  selectiveOutline(pc, 0.6);
  return pc;
}

/** The shrine: a carved stone whose runes still glow. */
export function shrineStone(): LitCanvas {
  const pc = standingStone(77, 40);
  pc.light(11, 18, 30, C.ice[3]);
  for (const [x, y, s] of [[9, 9, '101010111'], [9, 16, '111010101'], [9, 23, '010111010']] as const) for (let k = 0; k < 9; k++) if (s[k] === '1') { pc.glowRect(x + (k % 3) * 2 - 1, y + Math.floor(k / 3) * 2 - 1, 1, 2, C.ice[2]); }
  return pc;
}

/** Ridge tent of patched canvas, open to the front left. */
export function tent(seed: number): LitCanvas {
  const pc = new LitCanvas(66, 48), nz = makeNoise(seed), B = 43, ramp = seed % 2 ? CANVAS : HIDE;
  // back slope in shade, then the lit side, then the open front
  for (let y = 5; y < B; y++) {
    const p = (y - 5) / (B - 5);
    for (let x = Math.round(20 + p * 2); x < 47 + p * 15; x++) {
      const fold = Math.abs(((x - p * 9) / 11 + 9) % 1 - 0.5) > 0.42 ? 0.14 : 0, patch = nz(x / 9, y / 8) > 0.72 ? 0.12 : 0;
      pc.set(x, Math.round(y - (x - 20) * 0.05), ditherPick(ramp, 0.2 + p * 0.18 + fold + patch + (nz(x / 3, y / 4) - 0.5) * 0.16 + (y > B - 3 ? 0.2 : 0), x, y, 0.3));
    }
  }
  pc.poly([[20, 4], [3, B], [37, B]], (x, y) => ditherPick(ramp, 0.12 + (x > 20 ? 0.22 : 0) + (nz(x / 4, y / 5) - 0.5) * 0.14, x, y, 0.3));
  pc.poly([[20, 14], [13, B], [28, B]], (x, y) => ditherPick(HIDE, 0.86 + (x < 17 ? -0.1 : 0), x, y, 0.2));
  pc.rect(20, 0, 2, 7, C.wood[2]); pc.rect(46, 0, 2, 7, C.wood[3]);
  for (const [x, y] of [[1, B], [38, B + 1], [63, B - 1]]) { pc.rect(x, y - 2, 2, 4, C.wood[3]); }
  selectiveOutline(pc, 0.6);
  return pc;
}

/** Two-wheeled cart, resting on its shafts. */
export function cart(): LitCanvas {
  const pc = new LitCanvas(58, 36);
  for (let k = 0; k < 20; k++) { pc.rect(1 + k, 28 - Math.round(k * 0.5), 1, 2, C.wood[k % 5 ? 2 : 3]); }
  for (let x = 16; x < 52; x++) for (let y = 7; y < 20; y++) pc.set(x, y, ditherPick(C.wood, 0.2 + ((y - 7) % 5 === 4 ? 0.34 : 0) + (x > 44 ? 0.16 : 0) + (x % 12 === 3 ? 0.2 : 0), x, y, 0.35));
  for (let k = 0; k < 46; k++) { const x = 18 + ((k * 17) % 31), y = 5 - ((k * 7) % 5) + (Math.abs(x - 34) > 11 ? 2 : 0); pc.rect(x, y, 3, 2, C.gold[1 + (k % 3)]); } // straw in it
  for (let y = 18; y < 21; y++) pc.rect(16, y, 36, 1, C.wood[y === 18 ? 1 : 4]);
  for (let a = 0; a < 6.283; a += 0.04) for (const [q, c] of [[11, C.wood[4]], [10, C.wood[2]], [9, C.wood[3]]] as const) pc.set(Math.round(34 + Math.cos(a) * q), Math.round(23 + Math.sin(a) * q), c);
  for (let k = 0; k < 4; k++) for (let q = -8; q <= 8; q++) pc.set(Math.round(34 + Math.cos(k * 0.785) * q), Math.round(23 + Math.sin(k * 0.785) * q), C.wood[2]);
  pc.ellipse(34.5, 23.5, 2.4, 2.4, C.steel[4]);
  selectiveOutline(pc, 0.6);
  return pc;
}

/** Stone well under a little shingled roof. */
export function well(): LitCanvas {
  const pc = new LitCanvas(44, 58), stone = masonry(19, 6, 4), nz = makeNoise(20);
  for (const x of [8, 32]) { pc.rect(x, 14, 3, 30, C.wood[2]); pc.rect(x + 2, 14, 1, 30, C.wood[4]); }
  pc.ellipse(21.5, 38, 15, 5, C.castle[2]); pc.ellipse(21.5, 38.6, 11.5, 3.4, C.castle[7]);
  for (let x = 6; x < 37; x++) { const n = (x + 0.5 - 21.5) / 15.5; if (Math.abs(n) >= 1) continue; const d = Math.sqrt(1 - n * n) * 5; for (let y = Math.round(38 + d); y < 50 + d; y++) pc.set(x, y, ditherPick(C.castle, 0.12 + Math.max(0, n + 0.25) * 0.5 + stone(x, y - d) + (y < 40 + d ? -0.12 : 0), x, y, 0.3)); }
  pc.rect(10, 20, 23, 2, C.wood[3]); pc.rect(20, 22, 1, 13, C.thatch[2]); pc.rect(18, 33, 5, 5, C.wood[2]); pc.rect(18, 33, 5, 1, C.steel[3]);
  for (let y = 2; y < 17; y++) { const p = (y - 2) / 15; for (let x = Math.round(9 - p * 6); x < 35 + p * 6; x++) pc.set(x, y, ditherPick(C.slate, 0.18 + p * 0.2 + (y % 4 === 1 ? 0.24 : 0) + ((x + (Math.floor(y / 4) & 1) * 3) % 6 === 0 ? 0.14 : 0) + (nz(x / 4, y / 3) - 0.5) * 0.2, x, y, 0.3)); }
  selectiveOutline(pc, 0.6);
  return pc;
}

/** Straw man on a pole. */
export function scarecrow(): LitCanvas {
  const pc = new LitCanvas(38, 50);
  pc.rect(18, 8, 2, 41, C.wood[3]); pc.rect(3, 17, 32, 2, C.wood[2]);
  pc.poly([[8, 15], [30, 15], [31, 21], [25, 22], [26, 37], [12, 37], [13, 22], [7, 21]], (x, y) => ditherPick(HIDE, 0.24 + (x - 8) * 0.022 + (Math.abs(x - 19) < 1 ? 0.2 : 0) + ((x * 7 + y * 3) % 11 === 0 ? 0.16 : 0), x, y, 0.4));
  for (const [x, y] of [[3, 19], [5, 21], [31, 20], [34, 19], [13, 37], [17, 38], [22, 37], [25, 38]]) pc.rect(x, y, 1, 4, C.gold[2]);
  pc.ellipse(19, 10, 4.6, 4.8, (nx, ny) => ditherPick(C.thatch, 0.16 + nx * 0.3 + ny * 0.14, nx * 5, ny * 5, 0.3));
  pc.rect(17, 9, 1, 2, C.wood[5]); pc.rect(21, 9, 1, 2, C.wood[5]);
  pc.rect(11, 5, 17, 2, C.bark[3]); pc.rect(14, 1, 10, 4, C.bark[2]); pc.rect(14, 4, 10, 1, C.cloth[3]);
  selectiveOutline(pc, 0.6);
  return pc;
}

/** Camp fire: a ring of stones, charred logs and a low flame. */
export function campfire(): LitCanvas {
  const pc = new LitCanvas(30, 26);
  for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.283, x = 15 + Math.cos(a) * 11, y = 19 + Math.sin(a) * 4.4; pc.ellipse(x, y, 3, 2.3, (nx, ny) => ditherPick(C.stone, 0.4 + nx * 0.25 + ny * 0.3, x + nx * 3, y, 0.4)); }
  pc.ellipse(15, 19, 8.4, 3, C.bark[5]); pc.rect(8, 17, 14, 2, C.bark[4]); pc.rect(11, 15, 9, 2, C.bark[3]);
  for (const [x, y, w, h, c] of [[11, 9, 8, 9, C.fire[4]], [12, 6, 5, 11, C.fire[3]], [13, 9, 4, 8, C.fire[2]], [14, 12, 2, 5, C.fire[1]]] as const) pc.glowRect(x, y, w, h, c);
  pc.light(15, 14, 40, C.fire[3]);
  selectiveOutline(pc, 0.6);
  return pc;
}

/** A torn banner on a spear, left from an older siege. */
export function banner(seed: number): LitCanvas {
  const pc = new LitCanvas(26, 56), nz = makeNoise(seed), ramp = seed % 2 ? C.cloth : C.roofBlue;
  pc.rect(4, 2, 2, 52, C.wood[2]); pc.rect(5, 2, 1, 52, C.wood[4]); pc.rect(4, 0, 2, 4, C.steel[2]);
  for (let x = 6; x < 24; x++) for (let y = 7; y < 32 - nz(x / 2.4, 2) * 11 - (x - 6) * 0.3; y++) if (nz(x / 3 + 9, y / 3) < 0.8) pc.set(x, y + Math.round(Math.sin(x / 4) * 1.4), ditherPick(ramp, 0.42 + Math.sin(x / 2.6) * 0.14 + (y > 14 && y < 17 ? -0.14 : 0), x, y, 0.3));
  selectiveOutline(pc, 0.6);
  return pc;
}


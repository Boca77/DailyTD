// Things that make the kingdom feel lived in: cottages, a windmill, sheep, ducks,
// lanterns, fences, and small woodland clutter. All light comes from the upper left.
import { LitCanvas, ditherPick, rng, selectiveOutline, shadeOf, type Ramp } from './pixel';
import { C } from './palette';
import { blob, bricks, cylT, door, shadedPoly, window_ } from './building';

const thatch = (x: number, y: number, x0: number, x1: number) =>
  0.2 + ((x - x0) / (x1 - x0)) * 0.36 + ((x * 3 + y) % 5 === 0 ? 0.14 : 0) + (y % 5 === 4 ? 0.12 : 0);

/** Timber-framed cottage. Doorstep at the bottom centre; smoke leaves from `chimney`. */
export function cottage(seed: number, roof: Ramp = C.roofTile): LitCanvas {
  const pc = new LitCanvas(62, 58);
  const L = 9, R = 53, T = 30, B = 55;
  // chimney behind the roof
  bricks(pc, 42, 4, 7, 20, C.cobble, (x) => 0.2 + (x - 42) * 0.07, seed, { bw: 4 });
  pc.rect(41, 3, 9, 2, C.cobble[1]);
  // plaster walls with a stone footing
  for (let y = T; y < B; y++) for (let x = L; x < R; x++) {
    pc.set(x, y, ditherPick(C.stoneWarm, 0.1 + ((x - L) / (R - L)) * 0.42 + (y < T + 5 ? 0.36 : 0) + ((x * 7 + y * 11) % 13 === 0 ? 0.14 : 0), x, y, 0.5));
  }
  bricks(pc, L, B - 5, R - L, 5, C.cobble, (x) => 0.3 + ((x - L) / (R - L)) * 0.25, seed + 1, { bw: 5 });
  // timber frame
  for (const x of [L, L + 14, R - 15, R - 1]) pc.rect(x, T, 2, B - T - 5, C.wood[4]);
  pc.rect(L, T + 9, R - L, 1, C.wood[4]);
  pc.line(L + 2, B - 7, L + 13, T + 10, C.wood[4]);
  pc.line(R - 3, B - 7, R - 13, T + 10, C.wood[4]);
  door(pc, 27, 41, 9, 14);
  window_(pc, L + 5, T + 11, 5, 5, C.windowGlow, C.wood);
  window_(pc, R - 10, T + 11, 5, 5, C.windowGlow, C.wood);
  // flower boxes
  for (const x of [L + 4, R - 11]) { pc.rect(x, T + 17, 7, 2, C.wood[3]); for (let k = 0; k < 7; k += 2) pc.set(x + k, T + 16, k % 4 ? C.gold[1] : C.cloth[1]); }
  // steep roof with a sagging ridge and thick eaves
  shadedPoly(pc, [[3, T + 4], [59, T + 4], [49, 9], [13, 9]], roof, (x, y) => {
    const row = Math.floor(y / 4);
    return 0.18 + ((x - 3) / 56) * 0.5 + (y % 4 === 3 ? 0.2 : ((x * 5 + row * 7) % 6) === 0 ? 0.16 : (x * 3 + row * 5) % 7 === 0 ? -0.12 : 0) + (y > T + 1 ? 0.16 : 0);
  }, 0.25);
  pc.rect(13, 8, 36, 2, roof[1]);
  selectiveOutline(pc, 0.6);
  return pc;
}
export const CHIMNEY = { x: 45, y: 2 };

/** Windmill tower; the sails are drawn on top by `sails` at (hub.x, hub.y). */
export function windmill(): LitCanvas {
  const pc = new LitCanvas(46, 74);
  const cx = 23;
  for (let y = 24; y < 72; y++) {
    const hw = 9 + ((y - 24) / 48) * 6;
    const sh = cylT(cx, hw, 0.12, 0.6);
    for (let x = Math.floor(cx - hw); x < Math.ceil(cx + hw); x++) {
      const stone = y > 58;
      const mortar = stone && (y % 4 === 3 || (x + (Math.floor(y / 4) % 2) * 3) % 6 === 0);
      pc.set(x, y, ditherPick(stone ? C.cobble : C.stoneWarm, sh(x) + (stone ? 0.14 : 0) + (mortar ? 0.2 : 0) + (y < 29 ? 0.25 : 0), x, y, 0.3));
    }
  }
  shadedPoly(pc, [[10, 27], [36, 27], [29, 8], [17, 8]], C.wood, (x, y) => thatch(x, y, 10, 36), 0.3);
  pc.rect(17, 7, 12, 2, C.wood[1]);
  door(pc, 19, 58, 8, 14);
  window_(pc, 21, 40, 3, 5);
  window_(pc, 29, 50, 2, 4);
  pc.ellipse(cx, 22, 3, 3, C.wood[3]);
  selectiveOutline(pc, 0.6);
  return pc;
}
export const MILL_HUB = { x: 23, y: 22 };
export const SAIL_FRAMES = 12;

/** Four lattice sails, turned by frame/SAIL_FRAMES of a quarter turn. */
export function sails(frame: number): LitCanvas {
  const pc = new LitCanvas(67, 67);
  const c = 33;
  for (let k = 0; k < 4; k++) {
    const a = ((k + frame / SAIL_FRAMES) * Math.PI) / 2;
    const ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux;
    for (let d = 7; d < 31; d += 0.5) for (let w = 0.8; w < 7.5; w += 0.5) {
      const rib = Math.floor(d) % 5 === 0 || w > 6.8;
      const x = c + 0.5 + ux * d + vx * w, y = c + 0.5 + uy * d + vy * w;
      pc.set(x, y, rib ? C.wood[2] : C.bone[k % 2 ? 2 : 1]);
    }
    pc.line(c, c, c + ux * 31, c + uy * 31, C.wood[4]);
  }
  pc.ellipse(c + 0.5, c + 0.5, 2.4, 2.4, C.gold[2]);
  selectiveOutline(pc, 0.6);
  return pc;
}

/** Lantern on a post by the road. Lights up the road at night. */
export function lantern(): LitCanvas {
  const pc = new LitCanvas(13, 28);
  pc.rect(3, 5, 2, 22, C.wood[3]); pc.rect(4, 5, 1, 22, C.wood[4]);
  pc.rect(2, 26, 4, 1, C.cobble[3]);
  pc.rect(3, 4, 7, 1, C.wood[3]); pc.set(5, 6, C.wood[4]); pc.set(6, 5, C.wood[4]);
  pc.set(9, 5, C.steel[4]);
  pc.rect(7, 6, 5, 1, C.steel[4]);
  pc.glowRect(8, 7, 3, 4, C.windowGlow[2]); pc.glow(9, 8, C.windowGlow[0]); pc.glow(9, 9, C.windowGlow[0]);
  pc.rect(7, 11, 5, 1, C.steel[4]);
  pc.light(9, 9, 34, C.windowGlow[2]);
  selectiveOutline(pc, 0.6);
  return pc;
}

export function fence(len = 3): LitCanvas {
  const pc = new LitCanvas(len * 9 + 4, 14);
  for (const y of [5, 9]) for (let x = 1; x < len * 9 + 3; x++) { pc.set(x, y, C.wood[1]); pc.set(x, y + 1, C.wood[3]); }
  for (let k = 0; k <= len; k++) { pc.rect(k * 9 + 1, 2, 2, 11, C.wood[2]); pc.rect(k * 9 + 2, 2, 1, 11, C.wood[3]); pc.set(k * 9 + 1, 2, C.wood[0]); }
  selectiveOutline(pc, 0.6);
  return pc;
}

export function haystack(): LitCanvas {
  const pc = new LitCanvas(24, 20);
  pc.ellipse(12, 13, 11, 12, (nx, ny) => (ny > 0.45 ? null : ditherPick(C.gold, 0.2 + nx * 0.22 + ny * 0.25 + ((Math.floor(nx * 11) * 3 + Math.floor(ny * 12)) % 4 === 0 ? 0.16 : 0), nx * 11, ny * 12, 0.3)));
  selectiveOutline(pc, 0.6);
  return pc;
}

export function stump(): LitCanvas {
  const pc = new LitCanvas(18, 13);
  pc.poly([[4, 4], [14, 4], [16, 12], [2, 12]], (x, y) => ditherPick(C.bark, 0.2 + (x - 3) * 0.045 + (x % 3 === 0 ? 0.16 : 0) + (x > 11 ? 0.16 : 0), x, y, 0.4));
  pc.ellipse(9, 4, 5.5, 2.8, C.wood[1]); pc.ellipse(9, 4, 3.4, 1.7, C.wood[2]); pc.ellipse(9, 4, 1.6, 0.9, C.wood[0]);
  pc.set(3, 10, C.moss[1]); pc.set(4, 11, C.moss[2]); pc.set(5, 10, C.moss[0]);
  selectiveOutline(pc, 0.55);
  return pc;
}

export function log(): LitCanvas {
  const pc = new LitCanvas(32, 13);
  for (let x = 4; x < 30; x++) for (let y = 2; y < 11; y++) pc.set(x, y, ditherPick(C.bark, 0.12 + (y - 2) * 0.09 + ((x + y * 2) % 7 === 0 ? 0.14 : 0), x, y, 0.3));
  pc.ellipse(4, 6.5, 3, 4.5, C.wood[1]); pc.ellipse(4, 6.5, 1.8, 2.8, C.wood[2]); pc.ellipse(4, 6.5, 0.8, 1.2, C.wood[0]);
  for (let x = 12; x < 25; x++) if (x % 5) pc.set(x, 2 + (x % 3 === 0 ? 1 : 0), C.moss[x % 2]);
  pc.rect(17, 0, 2, 2, C.bone[1]); pc.rect(16, 0, 4, 1, C.cloth[1]);
  selectiveOutline(pc, 0.55);
  return pc;
}

export function reeds(seed: number): LitCanvas {
  const r = rng(seed), pc = new LitCanvas(14, 18);
  for (let k = 0; k < 7; k++) {
    const x = 2 + Math.floor(r() * 10), h = 8 + Math.floor(r() * 7), lean = (r() - 0.5) * 3;
    for (let i = 0; i < h; i++) pc.set(x + (lean * i) / h, 17 - i, C.grass[i > h * 0.5 ? 1 : 3]);
    if (k % 2) pc.rect(Math.floor(x + lean), 17 - h, 1, 3, C.wood[3]);
  }
  return pc;
}

/** Frames 0-1 graze, 2-3 walk. Faces right. */
export function sheep(frame: number): LitCanvas {
  const pc = new LitCanvas(20, 15);
  const graze = frame < 2, step = frame % 2;
  for (const [x, up] of [[5, step], [8, 1 - step], [12, step], [14, 1 - step]]) pc.rect(x, 10, 1, graze ? 4 : 4 - up, C.stone[6]);
  blob(pc, 9.5, 6.5, 6.8, 4.8, ['#f0e6d0', '#d4c6ac', '#a89a84', '#6a6256'], -0.04, 0.2);
  for (const [x, y] of [[6, 4], [10, 3], [8, 6], [12, 6], [5, 7]]) { pc.set(x, y, '#f0e6d0'); pc.set(x + 1, y + 1, '#9c8e7a'); }
  const hy = graze ? 9 + step : 4;
  pc.rect(15, hy, 3, 4, C.stone[5]); pc.set(18, hy + 2, C.stone[5]); pc.set(17, hy + 1, C.white); pc.set(14, hy, C.stone[4]);
  selectiveOutline(pc, 0.6);
  return pc;
}

/** Swims right; frame bobs it. */
export function duck(frame: number): LitCanvas {
  const pc = new LitCanvas(13, 11);
  const b = frame % 2;
  pc.ellipse(5.5, 7 + b * 0.4, 4.6, 2.6, (nx, ny) => (ny > 0.35 ? '#a89c88' : nx < -0.3 ? '#d4c8b0' : '#ece0c8'));
  pc.ellipse(9, 3.6 + b * 0.4, 2.1, 2.1, '#2c5a3e');
  pc.set(8, 2 + b, '#4a8a58'); pc.set(9, 3 + b, '#101018');
  pc.rect(11, 4 + b, 2, 1, C.gold[2]);
  pc.rect(3, 6 + b, 4, 1, C.wood[1]);
  selectiveOutline(pc, 0.55);
  return pc;
}

/** Bird seen from above-side; 4 wing positions. */
export function bird(frame: number): LitCanvas {
  const pc = new LitCanvas(11, 7);
  const lift = [2, 0, -2, 0][frame % 4];
  const c = '#20242a';
  pc.rect(4, 3, 4, 1, c); pc.set(8, 3, C.gold[2]);
  for (let k = 1; k <= 3; k++) { pc.set(5 - k * 0.4, 3 - Math.round((lift * k) / 3), c); pc.set(6 + k * 0.5, 3 - Math.round((lift * k) / 3), shadeOf(c, 0.2)); }
  pc.set(3, 3, c);
  return pc;
}

export function butterfly(frame: number, ramp: Ramp): LitCanvas {
  const pc = new LitCanvas(7, 5);
  if (frame % 2) { pc.rect(0, 0, 3, 3, ramp[1]); pc.rect(4, 0, 3, 3, ramp[1]); pc.set(1, 3, ramp[2]); pc.set(5, 3, ramp[2]); pc.set(1, 1, ramp[0]); pc.set(5, 1, ramp[0]); }
  else { pc.rect(2, 0, 1, 4, ramp[1]); pc.rect(4, 0, 1, 4, ramp[2]); }
  pc.rect(3, 1, 1, 3, C.stone[6]);
  return pc;
}

export function lilyPad(): LitCanvas {
  const pc = new LitCanvas(10, 6);
  pc.ellipse(5, 3, 4.6, 2.5, (nx, ny) => (nx > 0.2 && Math.abs(ny) < 0.2 ? null : ny < -0.2 ? C.leafGreen[2] : C.leafGreen[3]));
  pc.set(3, 2, '#ffd8ec'); pc.set(4, 2, '#ffffff'); pc.set(4, 1, '#f4a8cc'); pc.set(5, 2, '#f4a8cc');
  return pc;
}

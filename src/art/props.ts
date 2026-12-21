// Things that make the kingdom feel lived in: cottages, a windmill, sheep, ducks,
// lanterns, fences, and small woodland clutter. All light comes from the upper left.
// Everything is drawn to the scale of a hero, who is 52 px tall (see docs/DESIGN.md).
import { LitCanvas, ditherPick, makeNoise, rng, selectiveOutline, shadeOf, type Ramp } from './pixel';
import { C } from './palette';
import { blob, bricks, cylT, door, shadedPoly, window_ } from './building';

const thatch = (x: number, y: number, x0: number, x1: number) =>
  0.2 + ((x - x0) / (x1 - x0)) * 0.36 + ((x * 3 + y) % 5 === 0 ? 0.14 : 0) + (y % 5 === 4 ? 0.12 : 0);

/** Timber-framed cottage. Doorstep at the bottom centre; smoke leaves from `CHIMNEY`. */
export function cottage(seed: number, roof: Ramp = C.roofTile): LitCanvas {
  const pc = new LitCanvas(COTTAGE.w, COTTAGE.h);
  const L = 11, R = 87, T = 50, B = 92;
  // chimney behind the roof
  bricks(pc, 66, 5, 11, 32, C.cobble, (x) => 0.2 + (x - 66) * 0.045, seed, { bw: 5 });
  pc.rect(65, 3, 13, 3, C.cobble[1]); pc.rect(65, 5, 13, 1, C.cobble[4]);
  // plaster walls, stained and flaking, on a stone footing
  const stain = makeNoise(seed + 40);
  for (let y = T; y < B; y++) for (let x = L; x < R; x++) {
    const t = 0.1 + ((x - L) / (R - L)) * 0.42 + Math.max(0, 1 - (y - T - 6) / 6) * 0.3 + (stain(x / 7, y / 6) - 0.5) * 0.34;
    pc.set(x, y, ditherPick(C.stoneWarm, t, x, y, 0.4));
  }
  bricks(pc, L, B - 8, R - L, 8, C.cobble, (x) => 0.3 + ((x - L) / (R - L)) * 0.25, seed + 1, { bw: 6, bh: 4, moss: 0.5 });
  // timber frame
  const beam = (x: number, y: number, w: number, h: number) => { pc.rect(x, y, w, h, C.wood[4]); if (w < h) pc.rect(x, y, 1, h, C.wood[3]); else pc.rect(x, y, w, 1, C.wood[3]); };
  for (let k = 0; k < 2; k++) {
    pc.line(L + 2, B - 10 + k, L + 24, T + 15 + k, C.wood[4]);
    pc.line(R - 3, B - 10 + k, R - 25, T + 15 + k, C.wood[4]);
  }
  beam(L, T + 13, R - L, 2);
  for (const x of [L, L + 24, R - 27, R - 3]) beam(x, T, 3, B - T - 8);
  door(pc, 40, B - 34, 18, 34);
  pc.rect(38, B - 1, 22, 2, C.cobble[2]); pc.rect(38, B, 22, 1, C.cobble[4]);
  // windows with a cross bar, shutters and a flower box
  for (const x of [L + 9, R - 18]) {
    window_(pc, x, T + 18, 9, 9, C.windowGlow, C.wood);
    pc.rect(x + 4, T + 18, 1, 9, C.wood[4]); pc.rect(x, T + 22, 9, 1, C.wood[4]);
    for (const sx of [x - 5, x + 11]) for (let j = 0; j < 11; j++) for (let i = 0; i < 3; i++) pc.set(sx + i, T + 17 + j, C.wood[j % 4 === 3 ? 4 : i === 2 ? 3 : 2]);
    pc.rect(x - 1, T + 29, 11, 3, C.wood[3]); pc.rect(x - 1, T + 31, 11, 1, C.wood[4]);
    for (let k = 0; k < 11; k++) pc.set(x - 1 + k, T + 28 - (k % 3 === 1 ? 1 : 0), k % 3 ? C.leafGreen[k % 2 ? 2 : 4] : k % 2 ? C.gold[1] : C.cloth[1]);
  }
  // steep roof with thick eaves; rows of slates or straw, each its own tone
  const r = rng(seed + 9), tone = Array.from({ length: 600 }, () => r());
  shadedPoly(pc, [[2, T + 7], [96, T + 7], [79, 13], [19, 13]], roof, (x, y) => {
    const row = Math.floor(y / 5), col = Math.floor((x + (row % 2) * 3) / 6), one = tone[(row * 37 + col) % 600];
    return 0.16 + ((x - 2) / 94) * 0.48 + (one - 0.5) * 0.24 + (y % 5 === 4 ? 0.2 : (x + (row % 2) * 3) % 6 === 0 ? 0.13 : 0) + (y > T + 3 ? 0.18 : 0);
  }, 0.25);
  pc.rect(18, 11, 62, 3, roof[1]); pc.rect(18, 13, 62, 1, roof[3]);
  selectiveOutline(pc, 0.6);
  return pc;
}
export const COTTAGE = { w: 98, h: 95 };
export const CHIMNEY = { x: 71, y: 2 };

/** Windmill tower; the sails are drawn on top by `sails` at (hub.x, hub.y). */
export function windmill(): LitCanvas {
  const pc = new LitCanvas(66, 122);
  const cx = 33, T = 38, B = 119, foot = 94;
  const stain = makeNoise(61);
  for (let y = T; y < B; y++) {
    const hw = 14 + ((y - T) / (B - T)) * 11;
    const sh = cylT(cx, hw, 0.12, 0.6);
    for (let x = Math.floor(cx - hw); x < Math.ceil(cx + hw); x++) {
      const stone = y > foot;
      const row = Math.floor(y / 5), mortar = stone && (y % 5 === 4 || (x + (row % 2) * 4) % 8 === 0);
      const t = sh(x) + (stone ? 0.14 : (stain(x / 7, y / 9) - 0.5) * 0.3) + (mortar ? 0.2 : 0) + Math.max(0, 1 - (y - T) / 9) * 0.3;
      pc.set(x, y, ditherPick(stone ? C.cobble : C.stoneWarm, t, x, y, 0.3));
    }
  }
  shadedPoly(pc, [[11, 42], [55, 42], [43, 11], [23, 11]], C.wood, (x, y) => thatch(x, y, 11, 55), 0.3);
  pc.rect(23, 9, 20, 3, C.wood[1]); pc.rect(23, 11, 20, 1, C.wood[3]);
  door(pc, cx - 9, B - 34, 18, 34);
  window_(pc, cx + 13, 84, 4, 7); // clear of the turning sails
  pc.ellipse(cx, 34, 4.5, 4.5, C.wood[3]);
  selectiveOutline(pc, 0.6);
  return pc;
}
export const MILL_HUB = { x: 33, y: 34 };
export const SAIL_FRAMES = 12;
/** Middle of the square sail sprite. */
export const SAIL_C = 49;

/** Four lattice sails, turned by frame/SAIL_FRAMES of a quarter turn. */
export function sails(frame: number): LitCanvas {
  const c = SAIL_C, pc = new LitCanvas(c * 2 + 1, c * 2 + 1);
  for (let k = 0; k < 4; k++) {
    const a = ((k + frame / SAIL_FRAMES) * Math.PI) / 2;
    const ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux;
    for (let d = 11; d < 46; d += 0.5) for (let w = 0.8; w < 11.5; w += 0.5) {
      const rib = Math.floor(d) % 6 === 0 || w > 10.6;
      const x = c + 0.5 + ux * d + vx * w, y = c + 0.5 + uy * d + vy * w;
      pc.set(x, y, rib ? C.wood[2] : C.bone[(k % 2 ? 2 : 1) + ((Math.floor(d / 6) * 5 + k) % 4 === 0 ? 1 : 0)]);
    }
    for (const o of [0, 1]) pc.line(c + o * Math.abs(uy), c + o * Math.abs(ux), c + ux * 46 + o * Math.abs(uy), c + uy * 46 + o * Math.abs(ux), C.wood[o ? 3 : 4]);
  }
  pc.ellipse(c + 0.5, c + 0.5, 3.4, 3.4, C.gold[2]);
  selectiveOutline(pc, 0.6);
  return pc;
}

/** Lantern on a post by the road, about head height. Lights up the road at night. */
export function lantern(): LitCanvas {
  const pc = new LitCanvas(16, 46);
  pc.rect(4, 6, 2, 38, C.wood[3]); pc.rect(5, 6, 1, 38, C.wood[4]);
  pc.rect(2, 43, 6, 2, C.cobble[3]); pc.rect(2, 43, 5, 1, C.cobble[1]);
  pc.rect(3, 4, 10, 2, C.wood[3]); pc.rect(3, 4, 10, 1, C.wood[2]);
  for (let k = 0; k < 4; k++) pc.set(6 + k, 9 - k, C.wood[4]);
  pc.rect(11, 6, 1, 2, C.steel[4]);
  pc.rect(9, 8, 5, 1, C.steel[4]);
  pc.glowRect(9, 9, 5, 5, C.windowGlow[2]); pc.glowRect(10, 10, 3, 3, C.windowGlow[1]); pc.glowRect(11, 11, 1, 2, C.windowGlow[0]);
  pc.rect(9, 14, 5, 1, C.steel[4]);
  pc.light(11, 12, 44, C.windowGlow[2]);
  selectiveOutline(pc, 0.6);
  return pc;
}

/** Split-rail fence, waist high. */
export function fence(len = 3): LitCanvas {
  const step = 15, pc = new LitCanvas(len * step + 6, 25);
  for (const y of [8, 15]) for (let x = 1; x < len * step + 5; x++) {
    const sag = Math.round(Math.sin((x / step) * Math.PI) ** 2);
    pc.set(x, y + sag, C.wood[1]); pc.set(x, y + 1 + sag, C.wood[2]); pc.set(x, y + 2 + sag, C.wood[4]);
  }
  for (let k = 0; k <= len; k++) {
    const x = k * step + 1, top = 2 + (k % 2);
    pc.rect(x, top, 4, 23 - top, C.wood[2]); pc.rect(x + 2, top, 2, 23 - top, C.wood[3]); pc.rect(x, top, 3, 1, C.wood[0]);
  }
  selectiveOutline(pc, 0.6);
  return pc;
}

export function haystack(): LitCanvas {
  const pc = new LitCanvas(42, 34);
  const r = rng(8), straw = Array.from({ length: 401 }, () => r());
  pc.ellipse(21, 22, 19, 21, (nx, ny) => {
    if (ny > 0.45) return null;
    const x = Math.floor(nx * 19 + 40), y = Math.floor(ny * 21 + 40);
    return ditherPick(C.gold, 0.26 + nx * 0.26 + ny * 0.25 + (straw[(x * 13 + Math.floor((y + (x % 3)) / 4) * 29) % 401] - 0.5) * 0.4, x, y, 0.3);
  });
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
  const r = rng(seed), pc = new LitCanvas(20, 28);
  for (let k = 0; k < 11; k++) {
    const x = 3 + Math.floor(r() * 14), h = 12 + Math.floor(r() * 11), lean = (r() - 0.5) * 5;
    for (let i = 0; i < h; i++) pc.set(x + (lean * i) / h, 27 - i, C.grass[i > h * 0.5 ? 1 : 3]);
    if (k % 3 === 0) pc.rect(Math.floor(x + lean), 26 - h, 2, 5, C.wood[3]);
  }
  return pc;
}

/** Frames 0-1 graze, 2-3 walk. Faces right. Its back reaches a hero's thigh. */
export function sheep(frame: number): LitCanvas {
  const pc = new LitCanvas(32, 24);
  const graze = frame < 2, step = frame % 2;
  for (const [x, up, far] of [[10, 1 - step, 1], [21, 1 - step, 1], [7, step, 0], [18, step, 0]]) pc.rect(x, 15, 2, (graze ? 8 : 8 - up) - far, C.stone[far ? 6 : 5]);
  const wool = ['#ece2cc', '#cfc1a8', '#a39580', '#665e52'];
  for (const [x, y, q] of [[8, 11, 5.6], [20, 11, 5.6], [14, 9.5, 7], [13, 13, 6], [18, 13, 5]]) blob(pc, x, y, q, q * 0.86, wool, -0.04, 0.2);
  const r = rng(5);
  for (let k = 0; k < 26; k++) { const x = 3 + Math.floor(r() * 21), y = 4 + Math.floor(r() * 13); if (pc.get(x, y) && pc.get(x + 1, y + 1)) { pc.set(x, y, wool[y < 10 ? 0 : 1]); pc.set(x + 1, y + 1, wool[2]); } }
  const hy = graze ? 14 + step : 5;
  pc.poly([[23, hy], [27, hy], [30, hy + 5], [29, hy + 7], [25, hy + 6]], () => C.stone[5]);
  pc.rect(22, hy + 1, 2, 2, C.stone[4]); pc.set(27, hy + 2, C.white); pc.rect(24, hy - 1, 3, 1, wool[1]);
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

// Things that make the kingdom feel lived in: cottages, a windmill, sheep, ducks,
// lanterns, fences, and small woodland clutter. All light comes from the upper left.
// Everything is drawn to the scale of a hero, who is 52 px tall (see docs/DESIGN.md).
import { LitCanvas, ditherPick, makeNoise, rng, selectiveOutline, shadeOf, type Ramp } from './pixel';
import { C } from './palette';
import { blob, bricks, cylT, door, shadedPoly, window_ } from './building';

/** Doorway set into a wall: stone frame, a dark reveal on the lit side, plank door, step. */
function doorway(pc: LitCanvas, x: number, y: number, w: number, h: number): void {
  for (let j = -3; j < h; j++) for (let i = -3; i < w + 3; i++) {
    const arch = j < 1 && (i < -1 || i > w);
    if (arch || (i >= 0 && i < w && j >= 0)) continue;
    pc.set(x + i, y + j, ditherPick(C.cobble, (i >= w ? 0.46 : 0.16) + ((Math.floor((j + 3) / 5) + (i < 0 ? 0 : 1)) % 2) * 0.12 + ((j + 3) % 5 === 4 ? 0.3 : 0), x + i, y + j, 0.3));
  }
  door(pc, x, y, w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = pc.get(x + i, y + j);
    if (c && (i < 2 || j < 4)) pc.set(x + i, y + j, shadeOf(c, i < 2 && j > 3 ? 0.55 : 0.68)); // the wall's thickness shades it
  }
  for (const yy of [0.25, 0.72]) pc.rect(x + 3, Math.round(y + h * yy), w - 6, 1, C.steel[5]); // hinges
  for (let k = 0; k < 2; k++) { // two worn steps
    pc.rect(x - 3 - k * 2, y + h + k * 2, w + 6 + k * 4, 1, C.cobble[1]);
    pc.rect(x - 3 - k * 2, y + h + 1 + k * 2, w + 6 + k * 4, 1, C.cobble[4]);
  }
}

/**
 * Timber-framed cottage seen from its corner: a sunlit front, a gable end in shade that
 * runs back to the right, and a roof with real thickness. Smoke leaves from `CHIMNEY`.
 */
export function cottage(seed: number, roof: Ramp = C.roofTile): LitCanvas {
  const pc = new LitCanvas(COTTAGE.w, COTTAGE.h);
  const L = 9, E = 72, D = 30, T = 52, B = 93; // front from L to the corner E, gable D deep
  const back = (u: number) => u * 0.34; // how far the ground line rises along the gable
  const stain = makeNoise(seed + 40), r = rng(seed + 9), tone = Array.from({ length: 700 }, () => r());
  const left = seed % 2 === 1; // which half of the front holds the window

  // --- walls. `v` is height measured down the wall itself, so rows follow the perspective
  const wall = (x: number, y: number, u: number, v: number, dark: number) => {
    if (v >= B - 9) { // stone footing
      const row = Math.floor((v - B + 9) / 4.5), lx = (u + (row % 2) * 4) % 8, joint = lx < 1 || (v - B + 9) % 4.5 < 1;
      pc.set(x, y, ditherPick(C.cobble, 0.2 + dark + (tone[(row * 31 + Math.floor((u + (row % 2) * 4) / 8) + (dark ? 90 : 0)) % 700] - 0.5) * 0.3 + (joint ? 0.28 : 0), x, y, 0.3));
    } else {
      const crumble = stain(u / 5 + dark * 40, v / 4) > 0.8; // bare stone where plaster fell away
      const t = 0.1 + dark + (stain(u / 7, v / 6) - 0.5) * 0.34 + Math.max(0, (v - B + 20) / 20) * 0.12;
      pc.set(x, y, ditherPick(crumble ? C.cobble : C.stoneWarm, t + (crumble ? 0.24 : 0), x, y, 0.4));
    }
  };
  const apexU = D / 2, apexV = 20;
  for (let x = E; x < E + D; x++) {
    const u = x - E, top = T - (1 - Math.abs(u - apexU) / apexU) * (T - apexV);
    for (let v = Math.floor(top); v < B; v++) {
      const y = Math.round(v - back(u));
      wall(x, y, u, v, 0.4 + (u / D) * 0.12);
      const post = u < 2 || u >= D - 2, tie = Math.abs(v - T) < 1.5 || Math.abs(v - T - 15) < 1, king = Math.abs(u - apexU) < 1 && v < T;
      const brace = v > T + 16 && v < B - 9 && Math.abs((u < apexU ? u : D - u) - (v - T - 16) * 0.42 - 1) < 1;
      if (v < B - 9 && (post || tie || king || brace)) pc.set(x, y, C.wood[post && u < 2 ? 4 : 5]);
    }
  }
  for (let y = T; y < B; y++) for (let x = L; x < E; x++) wall(x, y, x - L, y, ((x - L) / (E - L)) * 0.1);
  const beam = (x: number, y: number, w: number, h: number) => { pc.rect(x, y, w, h, C.wood[3]); if (w < h) { pc.rect(x, y, 1, h, C.wood[2]); pc.rect(x + w, y, 1, h, C.stoneWarm[4]); } else { pc.rect(x, y, w, 1, C.wood[2]); pc.rect(x, y + h, w, 1, C.stoneWarm[4]); } };
  beam(L, T + 15, E - L, 2);
  for (const x of [L, left ? L + 28 : E - 31, E - 3]) beam(x, T, 3, B - T - 9);
  for (let k = 0; k < 2; k++) pc.line(left ? E - 4 : L + 3, B - 12 + k, left ? E - 9 : L + 8, T + 17 + k, C.wood[4]);

  // --- openings, set back into the wall
  const dx = left ? L + 37 : L + 11, wx = left ? L + 9 : E - 20;
  doorway(pc, dx, B - 34, 17, 33);
  window_(pc, wx, T + 19, 10, 10, C.windowGlow, C.wood);
  pc.rect(wx + 5, T + 19, 1, 10, C.wood[4]); pc.rect(wx, T + 23, 10, 1, C.wood[4]);
  for (const sx of [wx - 5, wx + 12]) for (let j = 0; j < 12; j++) for (let i = 0; i < 3; i++) pc.set(sx + i, T + 18 + j, C.wood[j % 4 === 3 ? 4 : i === 2 ? 3 : 1]);
  pc.rect(wx - 2, T + 31, 14, 4, C.wood[3]); pc.rect(wx - 2, T + 31, 14, 1, C.wood[1]); pc.rect(wx - 1, T + 35, 14, 2, C.stoneWarm[4]);
  for (let k = 0; k < 14; k++) for (let j = 0; j < 1 + ((k * 5) % 3); j++) pc.set(wx - 2 + k, T + 30 - j, (k + j) % 4 === 1 ? (k % 3 ? C.cloth[1] : C.gold[1]) : C.leafGreen[k % 2 ? 2 : 4]);
  // a small window in the gable, leaning with the wall
  for (let u = 11; u < 20; u++) for (let v = T + 20; v < T + 31; v++) {
    const x = E + u, y = Math.round(v - back(u)), rim = u === 11 || u === 19 || v === T + 20 || v === T + 30;
    if (rim) pc.set(x, y, C.wood[v === T + 30 ? 3 : 5]);
    else if (u === 15 || v === T + 25) pc.set(x, y, C.wood[5]);
    else pc.nightGlow(x, y, C.castle[7], C.windowGlow[u < 14 ? 1 : 2]);
  }
  pc.light(E + 15, T + 20, 22, C.windowGlow[1]);

  // --- shade the eaves throw on the front, deeper under the overhang
  for (let y = T; y < T + 13; y++) for (let x = L; x < E; x++) {
    const c = pc.get(x, y), k = y - T - 7 - (x % 5 === 0 ? 1 : 0);
    if (c) pc.set(x, y, shadeOf(c, k < 0 ? 0.62 : 0.62 - k * 0.12));
  }

  // --- roof: the front slope, then the thick verge running down both sides of the gable
  const y0 = 14, y1 = T + 8, thatched = roof === C.thatch;
  for (let y = y0; y <= y1 + 3; y++) {
    const p = Math.min(1, (y - y0) / (y1 - y0)), sag = thatched ? 0 : Math.sin(p * Math.PI) * 1.2;
    const l = 22 - p * 19 + sag, q = E + apexU + 3 - p * (apexU - 1);
    for (let x = Math.floor(l); x < q; x++) {
      const dip = Math.sin(((x - l) / (q - l)) * Math.PI) * 1.6; // the ridge has settled in the middle
      const v = y - dip;
      if (v < y0) continue;
      if (y > y1) { pc.set(x, y, roof[y === y1 + 3 ? 6 : thatched ? 4 : 5]); continue; } // thickness of the eaves
      const rowH = thatched ? 9 : 5, row = Math.floor((v - y0) / rowH), off = (row % 2) * 3.5, col = Math.floor((x - l + off) / 7), in7 = (((x - l + off) % 7) + 7) % 7, inR = (v - y0) % rowH;
      const one = tone[(row * 37 + col * 3 + 700) % 700];
      let t = 0.1 + ((x - l) / (q - l)) * 0.2 + p * 0.12 + (stain(x / 9, y / 8) - 0.5) * 0.22;
      if (thatched) t += (tone[(x * 7 + Math.floor((y + (x % 4)) / 5) * 53) % 700] - 0.5) * 0.36 + (inR > rowH - 2 ? 0.24 : 0);
      else t += (one - 0.5) * 0.3 + (inR >= rowH - 1 ? 0.3 : inR < 1 ? -0.08 : 0) + (in7 < 1 ? 0.18 : 0);
      const moss = p > 0.45 && stain(x / 6 + 60, y / 4) > 0.8;
      pc.set(x, y, ditherPick(moss ? C.moss : roof, t + (moss ? 0.1 : 0), x, y, 0.25));
    }
  }
  const ax = E + apexU + 3, ay = y0 - 1; // top of the gable
  const verge = (x2: number, y2: number, dark: number) => {
    const n = Math.max(Math.abs(x2 - ax), Math.abs(y2 - ay));
    for (let k = 0; k <= n; k++) {
      const x = Math.round(ax + ((x2 - ax) * k) / n), y = Math.round(ay + ((y2 - ay) * k) / n);
      for (let w = 0; w < 5; w++) pc.set(x + (dark > 4 ? -1 : 0), y + w, roof[Math.min(6, w === 0 ? dark - 2 : w < 3 ? dark - 1 : dark)]);
      for (let w = 5; w < 10; w++) { const c = pc.get(x, y + w); if (c && x > E) pc.set(x, y + w, shadeOf(c, 0.5)); }
    }
  };
  verge(E + D + 5, T - 1, 5);
  verge(E + 4, y1, 4);
  for (let x = 21; x <= ax; x++) { // ridge tiles
    const y = Math.round(y0 - 2 + Math.sin(((x - 21) / (ax - 21)) * Math.PI) * 1.6);
    pc.set(x, y, roof[x % 6 === 0 ? 3 : 0]); pc.set(x, y + 1, roof[x % 6 === 0 ? 4 : 1]); pc.set(x, y + 2, roof[3]);
  }

  // --- chimney standing out of the slope: lit front, dark side, its shadow on the tiles
  for (let k = 0; k < 22; k++) for (let w = 0; w < 9; w++) { const x = 45 + w + Math.floor(k * 0.7), y = 22 + k, c = pc.get(x, y); if (c && y < y1 - 6) pc.set(x, y, shadeOf(c, 0.42)); }
  bricks(pc, 36, 6, 9, 22, C.cobble, (_x, y) => 0.14 + (y < 9 ? 0.16 : 0), seed, { bw: 5, bh: 4 });
  for (let u = 0; u < 5; u++) for (let v = 6; v < 27 - u; v++) pc.set(45 + u, v - Math.round(u * 0.3), C.cobble[v % 4 === 3 ? 5 : 4]);
  pc.rect(35, 3, 11, 3, C.cobble[1]); pc.rect(35, 5, 11, 1, C.cobble[3]); pc.rect(46, 2, 5, 3, C.cobble[4]); pc.rect(37, 2, 12, 1, C.cobble[6 - 1]);

  // --- a rain barrel at the corner and logs stacked against the gable
  for (let y = B - 15; y < B + 1; y++) { const hw = 5 + Math.sin(((y - B + 15) / 16) * Math.PI) * 1.2; for (let x = Math.floor(E + 1 - hw); x < E + 1 + hw; x++) pc.set(x, y, (y - B + 15) % 6 === 3 ? C.steel[x < E + 1 ? 3 : 5] : ditherPick(C.wood, cylT(E + 1, hw, 0.14, 0.7)(x), x, y, 0.3)); }
  pc.ellipse(E + 1, B - 15, 5, 1.8, C.wood[1]); pc.ellipse(E + 1, B - 15, 3.6, 1, C.water[4]);
  for (const [u, n] of [[11, 3], [15.5, 2], [20, 3], [24, 2]]) for (let k = 0; k < n; k++) { const x = E + u, y = B - 3 - back(u) - k * 4; pc.ellipse(x, y, 2.4, 2.2, C.bark[4]); pc.ellipse(x - 0.3, y - 0.3, 1.5, 1.4, C.wood[k % 2 ? 2 : 1]); }
  selectiveOutline(pc, 0.6);
  return pc;
}
export const COTTAGE = { w: 110, h: 99 };
export const CHIMNEY = { x: 43, y: 2 };

/** Windmill tower; the sails are drawn on top by `sails` at (hub.x, hub.y). */
export function windmill(cap: Ramp = C.wood): LitCanvas {
  const pc = new LitCanvas(70, 124);
  const cx = 35, T = 36, B = 118, foot = 90, deck = 72;
  const stain = makeNoise(61), half = (y: number) => 13.5 + ((y - T) / (B - T)) ** 1.25 * 12;
  /** sun on the left third, a long turn into shade, a little bounced light on the far rim */
  const round = (n: number) => { const s = Math.max(0, Math.min(1, (n + 0.25) / 1.05)); return 0.08 + (n < -0.8 ? 0.12 : 0) + s * s * (3 - 2 * s) * 0.72 - (n > 0.88 ? 0.1 : 0); };
  for (let x = 0; x < pc.w; x++) for (let y = T; y < B + 5; y++) {
    const hb = half(Math.min(y, B)), n = (x + 0.5 - cx) / hb;
    if (Math.abs(n) >= 1 || y > B + Math.sqrt(1 - n * n) * 4) continue; // rounded foot
    const a = Math.asin(n) * hb, v = y - Math.sqrt(1 - n * n) * 4; // courses bend around the tower
    const row = Math.floor(v / 5), stone = v > foot || stain(a / 6 + 20, v / 5) > 0.83;
    const joint = stone && (((v % 5) + 5) % 5 < 1 || (((a + (row % 2) * 4) % 8) + 8) % 8 < 1);
    pc.set(x, y, ditherPick(stone ? C.cobble : C.stoneWarm, round(n) + (stain(a / 7, v / 9) - 0.5) * 0.28 + (stone ? 0.08 : 0) + (joint ? 0.2 : 0) + Math.max(0, 1 - (v - T - 4) / 9) * 0.34, x, y, 0.3));
  }
  // cap: a shingled dome with a lit crown and deep eaves
  for (let y = 7; y < 46; y++) for (let x = 0; x < pc.w; x++) {
    const p = (y - 7) / 33, hw = 20 * Math.sqrt(Math.min(1, p * 1.25)) + p * 1.5, n = (x + 0.5 - cx) / hw;
    if (Math.abs(n) >= 1) continue;
    const bow = Math.sqrt(1 - n * n) * 5, v = y - bow * p;
    if (y > 38 + bow) continue;
    const rim = y > 35 + bow, row = Math.floor(v / 4);
    const t = round(n) * 0.95 + (((v % 4) + 4) % 4 < 1 ? 0.2 : 0) + ((x + row * 3) % 5 === 0 ? 0.1 : 0) - Math.max(0, 0.3 - p) * 0.3;
    pc.set(x, y, rim ? C.wood[5] : ditherPick(cap, t, x, y, 0.3));
  }
  // walkway around the waist, with its shadow below and a rail in front
  const dw = half(deck) + 7;
  for (let x = Math.floor(cx - dw); x < cx + dw; x++) {
    const n = (x + 0.5 - cx) / dw, y = Math.round(deck + Math.sqrt(Math.max(0, 1 - n * n)) * 6);
    for (let j = 3; j < 13; j++) { const c = pc.get(x, y + j); if (c) pc.set(x, y + j, shadeOf(c, 0.6 - j * 0.035)); }
    for (let yy = deck + 1; yy <= y; yy++) if (Math.abs(x + 0.5 - cx) > half(yy) || yy > deck + 3) pc.set(x, yy, C.wood[(x % 4 === 0 ? 3 : 1) + (n > 0.35 ? 1 : 0)]);
    pc.rect(x, y, 1, 1, C.wood[n > 0.3 ? 3 : 2]); pc.rect(x, y + 1, 1, 2, C.wood[5]);
    pc.set(x, y - 9, C.wood[n > 0.3 ? 3 : 1]); pc.set(x, y - 8, C.wood[4]);
    if ((x - Math.floor(cx)) % 6 === 0) pc.rect(x, y - 9, 1, 9, C.wood[n > 0.3 ? 4 : 2]);
    if ((x - Math.floor(cx)) % 12 === 0 && Math.abs(n) < 0.9) for (let k = 0; k < 7; k++) pc.set(x - Math.round(Math.sign(n) * k * 0.6), y + 3 + k, C.wood[4]);
  }
  doorway(pc, cx - 9, B - 30, 18, 33);
  window_(pc, cx + 13, 98, 4, 7); // clear of the turning sails
  pc.ellipse(cx, 32, 5, 5, C.wood[5]); pc.ellipse(cx - 0.6, 31.4, 3.8, 3.8, C.wood[2]);
  selectiveOutline(pc, 0.6);
  return pc;
}
export const MILL_HUB = { x: 35, y: 32 };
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
  const pc = new LitCanvas(46, 38);
  const r = rng(8), straw = Array.from({ length: 401 }, () => r());
  for (let x = 1; x < 45; x++) for (let y = 1; y < 37; y++) {
    const p = Math.min(1, (y - 1) / 25), hw = 21 * Math.sqrt(p) * (1 - Math.max(0, y - 28) * 0.012), n = (x + 0.5 - 23) / Math.max(1, hw);
    if (Math.abs(n) >= 1 || y > 31 + Math.sqrt(1 - n * n) * 4) continue;
    const s = Math.max(0, Math.min(1, (n + 0.35) / 1.2)), strand = straw[(x * 13 + Math.floor((y + (x % 4)) / 5) * 29) % 401];
    pc.set(x, y, ditherPick(C.gold, 0.1 + s * s * 0.62 + (y / 38) * 0.2 + (strand - 0.5) * 0.36, x, y, 0.3));
  }
  for (const [x, y] of [[1, 34], [5, 36], [40, 35], [43, 33], [11, 36], [34, 36]]) pc.rect(x, y, 3, 1, C.gold[y % 2 ? 2 : 3]); // loose straw
  pc.rect(22, 0, 2, 4, C.wood[3]); // the pole it is stacked around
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

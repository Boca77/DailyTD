// Buildings that share the windmill's place from day to day, and the small things people
// leave outside in each season. Same rules as props.ts: sun from the upper left, sized
// against a 52 px hero, seen from the corner so every building has a lit and a dark side.
import { LitCanvas, ditherPick, makeNoise, rng, selectiveOutline, shadeOf, type Ramp } from './pixel';
import { C } from './palette';
import { door, ivy } from './building';

/** Rough stone courses. `v` is measured down the wall, `t` is its light (0 lit .. 1 dark). */
function courses(seed: number, ramp: Ramp = C.castle, bw = 7, bh = 4.5) {
  const r = rng(seed), tone = Array.from({ length: 701 }, () => r()), stain = makeNoise(seed + 3);
  return (pc: LitCanvas, x: number, y: number, u: number, v: number, t: number) => {
    const row = Math.floor(v / bh), a = u + (row & 1 ? bw / 2 : 0), col = Math.floor(a / bw);
    const joint = v - row * bh < 1 || a - col * bw < 1;
    pc.set(x, y, ditherPick(ramp, t + (tone[(((row * 37 + col * 11) % 701) + 701) % 701] - 0.5) * 0.26 + (joint ? 0.2 : 0) + (stain(u / 9, v / 7) - 0.5) * 0.24, x, y, 0.3));
  };
}

/** Pointed window with a stone surround; lights up at night. */
function lancet(pc: LitCanvas, x: number, y: number, w: number, h: number): void {
  for (let j = -2; j <= h; j++) for (let i = -1; i <= w; i++) {
    const arch = Math.max(0, 3 - j) * 0.6, inside = i >= 0 && i < w && j >= 0 && j < h && i >= arch - 1 && i < w - arch + 1;
    if (inside) { if (i === w >> 1 || j % 5 === 4) pc.set(x + i, y + j, C.castle[6]); else pc.nightGlow(x + i, y + j, C.castle[i === 0 ? 7 : 6], C.windowGlow[j < h / 2 ? 1 : 2]); }
    else if (j >= -1 || (i > 0 && i < w - 1)) pc.set(x + i, y + j, C.castle[i === w || j === h ? 1 : 3]);
  }
  pc.light(x + w / 2, y + h / 2, 16, C.windowGlow[1]);
}

/** Small stone chapel: a square bell tower with a shingled spire, and a nave under a steep roof. */
export function chapel(): LitCanvas {
  const pc = new LitCanvas(112, 134), B = 126, back = (u: number) => u * 0.34;
  const stone = courses(71), roof = C.slate;
  const r = rng(9), tone = Array.from({ length: 601 }, () => r()), stain = makeNoise(77);
  const shingle = (x: number, y: number, u: number, v: number, t: number) => {
    const row = Math.floor(v / 4), col = Math.floor((u + (row & 1) * 2.5) / 5), moss = t < 0.5 && stain(x / 6, y / 5) > 0.82;
    pc.set(x, y, ditherPick(moss ? C.moss : roof, t + (tone[(((row * 31 + col * 7) % 601) + 601) % 601] - 0.5) * 0.3 + (v - row * 4 >= 3 ? 0.24 : 0), x, y, 0.25));
  };
  // --- nave: long lit wall, dark gable running back
  const L = 36, E = 92, D = 16, T = 92;
  for (let u = 0; u < D; u++) { const top = T - (1 - Math.abs(u - 7) / 7) * 38; for (let v = Math.floor(top); v < B; v++) stone(pc, E + u, Math.round(v - back(u)), u, v, 0.6 + (u / D) * 0.14); }
  for (let x = L; x < E; x++) for (let y = T - 4; y < B; y++) stone(pc, x, y, x, y, 0.14 + ((x - L) / (E - L)) * 0.12 + Math.max(0, (y - B + 12) / 12) * 0.12);
  for (const x of [54, 72, 88]) for (let y = T + 4; y < B + 1; y++) { // buttresses, wider at the foot
    const out = y > B - 14 ? 1 : 0;
    for (let k = -1 - out; k < 4 + out; k++) pc.set(x + k, y, y === T + 4 || (out && y === B - 13) ? C.castle[0] : ditherPick(C.castle, (k > 2 ? 0.52 : 0.1) + (y % 5 === 0 ? 0.18 : 0), x + k, y, 0.3));
    for (let k = 4 + out; k < 7 + out; k++) { const c = pc.get(x + k, y); if (c && x + k < E) pc.set(x + k, y, shadeOf(c, 0.4)); }
  }
  for (const x of [45, 62, 80]) lancet(pc, x, T + 9, 5, 15);
  for (let y = 56; y <= T + 2; y++) { // roof slope
    const p = (y - 56) / (T - 56), q = E + 9 - p * 6;
    for (let x = L - 2; x < q; x++) { if (y > T - 1) { pc.set(x, y, roof[y === T + 2 ? 6 : 4]); continue; } shingle(x, y, x + p * 3, y - 56, 0.14 + p * 0.14 + ((x - L) / 60) * 0.12 + (stain(x / 10, y / 9) - 0.5) * 0.2); }
  }
  for (let y = T + 3; y < T + 8; y++) for (let x = L; x < E; x++) { const c = pc.get(x, y); if (c) pc.set(x, y, shadeOf(c, 0.5 - (y - T) * 0.05)); }
  for (let k = 0; k <= 36; k++) { // thick verge on the far side of the gable
    const x = Math.round(E + 9 + (k / 36) * 9), y = Math.round(54 + (k / 36) * 33);
    for (let w = 0; w < 5; w++) pc.set(x, y + w, roof[w === 0 ? 3 : 5]);
  }
  for (let x = L; x <= E + 9; x++) { pc.set(x, 54, roof[x % 6 ? 0 : 3]); pc.set(x, 55, roof[x % 6 ? 1 : 4]); pc.set(x, 56, roof[3]); }

  // --- bell tower in front
  const x0 = 7, x1 = 30, S = 11, top = 46;
  for (let u = 0; u < S; u++) for (let v = top; v < B + 3; v++) stone(pc, x1 + u, Math.round(v - back(u)), u, v, 0.56 + (u / S) * 0.16);
  for (let x = x0; x < x1; x++) for (let y = top; y < B + 3; y++) stone(pc, x, y, x, y, 0.1 + ((x - x0) / 23) * 0.12 + Math.max(0, (y - B + 12) / 15) * 0.14);
  for (const y of [70, 71]) { pc.rect(x0 - 1, y, x1 - x0 + 1, 1, C.castle[y === 70 ? 0 : 4]); for (let u = 0; u < S; u++) pc.set(x1 + u, Math.round(y - back(u)), C.castle[y === 70 ? 3 : 6]); }
  for (let j = 0; j < 15; j++) for (let i = 0; i < 11; i++) { // the open belfry and its bell
    if (j < 3 && Math.abs(i - 5) > 2 + j) continue;
    pc.set(13 + i, 53 + j, i === 0 || j === 14 ? C.castle[1] : C.castle[7]);
    if (i > 1 && i < 6 && j > 3) pc.set(x1 - 0 + i, 51 + j, C.castle[7]);
  }
  pc.poly([[17, 58], [20, 58], [22, 64], [15, 64]], (x) => C.gold[x < 18 ? 2 : x < 20 ? 3 : 4]); pc.rect(18, 65, 2, 1, C.gold[4]);
  for (let y = 76; y < 84; y++) for (let x = 14; x < 23; x++) { const d = Math.hypot(x - 18, y - 79.5); if (d < 4.4) { if (d > 3) pc.set(x, y, C.castle[y < 79 ? 3 : 1]); else pc.nightGlow(x, y, C.castle[7], C.windowGlow[1]); } }
  doorway(pc, 11, B - 32, 15, 33);
  // spire: lit face, dark face, eaves
  const ax = 21, ay = 5;
  for (let y = ay; y <= top + 2; y++) {
    const p = (y - ay) / (top + 2 - ay), l = ax + (x0 - 3 - ax) * p, m = ax + (x1 + 2 - ax) * p, q = ax + (x1 + S + 3 - ax) * p, lift = (x: number) => (x > m ? (x - m) * 0.34 * p : 0);
    for (let x = Math.floor(l); x < q; x++) shingle(x, Math.round(y - lift(x)), x - l, y, x < m ? 0.12 + ((x - l) / Math.max(1, m - l)) * 0.16 + p * 0.1 : 0.66);
  }
  for (let x = x0 - 3; x < x1 + 2; x++) { pc.set(x, top + 3, roof[5]); const c = pc.get(x, top + 4); if (c) for (let k = 4; k < 8; k++) { const d = pc.get(x, top + k); if (d) pc.set(x, top + k, shadeOf(d, 0.45)); } }
  pc.rect(ax, 0, 1, 7, C.steel[4]); pc.rect(ax - 2, 2, 5, 1, C.steel[4]);
  ivy(pc, 37, 96, 28, 4); ivy(pc, 9, 92, 34, 12); ivy(pc, 98, 84, 34, 3);
  selectiveOutline(pc, 0.6);
  return pc;
}

/** Stone frame, reveal, planks, worn steps. */
function doorway(pc: LitCanvas, x: number, y: number, w: number, h: number): void {
  for (let j = -3; j < h; j++) for (let i = -2; i < w + 2; i++) if (!(j < 0 && (i < 0 || i >= w))) pc.set(x + i, y + j, C.castle[(i >= w ? 3 : 1) + ((j + 3) % 5 === 4 ? 2 : 0)]);
  door(pc, x, y, w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = pc.get(x + i, y + j); if (c && (i < 2 || j < 4)) pc.set(x + i, y + j, shadeOf(c, 0.6)); }
  for (let k = 0; k < 2; k++) { pc.rect(x - 2 - k * 2, y + h + k, w + 4 + k * 4, 1, C.cobble[k ? 4 : 1]); }
}

/** Old round watchtower, broken open at the top and half taken back by ivy. Someone keeps a fire inside. */
export function watchtower(): LitCanvas {
  const pc = new LitCanvas(84, 128), cx = 40, B = 118, stone = courses(83, C.castle, 8, 5), nz = makeNoise(84), r = rng(85);
  const half = (y: number) => 21 + Math.max(0, (y - 84) / 34) ** 2 * 5;
  /** height of the broken rim around the tower; `n` runs -1..1 across it */
  const rim = (n: number, far: boolean) => (far ? 14 : 26) + (n + 0.2) * (far ? 10 : 26) + (Math.floor(nz(n * 5 + 9, far ? 3 : 8) * 5) - 2) * 4;
  const round = (n: number) => { const s = Math.max(0, Math.min(1, (n + 0.3) / 1.1)); return 0.1 + (n < -0.85 ? 0.12 : 0) + s * s * (3 - 2 * s) * 0.66; };
  for (let x = cx - 27; x < cx + 27; x++) { // inside of the far wall, in shade
    const n = (x + 0.5 - cx) / 20;
    if (Math.abs(n) >= 1) continue;
    for (let y = Math.round(rim(n, true)); y < 62; y++) stone(pc, x, y, Math.asin(n) * 20, y, 0.82 - n * 0.2 + (y > 40 ? 0.12 : 0));
  }
  for (const y of [34, 35]) for (let x = cx - 16; x < cx + 12; x++) pc.tint(x, y, C.wood[y === 34 ? 3 : 5]); // what is left of a floor
  for (let x = 0; x < pc.w; x++) for (let y = 12; y < B + 6; y++) {
    const h = half(Math.min(B, y)), n = (x + 0.5 - cx) / h;
    if (Math.abs(n) >= 1 || y < rim(n, false) || y > B + Math.sqrt(1 - n * n) * 5) continue;
    const v = y - Math.sqrt(1 - n * n) * 5;
    stone(pc, x, y, Math.asin(n) * h, v + 200, round(n) + (y - rim(n, false) < 2 ? -0.16 : 0) + Math.max(0, (y - B + 14) / 16) * 0.16);
  }
  // string course, arrow slits, a breach
  for (let x = cx - 22; x < cx + 22; x++) { const n = (x + 0.5 - cx) / 22, y = Math.round(72 + Math.sqrt(1 - n * n) * 5); if (pc.get(x, y)) { pc.set(x, y, C.castle[n < 0 ? 0 : 3]); pc.set(x, y + 1, C.castle[n < 0 ? 4 : 6]); } }
  for (const [x, y] of [[27, 56], [50, 62], [53, 92]]) { pc.rect(x - 1, y - 1, 4, 12, C.castle[x < cx ? 2 : 4]); for (let j = 0; j < 10; j++) for (let i = 0; i < 2; i++) pc.nightGlow(x + i, y + j, C.castle[7], j > 6 ? '#b8763a' : '#7a4a2a'); }
  // doorway without a door; firelight from inside
  for (let j = -4; j < 33; j++) for (let i = -3; i < 20; i++) {
    const X = 24 + i, Y = B - 29 + j, a = Math.hypot((i - 8) / 9, Math.min(0, j - 6) / 9), b = Math.hypot((i - 8) / 12, Math.min(0, j - 6) / 11);
    if (b > 1) continue;
    if (a > 1) { pc.set(X, Y, C.castle[(i > 8 ? 3 : 1) + ((j + 4) % 5 === 4 ? 2 : 0)]); continue; }
    // a small fire on the floor, its light dying away up the walls
    const far = Math.hypot((i - 11) / 1.1, j - 30) + (nz(i / 2.2, j / 2.2) - 0.5) * 5, day = C.castle[j > 28 || i < 2 ? 5 : 7];
    if (far < 21) pc.nightGlow(X, Y, day, far < 3.5 ? C.windowGlow[1] : far < 6.5 ? '#d08a3c' : far < 10.5 ? '#94562c' : far < 15.5 ? '#5a3524' : '#35231e');
    else pc.set(X, Y, day);
  }
  pc.light(34, B - 4, 34, C.windowGlow[2]);
  for (let k = 0; k < 15; k++) { // fallen stones, most of them below the gap
    const x = k < 11 ? 56 + r() * 24 : 4 + r() * 12, y = B - 1 + r() * 7, w = 3 + r() * 4, h = 2.4 + r() * 2.4;
    pc.ellipse(x, y, w, h, (nx, ny) => ditherPick(C.castle, 0.32 + nx * 0.3 + ny * 0.36, x + nx * w, y + ny * h, 0.4));
  }
  for (const [x, y, l, s] of [[22, 40, 70, 2], [25, 34, 60, 6], [46, 66, 50, 9], [57, 74, 44, 5], [36, 78, 14, 7], [60, 90, 28, 11]]) ivy(pc, x, y, l, s);
  selectiveOutline(pc, 0.6);
  return pc;
}

/** Three straw hives on a plank. */
export function beehives(): LitCanvas {
  const pc = new LitCanvas(48, 30);
  for (const x of [5, 23, 40]) { pc.rect(x, 22, 3, 7, C.wood[3]); pc.rect(x + 2, 22, 1, 7, C.wood[4]); }
  pc.rect(1, 20, 46, 1, C.wood[1]); pc.rect(1, 21, 46, 2, C.wood[3]);
  for (const [x, h] of [[9, 15], [24, 17], [39, 14]]) for (let y = 0; y < h; y++) {
    const hw = 6.6 * Math.sqrt(Math.min(1, (y + 0.6) / h * 1.25));
    for (let i = Math.floor(-hw); i < hw; i++) { const n = i / hw; pc.set(x + i, 20 - h + y, ditherPick(C.thatch, 0.22 + n * 0.3 + (y % 3 === 2 ? 0.24 : 0) + (y / h) * 0.12, x + i, y, 0.3)); }
    if (y > h - 4) pc.rect(x - 2, 20 - h + y, 3, 1, C.thatch[6]);
  }
  selectiveOutline(pc, 0.6);
  return pc;
}

/** A pumpkin patch among its own leaves. */
export function pumpkins(): LitCanvas {
  const pc = new LitCanvas(52, 24), r = rng(3), skin: Ramp = ['#b58350', '#935c34', '#744429', '#553324', '#3a2620', '#271c1c'];
  for (let k = 0; k < 60; k++) { const x = 2 + r() * 47, y = 11 + r() * 10; pc.ellipse(x, y, 2 + r() * 1.6, 1.4, C.leafGreen[2 + Math.floor(r() * 3)]); }
  for (const [x, y, q] of [[13, 12, 5.4], [37, 11, 4.8], [25, 15, 6.2], [44, 16, 3.8], [6, 17, 3.4]]) {
    pc.ellipse(x, y, q, q * 0.78, (nx, ny) => ditherPick(skin, 0.34 + nx * 0.3 + ny * 0.32 + (Math.abs(((nx * 2.4 + 9) % 1) - 0.5) > 0.36 ? 0.18 : 0), x + nx * q, y + ny * q, 0.3));
    pc.rect(x - 1, Math.round(y - q * 0.78) - 2, 2, 3, C.moss[2]);
  }
  selectiveOutline(pc, 0.6);
  return pc;
}

/** Split logs stacked for the cold months. */
export function woodpile(): LitCanvas {
  const pc = new LitCanvas(46, 28);
  for (const x of [1, 41]) { pc.rect(x, 1, 3, 26, C.wood[2]); pc.rect(x + 2, 1, 1, 26, C.wood[4]); }
  for (let row = 0; row < 5; row++) for (let k = 0; k < 7 - (row & 1); k++) {
    const x = 7 + k * 5.4 + (row & 1) * 2.7, y = 24 - row * 4.6;
    pc.ellipse(x, y, 2.9, 2.6, C.bark[4]);
    pc.ellipse(x - 0.2, y - 0.2, 2.1, 1.9, (nx, ny) => (Math.hypot(nx, ny) < 0.35 ? C.wood[2] : C.wood[(k * 3 + row) % 4 === 0 ? 2 : nx + ny > 0.5 ? 2 : 1]));
  }
  selectiveOutline(pc, 0.6);
  return pc;
}

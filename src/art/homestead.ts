// What fills the country around a village or a farm: sheds, a stall, gardens, washing, a boat.
// Same rules as props.ts: sun from the upper left, seen from the corner, sized against a 52 px hero.
import { LitCanvas, ditherPick, makeNoise, rng, selectiveOutline, shadeOf, type Ramp } from './pixel';
import { C } from './palette';
import { cylT, door, window_ } from './building';
import { leafMass } from './foliage';

/** Low plank shed or stable: a lit front, a dark gable running back to the right, a heavy roof. */
export function shed(seed: number, roof: Ramp = C.thatch): LitCanvas {
  const pc = new LitCanvas(72, 64), L = 6, E = 46, D = 21, T = 33, B = 59, back = (u: number) => u * 0.34;
  const stain = makeNoise(seed + 40), r = rng(seed + 9), tone = Array.from({ length: 307 }, () => r());
  const plank = (x: number, y: number, u: number, v: number, dark: number) => {
    if (v > B - 5) { pc.set(x, y, ditherPick(C.cobble, 0.22 + dark + (Math.floor(u) % 6 < 1 ? 0.3 : 0) + (v < B - 4 ? -0.1 : 0.1) + (tone[Math.floor(u / 6) + (dark ? 60 : 0)] - 0.5) * 0.3, x, y, 0.3)); return; }
    const board = Math.floor(u / 4);
    pc.set(x, y, ditherPick(C.wood, 0.26 + dark + (tone[(board * 13 + (dark ? 90 : 7)) % 307] - 0.5) * 0.26 + (u - board * 4 < 1 ? 0.24 : 0) + (stain(u / 1.6, v / 9) - 0.5) * 0.3 + Math.max(0, (v - B + 14) / 14) * 0.12, x, y, 0.3));
  };
  for (let u = 0; u < D; u++) { const top = T - (1 - Math.abs(u - 10) / 10) * 21; for (let v = Math.floor(top); v < B; v++) plank(E + u, Math.round(v - back(u)), u, v, 0.34); }
  for (let y = T; y < B; y++) for (let x = L; x < E; x++) plank(x, y, x - L, y, ((x - L) / 40) * 0.08);
  for (const x of [L, E - 2]) { pc.rect(x, T, 2, B - T - 4, C.wood[1]); pc.rect(x + 2, T, 1, B - T - 4, C.wood[4]); }
  if (seed % 2) { // a stable, half its door open on the dark
    for (let y = B - 24; y < B; y++) for (let x = L + 9; x < L + 27; x++) pc.set(x, y, x === L + 9 || x === L + 26 || y === B - 24 ? C.wood[1] : y < B - 12 ? C.castle[x < L + 12 ? 6 : 7] : ditherPick(C.wood, 0.34 + ((x - L) % 4 === 0 ? 0.2 : 0) + (Math.abs(y - B + 11 - (x - L - 10) * 0.6) < 1 ? -0.2 : 0), x, y, 0.3));
    for (let k = 0; k < 9; k++) pc.set(L + 12 + Math.floor(r() * 12), B - 13 - Math.floor(r() * 2), C.gold[2 + (k % 2)]);
  } else {
    door(pc, L + 8, B - 26, 14, 26);
    pc.rect(L + 7, B - 27, 16, 1, C.wood[1]); pc.rect(L + 22, B - 26, 1, 26, C.wood[5]);
    window_(pc, L + 28, B - 19, 5, 6, C.windowGlow, C.wood);
  }
  for (let y = T; y < T + 8; y++) for (let x = L; x < E; x++) { const c = pc.get(x, y); if (c) pc.set(x, y, shadeOf(c, y < T + 5 ? 0.6 : 0.36)); }
  const y0 = 9, y1 = T + 4, thatched = roof === C.thatch;
  for (let y = y0; y <= y1 + 2; y++) {
    const p = Math.min(1, (y - y0) / (y1 - y0)), l = 13 - p * 11, q = E + 12 - p * 8;
    for (let x = Math.floor(l); x < q; x++) {
      const v = y - Math.sin(((x - l) / (q - l)) * Math.PI) * 1.3;
      if (v < y0) continue;
      if (y > y1) { pc.set(x, y, roof[y === y1 + 2 ? 6 : 4]); continue; }
      const h = thatched ? 8 : 4, row = Math.floor((v - y0) / h), inR = (v - y0) % h, moss = p > 0.35 && stain(x / 6 + 60, y / 4) > 0.72;
      let t = 0.12 + ((x - l) / (q - l)) * 0.18 + p * 0.14 + (stain(x / 9, y / 8) - 0.5) * 0.24 + (inR > h - 1.4 ? 0.26 : 0);
      t += (tone[(thatched ? x * 7 + Math.floor((y + (x % 4)) / 5) * 53 : row * 37 + Math.floor((x + (row & 1) * 3) / 6) * 3) % 307] - 0.5) * 0.34;
      pc.set(x, y, ditherPick(moss ? C.moss : roof, t + (moss ? 0.1 : 0), x, y, 0.25));
    }
  }
  const ax = E + 12, verge = (x2: number, y2: number, dark: number) => { const n = Math.max(Math.abs(x2 - ax), Math.abs(y2 - 8)); for (let k = 0; k <= n; k++) { const x = Math.round(ax + ((x2 - ax) * k) / n), y = Math.round(8 + ((y2 - 8) * k) / n); for (let w = 0; w < 4; w++) pc.set(x, y + w, roof[w === 0 ? dark - 2 : dark]); for (let w = 4; w < 8; w++) { const c = pc.get(x, y + w); if (c && x > E) pc.set(x, y + w, shadeOf(c, 0.5)); } } };
  verge(E + D + 3, T - 5, 5); verge(E + 3, y1, 4);
  for (let x = 12; x <= ax; x++) { pc.set(x, 8, roof[x % 6 ? 0 : 3]); pc.set(x, 9, roof[x % 6 ? 1 : 4]); }
  selectiveOutline(pc, 0.6);
  return pc;
}

/** Market stall: patched awning over a counter with baskets. */
export function stall(): LitCanvas {
  const pc = new LitCanvas(56, 50), nz = makeNoise(5), pale: Ramp = ['#dccfae', '#bfae8a', '#978868', '#6e624e', '#4c443b', '#322e2b'];
  for (const [x, c] of [[6, 3], [48, 4]] as const) { pc.rect(x, 12, 2, 36, C.wood[c]); }
  pc.rect(9, 18, 39, 13, C.castle[7]);
  for (let x = 4; x < 51; x++) for (let y = 30; y < 45; y++) pc.set(x, y, ditherPick(C.wood, (y < 32 ? 0.08 : 0.34) + (y > 32 && x % 7 === 0 ? 0.24 : 0) + ((x - 4) / 47) * 0.16 + (nz(x / 2, y / 8) - 0.5) * 0.24, x, y, 0.3));
  for (const x of [5, 47]) pc.rect(x, 44, 3, 5, C.wood[4]);
  const goods: [number, Ramp][] = [[8, C.roofTile], [20, C.leafGreen], [32, C.gold]];
  for (const [x, ramp] of goods) { // baskets of apples, greens and bread
    for (let k = 0; k < 9; k++) pc.ellipse(x + 1.5 + (k % 5) * 2.2, 26.6 - (k > 4 ? 1.8 : 0), 1.7, 1.5, (nx, ny) => ramp[nx + ny < -0.4 ? 1 : nx + ny < 0.5 ? 2 : 3]);
    for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) pc.set(x + i, 27 + j, C.thatch[((i + j * 2) % 4 === 0 ? 4 : 2) + (i > 8 ? 1 : 0)]);
  }
  for (let x = 2; x < 54; x++) { // awning: sags between its poles, scalloped hem
    const top = 5 + Math.sin((x / 56) * Math.PI) * 1.8, strip = Math.floor((x - 2) / 7) % 2, hem = 17 + Math.abs(Math.sin(((x - 2) / 7) * Math.PI)) * 3;
    for (let y = Math.round(top); y < hem; y++) pc.set(x, y, ditherPick(strip ? C.cloth : pale, 0.14 + ((x - 2) / 52) * 0.2 + (y > 14 ? 0.26 : ((y - top) / 10) * 0.12) + (nz(x / 4, y / 3) - 0.5) * 0.3, x, y, 0.3));
  }
  selectiveOutline(pc, 0.6);
  return pc;
}

/** A kitchen garden behind a low wattle fence: rows of cabbages, beans on sticks. */
export function garden(): LitCanvas {
  const pc = new LitCanvas(66, 38), r = rng(12);
  pc.poly([[8, 8], [62, 8], [58, 34], [2, 34]], (x, y) => ditherPick(C.bark, 0.42 + (y % 6 > 3 ? 0.18 : 0) + (r() - 0.5) * 0.2, x, y, 0.4));
  for (const y of [14, 20, 26]) for (let k = 0; k < 6; k++) {
    const x = 12 + k * 8 - (y - 14) * 0.3 + r() * 1.4;
    if (y === 14) { for (let j = 0; j < 12; j++) { pc.set(x, 14 - j, C.wood[2]); if (r() < 0.8) pc.set(x + (j % 2 ? 1 : -1), 14 - j, C.leafGreen[1 + Math.floor(r() * 3)]); if (r() < 0.5) pc.set(x + (j % 2 ? 2 : 1), 14 - j, C.leafGreen[3]); } continue; }
    if (r() < 0.12) continue;
    pc.ellipse(x, y, 3.2, 2.5, (nx, ny) => C.leafGreen[nx + ny < -0.5 ? 1 : nx * ny > 0.12 ? 3 : nx + ny < 0.4 ? 2 : 4]);
    pc.set(x, y - 1, C.leafGreen[0]);
  }
  const wattle = (x: number, y: number, h: number, dark: number) => { for (let j = 0; j < h; j++) pc.set(x, y - j, x % 5 === 0 ? C.wood[1 + dark] : C.thatch[2 + dark + ((x + j) % 4 < 2 ? 1 : 0)]); if (x % 5 === 0) pc.set(x, y - h, C.wood[1 + dark]); };
  for (let k = 0; k <= 26; k++) { wattle(Math.round(62 - (k / 26) * 4), 9 + k, 6, 1); }
  for (let x = 1; x < 60; x++) if (x < 24 || x > 33) wattle(x, 36, 8, 0);
  selectiveOutline(pc, 0.6);
  return pc;
}

/** Washing on a line between two posts. */
export function laundry(): LitCanvas {
  const pc = new LitCanvas(60, 42), nz = makeNoise(8), linen: Ramp = ['#e6dcc4', '#c9bda2', '#a09680', '#75705f'], blue: Ramp = ['#8c9aa8', '#6b7a8c', '#4d5a6c', '#374150'];
  for (const x of [3, 54]) { pc.rect(x, 4, 3, 37, C.wood[2]); pc.rect(x + 2, 4, 1, 37, C.wood[4]); }
  const line = (x: number) => Math.round(7 + Math.sin(((x - 4) / 51) * Math.PI) * 3);
  for (let x = 5; x < 55; x++) pc.set(x, line(x), C.thatch[1]);
  for (const [x0, w, h, ramp] of [[9, 13, 18, linen], [25, 9, 13, C.cloth], [37, 14, 16, blue]] as const) for (let i = 0; i < w; i++) {
    const y0 = line(x0 + i), hem = h + Math.round(Math.sin(i / 2.2) * 1.2);
    for (let j = 0; j < hem; j++) pc.set(x0 + i + Math.round((j / h) * 1.5), y0 + j, ditherPick(ramp.slice(0, 4), 0.16 + (Math.sin(i * 1.1 + j * 0.06) + 1) * 0.2 + (nz(i / 3, j / 6) - 0.5) * 0.3 + (j / h) * 0.12, i, j, 0.3));
  }
  selectiveOutline(pc, 0.6);
  return pc;
}

/** Barrels, a crate and a sack, left standing together. */
export function stores(): LitCanvas {
  const pc = new LitCanvas(42, 32);
  const barrel = (cx: number, B: number, q: number, h: number) => {
    for (let y = B - h; y < B; y++) { const p = (y - B + h) / h, hw = q + Math.sin(p * Math.PI) * 1.4; for (let x = Math.floor(cx - hw); x < cx + hw; x++) pc.set(x, y, Math.abs(p - 0.22) < 0.05 || Math.abs(p - 0.78) < 0.05 ? C.steel[x < cx ? 3 : 5] : ditherPick(C.wood, cylT(cx, hw, 0.14, 0.66)(x) + (x % 3 === 0 ? 0.1 : 0), x, y, 0.3)); }
    pc.ellipse(cx, B - h, q, 2, C.wood[1]); pc.ellipse(cx, B - h, q - 1.4, 1.1, C.wood[3]);
  };
  barrel(11, 25, 5.5, 18);
  for (let y = 11; y < 27; y++) for (let x = 17; x < 32; x++) pc.set(x, y, ditherPick(C.wood, 0.2 + (y === 11 || x === 17 ? -0.12 : 0) + ((y - 11) % 5 === 4 ? 0.3 : 0) + (x > 28 || y > 24 ? 0.12 : 0), x, y, 0.3));
  for (let u = 0; u < 5; u++) for (let y = 11; y < 27; y++) pc.set(32 + u, Math.round(y - u * 0.34), C.wood[(y - 11) % 5 === 4 ? 5 : 4]);
  pc.poly([[17, 11], [22, 9], [37, 9], [32, 11]], C.wood[0]);
  barrel(22, 31, 5, 15);
  pc.ellipse(34, 26, 5, 5, (nx, ny) => ditherPick(C.thatch, 0.2 + nx * 0.3 + ny * 0.2, nx * 5, ny * 5, 0.3)); pc.rect(33, 19, 3, 3, C.thatch[2]); pc.rect(33, 21, 3, 1, C.wood[4]);
  selectiveOutline(pc, 0.6);
  return pc;
}

/** Rowing boat drawn up on the bank, oars inside. */
export function boat(): LitCanvas {
  const pc = new LitCanvas(48, 22), top = (n: number) => 9 - Math.abs(n) ** 2.2 * 5, half = (n: number) => 5.4 * Math.sqrt(Math.max(0, 1 - n * n));
  for (let x = 1; x < 47; x++) {
    const n = (x + 0.5 - 24) / 23, q = half(n), t0 = top(n);
    for (let y = Math.floor(t0 - q * 0.5); y < t0 + q * 0.7; y++) pc.set(x, y, C.wood[y < t0 - q * 0.1 ? 4 : 5]); // inside
    for (let y = Math.floor(t0 + q * 0.7); y < 18 - Math.abs(n) ** 3 * 9; y++) pc.set(x, y, ditherPick(C.wood, 0.2 + Math.max(0, n) * 0.34 + (Math.floor(y - n * n * -5) % 4 === 0 ? 0.24 : 0) + (y / 18) * 0.14, x, y, 0.3));
    pc.set(x, Math.floor(t0 - q * 0.5), C.wood[2]); pc.rect(x, Math.floor(t0 + q * 0.7), 1, 2, C.wood[n < 0.3 ? 0 : 2]);
  }
  for (const x of [15, 29]) pc.poly([[x, 6], [x + 4, 6], [x + 3, 12], [x - 1, 12]], C.wood[2]);
  pc.line(8, 6, 40, 10, C.wood[1]); pc.line(8, 7, 40, 11, C.wood[3]);
  selectiveOutline(pc, 0.6);
  return pc;
}

/** Way sign with two weathered boards. */
export function signpost(): LitCanvas {
  const pc = new LitCanvas(32, 42);
  pc.rect(14, 3, 3, 38, C.wood[2]); pc.rect(16, 3, 1, 38, C.wood[4]);
  for (const [x, y, w, way] of [[3, 7, 24, 1], [7, 16, 21, -1]] as const) for (let i = 0; i < w; i++) {
    const tip = way > 0 ? w - 1 - i : i, h = Math.min(7, 1 + tip * 2);
    for (let j = 0; j < h; j++) pc.set(x + i, y + (7 - h) / 2 + j, ditherPick(C.wood, 0.14 + (i / w) * 0.2 + (j > h - 2 ? 0.3 : 0) + (i > 5 && i < w - 6 && j === 3 && i % 5 ? 0.4 : 0), x + i, y + j, 0.3));
  }
  for (const [x, y] of [[11, 40], [15, 41], [19, 40]]) pc.ellipse(x, y - 1, 2.6, 1.6, C.cobble[x > 14 ? 3 : 1]);
  selectiveOutline(pc, 0.6);
  return pc;
}

/** Stones piled up by travellers. */
export function cairn(seed: number): LitCanvas {
  const pc = new LitCanvas(28, 30), r = rng(seed);
  // flat stones, each lying a little askew on the one below, with dark gaps
  let y = 27, x = 14;
  for (let k = 0; y > 5; k++) {
    const w = Math.max(2.6, 9.5 - k * 1.5 + (r() - 0.5) * 2.4), h = 1.9 + r() * 1.5, tone = (r() - 0.5) * 0.3, tilt = (r() - 0.5) * 0.24;
    x += (r() - 0.5) * 2.6;
    for (let i = -w; i < w; i++) for (let j = -h; j < h; j++) if (Math.abs(i / w) ** 3 + Math.abs(j / h) ** 3 < 1) pc.set(x + i, y - h + j + i * tilt, ditherPick(C.stone, 0.34 + tone + (i / w) * 0.2 + (j / h) * 0.26, x + i, y + j, 0.4));
    if (k < 2) for (const e of [-1, 1]) pc.ellipse(x + e * (w + 1.5), y - 0.5, 2.6, 1.8, C.stone[e < 0 ? 2 : 4]);
    y -= h * 2 + 0.3;
  }
  selectiveOutline(pc, 0.6);
  return pc;
}

/** A great outcrop: tilted slabs shouldering each other up, sun on their left faces, scree and scrub at the foot. */
export function outcrop(seed: number, w: number, h: number): LitCanvas {
  const pc = new LitCanvas(w, h), r = rng(seed), nz = makeNoise(seed), n = Math.max(3, Math.round(w / 20)), B = h - 3;
  const peak = 0.25 + r() * 0.5;
  const slabs = Array.from({ length: n }, (_, k) => { const u = (k + 0.5 + (r() - 0.5) * 0.4) / n; return { x: u * w, w: (w / n) * (0.75 + r() * 0.35), top: h * (0.05 + Math.min(0.72, Math.abs(u - peak) * (0.9 + r() * 0.5)) + r() * 0.08), tilt: 0.25 + r() * 0.5 }; });
  // the ones behind first
  for (const s of slabs.sort((a, b) => a.top - b.top)) {
    const x0 = Math.floor(s.x - s.w), x1 = Math.ceil(s.x + s.w), ridge = s.x + s.w * 0.12;
    for (let x = Math.max(1, x0); x < Math.min(w - 1, x1); x++) {
      const e = (x - s.x) / s.w, top = s.top + Math.max(0, x - ridge) * s.tilt + Math.max(0, ridge - x) * 0.5 + (nz(x / 3, seed) - 0.5) * 5 + Math.max(0, Math.abs(e) - 0.72) * h * 1.3 + Math.max(0, 9 - x + nz(4, x) * 4) ** 1.6 * 1.2 + Math.max(0, x - w + 13 + nz(7, x / 2) * 4) ** 1.5 * 1.1;
      for (let y = Math.max(0, Math.floor(top)); y < B - Math.abs(x / w - 0.5) ** 3 * 22; y++) {
        const edge = ridge + (nz(y / 5, 9 + s.x) - 0.5) * 5 + (y - top) * 0.1; // where the lit face turns into the dark one
        const crack = Math.abs(nz((x + y * 0.32) / 5.5, y / 26 + s.x) - 0.5) < 0.035, bed = nz(x / 9 + s.x, (y + x * s.tilt * 0.6) / 3.2);
        let t = (x < edge ? 0.2 : 0.56) + (bed - 0.5) * 0.34 + ((y - top) / h) * 0.26 + (crack ? 0.3 : 0) + (y - top < 2 ? -0.16 : 0);
        if (x1 - x < 3) t += 0.16;
        const moss = y - top < 9 && nz(x / 5 + 30, y / 4) > 0.68;
        pc.set(x, y, ditherPick(moss ? C.moss : C.crag, moss ? 0.24 + (x > edge ? 0.3 : 0) + (nz(x, y) - 0.5) * 0.4 : t, x, y, 0.35));
      }
    }
  }
  for (let k = 0; k < w / 7; k++) { // scree
    const x = 4 + r() * (w - 8), y = B - 2 + r() * 3, q = 1.8 + r() * 3;
    pc.ellipse(x, y, q, q * 0.7, (nx, ny) => ditherPick(C.crag, 0.3 + nx * 0.28 + ny * 0.34, x + nx * q, y + ny * q, 0.4));
  }
  const tufts = Array.from({ length: 2 + Math.floor(r() * 2) }, () => ({ x: w * (0.08 + r() * 0.84), y: B - 3, r: 4 + r() * 3 }));
  leafMass(pc, tufts, C.leafGreen, seed + 9);
  selectiveOutline(pc, 0.5);
  return pc;
}

/** One stone lying in the ground or in water. */
export function cobbleStone(seed: number, w: number): LitCanvas {
  const h = Math.max(3, Math.round(w * 0.62)), pc = new LitCanvas(w, h), nz = makeNoise(seed), mossy = seed % 3 === 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (x + 0.5 - w / 2) / (w / 2), ny = (y + 0.5 - h / 2) / (h / 2);
    if (nx * nx + ny * ny + (nz(x / 2.5, y / 2.5) - 0.5) * 0.5 > 0.95) continue;
    pc.set(x, y, ditherPick(mossy && ny < -0.1 && nx < 0.4 ? C.moss : C.crag, 0.36 + nx * 0.3 + ny * 0.36 + (nz(x / 1.8, y / 1.8) - 0.5) * 0.3, x, y, 0.3));
  }
  return pc;
}

/** Long grass that has not been grazed. */
export function longGrass(seed: number, ramp: Ramp): LitCanvas {
  const r = rng(seed), pc = new LitCanvas(15, 13), seeds = seed % 3 === 0;
  for (let k = 0; k < 11; k++) {
    const x = 2 + r() * 10, h = 5 + r() * 6, lean = 0.6 + (r() - 0.4) * 4;
    for (let i = 0; i < h; i++) { const p = i / h; pc.set(x + lean * p * p, 12 - i, ramp[p > 0.8 ? 0 : p > 0.5 ? 1 : p > 0.22 ? 3 : 4]); }
    if (seeds && k % 3 === 0) pc.rect(x + lean, 12 - h, 1, 2, C.thatch[1]);
  }
  return pc;
}

export function fern(seed: number, ramp: Ramp): LitCanvas {
  const r = rng(seed), pc = new LitCanvas(19, 12);
  for (const a of [-2.75, -2.25, -1.75, -1.3, -0.85, -0.4]) {
    const len = 7 + r() * 3, sun = a < -1.5;
    for (let k = 0; k < len; k += 0.7) {
      const x = 9 + Math.cos(a) * k, y = 10 + Math.sin(a) * k * 0.95 + (k / len) ** 2 * 4, q = (1 - k / len) * 2.2 + 0.4;
      for (let j = -q; j <= q; j++) pc.set(x + j * 0.3, y + j, ramp[j < 0 ? (sun ? 1 : 2) : sun ? 3 : 4]);
      pc.set(x, y, ramp[sun ? 2 : 3]);
    }
  }
  return pc;
}

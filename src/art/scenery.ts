import { PixelCanvas, cylShade, rng } from './pixel';
import { OUTLINE, P } from './palette';
import { isoBlock } from './towers';

export const TILE_W = 32;
export const TILE_H = 16;

function diamond(pc: PixelCanvas, fill: (x: number, y: number) => string): void {
  for (let y = 0; y < TILE_H; y++) {
    const hw = y < TILE_H / 2 ? (y + 1) * 2 : (TILE_H - y) * 2;
    for (let x = 16 - hw; x < 16 + hw; x++) pc.set(x, y, fill(x, y));
  }
}

export function grassTile(variant: number): PixelCanvas {
  const pc = new PixelCanvas(TILE_W, TILE_H);
  const r = rng(1000 + variant);
  const base = variant % 3 === 0 ? P.grass[1] : '#64a043';
  diamond(pc, () => base);
  for (let i = 0; i < 7; i++) {
    const x = 6 + Math.floor(r() * 20), y = 3 + Math.floor(r() * 10);
    if (pc.get(x, y) === null) continue;
    // tiny grass tuft: light tip over a dark root
    pc.set(x, y, P.grass[0]);
    if (pc.get(x, y + 1) !== null) pc.set(x, y + 1, P.grass[2]);
  }
  if (variant === 4 || variant === 7) {
    // a flower or two
    const x = 10 + Math.floor(r() * 12), y = 5 + Math.floor(r() * 6);
    pc.set(x, y, variant === 4 ? P.white : P.gold[1]);
    pc.set(x, y + 1, P.grass[2]);
  }
  return pc;
}

export function roadTile(variant: number): PixelCanvas {
  const pc = new PixelCanvas(TILE_W, TILE_H);
  const r = rng(2000 + variant);
  diamond(pc, () => P.stoneWarm[1]);
  for (let i = 0; i < 9; i++) {
    const x = 5 + Math.floor(r() * 22), y = 2 + Math.floor(r() * 12);
    if (pc.get(x, y) === null) continue;
    pc.set(x, y, r() < 0.5 ? P.stoneWarm[2] : P.stoneWarm[0]);
  }
  // wheel ruts
  for (let k = 0; k < 2; k++) {
    const y = 6 + k * 4;
    for (let x = 8 + k * 2; x < 22 + k * 2; x += 2) if (pc.get(x, y) !== null) pc.set(x, y, P.leather[1]);
  }
  return pc;
}

export function plotTile(): PixelCanvas {
  const pc = new PixelCanvas(TILE_W, TILE_H);
  diamond(pc, (x, y) => {
    const edge = y === 0 || y === TILE_H - 1 || Math.abs(x + 0.5 - 16) >= (y < 8 ? (y + 1) * 2 : (TILE_H - y) * 2) - 2;
    return edge ? P.stoneWarm[2] : P.grass[2];
  });
  // corner stones
  for (const [x, y] of [[16, 1], [3, 7], [28, 7], [16, 14]]) pc.rect(x - 1, y, 2, 1, P.stoneWarm[0]);
  return pc;
}

export function pineTree(variant = 0): PixelCanvas {
  const pc = new PixelCanvas(16, 26);
  pc.rect(7, 20, 2, 5, P.wood[2]);
  const tiers: [number, number, number][] = [[20, 7, 6], [15, 6, 5], [10, 5, 5], [6, 3.5, 4]];
  const g = variant % 2 ? P.grass : P.green;
  for (const [base, hw, h] of tiers) {
    pc.poly([[8 - hw, base + 1], [8, base - h - 2], [8 + hw, base + 1]], (x) =>
      x < 6 ? g[1] : x < 9 ? g[2] : g[3],
    );
  }
  pc.set(6, 9, g[0]); pc.set(5, 14, g[0]); pc.set(4, 19, g[0]);
  pc.outline(OUTLINE);
  return pc;
}

export function oakTree(variant = 0): PixelCanvas {
  const pc = new PixelCanvas(20, 24);
  pc.rect(9, 15, 3, 8, P.wood[2]);
  pc.rect(9, 15, 1, 8, P.wood[1]);
  const g = variant % 2 ? P.green : P.grass;
  pc.ball(7, 11, 5, 4.5, g);
  pc.ball(13, 10, 5.5, 5, g);
  pc.ball(10, 6, 5.5, 4.5, g);
  if (variant % 3 === 2) { pc.set(7, 9, P.red[1]); pc.set(13, 7, P.red[1]); pc.set(15, 11, P.red[1]); }
  pc.outline(OUTLINE);
  return pc;
}

export function cloud(variant: number): PixelCanvas {
  const r = rng(3000 + variant);
  const w = 34 + Math.floor(r() * 18);
  const pc = new PixelCanvas(w, 16);
  const puffs = 3 + Math.floor(r() * 3);
  for (let i = 0; i < puffs; i++) {
    const cx = 6 + (i / (puffs - 1)) * (w - 12);
    const rad = 3 + r() * 4;
    pc.ellipse(cx, 15 - rad, rad + 1, rad, P.white);
  }
  pc.rect(2, 12, w - 4, 3, P.white);
  // soft blue underside
  for (let x = 0; x < w; x++) for (let y = 12; y < 16; y++) if (pc.get(x, y) !== null) pc.set(x, y, y > 13 ? '#cfe6f5' : '#e6f3fb');
  return pc;
}

/** The player's keep, with 5 try-banners (lowered ones are drawn grey). */
export function keep(triesLeft = 5, frame = 0): PixelCanvas {
  const pc = new PixelCanvas(72, 92);
  isoBlock(pc, 36, 62, 32, 5, P.stone, P.stone);

  const tower = (cx: number, rx: number, top: number, bot: number, apex: number) => {
    pc.cylinder(cx, rx, top, bot, rx / 2.6, P.stoneWarm);
    for (let y = top + 3; y < bot; y += 4) for (let x = cx - rx; x < cx + rx; x++) if (pc.get(x, y) === P.stoneWarm[1]) pc.set(x, y, P.stoneWarm[2]);
    pc.poly([[cx, apex], [cx - rx - 2, top + 1], [cx + rx + 2, top + 1]], (x) => cylShade((x + 0.5 - cx) / (rx + 2), P.red));
    pc.ellipse(cx, top + 1, rx + 2, rx / 2.6, (nx) => cylShade(nx, P.red));
  };
  // side towers + curtain wall
  tower(12, 6, 50, 76, 34);
  tower(60, 6, 50, 76, 34);
  pc.rect(16, 58, 40, 18, P.stoneWarm[1]);
  pc.rect(16, 58, 40, 1, P.stoneWarm[0]);
  for (let x = 17; x < 56; x += 4) pc.rect(x, 55, 2, 3, P.stoneWarm[1]);
  // main keep
  tower(36, 13, 28, 72, 9);
  // gate
  pc.rect(31, 62, 10, 12, OUTLINE);
  pc.rect(32, 63, 8, 11, P.wood[2]);
  for (let x = 33; x < 40; x += 2) pc.line(x, 63, x, 73, P.wood[3]);
  pc.rect(32, 63, 8, 1, P.steel[2]);
  // windows
  pc.rect(35, 40, 2, 4, OUTLINE); pc.rect(35, 41, 1, 2, P.glowYellow);
  // banners
  for (let i = 0; i < 5; i++) {
    const x = 24 + i * 5;
    const up = i < triesLeft;
    const c = up ? P.red : P.stone;
    pc.rect(x, 47, 3, up ? 7 : 3, c[1]);
    pc.rect(x + 2, 47, 1, up ? 7 : 3, c[2]);
    if (up) { pc.set(x, 54, c[1]); pc.set(x + 2, 54, c[2]); pc.set(x + 1, 50, P.gold[1]); }
    pc.rect(x - 1, 46, 5, 1, P.wood[2]);
  }
  // flag
  pc.line(36, 1, 36, 9, P.wood[2]);
  pc.poly([[37, 1], [43, 2 + (frame % 2)], [37, 5]], P.gold[1]);
  pc.outline(OUTLINE);
  return pc;
}

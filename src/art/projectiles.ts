// Projectiles fired by defenders.
import { LitCanvas } from './pixel';
import { C } from './palette';
import { blob, shadedPoly } from './building';

// ---------------------------------------------------------------- Projectiles

export function arrow(): LitCanvas {
  const pc = new LitCanvas(12, 3);
  pc.rect(2, 1, 7, 1, C.wood[1]);
  pc.set(9, 1, C.steel[1]); pc.set(10, 1, C.steel[2]); pc.set(11, 1, C.steel[3]);
  pc.set(0, 0, C.white); pc.set(1, 0, C.cloth[2]); pc.set(0, 2, C.white); pc.set(1, 2, C.cloth[2]);
  return pc;
}

export function magicBolt(frame = 0): LitCanvas {
  const pc = new LitCanvas(11, 11);
  pc.ellipse(5.5, 5.5, 4.2, 4.2, C.arcane[3] + '80');
  blob(pc, 5.5, 5.5, 3, 3, C.arcane, -0.2);
  for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) { const c = pc.get(x, y); if (c) pc.glow(x, y, c); }
  pc.glow(4, 4, C.white);
  const tips: [number, number][] = frame % 2 ? [[0, 5], [10, 5], [5, 0], [5, 10]] : [[1, 1], [9, 9], [9, 1], [1, 9]];
  for (const [x, y] of tips) pc.glow(x, y, C.arcane[1]);
  pc.light(5.5, 5.5, 14, C.arcane[2]);
  return pc;
}

export function iceShard(): LitCanvas {
  const pc = new LitCanvas(11, 5);
  shadedPoly(pc, [[0, 2.5], [6, 0], [11, 2.5], [6, 5]], C.ice, (x, y) => (y < 2 ? 0.05 : 0.3) + x * 0.02, 0.3);
  for (let y = 0; y < 5; y++) for (let x = 0; x < 11; x++) { const c = pc.get(x, y); if (c) pc.glow(x, y, c); }
  pc.light(6, 2.5, 10, C.ice[2]);
  return pc;
}

/** Iron pot of burning oil, thrown from the castle. */
export function oilPot(frame = 0): LitCanvas {
  const pc = new LitCanvas(13, 15);
  blob(pc, 6.5, 9.5, 5, 4.6, C.steel, 0.35);
  pc.rect(3, 5, 7, 1, C.steel[1]);
  pc.rect(4, 4, 5, 1, C.fire[3]);
  const tip = frame % 2 ? 5 : 7;
  for (const [x, y, k] of [[5, 3, 3], [6, 3, 2], [7, 3, 3], [6, 2, 3], [tip, 1, 4], [4, 4, 4], [8, 4, 4]] as const) pc.glow(x, y, C.fire[k]);
  pc.light(6.5, 4, 16, C.fire[3]);
  return pc;
}

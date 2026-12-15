// Defenders: people the player places on the map. Facing right, feet at the
// anchor. Each has a 4-frame idle and a 2-frame attack.
import { LitCanvas, ditherPick, selectiveOutline, type Ramp } from './pixel';
import { C } from './palette';
import { blob, cylT, shadedPoly } from './building';

function boots(pc: LitCanvas, x: number, top: number, ground: number, w: number, pants: Ramp, back: boolean): void {
  for (let y = top; y < ground - 3; y++) for (let i = 0; i < w; i++) pc.set(x + i, y, ditherPick(pants, (back ? 0.6 : 0.4) + i * 0.08, x + i, y, 0.4));
  for (let y = ground - 3; y <= ground; y++) for (let i = 0; i < w + (y >= ground - 1 ? 1 : 0); i++) {
    pc.set(x + i, y, ditherPick(C.leather, (back ? 0.6 : 0.35) + (y === ground ? 0.25 : 0), x + i, y, 0.4));
  }
}

function glowAll(pc: LitCanvas, x0: number, y0: number, x1: number, y1: number, ramp: readonly string[]): void {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const c = pc.get(x, y);
    if (c && ramp.includes(c)) pc.glow(x, y, c);
  }
}

// ---------------------------------------------------------------- Archer

export function archer(frame = 0, attack = false): LitCanvas {
  const pc = new LitCanvas(34, 44);
  const g = 42;
  const breathe = attack ? 0 : [0, 0, -1, -1][frame % 4];
  const sway = attack ? 0 : [0, 1, 1, 0][frame % 4];
  const b = breathe;

  // cape
  shadedPoly(pc, [[13, 19 + b], [17, 19 + b], [15, 37], [7 - sway, 36], [9 - sway, 28]], C.leafGreen, (x) => 0.62 + (17 - x) * 0.012);
  // quiver
  shadedPoly(pc, [[9, 18 + b], [12, 17 + b], [14, 28 + b], [11, 29 + b]], C.leather, (x) => 0.35 + (x - 9) * 0.05);
  for (const [x, c] of [[9, C.cloth[1]], [10, C.white], [11, C.cloth[2]]] as const) { pc.set(x, 15 + b, c); pc.set(x, 16 + b, C.wood[2]); }
  // legs
  boots(pc, 13, 31, g, 3, C.leather, true);
  boots(pc, 18, 31, g, 3, C.leather, false);
  // tunic
  shadedPoly(pc, [[13, 19 + b], [21, 19 + b], [22, 32], [12, 32]], C.leafGreen, (x, y) => cylT(17, 6, 0.22, 0.5)(x) + (y > 30 ? 0.12 : 0));
  for (let x = 12; x <= 22; x += 2) pc.set(x, 32, C.leafGreen[4]);
  pc.rect(12, 28 + b, 11, 1, C.leather[3]);
  pc.set(17, 28 + b, C.gold[1]);
  pc.line(14, 19 + b, 20, 28 + b, C.leather[2]); // strap
  // head: hood with face showing
  blob(pc, 17, 13 + b, 5, 5.2, C.leafGreen, 0.12);
  shadedPoly(pc, [[13, 11 + b], [9, 17 + b], [13, 17 + b]], C.leafGreen, () => 0.55); // hood tail
  shadedPoly(pc, [[18, 11 + b], [22, 12 + b], [22, 17 + b], [18, 17 + b]], C.skin, (x) => 0.2 + (x - 18) * 0.05);
  pc.set(20, 13 + b, C.skin[6]);
  pc.rect(19, 12 + b, 3, 1, C.leafGreen[4]); // hood brim shadow
  pc.set(22, 15 + b, C.skin[3]);

  // bow arm + bow
  const drawn = attack && frame % 2 === 0;
  const bx = 26;
  for (let y = 9; y <= 35; y++) {
    const p = (y - 22) / 13;
    const x = Math.round(bx + 3.2 * (1 - p * p));
    pc.set(x, y + b, ditherPick(C.wood, 0.3 + Math.abs(p) * 0.3, x, y));
    if (Math.abs(p) < 0.25) pc.set(x + 1, y + b, C.leather[3]); // grip
  }
  const hand: [number, number] = drawn ? [20, 21 + b] : [bx, 22 + b];
  pc.line(bx + 0, 9 + b, hand[0], hand[1], C.bone[1]);
  pc.line(hand[0], hand[1], bx + 0, 35 + b, C.bone[1]);
  // front arm to the bow grip
  shadedPoly(pc, [[19, 20 + b], [22, 20 + b], [bx + 1, 22 + b], [bx + 1, 24 + b], [20, 24 + b]], C.leafGreen, () => 0.35);
  blob(pc, bx + 2, 23 + b, 1.5, 1.5, C.skin);
  if (drawn) {
    // drawing hand at the cheek and an arrow on the string
    blob(pc, 20, 21 + b, 1.5, 1.5, C.skin);
    pc.line(20, 21 + b, 33, 21 + b, C.wood[1]);
    pc.set(33, 21 + b, C.steel[1]);
    pc.set(19, 20 + b, C.white); pc.set(19, 22 + b, C.cloth[2]);
  }
  selectiveOutline(pc, 0.62);
  return pc;
}

// ---------------------------------------------------------------- Mage

export function mage(frame = 0, attack = false): LitCanvas {
  const pc = new LitCanvas(36, 48);
  const g = 46;
  const b = attack ? 0 : [0, 0, -1, -1][frame % 4];
  const orbY = attack ? 18 : 22 + [0, -1, -1, 0][frame % 4];

  // casting circle on the ground during attack
  if (attack) {
    for (let a = 0; a < Math.PI * 2; a += 0.22) {
      const x = 17 + Math.cos(a + frame) * 12, y = g - 1 + Math.sin(a + frame) * 3;
      pc.glow(x, y, C.arcane[(Math.round(a * 5) % 3) + 1]);
    }
  }
  // robe
  shadedPoly(pc, [[13, 20 + b], [21, 20 + b], [25, g], [9, g]], C.arcane, (x, y) => cylT(17, 8, 0.5, 0.35)(x) + (y > g - 3 ? 0.1 : 0) + 0.05);
  for (let x = 8; x <= 26; x++) {
    if (pc.get(x, g - 1)) pc.set(x, g - 1, ditherPick(C.gold, 0.3 + (x - 8) * 0.03, x, g - 1));
  }
  for (let y = 24 + b; y < g - 1; y++) pc.set(18, y, C.gold[2]);
  pc.rect(13, 30 + b, 9, 1, C.gold[3]);
  // hood
  blob(pc, 17, 15 + b, 5.5, 6, C.arcane, 0.42);
  shadedPoly(pc, [[12, 14 + b], [8, 22 + b], [13, 21 + b]], C.arcane, () => 0.7);
  shadedPoly(pc, [[18, 13 + b], [22, 14 + b], [22, 19 + b], [18, 19 + b]], C.skin, (x) => 0.25 + (x - 18) * 0.05);
  pc.rect(18, 13 + b, 4, 1, C.arcane[5]);
  pc.glow(20, 15 + b, C.arcane[1]); // glowing eye
  pc.set(19, 19 + b, C.bone[1]); pc.set(20, 20 + b, C.bone[2]); // a wisp of beard
  // wide sleeve + hand reaching to the orb
  const handX = attack ? 27 : 24;
  shadedPoly(pc, [[18, 21 + b], [22, 21 + b], [handX, orbY + 3], [handX - 1, orbY + 6], [19, 27 + b]], C.arcane, () => 0.45);
  blob(pc, handX + 0.5, orbY + 3.5, 1.5, 1.5, C.skin);
  // orb
  const r = attack ? (frame % 2 ? 4.2 : 3.4) : 2.8;
  pc.ellipse(handX + 1, orbY, r + 1.5, r + 1.5, C.arcane[3] + '70');
  blob(pc, handX + 1, orbY, r, r, C.arcane, -0.25, 0.4);
  glowAll(pc, handX - 6, orbY - 7, handX + 8, orbY + 7, C.arcane);
  pc.glow(handX, orbY - 1, C.white);
  pc.light(handX + 1, orbY, attack ? 30 : 20, C.arcane[2]);

  selectiveOutline(pc, 0.62);
  // floating motes
  const motes: [number, number][][] = [[[8, 10], [29, 30]], [[7, 8], [30, 27]], [[9, 6], [28, 32]], [[6, 12], [31, 29]]];
  for (const [x, y] of motes[frame % 4]) pc.glow(x, y, C.arcane[1]);
  return pc;
}

// ---------------------------------------------------------------- Ice Wizard

export function iceWizard(frame = 0, attack = false): LitCanvas {
  const pc = new LitCanvas(38, 54);
  const g = 52, cx = 17;
  const b = attack ? 0 : [0, 0, -1, -1][frame % 4];
  const raise = 0;

  // frost on the ground
  pc.ellipse(cx, g - 0.5, 11, 2.5, (nx, ny) => ((Math.round(nx * 9) + Math.round(ny * 5)) % 3 === 0 ? C.ice[1] : C.ice[2] + 'aa'));
  // cape
  shadedPoly(pc, [[cx - 5, 22 + b], [cx + 5, 22 + b], [cx + 8, g - 1], [cx - 10, g - 1]], C.roofBlue, () => 0.74);
  // robe
  shadedPoly(pc, [[cx - 4, 21 + b], [cx + 5, 21 + b], [cx + 8, g - 1], [cx - 8, g - 1]], C.roofBlue, (x, y) => cylT(cx, 8, 0.15, 0.55)(x) + (y > g - 5 ? 0.08 : 0));
  for (let x = cx - 9; x <= cx + 9; x++) {
    if (pc.get(x, g - 2)) pc.set(x, g - 2, ditherPick(C.ice, 0.15 + (x - cx) * 0.03, x, g - 2));
    if (pc.get(x, g - 3) && x % 2) pc.set(x, g - 3, C.ice[2]);
    if (pc.get(x, 34 + b)) pc.set(x, 34 + b, ditherPick(C.leather, 0.4 + (x - cx) * 0.03, x, 34));
  }
  pc.set(cx, 34 + b, C.gold[1]);
  // head, beard, hat
  blob(pc, cx + 0.5, 17 + b, 4, 4, C.skin, 0.05);
  pc.set(cx + 2, 16 + b, C.skin[6]);
  shadedPoly(pc, [[cx - 3, 18 + b], [cx + 5, 18 + b], [cx + 1.5, 33 + b]], C.bone, (x) => (x < cx + 1 ? 0.05 : 0.3));
  pc.ellipse(cx + 0.5, 13 + b, 9, 2, (nx) => (nx < 0 ? C.roofBlue[2] : C.roofBlue[3]));
  shadedPoly(pc, [[cx - 5, 13 + b], [cx + 6, 13 + b], [cx + 5, 2 + b], [cx + 2, 0 + b]], C.roofBlue, (x, y) => cylT(cx, 6, 0.1, 0.5)(x) + (y < 4 ? 0.1 : 0));
  shadedPoly(pc, [[cx + 2, 0 + b], [cx + 9, 2 + b], [cx + 5, 4 + b]], C.roofBlue, () => 0.6);
  pc.set(cx, 7 + b, C.ice[0]); pc.set(cx - 1, 8 + b, C.ice[2]); pc.set(cx + 1, 8 + b, C.ice[2]); pc.set(cx, 9 + b, C.ice[1]);
  // arm + staff (raised when casting)
  const sx = cx + 10;
  shadedPoly(pc, [[cx + 4, 22 + b], [cx + 8, 22 + b], [sx, 28 + b - raise], [sx - 3, 30 + b - raise]], C.roofBlue, () => 0.45);
  for (let y = 8; y < g; y++) { pc.set(sx, y, C.wood[2]); pc.set(sx + 1, y, C.wood[4]); }
  blob(pc, sx, 28 + b - raise, 1.8, 1.8, C.skin);
  const ty = 2;
  shadedPoly(pc, [[sx + 0.5, -0.5 + ty + 4], [sx + 4.5, 4 + ty + 4], [sx + 0.5, 11 + ty + 4], [sx - 3.5, 4 + ty + 4]].map(([x, y]) => [x, y - 4] as [number, number]), C.ice, (x) => (x < sx ? 0.05 : 0.35), 0.4);
  glowAll(pc, sx - 4, Math.max(0, ty - 1), sx + 5, ty + 11, C.ice);
  pc.light(sx, 5 + ty, attack ? 30 : 20, C.ice[2]);

  selectiveOutline(pc, 0.62);
  if (attack) {
    // frost burst around the crystal
    const rr = frame % 2 ? 8 : 6;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
      pc.glow(sx + Math.cos(a) * rr, 7 + Math.sin(a) * rr, a % (Math.PI / 3) < 0.01 ? C.white : C.ice[2]);
    }
  }
  const glints: [number, number][][] = [[[sx - 6, 2], [sx + 6, 8]], [[sx + 6, 1], [sx - 5, 9]], [[sx - 7, 6], [sx + 5, 11]], [[sx + 7, 5], [sx - 6, 3]]];
  for (const [x, y] of glints[frame % 4]) pc.glow(x, Math.max(0, y - raise), C.white);
  return pc;
}

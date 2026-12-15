// Enemies (v2). All face right; the renderer mirrors them when they walk left.
// Walk cycles have 4 frames: contact, pass, contact (other leg), pass.
import { LitCanvas, ditherPick, selectiveOutline, type Ramp } from './pixel';
import { C } from './palette';
import { blob, shadedPoly } from './building';

function legPhase(frame: number): [number, number] {
  return ([[2, -2], [0, 0], [-2, 2], [0, 0]] as [number, number][])[frame % 4];
}
const bobOf = (frame: number) => (frame % 2 === 1 ? -1 : 0);

function leg(pc: LitCanvas, x: number, top: number, bottom: number, w: number, ramp: Ramp, foot: Ramp, back: boolean): void {
  for (let y = top; y < bottom; y++) for (let i = 0; i < w; i++) {
    pc.set(x + i, y, ditherPick(ramp, (back ? 0.55 : 0.3) + (i / w) * 0.25, x + i, y, 0.5));
  }
  for (let i = -1; i < w + 2; i++) pc.set(x + i, bottom, ditherPick(foot, back ? 0.6 : 0.4, x + i, bottom));
  for (let i = 0; i < w + 2; i++) pc.set(x + i, bottom + 1, foot[back ? 5 : 4]);
}

// ---------------------------------------------------------------- Goblin

export function goblin(frame = 0): LitCanvas {
  const pc = new LitCanvas(28, 28);
  const [lb, lf] = legPhase(frame);
  const b = bobOf(frame);
  leg(pc, 10 + lb, 20, 25, 2, C.goblin, C.leather, true);
  leg(pc, 14 + lf, 20, 25, 2, C.goblin, C.leather, false);
  // back arm
  shadedPoly(pc, [[8, 15 + b], [10, 15 + b], [9, 21 + b], [7, 21 + b]], C.goblin, () => 0.6);
  // ragged tunic
  blob(pc, 13, 18 + b, 5.5, 4.5, C.leather, 0.05);
  for (let x = 8; x < 19; x += 2) pc.set(x, 22 + b, C.leather[3]);
  pc.rect(8, 18 + b, 11, 1, C.leather[4]);
  // head
  blob(pc, 14, 10 + b, 6.5, 5.5, C.goblin, -0.02);
  // big back ear
  shadedPoly(pc, [[10, 8 + b], [1, 4 + b], [3, 8 + b], [9, 13 + b]], C.goblin, (x) => 0.35 + (10 - x) * 0.02);
  pc.set(4, 7 + b, C.goblin[5]); pc.set(6, 8 + b, C.goblin[5]); pc.set(7, 9 + b, C.cloth[4]);
  // long nose
  shadedPoly(pc, [[19, 10 + b], [25, 12 + b], [19, 14 + b]], C.goblin, (_x, y) => (y < 12 + b ? 0.2 : 0.5));
  // eye (glows faintly) + brow
  pc.glow(17, 9 + b, C.gold[1]); pc.glow(18, 9 + b, C.gold[0]);
  pc.set(19, 9 + b, C.goblin[6]);
  pc.rect(16, 7 + b, 4, 1, C.goblin[5]);
  // grin
  pc.rect(16, 14 + b, 5, 1, C.goblin[6]);
  pc.set(18, 14 + b, C.white); pc.set(20, 13 + b, C.white);
  // front arm with dagger
  shadedPoly(pc, [[15, 16 + b], [21, 17 + b], [21, 19 + b], [15, 19 + b]], C.goblin, () => 0.3);
  pc.set(22, 18 + b, C.leather[3]);
  for (let k = 0; k < 5; k++) pc.set(22 + (k > 2 ? 1 : 0), 17 - k + b, k < 1 ? C.leather[4] : C.steel[k === 4 ? 0 : 2]);
  selectiveOutline(pc, 0.65);
  return pc;
}

// ---------------------------------------------------------------- Orc

export function orc(frame = 0): LitCanvas {
  const pc = new LitCanvas(38, 38);
  const [lb, lf] = legPhase(frame);
  const b = bobOf(frame);
  // axe (behind)
  for (let k = 0; k < 28; k++) {
    const x = Math.round(26 + k * 0.12), y = 31 - k + b;
    pc.set(x, y, C.wood[3]); pc.set(x + 1, y, C.wood[2]);
  }
  shadedPoly(pc, [[28, 1 + b], [36, 0 + b], [37, 6 + b], [35, 12 + b], [28, 9 + b]], C.steel, (x, y) => 0.15 + (x - 28) * 0.03 + (y - b) * 0.02, 0.5);
  pc.rect(36, 1 + b, 1, 10, C.steel[0]);
  leg(pc, 11 + lb, 27, 33, 4, C.orc, C.leather, true);
  leg(pc, 17 + lf, 27, 33, 4, C.orc, C.leather, false);
  // torso + harness
  blob(pc, 17, 20 + b, 9, 7.5, C.orc);
  for (let k = 0; k < 12; k++) { pc.set(11 + k * 0.7, 14 + k + b, C.leather[3]); pc.set(12 + k * 0.7, 14 + k + b, C.leather[2]); }
  pc.rect(9, 26 + b, 17, 2, C.leather[4]);
  blob(pc, 17, 27 + b, 1.6, 1.4, C.bone);
  // loin flaps
  shadedPoly(pc, [[11, 28 + b], [23, 28 + b], [21, 32 + b], [13, 32 + b]], C.leather, () => 0.55);
  // pauldron
  blob(pc, 11, 15 + b, 5, 4, C.steel, 0.05, 0.5);
  pc.set(9, 12 + b, C.steel[0]); pc.set(11, 13 + b, C.steel[1]);
  // head
  blob(pc, 21, 10 + b, 6, 5.5, C.orc, -0.02);
  shadedPoly(pc, [[20, 12 + b], [28, 12 + b], [27, 17 + b], [20, 16 + b]], C.orc, () => 0.4); // jaw
  pc.set(23, 12 + b, C.bone[0]); pc.set(23, 11 + b, C.bone[1]); pc.set(26, 12 + b, C.bone[0]); pc.set(26, 11 + b, C.bone[1]);
  pc.rect(21, 7 + b, 6, 1, C.orc[6]); // brow
  pc.glow(24, 8 + b, C.eye); pc.glow(25, 8 + b, C.fire[2]);
  // mohawk
  for (let x = 16; x < 23; x++) { pc.set(x, 4 + b - (x % 2), C.leather[5]); pc.set(x, 5 + b, C.leather[4]); }
  // front arm gripping the axe
  blob(pc, 25, 18 + b, 3, 3.5, C.orc);
  blob(pc, 27, 23 + b, 2.2, 2, C.orc, 0.1);
  pc.rect(25, 21 + b, 4, 1, C.leather[3]);
  selectiveOutline(pc, 0.65);
  return pc;
}

// ---------------------------------------------------------------- Cyclops

export function cyclops(frame = 0): LitCanvas {
  const pc = new LitCanvas(52, 62);
  const [lb, lf] = legPhase(frame);
  const b = bobOf(frame);
  // back arm
  blob(pc, 11, 30 + b, 4, 7, C.skin, 0.25);
  leg(pc, 15 + lb, 46, 56, 6, C.skin, C.skin, true);
  leg(pc, 24 + lf, 46, 56, 6, C.skin, C.skin, false);
  // torso + belly
  blob(pc, 22, 32 + b, 13, 12, C.skin);
  blob(pc, 24, 37 + b, 7, 5.5, C.skin, -0.12);
  pc.set(24, 38 + b, C.skin[4]);
  for (let x = 16; x < 22; x++) pc.set(x, 26 + b + Math.round((x - 16) * 0.2), C.skin[3]);
  for (let x = 24; x < 30; x++) pc.set(x, 27 + b - Math.round((x - 24) * 0.2), C.skin[3]);
  // loincloth with rope belt
  shadedPoly(pc, [[10, 42 + b], [34, 42 + b], [32, 50 + b], [26, 48 + b], [22, 51 + b], [14, 48 + b]], C.leather, (x) => 0.3 + (x - 10) * 0.015);
  pc.rect(10, 42 + b, 24, 1, C.wood[4]);
  // head
  blob(pc, 25, 14 + b, 10, 9.5, C.skin);
  // horn
  shadedPoly(pc, [[22, 6 + b], [25, -0 + b], [28, 6 + b]], C.bone, (x) => (x < 25 ? 0.1 : 0.4));
  // the eye
  pc.ellipse(28, 12 + b, 4.5, 3.5, (nx, ny) => (nx * 0.5 + ny * 0.7 > 0.4 ? C.bone[2] : C.white));
  blob(pc, 29.5, 12 + b, 2.3, 2.3, C.gold, -0.1, 0.3);
  pc.set(30, 12 + b, '#140c18');
  pc.set(28, 11 + b, C.white);
  pc.rect(23, 7 + b, 10, 1, C.skin[5]); // heavy brow
  pc.rect(24, 8 + b, 8, 1, C.skin[4]);
  // mouth with teeth
  pc.rect(25, 19 + b, 9, 3, C.skin[6]);
  for (const x of [26, 28, 30, 32]) pc.set(x, 19 + b, C.bone[0]);
  pc.set(27, 21 + b, C.bone[1]); pc.set(31, 21 + b, C.bone[1]);
  blob(pc, 16, 14 + b, 2, 2.6, C.skin, 0.2); // ear
  // club arm, swinging with the step
  const sw = frame % 4 === 1 ? 1 : frame % 4 === 3 ? -1 : 0;
  blob(pc, 35, 26 + b, 4.5, 5, C.skin);
  shadedPoly(pc, [[34, 29 + b], [40, 29 + b], [40, 36 + b], [35, 36 + b]], C.skin, () => 0.35);
  shadedPoly(pc, [[36, 38 + b], [41, 38 + b], [48 + sw, 10 + b], [41 + sw, 9 + b]], C.wood, (x) => (x < 42 + sw ? 0.3 : 0.55));
  blob(pc, 45 + sw, 9 + b, 5.5, 5.2, C.wood, 0.05);
  for (const [x, y] of [[42, 6], [47, 11], [44, 13]]) pc.set(x + sw, y + b, C.bone[1]); // studs
  blob(pc, 38.5, 37 + b, 3, 2.6, C.skin);
  selectiveOutline(pc, 0.65);
  return pc;
}

// ---------------------------------------------------------------- Dragon (boss)

type WingPose = { elbow: [number, number]; tips: [number, number][] };
const S = 1.65; // dragon drawn on the v1 layout, scaled up
const WINGS: WingPose[] = [
  { elbow: [40, 6], tips: [[33, 0], [24, 3], [17, 9]] },
  { elbow: [42, 15], tips: [[30, 11], [20, 14], [13, 19]] },
  { elbow: [40, 36], tips: [[32, 44], [24, 43], [18, 37]] },
  { elbow: [42, 15], tips: [[30, 11], [20, 14], [13, 19]] },
];
const sp = (p: [number, number], dx = 0, dy = 0): [number, number] => [(p[0] + dx) * S, (p[1] + dy) * S];

function wing(pc: LitCanvas, pose: WingPose, sx: number, sy: number, dx: number, dy: number, far: boolean): void {
  const s: [number, number] = [sx * S, sy * S];
  const e = sp(pose.elbow, dx, dy);
  const tips = pose.tips.map((t) => sp(t, dx, dy));
  const root: [number, number] = [(sx - 9) * S, (sy + 1) * S];
  const pts: [number, number][] = [s, e, ...tips, root];
  const ramp = C.dragon;
  // membrane: lighter near the bones, translucent-looking toward the edge
  shadedPoly(pc, pts, ramp, (x, y) => {
    const d = Math.hypot(x - e[0], y - e[1]) / 60;
    return (far ? 0.72 : 0.42) + d * 0.25 + ((x + y) % 9 === 0 ? 0.08 : 0);
  }, 0.6);
  const bone = far ? ramp[6] : ramp[5];
  pc.line(s[0], s[1], e[0], e[1], bone);
  pc.line(s[0] + 1, s[1], e[0] + 1, e[1], bone);
  pc.line(s[0], s[1] + 1, e[0], e[1] + 1, far ? bone : ramp[4]);
  for (const t of tips) pc.line(e[0], e[1], t[0], t[1], bone);
  pc.set(e[0] + 1, e[1] - 1, C.bone[0]);
  pc.set(e[0] + 2, e[1] - 2, C.bone[1]);
}

export function dragon(frame = 0): LitCanvas {
  const pc = new LitCanvas(Math.ceil(66 * S), Math.ceil(50 * S));
  const f = frame % 4;
  const pose = WINGS[f];
  const b = f === 0 ? 1 : f === 2 ? -1 : 0;
  const P = (x: number, y: number): [number, number] => [x * S, (y + b) * S];

  wing(pc, pose, 33, 23 + b, -4, -2 + b, true);
  // tail with spade
  shadedPoly(pc, [P(24, 24), P(14, 26), P(6, 30), P(2, 31), P(7, 33), P(16, 31), P(25, 31)], C.dragon, (_x, y) => (y < (28 + b) * S ? 0.35 : 0.6));
  shadedPoly(pc, [P(0, 27), P(5, 31), P(0, 35), P(2, 31)], C.dragon, () => 0.55);
  // body
  blob(pc, 33 * S, (28 + b) * S, 11 * S, 7 * S, C.dragon);
  // belly plates
  pc.ellipse(35 * S, (31.5 + b) * S, 9 * S, 3.4 * S, (nx) => (nx < -0.3 ? C.belly[0] : nx < 0.4 ? C.belly[1] : C.belly[2]));
  for (let x = Math.round(27 * S); x < 44 * S; x += 4) for (let y = Math.round(28 * S); y < 37 * S; y++) {
    const c = pc.get(x, y + b * S);
    if (c && (C.belly as readonly string[]).includes(c)) pc.set(x, y + b * S, C.belly[3]);
  }
  // legs
  // legs tucked back in flight, claws trailing
  for (const lx of [29, 39]) {
    blob(pc, lx * S, (33.5 + b) * S, 2.4 * S, 2 * S, C.dragon, 0.25);
    shadedPoly(pc, [P(lx - 1, 34), P(lx + 1.5, 34), P(lx - 2, 37.5), P(lx - 4, 37)], C.dragon, () => 0.6);
    pc.set((lx - 4.5) * S, (37.6 + b) * S, C.bone[0]); pc.set((lx - 3) * S, (38.2 + b) * S, C.bone[1]);
  }
  // neck
  shadedPoly(pc, [P(38, 22), P(47, 12), P(52, 15), P(44, 28)], C.dragon, (x, y) => 0.25 + ((x + y) / S - 62) * 0.02);
  for (let i = 0; i < 4; i++) pc.set((45 + i * 1.5) * S, (22 - i * 2 + b) * S, C.belly[1]);
  // head
  blob(pc, 51 * S, (13 + b) * S, 5 * S, 4.2 * S, C.dragon, -0.05);
  shadedPoly(pc, [P(53, 10), P(61, 12), P(62, 14), P(54, 16)], C.dragon, (_x, y) => (y < (12 + b) * S ? 0.15 : 0.35));
  shadedPoly(pc, [P(52, 16), P(60, 15), P(58, 18), P(52, 18)], C.dragon, () => 0.6);
  // glowing mouth + teeth
  for (let x = Math.round(53 * S); x < 59 * S; x++) pc.glow(x, Math.round((16 + b) * S), C.fire[2]);
  for (const x of [55, 57, 59]) pc.set(x * S, (15.6 + b) * S, C.bone[0]);
  // eye
  pc.glow(52 * S, (11 + b) * S, C.gold[0]); pc.glow(53 * S, (11 + b) * S, C.gold[1]);
  pc.set(54 * S, (11 + b) * S, C.dragon[6]);
  pc.light(52 * S, (11 + b) * S, 10, C.gold[1]);
  pc.light(57 * S, (16 + b) * S, 18, C.fire[3]);
  pc.rect(51 * S, (10 + b) * S - 1, 3 * S, 1, C.dragon[5]);
  pc.set(60 * S, (12 + b) * S, C.dragon[6]);
  // horns
  shadedPoly(pc, [P(48, 10), P(41, 3), P(50, 9)], C.bone, () => 0.2);
  shadedPoly(pc, [P(50, 9), P(45, 2), P(52, 9)], C.bone, () => 0.45);
  // back spikes
  for (const [x, y] of [[46, 12], [43, 16], [40, 20], [35, 21], [30, 21], [25, 23], [19, 25], [13, 27]]) {
    shadedPoly(pc, [P(x - 1, y + 1), P(x + 1, y - 2), P(x + 2, y + 1)], C.dragon, () => 0.75);
  }
  wing(pc, pose, 36, 24 + b, 0, b, false);
  selectiveOutline(pc, 0.6);
  return pc;
}

export function fireball(frame = 0): LitCanvas {
  const pc = new LitCanvas(16, 11);
  pc.ellipse(5, 5.5, 5, 3.5, C.fire[5]);
  pc.ellipse(9, 5.5, 4.5, 4.2, C.fire[4]);
  pc.ellipse(10, 5.5, 3.2, 3.2, C.fire[2]);
  pc.ellipse(11, 5.5, 1.8, 1.8, C.fire[0]);
  if (frame % 2) { pc.set(0, 3, C.fire[3]); pc.set(1, 8, C.fire[4]); } else { pc.set(1, 2, C.fire[4]); pc.set(0, 7, C.fire[3]); }
  for (let y = 0; y < pc.h; y++) for (let x = 0; x < pc.w; x++) { const c = pc.get(x, y); if (c) pc.glow(x, y, c); }
  pc.light(10, 5.5, 18, C.fire[3]);
  return pc;
}

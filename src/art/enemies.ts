import { PixelCanvas, cylShade } from './pixel';
import { OUTLINE, P } from './palette';

// All enemies face right; the renderer mirrors them when walking left.
// Walk cycles have 4 frames: contact, pass, contact (other leg), pass.

function legPhase(frame: number): [number, number] {
  // returns forward offset for [back leg, front leg]
  return [[1, -1], [0, 0], [-1, 1], [0, 0]][frame % 4] as [number, number];
}
const bobOf = (frame: number) => (frame % 2 === 1 ? -1 : 0);

// ---------------------------------------------------------------- Goblin

export function goblin(frame = 0): PixelCanvas {
  const pc = new PixelCanvas(20, 20);
  const [lb, lf] = legPhase(frame);
  const b = bobOf(frame);

  // legs
  pc.rect(7 + lb, 15, 2, 3, P.green[2]);
  pc.rect(10 + lf, 15, 2, 3, P.green[1]);
  pc.rect(6 + lb, 18, 3, 1, P.leather[2]);
  pc.rect(10 + lf, 18, 3, 1, P.leather[1]);

  // body: ragged tunic
  pc.ball(9.5, 13 + b, 4, 3.2, P.leather);
  pc.set(7, 16 + b, P.leather[2]); pc.set(10, 16 + b, P.leather[2]);
  // back arm
  pc.rect(5, 12 + b, 2, 3, P.green[2]);

  // head
  pc.ball(10, 7 + b, 4.6, 3.8, P.green);
  // ears
  pc.poly([[7, 4 + b], [0, 2 + b], [2, 5 + b], [7, 9 + b]], P.green[2]);
  pc.set(3, 4 + b, P.green[3]); pc.set(4, 5 + b, P.green[3]);
  pc.poly([[12, 3 + b], [19, 0 + b], [17, 3 + b], [13, 7 + b]], P.green[1]);
  pc.set(16, 2 + b, P.green[0]); pc.set(15, 3 + b, P.skin[1]);
  // nose
  pc.rect(14, 7 + b, 2, 2, P.green[1]);
  pc.set(15, 8 + b, P.green[2]);
  // eyes
  pc.set(11, 6 + b, P.glowYellow); pc.set(13, 6 + b, P.glowYellow);
  pc.set(12, 6 + b, OUTLINE);
  pc.set(11, 5 + b, P.green[3]); pc.set(13, 5 + b, P.green[3]);
  // grin
  pc.rect(10, 10 + b, 4, 1, OUTLINE);
  pc.set(11, 10 + b, P.white);

  // front arm with dagger
  pc.rect(12, 12 + b, 3, 2, P.green[1]);
  pc.set(15, 12 + b, P.leather[2]);
  pc.line(16, 11 + b, 17, 8 + b, P.steel[1]);
  pc.set(17, 8 + b, P.steel[0]);

  pc.outline(OUTLINE);
  return pc;
}

// ---------------------------------------------------------------- Orc

export function orc(frame = 0): PixelCanvas {
  const pc = new PixelCanvas(26, 26);
  const [lb, lf] = legPhase(frame);
  const b = bobOf(frame);

  // axe behind (held up over shoulder)
  pc.line(19, 22 + b, 21, 5 + b, P.wood[2]);
  pc.line(20, 22 + b, 22, 5 + b, P.wood[1]);
  pc.poly([[20, 2 + b], [25, 0 + b], [25, 10 + b], [21, 8 + b]], (x, y) => (y < 4 + b ? P.steel[0] : x > 23 ? P.steel[2] : P.steel[1]));
  pc.line(25, 0 + b, 25, 10 + b, P.steel[0]);

  // legs + boots
  pc.rect(8 + lb, 18, 3, 4, P.orc[2]);
  pc.rect(13 + lf, 18, 3, 4, P.orc[1]);
  pc.rect(7 + lb, 22, 4, 2, P.leather[3]);
  pc.rect(13 + lf, 22, 4, 2, P.leather[2]);

  // torso (bare skin with leather strap)
  pc.ball(12, 13 + b, 6.5, 5.5, P.orc);
  pc.line(8, 9 + b, 15, 18 + b, P.leather[2]);
  pc.line(9, 9 + b, 16, 18 + b, P.leather[1]);
  // belt + loincloth
  pc.rect(7, 17 + b, 11, 2, P.leather[2]);
  pc.set(12, 17 + b, P.gold[1]);

  // shoulder pad
  pc.ball(7.5, 10 + b, 3.3, 2.8, P.steel);
  pc.set(7, 8 + b, P.steel[0]);

  // head
  pc.ball(14, 6 + b, 4.2, 3.8, P.orc);
  // jaw
  pc.rect(14, 8 + b, 5, 2, P.orc[1]);
  pc.set(18, 9 + b, P.orc[2]);
  // tusks
  pc.set(15, 8 + b, P.white); pc.set(18, 8 + b, P.white);
  // brow + eye
  pc.rect(15, 4 + b, 4, 1, P.orc[3]);
  pc.set(17, 5 + b, P.eyeRed);
  // topknot
  pc.rect(11, 1 + b, 3, 2, OUTLINE);
  pc.set(10, 0 + b, OUTLINE);

  // front arm gripping the axe
  pc.ball(18.5, 13 + b, 2.2, 2.4, P.orc);
  pc.rect(19, 14 + b, 3, 2, P.orc[1]);
  pc.set(20, 15 + b, P.leather[2]);

  pc.outline(OUTLINE);
  return pc;
}

// ---------------------------------------------------------------- Cyclops

export function cyclops(frame = 0): PixelCanvas {
  const pc = new PixelCanvas(34, 40);
  const [lb, lf] = legPhase(frame);
  const b = bobOf(frame);

  // back arm
  pc.ball(7, 20 + b, 2.5, 4.5, P.skin.slice(1));

  // legs + feet
  pc.rect(10 + lb, 30, 4, 6, P.skin[2]);
  pc.rect(17 + lf, 30, 4, 6, P.skin[1]);
  pc.rect(17 + lf, 30, 1, 6, P.skin[0]);
  pc.rect(9 + lb, 36, 6, 2, P.skin[3]);
  pc.rect(17 + lf, 36, 6, 2, P.skin[2]);

  // torso + belly
  pc.ball(15.5, 21 + b, 8.5, 8, P.skin);
  // chest + belly lines
  pc.line(12, 17 + b, 15, 18 + b, P.skin[2]);
  pc.line(17, 18 + b, 20, 17 + b, P.skin[2]);
  pc.ellipse(16.5, 24 + b, 4.5, 3.2, P.skin[0]);
  pc.line(13, 27 + b, 20, 27 + b, P.skin[2]);
  pc.set(17, 24 + b, P.skin[2]); // navel

  // loincloth
  pc.poly([[8, 27 + b], [24, 27 + b], [22, 32 + b], [18, 31 + b], [15, 33 + b], [10, 31 + b]], (x) =>
    x < 13 ? P.leather[1] : x < 20 ? P.leather[2] : P.leather[3],
  );
  pc.rect(8, 27 + b, 16, 1, P.leather[3]);
  pc.set(14, 27 + b, P.steel[1]);

  // head
  pc.ball(17, 9 + b, 7, 6.5, P.skin);
  // horn
  pc.poly([[15, 3 + b], [17, -2 + b], [19, 3 + b]], (x) => (x < 17 ? P.white : P.stoneWarm[1]));
  // the eye
  pc.ellipse(19, 8 + b, 3.2, 2.6, P.white);
  pc.ellipse(20, 8 + b, 1.6, 1.6, P.gold[1]);
  pc.set(20, 8 + b, OUTLINE);
  pc.set(19, 7 + b, P.white);
  // brow
  pc.rect(16, 5 + b, 7, 1, P.skin[3]);
  // mouth with teeth
  pc.rect(17, 13 + b, 6, 2, OUTLINE);
  pc.set(18, 13 + b, P.white); pc.set(20, 13 + b, P.white); pc.set(22, 13 + b, P.white);
  pc.set(19, 14 + b, P.white);
  // ear
  pc.ball(11, 9 + b, 1.5, 2, P.skin.slice(1));

  // club arm (raised, swings slightly with the step)
  const sw = frame % 4 === 1 ? 1 : frame % 4 === 3 ? -1 : 0;
  pc.ball(24, 17 + b, 3, 3.2, P.skin);
  pc.rect(25, 19 + b, 3, 4, P.skin[1]);
  // club
  pc.poly([[25, 24 + b], [28, 24 + b], [32 + sw, 6 + b], [27 + sw, 5 + b]], (x) => (x < 28 + sw ? P.wood[1] : P.wood[2]));
  pc.ball(29.5 + sw, 6 + b, 3.6, 3.4, P.wood);
  pc.set(28 + sw, 4 + b, P.wood[3]); pc.set(31 + sw, 7 + b, P.wood[3]);
  // fist
  pc.ball(26.5, 23 + b, 2, 1.8, P.skin);

  pc.outline(OUTLINE);
  return pc;
}

// ---------------------------------------------------------------- Dragon (boss)

type WingPose = { elbow: [number, number]; tips: [number, number][] };

const WINGS: WingPose[] = [
  // up
  { elbow: [40, 6], tips: [[33, 0], [24, 3], [17, 9]] },
  // mid
  { elbow: [42, 15], tips: [[30, 11], [20, 14], [13, 19]] },
  // down
  { elbow: [40, 36], tips: [[32, 44], [24, 43], [18, 37]] },
  // mid
  { elbow: [42, 15], tips: [[30, 11], [20, 14], [13, 19]] },
];

function wing(pc: PixelCanvas, pose: WingPose, sx: number, sy: number, dx: number, dy: number, membrane: string, membraneLit: string, bone: string): void {
  const s: [number, number] = [sx, sy];
  const e: [number, number] = [pose.elbow[0] + dx, pose.elbow[1] + dy];
  const tips = pose.tips.map(([x, y]) => [x + dx, y + dy] as [number, number]);
  const root: [number, number] = [sx - 9, sy + 1];
  // membrane panels between finger bones
  const pts: [number, number][] = [s, e, ...tips, root];
  pc.poly(pts, (x, y) => ((x + y) % 7 === 0 ? membraneLit : membrane));
  // scalloped trailing edge: carve small notches between tips
  // bones
  pc.line(s[0], s[1], e[0], e[1], bone);
  pc.line(s[0] + 1, s[1], e[0] + 1, e[1], bone);
  for (const t of tips) pc.line(e[0], e[1], t[0], t[1], bone);
  // claw at elbow
  pc.set(e[0] + 1, e[1] - 1, P.white);
}

export function dragon(frame = 0): PixelCanvas {
  const pc = new PixelCanvas(66, 50);
  const f = frame % 4;
  const pose = WINGS[f];
  const b = f === 0 ? 1 : f === 2 ? -1 : 0; // body rises on the down-stroke

  // far wing (darker, offset back)
  wing(pc, pose, 33, 23 + b, -4, -2 + b, P.dragon[3], P.dragon[3], OUTLINE);

  // tail with spade tip
  pc.poly(
    [[24, 24 + b], [14, 26 + b], [6, 30 + b], [2, 31 + b], [7, 33 + b], [16, 31 + b], [25, 31 + b]],
    (_x, y) => (y < 28 + b ? P.dragon[1] : P.dragon[2]),
  );
  pc.poly([[0, 27 + b], [5, 31 + b], [0, 35 + b], [2, 31 + b]], P.dragon[2]);

  // body
  pc.ball(33, 28 + b, 11, 7, P.dragon);
  // belly plates
  pc.ellipse(35, 31.5 + b, 9, 3.4, (nx) => (nx < -0.2 ? P.belly[0] : nx < 0.5 ? P.belly[1] : P.belly[2]));
  for (let x = 28; x < 44; x += 3) {
    for (let y = 29; y < 36; y++) if (pc.get(x, y + b) === P.belly[1] || pc.get(x, y + b) === P.belly[0]) pc.set(x, y + b, P.belly[2]);
  }

  // tucked legs with claws
  pc.ball(29, 35 + b, 2.6, 2.4, P.dragon.slice(1));
  pc.ball(39, 35 + b, 2.6, 2.4, P.dragon.slice(1));
  pc.set(30, 38 + b, P.white); pc.set(32, 37 + b, P.white);
  pc.set(40, 38 + b, P.white); pc.set(42, 37 + b, P.white);

  // neck
  pc.poly([[38, 22 + b], [47, 12 + b], [52, 15 + b], [44, 28 + b]], (x, y) => (x + y < 62 + b ? P.dragon[1] : P.dragon[2]));
  for (let i = 0; i < 4; i++) pc.set(45 + i * 1.5, 22 - i * 2 + b, P.belly[1]);

  // head
  pc.ball(51, 13 + b, 5, 4.2, P.dragon);
  // snout + jaw
  pc.poly([[53, 10 + b], [61, 12 + b], [62, 14 + b], [54, 16 + b]], (_x, y) => (y < 12 + b ? P.dragon[0] : P.dragon[1]));
  pc.poly([[52, 16 + b], [60, 15 + b], [58, 18 + b], [52, 18 + b]], P.dragon[2]);
  // teeth
  pc.set(56, 16 + b, P.white); pc.set(58, 16 + b, P.white); pc.set(60, 15 + b, P.white);
  // eye + nostril
  pc.set(52, 11 + b, P.glowYellow); pc.set(53, 11 + b, OUTLINE);
  pc.rect(51, 10 + b, 3, 1, P.dragon[3]);
  pc.set(60, 12 + b, OUTLINE);
  // horns
  pc.poly([[48, 10 + b], [42, 4 + b], [50, 9 + b]], P.stoneWarm[0]);
  pc.poly([[50, 9 + b], [46, 3 + b], [52, 9 + b]], P.stoneWarm[1]);

  // back spikes
  const spikes: [number, number][] = [[46, 12], [43, 16], [40, 20], [35, 21], [30, 21], [25, 23], [19, 25], [13, 27]];
  for (const [x, y] of spikes) pc.poly([[x - 1, y + 1 + b], [x + 1, y - 2 + b], [x + 2, y + 1 + b]], P.dragon[3]);

  // near wing
  wing(pc, pose, 36, 24 + b, 0, b, P.dragon[2], P.dragon[1], P.dragon[3]);

  pc.outline(OUTLINE);
  return pc;
}

export function fireball(frame = 0): PixelCanvas {
  const pc = new PixelCanvas(12, 9);
  pc.ellipse(4, 4.5, 4, 3, P.fire[3]);
  pc.ellipse(7, 4.5, 3.5, 3.5, P.fire[2]);
  pc.ellipse(8, 4.5, 2.4, 2.4, P.fire[1]);
  pc.ellipse(8.5, 4.5, 1.2, 1.2, P.fire[0]);
  if (frame % 2) { pc.set(0, 2, P.fire[2]); pc.set(1, 7, P.fire[3]); } else { pc.set(1, 1, P.fire[3]); pc.set(0, 6, P.fire[2]); }
  return pc;
}

void cylShade;

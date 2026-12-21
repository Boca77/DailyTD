// What a hero wears at each level. Level 1 is the character as it came from the video;
// levels 2 and 3 recolour the clothes and add gear on top. The gear is drawn once, in the
// coordinates of a sheet's first frame, and follows the body: `track` finds how far the
// head, chest or staff has moved in every later frame.
import { LitCanvas, hexToRgba, selectiveOutline, shadeOf, type Ramp } from './pixel';
import { rawFrame, type IndexedSheet } from './imported';
import { C } from './palette';
import type { DefType } from '../game/config';

export type HeroLevel = 0 | 1 | 2;

/** Room around the source frame for crowns, wings and orbs. */
export const PAD = { x: 10, top: 12 };

type Box = [x0: number, y0: number, x1: number, y1: number];
type Shift = { dx: number; dy: number };

/** Displacement of the pixels inside `box` between the first frame and frame `f`. */
function track(sheet: IndexedSheet, f: number, box: Box): Shift {
  const a = sheet.frames[0], b = sheet.frames[f % sheet.frames.length];
  if (a === b) return { dx: 0, dy: 0 };
  const rgb = sheetColours(sheet);
  let best: Shift = { dx: 0, dy: 0 }, low = Infinity;
  for (let dy = -5; dy <= 5; dy++) for (let dx = -6; dx <= 6; dx++) {
    let cost = (Math.abs(dx) + Math.abs(dy)) * 12; // prefer standing still
    for (let y = box[1]; y <= box[3] && cost < low; y++) for (let x = box[0]; x <= box[2]; x++) {
      const p = rgb.get(a[y]?.[x] ?? '.'), q = rgb.get(b[y + dy]?.[x + dx] ?? '.');
      if (!p && !q) continue;
      cost += p && q ? (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2])) / 3 : 110;
    }
    if (cost < low) { low = cost; best = { dx, dy }; }
  }
  return best;
}
const colourCache = new WeakMap<IndexedSheet, Map<string, number[]>>();
function sheetColours(sheet: IndexedSheet): Map<string, number[]> {
  let m = colourCache.get(sheet);
  if (!m) {
    const chars = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
    m = new Map(sheet.palette.map((c, i) => [chars[i], [...hexToRgba(c)]]));
    colourCache.set(sheet, m);
  }
  return m;
}

/** Hue in degrees, saturation and lightness 0..1 of a hex colour. */
function hsl(c: string): { h: number; s: number; l: number } {
  const [r, g, b] = hexToRgba(c), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: max ? d / max : 0, l: (r * 0.3 + g * 0.59 + b * 0.11) / 255 };
}
/** Re-dye: same light and shade, other cloth. `bright` is the lightness that maps to the top tone. */
const dye = (ramp: Ramp, l: number, bright: number) => ramp[Math.max(0, Math.min(ramp.length - 1, Math.round((1 - l / bright) * (ramp.length - 1))))];

// ---------------------------------------------------------------- gear, drawn as text
// Each letter is a tone; '.' is empty. Upper case glows in the dark.
type Gear = { rows: string[]; ink: Record<string, string> };
const STEEL = { a: C.steel[0], b: C.steel[1], c: C.steel[2], d: C.steel[4], e: C.steel[5] };
const GOLD = { a: C.gold[0], b: C.gold[1], c: C.gold[2], d: C.gold[3], e: C.gold[4], r: '#c8402c', V: '#e8a0ff' };
const FROST = { a: '#ffffff', b: '#d4f2f8', c: '#94d2e6', d: '#5a9cc4', e: '#38699a', A: '#f4ffff', B: '#b4f0fa' };
const GLACIER = { a: '#d4f2f8', b: '#7cc0de', c: '#4a90c0', d: '#346a9c', e: '#28507a', B: '#b4f0fa' };
const FUR = { a: '#fbf6ea', b: '#dcdcd6', c: '#adb4b8', d: '#7a848c' };

const FEATHER: Gear = { ink: { a: '#fbf6ea', b: '#d8d0bc', c: '#a89c88', r: '#c8402c' }, rows: [
  '..aaa......',
  '.aabbba....',
  'aabbccbba..',
  '.a.aabccb..',
  '.....abbcc.',
  '.......bcr.',
  '........rrr',
] };
const BROW: Gear = { ink: STEEL, rows: ['.bbaab.', 'dcbbbcd', '.d...d.'] };
const SHOULDER_L: Gear = { ink: STEEL, rows: [
  '..aab...',
  '.aabbcc.',
  'aabbbccd',
  'abbbccdd',
  'dccccdde',
  '.dddde..',
] };
const SHOULDER_R: Gear = { ink: STEEL, rows: ['.bbc.', 'bbccd', 'bccdd', 'cddde', '.dee.'] };
const GOLD_SHOULDER_L: Gear = { ink: GOLD, rows: [
  'a........',
  'ab.......',
  '.abbaa...',
  '.aabbbbc.',
  'aabbbbccd',
  'abbbrccdd',
  'dccccccde',
  '.ddddde..',
] };
const GOLD_SHOULDER_R: Gear = { ink: GOLD, rows: ['.....a', '....ab', '.bbbc.', 'bbbccd', 'bcrcdd', 'cccdde', '.ddee.'] };
const LAUREL: Gear = { ink: GOLD, rows: [
  '....b....',
  'b..aba..c',
  'ab.bbb.cc',
  'aabbrbccd',
  'dbbccccdd',
  '.d.....e.',
] };
const HELM_WING_L: Gear = { ink: GOLD, rows: [
  'a.....',
  'ab....',
  'aab...',
  '.abb..',
  'aabbc.',
  '.aabbc',
  '..abbc',
  '...bcd',
] };
const HELM_WING_R: Gear = { ink: GOLD, rows: [
  '....b',
  '...bb',
  '..bbc',
  '..bc.',
  '.bbcc',
  'bbcc.',
  'bbc..',
  'cd...',
] };
const BROOCH: Gear = { ink: GOLD, rows: ['.b.', 'brc', '.d.'] };
const HOOD_GEM: Gear = { ink: GOLD, rows: ['..b..', '.bVc.', 'bcccd'] };
const HORN_L: Gear = { ink: GOLD, rows: [
  'a......',
  'ab.....',
  'ab.....',
  'abb....',
  '.abb...',
  '.aabbc.',
  '..abbcc',
  '...bccd',
] };
const HORN_R: Gear = { ink: GOLD, rows: [
  '......b',
  '.....bc',
  '.....bc',
  '....bbc',
  '...bbc.',
  '.bbbcc.',
  'bbbcc..',
  'bccd...',
] };
const DIADEM: Gear = { ink: GOLD, rows: ['...a...', 'a.aba.c', 'abbVbcc', 'dccccdd'] };
const COLLAR: Gear = { ink: FUR, rows: [
  '....aab.........aa...',
  '..aaabbc......abab...',
  '.aababbcc....aababc..',
  'aabaabbccc..ababbbcc.',
  'babbabcbcd..bbabbccd.',
  '.cbbcbccd....cbcccd..',
  '..d.ccd.......dcd....',
] };
const ICICLES_L: Gear = { ink: FROST, rows: [
  '..a........',
  '..ab....a..',
  '..abc...ab.',
  'a.abc...abc',
  'ab.abc.aabc',
  'abc.abcabcd',
  '.abcabbbccd',
  '..abbbbccd.',
  '...bccccd..',
] };
const ICICLES_R: Gear = { ink: FROST, rows: [
  '....b',
  '.a..b',
  '.ab.c',
  'abcbc',
  'abbcd',
  '.ccd.',
] };
const ICE_CROWN: Gear = { ink: FROST, rows: [
  '.......A.......',
  '...A..AAb......',
  '...Ab.Abc..A...',
  'A..Ab.Abc..Ab.b',
  'Ab.AbcAbbc.Abcb',
  'AbcAbbbbbcbbccc',
  '.bbbbccbbccccd.',
  '..ddcddddcdd...',
] };
const ICE_FAN_L: Gear = { ink: GLACIER, rows: [
  '......B.........',
  '......Bb........',
  '......abb.......',
  '.B....abc.......',
  '.Bb...abbc......',
  '..abb..abc......',
  '..abbc.abbc.....',
  '...abbc.abbc....',
  'B...abbcabbcc...',
  'Bbb..abbbabbcc..',
  '.abbbc.abbbbccc.',
  '..aabbbcabbbcccd',
  '....aabbbbbbcccd',
  '......cccccccdd.',
  '........dddddd..',
] };
const ICE_FAN_R: Gear = { ink: GLACIER, rows: ICE_FAN_L.rows.map((r) => [...r].reverse().join('')) };
const STAFF_CLAW: Gear = { ink: FROST, rows: [
  'B.........b',
  'Bb.......bc',
  'abb.....bbc',
  '.abb...bbc.',
  '.aabb.bbcc.',
  '..aabbbcc..',
  '...bbccc...',
] };

/** Put gear on the canvas. `under` leaves whatever is already painted on top. */
function wear(pc: LitCanvas, g: Gear, x: number, y: number, under = false): void {
  const on = (i: number, j: number) => (g.rows[j]?.[i] ?? '.') !== '.';
  // a dark line where the gear meets the body, so it reads as a separate piece
  if (!under) for (let j = 0; j <= g.rows.length; j++) for (let i = -1; i <= g.rows[0].length; i++) {
    if (on(i, j) || !(on(i, j - 1) || on(i - 1, j) || on(i + 1, j))) continue;
    const c = pc.get(x + i, y + j);
    if (c && pc.emissive.get(x + i, y + j) === null) pc.set(x + i, y + j, shadeOf(c, 0.5));
  }
  g.rows.forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch === '.') return;
    const px = x + i, py = y + j;
    if (under && pc.get(px, py) !== null) return;
    if (ch !== ch.toLowerCase()) pc.glow(px, py, g.ink[ch]);
    else { pc.set(px, py, g.ink[ch]); if (px >= 0 && py >= 0 && px < pc.w && py < pc.h) pc.emissive.clear(px, py); }
  }));
}

/** A small arcane orb. */
function orb(pc: LitCanvas, x: number, y: number, r: number, under = false): void {
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    const d = Math.hypot(i, j);
    if (d > r + 0.3 || (under && pc.get(x + i, y + j) !== null)) continue;
    pc.glow(x + i, y + j, C.arcane[Math.hypot(i + 0.7, j + 0.7) < r * 0.5 ? 0 : d < r * 0.75 ? 1 : 2]);
  }
  pc.light(x, y, 12, C.arcane[2]);
}

// ---------------------------------------------------------------- wardrobes
const DYE = {
  ranger: ['#6f9a5a', '#477a4c', '#2f6044', '#24493a', '#1d3830', '#192a28', '#151d1f'],
  royal: ['#e0643e', '#c2402e', '#9c2c28', '#762024', '#541a20', '#38171c', '#1f1418'],
  sorcerer: ['#d08ad8', '#a45abc', '#7f42a4', '#613286', '#462566', '#2f1b46', '#1a1424'],
  archmage: ['#6c6088', '#4a4166', '#352f4c', '#282439', '#1e1c2b', '#17161f', '#121217'],
  frost: ['#bfe6e0', '#78c0c4', '#469cae', '#2f7892', '#265874', '#1e3e56', '#182836'],
  winter: ['#fbf9f0', '#dbe6e6', '#adc6d2', '#7fa3ba', '#557a98', '#38556f', '#22364a'],
  night: ['#6f9ad0', '#456fb0', '#33538e', '#28406e', '#1f3050', '#192438', '#141a26'],
  /** bright regalia gold, for trims and the royal bow */
  gilt: ['#fff2b8', '#fbd76c', '#e6ac40', '#b87a30', '#805026', '#4c3220', '#2a1e18'],
};

/** Where things sit in the first frame of a sheet. */
type Pose = { head: Box; chest: Box; crown: [number, number]; left: [number, number]; right: [number, number]; staff?: Box; torso?: Box; bow?: (x: number, y: number) => boolean };
type Dresser = (pc: LitCanvas, level: 1 | 2, frame: number, frames: number, at: { pose: Pose; head: Shift; chest: Shift; staff: Shift }) => void;

/** Recolour every painted pixel that does not glow; return null to leave it alone. */
function recolour(pc: LitCanvas, f: (c: string, k: ReturnType<typeof hsl>, x: number, y: number) => string | null): void {
  for (let y = 0; y < pc.h; y++) for (let x = 0; x < pc.w; x++) {
    const c = pc.get(x, y);
    if (c === null || pc.emissive.get(x, y) !== null) continue;
    const n = f(c, hsl(c), x - PAD.x, y - PAD.top);
    if (n) pc.set(x, y, n);
  }
}

const dressArcher: Dresser = (pc, level, _f, _n, { pose, head, chest }) => {
  const cloth = level === 1 ? DYE.ranger : DYE.royal, plate: Ramp = level === 1 ? C.steel : DYE.gilt;
  const t = pose.torso!;
  recolour(pc, (_c, { h, s, l }, x, y) => {
    if (h > 58 && h < 200 && s > 0.1) return dye(cloth, l, level === 1 ? 0.62 : 0.6);
    const tx = x - chest.dx, ty = y - chest.dy;
    const brown = (h < 48 || h > 300) && l < 0.62;
    if (brown && tx >= t[0] && tx <= t[2] && ty >= t[1] && ty <= t[3]) return dye(plate, l, 0.46);
    if (level === 2 && l < 0.66 && pose.bow!(x, y)) return dye(DYE.gilt, l + 0.1, 0.55);
    return null;
  });
  const hx = PAD.x + pose.crown[0] + head.dx, hy = PAD.top + pose.crown[1] + head.dy;
  const lx = PAD.x + pose.left[0] + chest.dx, ly = PAD.top + pose.left[1] + chest.dy;
  const rx = PAD.x + pose.right[0] + chest.dx, ry = PAD.top + pose.right[1] + chest.dy;
  if (level === 1) {
    wear(pc, SHOULDER_L, lx - 4, ly - 2);
    wear(pc, SHOULDER_R, rx - 2, ry - 1);
    wear(pc, FEATHER, hx - 13, hy - 4);
    wear(pc, BROW, hx - 3, hy + 2);
  } else {
    wear(pc, HELM_WING_L, hx - 9, hy - 3);
    wear(pc, HELM_WING_R, hx + 5, hy - 3);
    wear(pc, GOLD_SHOULDER_L, lx - 5, ly - 4);
    wear(pc, GOLD_SHOULDER_R, rx - 2, ry - 3);
    wear(pc, LAUREL, hx - 4, hy - 2);
    wear(pc, BROOCH, lx + 4, ly + 2);
    // the bow shines at night
    let sx = 0, sy = 0, n = 0;
    for (let y = 0; y < pc.h; y++) for (let x = 0; x < pc.w; x++) {
      const c = pc.get(x, y);
      if (c && (c === DYE.gilt[0] || c === DYE.gilt[1] || c === DYE.gilt[2]) && pose.bow!(x - PAD.x, y - PAD.top)) { pc.glow(x, y, c); sx += x; sy += y; n++; }
    }
    if (n) pc.light(sx / n, sy / n, 20, DYE.gilt[1]);
  }
};

const dressMage: Dresser = (pc, level, f, n, { pose, head, chest }) => {
  recolour(pc, (_c, { h, s, l }, x, y) => {
    if (l < 0.05 || y > 49) return null; // the void under the hood, and the boots
    if (h > 235 && h < 345 && s > 0.1) return dye(level === 1 ? DYE.sorcerer : DYE.archmage, l, level === 1 ? 0.5 : 0.52);
    if (h >= 18 && h < 56 && s > 0.3 && l > 0.2) { // braid and hems
      if (level === 2 && y > 34 && l > 0.45 && (x * 3 + y * 5) % 4 === 0) return DYE.sorcerer[0];
      return dye(DYE.gilt, l, level === 1 ? 0.66 : 0.56);
    }
    return null;
  });
  const hx = PAD.x + pose.crown[0] + head.dx, hy = PAD.top + pose.crown[1] + head.dy;
  const lx = PAD.x + pose.left[0] + chest.dx, ly = PAD.top + pose.left[1] + chest.dy;
  const rx = PAD.x + pose.right[0] + chest.dx, ry = PAD.top + pose.right[1] + chest.dy;
  wear(pc, GOLD_SHOULDER_L, lx - 5, ly - 4);
  wear(pc, GOLD_SHOULDER_R, rx - 2, ry - 3);
  const turn = (f / n) * Math.PI * 2;
  if (level === 1) {
    wear(pc, HOOD_GEM, hx - 2, hy + 1);
    orb(pc, lx - 5, ly - 13 + Math.round(Math.sin(turn) * 1.5), 2);
  } else {
    wear(pc, HORN_L, hx - 9, hy - 5, true);
    wear(pc, HORN_R, hx + 4, hy - 5, true);
    wear(pc, DIADEM, hx - 3, hy - 1);
    // eyes burning inside the hood
    for (const [ex, ey] of [[2, 7], [5, 7]]) { pc.glow(hx + ex, hy + ey, C.arcane[0]); pc.glow(hx + ex, hy + ey + 1, C.arcane[2]); }
    // three orbs circle the body; a third of a turn per loop brings each to the next one's place
    for (let k = 0; k < 3; k++) {
      const a = turn / 3 + (k * Math.PI * 2) / 3;
      orb(pc, Math.round(PAD.x + 15 + Math.cos(a) * 20), Math.round(PAD.top + 29 + Math.sin(a) * 6), 2, Math.sin(a) < 0);
    }
  }
};

const dressIce: Dresser = (pc, level, _f, _n, { pose, head, chest, staff }) => {
  recolour(pc, (_c, { h, s, l }, x, y) => {
    if (h < 165 || h > 345 || s < 0.14 || y > 55 || x > 28 + staff.dx) return null; // boots and staff stay

    const hat = y - head.dy <= pose.head[3];
    if (level === 1) return dye(DYE.frost, l, 0.66);
    return hat ? dye(DYE.night, l, 0.56) : dye(DYE.winter, l, 0.64);
  });
  const hx = PAD.x + pose.crown[0] + head.dx, hy = PAD.top + pose.crown[1] + head.dy;
  const lx = PAD.x + pose.left[0] + chest.dx, ly = PAD.top + pose.left[1] + chest.dy;
  const rx = PAD.x + pose.right[0] + chest.dx, ry = PAD.top + pose.right[1] + chest.dy;
  if (level === 1) {
    wear(pc, ICICLES_L, lx - 8, ly - 7, true);
    wear(pc, ICICLES_R, rx, ry - 4, true);
  } else {
    wear(pc, ICE_FAN_L, lx - 13, ly - 11, true);
    wear(pc, ICE_FAN_R, rx - 6, ry - 11, true);
    wear(pc, ICE_CROWN, hx - 7, hy - 5);
    wear(pc, STAFF_CLAW, PAD.x + 29 + staff.dx, PAD.top + 14 + staff.dy, true);
    pc.light(hx, hy, 18, '#9ce4f8');
  }
  // fur collar, parted by the beard
  COLLAR.rows.forEach((row, j) => [...row].forEach((ch, i) => {
    const x = lx - 4 + i, y = ly - 2 + j, under = pc.get(x, y);
    if (ch === '.' || (under && hsl(under).l > 0.6 && i > 7 && i < 15)) return;
    pc.set(x, y, FUR[ch as keyof typeof FUR]);
  }));
};

const POSES: Record<string, Pose> = {
  archer: {
    head: [11, 2, 21, 13], chest: [10, 14, 22, 30], crown: [15, 2], left: [12, 14], right: [21, 15], torso: [11, 16, 21, 27],
    bow: (x, y) => (x >= 26 && y < 23) || (x >= 24 && y > 26 && y < 34),
  },
  archer_attack: {
    head: [15, 7, 24, 16], chest: [16, 21, 25, 38], crown: [20, 7], left: [14, 18], right: [25, 18], torso: [15, 20, 25, 31],
    bow: (x, y) => y < 36 && (x >= 35 || (x >= 28 && (y < 15 || y > 26))),
  },
  mage: { head: [11, 2, 21, 12], chest: [9, 14, 21, 27], crown: [16, 2], left: [10, 15], right: [21, 15] },
  icewizard: { head: [11, 3, 27, 14], chest: [7, 20, 24, 36], crown: [18, 9], left: [11, 21], right: [25, 22], staff: [30, 20, 34, 30] },
};
const DRESSERS: Record<DefType, Dresser> = { archer: dressArcher, mage: dressMage, icewizard: dressIce };

/** Finished frames. The mage and ice wizard attack with their idle frames, and the menu reuses them too. */
const wardrobe = new Map<string, LitCanvas>();

/** One frame of a hero dressed for `level`. `pose` names the sheet's entry in POSES. */
export function heroFrame(type: DefType, pose: string, sheet: IndexedSheet, level: 1 | 2, frame: number): LitCanvas {
  const key = `${pose} ${level} ${frame}`, done = wardrobe.get(key);
  if (done) return done;
  const p = POSES[pose], src = rawFrame(sheet, frame);
  const pc = new LitCanvas(src.w + PAD.x * 2, src.h + PAD.top);
  pc.paste(src, PAD.x, PAD.top);
  pc.emissive.paste(src.emissive, PAD.x, PAD.top);
  pc.lights = src.lights.map((l) => ({ ...l, x: l.x + PAD.x, y: l.y + PAD.top }));
  const still = { dx: 0, dy: 0 };
  DRESSERS[type](pc, level, frame, sheet.frames.length, {
    pose: p, head: track(sheet, frame, p.head), chest: track(sheet, frame, p.chest), staff: p.staff ? track(sheet, frame, p.staff) : still,
  });
  selectiveOutline(pc, 0.8);
  wardrobe.set(key, pc);
  return pc;
}

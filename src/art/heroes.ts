// What a hero wears at each level. Level 1 is the character as it came from the video.
// Levels 2 and 3 keep every fold and highlight of that painting and only re-tint it, so
// leather becomes worn steel and cloth takes a new dye. Rank shows in the outline too: a close
// collar of fur or feathers at level 2, and a narrow cloak behind at level 3. The two
// trainings of level 3 differ in dye. The body keeps
// its lean shape. Colours stay muted; nothing shiny, clean, bulky or fanciful.
// Positions are given on a sheet's first frame; `track` finds how far the head or chest
// has moved in every later frame.
import { INK, LitCanvas, hexToRgba, mix, rng, selectiveOutline } from './pixel';
import { rawFrame, type IndexedSheet } from './imported';
import type { DefType } from '../game/config';

/** Outfits: levels 1 to 3; 3 is the third level's other training; 4 and 5 are the masters of the two. */
export type HeroLevel = 0 | 1 | 2 | 3 | 4 | 5;
/** Room above a master's head for the pennant. */
export const MASTER_TOP = 11;
/** Empty rows above the head in an outfit's frames. */
export const topOf = (level: HeroLevel): number => (level > 3 ? PAD.top + MASTER_TOP : PAD.top);

/** Room around the source frame for mantles. */
export const PAD = { x: 9, top: 4 };

export type Box = [x0: number, y0: number, x1: number, y1: number];
export type Shift = { dx: number; dy: number };

/** Displacement of the pixels inside `box` between the first frame and frame `f`. */
export function track(sheet: IndexedSheet, f: number, box: Box): Shift {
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
export function hsl(c: string): { h: number; s: number; l: number } {
  const [r, g, b] = hexToRgba(c), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: max ? d / max : 0, l: (r * 0.3 + g * 0.59 + b * 0.11) / 255 };
}
/**
 * Tint a colour while keeping its brushwork: lightness stays (times `gain`), the hue comes
 * from `dye`, and a share of the old colour shows through like worn cloth.
 */
export function glaze(c: string, dye: string, gain = 1, keep = 0.22): string {
  const src = hexToRgba(c), d = hexToRgba(dye);
  const lum = (v: ArrayLike<number>) => v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11;
  const l = lum(src) * gain, k = l / Math.max(1, lum(d));
  return '#' + [0, 1, 2].map((i) => Math.round(Math.max(0, Math.min(255, d[i] * k * (1 - keep) + src[i] * gain * keep))).toString(16).padStart(2, '0')).join('');
}

const DYE = {
  forest: '#414b36', oxblood: '#7c2f27',
  steel: '#96989a', blackSteel: '#5f5d5e', brass: '#a8834a', horn: '#c4b08a',
  wine: '#6a3038', black: '#3b3842',
  navy: '#2f4a72', bone: '#b8c0c4', night: '#2c3c5c',
};
type Tones = readonly [light: string, mid: string, dark: string, deep: string];
export const WOLF: Tones = ['#bdb4a4', '#938a7d', '#655e57', '#393535'];
export const BEAR: Tones = ['#8d7252', '#66513b', '#44372c', '#262120'];
const RAVEN: Tones = ['#646478', '#40404f', '#292932', '#17181d'];
const SNOW: Tones = ['#ece8da', '#c4c4bc', '#92979a', '#5f666e'];
const CLOAK = {
  oxblood: ['#8a3a2e', '#682a25', '#47201f', '#291819'], raven: ['#45404f', '#322f3a', '#232229', '#17171b'], navy: ['#40587c', '#2e4262', '#202e46', '#161d2a'],
} satisfies Record<string, Tones>;

/**
 * A rough mantle over the shoulders. It hangs in uneven tufts between two shoulder points,
 * and `open` (measured from the left one) leaves the throat or the beard uncovered.
 * The tufts are seeded, so they stay put from frame to frame.
 */
export function mantle(pc: LitCanvas, x0: number, y0: number, x1: number, y1: number, tones: Tones, depth: number, open: [number, number], seed: number): void {
  const r = rng(seed), w = x1 - x0, bits = Array.from({ length: 331 }, () => r());
  const bit = (a: number, b: number) => bits[(((a * 31 + b * 57) % 331) + 331) % 331];
  for (let i = -2; i <= w + 2; i++) {
    const u = Math.max(0, Math.min(1, i / w)), edge = Math.min(1, (Math.min(i, w - i) + 3) / 6); // 0 at the outer tips
    const crown = Math.round(y0 + (y1 - y0) * u - Math.sin(u * Math.PI) * 2 + (1 - edge) * 4);
    const len = Math.max(2, Math.round(depth * (0.5 + edge * 0.35 + bit(i, 3) * 0.4)));
    if (i >= open[0] && i <= open[1]) continue;
    for (let j = bit(i, 8) < 0.35 ? -1 : 0; j < len; j++) {
      const x = x0 + i, y = crown + j;
      // short overlapping locks, combed outward: light on the crown of each, dark between them
      const comb = u < 0.5 ? j : -j, lock = Math.floor((i + comb * 0.6 + 40) / 2.4), row = Math.floor((j + (lock % 2) * 1.5) / 3);
      const along = ((j + (lock % 2) * 1.5) % 3) / 3;
      const t = 0.2 + u * 1.3 + (j / len) * 0.9 + (bit(lock, row) - 0.5) * 1.7 + along * 1.1;
      pc.set(x, y, tones[Math.max(0, Math.min(3, Math.round(t)))]);
      pc.emissive.clear(x, y);
    }
    // the mantle shades whatever is under it
    const under = pc.get(x0 + i, crown + len);
    if (under && pc.emissive.get(x0 + i, crown + len) === null) pc.set(x0 + i, crown + len, mix(under, INK, 0.5));
  }
}

/** A long, heavy cloak behind the body, flaring towards a torn hem. `sway` moves the hem. */
function cloak(pc: LitCanvas, x0: number, x1: number, top: number, hem: number, flare: number, tones: Tones, sway: number, seed: number): void {
  const r = rng(seed), torn = Array.from({ length: 80 }, () => Math.round(r() * 4)), folds = Array.from({ length: 80 }, () => r()), wear = Array.from({ length: 331 }, () => r());
  for (let y = top; y <= hem; y++) {
    const k = (y - top) / (hem - top), drift = sway * k * k;
    const l = Math.round(x0 - flare * k ** 0.7 + drift), q = Math.round(x1 + flare * k ** 0.7 + drift);
    for (let x = l; x <= q; x++) {
      const u = (x - l) / Math.max(1, q - l), n = Math.floor(u * 26);
      if (y > hem - torn[n] || pc.get(x, y) !== null) continue;
      // folds run the length of the cloth
      const fold = folds[Math.floor(u * 22)], grain = wear[(x * 7 + Math.floor(y / 3) * 31) % 331];
      const t = (x === l ? 0.3 : 1) + u * 1.1 + (fold - 0.5) * 2.4 + (grain - 0.5) * 0.9 + (k > 0.85 ? 0.6 : 0) + (k < 0.2 ? 0.8 : 0);
      pc.set(x, y, tones[Math.max(0, Math.min(3, Math.round(t)))]);
    }
  }
}

/** Stronger magic: the glow inside `box` swells by a pixel and lights the edges that face it. */
function kindle(pc: LitCanvas, box: Box, edge: string, radius: number): void {
  const lit: [number, number][] = [];
  const near = (x: number, y: number) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([i, j]) => pc.emissive.get(x + i, y + j) !== null).length;
  for (let y = box[1]; y <= box[3]; y++) for (let x = box[0]; x <= box[2]; x++) {
    if (pc.get(x, y) !== null) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => pc.emissive.get(x + i, y + j) !== null && near(x + i, y + j) > 1)) lit.push([x, y]);
  }
  for (const [x, y] of lit) pc.glow(x, y, edge);
  for (const l of pc.lights) l.r = radius;
  for (let y = box[1]; y < pc.h - 8; y++) for (let x = PAD.x + 14; x < box[2]; x++) {
    const c = pc.get(x, y), k = 0.6 - Math.max(0, y - box[3]) / 45;
    if (c && k > 0 && pc.emissive.get(x, y) === null && pc.get(x + 1, y) === null) pc.set(x, y, mix(c, edge, k));
  }
}

// ---------------------------------------------------------------- wardrobes

/** Where things sit in the first frame of a sheet. */
type Pose = {
  head: Box; chest: Box; left: [number, number]; right: [number, number];
  torso?: Box; bow?: (x: number, y: number) => boolean;
};
type Dresser = (pc: LitCanvas, level: 0 | 1 | 2, alt: boolean, at: { pose: Pose; head: Shift; chest: Shift; sway: number; frame: number }) => void;
export const within = (b: Box, x: number, y: number) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];

/** Recolour every painted pixel that does not glow; return null to leave it alone. */
export function recolour(pc: LitCanvas, f: (c: string, k: ReturnType<typeof hsl>, x: number, y: number) => string | null): void {
  for (let y = 0; y < pc.h; y++) for (let x = 0; x < pc.w; x++) {
    const c = pc.get(x, y);
    if (c === null || pc.emissive.get(x, y) !== null) continue;
    const n = f(c, hsl(c), x - PAD.x, y - PAD.top);
    if (n) pc.set(x, y, n);
  }
}
const shoulders = (pose: Pose, s: Shift) => [PAD.x + pose.left[0] + s.dx, PAD.top + pose.left[1] + s.dy, PAD.x + pose.right[0] + s.dx, PAD.top + pose.right[1] + s.dy] as const;

/** Scout -> ranger with helmet and breastplate -> veteran in black steel, bear fur and a long oxblood cloak. */
const dressArcher: Dresser = (pc, level, alt, { pose, head, chest, sway }) => {
  const steel = level === 1 ? DYE.steel : DYE.blackSteel, shine = level === 1 ? 1.5 : 1.15;
  recolour(pc, (c, { h, s, l }, x, y) => {
    const cloth = h > 46 && h < 200 && s > 0.1, cx = x - chest.dx, cy = y - chest.dy;
    const helmet = within([pose.head[0], pose.head[1] - 2, pose.head[2], pose.head[1] + 4], x - head.dx, y - head.dy);
    if (cloth && helmet) return glaze(c, steel, level === 1 ? 1.15 : 0.95, 0.08);
    if (cloth && within([pose.left[0] - 3, pose.left[1] - 2, pose.left[0] + 3, pose.left[1] + 3], cx, cy)) return glaze(c, steel, 1.1, 0.1);
    if (cloth) return level === 1 ? glaze(c, DYE.forest, 0.62, 0.1) : glaze(c, alt ? '#3f5257' : DYE.oxblood, alt ? 0.8 : 0.72, 0.08);
    const brown = (h < 48 || h > 300) && l < 0.62;
    if (brown && within(pose.torso!, cx, cy)) return glaze(c, steel, shine, 0.1);
    if (level === 2 && l < 0.66 && pose.bow!(x, y)) return glaze(c, DYE.horn, 1.5, 0.1);
    if (brown && y > pose.torso![3] + chest.dy) return glaze(c, level === 1 ? '#5e4a3a' : '#443c3a', level === 1 ? 0.86 : 0.74);
    return null;
  });
  // rim and nose guard of the helmet
  const b = pose.head;
  for (let x = b[0]; x <= b[2]; x++) {
    const px = PAD.x + x + head.dx, py = PAD.top + b[1] + 4 + head.dy, c = pc.get(px, py);
    if (c && hsl(c).l < 0.75) pc.set(px, py, glaze(c, level === 1 ? '#5c5f62' : DYE.brass, level === 1 ? 0.8 : 1.1, 0.05));
  }
  const [lx, ly, rx, ry] = shoulders(pose, chest);
  if (level === 1) mantle(pc, lx, ly - 2, rx - 1, ry - 1, WOLF, 2, [5, 6], 5);
  else {
    mantle(pc, lx - 1, ly - 2, rx - 1, ry - 1, BEAR, 4, [5, 6], 5);
    cloak(pc, lx - 2, rx, ly + 3, pc.h - 8, 2, alt ? ['#546a6e', '#3d4f54', '#2b393d', '#1b2427'] : CLOAK.oxblood, sway, 11);
  }
};

/** Acolyte -> sorcerer in wine red and fur -> archmage in black, raven feathers and a ragged cloak. */
const dressMage: Dresser = (pc, level, alt, { pose, head, chest, sway }) => {
  recolour(pc, (c, { h, s, l }, x, y) => {
    if (l < 0.05 || y > 49 || (x > 26 && y < 14)) return null; // the void under the hood, the boots and the orb
    if (h > 235 && h < 345 && s > 0.1) return level === 1 ? glaze(c, DYE.wine, 0.84, 0.06) : alt ? glaze(c, DYE.black, 0.58, 0.08) : glaze(c, '#6e3420', 0.8, 0.06);
    if (h >= 18 && h < 56 && s > 0.3 && l > 0.2) return glaze(c, DYE.brass, level === 1 ? 1.12 : 0.9, 0.3);
    return null;
  });
  const [lx, ly, rx, ry] = shoulders(pose, chest);
  if (level === 1) mantle(pc, lx - 1, ly - 1, rx - 1, ry - 1, BEAR, 3, [5, 6], 3);
  else {
    mantle(pc, lx - 2, ly - 1, rx - 1, ry - 1, RAVEN, 5, [6, 7], 3);
    cloak(pc, lx - 2, rx, ly + 8, pc.h - 7, 2, CLOAK.raven, sway, 13);
    kindle(pc, [PAD.x + 25, 0, pc.w - 2, PAD.top + 13], '#8f4cc4', 34);
    pc.glow(PAD.x + 20 + head.dx, PAD.top + 8 + head.dy, '#c79be0'); // the second eye
  }
};

/** Apprentice -> frost mage in navy and wolf fur -> old master in bone white, snow fur and a dark cloak. */
const dressIce: Dresser = (pc, level, alt, { pose, head, chest, sway }) => {
  recolour(pc, (c, { h, s }, x, y) => {
    if (h < 165 || h > 345 || s < 0.14 || y > 55 || x > 28) return null; // boots and staff stay
    if (level === 1) return glaze(c, DYE.navy, 0.62, 0.08);
    return y - head.dy <= pose.head[3] ? glaze(c, DYE.night, 0.58, 0.08) : alt ? glaze(c, '#5d7078', 0.95, 0.12) : glaze(c, DYE.bone, 1.4, 0.24);
  });
  const [lx, ly, rx, ry] = shoulders(pose, chest);
  if (level === 1) mantle(pc, lx - 1, ly - 1, rx - 1, ry - 1, WOLF, 4, [5, 12], 7);
  else {
    mantle(pc, lx - 2, ly - 1, rx - 1, ry - 1, SNOW, 5, [6, 13], 7);
    cloak(pc, lx - 3, rx - 1, ly + 8, pc.h - 8, 3, CLOAK.navy, sway, 17);
    kindle(pc, [PAD.x + 29, PAD.top + 4, pc.w - 2, PAD.top + 24], '#5aa6c8', 36);
  }
};

/** A sword from the hilt at (x, y); `turn` in degrees, 0 = straight ahead, 90 = up. Notched, not shiny. */
function sword(pc: LitCanvas, x: number, y: number, turn: number, long: number, tones: Tones, grip: string): void {
  const a = (-turn * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a), px = -uy, py = ux;
  for (let k = 0; k <= long * 2; k++) {
    const d = 2 + k / 2, w = d > long - 1 ? 0 : 1;
    for (let q = 0; q <= w; q++) {
      const worn = (Math.floor(d) * 7) % 11 === 3;
      pc.set(Math.round(x + ux * d + px * q), Math.round(y + uy * d + py * q), q ? tones[worn ? 3 : 2] : tones[worn ? 1 : 0]);
    }
  }
  for (let q = -2; q <= 3; q++) pc.set(Math.round(x + ux * 1.5 + px * q), Math.round(y + uy * 1.5 + py * q), q < 1 ? '#8c7146' : '#5c4930');
  for (let d = 0; d >= -3; d--) pc.set(Math.round(x + ux * d), Math.round(y + uy * d), d === -3 ? '#8c7146' : grip);
}

/** A battered shield: planks or iron inside a dark rim, a painted pale down the middle, a dull boss. */
function shield(pc: LitCanvas, cx: number, cy: number, w: number, h: number, round: boolean, field: Tones, mark: string): void {
  const inside = (x: number, y: number) => {
    const u = (x - cx) / (w / 2), v = (y - cy) / (h / 2);
    return round ? u * u + v * v <= 1 : Math.abs(v) <= 1 && Math.abs(u) <= (v < 0.05 ? 1 : Math.sqrt(Math.max(0, 1 - ((v - 0.05) / 0.95) ** 1.7)));
  };
  const wear = rng(w * 31 + h);
  for (let y = Math.floor(cy - h / 2); y <= cy + h / 2; y++) for (let x = Math.floor(cx - w / 2); x <= cx + w / 2; x++) {
    if (!inside(x, y)) continue;
    const rim = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => !inside(x + i, y + j)), n = wear();
    const lit = (x - cx) / w + (y - cy) / h; // light from the upper left
    let c: string = field[Math.max(0, Math.min(3, Math.round(1.4 + lit * 2.4 + (n - 0.5) * 1.1)))];
    if (Math.abs(x - cx) < 1.2 && n > 0.16) c = glaze(c, mark, 1.35, 0.12);
    if (rim) c = lit < -0.15 ? '#8b8a86' : lit < 0.3 ? '#5d5c5a' : '#3a3937';
    pc.set(x, y, c);
  }
  for (const [i, j, c] of [[0, 0, '#a5a39c'], [1, 0, '#76746f'], [0, 1, '#76746f'], [1, 1, '#45433f']] as const) pc.set(Math.round(cx) + i, Math.round(cy) - 1 + j, c);
}

const STEEL: Tones = ['#c9ccc8', '#9a9e9e', '#6b6f72', '#45484c'], IRON: Tones = ['#8d8e8c', '#676869', '#484a4d', '#303236'], PLANK: Tones = ['#8a6d4a', '#6c5338', '#4f3c2a', '#37291e'];
/** Sword arm on each frame: where the hand is and how the blade is turned. */
const IDLE_ARM: [number, number, number] = [25, 25, 78];
const STRIKE_ARM: [number, number, number][] = [[33, 18, -14], [33, 25, -38], [33, 26, 20], [33, 26, 62]];

/** Man-at-arms in mail -> knight in plate -> warden behind a tall shield, or champion with a long blade. Same body as the archer. */
const dressKnight: Dresser = (pc, level, alt, { pose, head, chest, sway, frame }) => {
  const strike = pose === POSES.knight_attack, b = pose.head, hx = PAD.x + head.dx, hy = PAD.top + head.dy;
  // no bow, no quiver
  for (let y = 0; y < pc.h; y++) for (let x = 0; x < pc.w; x++) {
    const rx = x - PAD.x, ry = y - PAD.top;
    if (pose.bow!(rx, ry) || (strike && frame % 4 > 0 && rx >= 30 && ry < 23) || (rx - head.dx < b[0] - 1 && ry - head.dy < b[3] + 1)) pc.clear(x, y);
  }
  const cape = level === 0 ? '#80694a' : level === 1 ? '#7d6335' : alt ? '#6a4431' : '#a3987e', plate = level < 2 ? '#a0a3a2' : alt ? '#7e7f80' : '#66686b';
  recolour(pc, (c, { h, s, l }, x, y) => {
    const cx = x - chest.dx, cy = y - chest.dy, cloth = h > 46 && h < 200 && s > 0.1;
    if (within([b[0] - 1, b[1] - 3, b[2] + 1, b[3]], x - head.dx, y - head.dy)) return glaze(c, plate, l > 0.55 ? 0.92 : level < 2 ? 1.35 : 1.15, 0.05);
    if (level > 0 && cloth && within([pose.left[0] - 3, pose.left[1] - 2, pose.left[0] + 3, pose.left[1] + 4], cx, cy)) return glaze(c, plate, 1.1, 0.06);
    if (cloth) return glaze(c, cape, 0.95, 0.08);
    if (within([pose.torso![0], pose.torso![1], pose.torso![2], pose.torso![3] - 1], cx, cy)) return glaze(c, level ? plate : '#8d8f8c', level ? 1.6 : (x + y) % 2 ? 1.35 : 1.8, 0.05); // rings of mail, or plate
    if (y > pose.torso![3] + chest.dy) return (y > 41 || level > 0) && l < 0.62 ? glaze(c, plate, 1.2, 0.12) : glaze(c, '#5d4c3a', 0.9);
    return l < 0.6 ? glaze(c, '#6a5a48', 0.95, 0.15) : null;
  });
  // the helmet closes over the face: a dark slit, breaths below it, a ridge that catches the light
  const eye = hy + b[1] + 7;
  for (let x = b[0] + 3; x <= b[2] - 1; x++) if (pc.get(hx + x, eye) !== null) { pc.set(hx + x, eye, '#17181b'); if (pc.get(hx + x, eye - 1)) pc.set(hx + x, eye - 1, level === 2 ? DYE.brass : '#b4b6b2'); }
  for (const [i, j] of [[-2, 3], [0, 3], [-1, 5]]) if (pc.get(hx + b[2] - 2 + i, eye + j)) pc.set(hx + b[2] - 2 + i, eye + j, '#2b2d30');
  if (level > 0) for (let y = b[1]; y < b[1] + 6; y++) { const x = hx + Math.round((b[0] + b[2]) / 2) + 1; if (pc.get(x, hy + y)) pc.set(x, hy + y, y % 3 ? '#b9bbb6' : '#8c8e8c'); }
  const [lx, ly, rx, ry] = shoulders(pose, chest);
  if (level === 1) mantle(pc, lx, ly - 1, rx - 1, ry, WOLF, 1, [3, 4], 5);
  if (level === 2) cloak(pc, lx - 2, rx, ly + 3, pc.h - 8, 2, alt ? ['#74503a', '#573b2b', '#3e2b21', '#271d18'] : ['#a99d83', '#82775f', '#5c5444', '#3a352b'], sway, 11);
  const [ax, ay, turn] = strike ? STRIKE_ARM[frame % 4] : IDLE_ARM, drift = strike ? 0 : chest.dy;
  sword(pc, PAD.x + ax, PAD.top + ay + drift, turn, level === 2 && alt ? 21 : level ? 17 : 15, level ? STEEL : IRON, '#4a3526');
  const sx = PAD.x + (strike ? 14 : 9) + chest.dx, sy = PAD.top + (strike ? 29 : 27) + chest.dy;
  if (level === 0) shield(pc, sx, sy, 11, 12, true, PLANK, '#80694a');
  else if (level === 1) shield(pc, sx, sy, 11, 16, false, PLANK, '#a3803e');
  else if (alt) shield(pc, sx, sy, 10, 11, true, IRON, '#7a5038');
  else shield(pc, sx, sy + 2, 14, 23, false, IRON, '#b9ad92');
};

const POSES: Record<string, Pose> = {
  knight: {
    head: [11, 2, 21, 13], chest: [10, 14, 22, 30], left: [12, 14], right: [21, 15], torso: [11, 16, 21, 27],
    bow: (x, y) => (x >= 26 && y < 23) || (x >= 23 && y > 26 && y < 36 && x > 24) || x >= 28,
  },
  knight_attack: {
    head: [15, 7, 24, 16], chest: [16, 21, 25, 38], left: [14, 18], right: [25, 18], torso: [15, 20, 25, 31],
    bow: (x, y) => y < 40 && (x >= 35 || (x >= 28 && (y < 15 || y > 28))),
  },
  archer: {
    head: [11, 2, 21, 13], chest: [10, 14, 22, 30], left: [12, 14], right: [21, 15], torso: [11, 16, 21, 27],
    bow: (x, y) => (x >= 26 && y < 23) || (x >= 24 && y > 26 && y < 34),
  },
  archer_attack: {
    head: [15, 7, 24, 16], chest: [16, 21, 25, 38], left: [14, 18], right: [25, 18], torso: [15, 20, 25, 31],
    bow: (x, y) => y < 36 && (x >= 35 || (x >= 28 && (y < 15 || y > 26))),
  },
  mage: { head: [11, 2, 21, 12], chest: [9, 14, 21, 27], left: [10, 15], right: [21, 15] },
  icewizard: { head: [11, 3, 27, 14], chest: [7, 20, 24, 36], left: [11, 21], right: [25, 22] },
};
const DRESSERS: Record<DefType, Dresser> = { archer: dressArcher, mage: dressMage, icewizard: dressIce, knight: dressKnight };

/** Cloth and mark of each master's pennant: first and second training. */
const PENNANT: Record<DefType, [Tones, Tones]> = {
  archer: [['#9a4234', '#77302a', '#532322', '#2f1a1b'], ['#64807f', '#496264', '#33464a', '#1f2b2f']],
  mage: [['#a8602f', '#824524', '#5a2e1c', '#331d16'], ['#7c5a94', '#5b4070', '#402c50', '#261b30']],
  icewizard: [['#5f80a8', '#456287', '#2f4563', '#1c293c'], ['#cfd6d6', '#a4afb3', '#78858c', '#4b555d']],
  knight: [['#c0ad82', '#978560', '#6b5d43', '#3f372a'], ['#96583e', '#74412f', '#512d22', '#2f1c17']],
};
/** A master carries a torn pennant on a lance shaft behind the shoulder: seen from afar, and no heavier on the body. */
function raisePennant(src: LitCanvas, tones: Tones, x: number, frame: number, frames: number): LitCanvas {
  const pc = new LitCanvas(src.w, src.h + MASTER_TOP);
  pc.paste(src, 0, MASTER_TOP);
  pc.emissive.paste(src.emissive, 0, MASTER_TOP);
  pc.lights = src.lights.map((l) => ({ ...l, y: l.y + MASTER_TOP }));
  const back = new LitCanvas(pc.w, pc.h), foot = MASTER_TOP + PAD.top + 24, turn = (frame / frames) * Math.PI * 2;
  for (let y = 2; y < foot; y++) { const px = x + Math.round((y - foot) * 0.09); back.set(px, y, '#7a6048'); back.set(px + 1, y, y % 6 === 3 ? '#2f241c' : '#4c3a2b'); }
  const px = x + Math.round((2 - foot) * 0.09);
  for (const [i, j, c] of [[0, 0, '#a5a39c'], [0, 1, '#a5a39c'], [1, 1, '#66645f'], [1, 2, '#66645f'], [0, 2, '#8b8a86']] as const) back.set(px + i, j, c); // iron tip
  for (let i = 0; i < 12; i++) {
    const fold = Math.sin(turn - i * 0.75), wave = Math.round(fold * (i / 11) * 1.6), tall = 12 - Math.round(i * 0.35), torn = (i * 7) % 5 === 1 ? 1 : 0;
    for (let j = 0; j < tall - torn; j++) {
      if (i > 7 && Math.abs(j - tall / 2) < (i - 7) * 0.8) continue; // swallow tail
      const band = j === 4 || j === 5, t = 1.1 - Math.cos(turn - i * 0.75) * 0.9 + j / 9 + ((i * 5 + j * 3) % 7 === 0 ? 0.6 : 0);
      const c = tones[Math.max(0, Math.min(3, Math.round(t)))];
      back.set(px - 1 - i, 4 + j + wave, band ? mix(c, '#cdbf9c', 0.45) : c);
    }
  }
  selectiveOutline(back, 0.8);
  for (let y = 0; y < pc.h; y++) for (let k = 0; k < pc.w; k++) { const c = back.get(k, y); if (c !== null && pc.get(k, y) === null) pc.set(k, y, c); }
  return pc;
}

/** Finished frames. The mage and ice wizard attack with their idle frames, and the menu reuses them too. */
const wardrobe = new Map<string, LitCanvas>();

/** One frame of a hero dressed for `level`. `pose` names the sheet's entry in POSES. */
export function heroFrame(type: DefType, pose: string, sheet: IndexedSheet, level: HeroLevel, frame: number): LitCanvas {
  const key = `${pose} ${level} ${frame}`, done = wardrobe.get(key);
  if (done) return done;
  if (level > 3) {
    const plain = heroFrame(type, pose, sheet, level === 4 ? 2 : 3, frame), at = POSES[pose], chest = track(sheet, frame, at.chest);
    const made = raisePennant(plain, PENNANT[type][level - 4], PAD.x + at.left[0] - 1 + chest.dx, frame, sheet.frames.length);
    wardrobe.set(key, made);
    return made;
  }
  const p = POSES[pose], src = rawFrame(sheet, frame);
  const pc = new LitCanvas(src.w + PAD.x * 2, src.h + PAD.top);
  pc.paste(src, PAD.x, PAD.top);
  pc.emissive.paste(src.emissive, PAD.x, PAD.top);
  pc.lights = src.lights.map((l) => ({ ...l, x: l.x + PAD.x, y: l.y + PAD.top }));
  DRESSERS[type](pc, level === 3 ? 2 : (level as 0 | 1 | 2), level === 3, { frame, pose: p, head: track(sheet, frame, p.head), chest: track(sheet, frame, p.chest), sway: Math.sin((frame / sheet.frames.length) * Math.PI * 2) * 1.6 });
  selectiveOutline(pc, 0.8);
  wardrobe.set(key, pc);
  return pc;
}

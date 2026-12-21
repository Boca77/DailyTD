// What a hero wears at each level. Level 1 is the character as it came from the video.
// Levels 2 and 3 keep every fold and highlight of that painting and only re-tint it, so
// leather becomes worn steel and cloth takes a new dye. The one thing drawn on top is a
// rough mantle of fur or feathers. Colours stay muted; nothing shiny, clean or oversized.
// Positions are given on a sheet's first frame; `track` finds how far the head or chest
// has moved in every later frame.
import { INK, LitCanvas, hexToRgba, mix, rng, selectiveOutline } from './pixel';
import { rawFrame, type IndexedSheet } from './imported';
import type { DefType } from '../game/config';

export type HeroLevel = 0 | 1 | 2;

/** Room around the source frame for mantles. */
export const PAD = { x: 4, top: 2 };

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
/**
 * Tint a colour while keeping its brushwork: lightness stays (times `gain`), the hue comes
 * from `dye`, and a share of the old colour shows through like worn cloth.
 */
function glaze(c: string, dye: string, gain = 1, keep = 0.22): string {
  const src = hexToRgba(c), d = hexToRgba(dye);
  const lum = (v: ArrayLike<number>) => v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11;
  const l = lum(src) * gain, k = l / Math.max(1, lum(d));
  return '#' + [0, 1, 2].map((i) => Math.round(Math.max(0, Math.min(255, d[i] * k * (1 - keep) + src[i] * gain * keep))).toString(16).padStart(2, '0')).join('');
}

const DYE = {
  forest: '#48503a', oxblood: '#70342c',
  steel: '#8b8d8c', blackSteel: '#6d6a68', brass: '#a8834a', horn: '#b7a27c',
  plum: '#5c3f63', charcoal: '#4a4650',
  slate: '#41607c', ashen: '#a9b4b8', night: '#35486a',
};
type Tones = readonly [light: string, mid: string, dark: string, deep: string];
const WOLF: Tones = ['#a39a8c', '#7a7268', '#544e49', '#322f2f'];
const BEAR: Tones = ['#75604a', '#554536', '#3a3029', '#231f1e'];
const RAVEN: Tones = ['#5a5a68', '#3a3a47', '#26262f', '#17181d'];
const SNOW: Tones = ['#d9d6cb', '#b0b1ac', '#82878a', '#575e66'];

/**
 * A rough mantle over the shoulders. It hangs in uneven tufts between two shoulder points,
 * and `open` (measured from the left one) leaves the throat or the beard uncovered.
 * The tufts are seeded, so they stay put from frame to frame.
 */
function mantle(pc: LitCanvas, x0: number, y0: number, x1: number, y1: number, tones: Tones, depth: number, open: [number, number], seed: number): void {
  const r = rng(seed), w = x1 - x0;
  for (let i = -2; i <= w + 2; i++) {
    const u = Math.max(0, Math.min(1, i / w));
    const crown = y0 + (y1 - y0) * u - Math.round(Math.sin(u * Math.PI) * 2) + (i < 0 || i > w ? 2 : 0);
    const len = Math.round(depth * (0.55 + r() * 0.8) * (i < 0 || i > w ? 0.6 : 1)), lift = r() < 0.35 ? 1 : 0, tuft = r();
    if (i >= open[0] && i <= open[1]) continue;
    for (let j = -lift; j < len; j++) {
      const x = x0 + i - (j > len * 0.6 && u < 0.5 ? 1 : 0), y = crown + j;
      // sun from the left, each tuft dark at its root and tip
      const t = u * 1.5 + (j / len) * 1.5 + (tuft - 0.5) * 2.4 + ((i * 7 + j * 5) % 4 === 0 ? 0.8 : 0);
      pc.set(x, y, tones[Math.max(0, Math.min(3, Math.round(t)))]);
      pc.emissive.clear(x, y);
    }
    // the mantle shades whatever is under it
    const under = pc.get(x0 + i, crown + len);
    if (under && pc.emissive.get(x0 + i, crown + len) === null) pc.set(x0 + i, crown + len, mix(under, INK, 0.5));
  }
}

// ---------------------------------------------------------------- wardrobes

/** Where things sit in the first frame of a sheet. */
type Pose = {
  head: Box; chest: Box; left: [number, number]; right: [number, number];
  torso?: Box; bow?: (x: number, y: number) => boolean;
};
type Dresser = (pc: LitCanvas, level: 1 | 2, at: { pose: Pose; head: Shift; chest: Shift }) => void;
const within = (b: Box, x: number, y: number) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];

/** Recolour every painted pixel that does not glow; return null to leave it alone. */
function recolour(pc: LitCanvas, f: (c: string, k: ReturnType<typeof hsl>, x: number, y: number) => string | null): void {
  for (let y = 0; y < pc.h; y++) for (let x = 0; x < pc.w; x++) {
    const c = pc.get(x, y);
    if (c === null || pc.emissive.get(x, y) !== null) continue;
    const n = f(c, hsl(c), x - PAD.x, y - PAD.top);
    if (n) pc.set(x, y, n);
  }
}
const shoulders = (pose: Pose, s: Shift) => [PAD.x + pose.left[0] + s.dx, PAD.top + pose.left[1] + s.dy, PAD.x + pose.right[0] + s.dx, PAD.top + pose.right[1] + s.dy] as const;

/** Scout -> ranger in a worn breastplate -> veteran in blackened steel and an oxblood cloak. */
const dressArcher: Dresser = (pc, level, { pose, head, chest }) => {
  recolour(pc, (c, { h, s, l }, x, y) => {
    const cloth = h > 46 && h < 200 && s > 0.1;
    if (cloth && within([pose.left[0] - 3, pose.left[1] - 2, pose.left[0] + 3, pose.left[1] + 3], x - chest.dx, y - chest.dy)) return glaze(c, level === 1 ? DYE.steel : DYE.blackSteel, 1.1);
    if (cloth) return level === 1 ? glaze(c, DYE.forest, 0.68, 0.14) : glaze(c, DYE.oxblood, 0.6, 0.12);
    const brown = (h < 48 || h > 300) && l < 0.62;
    if (brown && within(pose.torso!, x - chest.dx, y - chest.dy)) return glaze(c, level === 1 ? DYE.steel : DYE.blackSteel, level === 1 ? 1.42 : 1.1, 0.14);
    if (level === 2 && l < 0.66 && pose.bow!(x, y)) return glaze(c, DYE.horn, 1.3);
    if (brown && y > pose.torso![3] + chest.dy) return glaze(c, '#5e4a3a', 0.86); // darker, travelled boots and skirt
    return null;
  });
  const [lx, ly, rx, ry] = shoulders(pose, chest);
  if (level === 2) {
    mantle(pc, lx - 3, ly - 1, rx + 1, ry, BEAR, 4, [6, 7], 5);
    // a thin brass band across the hood
    const b = pose.head;
    for (let x = b[0]; x <= b[2]; x++) {
      const px = PAD.x + x + head.dx, py = PAD.top + b[1] + 4 + head.dy, c = pc.get(px, py);
      if (c && hsl(c).l < 0.5) pc.set(px, py, glaze(c, DYE.brass, 1.7, 0.1));
    }
  }
};

/** Acolyte -> sorcerer in dark plum -> archmage in charcoal under a raven mantle. */
const dressMage: Dresser = (pc, level, { pose, head, chest }) => {
  recolour(pc, (c, { h, s, l }, _x, y) => {
    if (l < 0.05 || y > 49) return null; // the void under the hood, and the boots
    if (h > 235 && h < 345 && s > 0.1) return level === 1 ? glaze(c, DYE.plum, 0.76) : glaze(c, DYE.charcoal, 0.72);
    if (h >= 18 && h < 56 && s > 0.3 && l > 0.2) return glaze(c, DYE.brass, level === 1 ? 1 : 0.95, 0.4);
    return null;
  });
  const [lx, ly, rx, ry] = shoulders(pose, chest);
  mantle(pc, lx - 4, ly, rx + 1, ry, level === 1 ? BEAR : RAVEN, level === 1 ? 4 : 7, [8, 9], 3);
  if (level === 2) {
    // a faint glint where the eyes should be
    for (const ex of [20]) pc.glow(PAD.x + ex + head.dx, PAD.top + 8 + head.dy, '#b98ad0');
    for (const l of pc.lights) l.r = 30;
  }
};

/** Apprentice -> frost mage in wolf fur -> old master in ashen robes under snow fur. */
const dressIce: Dresser = (pc, level, { pose, head, chest }) => {
  recolour(pc, (c, { h, s }, x, y) => {
    if (h < 165 || h > 345 || s < 0.14 || y > 55 || x > 28) return null; // boots and staff stay
    if (level === 1) return glaze(c, DYE.slate, 0.7, 0.16);
    return y - head.dy <= pose.head[3] ? glaze(c, DYE.night, 0.72) : glaze(c, DYE.ashen, 1.12, 0.3);
  });
  const [lx, ly, rx, ry] = shoulders(pose, chest);
  mantle(pc, lx - 4, ly - 1, rx + 1, ry, level === 1 ? WOLF : SNOW, level === 1 ? 5 : 7, [8, 15], 7);
  if (level === 2) for (const l of pc.lights) l.r = 32;
};

const POSES: Record<string, Pose> = {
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
  DRESSERS[type](pc, level, { pose: p, head: track(sheet, frame, p.head), chest: track(sheet, frame, p.chest) });
  selectiveOutline(pc, 0.8);
  wardrobe.set(key, pc);
  return pc;
}

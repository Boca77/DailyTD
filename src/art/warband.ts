// Three looks for every walking enemy, so a crowd is a warband and not copies of one body.
// Four looks mark a trait (TRAITS in game/config.ts): red hood, iron orc, wolf orc and pale
// cyclops. The others are only for the eye. As with the heroes, the painting from the video stays and is re-tinted; gear sits close and looks worn.
// Positions are given on a sheet's first frame; `track` follows the body in later frames.
import { INK, LitCanvas, mix, selectiveOutline } from './pixel';
import { rawFrame, type IndexedSheet } from './imported';
import { BEAR, PAD, WOLF, glaze as tint, hsl, mantle, recolour, track, within, type Box, type Shift } from './heroes';

export type Walker = 'goblin' | 'orc' | 'cyclops';
export const LOOKS = 3;
type Dresser = (pc: LitCanvas, look: number, head: Shift, chest: Shift) => void;

/** Like the heroes' glaze, but the lit side pales instead of turning brighter in colour: skin and cloth stay dull. */
function glaze(c: string, dye: string, gain = 1, keep = 0.22): string {
  const n = tint(c, dye, gain, keep), { l } = hsl(n), grey = Math.round(l * 255);
  const pale = '#' + [1.04, 1, 0.84].map((k) => Math.min(255, Math.round(grey * k)).toString(16).padStart(2, '0')).join('');
  return mix(n, pale, Math.max(0, Math.min(0.5, (l - 0.2) * 1.1)));
}

/** Purple left over from the source video turns into plain shadow. */
const clean = (c: string, h: number, s: number): string | null => (h > 262 && h < 352 && s > 0.1 ? glaze(c, '#3a3432', 0.85, 0.1) : null);

/** Tint what is already painted along a line, so a strap follows the muscles under it. */
function strap(pc: LitCanvas, x0: number, y0: number, x1: number, y1: number, width: number, dye: string): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let k = 0; k <= n; k++) for (let w = 0; w <= width; w++) {
    const x = Math.round(x0 + ((x1 - x0) * k) / n), y = Math.round(y0 + ((y1 - y0) * k) / n) + w, c = pc.get(x, y);
    if (!c || hsl(c).l < 0.12) continue;
    if (w === width) pc.set(x, y, mix(c, INK, 0.45)); // it lies on the skin and shades it
    else pc.set(x, y, glaze(c, dye, w === 0 ? 0.72 : 0.52, 0.1));
  }
}

/** Raider in brown leather, sneak in a dark red hood, scrapper in a rusty iron cap. */
const goblin: Dresser = (pc, look, head, chest) => {
  recolour(pc, (c, { h, s, l }, x, y) => {
    const hx = x - head.dx, hy = y - head.dy, cx = x - chest.dx, cy = y - chest.dy;
    const skull = hy <= 5 && hx >= 18 && hx <= 28, nape = hx >= 15 && hx <= 20 && hy > 5 && hy <= 13;
    const skin = h > 48 && h < 170 && s > 0.16;
    if (look === 1 && (skull || nape) && l > 0.1) return glaze(c, '#5e2c27', skull ? 0.6 : 0.62, 0.06);
    if (look === 2 && skull && l > 0.1) return glaze(c, hy === 5 ? '#6d5a48' : '#8d8a84', hy === 5 ? 0.55 : 0.98, 0.06);
    if (skin) return look === 0 ? glaze(c, '#6f7f44', 0.9, 0.3) : look === 1 ? glaze(c, '#80804c', 0.86, 0.2) : glaze(c, '#6c7a62', 0.86, 0.15);
    if ((h < 48 || h > 340) && l < 0.6 && within([11, 9, 23, 21], cx, cy)) return look === 0 ? glaze(c, '#6e4c34', 0.95, 0.2) : look === 1 ? glaze(c, '#55503f', 0.95, 0.1) : glaze(c, '#4a4442', 0.9, 0.1);
    return clean(c, h, s);
  });
  for (const [x, y] of [[24, 8], [28, 8]]) { // eyes that catch the lamplight
    const px = PAD.x + x + head.dx, py = PAD.top + y + head.dy, c = pc.get(px, py);
    if (c) pc.nightGlow(px, py, '#e0a83c', '#f0b848');
  }
  if (look === 2) mantle(pc, PAD.x + 12 + chest.dx, PAD.top + 10 + chest.dy, PAD.x + 18 + chest.dx, PAD.top + 9 + chest.dy, ['#a19d94', '#7c7872', '#57534f', '#35322f'], 3, [99, 99], 4);
};

/** Bare-chested brute, soldier in plate and iron cap, ash-skinned hunter in wolf fur. */
const orc: Dresser = (pc, look, head, chest) => {
  recolour(pc, (c, { h, s, l }, x, y) => {
    const hx = x - head.dx, hy = y - head.dy, cx = x - chest.dx, cy = y - chest.dy;
    const axe = (hx <= 16 && hy <= 13) || (hx < 19 && hy < 9);
    if (axe) return l > 0.24 ? glaze(c, look === 2 ? '#7d7f84' : '#b0b0a8', look === 2 ? 0.95 : 1.18, 0.1) : clean(c, h, s) ?? glaze(c, '#3c3632', 0.9, 0.2);
    if (cy > 38) return glaze(c, look === 1 ? '#6a6a6c' : '#5c4636', look === 1 ? 1 : 0.95, 0.1); // boots
    if (look === 1 && within([17, 9, 24, 12], hx, hy) && l > 0.14) return glaze(c, '#77777a', hy === 12 ? 0.5 : 0.98, 0.05);
    if (look === 1 && within([12, 15, 23, 24], cx, cy) && l > 0.14) return glaze(c, '#707174', 0.98, 0.05);
    const cloth = cy >= 25 && cy <= (look === 1 ? 33 : 38) && cx >= 11 && cx <= 23;
    if (cloth && (h < 52 || s < 0.14)) return glaze(c, look === 0 ? '#654a38' : look === 1 ? '#5e2c27' : '#5d5040', look === 1 ? 0.68 : 0.95, 0.06);
    if (h < 48 && s > 0.2 && l < 0.4) return glaze(c, '#5b4636', 0.95, 0.15); // leather and wood
    if (l > 0.13) return look === 0 ? glaze(c, '#66733f', 1.0, 0.12) : look === 1 ? glaze(c, '#5f6b48', 0.94, 0.1) : glaze(c, '#8a8272', 1.05, 0.12);
    return clean(c, h, s);
  });
  if (look === 2) mantle(pc, PAD.x + 9 + chest.dx, PAD.top + 14 + chest.dy, PAD.x + 23 + chest.dx, PAD.top + 16 + chest.dy, WOLF, 4, [8, 9], 9);
};

/** Tan giant in a hide, ruddy one with a bear skin and iron-bound club, pale old one in harness. */
const cyclops: Dresser = (pc, look, head, chest) => {
  recolour(pc, (c, { h, s, l }, x, y) => {
    const hx = x - head.dx, hy = y - head.dy, cx = x - chest.dx, cy = y - chest.dy;
    const club = hy <= 16 && hx <= 28;
    if (club) return look === 1 && (hx + hy) % 9 < 2 && l > 0.1 ? glaze(c, '#7c7e82', 1.05, 0.05) : glaze(c, look === 2 ? '#6a5c50' : '#6b523e', 0.9, 0.15);
    const purple = clean(c, h, s);
    if (purple) return purple;
    const hide = cy > 38 && cy < 59 && cx > 13 && cx < 42 && l < 0.44 && s < 0.62;
    if (hide) return glaze(c, look === 0 ? '#665038' : look === 1 ? '#5b4334' : '#4a4848', 1, 0.12);
    if (l < 0.12) return null;
    if (look === 0) return glaze(c, '#a07a54', 0.88, 0.35);
    return look === 1 ? glaze(c, '#80584a', 0.76, 0.12) : glaze(c, '#8f8a7e', 0.84, 0.1);
  });
  const at = (x: number, y: number) => [PAD.x + x + chest.dx, PAD.top + y + chest.dy] as const;
  if (look === 1) mantle(pc, ...at(13, 22), ...at(29, 19), BEAR, 7, [99, 99], 12);
  if (look === 2) {
    strap(pc, ...at(20, 20), ...at(37, 39), 4, '#5a4232');
    strap(pc, ...at(12, 27), ...at(20, 30), 4, '#5a4232');
    const [bx, by] = at(28, 29); // iron ring where the straps meet the chest
    pc.ellipse(bx + 0.5, by + 2, 2.6, 2.6, (nx, ny) => (nx * nx + ny * ny < 0.25 ? '#2c2926' : nx + ny < 0 ? '#a7a59e' : '#5f5d5a'));
  }
};

const DRESSERS: Record<Walker, Dresser> = { goblin, orc, cyclops };
const BODY: Record<Walker, { head: Box; chest: Box }> = {
  goblin: { head: [17, 2, 30, 13], chest: [12, 10, 21, 21] },
  orc: { head: [8, 3, 24, 16], chest: [9, 15, 22, 30] },
  cyclops: { head: [16, 6, 40, 22], chest: [18, 20, 38, 40] },
};

/** One frame of an enemy in one of its looks (0-based). */
export function walkerFrame(type: Walker, sheet: IndexedSheet, look: number, frame: number): LitCanvas {
  const src = rawFrame(sheet, frame), pc = new LitCanvas(src.w + PAD.x * 2, src.h + PAD.top), b = BODY[type];
  pc.paste(src, PAD.x, PAD.top);
  DRESSERS[type](pc, look, track(sheet, frame, b.head), track(sheet, frame, b.chest));
  selectiveOutline(pc, 0.8);
  return pc;
}

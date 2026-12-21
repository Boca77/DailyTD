// Sprites made outside the code (generated art), stored as indexed pixel rows.
// Each frame is a list of rows; '.' is empty, any other character indexes `palette`.
// They get the same selective outline and night glow as the hand-drawn sprites.

import { INK, LitCanvas, hexToRgba, selectiveOutline } from './pixel';

const CHARS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

export type IndexedSheet = {
  w: number;
  h: number;
  /** y of the feet inside the frame */
  anchorY: number;
  /** frame time that matches the source video's speed */
  videoFrameMs: number;
  /** colours that stay lit at night (eyes) */
  glow: string[];
  palette: string[];
  frames: string[][];
};

const hex = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');

/**
 * Bring a video colour into the game's palette: shadows lose their purple cast and fall
 * into the shared ink, lights turn to warm afternoon sun, and colour calms down a little.
 */
export function grade(c: string): string {
  const [r, g, b] = hexToRgba(c), ink = hexToRgba(INK);
  const l = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
  const lum = l * 255, target = Math.pow(l, 1.03) * 255, k = target / Math.max(1, lum);
  const dark = Math.max(0, 1 - l / 0.42), calm = 0.1 + dark * 0.55, warm = [1.03, 0.98, 0.87];
  return '#' + [r, g, b].map((v, i) => {
    const toned = (v + (lum - v) * calm) * k * (1 + (warm[i] - 1) * Math.min(1, l * 1.6));
    return hex(toned + (ink[i] - toned) * dark * 0.3);
  }).join('');
}

/** A frame without its outline, so gear can still be added. */
export function rawFrame(sheet: IndexedSheet, frame: number): LitCanvas {
  const pc = new LitCanvas(sheet.w, sheet.h);
  let gx = 0, gy = 0, gn = 0;
  const colours = sheet.palette.map((c) => (sheet.glow.includes(c) ? c : grade(c)));
  const rows = sheet.frames[frame % sheet.frames.length];
  for (let y = 0; y < sheet.h; y++) {
    const row = rows[y];
    for (let x = 0; x < sheet.w; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      const at = CHARS.indexOf(ch), c = colours[at];
      if (sheet.glow.includes(sheet.palette[at])) { pc.glow(x, y, c); gx += x; gy += y; gn++; }
      else pc.set(x, y, c);
    }
  }
  // a staff crystal or a magic orb also lights its surroundings
  if (gn > 5) pc.light(gx / gn, gy / gn, 22, sheet.glow[0]);
  return pc;
}

export function indexedFrame(sheet: IndexedSheet, frame: number): LitCanvas {
  const pc = rawFrame(sheet, frame);
  selectiveOutline(pc, 0.8);
  return pc;
}

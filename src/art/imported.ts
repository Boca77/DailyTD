// Sprites made outside the code (generated art), stored as indexed pixel rows.
// Each frame is a list of rows; '.' is empty, any other character indexes `palette`.
// They get the same selective outline and night glow as the hand-drawn sprites.

import { LitCanvas, selectiveOutline } from './pixel';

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

export function indexedFrame(sheet: IndexedSheet, frame: number): LitCanvas {
  const pc = new LitCanvas(sheet.w, sheet.h);
  const rows = sheet.frames[frame % sheet.frames.length];
  for (let y = 0; y < sheet.h; y++) {
    const row = rows[y];
    for (let x = 0; x < sheet.w; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      const c = sheet.palette[CHARS.indexOf(ch)];
      if (sheet.glow.includes(c)) pc.glow(x, y, c);
      else pc.set(x, y, c);
    }
  }
  selectiveOutline(pc, 0.65);
  return pc;
}

// The spell cast of mage and ice wizard, made from the frames of their own painting: the body
// leans back while the light gathers, is thrown forward with the bolt, and settles. Rows of
// pixels are moved sideways as a whole, so nothing is ever stretched.
import { LitCanvas } from './pixel';

/** Room to lean on both sides. */
const ROOM = 6;
/** Lean of the head in px (backwards below zero), sink of the body, and strength of the light, per frame. */
const FRAMES = [
  { lean: -2, dip: 1, light: 1 }, { lean: -4, dip: 2, light: 2 }, // gather
  { lean: 5, dip: 2, light: 3 }, { lean: 4, dip: 1, light: 0 }, { lean: 2, dip: 0, light: 0 }, { lean: 1, dip: 0, light: 1 }, // throw, settle
];
export const CAST = { frames: FRAMES.length, /** frames before the bolt leaves */ gather: 2 };

/** `still`: the painted frame to use. `orb`: the light hangs free over the hand, swells in these tones and leaves with the bolt. */
export function castFrame(still: LitCanvas, frame: number, feet: number, orb: [string, string, string] | null): LitCanvas {
  const { lean, dip, light } = FRAMES[frame], pc = new LitCanvas(still.w + ROOM * 2, still.h), knee = Math.round(feet * 0.74);
  const lit = (x: number, y: number) => x > still.w * 0.58 && y < still.h * 0.5 && still.emissive.get(x, y) !== null;
  let sx = 0, sy = 0, n = 0;
  for (let y = 0; y < still.h; y++) for (let x = 0; x < still.w; x++) if (lit(x, y)) { sx += x; sy += y; n++; }
  const cx = n ? sx / n : still.w - 6, cy = n ? sy / n : 10;
  const shift = (y: number) => ROOM + Math.round(lean * Math.max(0, 1 - y / feet) ** 1.2);
  const gone = (x: number, y: number) => orb && !light && y < cy + 4 && [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => lit(x + i, y + j));
  for (let y = 0; y < still.h; y++) {
    const from = y <= knee ? y - dip : y;
    if (from < 0) continue;
    for (let x = 0; x < still.w; x++) {
      const c = still.get(x, from), g = still.emissive.get(x, from);
      if (c === null || gone(x, from)) continue;
      pc.set(x + shift(y), y, c);
      if (g !== null) pc.emissive.set(x + shift(y), y, g);
    }
  }
  const hx = Math.round(cx) + shift(Math.round(cy)), hy = Math.round(cy) + dip;
  if (orb && light > 1) for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) {
    // a ragged flame of light, not a clean disc
    const a = Math.atan2(y, x), r = (light === 2 ? 3.2 : 4.2) + Math.sin(a * 5 + light * 2) * 1.1 + Math.sin(a * 3 + 1) * 0.7, d = Math.hypot(x, y);
    if (d <= r + 1.2) pc.glow(hx + x, hy + y, d < r * 0.4 ? orb[0] : d < r * 0.8 ? orb[1] : orb[2]);
  }
  pc.lights = still.lights.map((l) => ({ ...l, x: hx, y: hy, r: l.r * [0.5, 1, 1.4, 1.9][light] }));
  return pc;
}

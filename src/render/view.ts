// How the map is turned and zoomed to fill the screen.
// Tall screens show it upright. Wide screens show the same map turned a quarter turn,
// so the road runs left to right and everything can be drawn much larger.
// Distances are identical either way, so the siege stays the same for everyone.
import { WORLD_H, type Layout, type Pt } from '../game/layout';

export type Orientation = 'tall' | 'wide';

export function toView(o: Orientation, p: Pt): Pt {
  return o === 'tall' ? { x: p.x, y: p.y } : { x: WORLD_H - p.y, y: p.x };
}

/** Sideways part of a map direction as seen on screen: < 0 faces left. */
export function viewDx(o: Orientation, dx: number, dy: number): number {
  return o === 'tall' ? dx : -dy;
}

/** CSS px covered by the HUD, kept clear of the battlefield. */
export type Insets = { top: number; bottom: number };
export const INSETS: Record<Orientation, Insets> = { tall: { top: 60, bottom: 70 }, wide: { top: 30, bottom: 14 } };

/** Room a standing character needs around its feet. */
const BODY = { side: 22, up: 58, down: 10 };
/** Castle extent around the gate's road position. */
const CASTLE_BOX = { side: 112, up: 186, down: 12 };

export type Camera = {
  orientation: Orientation;
  /** CSS px per world px */
  scale: number;
  /** view size in world px */
  W: number;
  H: number;
  /** view position of the map origin */
  ox: number;
  oy: number;
};

function bounds(l: Layout, o: Orientation) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (p: Pt, side: number, up: number, down: number) => {
    x0 = Math.min(x0, p.x - side); x1 = Math.max(x1, p.x + side);
    y0 = Math.min(y0, p.y - up); y1 = Math.max(y1, p.y + down);
  };
  for (const s of l.spots) add(toView(o, s), BODY.side, BODY.up, BODY.down);
  const lastSpot = Math.max(...l.spots.map((s) => s.y));
  for (const p of l.path) if (p.y < lastSpot) add(toView(o, p), 18, 40, 14);
  add(toView(o, l.gate), CASTLE_BOX.side, CASTLE_BOX.up, CASTLE_BOX.down);
  return { x0, y0, x1, y1 };
}

export function fitCamera(l: Layout, cssW: number, cssH: number): Camera {
  const fit = (o: Orientation) => {
    const b = bounds(l, o), ins = INSETS[o];
    const s = Math.min(cssW / (b.x1 - b.x0), (cssH - ins.top - ins.bottom) / (b.y1 - b.y0));
    return { o, b, ins, s };
  };
  const tall = fit('tall'), wide = fit('wide');
  const { o, b, ins, s } = wide.s > tall.s ? wide : tall;
  const scale = Math.max(0.5, Math.min(6, s));
  const W = Math.ceil(cssW / scale), H = Math.ceil(cssH / scale);
  const slackX = W - (b.x1 - b.x0), slackY = H - (b.y1 - b.y0) - (ins.top + ins.bottom) / scale;
  return {
    orientation: o, scale, W, H,
    ox: Math.round(slackX / 2 - b.x0),
    // spare height goes mostly to the sky
    oy: Math.round(ins.top / scale + slackY * (o === 'tall' ? 0.75 : 0.6) - b.y0),
  };
}

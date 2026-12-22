// How the map is turned and zoomed to fill the screen.
// Tall screens show it upright. Wide screens show the same map turned a quarter turn,
// so the road runs sideways, to a castle on the right or the left, and everything can be
// drawn much larger.
// Distances are identical either way, so the siege stays the same for everyone.
import { WORLD_H, WORLD_W, type Layout, type Pt } from '../game/layout';
import { CASTLES } from '../game/stage';

/** 'wide' has the castle on the right, 'left' is its mirror image */
export type Orientation = 'tall' | 'wide' | 'left';

export function toView(o: Orientation, p: Pt): Pt {
  return o === 'tall' ? { x: p.x, y: p.y } : { x: o === 'left' ? p.y : WORLD_H - p.y, y: p.x };
}

/** A map direction as seen on screen. */
export function toViewDir(o: Orientation, dx: number, dy: number): { dx: number; dy: number } {
  return o === 'tall' ? { dx, dy } : { dx: o === 'left' ? dy : -dy, dy: dx };
}

/** CSS px covered by the HUD, kept clear of the battlefield. */
export type Insets = { top: number; bottom: number };
export const INSETS: Record<Orientation, Insets> = { tall: { top: 60, bottom: 70 }, wide: { top: 30, bottom: 14 }, left: { top: 30, bottom: 14 } };

/** Room a standing character needs around its feet. */
const BODY = { side: 22, up: 58, down: 10 };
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
  // side roads may run off the edge
  for (const p of l.path) if (p.y < lastSpot && p.x > 0 && p.x < WORLD_W - 34) add(toView(o, p), 18, 40, 14);
  const castle = CASTLES[l.castle];
  add(toView(o, l.gate), castle.half, castle.up, 12);
  if (o === 'left') x0 = Math.min(x0, 32); else if (o === 'wide') x1 = Math.max(x1, WORLD_H - 32); // land beyond a castle that stands further in
  return { x0, y0, x1, y1 };
}

export function fitCamera(l: Layout, cssW: number, cssH: number): Camera {
  const fit = (o: Orientation) => {
    const b = bounds(l, o), ins = INSETS[o];
    const s = Math.min(cssW / (b.x1 - b.x0), (cssH - ins.top - ins.bottom) / (b.y1 - b.y0));
    return { o, b, ins, s };
  };
  const tall = fit('tall'), wide = fit(l.left ? 'left' : 'wide');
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

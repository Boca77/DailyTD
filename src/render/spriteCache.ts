import type { PixelCanvas } from '../art/pixel';

export type Img = HTMLCanvasElement;

/** Turn a PixelCanvas into a drawable canvas (and its mirrored copy). */
export function toImage(pc: PixelCanvas): Img {
  const c = document.createElement('canvas');
  c.width = pc.w;
  c.height = pc.h;
  const ctx = c.getContext('2d')!;
  ctx.putImageData(new ImageData(pc.toRGBA() as Uint8ClampedArray<ArrayBuffer>, pc.w, pc.h), 0, 0);
  return c;
}

export type Anim = { frames: Img[]; flipped: Img[]; frameMs: number; anchorY: number; w: number; h: number };

export function buildAnim(draw: (f: number) => PixelCanvas, frames: number, frameMs: number, anchorY?: number): Anim {
  const pcs = Array.from({ length: frames }, (_, f) => draw(f));
  return {
    frames: pcs.map(toImage),
    flipped: pcs.map((p) => toImage(p.flipped())),
    frameMs,
    anchorY: anchorY ?? pcs[0].h - 1,
    w: pcs[0].w,
    h: pcs[0].h,
  };
}

export function frameAt(anim: Anim, t: number, offset = 0): number {
  return Math.floor((t + offset) / anim.frameMs) % anim.frames.length;
}

/** Draw anim with its anchor (bottom centre) at (x, y). */
export function drawAnim(ctx: CanvasRenderingContext2D, anim: Anim, t: number, x: number, y: number, flip = false, offset = 0): void {
  const f = frameAt(anim, t, offset);
  const img = flip ? anim.flipped[f] : anim.frames[f];
  ctx.drawImage(img, Math.round(x - anim.w / 2), Math.round(y - anim.anchorY));
}

/** Crisp pixel ellipse (for shadows), drawn as horizontal runs. */
export function pixelEllipse(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, color: string): void {
  ctx.fillStyle = color;
  for (let y = -Math.floor(ry); y <= Math.floor(ry); y++) {
    const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))));
    if (w > 0) ctx.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2, 1);
  }
}

import type { Light, LitCanvas, PixelCanvas } from '../art/pixel';

export type Img = HTMLCanvasElement;

export function toImage(pc: PixelCanvas): Img {
  const c = document.createElement('canvas');
  c.width = pc.w;
  c.height = pc.h;
  c.getContext('2d')!.putImageData(new ImageData(pc.toRGBA() as Uint8ClampedArray<ArrayBuffer>, pc.w, pc.h), 0, 0);
  return c;
}

/** One frame: colour image, glow-only image (for night) and the lights it casts. */
export type Frame = { img: Img; glow: Img | null; lights: Light[] };

function frameOf(pc: LitCanvas): Frame {
  const hasGlow = pc.emissive.data.some((c) => c !== null);
  return { img: toImage(pc), glow: hasGlow ? toImage(pc.emissive) : null, lights: pc.lights };
}

function mirrored(img: Img): Img {
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d')!;
  g.setTransform(-1, 0, 0, 1, img.width, 0);
  g.drawImage(img, 0, 0);
  return c;
}

/**
 * A sprite whose frames are painted only when needed. The first frame is painted the moment
 * it is asked for; until `warm` has filled in the others it stands in for them.
 */
export class Anim {
  private made: (Frame | undefined)[] = [];
  private turned: (Frame | undefined)[] = [];
  private asked = false;
  constructor(private paint: (f: number) => LitCanvas, readonly count: number, readonly frameMs: number, private ground?: number) {
    waiting.push(this);
  }
  get w(): number { return this.frame(0).img.width; }
  get h(): number { return this.frame(0).img.height; }
  /** y of the ground point inside the frame */
  get anchorY(): number { return this.ground ?? this.h - 1; }
  frame(f: number, flip = false): Frame {
    if (!this.asked) { // seen on screen: finish this one before the rest
      this.asked = true;
      const at = waiting.indexOf(this);
      if (at > 0) { waiting.splice(at, 1); waiting.unshift(this); }
    }
    const k = this.made[f] ? f : 0, fr = (this.made[k] ??= frameOf(this.paint(k)));
    if (!flip) return fr;
    return (this.turned[k] ??= { img: mirrored(fr.img), glow: fr.glow && mirrored(fr.glow), lights: fr.lights.map((l) => ({ ...l, x: fr.img.width - 1 - l.x })) });
  }
  /** Paint one missing frame; false once there are none left. */
  fill(): boolean {
    for (let f = 0; f < this.count; f++) if (!this.made[f]) { this.made[f] = frameOf(this.paint(f)); return true; }
    return false;
  }
  /** Give the picture memory back; the sprite must not be drawn again. */
  dispose(): void {
    const at = waiting.indexOf(this);
    if (at >= 0) waiting.splice(at, 1);
    for (const f of [...this.made, ...this.turned]) for (const img of [f?.img, f?.glow]) if (img instanceof HTMLCanvasElement) { img.width = 0; img.height = 0; }
    this.made = []; this.turned = [];
  }
}

/** Sprites with frames still to paint, most urgent first. */
const waiting: Anim[] = [];
/** Paint missing frames for about `ms` milliseconds. Called between screen updates. */
export function warm(ms: number): void {
  const end = performance.now() + ms;
  while (waiting.length && performance.now() < end) if (!waiting[0].fill()) waiting.shift();
}

/** The same image turned to `n` headings (0 = pointing right, clockwise on screen). */
export function rotations(pc: PixelCanvas, n: number): Img[] {
  const size = Math.ceil(Math.hypot(pc.w, pc.h)) + 1, src = pc.toRGBA();
  return Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2, cos = Math.cos(a), sin = Math.sin(a);
    const id = new ImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - size / 2, dy = y + 0.5 - size / 2;
      const sx = Math.floor(dx * cos + dy * sin + pc.w / 2), sy = Math.floor(-dx * sin + dy * cos + pc.h / 2);
      if (sx < 0 || sy < 0 || sx >= pc.w || sy >= pc.h) continue;
      const i = (sy * pc.w + sx) * 4, o = (y * size + x) * 4;
      for (let c = 0; c < 4; c++) id.data[o + c] = src[i + c];
    }
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    cv.getContext('2d')!.putImageData(id, 0, 0);
    return cv;
  });
}

/** Collects glowing pixels and lights during a frame so the lighting pass can redraw them. */
export type GlowQueue = { img: Img; x: number; y: number }[];
export type LightQueue = { x: number; y: number; r: number; color: string }[];

export function drawAnim(
  ctx: CanvasRenderingContext2D, anim: Anim, t: number, x: number, y: number,
  flip = false, offset = 0, glows?: GlowQueue, lights?: LightQueue,
): void {
  // rounding can leave t a hair below zero, which must not turn into frame -1
  const f = Math.floor(Math.max(0, t + offset) / anim.frameMs) % anim.count;
  const fr = anim.frame(f, flip);
  const dx = Math.round(x - fr.img.width / 2), dy = Math.round(y - anim.anchorY);
  ctx.drawImage(fr.img, dx, dy);
  if (glows && fr.glow) glows.push({ img: fr.glow, x: dx, y: dy });
  if (lights) for (const l of fr.lights) lights.push({ x: dx + l.x, y: dy + l.y, r: l.r, color: l.color });
}

/** Crisp pixel ellipse (for shadows), drawn as horizontal runs. */
export function pixelEllipse(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, color: string): void {
  ctx.fillStyle = color;
  for (let y = -Math.floor(ry); y <= Math.floor(ry); y++) {
    const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))));
    if (w > 0) ctx.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2, 1);
  }
}

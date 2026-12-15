// Tiny pixel-art drawing kit. Sprites are drawn in code at 1x and scaled up
// with nearest-neighbour by the renderer, so they stay crisp at any size.

export type Color = string | null;

/** Three or more tones ordered light -> dark. */
export type Ramp = readonly string[];

export class PixelCanvas {
  readonly w: number;
  readonly h: number;
  data: Color[];

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Array(w * h).fill(null);
  }

  set(x: number, y: number, c: Color): void {
    x = Math.floor(x);
    y = Math.floor(y);
    if (c === null || x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.data[y * this.w + x] = c;
  }

  clear(x: number, y: number): void {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.data[y * this.w + x] = null;
  }

  get(x: number, y: number): Color {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.data[y * this.w + x];
  }

  /** Recolour only pixels that are already filled. */
  tint(x: number, y: number, c: string): void {
    if (this.get(x, y) !== null) this.set(x, y, c);
  }

  rect(x: number, y: number, w: number, h: number, c: Color): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }

  line(x0: number, y0: number, x1: number, y1: number, c: Color): void {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
    const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  /** Filled ellipse. (cx, cy) may be fractional; pixel centres are tested. */
  ellipse(cx: number, cy: number, rx: number, ry: number, c: Color | ((nx: number, ny: number) => Color)): void {
    const x0 = Math.floor(cx - rx), x1 = Math.ceil(cx + rx);
    const y0 = Math.floor(cy - ry), y1 = Math.ceil(cy + ry);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny <= 1) this.set(x, y, typeof c === 'function' ? c(nx, ny) : c);
      }
    }
  }

  /** Sphere-lit ellipse, light from the top-left. ramp: light -> dark. */
  ball(cx: number, cy: number, rx: number, ry: number, ramp: Ramp): void {
    this.ellipse(cx, cy, rx, ry, (nx, ny) => sphereShade(nx, ny, ramp));
  }

  /** Filled polygon (even-odd scanline). */
  poly(pts: [number, number][], c: Color | ((x: number, y: number) => Color)): void {
    let minY = Infinity, maxY = -Infinity;
    for (const [, y] of pts) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      const sy = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i];
        const [bx, by] = pts[(i + 1) % pts.length];
        if ((ay <= sy && by > sy) || (by <= sy && ay > sy)) {
          xs.push(ax + ((sy - ay) / (by - ay)) * (bx - ax));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.ceil(xs[k] - 0.5); x < Math.ceil(xs[k + 1] - 0.5); x++) {
          this.set(x, y, typeof c === 'function' ? c(x, y) : c);
        }
      }
    }
  }

  /**
   * Upright cylinder (tower body) with elliptical top and bottom caps,
   * shaded in vertical bands so it reads as round.
   */
  cylinder(cx: number, rx: number, yTop: number, yBot: number, ry: number, ramp: Ramp): void {
    const shade = (x: number) => cylShade((x + 0.5 - cx) / rx, ramp);
    for (let x = Math.floor(cx - rx); x < Math.ceil(cx + rx); x++) {
      const nx = (x + 0.5 - cx) / rx;
      if (Math.abs(nx) > 1) continue;
      const cap = ry * Math.sqrt(1 - nx * nx);
      for (let y = Math.floor(yTop - cap); y < yBot + cap; y++) this.set(x, y, shade(x));
    }
  }

  /** Draw a 1px outline around all filled pixels (4-neighbour). */
  outline(c: string, opts: { diagonal?: boolean } = {}): void {
    const src = this.data.slice();
    const filled = (x: number, y: number) =>
      x >= 0 && y >= 0 && x < this.w && y < this.h && src[y * this.w + x] !== null;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (src[y * this.w + x] !== null) continue;
        let n = filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1);
        if (!n && opts.diagonal) {
          n = filled(x - 1, y - 1) || filled(x + 1, y - 1) || filled(x - 1, y + 1) || filled(x + 1, y + 1);
        }
        if (n) this.data[y * this.w + x] = c;
      }
    }
  }

  /** Draw another canvas on top of this one. */
  paste(src: PixelCanvas, dx: number, dy: number, flip = false): void {
    for (let y = 0; y < src.h; y++) {
      for (let x = 0; x < src.w; x++) {
        const c = src.get(flip ? src.w - 1 - x : x, y);
        if (c !== null) this.set(dx + x, dy + y, c);
      }
    }
  }

  flipped(): PixelCanvas {
    const out = new PixelCanvas(this.w, this.h);
    out.paste(this, 0, 0, true);
    return out;
  }

  /** RGBA bytes, for ImageData or PNG export. */
  toRGBA(): Uint8ClampedArray {
    const out = new Uint8ClampedArray(this.w * this.h * 4);
    for (let i = 0; i < this.data.length; i++) {
      const c = this.data[i];
      if (!c) continue;
      const [r, g, b, a] = hexToRgba(c);
      out[i * 4] = r; out[i * 4 + 1] = g; out[i * 4 + 2] = b; out[i * 4 + 3] = a;
    }
    return out;
  }
}

export function sphereShade(nx: number, ny: number, ramp: Ramp): string {
  // light comes from the upper left
  const d = nx * 0.62 + ny * 0.78;
  const r = Math.sqrt(nx * nx + ny * ny);
  const n = ramp.length;
  if (n >= 4 && d < -0.45 && r < 0.75) return ramp[0];
  if (d < -0.05) return ramp[n >= 4 ? 1 : 0];
  if (d < 0.55) return ramp[n >= 4 ? 2 : 1];
  return ramp[n - 1];
}

export function cylShade(nx: number, ramp: Ramp): string {
  const n = ramp.length;
  if (n >= 4) {
    if (nx < -0.55) return ramp[1];
    if (nx < -0.2) return ramp[0];
    if (nx < 0.45) return ramp[1];
    if (nx < 0.8) return ramp[2];
    return ramp[3];
  }
  if (nx < -0.3) return ramp[0];
  if (nx < 0.5) return ramp[1];
  return ramp[2];
}

const rgbaCache = new Map<string, [number, number, number, number]>();
export function hexToRgba(hex: string): [number, number, number, number] {
  let v = rgbaCache.get(hex);
  if (v) return v;
  const h = hex.replace('#', '');
  v = [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
    h.length >= 8 ? parseInt(h.slice(6, 8), 16) : 255,
  ];
  rgbaCache.set(hex, v);
  return v;
}

/** Small deterministic PRNG so textures are stable between runs. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

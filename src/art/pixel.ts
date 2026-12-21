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
    let last: Color = null, r = 0, g = 0, b = 0, a = 0;
    for (let i = 0; i < this.data.length; i++) {
      const c = this.data[i];
      if (!c) continue;
      if (c !== last) { [r, g, b, a] = hexToRgba(c); last = c; } // neighbours often share a colour
      const o = i * 4;
      out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = a;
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

// ------------------------------------------------------------------ v2 helpers

/**
 * Blue-noise threshold tile, values in [0, 1): evenly spread but without a visible
 * grid, so blended tones look like hand-placed grain instead of a printed pattern.
 */
const GRAIN = 32;
const grainTile = (() => {
  const n = GRAIN * GRAIN, energy = new Float32Array(n), out = new Float32Array(n);
  let a = 9;
  for (let i = 0; i < n; i++) { a = (a * 16807) % 2147483647; energy[i] = (a / 2147483647) * 0.01; }
  const R = 5, kernel: [number, number, number][] = [];
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) kernel.push([x, y, Math.exp(-(x * x + y * y) / 3.6)]);
  for (let rank = 0; rank < n; rank++) {
    // the emptiest pixel gets the next threshold
    let best = 0, low = Infinity;
    for (let i = 0; i < n; i++) if (energy[i] < low) { low = energy[i]; best = i; }
    out[best] = rank / n;
    const bx = best % GRAIN, by = Math.floor(best / GRAIN);
    for (const [x, y, w] of kernel) energy[((by + y + GRAIN) % GRAIN) * GRAIN + ((bx + x + GRAIN) % GRAIN)] += w;
    energy[best] = Infinity;
  }
  return out;
})();
export function grain(x: number, y: number): number {
  return grainTile[(y & (GRAIN - 1)) * GRAIN + (x & (GRAIN - 1))];
}

/**
 * Pick a tone from a ramp (light -> dark) for a continuous value t in [0, 1]
 * (0 = lightest), dithering between neighbouring tones.
 */
export function ditherPick(ramp: Ramp, t: number, x: number, y: number, strength = 1): string {
  const n = ramp.length;
  const v = Math.max(0, Math.min(1, t)) * (n - 1) + (grain(x, y) - 0.5) * strength;
  return ramp[Math.max(0, Math.min(n - 1, Math.round(v)))];
}

/** Seeded 2D value noise in [0, 1]. */
export function makeNoise(seed: number): (x: number, y: number) => number {
  const perm = new Uint8Array(512);
  const r = rng(seed);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const val = (ix: number, iy: number) => perm[(perm[ix & 255] + iy) & 511] / 255;
  const fade = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = fade(x - ix), fy = fade(y - iy);
    const a = val(ix, iy), b = val(ix + 1, iy), c = val(ix, iy + 1), d = val(ix + 1, iy + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

export function fbm(noise: (x: number, y: number) => number, x: number, y: number, octaves = 4): number {
  let sum = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < octaves; i++) { sum += noise(x * f, y * f) * amp; norm += amp; amp *= 0.5; f *= 2; }
  return sum / norm;
}

/** Deepest shadow: neutral, very slightly blue. */
export const INK = '#14171b';

/** Mix two hex colours (t = 0 -> a, 1 -> b). */
export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgba(a);
  const [r2, g2, b2] = hexToRgba(b);
  const h = (v: number) => Math.round(v).toString(16).padStart(2, '0');
  return `#${h(r1 + (r2 - r1) * t)}${h(g1 + (g2 - g1) * t)}${h(b1 + (b2 - b1) * t)}`;
}

/** Darken toward the cool near-black that all shadows in the game fall into. */
export function shadeOf(c: string, t = 0.5): string {
  return mix(c, INK, t);
}

/**
 * Selective outline: each empty pixel next to the sprite takes a darker,
 * cooler version of the neighbouring colour instead of flat black.
 */
export function selectiveOutline(pc: PixelCanvas, amount = 0.62, skipTop = false): void {
  const src = pc.data.slice();
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < pc.w && y < pc.h ? src[y * pc.w + x] : null);
  for (let y = 0; y < pc.h; y++) {
    for (let x = 0; x < pc.w; x++) {
      if (src[y * pc.w + x] !== null) continue;
      const n = at(x, y - 1) ?? at(x - 1, y) ?? at(x + 1, y) ?? (skipTop ? null : at(x, y + 1));
      if (n) pc.data[y * pc.w + x] = shadeOf(n, amount);
    }
  }
}

/** A sprite plus the pixels that glow in the dark and the lights it casts. */
export type Light = { x: number; y: number; r: number; color: string };
export class LitCanvas extends PixelCanvas {
  emissive: PixelCanvas;
  lights: Light[] = [];
  constructor(w: number, h: number) {
    super(w, h);
    this.emissive = new PixelCanvas(w, h);
  }
  /** Set a pixel that stays bright at night. */
  glow(x: number, y: number, c: string): void {
    this.set(x, y, c);
    this.emissive.set(x, y, c);
  }
  /** A pixel that shows `day` in daylight and lights up as `night` after sunset. */
  nightGlow(x: number, y: number, day: string, night: string): void {
    this.set(x, y, day);
    this.emissive.set(x, y, night);
  }
  glowRect(x: number, y: number, w: number, h: number, c: string): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.glow(x + i, y + j, c);
  }
  light(x: number, y: number, r: number, color: string): void {
    this.lights.push({ x, y, r, color });
  }
  /** Mirror including emissive pixels and lights. */
  flippedLit(): LitCanvas {
    const out = new LitCanvas(this.w, this.h);
    out.paste(this, 0, 0, true);
    out.emissive.paste(this.emissive, 0, 0, true);
    out.lights = this.lights.map((l) => ({ ...l, x: this.w - 1 - l.x }));
    return out;
  }
}

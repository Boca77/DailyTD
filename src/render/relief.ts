// The lie of the land as seen on screen. Distances are measured on a flat map; the picture lifts every
// point of the ground by the height of the hills there, so the road climbs and dips.
import type { Pt } from '../game/layout';

/** A round hill, or a hollow when `h` is negative. In view px. */
export type Hill = Pt & { r: number; h: number };

const G = 4;

export class Relief {
  private readonly w: number;
  private readonly field: Float32Array;
  /** most the ground is raised anywhere */
  readonly top: number;

  constructor(hills: Hill[], readonly W: number, readonly H: number, groundTop: number, gate: Pt, castleHalf: number) {
    this.top = Math.ceil(Math.max(0, ...hills.map((q) => q.h)) * 1.4) + 4;
    this.w = Math.ceil(W / G) + 2;
    const rows = Math.ceil((H + this.top) / G) + 3;
    this.field = new Float32Array(this.w * rows);
    for (let j = 0; j < rows; j++) for (let k = 0; k < this.w; k++) {
      const x = k * G, y = j * G;
      let h = 0;
      for (const q of hills) h += q.h * Math.exp(-((x - q.x) ** 2 + (y - q.y) ** 2) / (q.r * q.r));
      // level at the horizon and around the castle
      const far = ease((y - groundTop - 6) / 60), castle = ease((Math.hypot((x - gate.x) / 1.5, y - gate.y + 20) - castleHalf * 0.55) / 60);
      this.field[j * this.w + k] = h * far * castle;
    }
  }

  /** Height of the ground at a point of the flat map (view px). */
  lift(x: number, y: number): number {
    const u = Math.max(0, Math.min(this.w - 1.001, x / G)), v = Math.max(0, Math.min(this.field.length / this.w - 1.001, y / G));
    const k = Math.floor(u), j = Math.floor(v), a = u - k, b = v - j, o = j * this.w + k, f = this.field;
    return (f[o] * (1 - a) + f[o + 1] * a) * (1 - b) + (f[o + this.w] * (1 - a) + f[o + this.w + 1] * a) * b;
  }

  /** For every screen pixel, the flat map's y that is seen there. */
  *seen(): Generator<void, Float32Array> {
    const { W, H } = this, out = new Float32Array(W * H);
    for (let x = 0; x < W; x++) {
      if (x % 160 === 159) yield;
      let from = -40, to = -40 - this.lift(x, 0), y = 0;
      for (let g = -39; y < H && g < H + this.top + 60; g++) {
        const s = g - this.lift(x, g);
        while (y < H && y <= s) { out[y * W + x] = from + ((g - from) * (y - to)) / Math.max(0.001, s - to); y++; }
        from = g; to = Math.max(to, s);
      }
    }
    return out;
  }
}
const ease = (k: number) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };

// Short-lived sparks, smoke, embers and floating numbers, in view px.
type P = { x: number; y: number; vx: number; vy: number; g: number; age: number; life: number; size: number; colors: readonly string[]; fade: boolean };
/** A ring of pressure along the ground, or the bright path of a blade. */
type Sweep = { x: number; y: number; r: number; flat: number; from: number; span: number; age: number; life: number; colors: readonly string[] };
type Label = { x: number; y: number; text: string; age: number; color: string };

const MAX = 420;
const LABEL_MS = 850;

/** 3x5 digits for the "+5" and "-40" gold numbers. Each row is 3 bits. */
const FONT: Record<string, number[]> = {
  '0': [7, 5, 5, 5, 7], '1': [2, 6, 2, 2, 7], '2': [7, 1, 7, 4, 7], '3': [7, 1, 7, 1, 7], '4': [5, 5, 7, 1, 1],
  '5': [7, 4, 7, 1, 7], '6': [7, 4, 7, 5, 7], '7': [7, 1, 2, 2, 2], '8': [7, 5, 7, 5, 7], '9': [7, 5, 7, 1, 7], '+': [0, 2, 7, 2, 0], '-': [0, 0, 7, 0, 0],
};

export class Fx {
  /** ordinary particles, dimmed by the night */
  private dull: P[] = [];
  /** sparks and magic, drawn after the lighting so they shine */
  private bright: P[] = [];
  private labels: Label[] = [];
  private sweeps: Sweep[] = [];
  private shakeLeft = 0;
  private shakeAmp = 0;
  private readonly calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  clear(): void { this.dull = []; this.bright = []; this.labels = []; this.sweeps = []; this.shakeLeft = 0; }

  add(x: number, y: number, vx: number, vy: number, life: number, colors: readonly string[], o: { g?: number; size?: number; lit?: boolean; fade?: boolean } = {}): void {
    const list = o.lit ? this.bright : this.dull;
    if (list.length >= MAX) return;
    list.push({ x, y, vx, vy, g: o.g ?? 0, age: 0, life, size: o.size ?? 1, colors, fade: o.fade ?? false });
  }

  burst(x: number, y: number, n: number, speed: number, life: number, colors: readonly string[], o: { g?: number; size?: number; lit?: boolean; fade?: boolean; up?: number; flat?: number } = {}): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.65);
      this.add(x, y, Math.cos(a) * v, Math.sin(a) * v * (o.flat ?? 1) - (o.up ?? 0), life * (0.6 + Math.random() * 0.4), colors, o);
    }
  }

  label(x: number, y: number, text: string, color: string): void { this.labels.push({ x, y, text, age: 0, color }); }

  /** Ring that runs outwards to radius `r`. */
  wave(x: number, y: number, r: number, life: number, colors: readonly string[], flat = 0.55): void { this.sweeps.push({ x, y, r, flat, from: 0, span: Math.PI * 2, age: 0, life, colors }); }
  /** Cut of a blade in front of a point, towards `way` (-1 left, 1 right). */
  slash(x: number, y: number, r: number, way: number, life: number, colors: readonly string[]): void { this.sweeps.push({ x, y, r, flat: 0.9, from: way > 0 ? -1.9 : Math.PI + 1.9, span: way * 2.9, age: 0, life, colors }); }

  shake(amp: number, ms: number): void {
    if (this.calm) return;
    if (this.shakeLeft > 0 && amp < this.shakeAmp) return;
    this.shakeAmp = amp; this.shakeLeft = Math.max(this.shakeLeft, ms);
  }
  offset(): [number, number] {
    if (this.shakeLeft <= 0) return [0, 0];
    const k = Math.min(1, this.shakeLeft / 200) * this.shakeAmp;
    return [Math.round((Math.random() * 2 - 1) * k), Math.round((Math.random() * 2 - 1) * k)];
  }

  update(dt: number): void {
    this.shakeLeft -= dt;
    const s = dt / 1000;
    const step = (list: P[]) => {
      let n = 0;
      for (const p of list) {
        p.age += dt;
        if (p.age >= p.life) continue;
        p.vy += p.g * s; p.x += p.vx * s; p.y += p.vy * s;
        list[n++] = p;
      }
      list.length = n;
    };
    step(this.dull); step(this.bright);
    for (const w of this.sweeps) w.age += dt;
    this.sweeps = this.sweeps.filter((w) => w.age < w.life);
    for (const l of this.labels) l.age += dt;
    this.labels = this.labels.filter((l) => l.age < LABEL_MS);
  }

  draw(c: CanvasRenderingContext2D, lit: boolean): void {
    for (const p of lit ? this.bright : this.dull) {
      const k = p.age / p.life;
      if (p.fade) c.globalAlpha = (1 - k) * 0.8;
      c.fillStyle = p.colors[Math.min(p.colors.length - 1, Math.floor(k * p.colors.length))];
      const s = p.size > 1 && k > 0.65 && !p.fade ? p.size - 1 : p.size;
      c.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
      if (p.fade) c.globalAlpha = 1;
    }
    if (!lit) return;
    for (const w of this.sweeps) {
      const k = w.age / w.life, whole = w.span > 6, n = Math.round(w.r * Math.abs(w.span) * 1.1);
      c.fillStyle = w.colors[Math.min(w.colors.length - 1, Math.floor(k * w.colors.length))];
      c.globalAlpha = whole ? 0.85 * (1 - k) : 1 - k * k;
      for (let i = 0; i < n; i++) {
        const q = i / n;
        if (!whole && (q > k * 2.4 || q < k * 1.5 - 0.5)) continue; // the cut travels
        const a = w.from + w.span * q, r = whole ? w.r * (1 - (1 - k) ** 2) : w.r, thick = whole ? 1 : q > k * 2.4 - 0.5 ? 2 : 1;
        c.fillRect(Math.round(w.x + Math.cos(a) * r), Math.round(w.y + Math.sin(a) * r * w.flat), thick, thick);
      }
      c.globalAlpha = 1;
    }
    for (const l of this.labels) {
      const k = l.age / LABEL_MS;
      c.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      const x0 = Math.round(l.x - l.text.length * 2), y0 = Math.round(l.y - 14 * (1 - (1 - k) ** 2));
      for (const pass of [0, 1]) [...l.text].forEach((ch, i) => FONT[ch]?.forEach((bits, row) => {
        for (let b = 0; b < 3; b++) if (bits & (4 >> b)) {
          if (pass) { c.fillStyle = l.color; c.fillRect(x0 + i * 4 + b, y0 + row, 1, 1); }
          else { c.fillStyle = '#14171b'; c.fillRect(x0 + i * 4 + b - 1, y0 + row - 1, 3, 3); }
        }
      }));
      c.globalAlpha = 1;
    }
  }
}

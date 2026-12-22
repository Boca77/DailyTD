// The player's weather over the scene: grey sky, rain, snow, fog, lightning. Drawn on top of
// whatever is there, so it can change without repainting the world. Never hides the road.
import { rng } from '../art/pixel';
import type { Mood } from './sky';
import type { Weather } from '../weather/weather';
import type { Img } from './spriteCache';

type Drop = { x: number; y: number; v: number; ground: number };
type Splash = { x: number; y: number; age: number };

const SLANT = 0.22;

export class WeatherLayer {
  kind: Weather = 'clear';
  private drops: Drop[] = [];
  private splashes: Splash[] = [];
  private flash = 0;
  private wait = 6000;
  private drift = 0;
  private fog: Img | null = null;
  private readonly calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  get overcast(): boolean { return this.kind !== 'clear'; }
  private get wet(): boolean { return this.kind === 'rain' || this.kind === 'storm'; }

  /** Moves everything on; true at the moment of a thunderclap. */
  update(dt: number, W: number, H: number, groundTop: number): boolean {
    if (this.kind === 'clear') { this.drops = []; this.splashes = []; return false; }
    this.drift += dt;
    const falls = this.wet || this.kind === 'snow';
    const want = !falls ? 0 : Math.round(Math.min(380, (W * H) / (this.kind === 'storm' ? 700 : this.wet ? 1000 : 800)));
    const fresh = (y: number): Drop => ({ x: Math.random() * (W + H * SLANT), y, v: this.wet ? 0.42 + Math.random() * 0.2 : 0.014 + Math.random() * 0.016, ground: groundTop + Math.random() * (H - groundTop) });
    while (this.drops.length < want) this.drops.push(fresh(Math.random() * H));
    this.drops.length = want;
    this.drops.forEach((d, i) => {
      d.y += d.v * dt;
      d.x -= this.wet ? d.v * SLANT * dt : (0.006 - Math.sin(this.drift / 900 + i) * 0.008) * dt;
      if (d.y < (this.wet ? d.ground : H)) return;
      if (this.wet && this.splashes.length < 70) this.splashes.push({ x: d.x, y: d.y, age: 0 });
      this.drops[i] = fresh(-8);
    });
    for (const s of this.splashes) s.age += dt;
    this.splashes = this.splashes.filter((s) => s.age < 190);
    this.flash = Math.max(0, this.flash - dt);
    if (this.kind !== 'storm') return false;
    this.wait -= dt;
    if (this.wait > 0) return false;
    this.wait = 11000 + Math.random() * 14000;
    this.flash = 420;
    return true;
  }

  /** Greys the sky and its clouds; call before the ground is drawn. */
  drawSky(c: CanvasRenderingContext2D, W: number, h: number, mood: Mood): void {
    if (this.kind === 'clear') return;
    const deep = this.kind === 'storm' ? 0.84 : this.wet ? 0.78 : this.kind === 'cloudy' ? 0.62 : 0.76;
    c.fillStyle = mood === 'night' ? `rgba(24,30,42,${deep})` : mood === 'dusk' ? `rgba(120,104,106,${deep * 0.8})` : this.kind === 'storm' ? `rgba(92,99,106,${deep})` : `rgba(152,158,160,${deep})`;
    c.fillRect(0, 0, W, h);
  }

  /** Dims the light, then lets it rain, snow or drift. */
  drawFront(c: CanvasRenderingContext2D, W: number, H: number, groundTop: number, mood: Mood): void {
    if (this.kind === 'clear') return;
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = this.kind === 'storm' ? '#9fabb8' : this.wet ? '#b7c1c8' : this.kind === 'fog' ? '#d2d7d6' : '#cdd3d4';
    if (mood !== 'night') c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'source-over';
    if (this.kind === 'fog') this.drawFog(c, W, H, groundTop, mood);
    if (this.wet) {
      c.fillStyle = mood === 'night' ? 'rgba(150,176,206,0.34)' : 'rgba(216,228,236,0.42)';
      for (const d of this.drops) for (let k = 0; k < 3; k++) c.fillRect(Math.round(d.x + k * 0.8), Math.round(d.y - k * 3), 1, 3);
      for (const s of this.splashes) {
        const x = Math.round(s.x), y = Math.round(s.y), r = s.age < 90 ? 1 : 2;
        c.fillRect(x - r, y - r + 1, 1, 1); c.fillRect(x + r, y - r + 1, 1, 1);
        if (r === 1) c.fillRect(x, y, 1, 1);
      }
    } else if (this.kind === 'snow') {
      c.fillStyle = mood === 'night' ? 'rgba(170,188,214,0.8)' : 'rgba(244,247,246,0.92)';
      for (const d of this.drops) { const s = d.v > 0.021 ? 2 : 1; c.fillRect(Math.round(d.x), Math.round(d.y), s, s); }
    }
    if (this.flash > 0 && !this.calm) { // one soft swell of light, no flicker
      c.fillStyle = `rgba(206,220,240,${0.26 * (this.flash / 420) ** 2})`;
      c.fillRect(0, 0, W, H);
    }
  }

  private drawFog(c: CanvasRenderingContext2D, W: number, H: number, groundTop: number, mood: Mood): void {
    if (!this.fog || this.fog.width !== W * 2) this.fog = bank(W, mood);
    const veil = c.createLinearGradient(0, groundTop - 90, 0, groundTop + 10), col = mood === 'night' ? '74,88,112' : '202,208,206';
    veil.addColorStop(0, `rgba(${col},0)`);
    veil.addColorStop(1, `rgba(${col},0.2)`);
    c.fillStyle = veil;
    c.fillRect(0, groundTop - 90, W, H);
    // thick towards the horizon, thin where the fighting is
    for (let k = 0, y = groundTop - 62; y < H; k++, y += 74) {
      const x = ((this.drift / (90 + k * 26)) * (k % 2 ? 1 : -1)) % (W * 2), from = x > 0 ? x - W * 2 : x;
      c.globalAlpha = Math.max(0.3, 1 - k * 0.24);
      c.drawImage(this.fog, Math.round(from), y);
      c.drawImage(this.fog, Math.round(from + W * 2), y);
    }
    c.globalAlpha = 1;
  }
}

/** A bank of mist twice the view wide, so it can drift round for ever. */
function bank(W: number, mood: Mood): Img {
  const cv = document.createElement('canvas'), h = 84, r = rng(77);
  cv.width = W * 2; cv.height = h;
  const g = cv.getContext('2d')!, col = mood === 'night' ? '96,114,146' : mood === 'dusk' ? '226,196,180' : '214,220,218';
  for (let k = 0; k < W / 11; k++) {
    const x = r() * W * 2, y = h / 2 + (r() - 0.5) * 30, rx = 34 + r() * 60;
    for (const wrap of [0, -W * 2, W * 2]) {
      const grad = g.createRadialGradient(x + wrap, 0, 0, x + wrap, 0, rx);
      grad.addColorStop(0, `rgba(${col},0.15)`);
      grad.addColorStop(1, `rgba(${col},0)`);
      g.setTransform(1, 0, 0, 0.3, 0, y);
      g.fillStyle = grad;
      g.fillRect(x + wrap - rx, -rx, rx * 2, rx * 2);
    }
  }
  return cv;
}

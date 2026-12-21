// Sky, billowing clouds and the mountains on the horizon, painted once per layout.
import { fbm, makeNoise, mix, rng, bayer, hexToRgba } from '../art/pixel';
import { SKY } from '../art/palette';
import type { Img } from './spriteCache';

export type Mood = 'day' | 'dusk' | 'night';

/** Paint an image from a per-pixel colour function (null = transparent). */
function paint(w: number, h: number, colour: (x: number, y: number) => string | null): Img {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const id = new ImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = colour(x, y);
    if (!c) continue;
    const o = (y * w + x) * 4, [r, g, b] = hexToRgba(c);
    id.data[o] = r; id.data[o + 1] = g; id.data[o + 2] = b; id.data[o + 3] = 255;
  }
  cv.getContext('2d')!.putImageData(id, 0, 0);
  return cv;
}

export function paintSky(W: number, h: number, mood: Mood, seed: number): Img {
  const sky = SKY[mood];
  const noise = makeNoise(seed + 99), r = rng(seed + 4);
  const stars = new Map<number, string>();
  if (mood === 'night') for (let k = 0; k < W / 2; k++) stars.set(Math.floor(r() * h * 0.8) * W + Math.floor(r() * W), r() < 0.25 ? '#ffffff' : '#8fa0c8');
  const bx = Math.round(W * 0.68), by = Math.round(h * 0.34);

  // two mountain ranges and wooded foothills, each hazier the further away
  const haze = sky[sky.length - 1];
  const rock = mood === 'night' ? ['#46587e', '#2c3a5e', '#1e2846'] : mood === 'dusk' ? ['#d89a86', '#8a5f7c', '#5a4468'] : ['#c4cfd8', '#7f95ac', '#566e8c'];
  const wood = mood === 'night' ? ['#1e3040', '#16242f'] : mood === 'dusk' ? ['#6a5058', '#4c3e4e'] : ['#5f8468', '#456a58'];
  const line = (sd: number, base: number, amp: number, freq: number) => {
    const n = makeNoise(sd);
    return Array.from({ length: W }, (_, x) => {
      // sharp peaks: folded noise
      const v = 1 - Math.abs(fbm(n, x / freq, 0.5, 4) * 2 - 1) * 1.5;
      return base - Math.max(0, v) * amp;
    });
  };
  const reach = Math.min(h * 0.62, 70);
  const back = line(seed + 5, h - 8, reach, 62), front = line(seed + 6, h - 2, reach * 0.55, 38);
  const hills = (() => { const n = makeNoise(seed + 7); return Array.from({ length: W }, (_, x) => h - 7 - fbm(n, x / 34, 0.5, 2) * 12 - (Math.sin(x * 1.3) + Math.sin(x * 0.57)) * 0.9); })();
  const ridge = makeNoise(seed + 8);
  const mountain = (x: number, y: number, top: number, hz: number) => {
    // light falls from the left: spurs run down and to the right of every peak
    const spur = ridge((x - (y - top) * 0.7) / 7, 1) - ridge((x + (y - top) * 0.6) / 9, 5);
    const slope = spur + (bayer(x, y) - 0.5) * 0.2;
    const snow = y - top < 5 + ridge(x / 4, 9) * 7 && slope > -0.15;
    const c = snow && mood !== 'dusk' ? (slope > 0.05 ? '#f4f6f4' : '#b8c8dc') : rock[slope > 0.12 ? 0 : slope > -0.12 ? 1 : 2];
    return mix(mood === 'night' && snow ? '#6a7ca4' : c, haze, Math.min(0.9, Math.round((hz + ((y - top) / 60) * 0.5) * 12) / 12));
  };
  return paint(W, h, (x, y) => {
    if (y >= hills[x]) return mix(wood[(ridge(x / 3, y / 2) > 0.5 ? 0 : 1)], haze, 0.28);
    if (y >= front[x]) return mountain(x, y, front[x], 0.16);
    if (y >= back[x]) return mountain(x, y, back[x], 0.42);
    const d = Math.hypot(x - bx, y - by);
    if (mood === 'night') {
      if (d < 9) return Math.hypot(x - bx - 3, y - by + 2) < 2.2 || Math.hypot(x - bx + 3, y - by - 3) < 1.6 ? '#c8d4ec' : '#eef4ff';
      const s = stars.get(y * W + x);
      if (s && d > 12) return s;
    } else if (d < 8) return mood === 'dusk' ? '#fff0a0' : '#fffbe0';
    const t = y / h + (fbm(noise, x / 70, y / 18, 3) - 0.5) * 0.1 - (mood !== 'night' && d < 26 ? -(26 - d) * 0.012 : 0);
    const v = t * (sky.length - 1) + (bayer(x, y) - 0.5) * 0.5;
    return sky[Math.max(0, Math.min(sky.length - 1, Math.round(v)))];
  });
}

/** A cumulus cloud: a flat base with sunlit, billowing towers. */
export function paintCloud(r: () => number, mood: Mood): Img {
  const tones = mood === 'night' ? ['#4a5c84', '#3a4a70', '#2c3a5c', '#22304c'] : mood === 'dusk' ? ['#ffe8c0', '#fcc08c', '#e08c7c', '#a8687c'] : ['#fffaec', '#ece8e4', '#c4d0e0', '#94aece'];
  const w = 54 + Math.floor(r() * 70), h = Math.round(w * (0.34 + r() * 0.14));
  const puffs = Array.from({ length: Math.round(w / 7) }, () => {
    const u = r() * 2 - 1, rad = (1 - Math.abs(u) * 0.6) * h * (0.2 + r() * 0.14);
    return { x: w / 2 + u * (w / 2 - rad - 1), y: h - 3 - rad - r() * (1 - u * u) * (h - 2 * rad - 4), r: rad };
  });
  puffs.push({ x: w * 0.3, y: h - h * 0.22, r: h * 0.2 }, { x: w * 0.55, y: h - h * 0.24, r: h * 0.22 }, { x: w * 0.75, y: h - h * 0.2, r: h * 0.18 });
  puffs.sort((a, b) => a.y - b.y);
  const nz = makeNoise(Math.floor(r() * 1000));
  return paint(w, h, (x, y) => {
    let hit: string | null = null;
    if (y > h - 3) return null;
    for (const p of puffs) {
      const nx = (x + 0.5 - p.x) / p.r, ny = (y + 0.5 - p.y) / p.r;
      if (nx * nx + ny * ny > 0.9 + nz(x / 2.5, y / 2.5) * 0.25) continue;
      const t = 0.3 + nx * 0.22 + ny * 0.3 + (y / h - 0.4) * 0.5 + (bayer(x, y) - 0.5) * 0.12;
      hit = tones[Math.max(0, Math.min(3, Math.round(t * 3)))];
    }
    return hit;
  });
}

/** Soft blob that darkens the ground as a cloud passes over. */
export function paintCloudShadow(r: () => number): Img {
  const w = 130 + Math.floor(r() * 90), h = Math.round(w * 0.42);
  const nz = makeNoise(Math.floor(r() * 1000));
  return paint(w, h, (x, y) => {
    const nx = (x - w / 2) / (w / 2), ny = (y - h / 2) / (h / 2);
    const d = nx * nx + ny * ny + (nz(x / 16, y / 10) - 0.5) * 0.7;
    return d < 0.62 || (d < 0.74 && bayer(x, y) < 0.5) ? '#141c3c' : null;
  });
}

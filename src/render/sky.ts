// Sky, billowing clouds and the mountains on the horizon, painted once per layout.
import { fbm, makeNoise, mix, rng, grain, hexToRgba } from '../art/pixel';
import { SKY } from '../art/palette';
import type { Land } from '../art/lands';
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

/** Small shapes of far-off buildings: a keep, a chapel, a ruin, a mill, houses. `#` is its lit side, `o` its dark side, `r` roof. */
const FAR: Record<string, string[]> = {
  keep: ['..r......', '..rr.....', '.rrrr..r.', '.##oo.rrr', '.##oo.#oo', '.##oo.#oo', '###oo##oo', '##ooo##oo', '##ooo##oo', '##ooo##oo'],
  chapel: ['..r.....', '..r.....', '.rrr....', '.#oo....', '.#oorrrr', '.#oorrrr', '.#oo##oo', '.#oo##oo'],
  ruin: ['#..o..', '##.o..', '##oo..', '##oo..', '##oo..', '##oo.#', '##ooo#', '##ooo#'],
  houses: ['.......rrr..', '.rrr..rrrrr.', 'rrrrr.##ooo.', '##oo..##ooo.', '##oo........'],
  mill: ['#...#..', '.#.#...', '..rr...', '.#.#...', '#.#oo#.', '..#oo..', '..#oo..', '.##oo..'],
};

/** The sky, and apart from it the mountains and hills, so that clouds can pass between the two. */
export function paintSky(W: number, h: number, mood: Mood, seed: number, land: Land, gate = -999): { sky: Img; far: Img } {
  const sky = SKY[mood].map((c) => (mood === 'day' ? mix(c, ...land.sky) : c));
  const noise = makeNoise(seed + 99), r = rng(seed + 4);
  const stars = new Map<number, string>();
  if (mood === 'night') for (let k = 0; k < W / 2; k++) stars.set(Math.floor(r() * h * 0.8) * W + Math.floor(r() * W), r() < 0.25 ? '#ffffff' : '#8fa0c8');
  const bx = Math.round(W * 0.68), by = Math.round(h * 0.34);

  // two mountain ranges and wooded foothills, each hazier the further away
  const haze = sky[sky.length - 1];
  const rock = mood === 'night' ? ['#3c4c6c', '#28344e', '#1c2438'] : mood === 'dusk' ? ['#d89a86', '#8a5f7c', '#5a4468'] : ['#a9bccb', '#6f8fb0', '#446791'];
  const wood = mood === 'night' ? ['#1e3040', '#16242f'] : mood === 'dusk' ? ['#6a5058', '#4c3e4e'] : ['#5e6c44', '#3a4a40'];
  if (land.hills[1]) wood.forEach((c, i) => { wood[i] = mix(c, i ? mix(land.hills[0], '#14171b', 0.35) : land.hills[0], land.hills[1] * (mood === 'day' ? 1 : 0.4)); });
  const line = (sd: number, base: number, amp: number, freq: number) => {
    const n = makeNoise(sd);
    return Array.from({ length: W }, (_, x) => {
      // broad shoulders with rough crests: folded noise
      const v = 1 - Math.abs(fbm(n, x / freq, 0.5, 2) * 2 - 1) * 1.25;
      return base - Math.max(0.12, v) * amp + (n(x / 5, 7) - 0.5) * 6;
    });
  };
  const reach = Math.min(h * 0.74, 66 * land.site.peaks);
  const back = line(seed + 5, h - 8, reach, 74), front = line(seed + 6, h - 2, reach * 0.6, 46);
  const hills = (() => { const n = makeNoise(seed + 7); return Array.from({ length: W }, (_, x) => h - 7 - fbm(n, x / 34, 0.5, 2) * 12 - (Math.sin(x * 1.3) + Math.sin(x * 0.57)) * 0.9); })();
  const ridge = makeNoise(seed + 8);
  // rolling wooded country between the mountains and the field, in three depths
  const roll = [[31, 23, 20, 66], [32, 14, 16, 48]].map(([sd, base, amp, freq]) => { const n = makeNoise(seed + sd); return Array.from({ length: W }, (_, x) => h - base - fbm(n, x / freq, 0.5, 2) * amp + (n(x / 1.7, 9) - 0.5) * 2.4); });
  const mountain = (x: number, y: number, top: number, hz: number) => {
    // light falls from the left: spurs run down and to the right of every peak
    const spur = ridge((x - (y - top) * 0.7) / 7, 1) - ridge((x + (y - top) * 0.6) / 9, 5);
    const slope = spur + (ridge(x / 1.6 + 60, y / 1.4) - 0.5) * 0.55;
    const snow = y - top < (land.snow ? 16 : 3) + ridge(x / 4, 9) * (land.snow ? 14 : 5) && slope > 0;
    const c = snow && mood !== 'dusk' ? (slope > 0.12 ? '#d8d8cc' : '#a9bccb') : rock[slope > 0.12 ? 0 : slope > -0.12 ? 1 : 2];
    return mix(mood === 'night' && snow ? '#6a7ca4' : c, haze, Math.min(0.9, Math.round((hz + ((y - top) / 60) * 0.2) * 12) / 12));
  };
  // hedged fields on the far slopes, where people live
  const tilled = ['meadow', 'farmland', 'village'].includes(land.place) && !land.snow, crops = ['#a08c4a', '#6f7a3c', '#8a7a44', '#5b6b38'].map((c) => mix(c, mood === 'night' ? '#141c2c' : mood === 'dusk' ? '#7a4c50' : c, mood === 'day' ? 0 : 0.7));
  const far = paint(W, h, (x, y) => {
    if (y >= hills[x]) return mix(wood[(ridge(x / 1.8, y / 1.5) > 0.56 ? 0 : 1)], haze, 0.28);
    for (const [k, hz] of [[1, 0.5], [0, 0.68]]) if (y >= roll[k][x]) {
      const u = x + (y - roll[k][x]) * 1.4 + k * 31, v = y - roll[k][x] + ridge(x / 9, k) * 2, cell = Math.floor(u / 17) * 7.3 + Math.floor(v / 5) * 3.9;
      if (tilled && v > 2 && ridge(cell, 40 + k) > 0.4 && u % 17 > 1.2 && v % 5 > 1) return mix(crops[Math.floor(ridge(cell, 70) * 3.99)], haze, hz);
      const lit = y - roll[k][x] < 1.5 || ridge(x / 2.4 + k * 50, y / 1.6) > 0.62;
      return mix(wood[lit ? 0 : 1], haze, hz);
    }
    if (y >= front[x]) return mountain(x, y, front[x], 0.16);
    return y >= back[x] ? mountain(x, y, back[x], 0.42) : null;
  });
  const air = paint(W, h, (x, y) => {
    const d = Math.hypot(x - bx, y - by);
    if (mood === 'night') {
      if (d < 9) return Math.hypot(x - bx - 3, y - by + 2) < 2.2 || Math.hypot(x - bx + 3, y - by - 3) < 1.6 ? '#c8d4ec' : '#eef4ff';
      const s = stars.get(y * W + x);
      if (s && d > 12) return s;
    } else if (mood === 'dusk' && d < 8) return '#fbe6a0';
    const t = y / h + (fbm(noise, x / 40, y / 5, 2) - 0.5) * 0.09 - (mood === 'dusk' && d < 26 ? -(26 - d) * 0.012 : 0);
    const v = t * (sky.length - 1) + (grain(x, y) - 0.5) * 0.16; // broad flat bands, barely softened
    return sky[Math.max(0, Math.min(sky.length - 1, Math.round(v)))];
  });
  // one or two of them on the hills, never behind the castle
  const kinds = ({ meadow: ['chapel', 'houses', 'mill'], forest: ['ruin', 'keep'], farmland: ['mill', 'houses'], village: ['houses', 'chapel'], marsh: ['ruin'], pass: ['keep'], ruins: ['ruin', 'keep'], moor: ['keep', 'ruin'], camp: ['keep', 'houses'] } as const)[land.place], g = far.getContext('2d')!;
  for (let k = 0, q = 0; k < 30 && q < 1 + (W > 500 ? 1 : 0); k++) {
    const x = Math.round(12 + r() * (W - 30)), deep = q === 0 ? 1 : 0, art = FAR[kinds[(q + Math.floor(r() * 2)) % kinds.length]], y = Math.round(roll[deep][x + 4]) + 2, away = deep ? 0.36 : 0.58;
    if (Math.abs(x - gate) < 120) continue;
    q++;
    const wall = mood === 'night' ? ['#46506a', '#252d42'] : mood === 'dusk' ? ['#d89c78', '#6c4a56'] : ['#d6c6a4', '#74695e'], roof = land.snow ? '#dfe5e6' : mood === 'night' ? '#2a2c40' : mood === 'dusk' ? '#8a4640' : '#8c4636';
    art.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') { g.fillStyle = mix(c === 'r' ? roof : wall[c === '#' ? 0 : 1], haze, away); g.fillRect(x + i, y - art.length + j, 1, 1); } }));
    if (mood !== 'day') { g.fillStyle = '#ffc060'; g.fillRect(x + 2, y - 3, 1, 1); }
  }
  return { sky: air, far };
}

/** Low mist over wet ground: flat ragged streaks, twice as wide as they are shown. */
export function paintMist(W: number, mood: Mood, seed: number): Img {
  const nz = makeNoise(seed + 201), h = 26, L = W * 2, tone = mood === 'night' ? '#8294b4' : mood === 'dusk' ? '#e8b8a0' : '#dfe8e4';
  return paint(L, h, (x, y) => {
    const u = (x / L) * 6.283, fall = 1 - Math.abs(y / h - 0.5) * 2; // sampled on a circle, so that the ends meet
    return fbm(nz, 40 + Math.cos(u) * (L / 330), 40 + Math.sin(u) * (L / 330) + y / 7, 2) * 0.62 + nz(x / 19 < 1 || x > L - 19 ? 0 : x / 19, y / 1.5) * 0.18 + fall * 0.24 > 0.62 ? tone : null;
  });
}

/** A cumulus cloud: a flat base with sunlit, billowing towers. */
export function paintCloud(r: () => number, mood: Mood): Img {
  const tones = mood === 'night' ? ['#44526e', '#36425c', '#2a344c', '#202a40'] : mood === 'dusk' ? ['#f8dcae', '#e8b088', '#bc8078', '#866074'] : ['#f4edda', '#e2e2d6', '#b9cad0', '#8fb4ca'];
  const w = 64 + Math.floor(r() * 92), h = Math.round(w * (0.42 + r() * 0.16));
  const puffs = Array.from({ length: Math.round(w / 5.5) }, () => {
    const u = r() * 2 - 1, rad = (1 - Math.abs(u) * 0.6) * h * (0.15 + r() * 0.17);
    return { x: w / 2 + u * (w / 2 - rad - 1), y: h - 3 - rad - r() * (1 - u * u) * (h - 2 * rad - 4), r: rad };
  });
  puffs.push({ x: w * 0.3, y: h - h * 0.22, r: h * 0.2 }, { x: w * 0.55, y: h - h * 0.24, r: h * 0.22 }, { x: w * 0.75, y: h - h * 0.2, r: h * 0.18 });
  puffs.sort((a, b) => a.y - b.y);
  const nz = makeNoise(Math.floor(r() * 1000));
  return paint(w, h, (x, y) => {
    let hit: string | null = null;
    // the flat base frays into streaks of sky
    if (y > h - 3 - nz(x / 9, 50) * 4) return y < h - 2 && nz(x / 7, y * 3) > 0.66 ? tones[3] : null;
    for (const p of puffs) {
      const nx = (x + 0.5 - p.x) / p.r, ny = (y + 0.5 - p.y) / p.r;
      if (nx * nx + ny * ny > 0.9 + nz(x / 2.5, y / 2.5) * 0.25) continue;
      const t = 0.2 + nx * 0.2 + ny * 0.22 + (y / h - 0.35) * 0.62 + (x / w - 0.5) * 0.2 + (nz(x / 2.6 + 30, y / 2.2) - 0.5) * 0.36;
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
    return d < 0.62 || (d < 0.74 && grain(x, y) < 0.5) ? '#14171b' : null;
  });
}

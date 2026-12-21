// Paints the ground once per layout: textured grass with dappled light,
// a worn dirt road with ruts and pebbles, defender spots, contact shadows
// under trees, ponds, and small props (tufts, flowers, mushrooms).
import { bayer, fbm, hexToRgba, makeNoise, rng, type PixelCanvas, type Ramp } from '../art/pixel';
import { C } from '../art/palette';
import { flower, grassTuft, mushroom } from '../art/foliage';
import type { Pt } from '../game/layout';

type RGB = [number, number, number];
const rampRGB = (ramp: Ramp): RGB[] => ramp.map((c) => hexToRgba(c).slice(0, 3) as RGB);

export type Pond = Pt & { rx: number; ry: number };

export type TerrainInput = {
  W: number;
  H: number;
  seed: number;
  groundTop: number;
  road: Pt[]; // dense polyline
  roadHalf: number;
  spots: Pt[];
  gate: Pt;
  ponds: Pond[];
  /** flower meadows, thick with blossom */
  meadows: (Pt & { r: number })[];
  shadows: { x: number; y: number; rx: number; ry: number }[];
};

export function paintTerrain(inp: TerrainInput, dist: Float32Array): ImageData {
  const { W, H, seed, groundTop, roadHalf } = inp;
  const img = new ImageData(W, H);
  const data = img.data;
  const n1 = makeNoise(seed), n2 = makeNoise(seed + 11), n3 = makeNoise(seed + 23);
  const grass = rampRGB(C.grass), dirt = rampRGB(C.dirt), cobble = rampRGB(C.cobble), water = rampRGB(C.water);

  const put = (i: number, ramp: RGB[], t: number, x: number, y: number) => {
    const n = ramp.length;
    const v = Math.max(0, Math.min(1, t)) * (n - 1) + (bayer(x, y) - 0.5) * 0.4;
    const c = ramp[Math.max(0, Math.min(n - 1, Math.round(v)))];
    data[i * 4] = c[0]; data[i * 4 + 1] = c[1]; data[i * 4 + 2] = c[2]; data[i * 4 + 3] = 255;
  };

  // shadow mask
  const shade = new Float32Array(W * H);
  for (const s of inp.shadows) {
    for (let y = Math.floor(s.y - s.ry); y <= s.y + s.ry; y++) for (let x = Math.floor(s.x - s.rx); x <= s.x + s.rx; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const nx = (x + 0.5 - s.x) / s.rx, ny = (y + 0.5 - s.y) / s.ry;
      const d = nx * nx + ny * ny;
      if (d <= 1) shade[y * W + x] = Math.max(shade[y * W + x], d < 0.6 ? 0.28 : 0.16);
    }
  }

  for (let y = groundTop - 4; y < H; y++) {
    if (y < 0) continue;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const d = dist[i];
      const edgeNoise = (n3(x * 0.25, y * 0.25) - 0.5) * 4;
      const low = fbm(n1, x / 60, y / 60, 3);
      const patch = n2(x / 16 + 7, y / 11);
      // darker toward the left/right edges: deep forest floor
      const edge = Math.max(0, Math.abs(x - W / 2) / (W / 2) - 0.7) * 0.4;
      // hazy and bright toward the horizon
      const far = Math.max(0, 1 - (y - groundTop) / 50) * 0.12;
      const inPond = pondAt(inp.ponds, x, y, (n3(x * 0.16 + 31, y * 0.2) - 0.5) * 0.3);
      if (inPond < 1.28) {
        if (inPond < 1) {
          // deep in the middle, pale shallows, the far bank mirrored along the top
          let t = 0.62 - Math.max(0, inPond - 0.55) * 0.7 + (n3(x * 0.12, y * 0.5) - 0.5) * 0.2;
          if (inPond > 0.8 && pondAt(inp.ponds, x, y - 4, 0) > 1) t = 0.82;
          put(i, water, t, x, y);
        } else if (inPond < 1.13) put(i, dirt, 0.42 + (n3(x, y) - 0.5) * 0.3, x, y);
        else put(i, grass, 0.62 + (n3(x, y) - 0.5) * 0.2, x, y);
        continue;
      }
      if (d < roadHalf + edgeNoise) {
        let t = 0.3 + (low - 0.5) * 0.4 + (patch - 0.5) * 0.14 + shade[i];
        const rim = roadHalf + edgeNoise - d;
        if (rim < 2) t += 0.2; // worn edge
        const rut = Math.abs(d - roadHalf * 0.45);
        if (rut < 1.1 && n3(x * 0.4, y * 0.4) > 0.3) t += 0.14;
        // paving stones thin out with distance from the gate
        const paved = 1 - Math.hypot(x - inp.gate.x, y - inp.gate.y) / 105;
        const sx = x + (Math.floor(y / 5) % 2) * 4, joint = y % 5 === 4 || sx % 8 === 7;
        const slab = n1(Math.floor(sx / 8) * 3.7, Math.floor(y / 5) * 5.3);
        if (paved > 0 && slab < paved * 1.5 && rim > 1.5) put(i, cobble, 0.26 + slab * 0.16 + (joint ? 0.32 : y % 5 === 0 ? -0.08 : 0) + shade[i], x, y);
        else if (n1(x * 0.7 + 200, y * 0.9) > 0.83) put(i, cobble, t - 0.02, x, y);
        else put(i, dirt, t, x, y);
      } else {
        let t = 0.44 + (low - 0.5) * 0.5 + (patch > 0.62 ? -0.09 : patch < 0.3 ? 0.08 : 0) + edge + shade[i] - far;
        if (d < roadHalf + edgeNoise + 3) t += 0.16; // grass shadowed by the road bank
        const blade = n3(x * 0.9, y * 0.55);
        if (blade > 0.74) t -= 0.11; else if (blade < 0.22) t += 0.1;
        put(i, grass, t, x, y);
      }
    }
  }

  // defender spots: a ring of flat stones around trampled earth
  for (const s of inp.spots) {
    const rx = 15, ry = 7.5;
    for (let y = Math.floor(s.y - ry - 1); y <= s.y + ry + 2; y++) for (let x = Math.floor(s.x - rx - 1); x <= s.x + rx + 1; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const nx = (x + 0.5 - s.x) / rx, ny = (y + 0.5 - s.y) / ry;
      const r2 = nx * nx + ny * ny;
      const i = y * W + x;
      if (r2 <= 0.62) put(i, dirt, 0.3 + ny * 0.1 + (n3(x, y) - 0.5) * 0.2, x, y);
      else if (r2 <= 1) {
        const stone = Math.floor((Math.atan2(ny, nx) + Math.PI) / (Math.PI / 7)) % 2;
        put(i, cobble, (ny < 0 ? 0.15 : 0.35) + stone * 0.12 + (r2 > 0.9 ? 0.15 : 0), x, y);
      } else if (r2 <= 1.35 && ny > 0) put(i, grass, 0.75, x, y); // contact shadow below the ring
    }
  }

  // props stamped onto the ground
  const r = rng(seed + 5);
  const blit = (pc: PixelCanvas, x: number, y: number) => {
    const px = pc.toRGBA();
    for (let j = 0; j < pc.h; j++) for (let k = 0; k < pc.w; k++) {
      const s = (j * pc.w + k) * 4;
      if (!px[s + 3]) continue;
      const xx = x + k, yy = y + j;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const o = (yy * W + xx) * 4;
      data[o] = px[s]; data[o + 1] = px[s + 1]; data[o + 2] = px[s + 2];
    }
  };
  const tufts = Array.from({ length: 8 }, (_, i) => grassTuft(i + seed));
  const darkTufts = Array.from({ length: 4 }, (_, i) => grassTuft(i + seed + 50, C.leafPine));
  const flowers = Array.from({ length: 6 }, (_, i) => flower(i + seed));
  const shrooms = Array.from({ length: 3 }, (_, i) => mushroom(i + seed));
  const count = Math.round((W * (H - groundTop)) / 120);
  for (let k = 0; k < count; k++) {
    const x = Math.floor(r() * W), y = groundTop + 6 + Math.floor(r() * (H - groundTop - 6));
    const d = dist[y * W + x];
    if (inp.spots.some((s) => Math.abs(s.x - x - 3) < 20 && Math.abs(s.y - y - 3) < 13)) continue;
    if (d < roadHalf + 2 || pondAt(inp.ponds, x, y, 0) < 1.3) continue;
    const roll = r();
    const clump = fbm(n2, x / 50, y / 50, 2);
    if (roll < 0.8) blit((clump > 0.5 ? darkTufts : tufts)[Math.floor(r() * (clump > 0.5 ? darkTufts : tufts).length)], x, y);
    else if (roll < 0.92 && clump > 0.45) {
      // flowers come in small patches
      for (let f = 0; f < 3; f++) blit(flowers[Math.floor(r() * flowers.length)], x + Math.floor(r() * 10 - 5), y + Math.floor(r() * 6 - 3));
    } else if (roll > 0.99) blit(shrooms[Math.floor(r() * shrooms.length)], x, y);
  }
  for (const m of inp.meadows) {
    for (let k = 0; k < m.r * m.r * 0.05; k++) {
      const a = r() * Math.PI * 2, q = Math.sqrt(r()) * m.r;
      const x = Math.floor(m.x + Math.cos(a) * q), y = Math.floor(m.y + Math.sin(a) * q * 0.55);
      if (x < 0 || y < groundTop + 6 || x >= W || y >= H || dist[y * W + x] < roadHalf + 6 || inp.spots.some((s) => Math.abs(s.x - x - 3) < 20 && Math.abs(s.y - y - 3) < 13) || pondAt(inp.ponds, x, y, 0) < 1.3) continue;
      blit(flowers[(Math.floor(m.r) + (r() < 0.7 ? 0 : 1 + Math.floor(r() * 3))) % flowers.length], x, y);
    }
  }
  return img;
}

/** Squared elliptical distance to the nearest pond: below 1 is water. */
export function pondAt(ponds: Pond[], x: number, y: number, wobble: number): number {
  let best = 9;
  for (const p of ponds) {
    const nx = (x + 0.5 - p.x) / p.rx, ny = (y + 0.5 - p.y) / p.ry;
    best = Math.min(best, nx * nx + ny * ny + wobble);
  }
  return best;
}

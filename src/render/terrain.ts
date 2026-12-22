// Paints the ground once per layout: sunlit olive grass broken up by dark scrub,
// a track of sun-bleached rubble, defender spots, contact shadows under trees,
// ponds, and small props (tufts, flowers, mushrooms).
import { PixelCanvas, fbm, grain, hexToRgba, makeNoise, mix, rng, type Ramp } from '../art/pixel';
import { C } from '../art/palette';
import { cragTone, flower, grassTuft, leafMass, mushroom } from '../art/foliage';
import { cobbleStone, fern, longGrass } from '../art/homestead';
import type { Land } from '../art/lands';
import type { Pt } from '../game/layout';
import type { Relief } from './relief';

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
  /** half the castle's width */
  castle: number;
  ponds: Pond[];
  /** for every pixel, the distance to the middle of the river on the level map */
  river: { dist: Float32Array; half: number } | null;
  /** special stretches of road, on the level map */
  zones: (Pt & { kind: 'bridge' | 'mud' | 'paved' | 'tar'; dx: number; dy: number; r: number })[];
  /** ploughed land */
  fields: { x: number; y: number; w: number; h: number }[];
  /** the spot beside the shrine */
  shrine: Pt | null;
  /** flower meadows, thick with blossom */
  meadows: (Pt & { r: number })[];
  shadows: Shadow[];
  /** level ground: no ledge may cut through these */
  flat: { x: number; y: number; w: number; h: number }[];
  /** trodden paths from doors to the road */
  paths: Pt[][];
  /** colour of the air in the distance */
  haze: string;
  land: Land;
  relief: Relief;
  /** for every pixel, the level map's y that is seen there */
  under: Float32Array;
};

/** A pool of shade, or with `dx`/`dy` a long one swept away from the sun. */
export type Shadow = { x: number; y: number; rx: number; ry: number; dx?: number; dy?: number };

/** How far things at a height on screen are lost in the air: 1 on the horizon, 0 up close. */
export const airAt = (y: number, groundTop: number, H: number): number => Math.max(0, 1 - (y - groundTop) / Math.max(70, (H - groundTop) * 0.42)) ** 1.5;

/** Paints the ground. Yields between strips so the page can breathe. */
export function* paintTerrain(inp: TerrainInput, dist: Float32Array): Generator<void, ImageData> {
  const { W, H, seed, groundTop, roadHalf, land } = inp;
  const img = new ImageData(W, H);
  const data = img.data;
  const n1 = makeNoise(seed), n2 = makeNoise(seed + 11), n3 = makeNoise(seed + 23);
  const grass = rampRGB(land.grass), dirt = rampRGB(land.dirt), cobble = rampRGB(C.cobble), water = rampRGB(land.water);
  const puddle = rampRGB(['#a3a698', '#7f8379', '#5f5f55', '#4a463e', '#3a352f', '#2b2724']), wood = rampRGB(C.wood), pitch = rampRGB(['#5a5a60', '#3a3a40', '#29292e', '#1e1e22', '#151518']), crop = rampRGB(land.snow ? land.grass : land.season === 'spring' ? ['#a3ae58', '#7e8f45', '#566a34', '#5a4836', '#40342b', '#2c2625'] : land.season === 'autumn' ? ['#c8a05c', '#a07c44', '#7c5f3a', '#5a4836', '#40342b', '#2c2625'] : ['#d8bc72', '#b8954a', '#94733a', '#6c5230', '#4a3a2a', '#302824']);
  /** water you can see the bed through */
  const shoal = water.map((c, i) => c.map((v, k) => v * 0.5 + dirt[Math.min(dirt.length - 1, i)][k] * 0.42) as RGB);
  /** below 1 is water, of a pond, the river or the bog; filled in once the level ground is known */
  const wet = new Float32Array(W * H).fill(9);
  const wetAt = (x: number, y: number, wobble: number): number => wet[Math.max(0, Math.min(H - 1, Math.floor(y))) * W + Math.max(0, Math.min(W - 1, Math.floor(x)))] + wobble;
  const bridges = inp.zones.filter((z) => z.kind === 'bridge'), patches = inp.zones.filter((z) => z.kind !== 'bridge');

  const put = (i: number, ramp: RGB[], t: number, x: number, y: number) => {
    const n = ramp.length;
    const v = Math.max(0, Math.min(1, t)) * (n - 1) + (grain(x, y) - 0.5) * 0.3;
    const c = ramp[Math.max(0, Math.min(n - 1, Math.round(v)))];
    data[i * 4] = c[0]; data[i * 4 + 1] = c[1]; data[i * 4 + 2] = c[2]; data[i * 4 + 3] = 255;
  };

  /** Rubble: loose stones with a lit upper left and dark gaps. Returns an offset in tone. */
  const rubble = (x: number, y: number): number => {
    const SW = 4.4, SH = 3, gj = Math.floor(y / SH);
    let d1 = 9, d2 = 9, bx = 0, by = 0, tone = 0;
    for (let j = gj - 1; j <= gj + 1; j++) {
      const lx = x / SW + (j & 1 ? 0.5 : 0), gi = Math.floor(lx);
      for (let i = gi - 1; i <= gi + 1; i++) {
        const cx = i + 0.5 + (n1(i * 5.3, j * 3.7) - 0.5) * 0.9, cy = j + 0.5 + (n2(i * 4.1, j * 6.3) - 0.5) * 0.9;
        const d = Math.hypot(lx - cx, y / SH - cy);
        if (d < d1) { d2 = d1; d1 = d; bx = lx - cx; by = y / SH - cy; tone = n3(i * 7.7, j * 2.9); } else if (d < d2) d2 = d;
      }
    }
    if (d2 - d1 < 0.14) return tone > 0.55 ? 0.34 : 0.12;
    return (tone - 0.5) * 0.44 + (bx + by) * 0.2;
  };

  // shadow mask
  const shade = new Float32Array(W * H);
  for (const s of inp.shadows) {
    const len = Math.hypot(s.dx ?? 0, s.dy ?? 0), steps = Math.ceil(len / 3);
    for (let k = 0; k <= steps; k++) {
      const cx = s.x + ((s.dx ?? 0) * k) / (steps || 1), cy = s.y + ((s.dy ?? 0) * k) / (steps || 1);
      for (let y = Math.max(0, Math.floor(cy - s.ry)); y <= Math.min(H - 1, cy + s.ry); y++) for (let x = Math.max(0, Math.floor(cx - s.rx)); x <= Math.min(W - 1, cx + s.rx); x++) {
        const nx = (x + 0.5 - cx) / s.rx, ny = (y + 0.5 - cy) / s.ry;
        const d = nx * nx + ny * ny + (n3(x * 0.5, y * 0.7) - 0.5) * 0.3;
        if (d <= 1) shade[y * W + x] = Math.max(shade[y * W + x], d < 0.7 ? 0.44 : 0.28);
      }
    }
  }

  yield;
  // --- relief: broad swells lit from the upper left, and ledges where the ground drops
  const G = 4, gw = Math.ceil(W / G) + 3, gh = Math.ceil(H / G) + 3;
  const broad = new Float32Array(gw * gh), bare = new Float32Array(gw * gh), soil = makeNoise(seed + 61);
  const swell = new Float32Array(gw * gh), step = new Float32Array(gw * gh), level = new Float32Array(gw * gh);
  const n4 = makeNoise(seed + 37), n5 = makeNoise(seed + 41);
  const flats = [...inp.flat, ...inp.spots.map((p) => ({ x: p.x - 20, y: p.y - 12, w: 40, h: 26 }))];
  for (let j = 0; j < gh; j++) for (let k = 0; k < gw; k++) {
    const x = k * G, y = j * G;
    broad[j * gw + k] = (fbm(n2, x / 150 + 3, y / 76, 2) - 0.5) * 0.42;
    bare[j * gw + k] = fbm(soil, x / 40 + 60, y / 20, 2) + (land.site.worn ?? 0) * (land.snow ? 0.02 : 0.08) - 0.7;
    swell[j * gw + k] = fbm(n4, x / 74, y / 48, 2);
    step[j * gw + k] = fbm(n5, x / 88, y / 40, 2);
    // ledges run out before they reach the road, a building or a defender
    const d = dist[Math.min(H - 1, y) * W + Math.min(W - 1, x)];
    let room = Math.min(d - roadHalf - 5, y - groundTop - 22);
    if (inp.river) room = Math.min(room, inp.river.dist[Math.min(H - 1, y) * W + Math.min(W - 1, x)] - inp.river.half - 10);
    for (const f of flats) room = Math.min(room, Math.max(f.x - x, x - f.x - f.w, f.y - y, y - f.y - f.h));
    level[j * gw + k] = Math.max(0, Math.min(1, room / 16));
  }
  const at = (f: Float32Array, x: number, y: number) => {
    const u = Math.max(0, x / G), v = Math.max(0, y / G), k = Math.floor(u), j = Math.floor(v), a = u - k, b = v - j, o = j * gw + k;
    return (f[o] * (1 - a) + f[o + 1] * a) * (1 - b) + (f[o + gw] * (1 - a) + f[o + gw + 1] * a) * b;
  };
  /** 0 on open grass, 1.. = px below the lip of a ledge, < 0 = just above the lip */
  const ledge = new Int8Array(W * H), drop = new Uint8Array(W * H);
  for (let x = 0; x < W; x++) {
    const ragged = (n3(x / 3.4, 4) - 0.5) * 0.02;
    let high = false;
    for (let y = Math.max(1, groundTop + 8); y < H - 1; y++) {
      const v = at(step, x, y) + ragged, up = ((v * 7) % 1 + 1) % 1 < 0.5 === Math.floor(v * 7) % 2 > 0;
      if (high && !up) {
        const tall = Math.round((15 + n3(x / 5, y / 9) * 5) * land.site.ledges * at(level, x, y));
        // only where the ground falls toward the viewer; a side-on edge would show as a sliver
        const across = Math.abs(at(step, x + 4, y) - at(step, x - 4, y)), down = Math.abs(at(step, x, y + 4) - at(step, x, y - 4));
        if (tall >= 6 && down > across * 0.8) {
          for (let q = -2; q < tall + 6 && y + q < H; q++) if (y + q > 0) { const o = (y + q) * W + x; if (!ledge[o] || q >= 0) { ledge[o] = q < 0 ? q : q + 1; drop[o] = tall; } }
        }
      }
      high = up;
    }
  }
  // drop fragments too narrow to read as a ledge
  const seen = new Uint8Array(W * H);
  for (let o = 0; o < W * H; o++) {
    if (!ledge[o] || seen[o]) continue;
    const part = [o];
    let x0 = W, x1 = 0;
    seen[o] = 1;
    for (let k = 0; k < part.length; k++) {
      const q = part[k], x = q % W;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      for (const m of [x > 0 ? q - 1 : -1, x < W - 1 ? q + 1 : -1, q - W, q + W]) if (m >= 0 && m < W * H && ledge[m] && !seen[m]) { seen[m] = 1; part.push(m); }
    }
    if (x1 - x0 < 34) for (const q of part) ledge[q] = 0;
  }
  yield;
  // a raised road rests on a rough stone bank, a sunken one runs in a cut
  const bank = new Int8Array(W * H), bankTall = new Uint8Array(W * H);
  for (let x = 0; x < W; x++) for (let y = Math.max(1, groundTop); y < H; y++) {
    const i = y * W + x, on = dist[i] < roadHalf, was = dist[i - W] < roadHalf;
    if (on === was) continue;
    const h = inp.relief.lift(x, inp.under[i]), jag = n3(x / 3.1, 9) * 3;
    const tall = Math.round(was ? Math.min(16, (h - 5) * 0.55) + jag - 1 : Math.min(9, (-h - 4) * 0.5) + jag - 1);
    if (tall < 3 || (inp.river && inp.river.dist[i] < inp.river.half + 9) || inp.spots.some((s) => Math.abs(s.x - x) < 17 && Math.abs(s.y - y) < 14)) continue;
    for (let q = 0; q < tall + (was ? 5 : 0); q++) { const o = was ? i + q * W : i - (q + 1) * W; if (o < 0 || o >= W * H) break; bank[o] = was ? q + 1 : -(q + 1); bankTall[o] = tall; ledge[o] = 0; }
  }
  const flow = makeNoise(seed + 53), mire = makeNoise(seed + 59);
  for (let y = Math.max(0, groundTop - 4); y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    let v = pondAt(inp.ponds, x, y, 0);
    if (inp.river) { const bed = inp.river.dist[i]; if (bed < 40) v = Math.min(v, (bed / (inp.river.half * (0.84 + 0.4 * flow(x / 30 + 9, y / 30)))) ** 2); } // now wide, now narrow
    if (land.site.wet) { const b = (fbm(mire, x / 34, y / 13, 2) - 0.6 + land.site.wet * 0.1) * at(level, x, y); if (b > 0) v = Math.min(v, 1.9 - b * 15); }
    wet[i] = v;
  }
  yield;
  // paths trodden from door to road: 2 = bare, 1 = its ragged edge
  const trail = new Uint8Array(W * H);
  for (const path of inp.paths) for (const p of path) {
    const q = 2.7 + soil(p.x / 9, p.y / 9) * 1.6;
    for (let y = Math.floor(p.y - q); y <= p.y + q; y++) for (let x = Math.floor(p.x - q * 1.5); x <= p.x + q * 1.5; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const e = Math.hypot((x - p.x) / 1.35, y - p.y) / q, i = y * W + x;
      if (e < 1) { trail[i] = Math.max(trail[i], e < 0.66 ? 2 : 1); ledge[i] = 0; }
    }
  }
  const crag = cragTone(seed + 3), rockRGB = rampRGB(C.crag), air = hexToRgba(inp.haze);

  for (let y = groundTop - 4; y < H; y++) {
    if (y < 0) continue;
    if (y % 24 === 0) yield;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const d = dist[i];
      // hillsides: bright where they face the sun in the upper left, dark on the lee and towards us
      const gy = inp.under[i], rise = (inp.relief.lift(x + 3, gy) - inp.relief.lift(x - 3, gy)) / 6, back = (inp.relief.lift(x, gy + 3) - inp.relief.lift(x, gy - 3)) / 6;
      const slope = Math.max(-0.24, Math.min(0.4, -rise * 0.8 - back * 0.6));
      const edgeNoise = (n3(x * 0.25, y * 0.25) - 0.5) * 4;
      const low = fbm(n1, x / 60, y / 60, 3);
      const patch = n2(x / 16 + 7, y / 11);
      // darker toward the left/right edges: deep forest floor
      const edge = Math.max(0, Math.abs(x - W / 2) / (W / 2) - 0.7) * 0.4;
      const near = Math.max(0, (y - H + 70) / 70) * 0.16; // the foreground falls into shade
      // --- a bridge: planks across, a beam along each edge
      if (bridges.length && d < roadHalf + 1.5) {
        const b = bridges.find((z) => Math.abs((x - z.x) * z.dx + (gy - z.y) * z.dy) < 23 && Math.hypot(x - z.x, gy - z.y) < 34);
        if (b) {
          const a = (x - b.x) * b.dx + (gy - b.y) * b.dy + 40, plank = Math.floor(a / 4.6), joint = a - plank * 4.6 < 1;
          if (d > roadHalf - 1.5) put(i, wood, 0.5, x, y);
          else put(i, wood, joint ? 0.92 : 0.26 + (n1(plank * 3.7, 2) - 0.5) * 0.4 + (n3(x * 0.4, y * 0.4) - 0.5) * 0.22 + shade[i] * 0.6 + (Math.abs(a - 40) > 21 ? 0.3 : 0), x, y);
          continue;
        }
      }
      const inPond = wetAt(x, y, (n3(x * 0.16 + 31, y * 0.2) - 0.5) * 0.3);
      if (inPond < 1.28) {
        const river = inp.river !== null && inp.river.dist[i] < 24;
        if (inPond < 1) {
          // deep in the middle, pale shallows, the far bank mirrored along the top
          let t = 0.62 - Math.max(0, inPond - 0.55) * 0.7 + (n3(x * 0.12, y * 0.5) - 0.5) * 0.2;
          if (wetAt(x, y - 4, 0) > 1) { put(i, dirt, 0.66 + (n3(x * 0.8, y) - 0.5) * 0.4, x, y); continue; } // the far bank drops to the water
          if (wetAt(x, y - 8, 0) > 1) t = 0.86;
          if (bridges.length && d < roadHalf + 9) t = 0.9; // under the bridge
          if (land.snow) t = 0.24 + (low - 0.5) * 0.3 + (n2(x / 13, y / 2.4) > 0.68 ? -0.2 : 0) + (Math.abs(n2(x / 15 + 60, y / 7) - 0.5) < 0.012 ? 0.34 : 0); // ice, swept snow, cracks
          else {
            if (wetAt(x - 3, y, 0) > 1) t += 0.14; // the bank on the sunny side throws its shade on the water
            if (river) { // threads of current, drawn out along the bed
              const across = Math.abs(inp.river!.dist[Math.min(W * H - 1, i + 3)] - inp.river!.dist[Math.max(0, i - 3)]) > 3;
              const thread = across ? flow(x / 2.1, y / 13) : flow(x / 13, y / 1.7);
              t += (thread - 0.5) * 0.34 - (thread > 0.8 && inPond < 0.7 ? 0.2 : 0);
            }
            if (inPond > 0.5 + (flow(x / 7, y / 5) - 0.5) * 0.5 && t < 0.8) { put(i, shoal, 0.42 + (inPond < 0.75 ? 0.16 : 0) + rubble(x * 0.8, y * 0.8) * 0.5 + (t - 0.5) * 0.5, x, y); continue; } // pebbles under the shallows
          }
          put(i, water, t, x, y);
        } else if (inPond < 1.12) put(i, dirt, wetAt(x + 3, y, 0) < 1 ? 0.78 : wetAt(x - 3, y, 0) < 1 ? 0.3 : 0.56, x, y); // one bank lit, the other in its own shade
        else put(i, grass, 0.66 + (n3(x, y) - 0.5) * 0.24, x, y);
        continue;
      }
      if (inPond < 2.5 && d > roadHalf + 3 && !land.snow) { // gravel bars and trampled mud along the water
        const bar = soil(x / 17, y / 11) + (n3(x * 0.5, y * 0.5) - 0.5) * 0.16, reach = 1.28 + Math.max(0, bar - (land.site.wet ? 0.34 : 0.48)) * 4.4;
        if (inPond < reach) { put(i, land.site.wet ? puddle : dirt, (land.site.wet ? 0.62 : 0.36) + (reach - inPond < 0.16 ? 0.22 : 0) + rubble(x * 1.15, y * 1.15) * 0.8 + shade[i] * 0.8, x, y); continue; }
      }
      if (d < roadHalf + edgeNoise) {
        const z = patches.find((q) => (1 - Math.hypot(x - q.x, gy - q.y) / q.r) + (n3(x * 0.13 + 7, y * 0.17) - 0.5) * 0.42 > (q.kind === 'paved' ? 0 : 0.14));
        if (z?.kind === 'paved') { // cut slabs laid along the road, some of them gone
          const a = (x - z.x) * z.dx + (gy - z.y) * z.dy + 200, c = (x - z.x) * -z.dy + (gy - z.y) * z.dx + 200, row = Math.floor(c / 6.2), u = a + (row & 1) * 6, col = Math.floor(u / 12), tone = n1(col * 5.1, row * 3.3);
          if (tone > 0.2) { const edge = c - row * 6.2 < 1 || u - col * 12 < 1; put(i, cobble, edge ? 0.72 : 0.08 + (tone - 0.5) * 0.3 + (c - row * 6.2 < 2 ? -0.06 : 0) + (n3(x * 0.5, y * 0.5) - 0.5) * 0.12 + shade[i], x, y); continue; }
        } else if (z?.kind === 'mud') {
          const pool = n2(x / 9 + 80, y / 4.5), rutted = Math.abs(d - roadHalf * 0.45) < 1.6;
          if (pool > 0.66) put(i, puddle, pool < 0.69 ? 0.86 : 0.5 - (n3(x * 0.12, y * 0.9) > 0.62 ? 0.3 : 0), x, y);
          else put(i, dirt, 0.74 + (n3(x * 0.35, y * 0.6) - 0.5) * 0.44 + (rutted ? 0.16 : 0) + (pool > 0.62 ? 0.14 : 0) + shade[i] * 0.5, x, y);
          continue;
        } else if (z?.kind === 'tar') {
          const sheen = n2(x / 8 + 20, y / 3.4);
          put(i, pitch, 0.56 + (n3(x * 0.4, y * 0.6) - 0.5) * 0.3 - (sheen > 0.7 ? 0.5 : sheen > 0.62 ? 0.2 : 0), x, y);
          continue;
        }
        const rim = roadHalf + edgeNoise - d;
        // paving gets paler and tighter towards the gate
        const paved = Math.max(0, 1 - Math.hypot(x - inp.gate.x, y - inp.gate.y) / 105);
        let t = 0.36 - paved * 0.08 + (low - 0.5) * 0.4 + (patch - 0.5) * 0.12 + slope * 0.8 + (paved > 0.6 ? 0 : shade[i]); // the castle's own shadow stops at its path
        const bare = n3(x / 9 + 40, y / 7); // trodden earth shows between the stones
        t += rubble(x, y) * (bare > 0.6 ? 0.35 : 1);
        if (rim < 2) t += 0.22; // worn edge
        const rut = Math.abs(d - roadHalf * 0.45);
        if (rut < 1.1 && n3(x * 0.4, y * 0.4) > 0.3) t += 0.1;
        const drift = land.snow && rim < 1.5 + n3(x / 7, y / 5) * 6.5 && n3(x / 3, y / 2.4) > 0.3; // snow blown in from the verge
        if (drift) put(i, grass, 0.26 + shade[i] + (rim < 2 ? 0.05 : 0.14), x, y); else put(i, dirt, t, x, y);
      } else {
        let t = 0.36 + (low - 0.5) * 0.75 + at(broad, x, y) + (patch > 0.6 ? -0.08 : patch < 0.32 ? 0.12 : 0) + edge + shade[i] + near + slope;
        t += Math.max(-0.2, Math.min(0.26, (at(swell, x, y) - at(swell, x + 7, y + 7)) * -2.6)); // slopes facing the sun are bright
        const b = bank[i], bt = bankTall[i];
        if (b > 0 && b <= bt) { // stones under the road's edge, with turf creeping over them
          if (b === 1) put(i, dirt, 0.2, x, y);
          else if (b > bt - 2 && n3(x * 0.6, 7) > 0.4) put(i, grass, 0.8, x, y);
          else put(i, rockRGB, crag(x, y) + 0.06 + (b / bt) * 0.34 + shade[i], x, y);
          continue;
        }
        if (b > bt) t += 0.42 - (b - bt) * 0.07;
        else if (b < 0) { put(i, -b >= bt - 1 ? grass : dirt, -b >= bt - 1 ? 0.14 : 0.62 + (n3(x * 0.7, y * 0.7) - 0.5) * 0.4 - (-b / bt) * 0.12, x, y); continue; }
        const q = ledge[i], tall = drop[i];
        if (q > 0 && q <= tall) {
          // rock face under an overhang of turf
          const turf = 2 + Math.floor(n3(x * 0.7, 3) * 4);
          if (q <= turf) put(i, grass, q === 1 ? 0.12 : 0.62 + q * 0.06, x, y);
          else put(i, rockRGB, crag(x, y) + 0.1 + (q / tall) * 0.3 + shade[i], x, y);
          continue;
        }
        if (q > tall) t += 0.5 - (q - tall) * 0.06; // shade at its foot
        else if (q < 0) t -= 0.2; // the lip catches the sun
        const f = inp.fields.length ? inp.fields.find((q) => { const lean = (y - q.y) * 0.35 - q.h * 0.17; return x > q.x + lean + n3(y * 0.3, 3) * 3 && x < q.x + q.w + lean - n3(y * 0.3, 8) * 3 && y > q.y && y < q.y + q.h; }) : undefined;
        if (f) { // rows of corn, or furrows
          const v = y - f.y + n3(x / 14, f.x) * 2.4 + (n1(Math.floor(x / 2) * 1.7, Math.floor((y - f.y) / 6) * 3.1) - 0.5) * 5, row = ((v % 6) + 6) % 6, ear = n3(x * 0.8, y * 0.5);
          put(i, crop, 0.08 + row * 0.1 + (row > 4.4 ? 0.2 : 0) + (ear - 0.5) * 0.5 + (n2(x / 26, y / 13) - 0.5) * 0.5 + shade[i] + near * 0.6 + (y > f.y + f.h - 4 ? 0.3 : 0), x, y);
          continue;
        }
        if (d < roadHalf + edgeNoise + 2.5) t += 0.26; // grass shadowed by the road bank
        if (trail[i] === 2 || (trail[i] === 1 && n3(x * 0.6, y * 0.6) > 0.46)) {
          const stone = rubble(x, y);
          put(i, dirt, 0.42 + (low - 0.5) * 0.3 + stone * 0.5 + slope * 0.7 + shade[i] * 0.8 + (trail[i] === 1 ? 0.2 : 0) + near, x, y);
          continue;
        }
        const thin = at(bare, x, y), bald = thin > -0.07 ? thin + (n3(x * 0.34, y * 0.5) - 0.5) * 0.12 : -1; // turf worn through to the soil
        if (bald > 0) {
          if (bald < 0.014) t += 0.24;
          else { put(i, dirt, 0.5 + (low - 0.5) * 0.4 + rubble(x, y) * (n3(x / 9 + 40, y / 7) > 0.5 ? 0.85 : 0.3) + slope * 0.7 + shade[i] * 0.8 + near, x, y); continue; }
        }
        const blade = n3(x * 0.9, y * 0.55);
        if (blade > 0.72) t -= land.snow ? 0.05 : 0.13; else if (blade < 0.26) t += land.snow ? 0.06 : 0.15;
        put(i, grass, t, x, y);
      }
    }
  }

  // defender spots: a ring of flat stones around trampled earth
  for (const s of inp.spots) {
    const holy = s === inp.shrine, ring = holy ? rampRGB(C.stone) : cobble;
    const rx = 15, ry = 7.5;
    for (let y = Math.floor(s.y - ry - 1); y <= s.y + ry + 2; y++) for (let x = Math.floor(s.x - rx - 1); x <= s.x + rx + 1; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const nx = (x + 0.5 - s.x) / rx, ny = (y + 0.5 - s.y) / ry;
      const r2 = nx * nx + ny * ny;
      const i = y * W + x;
      if (r2 <= 0.56) put(i, dirt, 0.36 + ny * 0.12 + (n3(x, y) - 0.5) * 0.35, x, y);
      else if (r2 <= 0.66) put(i, dirt, 0.85, x, y);
      else if (r2 <= 1) {
        // chunky stones with dark gaps
        const a = ((Math.atan2(ny, nx) + Math.PI) / (Math.PI * 2)) * 13, gap = a % 1 < 0.16;
        put(i, ring, gap ? 0.86 : (ny < 0 ? 0.12 : 0.3) + (Math.floor(a) % 3) * 0.08 + (a % 1) * 0.2 + (r2 > 0.92 ? 0.16 : 0), x, y);
      } else if (r2 <= 1.4) put(i, grass, ny > -0.2 ? 0.95 : 0.7, x, y); // seated in shade
    }
  }

  yield;
  const tilled = (x: number, y: number) => inp.fields.some((f) => x > f.x - 12 && x < f.x + f.w + 12 && y > f.y - 4 && y < f.y + f.h + 2);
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
  const tufts = Array.from({ length: 8 }, (_, i) => grassTuft(i + seed, land.snow ? C.thatch : land.grass));
  const darkTufts = Array.from({ length: 4 }, (_, i) => grassTuft(i + seed + 50, land.leaves.leafPine));
  // low scrub hugging the ground: dark hollows with lit sprigs
  const scrub = Array.from({ length: 12 }, (_, i) => {
    const w = 12 + (i % 4) * 5, h = 8 + (i % 3) * 2, pc = new PixelCanvas(w, h);
    const n = 2 + (i % 4);
    leafMass(pc, Array.from({ length: n }, (_, k) => ({ x: 4 + ((w - 8) * k) / (n - 1), y: h * 0.55 + ((k * 7 + i) % 3) - 1, r: 3 + ((k + i) % 3) * 0.7 })), land.site.scrub && !land.snow ? land.site.scrub : i % 3 ? land.leaves.leafGreen : land.leaves.leafDeep, seed + i, { density: 1.1, light: 0.2 });
    return pc;
  });
  const flowers = land.snow ? [] : Array.from({ length: 6 }, (_, i) => flower(i + seed, land.flowers));
  const shrooms = Array.from({ length: 3 }, (_, i) => mushroom(i + seed));
  const thicket = makeNoise(seed + 71);
  for (let k = 0; k < (W * (H - groundTop)) / 210; k++) {
    const pc = scrub[Math.floor(r() * scrub.length)];
    const x = Math.floor(r() * (W + 10)) - 10, y = groundTop + 4 + Math.floor(r() * (H - groundTop));
    if (fbm(thicket, x / 46, y / 34, 2) < 0.53) continue;
    const mx = Math.min(W - 1, Math.max(0, x + (pc.w >> 1))), my = Math.min(H - 1, y + (pc.h >> 1));
    if (dist[my * W + mx] < roadHalf + 4 + pc.w / 2 || wetAt(mx, my, 0) < 1.7) continue;
    if (inp.spots.some((s) => Math.abs(s.x - mx) < 18 + pc.w / 2 && Math.abs(s.y - my) < 11 + pc.h / 2)) continue;
    if (tilled(mx, my) || trail[my * W + mx]) continue;
    blit(pc, x, y);
  }
  // swathes of long grass, back to front so that each clump overlaps the one behind
  const tall = land.snow ? C.thatch.map((c, i) => mix(c, land.grass[Math.min(4, i + 1)], 0.42)) : land.grass, longs = Array.from({ length: 9 }, (_, i) => longGrass(i + seed, tall)), sward = makeNoise(seed + 83);
  const free = (x: number, y: number, pad: number) => x >= 0 && y >= 0 && x < W && y < H && dist[y * W + x] > roadHalf + pad && wetAt(x, y, 0) > 1.35 && !trail[y * W + x] && !tilled(x, y) && !inp.spots.some((s) => Math.abs(s.x - x) < 24 && Math.abs(s.y - y) < 17);
  const step2 = land.snow ? 13 : 7;
  for (let y = groundTop + 8; y < H + 6; y += 4) for (let x = r() * 7; x < W; x += step2 * (0.6 + r() * 0.8)) {
    const g = fbm(sward, x / 58, y / 27, 2), k = Math.floor(x), foot = Math.min(H - 1, y);
    if (g < (land.snow ? 0.66 : 0.615) + r() * 0.06 || !free(k, foot, 8) || !free(Math.min(W - 1, k + 7), foot, 8)) continue;
    blit(longs[Math.floor(r() * longs.length)], k - 7, y - 12);
    if (!land.snow && r() < 0.05) blit(flowers[Math.floor(r() * flowers.length)], k - 2 + Math.floor(r() * 5), y - 11);
  }
  // ferns in the shade of the trees
  if (land.site.ferns && !land.snow) {
    const ferns = Array.from({ length: 5 }, (_, i) => fern(i + seed, i % 2 ? land.leaves.leafGreen : land.grass));
    for (let k = 0; k < (W * (H - groundTop)) / 90 * land.site.ferns; k++) {
      const x = Math.floor(r() * W), y = groundTop + 14 + Math.floor(r() * (H - groundTop - 14));
      if (free(x, y, 11) && shade[y * W + x] > 0.2) blit(ferns[Math.floor(r() * ferns.length)], x - 9, y - 10);
    }
  }
  // stones washed out along the water and lying in bare soil
  const pebbles = Array.from({ length: 14 }, (_, i) => cobbleStone(i + seed, 4 + Math.round((i % 5) * 1.7) + (i === 13 ? 3 : 0)));
  for (let k = 0, set = 0; k < 5200 && set < (W * (H - groundTop)) / 1500 + (inp.river ? 24 : 0); k++) {
    const x = Math.floor(r() * W), y = groundTop + 10 + Math.floor(r() * (H - groundTop - 12)), v = wetAt(x, y, 0), pc = pebbles[Math.floor(r() * pebbles.length)];
    const shore = v > 0.45 && v < 1.6 && soil(x / 23 + 5, y / 17) + r() * 0.2 > 0.62; // in drifts, with clear bank between
    if (!shore && (r() > 0.04 || v < 1.5)) continue;
    if (dist[y * W + x] < roadHalf + 9 || inp.spots.some((s) => Math.abs(s.x - x) < 26 && Math.abs(s.y - y) < 17) || (v < 1 && land.snow)) continue;
    set++;
    for (let q = 0; q < pc.w + 3; q++) for (const j of v < 1 ? [-1, 0] : [0]) { // foam where it stands in water, shade where it lies on land
      const xx = x + q - 1, yy = y + pc.h + j, o = yy * W + xx;
      if (xx < 0 || xx >= W || yy >= H) continue;
      if (v < 1) { if (n3(xx, yy) > 0.4) put(o, water, j ? 0.12 : 0.3, xx, yy); } else for (let c = 0; c < 3; c++) data[o * 4 + c] *= 0.6;
    }
    blit(pc, x, y);
  }
  const count = Math.round((W * (H - groundTop)) / 150);
  for (let k = 0; k < count; k++) {
    const x = Math.floor(r() * W), y = groundTop + 6 + Math.floor(r() * (H - groundTop - 6));
    const d = dist[y * W + x];
    if (inp.spots.some((s) => Math.abs(s.x - x - 3) < 20 && Math.abs(s.y - y - 3) < 13)) continue;
    if (d < roadHalf + 2 || wetAt(x, y, 0) < 1.3) continue;
    if (tilled(x + 3, y + 3) || trail[y * W + x]) continue;
    const roll = r();
    const clump = fbm(n2, x / 50, y / 50, 2);
    if (roll < 0.8) blit((clump > 0.5 ? darkTufts : tufts)[Math.floor(r() * (clump > 0.5 ? darkTufts : tufts).length)], x, y);
    else if (land.snow) continue;
    else if (roll < 0.92 && clump > 0.45) {
      // flowers come in small patches
      for (let f = 0; f < 3; f++) blit(flowers[Math.floor(r() * flowers.length)], x + Math.floor(r() * 10 - 5), y + Math.floor(r() * 6 - 3));
    } else if (roll > 0.996) blit(shrooms[Math.floor(r() * shrooms.length)], x, y);
  }
  // fallen leaves gather under the trees
  if (land.litter.length) for (const s of inp.shadows) {
    if (!s.dx || s.rx > 60) continue;
    for (let k = 0; k < 10 + s.rx * 0.7; k++) {
      const a = r() * Math.PI * 2, q = Math.sqrt(r()) * (12 + s.rx), x = Math.floor(s.x + Math.cos(a) * q), y = Math.floor(s.y + Math.sin(a) * q * 0.45);
      if (x < 0 || y < groundTop + 4 || x >= W - 1 || y >= H || wetAt(x, y, 0) < 1.2 || dist[y * W + x] < roadHalf * r()) continue;
      const [cr, cg, cb] = hexToRgba(land.litter[Math.floor(r() * land.litter.length)]);
      for (let d = 0; d < (r() < 0.5 ? 2 : 1); d++) { const o = (y * W + x + d) * 4; data[o] = cr; data[o + 1] = cg; data[o + 2] = cb; }
    }
  }
  for (const m of inp.meadows) {
    for (let k = 0; k < m.r * m.r * 0.05; k++) {
      const a = r() * Math.PI * 2, q = Math.sqrt(r()) * m.r;
      const x = Math.floor(m.x + Math.cos(a) * q), y = Math.floor(m.y + Math.sin(a) * q * 0.55);
      if (x < 0 || y < groundTop + 6 || x >= W || y >= H || dist[y * W + x] < roadHalf + 6 || inp.spots.some((s) => Math.abs(s.x - x - 3) < 20 && Math.abs(s.y - y - 3) < 13) || wetAt(x, y, 0) < 1.3) continue;
      blit(flowers[(Math.floor(m.r) + (r() < 0.7 ? 0 : 1 + Math.floor(r() * 3))) % flowers.length], x, y);
    }
  }
  yield;
  // the air between: far ground turns pale and blue in flat, crisp steps
  for (let y = Math.max(0, groundTop - 4); y < H; y++) {
    const a = airAt(y, groundTop, H) * 0.36;
    if (a < 0.02) break;
    for (let x = 0; x < W; x++) {
      const by = Math.hypot((x - inp.gate.x) / (inp.castle + 78), (y - inp.gate.y) / 95); // the castle and its ground stay clear
      const k = Math.round(a * Math.min(1, Math.max(0, by * 1.6 - 0.6)) * 14 + (grain(x, y) - 0.5) * 0.7) / 14, o = (y * W + x) * 4;
      for (let q = 0; q < 3; q++) data[o + q] += (air[q] - data[o + q]) * k;
    }
  }
  return img;
}

/** Squared distance to the nearest pond, by its own uneven outline: below 1 is water. */
export function pondAt(ponds: Pond[], x: number, y: number, wobble: number): number {
  let best = 9;
  for (const p of ponds) {
    const nx = (x + 0.5 - p.x) / p.rx, ny = (y + 0.5 - p.y) / p.ry, d = nx * nx + ny * ny;
    if (d > 9) continue;
    const a = Math.atan2(ny, nx), f = p.x * 0.7 + p.y * 1.3; // bays and points, none beyond the ellipse
    best = Math.min(best, d / (0.86 + 0.09 * Math.cos(a * 2 + f) + 0.07 * Math.cos(a * 3 + f * 1.7) + 0.05 * Math.cos(a * 5 + f * 2.3)) ** 2 + wobble);
  }
  return best;
}

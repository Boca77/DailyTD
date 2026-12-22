// The daily map in fixed world coordinates, so every player and every screen
// size gets exactly the same road, defender spots and distances. The renderer may
// turn the whole map a quarter turn for wide screens; the rules never notice.
import { rng } from '../art/pixel';
import { HILL } from './config';
import { CASTLES, PLACES, SHAPES, ZONE_PACE, type Shape, type Stage, type CastleSize } from './stage';

export type Pt = { x: number; y: number };

/** Distance from every map pixel to the road, exact up to `reach` (1e6 beyond it). */
export function roadDistance(W: number, H: number, road: Pt[], reach: number): Float32Array {
  const dist = new Float32Array(W * H).fill(1e6);
  let last: Pt | null = null;
  for (const p of road) {
    // samples closer than 2px add nothing visible
    if (last && Math.hypot(p.x - last.x, p.y - last.y) < 2) continue;
    last = p;
    const x0 = Math.max(0, Math.floor(p.x - reach)), x1 = Math.min(W - 1, Math.ceil(p.x + reach));
    const y0 = Math.max(0, Math.floor(p.y - reach)), y1 = Math.min(H - 1, Math.ceil(p.y + reach));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - p.x, dy = y + 0.5 - p.y;
      const d = dx * dx + dy * dy;
      const i = y * W + x;
      if (d < dist[i]) dist[i] = d;
    }
  }
  for (let i = 0; i < dist.length; i++) dist[i] = dist[i] === 1e6 ? 1e6 : Math.sqrt(dist[i]);
  return dist;
}

export const WORLD_W = 360;
export const WORLD_H = 640;
/** Half the width of a river. */
export const RIVER_HALF = 13;

/** One way from the edge of the map to the gate. */
export type Lane = {
  path: Pt[];
  pathLen: number[];
  total: number;
  /** steepness of the path at each point, > 0 = uphill */
  grade: number[];
  /** walking speed at each point, 1 = normal */
  pace: number[];
};
/** Something special on the road; `dx`, `dy` is the direction of the road there. */
export type Zone = Pt & { kind: 'bridge' | 'mud' | 'paved' | 'tar'; dx: number; dy: number; r: number };

export type Layout = {
  seed: number;
  groundTop: number;
  gate: Pt;
  /** how large the castle is built */
  castle: CastleSize;
  /** on wide screens the castle stands on the left */
  left: boolean;
  /** dense polylines from the gate out past the edge, one after the other (for drawing) */
  road: Pt[];
  roadHalf: number;
  lanes: Lane[];
  /** every stretch of road once, whichever lanes use it */
  path: Pt[];
  spots: Pt[];
  /** spots on high ground */
  high: boolean[];
  /** hills and hollows the road runs over; distances stay flat */
  hills: (Pt & { r: number; h: number })[];
  zones: Zone[];
  river: Pt[] | null;
  /** open water, with the room around it */
  lake: (Pt & { r: number }) | null;
  /** the spot beside the old shrine, or -1 */
  shrine: number;
  /** enemy health on this map */
  might: number;
  /** straight flight line for flying enemies */
  flyFrom: Pt;
};

type Way = [number, number][];
/** The usual place of the gate. TOP is where the straight road before it begins; shapes are drawn for these. */
const GATE = { x: WORLD_W / 2, y: 144 }, TOP = GATE.y + CASTLES.castle.avenue, FAR = WORLD_H + 30;

/**
 * The roads of a shape as rough corners, from the edge of the map to the castle.
 * x counts from the middle; smoothing turns the corners into bends.
 */
function ways(shape: Shape, r: () => number): Way[] {
  const j = (n: number) => (r() * 2 - 1) * n, wide = () => 88 + r() * 20;
  /** a turn with some room in it */
  const bend = (x: number, y: number, room: number): Way => [[x, y + room], [x, y - room]];
  switch (shape) {
    case 'winding': {
      const n = r() < 0.55 ? 3 : 4, w: Way = [], step = (FAR - TOP - 40) / n;
      for (let k = 0; k < n; k++) w.push(...bend((k % 2 ? 1 : -1) * wide(), FAR - step * k + (k ? j(12) : 0), 20));
      return [[...w, [0, TOP + 44]]];
    }
    case 'zigzag': {
      const n = 4, w: Way = [], step = (FAR - TOP - 30) / n;
      for (let k = 0; k < n; k++) w.push(...bend((k % 2 ? 1 : -1) * (108 + r() * 10), FAR - step * k + (k ? j(6) : 0), 27));
      return [[...w, [0, TOP + 34]]];
    }
    case 'switchbacks': {
      const n = r() < 0.6 ? 3 : 2, w: Way = [], low = 590 + j(8), gap = (low - TOP - 58) / n;
      let side = -1;
      w.push([side * 100, FAR + 10]);
      for (let k = 0; k <= n; k++) { const y = low - gap * k, a = 104 + j(6); w.push([side * a, y], [k === n ? 0 : -side * a, y]); side = -side; }
      return [w];
    }
    case 'hairpins': {
      const a = 104 + j(5), y = 350 + j(6), low = 562 + j(12);
      return [[[-a, FAR + 10], [-a, y], [0, y], [0, low], [a, low], [a, 274], [0, 270]]];
    }
    case 'charge': { const a = 24 + r() * 34; return [[[a, FAR], [-a * 0.9, 480 + j(24)], [a * 0.8, 340 + j(20)], [0, 270]]]; }
    case 'lake': return [[[40 + j(20), FAR + 10], [30, 608], [-104, 600 + j(8)], [-112, 440], [-100, 284 + j(8)], [0, 270]]];
    case 'stairs': {
      const a = 100 + j(8), y1 = 556 + j(12), y2 = 424 + j(14), y3 = 290 + j(6), m = j(14);
      return [[[-a, FAR + 10], [-a, y1], [m, y1], [m, y2], [a, y2], [a, y3], [0, y3]]];
    }
    case 'flank': { const y = 566 + j(14); return [[[560, y], [180, y], [-96, y + j(10)], [-104, 430 + j(16)], [70, 400 + j(12)], [80, 296], [0, 270]]]; }
    case 'horseshoe': { const y = 318 + j(6), a = 74 + j(5); return [[[560, y - 6], [180, y], [a, y + 4], [a, 574 + j(12)], [-90, 580 + j(8)], [-96, 296], [0, 270]]]; }
    case 'fork': {
      const a = 82 + r() * 20, b = 82 + r() * 20, y1 = 536 + j(12), y2 = 384 + j(12), c = j(24);
      return [-a, b].map((x): Way => [[c, FAR + 10], [c, 622], [x, y1], [x, y2], [0, 306], [0, 262]]);
    }
    case 'crossroads': {
      const a = 86 + r() * 18, b = 84 + r() * 16, y = 456 + j(12), c = j(12);
      return [1, -1].map((s): Way => [[-s * a, FAR], [-s * a, 586], [-s * 26 + c, y + 32], [s * 26 + c, y - 32], [s * b, 380], [s * b, 340], [0, 290], [0, 262]]);
    }
    case 'tworoads': {
      const y = 330 + r() * 40;
      return [-1, 1].map((s): Way => [[s * (96 + j(10)), FAR + 10], [s * (104 + j(8)), 560 + j(20)], [s * (70 + j(12)), 450 + j(14)], [s * 20, y + 16], [0, y - 30], [0, 262]]);
    }
    case 'trident': {
      const y = 316 + r() * 16;
      return [...[-1, 1].map((s): Way => [[s * 108, FAR + 10], [s * (110 + j(4)), 500 + j(20)], [s * 92, 400 + j(10)], [s * 16, y], [0, y - 28], [0, 262]]), [[j(14), FAR + 10], [j(18), 520], [j(8), 420], [0, y], [0, 262]]];
    }
    case 'sideroad': {
      const y = 430 + j(18);
      return [[[-60 + j(20), FAR + 10], [-104, 570 + j(10)], [-20, 470 + j(8)], [-90, 366], [-20, 304], [0, 262]], [[560, y], [180, y], [84, y - 8], [66, 330], [12, 300], [0, 262]]];
    }
    case 'shortcut': {
      const a = 112 + j(6), y1 = 566 + j(10), y2 = 338 + j(10), c = 30 + j(8);
      return [[[c, FAR + 10], [c, 628], [-a + 20, y1 + 26], [-a, 450], [-a + 14, y2], [0, 286], [0, 262]], [[c, FAR + 10], [c, 628], [c + 26, 500], [c + 4, 380], [0, 286], [0, 262]]];
    }
    case 'braid': {
      const a = 80 + r() * 16, b = 80 + r() * 16, y = 452 + j(8);
      return [-1, 1].map((s): Way => [[0, FAR + 10], [0, 634], [s * a, 566], [s * a, 536], [0, y + 14], [0, y - 14], [s * b, 372], [s * b, 344], [0, 284], [0, 258]]);
    }
  }
}

/** One point per px along a line of corners, bent into smooth curves that end at the gate. */
function smooth(way: Way, mirror: number, soft: number, gate: Pt, top: number): Pt[] {
  // where the gate stands elsewhere, the upper part of the shape leans over to it
  const seated = (x: number, y: number): Pt => {
    const k = Math.max(0, Math.min(1, (480 - y) / 180)), lean = k * k * (3 - 2 * k) * Math.max(0, 1 - Math.abs(x) / 125);
    return { x: GATE.x + x + (gate.x - GATE.x) * lean, y: FAR - ((FAR - y) * (FAR - top)) / (FAR - TOP) };
  };
  const corners = [...way.map(([x, y]) => seated(x * mirror, y)), { x: gate.x, y: top }, { x: gate.x, y: gate.y - 60 }];
  // start further out, so smoothing does not pull the first point in
  const [a, b] = corners, len = Math.hypot(a.x - b.x, a.y - b.y) || 1;
  corners.unshift({ x: a.x + ((a.x - b.x) / len) * 90, y: a.y + ((a.y - b.y) / len) * 90 });
  const even = (pts: Pt[]): Pt[] => {
    const out: Pt[] = [{ ...pts[0] }];
    let left = 1;
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i], d = Math.hypot(q.x - p.x, q.y - p.y);
      let at = left;
      for (; at <= d; at += 1) out.push({ x: p.x + ((q.x - p.x) * at) / d, y: p.y + ((q.y - p.y) * at) / d });
      left = at - d;
    }
    return out;
  };
  let line = even(corners);
  // three passes of a running mean are as good as a bell curve
  for (let pass = 0; pass < 3; pass++) {
    const sx = [0], sy = [0];
    for (const p of line) { sx.push(sx[sx.length - 1] + p.x); sy.push(sy[sy.length - 1] + p.y); }
    line = line.map((_, i) => { const w = Math.min(soft, i, line.length - 1 - i), n = w * 2 + 1; return { x: (sx[i + w + 1] - sx[i - w]) / n, y: (sy[i + w + 1] - sy[i - w]) / n }; });
  }
  line = even(line);
  return line.slice(0, line.findIndex((p) => p.y <= gate.y + 2) + 1).map((p) => ({ x: thousandth(p.x), y: thousandth(p.y) }));
}

/** Smallest radius of any bend. */
function sharpest(line: Pt[]): number {
  let least = 1e9;
  for (let i = 12; i < line.length - 12; i += 3) {
    const a = line[i - 12], b = line[i], c = line[i + 12], turn = Math.abs(Math.atan2((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x), (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y)));
    if (turn > 0.01) least = Math.min(least, 12 / turn);
  }
  return least;
}

/** Rounded to a thousandth: the last digits of sines and square roots differ between browsers. */
export const thousandth = (v: number): number => Math.round(v * 1000) / 1000;
const measure = (path: Pt[]): number[] => { const out = [0]; for (let i = 1; i < path.length; i++) out.push(thousandth(out[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y))); return out; };
const nearest = (pts: Pt[], p: Pt): number => { let best = 0, d = Infinity; for (let i = 0; i < pts.length; i++) { const k = (pts[i].x - p.x) ** 2 + (pts[i].y - p.y) ** 2; if (k < d) { d = k; best = i; } } return best; };
const gap = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** A river from side to side that crosses each road at most once, squarely; or null if there is no room for one. */
function findRiver(union: Pt[], lanes: Pt[][], low: number, r: () => number): { river: Pt[]; at: Zone[] } | null {
  for (let k = 0; k < 40; k++) {
    const y0 = low + r() * (560 - low), tilt = (r() - 0.5) * 0.35, amp = 8 + r() * 16, turn = r() * 6.28, long = 90 + r() * 60;
    const y = (x: number) => y0 + tilt * (x - GATE.x) + Math.sin(x / long * Math.PI + turn) * amp;
    const river: Pt[] = [];
    for (let x = -420; x <= 780; x += 1.5) river.push({ x, y: y(x) });
    const at: Zone[] = [];
    let fine = true;
    for (const lane of lanes) {
      let over = 0;
      for (let i = 1; i < lane.length; i++) {
        const a = lane[i - 1], b = lane[i], u = a.y - y(a.x), v = b.y - y(b.x);
        if (u > 0 === v > 0) continue;
        over++;
        const p = lane[Math.max(0, i - 8)], q = lane[Math.min(lane.length - 1, i + 8)], n = gap(p, q), dx = (q.x - p.x) / n, dy = (q.y - p.y) / n;
        const slope = (y(b.x + 2) - y(b.x - 2)) / 4, square = Math.abs(dy - dx * slope) / Math.hypot(1, slope);
        if (square < 0.86 || i < 60) fine = false;
        if (!at.some((z) => gap(z, b) < 24)) at.push({ kind: 'bridge', x: b.x, y: b.y, dx, dy, r: 24 });
      }
      if (over !== 1) fine = false;
    }
    if (!fine || at.length > 2 || (at.length === 2 && gap(at[0], at[1]) < 60)) continue;
    // elsewhere the road keeps off the water
    if (union.some((p) => !at.some((z) => gap(z, p) < 44) && Math.abs(p.y - y(p.x)) < RIVER_HALF + 24)) continue;
    return { river, at };
  }
  return null;
}

/** The map of a stage. Tries a few versions and keeps the first in which everything fits. */
export function generateLayout(stage: Stage): Layout {
  let best: { l: Layout; faults: number } | null = null;
  for (let k = 0; k < 40; k++) {
    // versions with a kink in the road or no room for the river are dropped early
    const got = attempt(stage, (stage.seed + k * 0x9e3779b1) >>> 0, k < 30);
    if (!got) continue;
    if (!best || got.faults < best.faults) best = got;
    if (!best.faults) break;
  }
  return best!.l;
}

function attempt(stage: Stage, seed: number, strict: boolean): { l: Layout; faults: number } | null {
  const W = WORLD_W, H = WORLD_H, r = rng(seed), groundTop = 70, { seat } = stage, size = CASTLES[seat.size], gate = { x: GATE.x + seat.x, y: GATE.y + seat.y }, top = gate.y + size.avenue, roadHalf = 10;
  for (let k = 0; k < 3; k++) r();
  const mirror = stage.shape === 'flank' || stage.shape === 'horseshoe' || stage.shape === 'sideroad' ? 1 : r() < 0.5 ? -1 : 1;
  const soft = ({ braid: 17, crossroads: 20, trident: 22, winding: 34, zigzag: 30 } as Partial<Record<Shape, number>>)[stage.shape] ?? 26;
  const drawn = ways(stage.shape, r).map((w) => smooth(w, mirror, soft, gate, top));
  let faults = 0;
  for (const d of drawn) if (sharpest(d) < 28) faults += 2;
  if (strict && faults) return null;

  // enemies start just past the world's edge
  const inside = (p: Pt) => p.y <= H + 24 && p.x > -26 && p.x < W + 26;
  const paths = drawn.map((d) => d.slice(d.findIndex(inside)));
  const union: Pt[] = [];
  const laid = new Set<number>(), tile = (x: number, y: number) => Math.round(y / 2) * 4096 + Math.round(x / 2) + 100;
  for (const path of paths) {
    const fresh = path.filter((p) => ![0, -2, 2].some((a) => [0, -2, 2].some((b) => laid.has(tile(p.x + a, p.y + b)))));
    union.push(...fresh);
    for (const p of path) laid.add(tile(p.x, p.y));
  }
  const road: Pt[] = drawn.flatMap((d) => [...d].reverse());

  // --- something special on the road
  const zones: Zone[] = [];
  let river: Pt[] | null = null;
  const shared = (p: Pt) => paths.filter((q) => gap(q[nearest(q, p)], p) < 6).length;
  if (stage.feature === 'bridge') {
    const got = findRiver(union, paths, Math.max(290, gate.y + size.half + 28), r);
    if (got) { river = got.river; zones.push(...got.at); } else if (strict) return null; else faults++;
  } else if (stage.feature === 'mud' || stage.feature === 'paved' || stage.feature === 'tar') {
    // out on the open road, where every enemy passes if there is such a stretch
    const free = union.filter((p) => p.y > top + 40 && p.y < H - 60 && p.x > 20 && p.x < W - 20), most = Math.max(...free.filter((_, i) => i % 9 === 0).map(shared));
    const pool = free.filter((p, i) => i % 9 === 0 && shared(p) === most), p = pool[Math.floor(r() * pool.length)], lane = paths.find((q) => gap(q[nearest(q, p)], p) < 3)!, i = nearest(lane, p);
    const a = lane[Math.max(0, i - 8)], b = lane[Math.min(lane.length - 1, i + 8)], n = gap(a, b) || 1;
    zones.push({ kind: stage.feature, x: p.x, y: p.y, dx: (b.x - a.x) / n, dy: (b.y - a.y) / n, r: stage.feature === 'tar' ? 30 : 40 });
  }
  const wet = (p: Pt) => (river ? Math.abs(p.y - river[Math.max(0, Math.min(river.length - 1, Math.round((p.x + 420) / 1.5)))].y) : 1e6);

  // --- defender spots beside the road, alternating sides
  const dist = roadDistance(W, H, union, stage.shape === 'lake' ? 90 : 26);
  const distAt = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 1e6 : dist[Math.floor(y) * W + Math.floor(x)]);
  const spots: Pt[] = [];
  const whole = union.length, every = Math.max(39, whole / 19);
  let flip = 1;
  for (const [k, path] of paths.entries()) {
    const len = measure(path);
    for (let s = 34 + k * 12; s < len[len.length - 1] - 40; s += every * (0.95 + r() * 0.2)) {
      const i = len.findIndex((l) => l >= s), a = path[Math.max(0, i - 3)], b = path[Math.min(path.length - 1, i + 3)], n = gap(a, b) || 1;
      const nx = -(b.y - a.y) / n, ny = (b.x - a.x) / n;
      for (const sgn of [flip, -flip]) {
        const p = { x: Math.round(path[i].x + nx * sgn * (roadHalf + 20)), y: Math.round(path[i].y + ny * sgn * (roadHalf + 20)) };
        if (p.x < 24 || p.x > W - 24 || p.y > H - 24 || p.y < Math.max(top + 14, gate.y + size.half + 4)) continue; // never behind the castle on wide screens
        if (distAt(p.x, p.y) < roadHalf + 14 || wet(p) < RIVER_HALF + 18) continue;
        if (spots.some((q) => gap(q, p) < 40)) continue;
        spots.push(p);
        break;
      }
      flip = -flip;
    }
  }
  if (spots.length < 9) faults += 9 - spots.length;

  // --- up and down along the road: crests where it runs straight, shallow dips in the bends
  const hr = rng(seed ^ 0x2c1b3c6d), hills: Layout['hills'] = [], tall = PLACES[stage.place].hills;
  const crowded = whole > 760 || paths.length > 1 ? 0.72 : 1; // folded roads lie close together: gentler hills
  const rise = (p: Pt, rad: number, h: number) => { if (wet(p) > rad + 6 && Math.hypot(p.x - gate.x, p.y - gate.y) > size.half * 0.72) hills.push({ x: p.x, y: p.y, r: rad, h }); };
  const mains = stage.shape === 'shortcut' ? paths.slice(0, 1) : paths;
  for (const path of mains) {
    const turn = path.map((_, i) => { const a = path[Math.max(0, i - 24)], b = path[i], c = path[Math.min(path.length - 1, i + 24)]; return Math.abs(Math.atan2((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x), (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y))); });
    const from = 70, to = path.length - size.avenue - 30, n = Math.max(1, Math.round((to - from) / 175));
    for (let k = 0; k < n; k++) {
      const lo = Math.round(from + ((to - from) * k) / n), hi = Math.round(from + ((to - from) * (k + 1)) / n);
      let c = lo; for (let i = lo; i < hi; i++) if (turn[i] + Math.abs(i - (lo + hi) / 2) * 0.002 < turn[c] + Math.abs(c - (lo + hi) / 2) * 0.002) c = i;
      if (!hills.some((q) => gap(q, path[c]) < 90)) rise(path[c], 60 + hr() * 8, ((k === n - 1 ? 20 : 34) + hr() * 8) * tall * crowded);
      let d = lo; for (let i = lo; i < hi; i++) if (turn[i] > turn[d]) d = i;
      if (gap(path[d], path[c]) > 60 && !hills.some((q) => gap(q, path[d]) < 60)) rise(path[d], 48, (-9 - hr() * 4) * Math.min(1, tall));
    }
  }
  for (let k = 0; k < 4; k++) rise({ x: hr() * W, y: top + hr() * (H - top) }, 40 + hr() * 20, (10 + hr() * 10) * tall);

  // whole thousandths from here on, so that every browser fights on exactly the same ground
  for (const p of [...paths.flat(), ...union, ...spots, ...hills, ...zones]) { p.x = thousandth(p.x); p.y = thousandth(p.y); }
  for (const h of hills) { h.r = thousandth(h.r); h.h = thousandth(h.h); }
  const lift = (p: Pt) => thousandth(heightAt(hills, p));
  const lanes: Lane[] = paths.map((path) => {
    const pathLen = measure(path);
    return {
      path, pathLen, total: pathLen[pathLen.length - 1],
      grade: path.map((_, i) => { const a = Math.max(0, i - 4), b = Math.min(path.length - 1, i + 4); return thousandth((lift(path[b]) - lift(path[a])) / (pathLen[b] - pathLen[a])); }),
      pace: path.map((p) => { const z = zones.find((q) => gap(q, p) < q.r); return z ? ZONE_PACE[z.kind] : 1; }),
    };
  });
  // high ground is worth marking only while it is scarce
  const rank = spots.map(lift).sort((a, b) => b - a), least = Math.max(HILL.high, rank[Math.ceil(spots.length * 0.42) - 1] ?? 0);
  const high = spots.map((p) => lift(p) >= least);

  // --- open water for the lake road: the middle of the widest free space
  let lake: Layout['lake'] = null;
  if (stage.shape === 'lake') {
    const [x0, x1] = [Math.min(...union.map((p) => p.x)), Math.max(...union.map((p) => p.x))], middle = { x: x0 + x1 > W ? 130 : 230, y: 440 };
    let most = -1e9;
    for (let y = 340; y < 560; y += 6) for (let x = 60; x < W - 60; x += 6) {
      const room = Math.min(distAt(x, y) === 1e6 ? 78 : distAt(x, y) - 14, ...spots.map((s) => gap(s, { x, y }) - 24), wet({ x, y }) - 30, Math.min(x, W - x) + 24);
      const score = room - gap({ x, y }, middle) * 0.25;
      if (score > most) { most = score; lake = { x, y, r: Math.min(74, room) }; }
    }
  }

  // --- the shrine: a middling spot, so that it is a choice and not a gift
  let shrine = -1;
  if (stage.feature === 'shrine') {
    const order = spots.map((p, i) => ({ i, v: union.filter((q) => gap(q, p) < 66).length + (high[i] ? 40 : 0) })).sort((a, b) => b.v - a.v);
    shrine = order[Math.floor(order.length * (0.3 + r() * 0.25))]?.i ?? -1;
  }
  return { faults, l: { seed, groundTop, gate, castle: seat.size, left: stage.left, road, roadHalf, lanes, path: union, spots, high, hills, zones, river, lake, shrine, might: SHAPES[stage.shape].might, flyFrom: { x: W / 2 + (r() < 0.5 ? -1 : 1) * 120, y: H + 40 } } };
}

/** How high the ground is at a point of the map. */
export function heightAt(hills: Layout['hills'], p: Pt): number {
  let h = 0;
  for (const q of hills) h += q.h * Math.exp(-((p.x - q.x) ** 2 + (p.y - q.y) ** 2) / (q.r * q.r));
  return h;
}
const along = (l: Lane, list: number[], s: number): number => list[Math.max(0, Math.min(list.length - 1, Math.round((s / l.total) * (list.length - 1))))];
/** Steepness of the path at s. */
export const gradeAt = (l: Lane, s: number): number => along(l, l.grade, s);
/** How fast anyone walks at s because of mud, a bridge or paving. */
export const paceAt = (l: Lane, s: number): number => along(l, l.pace, s);
/** Where a lane passes a point of the road, or null if it does not. */
export function meetsAt(l: Lane, p: Pt): number | null {
  const i = nearest(l.path, p);
  return (l.path[i].x - p.x) ** 2 + (l.path[i].y - p.y) ** 2 < 36 ? l.pathLen[i] : null;
}

/** Position along a lane, s measured from the spawn. Returns [x, y, dx, dy]. */
export function pointOnPath(l: Lane, s: number): [number, number, number, number] {
  const target = Math.max(0, Math.min(l.total, s));
  let lo = 0, hi = l.pathLen.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (l.pathLen[m] < target) lo = m + 1; else hi = m; }
  const p = l.path[lo], q = l.path[Math.min(l.path.length - 1, lo + 3)];
  return [p.x, p.y, q.x - p.x, q.y - p.y];
}

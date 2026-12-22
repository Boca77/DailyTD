// The daily map in fixed world coordinates, so every player and every screen
// size gets exactly the same road, defender spots and distances. The renderer may
// turn the whole map a quarter turn for wide screens; the rules never notice.
import { rng } from '../art/pixel';
import { HILL } from './config';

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
/** Straight approach in front of the gate, kept free of spots so the castle has room. */
const AVENUE = 92;

export type Layout = {
  seed: number;
  groundTop: number;
  gate: Pt;
  /** dense polyline from the gate down past the bottom edge (for drawing) */
  road: Pt[];
  roadHalf: number;
  /** path enemies walk: from the spawn at the bottom to the gate */
  path: Pt[];
  pathLen: number[];
  total: number;
  spots: Pt[];
  /** steepness of the path at each point, > 0 = uphill */
  grade: number[];
  /** spots on high ground */
  high: boolean[];
  /** hills and hollows the road runs over; distances stay flat */
  hills: (Pt & { r: number; h: number })[];
  /** straight flight line for flying enemies */
  flyFrom: Pt;
};

export function generateLayout(seed: number): Layout {
  const W = WORLD_W, H = WORLD_H;
  const r = rng(seed);
  const groundTop = 70;
  const gate = { x: W / 2, y: groundTop + 74 };

  // straight down the avenue, then in wide bends like a river: the heading swings from
  // side to side as a sine, so no turn is ever sharp
  const road: Pt[] = [];
  const p = { x: W / 2, y: gate.y + 2 }, between: Pt[] = [];
  for (; p.y < gate.y + AVENUE; p.y++) road.push({ ...p });
  let side = r() < 0.5 ? -1 : 1;
  for (let bend = 0; p.y < H + 30; bend++) {
    const swing = bend ? 0.88 + r() * 0.2 : 0.75, goal = W / 2 + side * (62 + r() * 40);
    // sideways progress per step, to find how long the bend must be to reach its goal
    let across = 0;
    for (let k = 0; k < 40; k++) across += Math.sin(swing * Math.sin((Math.PI * (k + 0.5)) / 40)) / 40;
    const long = Math.max(bend ? 170 : 120, Math.min(270, Math.abs(goal - p.x) / across));
    for (let q = 0; q < long && p.y < H + 30; q++) {
      const a = side * swing * Math.sin((Math.PI * q) / long);
      p.x += Math.sin(a); p.y += Math.cos(a);
      if (q === Math.floor(long / 2)) between.push({ ...p });
      road.push({ ...p });
    }
    side = -side;
  }
  for (; p.y < H + 400; p.y++) road.push({ ...p });
  const roadHalf = 10;

  // enemies start just below the world's bottom edge
  const path = road.filter((p) => p.y <= H + 24).reverse();
  const pathLen = [0];
  for (let i = 1; i < path.length; i++) pathLen.push(pathLen[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
  const total = pathLen[pathLen.length - 1];

  // defender spots beside the road, alternating sides
  const dist = roadDistance(W, H, road, 60);
  const distAt = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 1e6 : dist[Math.floor(y) * W + Math.floor(x)]);
  const spots: Pt[] = [];
  let flip = 1;
  for (let s = 34; s < total - 40; s += 37 + r() * 9) {
    const i = pathLen.findIndex((l) => l >= s);
    const a = path[Math.max(0, i - 3)], b = path[Math.min(path.length - 1, i + 3)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
    for (const sgn of [flip, -flip]) {
      const p = { x: Math.round(path[i].x + nx * sgn * (roadHalf + 20)), y: Math.round(path[i].y + ny * sgn * (roadHalf + 20)) };
      if (p.x < 20 || p.x > W - 20 || p.y > H - 24 || p.y < gate.y + AVENUE + 14) continue;
      if (distAt(p.x, p.y) < roadHalf + 14) continue;
      if (spots.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 38)) continue;
      spots.push(p);
      break;
    }
    flip = -flip;
  }

  // up and down along the road
  const hr = rng(seed ^ 0x2c1b3c6d), hills: Layout['hills'] = [];
  // a crest on every stretch between two bends, where the road is straightest, so it never
  // sharpens a turn (lower next to the level ground of the castle); and a shallow dip in the bends
  for (const [k, q] of between.entries()) {
    hills.push({ x: q.x, y: q.y, r: 60 + hr() * 8, h: (k ? 34 : 18) + hr() * 8 });
    const n = between[k + 1];
    if (n) { const m = road.reduce((a, c) => (Math.abs(c.y - (q.y + n.y) / 2) < Math.abs(a.y - (q.y + n.y) / 2) ? c : a)); hills.push({ x: m.x, y: m.y, r: 48, h: -10 - hr() * 4 }); }
  }
  // and a rise off to the side here and there
  for (let k = 0; k < 4; k++) hills.push({ x: hr() * W, y: gate.y + AVENUE + hr() * (H - gate.y - AVENUE), r: 40 + hr() * 20, h: 10 + hr() * 10 });

  const lift = (p: Pt) => heightAt(hills, p);
  const grade = path.map((_, i) => { const a = Math.max(0, i - 4), b = Math.min(path.length - 1, i + 4); return (lift(path[b]) - lift(path[a])) / (pathLen[b] - pathLen[a]); });
  const high = spots.map((p) => lift(p) >= HILL.high);

  return { seed, grade, high, groundTop, gate, road, roadHalf, path, pathLen, total, spots, hills, flyFrom: { x: W / 2 + (r() < 0.5 ? -1 : 1) * 120, y: H + 40 } };
}

/** How high the ground is at a point of the map. */
export function heightAt(hills: Layout['hills'], p: Pt): number {
  let h = 0;
  for (const q of hills) h += q.h * Math.exp(-((p.x - q.x) ** 2 + (p.y - q.y) ** 2) / (q.r * q.r));
  return h;
}
/** Steepness of the path at s. */
export const gradeAt = (l: Layout, s: number): number => l.grade[Math.max(0, Math.min(l.grade.length - 1, Math.round((s / l.total) * (l.grade.length - 1))))];

/** Position along the walking path, s measured from the spawn. Returns [x, y, dx, dy]. */
export function pointOnPath(l: Layout, s: number): [number, number, number, number] {
  const target = Math.max(0, Math.min(l.total, s));
  let lo = 0, hi = l.pathLen.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (l.pathLen[m] < target) lo = m + 1; else hi = m; }
  const p = l.path[lo], q = l.path[Math.min(l.path.length - 1, lo + 3)];
  return [p.x, p.y, q.x - p.x, q.y - p.y];
}

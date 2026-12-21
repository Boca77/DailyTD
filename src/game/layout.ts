// The daily map in fixed world coordinates, so every player and every screen
// size gets exactly the same road, defender spots and distances. The renderer may
// turn the whole map a quarter turn for wide screens; the rules never notice.
import { rng } from '../art/pixel';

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
  /** straight flight line for flying enemies */
  flyFrom: Pt;
};

export function generateLayout(seed: number): Layout {
  const W = WORLD_W, H = WORLD_H;
  const r = rng(seed);
  const groundTop = 70;
  const gate = { x: W / 2, y: groundTop + 74 };

  const pts: Pt[] = [{ x: W / 2, y: gate.y + 2 }, { x: W / 2, y: gate.y + AVENUE }];
  const amp = 108;
  const n = 4;
  let side = r() < 0.5 ? -1 : 1;
  for (let i = 1; i <= n; i++) {
    const y = gate.y + AVENUE + ((H + 30 - gate.y - AVENUE) * i) / n;
    pts.push({ x: W / 2 + side * amp * (0.55 + r() * 0.45), y });
    side = -side;
  }
  pts.push({ x: pts[pts.length - 1].x, y: H + 400 });

  const road: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const steps = Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y));
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      road.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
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
  for (let s = 40; s < total - 40; s += 52 + r() * 14) {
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

  return { seed, groundTop, gate, road, roadHalf, path, pathLen, total, spots, flyFrom: { x: W / 2 + (r() < 0.5 ? -1 : 1) * 120, y: H + 40 } };
}

/** Position along the walking path, s measured from the spawn. Returns [x, y, dx, dy]. */
export function pointOnPath(l: Layout, s: number): [number, number, number, number] {
  const target = Math.max(0, Math.min(l.total, s));
  let lo = 0, hi = l.pathLen.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (l.pathLen[m] < target) lo = m + 1; else hi = m; }
  const p = l.path[lo], q = l.path[Math.min(l.path.length - 1, lo + 3)];
  return [p.x, p.y, q.x - p.x, q.y - p.y];
}

// Full-page living kingdom: sky, mountains, isometric field, road, towers,
// marching enemies and the keep. For now it runs as an auto-playing showcase
// of the art; the real game logic will drive the same renderer.

import { SPRITES } from '../art/index';
import { rng } from '../art/pixel';
import { cloud, grassTile, keep, oakTree, pineTree, plotTile, roadTile } from '../art/scenery';
import { buildAnim, drawAnim, pixelEllipse, toImage, type Anim, type Img } from './spriteCache';

type Pt = { gx: number; gy: number };
type EnemyType = 'goblin' | 'orc' | 'cyclops';
type TowerType = 'archer' | 'mage' | 'icewizard';

const ENEMY_STATS: Record<EnemyType, { speed: number; hp: number; shadow: number }> = {
  goblin: { speed: 1.7, hp: 3, shadow: 5 },
  orc: { speed: 1.05, hp: 7, shadow: 7 },
  cyclops: { speed: 0.7, hp: 14, shadow: 10 },
};
const TOWER_STATS: Record<TowerType, { cooldown: number; dmg: number; range: number; shot: string; muzzle: number }> = {
  archer: { cooldown: 650, dmg: 1, range: 78, shot: 'arrow', muzzle: 40 },
  mage: { cooldown: 1300, dmg: 2.5, range: 70, shot: 'magicBolt', muzzle: 50 },
  icewizard: { cooldown: 1000, dmg: 1, range: 66, shot: 'iceShard', muzzle: 36 },
};
const SPAWN_ORDER: EnemyType[] = ['goblin', 'goblin', 'orc', 'goblin', 'goblin', 'cyclops', 'orc', 'goblin'];

type Enemy = { type: EnemyType; dist: number; hp: number; slowUntil: number; offset: number; x: number; y: number; flip: boolean };
type Shot = { kind: string; x: number; y: number; target: Enemy; dmg: number; slow: boolean };
type Puff = { x: number; y: number; t0: number; color: string };
type Decor = { gx: number; gy: number; img: Img };
type Plot = Pt & { tower: TowerType; cd: number; offset: number };

export class KingdomScene {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private low = document.createElement('canvas');
  private lctx = this.low.getContext('2d')!;
  private W = 0;
  private H = 0;
  private scale = 1;
  private raf = 0;
  private last = 0;

  private anims = new Map<string, Anim>();
  private tiles = { grass: [] as Img[], road: [] as Img[], plot: null as unknown as Img };
  private trees: Img[] = [];
  private cloudImgs: Img[] = [];
  private keepAnim!: Anim;

  private horizon = 0;
  private ox = 0;
  private oy = 0;
  private path: Pt[] = [];
  private pathSet = new Set<string>();
  private plots: Plot[] = [];
  private decor: Decor[] = [];
  private clouds: { x: number; y: number; v: number; img: Img }[] = [];
  private mountains: { far: number[]; near: number[] } = { far: [], near: [] };

  private enemies: Enemy[] = [];
  private shots: Shot[] = [];
  private puffs: Puff[] = [];
  private spawnTimer = 0;
  private spawnIdx = 0;
  private dragon = { x: -999, next: 6000, flip: false };

  /** Reserve this many CSS px at the bottom for the action button. */
  bottomInset = 64;

  constructor(canvas: HTMLCanvasElement, private seed = 1) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    for (const s of SPRITES) this.anims.set(s.id, buildAnim(s.draw, s.frames, s.frameMs, s.anchorY));
    this.tiles.grass = Array.from({ length: 8 }, (_, i) => toImage(grassTile(i)));
    this.tiles.road = Array.from({ length: 4 }, (_, i) => toImage(roadTile(i)));
    this.tiles.plot = toImage(plotTile());
    this.trees = [0, 1].map((v) => toImage(pineTree(v))).concat([0, 1, 2].map((v) => toImage(oakTree(v))));
    this.cloudImgs = Array.from({ length: 5 }, (_, i) => toImage(cloud(i)));
    this.keepAnim = buildAnim((f) => keep(5, f), 2, 500, 78);
  }

  start(): void {
    this.resize();
    window.addEventListener('resize', this.resize);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
  }

  private resize = (): void => {
    const dpr = window.devicePixelRatio || 1;
    const devW = Math.round(window.innerWidth * dpr);
    const devH = Math.round(window.innerHeight * dpr);
    // aim for ~210 logical px across a phone and ~260 logical px tall on desktop
    this.scale = Math.max(1, Math.round(Math.min(devW / 210, devH / 260)));
    this.W = Math.ceil(devW / this.scale);
    this.H = Math.ceil(devH / this.scale);
    this.canvas.width = this.W * this.scale;
    this.canvas.height = this.H * this.scale;
    this.canvas.style.width = `${(this.W * this.scale) / dpr}px`;
    this.canvas.style.height = `${(this.H * this.scale) / dpr}px`;
    this.low.width = this.W;
    this.low.height = this.H;
    this.layout();
  };

  private toScreen(gx: number, gy: number): [number, number] {
    return [this.ox + (gx - gy) * 16, this.oy + (gx + gy) * 8];
  }

  private layout(): void {
    const r = rng(this.seed);
    const { W, H } = this;
    const bottom = H - Math.ceil((this.bottomInset * (window.devicePixelRatio || 1)) / this.scale);
    this.horizon = Math.round(H * 0.3);
    this.ox = Math.round(W / 2);
    this.oy = this.horizon + 14;

    // road: zig-zag down the screen along the two iso axes
    const keepY = bottom - 34;
    const steps = Math.max(8, Math.floor((keepY - this.oy) / 8));
    const maxD = Math.max(2, Math.floor((W / 2 - 40) / 16));
    const path: Pt[] = [{ gx: 0, gy: 0 }];
    let gx = 0, gy = 0, axis = r() < 0.5 ? 0 : 1, run = 0, runLen = 2 + Math.floor(r() * 3);
    while (gx + gy < steps) {
      const nd = gx - gy + (axis === 0 ? 1 : -1);
      if (run >= runLen || Math.abs(nd) > maxD) {
        axis = 1 - axis;
        run = 0;
        runLen = 2 + Math.floor(r() * 4);
        continue;
      }
      if (axis === 0) gx++; else gy++;
      run++;
      path.push({ gx, gy });
    }
    this.path = path;
    this.pathSet = new Set(path.map((p) => `${p.gx},${p.gy}`));
    const end = path[path.length - 1];

    // tower plots next to the road
    const taken = new Set(this.pathSet);
    const near = (p: Pt) => `${p.gx},${p.gy}`;
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) taken.add(near({ gx: end.gx + i, gy: end.gy + j }));
    const order: TowerType[] = ['archer', 'mage', 'icewizard'];
    this.plots = [];
    for (let i = 3; i < path.length - 3; i += 4 + Math.floor(r() * 2)) {
      const p = path[i];
      const cands: Pt[] = [
        { gx: p.gx + 1, gy: p.gy - 1 }, { gx: p.gx - 1, gy: p.gy + 1 },
        { gx: p.gx + 1, gy: p.gy }, { gx: p.gx, gy: p.gy + 1 },
        { gx: p.gx - 1, gy: p.gy }, { gx: p.gx, gy: p.gy - 1 },
      ].filter((c) => !taken.has(near(c)) && Math.abs(c.gx - c.gy) <= maxD + 1);
      if (!cands.length) continue;
      const c = cands[Math.floor(r() * cands.length)];
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) taken.add(near({ gx: c.gx + a, gy: c.gy + b }));
      this.plots.push({ ...c, tower: order[this.plots.length % 3], cd: 0, offset: Math.floor(r() * 1000) });
    }

    // trees: a dense tree line at the horizon, scattered elsewhere
    this.decor = [];
    const sMax = Math.ceil((H - this.oy) / 8) + 4;
    const dMax = Math.ceil(W / 32) + 2;
    for (let s = -3; s <= sMax; s++) {
      for (let d = -dMax; d <= dMax; d++) {
        if ((s + d) % 2 !== 0) continue;
        const tx = (s + d) / 2, ty = (s - d) / 2;
        if (taken.has(near({ gx: tx, gy: ty }))) continue;
        const nearRoad = this.path.some((p) => Math.abs(p.gx - tx) + Math.abs(p.gy - ty) <= 1);
        if (nearRoad) continue;
        const [sx] = this.toScreen(tx, ty);
        const edge = Math.abs(sx - W / 2) > W / 2 - 30;
        const chance = s < 0 ? 0.9 : edge ? 0.35 : 0.1;
        if (r() < chance) this.decor.push({ gx: tx, gy: ty, img: this.trees[s < 1 ? Math.floor(r() * 2) : Math.floor(r() * this.trees.length)] });
      }
    }

    // mountains (column heights)
    const ridge = (n: number, hMin: number, hMax: number, seed: number) => {
      const rr = rng(seed);
      const peaks = Array.from({ length: n }, () => ({ x: rr() * W, h: hMin + rr() * (hMax - hMin), s: 0.5 + rr() * 0.4 }));
      return Array.from({ length: W }, (_, x) => Math.max(0, ...peaks.map((p) => p.h - Math.abs(x - p.x) * p.s)));
    };
    this.mountains = {
      far: ridge(Math.ceil(W / 40), this.horizon * 0.25, this.horizon * 0.55, this.seed + 7),
      near: ridge(Math.ceil(W / 50), this.horizon * 0.12, this.horizon * 0.3, this.seed + 9),
    };

    this.clouds = Array.from({ length: Math.ceil(W / 60) + 2 }, (_, i) => ({
      x: r() * W,
      y: 6 + r() * (this.horizon * 0.6),
      v: 1.5 + r() * 3,
      img: this.cloudImgs[i % this.cloudImgs.length],
    }));

    this.enemies = [];
    this.shots = [];
  }

  private posOnPath(dist: number): [number, number, number] {
    const i = Math.max(0, Math.min(this.path.length - 2, Math.floor(dist)));
    const f = Math.max(0, dist - i);
    const a = this.path[i], b = this.path[i + 1];
    const gx = a.gx + (b.gx - a.gx) * f, gy = a.gy + (b.gy - a.gy) * f;
    const [x, y] = this.toScreen(gx, gy);
    const dx = (b.gx - a.gx) - (b.gy - a.gy);
    return [x, y, dx];
  }

  private tick = (now: number): void => {
    const dt = Math.min(50, now - this.last);
    this.last = now;
    this.update(now, dt);
    this.draw(now);
    this.raf = requestAnimationFrame(this.tick);
  };

  private update(t: number, dt: number): void {
    // spawn
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const type = SPAWN_ORDER[this.spawnIdx++ % SPAWN_ORDER.length];
      this.enemies.push({ type, dist: 0, hp: ENEMY_STATS[type].hp, slowUntil: 0, offset: Math.random() * 1000, x: 0, y: 0, flip: false });
      this.spawnTimer = 1300 + Math.random() * 700;
    }
    // move
    for (const e of this.enemies) {
      const slow = t < e.slowUntil ? 0.5 : 1;
      e.dist += (ENEMY_STATS[e.type].speed * slow * dt) / 1000;
      const [x, y, dx] = this.posOnPath(e.dist);
      e.x = x; e.y = y; e.flip = dx < 0;
    }
    this.enemies = this.enemies.filter((e) => e.dist < this.path.length - 1.2 && e.hp > 0);

    // towers fire
    for (const p of this.plots) {
      p.cd -= dt;
      if (p.cd > 0) continue;
      const st = TOWER_STATS[p.tower];
      const [tx, ty] = this.toScreen(p.gx, p.gy);
      let best: Enemy | null = null;
      for (const e of this.enemies) {
        const d = Math.hypot(e.x - tx, (e.y - ty) * 1.6);
        if (d < st.range && (!best || e.dist > best.dist)) best = e;
      }
      if (!best) continue;
      p.cd = st.cooldown;
      this.shots.push({ kind: st.shot, x: tx, y: ty - st.muzzle, target: best, dmg: st.dmg, slow: p.tower === 'icewizard' });
    }

    // projectiles home in
    const speed = 0.16 * dt;
    for (const s of this.shots) {
      const tx = s.target.x, ty = s.target.y - 8;
      const d = Math.hypot(tx - s.x, ty - s.y);
      if (d <= speed) {
        s.target.hp -= s.dmg;
        if (s.slow) s.target.slowUntil = t + 1200;
        const color = s.kind === 'arrow' ? '#f4f0e6' : s.kind === 'iceShard' ? '#a6e6f7' : '#f0a6ff';
        this.puffs.push({ x: tx, y: ty, t0: t, color });
        if (s.target.hp <= 0) this.puffs.push({ x: s.target.x, y: s.target.y - 6, t0: t, color: '#ffffff' });
        s.dmg = -1;
      } else {
        s.x += ((tx - s.x) / d) * speed;
        s.y += ((ty - s.y) / d) * speed;
      }
    }
    this.shots = this.shots.filter((s) => s.dmg >= 0 && this.enemies.includes(s.target));
    this.puffs = this.puffs.filter((p) => t - p.t0 < 300);

    // clouds + dragon flyby
    for (const c of this.clouds) {
      c.x += (c.v * dt) / 1000;
      if (c.x > this.W + 10) c.x = -c.img.width - 10;
    }
    this.dragon.next -= dt;
    if (this.dragon.next <= 0 && this.dragon.x === -999) {
      this.dragon.flip = Math.random() < 0.5;
      this.dragon.x = this.dragon.flip ? this.W + 40 : -40;
    }
    if (this.dragon.x !== -999) {
      this.dragon.x += ((this.dragon.flip ? -1 : 1) * 34 * dt) / 1000;
      if (this.dragon.x < -60 || this.dragon.x > this.W + 60) {
        this.dragon.x = -999;
        this.dragon.next = 14000;
      }
    }
  }

  private draw(t: number): void {
    const c = this.lctx;
    const { W, H, horizon } = this;
    c.imageSmoothingEnabled = false;

    // sky: banded gradient with a dithered seam between bands
    const bands = ['#4b9fdc', '#5aaae2', '#6ab5e7', '#7cc0eb', '#8fcbee', '#a3d5f1', '#b6def3', '#c8e7f5'];
    const bh = Math.ceil(horizon / bands.length);
    bands.forEach((col, i) => {
      c.fillStyle = col;
      c.fillRect(0, i * bh, W, bh + 1);
      if (i > 0) {
        c.fillStyle = bands[i - 1];
        for (let x = i % 2; x < W; x += 2) c.fillRect(x, i * bh, 1, 1);
      }
    });
    // sun
    const sx = Math.round(W * 0.8), sy = Math.round(horizon * 0.3);
    pixelEllipse(c, sx, sy, 15, 15, 'rgba(255,241,161,0.25)');
    pixelEllipse(c, sx, sy, 11, 11, 'rgba(255,241,161,0.45)');
    pixelEllipse(c, sx, sy, 8, 8, '#fff1a1');
    pixelEllipse(c, sx - 1, sy - 1, 6, 6, '#fff8d6');

    for (const cl of this.clouds) if (cl.y < horizon * 0.35) c.drawImage(cl.img, Math.round(cl.x), Math.round(cl.y));

    // mountains
    const drawRidge = (hs: number[], col: string, snow: string | null, shade: string) => {
      for (let x = 0; x < W; x++) {
        const h = Math.round(hs[x]);
        if (h <= 0) continue;
        const slopeRight = x > 0 && hs[x] < hs[x - 1];
        c.fillStyle = slopeRight ? shade : col;
        c.fillRect(x, horizon + 14 - h, 1, h);
        if (snow && h > horizon * 0.33) {
          c.fillStyle = snow;
          c.fillRect(x, horizon + 14 - h, 1, Math.min(4, h - horizon * 0.33 + 1));
        }
      }
    };
    drawRidge(this.mountains.far, '#9db7d4', '#eef5fb', '#87a3c4');
    drawRidge(this.mountains.near, '#6f93b7', null, '#5e81a6');

    for (const cl of this.clouds) if (cl.y >= horizon * 0.35) c.drawImage(cl.img, Math.round(cl.x), Math.round(cl.y));

    // ground tiles
    c.fillStyle = '#3f7838';
    c.fillRect(0, horizon + 8, W, H);
    const sMax = Math.ceil((H - this.oy) / 8) + 2;
    const dMax = Math.ceil(W / 32) + 1;
    const plotKeys = new Set(this.plots.map((p) => `${p.gx},${p.gy}`));
    for (let s = -3; s <= sMax; s++) {
      for (let d = -dMax; d <= dMax; d++) {
        if ((s + d) % 2 !== 0) continue;
        const gx = (s + d) / 2, gy = (s - d) / 2;
        const [x, y] = this.toScreen(gx, gy);
        const key = `${gx},${gy}`;
        const h = Math.abs((gx * 73856093) ^ (gy * 19349663));
        const img = this.pathSet.has(key)
          ? this.tiles.road[h % this.tiles.road.length]
          : plotKeys.has(key)
            ? this.tiles.plot
            : this.tiles.grass[h % this.tiles.grass.length];
        c.drawImage(img, x - 16, y - 8);
      }
    }
    // road entrance: a dark mountain gate at the top of the road
    const [gx0, gy0] = this.toScreen(this.path[0].gx, this.path[0].gy);
    pixelEllipse(c, gx0, gy0 - 7, 12, 10, '#433f55');
    pixelEllipse(c, gx0 - 1, gy0 - 8, 10, 8, '#68637a');
    pixelEllipse(c, gx0, gy0 - 6, 8, 7, '#1b1626');
    c.fillStyle = '#433f55';
    c.fillRect(gx0 - 12, gy0 - 7, 4, 8);
    c.fillRect(gx0 + 8, gy0 - 7, 4, 8);
    c.fillStyle = '#1b1626';
    c.fillRect(gx0 - 8, gy0 - 6, 16, 5);
    c.fillStyle = '#9590a3';
    c.fillRect(gx0 - 2, gy0 - 17, 3, 2);

    // y-sorted objects
    type Obj = { y: number; draw: () => void };
    const objs: Obj[] = [];
    for (const d of this.decor) {
      const [x, y] = this.toScreen(d.gx, d.gy);
      if (y < horizon - 40 || y > H + 40) continue;
      objs.push({ y, draw: () => c.drawImage(d.img, Math.round(x - d.img.width / 2), Math.round(y - d.img.height + 3)) });
    }
    for (const p of this.plots) {
      const [x, y] = this.toScreen(p.gx, p.gy);
      const a = this.anims.get(p.tower)!;
      objs.push({ y, draw: () => drawAnim(c, a, t, x, y, false, p.offset) });
    }
    for (const e of this.enemies) {
      const a = this.anims.get(e.type)!;
      objs.push({
        y: e.y,
        draw: () => {
          pixelEllipse(c, e.x, e.y + 1, ENEMY_STATS[e.type].shadow, 2, 'rgba(27,22,38,0.35)');
          drawAnim(c, a, t, e.x, e.y + 1, e.flip, e.offset);
          if (t < e.slowUntil) { c.fillStyle = 'rgba(166,230,247,0.8)'; c.fillRect(Math.round(e.x) - 3, Math.round(e.y) - 1, 7, 1); }
          // health pip bar
          const max = ENEMY_STATS[e.type].hp;
          if (e.hp < max) {
            const w = 10;
            c.fillStyle = '#1b1626';
            c.fillRect(Math.round(e.x - w / 2) - 1, Math.round(e.y - a.anchorY - 4), w + 2, 3);
            c.fillStyle = '#f0735a';
            c.fillRect(Math.round(e.x - w / 2), Math.round(e.y - a.anchorY - 3), Math.max(1, Math.round((w * e.hp) / max)), 1);
          }
        },
      });
    }
    const end = this.path[this.path.length - 1];
    const [kx, ky] = this.toScreen(end.gx + 1, end.gy + 1);
    objs.push({ y: ky, draw: () => drawAnim(c, this.keepAnim, t, kx, ky) });
    objs.sort((a, b) => a.y - b.y);
    for (const o of objs) o.draw();

    // projectiles
    for (const s of this.shots) {
      const a = this.anims.get(s.kind)!;
      const flip = s.target.x < s.x;
      drawAnim(c, a, t, s.x, s.y + a.h / 2, flip);
    }
    for (const p of this.puffs) {
      const k = (t - p.t0) / 300;
      c.fillStyle = p.color;
      const r = Math.round(1 + k * 4);
      for (const [dx, dy] of [[-r, 0], [r, 0], [0, -r], [0, r]]) c.fillRect(Math.round(p.x + dx), Math.round(p.y + dy), 1, 1);
    }

    // dragon flyby with ground shadow
    if (this.dragon.x !== -999) {
      const a = this.anims.get('dragon')!;
      const dy = Math.round(horizon + 22 + Math.sin(t / 600) * 4);
      pixelEllipse(c, this.dragon.x, dy + 70, 18, 3, 'rgba(27,22,38,0.25)');
      drawAnim(c, a, t, this.dragon.x, dy, this.dragon.flip);
    }

    // blit to screen, crisp
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.drawImage(this.low, 0, 0, W * this.scale, H * this.scale);
  }
}

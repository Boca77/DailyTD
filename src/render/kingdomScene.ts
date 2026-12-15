// Full-page living kingdom in 3/4 top-down view. The castle sits at the top
// against the sky; the road winds down out of the forest at the bottom.
// For now it auto-plays as a showcase; the game logic will drive the same renderer.

import { SPRITES } from '../art/index';
import { LitCanvas, fbm, makeNoise, rng, type Ramp } from '../art/pixel';
import { C, SKY } from '../art/palette';
import { castle } from '../art/scenery';
import { rock, tree, type TreeKind } from '../art/foliage';
import { buildAnim, drawAnim, pixelEllipse, toImage, type Anim, type GlowQueue, type Img, type LightQueue } from './spriteCache';
import { paintTerrain, roadDistance, type Pt } from './terrain';

export type Mood = 'day' | 'dusk' | 'night';

type EnemyType = 'goblin' | 'orc' | 'cyclops';
type DefType = 'archer' | 'mage' | 'icewizard';

const ENEMY: Record<EnemyType, { speed: number; hp: number; shadow: number }> = {
  goblin: { speed: 26, hp: 3, shadow: 6 },
  orc: { speed: 17, hp: 7, shadow: 9 },
  cyclops: { speed: 11, hp: 16, shadow: 13 },
};
const DEF: Record<DefType, { cooldown: number; dmg: number; range: number; shot: string; muzzle: [number, number] }> = {
  archer: { cooldown: 700, dmg: 1, range: 95, shot: 'arrow', muzzle: [10, 21] },
  mage: { cooldown: 1400, dmg: 2.5, range: 85, shot: 'magicBolt', muzzle: [10, 26] },
  icewizard: { cooldown: 1100, dmg: 1, range: 80, shot: 'iceShard', muzzle: [10, 46] },
};
const SPAWN: EnemyType[] = ['goblin', 'goblin', 'orc', 'goblin', 'goblin', 'cyclops', 'orc', 'goblin'];

type Enemy = { type: EnemyType; s: number; hp: number; slowUntil: number; offset: number; x: number; y: number; flip: boolean };
type Defender = Pt & { type: DefType; cd: number; offset: number; flip: boolean; attackUntil: number };
type Shot = { kind: string; x: number; y: number; target: Enemy; dmg: number; slow: boolean };
type Spark = { x: number; y: number; t0: number; color: string };
type Prop = Pt & { img: Img; glow?: Img | null };
type Mote = { x: number; y: number; vx: number; vy: number; phase: number };

export class KingdomScene {
  private ctx: CanvasRenderingContext2D;
  private low = document.createElement('canvas');
  private c = this.low.getContext('2d')!;
  private W = 0;
  private H = 0;
  private scale = 1;
  private raf = 0;
  private last = 0;

  private anims = new Map<string, Anim>();
  private castleAnim!: Anim;
  private treePool: { img: Img; w: number; h: number; kind: TreeKind; ramp: string }[] = [];
  private rockImgs: Img[] = [];

  // per-layout
  private skyImg!: Img;
  private terrainImg!: Img;
  private shaftImg!: Img;
  private fogImg!: Img;
  private vignetteImg!: Img;
  private groundTop = 0;
  private castlePos: Pt = { x: 0, y: 0 };
  private road: Pt[] = [];
  private roadLen: number[] = [];
  private props: Prop[] = [];
  private foreground: Prop[] = [];
  private defenders: Defender[] = [];
  private clouds: { x: number; y: number; v: number; img: Img }[] = [];
  private motes: Mote[] = [];

  // simulation
  private enemies: Enemy[] = [];
  private shots: Shot[] = [];
  private sparks: Spark[] = [];
  private spawnTimer = 0;
  private spawnIdx = 0;
  private dragon = { x: -999, y: 0, next: 5000, flip: false };

  bottomInset = 70;

  constructor(private canvas: HTMLCanvasElement, private seed = 1, public mood: Mood = 'day') {
    this.ctx = canvas.getContext('2d')!;
    for (const s of SPRITES) this.anims.set(s.id, buildAnim(s.draw, s.frames, s.frameMs, s.anchorY));
    this.castleAnim = buildAnim((f) => castle(5, f), 2, 450, 124);
    const ramps: [string, Ramp][] = [['green', C.leafGreen], ['teal', C.leafTeal], ['purple', C.leafPurple], ['autumn', C.leafAutumn]];
    let k = 0;
    for (const [name, ramp] of ramps) {
      for (const kind of ['oak', 'oak', 'tall', 'pine', 'bush', 'bush'] as TreeKind[]) {
        if (kind === 'pine' && name === 'purple') continue;
        const size = kind === 'bush' ? 0.8 + (k % 3) * 0.2 : 0.9 + (k % 3) * 0.15;
        const pc = tree(kind, ramp, 100 + k++, size);
        this.treePool.push({ img: toImage(pc), w: pc.w, h: pc.h, kind, ramp: name });
      }
    }
    this.rockImgs = [rock(1), rock(2, 1.3), rock(3, 0.8)].map(toImage);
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
    this.scale = Math.max(1, Math.round(Math.min(devW / 380, devH / 380)));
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

  // ------------------------------------------------------------------ layout

  private layout(): void {
    const { W, H } = this;
    const r = rng(this.seed);
    const dpr = window.devicePixelRatio || 1;
    const bottom = H - Math.ceil((this.bottomInset * dpr) / this.scale);
    this.groundTop = Math.round(Math.max(60, H * 0.15));
    const gateY = this.groundTop + 74;
    this.castlePos = { x: Math.round(W / 2), y: gateY };

    // road: Catmull-Rom through waypoints from the gate down past the bottom edge
    const pts: Pt[] = [{ x: W / 2, y: gateY + 2 }, { x: W / 2, y: gateY + 26 }];
    const amp = Math.min(W * 0.3, 150);
    const n = Math.max(3, Math.round((H - gateY) / 120));
    let side = r() < 0.5 ? -1 : 1;
    for (let i = 1; i <= n; i++) {
      const y = gateY + 26 + ((H + 40 - gateY - 26) * i) / n;
      pts.push({ x: W / 2 + side * amp * (0.6 + r() * 0.4), y });
      side = -side;
    }
    pts.push({ x: pts[pts.length - 1].x, y: H + 80 });
    this.road = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      const steps = Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y));
      for (let s = 0; s < steps; s++) {
        const t = s / steps, t2 = t * t, t3 = t2 * t;
        this.road.push({
          x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
          y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
        });
      }
    }
    this.roadLen = [0];
    for (let i = 1; i < this.road.length; i++) this.roadLen.push(this.roadLen[i - 1] + Math.hypot(this.road[i].x - this.road[i - 1].x, this.road[i].y - this.road[i - 1].y));
    const roadHalf = W < 500 ? 10 : 12;
    const dist = roadDistance(W, H, this.road, 70);
    const distAt = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 1e6 : dist[Math.floor(y) * W + Math.floor(x)]);
    const castleBox = { x0: W / 2 - 90, x1: W / 2 + 90, y0: 0, y1: gateY + 14 };
    const inCastle = (x: number, y: number, pad = 0) => x > castleBox.x0 - pad && x < castleBox.x1 + pad && y < castleBox.y1 + pad;

    // defender spots along the road, alternating sides
    const spots: Pt[] = [];
    const types: DefType[] = ['archer', 'mage', 'icewizard'];
    const total = this.roadLen[this.roadLen.length - 1];
    let flip = 1;
    for (let s = 70; s < total - 40; s += 62 + r() * 20) {
      const i = this.roadLen.findIndex((l) => l >= s);
      const a = this.road[Math.max(0, i - 2)], b = this.road[Math.min(this.road.length - 1, i + 2)];
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
      for (const sgn of [flip, -flip]) {
        const p = { x: this.road[i].x + nx * sgn * (roadHalf + 20), y: this.road[i].y + ny * sgn * (roadHalf + 20) };
        if (p.x < 18 || p.x > W - 18 || p.y > bottom - 10 || inCastle(p.x, p.y, 10)) continue;
        if (distAt(p.x, p.y) < roadHalf + 14) continue;
        if (spots.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 40)) continue;
        spots.push(p);
        break;
      }
      flip = -flip;
    }
    this.defenders = spots.map((p, i) => ({ ...p, type: types[i % 3], cd: 0, offset: Math.floor(r() * 1000), flip: false, attackUntil: 0 }));

    // trees: denser away from the road; regional colour patches like a real forest
    const biome = makeNoise(this.seed + 3);
    this.props = [];
    this.foreground = [];
    const shadows: { x: number; y: number; rx: number; ry: number }[] = [];
    const cell = 20;
    for (let gy = this.groundTop - 10; gy < H + 40; gy += cell * 0.8) {
      for (let gx = -10; gx < W + 20; gx += cell) {
        const x = gx + (r() - 0.5) * cell, y = gy + (r() - 0.5) * cell * 0.8;
        const d = distAt(Math.max(0, Math.min(W - 1, x)), Math.max(0, Math.min(H - 1, y)));
        if (inCastle(x, y, 18) && y > this.groundTop - 10) continue;
        if (d < roadHalf + 16) continue;
        if (spots.some((q) => Math.hypot(q.x - x, (q.y - y) * 1.4) < 30)) continue;
        const open = Math.min(1, (d - roadHalf) / 90);
        const nearHorizon = y < this.groundTop + 10;
        const chance = nearHorizon ? 0.95 : 0.08 + open * 0.8;
        if (r() > chance) continue;
        const bv = fbm(biome, x / 140, y / 140, 2);
        const ramp = bv < 0.4 ? 'teal' : bv < 0.55 ? 'green' : bv < 0.64 ? 'autumn' : bv < 0.7 ? 'green' : 'purple';
        const wantBush = d < roadHalf + 40 && r() < 0.6;
        const pool = this.treePool.filter((t) => t.ramp === ramp && (wantBush ? t.kind === 'bush' : t.kind !== 'bush'));
        const pick = pool[Math.floor(r() * pool.length)] ?? this.treePool[0];
        const prop = { x, y, img: pick.img };
        if (y > bottom + 6) this.foreground.push(prop); else this.props.push(prop);
        shadows.push({ x: x + 4, y: y + 1, rx: pick.w * 0.42, ry: pick.w * 0.16 });
      }
    }
    // rocks
    for (let k = 0; k < Math.round(W * H / 30000); k++) {
      const x = r() * W, y = this.groundTop + 20 + r() * (H - this.groundTop);
      if (distAt(x, y) < roadHalf + 6 || inCastle(x, y, 10)) continue;
      this.props.push({ x, y, img: this.rockImgs[k % this.rockImgs.length] });
    }
    shadows.push({ x: W / 2, y: gateY - 2, rx: 84, ry: 10 });

    // static layers
    const tImg = paintTerrain({ W, H, seed: this.seed, groundTop: this.groundTop, road: this.road, roadHalf, spots, shadows }, dist);
    this.terrainImg = this.canvasFrom(tImg);
    this.skyImg = this.paintSky();
    this.shaftImg = this.paintShafts();
    this.fogImg = this.paintFog();
    this.vignetteImg = this.paintVignette();

    this.clouds = Array.from({ length: Math.ceil(W / 90) + 2 }, () => ({
      x: r() * W, y: 4 + r() * this.groundTop * 0.7, v: 1 + r() * 2.5, img: this.paintCloud(r),
    }));
    this.motes = Array.from({ length: Math.round((W * H) / 9000) }, () => ({
      x: r() * W, y: this.groundTop + r() * (H - this.groundTop), vx: (r() - 0.5) * 4, vy: -1 - r() * 3, phase: r() * 6.28,
    }));
    this.enemies = [];
    this.shots = [];
  }

  private canvasFrom(img: ImageData): Img {
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    c.getContext('2d')!.putImageData(img, 0, 0);
    return c;
  }

  private paintSky(): Img {
    const { W } = this;
    const h = this.groundTop + 10;
    const pc = new LitCanvas(W, h);
    const sky = SKY[this.mood];
    const noise = makeNoise(this.seed + 99);
    for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) {
      const t = y / h + (fbm(noise, x / 70, y / 18, 3) - 0.5) * 0.16;
      const v = t * (sky.length - 1) + ((((x & 3) + ((y & 3) << 2)) * 7) % 16 / 16 - 0.5) * 0.8;
      pc.set(x, y, sky[Math.max(0, Math.min(sky.length - 1, Math.round(v)))]);
    }
    // sun / moon
    const bx = Math.round(W * 0.8), by = Math.round(h * 0.32);
    if (this.mood === 'night') {
      pc.ellipse(bx, by, 9, 9, '#e8f0ff');
      pc.ellipse(bx + 2, by - 1, 2, 2, '#c8d4ec');
      pc.ellipse(bx - 3, by + 3, 1.5, 1.5, '#c8d4ec');
      const r = rng(this.seed + 4);
      for (let k = 0; k < W / 3; k++) pc.set(Math.floor(r() * W), Math.floor(r() * h * 0.8), r() < 0.2 ? '#ffffff' : '#8fa0c8');
    } else {
      pc.ellipse(bx, by, 8, 8, this.mood === 'dusk' ? '#fff0a0' : '#fffbe0');
    }
    // distant mountains and hazy far forest
    const ridge = (base: number, amp: number, seed: number, col: string, freq: number) => {
      const nz = makeNoise(seed);
      for (let x = 0; x < W; x++) {
        const top = Math.round(base - fbm(nz, x / freq, 0.5, 3) * amp);
        for (let y = top; y < h; y++) pc.set(x, y, col);
      }
    };
    const far = this.mood === 'night' ? ['#1c2848', '#16203a', '#101830'] : this.mood === 'dusk' ? ['#8a6a8a', '#6a5078', '#4a3a60'] : ['#9ab8d0', '#7a9cb8', '#5a7e98'];
    ridge(h - 18, 40, this.seed + 5, far[0], 60);
    ridge(h - 8, 22, this.seed + 6, far[1], 25);
    ridge(h - 2, 10, this.seed + 7, far[2], 8);
    return toImage(pc);
  }

  private paintCloud(r: () => number): Img {
    const w = 40 + Math.floor(r() * 50), h = 10 + Math.floor(r() * 6);
    const pc = new LitCanvas(w, h);
    const tones = this.mood === 'night' ? ['#2a3a5a', '#22304c'] : this.mood === 'dusk' ? ['#ffd0a0', '#e8907a'] : ['#ffffff', '#dce8f2'];
    const nz = makeNoise(Math.floor(r() * 1000));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const nx = (x - w / 2) / (w / 2), ny = (y - h * 0.6) / (h * 0.6);
      if (nx * nx + ny * ny * 1.5 > 0.7 + nz(x / 6, y / 4) * 0.5) continue;
      pc.set(x, y, y > h * 0.6 ? tones[1] : tones[0]);
    }
    return toImage(pc);
  }

  private paintShafts(): Img {
    const { W, H } = this;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    const r = rng(this.seed + 8);
    const col = this.mood === 'dusk' ? '255,170,90' : '255,240,190';
    for (let k = 0; k < 5; k++) {
      const x = W * (0.1 + r() * 0.9), w = 14 + r() * 30, slant = H * 0.55;
      const grad = g.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, `rgba(${col},0.22)`);
      grad.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w - slant, H); g.lineTo(x - slant, H);
      g.fill();
    }
    // quantize alpha into dithered steps so it stays pixel-art
    const id = g.getImageData(0, 0, W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4 + 3;
      const a = id.data[o] / 255;
      const th = (((x & 3) + ((y & 3) << 2)) * 7 % 16) / 16;
      id.data[o] = a * 6 > th ? Math.round(Math.ceil(a * 6) / 6 * 255 * 0.5) : 0;
    }
    g.putImageData(id, 0, 0);
    return c;
  }

  private paintFog(): Img {
    const { W, H } = this;
    const c = document.createElement('canvas');
    c.width = W * 2; c.height = H;
    const g = c.getContext('2d')!;
    const id = g.createImageData(W * 2, H);
    const nz = makeNoise(this.seed + 12);
    const col = this.mood === 'night' ? [80, 110, 150] : this.mood === 'dusk' ? [240, 190, 170] : [220, 236, 240];
    for (let y = 0; y < H; y++) for (let x = 0; x < W * 2; x++) {
      // tileable horizontally: blend noise at x and x - 2W
      const u = x / (W * 2);
      const v = fbm(nz, x / 50, y / 22, 3) * (1 - u) + fbm(nz, (x - W * 2) / 50, y / 22, 3) * u;
      const band = Math.max(0, 1 - Math.abs(y - (this.groundTop + 6)) / 28) * 0.8 + Math.max(0, (y - H * 0.75) / (H * 0.25)) * 0.5;
      const a = Math.max(0, v - 0.48) * 2.4 * band;
      const th = (((x & 3) + ((y & 3) << 2)) * 7 % 16) / 16;
      const o = (y * W * 2 + x) * 4;
      id.data[o] = col[0]; id.data[o + 1] = col[1]; id.data[o + 2] = col[2];
      id.data[o + 3] = a * 4 > th ? Math.round(Math.min(1, Math.ceil(a * 4) / 4) * 110) : 0;
    }
    g.putImageData(id, 0, 0);
    return c;
  }

  private paintVignette(): Img {
    const { W, H } = this;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(W / 2, H * 0.48, Math.min(W, H) * 0.35, W / 2, H * 0.48, Math.max(W, H) * 0.78);
    grad.addColorStop(0, 'rgba(10,8,28,0)');
    grad.addColorStop(1, this.mood === 'night' ? 'rgba(4,4,16,0.75)' : 'rgba(16,12,36,0.5)');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    return c;
  }

  // ------------------------------------------------------------------ simulation

  private pointAt(s: number): [number, number, number] {
    // s = distance from the bottom end of the road (enemies walk toward the gate)
    const total = this.roadLen[this.roadLen.length - 1];
    const target = Math.max(0, total - s);
    let lo = 0, hi = this.roadLen.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.roadLen[m] < target) lo = m + 1; else hi = m; }
    const p = this.road[lo], q = this.road[Math.max(0, lo - 3)];
    return [p.x, p.y, q.x - p.x];
  }

  private tick = (now: number): void => {
    const dt = Math.min(50, now - this.last);
    this.last = now;
    this.update(now, dt);
    this.draw(now);
    this.raf = requestAnimationFrame(this.tick);
  };

  private update(t: number, dt: number): void {
    const total = this.roadLen[this.roadLen.length - 1];
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const type = SPAWN[this.spawnIdx++ % SPAWN.length];
      this.enemies.push({ type, s: 0, hp: ENEMY[type].hp, slowUntil: 0, offset: Math.random() * 1000, x: 0, y: 0, flip: false });
      this.spawnTimer = 1500 + Math.random() * 900;
    }
    for (const e of this.enemies) {
      e.s += (ENEMY[e.type].speed * (t < e.slowUntil ? 0.5 : 1) * dt) / 1000;
      const [x, y, dx] = this.pointAt(e.s);
      e.x = x; e.y = y;
      if (Math.abs(dx) > 0.3) e.flip = dx < 0;
    }
    this.enemies = this.enemies.filter((e) => e.hp > 0 && e.s < total - 20);

    for (const d of this.defenders) {
      d.cd -= dt;
      const st = DEF[d.type];
      let best: Enemy | null = null;
      for (const e of this.enemies) {
        if (Math.hypot(e.x - d.x, (e.y - d.y) * 1.2) < st.range && (!best || e.s > best.s)) best = e;
      }
      if (!best) continue;
      d.flip = best.x < d.x;
      if (d.cd > 0) continue;
      d.cd = st.cooldown;
      d.attackUntil = t + 340;
      const mx = d.x + (d.flip ? -st.muzzle[0] : st.muzzle[0]);
      this.shots.push({ kind: st.shot, x: mx, y: d.y - st.muzzle[1], target: best, dmg: st.dmg, slow: d.type === 'icewizard' });
    }

    const speed = 0.2 * dt;
    for (const s of this.shots) {
      const tx = s.target.x, ty = s.target.y - 12;
      const d = Math.hypot(tx - s.x, ty - s.y);
      if (d <= speed) {
        s.target.hp -= s.dmg;
        if (s.slow) s.target.slowUntil = t + 1300;
        const color = s.kind === 'arrow' ? '#fffaf0' : s.kind === 'iceShard' ? '#9ce4f8' : '#f0a8ff';
        this.sparks.push({ x: tx, y: ty, t0: t, color });
        s.dmg = -1;
      } else {
        s.x += ((tx - s.x) / d) * speed;
        s.y += ((ty - s.y) / d) * speed;
      }
    }
    this.shots = this.shots.filter((s) => s.dmg >= 0 && this.enemies.includes(s.target));
    this.sparks = this.sparks.filter((p) => t - p.t0 < 320);

    for (const cl of this.clouds) { cl.x += (cl.v * dt) / 1000; if (cl.x > this.W + 10) cl.x = -cl.img.width - 10; }
    for (const m of this.motes) {
      m.x += (m.vx + Math.sin(t / 900 + m.phase) * 3) * dt / 1000;
      m.y += m.vy * dt / 1000;
      if (m.y < this.groundTop) { m.y = this.H; m.x = Math.random() * this.W; }
    }
    this.dragon.next -= dt;
    if (this.dragon.next <= 0 && this.dragon.x === -999) {
      this.dragon.flip = Math.random() < 0.5;
      this.dragon.x = this.dragon.flip ? this.W + 90 : -90;
      this.dragon.y = this.groundTop + 120 + Math.random() * (this.H * 0.3);
    }
    if (this.dragon.x !== -999) {
      this.dragon.x += ((this.dragon.flip ? -1 : 1) * 40 * dt) / 1000;
      if (this.dragon.x < -100 || this.dragon.x > this.W + 100) { this.dragon.x = -999; this.dragon.next = 15000; }
    }
  }

  // ------------------------------------------------------------------ drawing

  private draw(t: number): void {
    const c = this.c;
    const { W, H } = this;
    const glows: GlowQueue = [];
    const lights: LightQueue = [];
    c.imageSmoothingEnabled = false;
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;

    c.drawImage(this.skyImg, 0, 0);
    for (const cl of this.clouds) c.drawImage(cl.img, Math.round(cl.x), Math.round(cl.y));
    c.drawImage(this.terrainImg, 0, 0);

    // dragon shadow lies on the ground under everything else
    if (this.dragon.x !== -999) pixelEllipse(c, this.dragon.x, this.dragon.y + 70, 34, 6, 'rgba(16,12,40,0.28)');

    type Obj = { y: number; draw: () => void };
    const objs: Obj[] = [];
    for (const p of this.props) objs.push({ y: p.y, draw: () => c.drawImage(p.img, Math.round(p.x - p.img.width / 2), Math.round(p.y - p.img.height + 2)) });
    objs.push({ y: this.castlePos.y, draw: () => drawAnim(c, this.castleAnim, t, this.castlePos.x, this.castlePos.y, false, 0, glows, lights) });
    for (const d of this.defenders) {
      const attacking = t < d.attackUntil;
      const a = this.anims.get(attacking ? `${d.type}_attack` : d.type)!;
      objs.push({
        y: d.y,
        draw: () => {
          pixelEllipse(c, d.x, d.y, 9, 3, 'rgba(16,12,40,0.35)');
          drawAnim(c, a, t, d.x, d.y + 1, d.flip, d.offset, glows, lights);
        },
      });
    }
    for (const e of this.enemies) {
      const a = this.anims.get(e.type)!;
      objs.push({
        y: e.y,
        draw: () => {
          pixelEllipse(c, e.x, e.y, ENEMY[e.type].shadow, 2.5, 'rgba(16,12,40,0.35)');
          drawAnim(c, a, t, e.x, e.y + 1, e.flip, e.offset, glows, lights);
          if (t < e.slowUntil) { c.fillStyle = 'rgba(156,228,248,0.85)'; c.fillRect(Math.round(e.x) - 5, Math.round(e.y), 11, 1); }
          const max = ENEMY[e.type].hp;
          if (e.hp < max) {
            const w = 14, top = Math.round(e.y - a.anchorY - 5);
            c.fillStyle = '#141028'; c.fillRect(Math.round(e.x - w / 2) - 1, top, w + 2, 3);
            c.fillStyle = '#e04828'; c.fillRect(Math.round(e.x - w / 2), top + 1, Math.max(1, Math.round((w * e.hp) / max)), 1);
          }
        },
      });
    }
    objs.sort((a, b) => a.y - b.y);
    for (const o of objs) o.draw();

    for (const s of this.shots) {
      const a = this.anims.get(s.kind)!;
      drawAnim(c, a, t, s.x, s.y + a.h / 2, s.target.x < s.x, 0, glows, lights);
    }
    for (const p of this.sparks) {
      const k = (t - p.t0) / 320, r = Math.round(1 + k * 5);
      c.fillStyle = p.color;
      for (const [dx, dy] of [[-r, 0], [r, 0], [0, -r], [0, r], [-r + 1, -r + 1], [r - 1, r - 1]]) c.fillRect(Math.round(p.x + dx), Math.round(p.y + dy), 1, 1);
    }
    if (this.dragon.x !== -999) {
      drawAnim(c, this.anims.get('dragon')!, t, this.dragon.x, this.dragon.y + Math.sin(t / 500) * 3, this.dragon.flip, 0, glows, lights);
    }
    // foreground canopy along the bottom edge
    for (const p of this.foreground) c.drawImage(p.img, Math.round(p.x - p.img.width / 2), Math.round(p.y - p.img.height + 2));

    this.lighting(t, glows, lights);

    this.ctx.imageSmoothingEnabled = false;
    this.ctx.drawImage(this.low, 0, 0, W * this.scale, H * this.scale);
  }

  private lighting(t: number, glows: GlowQueue, lights: LightQueue): void {
    const c = this.c;
    const { W, H } = this;
    const mood = this.mood;

    // colour grade
    if (mood === 'night') {
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = '#4a5aa0';
      c.fillRect(0, 0, W, H);
      c.fillStyle = '#8a96c8';
      c.fillRect(0, 0, W, H);
    } else if (mood === 'dusk') {
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = '#f0b890';
      c.fillRect(0, 0, W, H);
    }

    // light shafts through the canopy (day + dusk)
    if (mood !== 'night') {
      c.globalCompositeOperation = 'screen';
      c.globalAlpha = 0.75 + Math.sin(t / 2400) * 0.2;
      c.drawImage(this.shaftImg, 0, 0);
      c.globalAlpha = 1;
    }

    // drifting fog
    c.globalCompositeOperation = 'source-over';
    const off = (t / 120) % (W * 2);
    c.globalAlpha = mood === 'night' ? 0.55 : 0.8;
    c.drawImage(this.fogImg, -off, 0);
    c.drawImage(this.fogImg, W * 2 - off, 0);
    c.globalAlpha = 1;

    // glows: redraw emissive pixels at full brightness, then soft light pools
    if (mood !== 'day') {
      for (const g of glows) c.drawImage(g.img, g.x, g.y);
      c.globalCompositeOperation = 'lighter';
      const strength = mood === 'night' ? 0.32 : 0.18;
      for (const l of lights) {
        const grad = c.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
        grad.addColorStop(0, hexA(l.color, strength));
        grad.addColorStop(0.5, hexA(l.color, strength * 0.35));
        grad.addColorStop(1, hexA(l.color, 0));
        c.fillStyle = grad;
        c.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
      }
    }

    // floating motes / fireflies
    c.globalCompositeOperation = mood === 'night' ? 'lighter' : 'source-over';
    for (const m of this.motes) {
      const blink = Math.sin(t / 400 + m.phase * 3);
      if (mood === 'night') {
        if (blink < -0.2) continue;
        c.fillStyle = 'rgba(220,255,120,0.9)';
        c.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
        c.fillStyle = 'rgba(180,255,90,0.25)';
        c.fillRect(Math.round(m.x) - 1, Math.round(m.y), 3, 1);
        c.fillRect(Math.round(m.x), Math.round(m.y) - 1, 1, 3);
      } else if (blink > 0.3) {
        c.fillStyle = mood === 'dusk' ? 'rgba(255,200,120,0.8)' : 'rgba(255,250,200,0.75)';
        c.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
      }
    }
    c.globalCompositeOperation = 'source-over';
    c.drawImage(this.vignetteImg, 0, 0);
  }
}

function hexA(hex: string, a: number): string {
  const h = hex.replace('#', '');
  return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`;
}

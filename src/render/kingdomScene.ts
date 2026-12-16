// Full-page living kingdom in 3/4 top-down view, drawing a live Game.
// The daily map lives in fixed world coordinates (WORLD_W x WORLD_H); the view
// fits it on screen and fills the rest of the page with more forest and sky.

import { SPRITES } from '../art/index';
import { LitCanvas, fbm, makeNoise, rng, type Ramp } from '../art/pixel';
import { C, SKY } from '../art/palette';
import { castle } from '../art/scenery';
import { rock, tree, type TreeKind } from '../art/foliage';
import { buildAnim, drawAnim, pixelEllipse, toImage, type Anim, type GlowQueue, type Img, type LightQueue } from './spriteCache';
import { paintTerrain, roadDistance, type Pt } from './terrain';
import { WORLD_H, WORLD_W } from '../game/layout';
import { DEFENDERS, ENEMIES } from '../game/config';
import { ATTACK_MS, type Game } from '../game/game';

export type Mood = 'day' | 'dusk' | 'night';

type Prop = Pt & { img: Img };
type Mote = { x: number; y: number; vx: number; vy: number; phase: number };

const SHADOW = 'rgba(16,12,40,0.35)';

export class KingdomScene {
  private ctx: CanvasRenderingContext2D;
  private low = document.createElement('canvas');
  private c = this.low.getContext('2d')!;
  /** view size in logical pixels */
  private W = 0;
  private H = 0;
  private scale = 1;
  private dpr = 1;
  /** world origin inside the view */
  private ox = 0;
  private oy = 0;
  private raf = 0;
  private last = 0;

  private anims = new Map<string, Anim>();
  private castleAnims: Anim[] = [];
  private treePool: { img: Img; w: number; kind: TreeKind; ramp: string }[] = [];
  private rockImgs: Img[] = [];

  private skyImg!: Img;
  private terrainImg!: Img;
  private shaftImg!: Img;
  private fogImg!: Img;
  private vignetteImg!: Img;
  private groundTop = 0;
  private props: Prop[] = [];
  private foreground: Prop[] = [];
  private clouds: { x: number; y: number; v: number; img: Img }[] = [];
  private motes: Mote[] = [];
  private keepFlash = 0;

  triesLeft = 5;
  /** Player's torch: a dim light that follows the cursor. Only shows at night. */
  torch = false;
  private cursor: { x: number; y: number } | null = null;
  /** Un-darkened copy of the scene under the torch, captured before the night tint. */
  private torchBuf = document.createElement('canvas');
  private torchCtx = this.torchBuf.getContext('2d')!;
  /** CSS px reserved for the HUD at the top and the action bar at the bottom */
  insetTop = 64;
  insetBottom = 86;

  constructor(private canvas: HTMLCanvasElement, private game: Game, public mood: Mood = 'day') {
    this.ctx = canvas.getContext('2d')!;
    for (const s of SPRITES) this.anims.set(s.id, buildAnim(s.draw, s.frames, s.frameMs, s.anchorY));
    this.castleAnims = [0, 1, 2, 3, 4, 5].map((n) => buildAnim((f) => castle(n, f), 2, 450, 124));
    const ramps: [string, Ramp][] = [['green', C.leafGreen], ['teal', C.leafTeal], ['purple', C.leafPurple], ['autumn', C.leafAutumn]];
    let k = 0;
    for (const [name, ramp] of ramps) {
      for (const kind of ['oak', 'oak', 'tall', 'pine', 'bush', 'bush'] as TreeKind[]) {
        if (kind === 'pine' && name === 'purple') continue;
        const size = kind === 'bush' ? 0.8 + (k % 3) * 0.2 : 0.9 + (k % 3) * 0.15;
        const pc = tree(kind, ramp, 100 + k++, size);
        this.treePool.push({ img: toImage(pc), w: pc.w, kind, ramp: name });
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

  /** Which defender spot (if any) is under this client (CSS) point. */
  pick(clientX: number, clientY: number): number | null {
    const x = (clientX * this.dpr) / this.scale - this.ox;
    const y = (clientY * this.dpr) / this.scale - this.oy;
    let best: number | null = null, bestD = 24;
    this.game.layout.spots.forEach((s, i) => {
      // the character stands above its spot, so accept taps on the body too
      const d = Math.min(Math.hypot(x - s.x, (y - s.y) * 1.6), Math.hypot(x - s.x, (y - (s.y - 22)) * 1.2));
      if (d < bestD) { bestD = d; best = i; }
    });
    return best;
  }

  /** Track the pointer (client CSS px) for the torch light; null when it leaves the page. */
  setCursor(clientX: number | null, clientY = 0): void {
    this.cursor = clientX === null ? null : { x: (clientX * this.dpr) / this.scale, y: (clientY * this.dpr) / this.scale };
  }

  /** Where a spot is on screen, in CSS px (for placing the build menu). */
  spotToClient(i: number): { x: number; y: number } {
    const s = this.game.layout.spots[i];
    return { x: ((s.x + this.ox) * this.scale) / this.dpr, y: ((s.y + this.oy) * this.scale) / this.dpr };
  }

  private resize = (): void => {
    const dpr = (this.dpr = window.devicePixelRatio || 1);
    const devW = Math.round(window.innerWidth * dpr);
    const devH = Math.round(window.innerHeight * dpr);
    const usableH = devH - (this.insetTop + this.insetBottom) * dpr * 0.6;
    this.scale = Math.max(1, Math.floor(Math.min(devW / WORLD_W, usableH / WORLD_H)));
    this.W = Math.ceil(devW / this.scale);
    this.H = Math.ceil(devH / this.scale);
    this.canvas.width = this.W * this.scale;
    this.canvas.height = this.H * this.scale;
    this.canvas.style.width = `${(this.W * this.scale) / dpr}px`;
    this.canvas.style.height = `${(this.H * this.scale) / dpr}px`;
    this.low.width = this.W;
    this.low.height = this.H;
    const bottomPad = Math.ceil((this.insetBottom * dpr) / this.scale);
    this.ox = Math.round((this.W - WORLD_W) / 2);
    this.oy = Math.max(0, this.H - bottomPad - WORLD_H);
    this.layout();
  };

  // ------------------------------------------------------------------ static layers

  private layout(): void {
    const { W, H, ox, oy } = this;
    const L = this.game.layout;
    const r = rng(L.seed);
    this.groundTop = oy + L.groundTop;

    // road in view coords, continued straight down to the bottom of the page
    const road: Pt[] = L.road.map((p) => ({ x: p.x + ox, y: p.y + oy })).filter((p) => p.y < H + 40);
    const last = road[road.length - 1];
    for (let y = last.y; y < H + 40; y++) road.push({ x: last.x, y });
    const dist = roadDistance(W, H, road, 70);
    const distAt = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 1e6 : dist[Math.floor(y) * W + Math.floor(x)]);
    const spots = L.spots.map((p) => ({ x: p.x + ox, y: p.y + oy }));
    const gate = { x: L.gate.x + ox, y: L.gate.y + oy };
    const inCastle = (x: number, y: number, pad = 0) => x > gate.x - 90 - pad && x < gate.x + 90 + pad && y < gate.y + 14 + pad;
    const worldBottom = oy + WORLD_H;

    // forest: denser away from the road, in regional colour patches
    const biome = makeNoise(L.seed + 3);
    this.props = [];
    this.foreground = [];
    const shadows: { x: number; y: number; rx: number; ry: number }[] = [];
    const cell = 20;
    for (let gy = this.groundTop - 10; gy < H + 40; gy += cell * 0.8) {
      for (let gx = -10; gx < W + 20; gx += cell) {
        const x = gx + (r() - 0.5) * cell, y = gy + (r() - 0.5) * cell * 0.8;
        const d = distAt(Math.max(0, Math.min(W - 1, x)), Math.max(0, Math.min(H - 1, y)));
        if (inCastle(x, y, 18) && y > this.groundTop - 10) continue;
        if (d < L.roadHalf + 16) continue;
        // keep canopies (which rise above the trunk) from hiding the road or a defender
        const canopyHitsRoad = [14, 28, 42].some((k) => distAt(Math.max(0, Math.min(W - 1, x)), Math.max(0, Math.min(H - 1, y - k))) < L.roadHalf + 22);
        if (canopyHitsRoad && y < worldBottom) continue;
        if (spots.some((q) => Math.abs(q.x - x) < 30 && y - q.y > -14 && y - q.y < 62)) continue;
        const open = Math.min(1, (d - L.roadHalf) / 90);
        const chance = y < this.groundTop + 10 ? 0.95 : 0.08 + open * 0.8;
        if (r() > chance) continue;
        const bv = fbm(biome, x / 140, y / 140, 2);
        const ramp = bv < 0.4 ? 'teal' : bv < 0.55 ? 'green' : bv < 0.64 ? 'autumn' : bv < 0.7 ? 'green' : 'purple';
        const wantBush = d < L.roadHalf + 40 && r() < 0.6;
        const pool = this.treePool.filter((t) => t.ramp === ramp && (wantBush ? t.kind === 'bush' : t.kind !== 'bush'));
        const pick = pool[Math.floor(r() * pool.length)] ?? this.treePool[0];
        const prop = { x, y, img: pick.img };
        if (y > worldBottom + 4) this.foreground.push(prop); else this.props.push(prop);
        shadows.push({ x: x + 4, y: y + 1, rx: pick.w * 0.42, ry: pick.w * 0.16 });
      }
    }
    for (let k = 0; k < Math.round((W * H) / 30000); k++) {
      const x = r() * W, y = this.groundTop + 20 + r() * (H - this.groundTop);
      if (distAt(x, y) < L.roadHalf + 6 || inCastle(x, y, 10) || spots.some((q) => Math.hypot(q.x - x, q.y - y) < 20)) continue;
      this.props.push({ x, y, img: this.rockImgs[k % this.rockImgs.length] });
    }
    shadows.push({ x: gate.x, y: gate.y - 2, rx: 84, ry: 10 });

    const tImg = paintTerrain({ W, H, seed: L.seed, groundTop: this.groundTop, road, roadHalf: L.roadHalf, spots, shadows }, dist);
    this.terrainImg = canvasFrom(tImg);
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
  }

  private paintSky(): Img {
    const { W } = this;
    const h = this.groundTop + 10;
    const pc = new LitCanvas(W, h);
    const sky = SKY[this.mood];
    const noise = makeNoise(this.game.layout.seed + 99);
    for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) {
      const t = y / h + (fbm(noise, x / 70, y / 18, 3) - 0.5) * 0.16;
      const v = t * (sky.length - 1) + ((((x & 3) + ((y & 3) << 2)) * 7) % 16 / 16 - 0.5) * 0.8;
      pc.set(x, y, sky[Math.max(0, Math.min(sky.length - 1, Math.round(v)))]);
    }
    const bx = Math.round(W * 0.8), by = Math.round(h * 0.32);
    if (this.mood === 'night') {
      pc.ellipse(bx, by, 9, 9, '#e8f0ff');
      pc.ellipse(bx + 2, by - 1, 2, 2, '#c8d4ec');
      pc.ellipse(bx - 3, by + 3, 1.5, 1.5, '#c8d4ec');
      const r = rng(this.game.layout.seed + 4);
      for (let k = 0; k < W / 3; k++) pc.set(Math.floor(r() * W), Math.floor(r() * h * 0.8), r() < 0.2 ? '#ffffff' : '#8fa0c8');
    } else {
      pc.ellipse(bx, by, 8, 8, this.mood === 'dusk' ? '#fff0a0' : '#fffbe0');
    }
    const ridge = (base: number, amp: number, seed: number, col: string, freq: number) => {
      const nz = makeNoise(seed);
      for (let x = 0; x < W; x++) {
        const top = Math.round(base - fbm(nz, x / freq, 0.5, 3) * amp);
        for (let y = top; y < h; y++) pc.set(x, y, col);
      }
    };
    const s = this.game.layout.seed;
    const far = this.mood === 'night' ? ['#1c2848', '#16203a', '#101830'] : this.mood === 'dusk' ? ['#8a6a8a', '#6a5078', '#4a3a60'] : ['#9ab8d0', '#7a9cb8', '#5a7e98'];
    ridge(h - 18, 40, s + 5, far[0], 60);
    ridge(h - 8, 22, s + 6, far[1], 25);
    ridge(h - 2, 10, s + 7, far[2], 8);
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
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d')!;
    const r = rng(this.game.layout.seed + 8);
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
    const id = g.getImageData(0, 0, W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4 + 3;
      const a = id.data[o] / 255;
      const th = (((x & 3) + ((y & 3) << 2)) * 7 % 16) / 16;
      id.data[o] = a * 6 > th ? Math.round(Math.ceil(a * 6) / 6 * 255 * 0.5) : 0;
    }
    g.putImageData(id, 0, 0);
    return cv;
  }

  private paintFog(): Img {
    const { W, H } = this;
    const cv = document.createElement('canvas');
    cv.width = W * 2; cv.height = H;
    const g = cv.getContext('2d')!;
    const id = g.createImageData(W * 2, H);
    const nz = makeNoise(this.game.layout.seed + 12);
    const col = this.mood === 'night' ? [80, 110, 150] : this.mood === 'dusk' ? [240, 190, 170] : [220, 236, 240];
    for (let y = 0; y < H; y++) for (let x = 0; x < W * 2; x++) {
      const u = x / (W * 2);
      const v = fbm(nz, x / 50, y / 22, 3) * (1 - u) + fbm(nz, (x - W * 2) / 50, y / 22, 3) * u;
      const band = Math.max(0, 1 - Math.abs(y - (this.groundTop + 6)) / 28) * 0.8 + Math.max(0, (y - H * 0.8) / (H * 0.2)) * 0.5;
      const a = Math.max(0, v - 0.48) * 2.4 * band;
      const th = (((x & 3) + ((y & 3) << 2)) * 7 % 16) / 16;
      const o = (y * W * 2 + x) * 4;
      id.data[o] = col[0]; id.data[o + 1] = col[1]; id.data[o + 2] = col[2];
      id.data[o + 3] = a * 4 > th ? Math.round(Math.min(1, Math.ceil(a * 4) / 4) * 110) : 0;
    }
    g.putImageData(id, 0, 0);
    return cv;
  }

  private paintVignette(): Img {
    const { W, H } = this;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d')!;
    const grad = g.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.38, W / 2, H * 0.5, Math.max(W, H) * 0.8);
    grad.addColorStop(0, 'rgba(10,8,28,0)');
    grad.addColorStop(1, this.mood === 'night' ? 'rgba(4,4,16,0.7)' : 'rgba(16,12,36,0.45)');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    return cv;
  }

  // ------------------------------------------------------------------ frame

  private tick = (now: number): void => {
    const dt = Math.min(100, now - this.last);
    this.last = now;
    this.game.update(dt);
    this.ambient(now, dt);
    this.draw(now);
    this.raf = requestAnimationFrame(this.tick);
  };

  private ambient(t: number, dt: number): void {
    for (const cl of this.clouds) { cl.x += (cl.v * dt) / 1000; if (cl.x > this.W + 10) cl.x = -cl.img.width - 10; }
    for (const m of this.motes) {
      m.x += ((m.vx + Math.sin(t / 900 + m.phase) * 3) * dt) / 1000;
      m.y += (m.vy * dt) / 1000;
      if (m.y < this.groundTop) { m.y = this.H; m.x = Math.random() * this.W; }
    }
  }

  private draw(t: number): void {
    const c = this.c;
    const g = this.game;
    const { ox, oy } = this;
    const glows: GlowQueue = [];
    const lights: LightQueue = [];
    c.imageSmoothingEnabled = false;
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;

    c.drawImage(this.skyImg, 0, 0);
    for (const cl of this.clouds) c.drawImage(cl.img, Math.round(cl.x), Math.round(cl.y));
    c.drawImage(this.terrainImg, 0, 0);

    // defender spots: empty ones pulse gently to invite a tap
    const canBuild = g.phase === 'build' || g.phase === 'wave';
    g.layout.spots.forEach((s, i) => {
      if (g.defenderAt(i) || !canBuild) return;
      const x = s.x + ox, y = s.y + oy;
      const pulse = 0.35 + 0.25 * Math.sin(t / 380 + i);
      const sel = g.selectedSpot === i;
      dottedRing(c, x, y, 10, 5, sel ? 'rgba(255,240,160,0.95)' : `rgba(255,248,220,${pulse})`, t / 120);
      c.fillStyle = sel ? '#fff1a0' : `rgba(255,248,220,${pulse + 0.2})`;
      c.fillRect(x - 2, y, 5, 1);
      c.fillRect(x, y - 2, 1, 5);
    });
    // range of the selected defender
    if (g.selectedSpot !== null) {
      const d = g.defenderAt(g.selectedSpot);
      if (d) {
        const lv = DEFENDERS[d.type].levels[d.level];
        dottedRing(c, d.x + ox, d.y + oy, lv.range, lv.range / 1.15, 'rgba(255,241,161,0.8)', t / 200);
      }
    }

    // flying enemies cast shadows on the ground
    for (const e of g.enemies) if (e.flying) pixelEllipse(c, e.x + ox, e.y + oy + 6, 30, 5, 'rgba(16,12,40,0.25)');

    type Obj = { y: number; draw: () => void };
    const objs: Obj[] = [];
    for (const p of this.props) objs.push({ y: p.y, draw: () => c.drawImage(p.img, Math.round(p.x - p.img.width / 2), Math.round(p.y - p.img.height + 2)) });
    const gx = g.layout.gate.x + ox, gy = g.layout.gate.y + oy;
    const castleAnim = this.castleAnims[Math.max(0, Math.min(5, this.triesLeft))];
    objs.push({
      y: gy,
      draw: () => {
        drawAnim(c, castleAnim, t, gx, gy, false, 0, glows, lights);
        const hit = g.effects.some((e) => e.kind === 'keep' && g.time - e.t0 < 250);
        if (hit) { c.fillStyle = 'rgba(224,72,40,0.25)'; c.fillRect(gx - 82, gy - 124, 164, 132); }
      },
    });
    for (const d of g.defenders) {
      const attacking = g.time < d.attackUntil;
      const a = this.anims.get(attacking ? `${d.type}_attack` : d.type)!;
      // the attack plays from its first frame at the moment of the shot
      const animT = attacking ? g.time - (d.attackUntil - ATTACK_MS) : t;
      const animOffset = attacking ? 0 : d.offset;
      const x = d.x + ox, y = d.y + oy;
      objs.push({
        y,
        draw: () => {
          pixelEllipse(c, x, y, 9, 3, SHADOW);
          drawAnim(c, a, animT, x, y + 1, d.flip, animOffset, glows, lights);
          // level pips
          for (let k = 0; k < d.level; k++) { c.fillStyle = '#ffe070'; c.fillRect(x - 3 + k * 4, y + 4, 2, 2); c.fillStyle = '#8a5226'; c.fillRect(x - 3 + k * 4, y + 6, 2, 1); }
          if (g.time < d.stunUntil) {
            for (let k = 0; k < 3; k++) {
              const a2 = t / 200 + (k * Math.PI * 2) / 3;
              c.fillStyle = '#fff1a0';
              c.fillRect(Math.round(x + Math.cos(a2) * 7), Math.round(y - a.anchorY - 3 + Math.sin(a2) * 2), 1, 1);
            }
          }
        },
      });
    }
    for (const e of g.enemies) {
      if (e.flying) continue;
      const a = this.anims.get(e.type)!;
      const x = e.x + ox, y = e.y + oy;
      objs.push({ y, draw: () => this.drawEnemy(e, a, x, y, t, glows, lights) });
    }
    objs.sort((a, b) => a.y - b.y);
    for (const o of objs) o.draw();

    // flyers above everything on the ground
    for (const e of g.enemies) {
      if (!e.flying) continue;
      this.drawEnemy(e, this.anims.get('dragon')!, e.x + ox, e.y + oy - 34 + Math.sin(t / 500) * 3, t, glows, lights);
    }

    for (const s of g.shots) {
      const a = this.anims.get(s.kind)!;
      drawAnim(c, a, t, s.x + ox, s.y + oy + a.h / 2, s.tx < s.x, 0, glows, lights);
    }
    for (const fx of g.effects) this.drawEffect(fx, g.time);

    for (const p of this.foreground) c.drawImage(p.img, Math.round(p.x - p.img.width / 2), Math.round(p.y - p.img.height + 2));

    this.lighting(t, glows, lights);
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.drawImage(this.low, 0, 0, this.W * this.scale, this.H * this.scale);
  }

  private drawEnemy(e: Game['enemies'][number], a: Anim, x: number, y: number, t: number, glows: GlowQueue, lights: LightQueue): void {
    const c = this.c;
    const spec = ENEMIES[e.type];
    if (!e.flying) pixelEllipse(c, x, y, e.type === 'cyclops' ? 13 : e.type === 'orc' ? 9 : 6, 2.5, SHADOW);
    drawAnim(c, a, t, x, y + 1, e.flip, e.offset, glows, lights);
    if (this.game.time < e.hitUntil) {
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.35;
      drawAnim(c, a, t, x, y + 1, e.flip, e.offset);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
    }
    if (this.game.time < e.slowUntil) { c.fillStyle = 'rgba(156,228,248,0.9)'; c.fillRect(Math.round(x) - 5, Math.round(y), 11, 1); }
    if (e.hp < e.maxHp) {
      const w = e.type === 'dragon' ? 40 : 14, top = Math.round(y - a.anchorY - 5);
      c.fillStyle = '#141028'; c.fillRect(Math.round(x - w / 2) - 1, top, w + 2, 3);
      c.fillStyle = spec.flying ? '#f0b040' : '#e04828';
      c.fillRect(Math.round(x - w / 2), top + 1, Math.max(1, Math.round((w * e.hp) / e.maxHp)), 1);
    }
  }

  private drawEffect(fx: Game['effects'][number], now: number): void {
    const c = this.c;
    const k = (now - fx.t0) / 600;
    const x = fx.x + this.ox, y = fx.y + this.oy;
    c.fillStyle = fx.color;
    if (fx.kind === 'hit') {
      const r = Math.round(1 + k * 8);
      if (k > 0.5) return;
      for (const [dx, dy] of [[-r, 0], [r, 0], [0, -r], [0, r], [-r + 1, -r + 1], [r - 1, r - 1], [r - 1, -r + 1], [-r + 1, r - 1]]) c.fillRect(Math.round(x + dx), Math.round(y + dy), 1, 1);
    } else if (fx.kind === 'death') {
      // puff of smoke
      for (let i = 0; i < 10; i++) {
        const a = i * 0.63, rr = 3 + k * 12;
        c.globalAlpha = Math.max(0, 1 - k);
        c.fillStyle = i % 2 ? '#e8e4f0' : '#a09cb4';
        c.fillRect(Math.round(x + Math.cos(a) * rr), Math.round(y + Math.sin(a) * rr * 0.6 - k * 6), 2, 2);
      }
      c.globalAlpha = 1;
    } else if (fx.kind === 'coin') {
      if (k > 0.8) return;
      const yy = Math.round(y - k * 16);
      c.fillStyle = '#c07c2c'; c.fillRect(Math.round(x) - 2, yy - 2, 5, 5);
      c.fillStyle = '#ffe070'; c.fillRect(Math.round(x) - 1, yy - 2, 3, 4);
      c.fillStyle = '#fff8c0'; c.fillRect(Math.round(x) - 1, yy - 1, 1, 2);
    } else if (fx.kind === 'smash') {
      dottedRing(c, x, y, 8 + k * 40, 3 + k * 14, `rgba(224,200,144,${Math.max(0, 0.9 - k)})`, 0);
    }
  }

  /**
   * Copy the scene around the cursor before night darkens it, warm it up and cut it
   * to a flickering circle with stepped (pixel-art) falloff rings.
   */
  private captureTorch(t: number): { x: number; y: number; r: number } {
    const x = Math.round(this.cursor!.x), y = Math.round(this.cursor!.y);
    const D = TORCH_R * 2;
    const buf = this.torchBuf, tc = this.torchCtx;
    if (buf.width !== D) { buf.width = D; buf.height = D; }
    tc.globalCompositeOperation = 'source-over';
    tc.clearRect(0, 0, D, D);
    tc.drawImage(this.low, x - TORCH_R, y - TORCH_R, D, D, 0, 0, D, D);
    tc.globalCompositeOperation = 'multiply';
    tc.fillStyle = '#ffe0b8'; // firelight is warmer than daylight
    tc.fillRect(0, 0, D, D);
    const flick = 1 + Math.sin(t / 90) * 0.03 + Math.sin(t / 37) * 0.02;
    const r = 60 * flick;
    const g = tc.createRadialGradient(TORCH_R, TORCH_R, 0, TORCH_R, TORCH_R, r);
    const rings: [number, number][] = [[0.5, 0.95], [0.7, 0.72], [0.85, 0.45], [0.96, 0.2]];
    let from = 0;
    for (const [to, a] of rings) {
      g.addColorStop(from, `rgba(0,0,0,${a})`);
      g.addColorStop(to, `rgba(0,0,0,${a})`);
      from = to;
    }
    g.addColorStop(from, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    tc.globalCompositeOperation = 'destination-in';
    tc.fillStyle = g;
    tc.fillRect(0, 0, D, D);
    return { x, y, r };
  }

  private lighting(t: number, glows: GlowQueue, lights: LightQueue): void {
    const c = this.c;
    const { W, H } = this;
    const mood = this.mood;
    const torch = mood === 'night' && this.torch && this.cursor ? this.captureTorch(t) : null;
    if (mood === 'night') {
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = '#4a5aa0'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#8a96c8'; c.fillRect(0, 0, W, H);
    } else if (mood === 'dusk') {
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = '#f0b890'; c.fillRect(0, 0, W, H);
    }
    if (mood !== 'night') {
      c.globalCompositeOperation = 'screen';
      c.globalAlpha = 0.75 + Math.sin(t / 2400) * 0.2;
      c.drawImage(this.shaftImg, 0, 0);
      c.globalAlpha = 1;
    }
    c.globalCompositeOperation = 'source-over';
    const off = (t / 120) % (W * 2);
    c.globalAlpha = mood === 'night' ? 0.55 : 0.8;
    c.drawImage(this.fogImg, -off, 0);
    c.drawImage(this.fogImg, W * 2 - off, 0);
    c.globalAlpha = 1;
    if (torch) {
      // put the un-darkened, warm-tinted map back inside the torch circle
      c.globalCompositeOperation = 'source-over';
      c.drawImage(this.torchBuf, torch.x - TORCH_R, torch.y - TORCH_R);
    }
    if (mood !== 'day') {
      for (const gq of glows) c.drawImage(gq.img, gq.x, gq.y);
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
    if (torch) {
      // faint warm glow on top, so the lit circle reads as firelight
      const { x, y, r } = torch;
      c.globalCompositeOperation = 'lighter';
      const grad = c.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, 'rgba(255,170,90,0.16)');
      grad.addColorStop(1, 'rgba(255,120,60,0)');
      c.fillStyle = grad;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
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

/** Torch capture size (view px); the lit circle flickers inside it. */
const TORCH_R = 66;

function canvasFrom(img: ImageData): Img {
  const cv = document.createElement('canvas');
  cv.width = img.width; cv.height = img.height;
  cv.getContext('2d')!.putImageData(img, 0, 0);
  return cv;
}

/** Dashed pixel ellipse that slowly rotates (spot markers, range rings). */
function dottedRing(c: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, color: string, phase: number): void {
  c.fillStyle = color;
  const n = Math.max(16, Math.round(rx * 1.6));
  for (let i = 0; i < n; i++) {
    if ((i + Math.floor(phase)) % 3 === 0) continue;
    const a = (i / n) * Math.PI * 2;
    c.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 1, 1);
  }
}

function hexA(hex: string, a: number): string {
  const h = hex.replace('#', '');
  return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`;
}

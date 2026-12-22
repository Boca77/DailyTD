// Full-page living kingdom in 3/4 top-down view, drawing a live Game.
// The scene is drawn at 1 world px = 1 canvas px, then enlarged to the screen. view.ts
// picks how the map is turned and zoomed; world.ts plants the scenery around it.

import { HAZE } from '../art/palette';
import type { Land } from '../art/lands';
import { SPRITES, enemySprite, heroSprite, outfit } from '../art/index';
import { rng } from '../art/pixel';
import { arrow, iceShard } from '../art/projectiles';
import { MILL_HUB, SAIL_C, SAIL_FRAMES, sails } from '../art/props';
import { CASTLE, castle, prepareCastle } from '../art/scenery';
import { CAST as SPELL } from '../art/cast';
import { AURA, BURST_RADIUS, DEFENDERS, HEAL, PACK } from '../game/config';
import { RAIN } from '../game/powers';
import { ATTACK_MS, FALL_MS, FLY_Z, type Defender, type Effect, type Enemy, type Game, type Shot } from '../game/game';
import { CASTLES, type CastleSize } from '../game/stage';
import { RIVER_HALF, pointOnPath, roadDistance, type Pt } from '../game/layout';
import type { SoundName } from '../audio/synth';
import type { Weather } from '../weather/weather';
import { LANDS, drawFall } from './fall';
import { Fx } from './fx';
import { WeatherLayer } from './weatherLayer';
import { Relief } from './relief';
import { Life, buildLifeArt, type LifeArt } from './life';
import { paintCloud, paintCloudShadow, paintMist, paintSky, type Mood } from './sky';
import { Anim, drawAnim, pixelEllipse, rotations, toImage, warm, type GlowQueue, type Img, type LightQueue } from './spriteCache';
import { paintTerrain, pondAt } from './terrain';
import { fitCamera, toView, toViewDir, type Camera } from './view';
import { SWAY, buildScenery, plantWorld, type Prop, type Rect, type Scenery, type World } from './world';

export type { Mood };

type Mote = { x: number; y: number; vx: number; vy: number; phase: number };
type Stand = { y: number; draw: () => void };

const SHADOW = 'rgba(14,17,20,0.38)';
/** The longer shadow bodies throw away from the sun. */
const CAST = 'rgba(14,17,20,0.24)';
/** Road half width as drawn. The rules use the slimmer Layout.roadHalf. */
const ROAD_HALF = 14;
/** Largest enlargement stored in the canvas; beyond it the browser scales the rest. */
const MAX_PIXEL = 4;
/** Enemies walk up the ramp over this last stretch of road. */
const RAMP = 34;
const HEADINGS = 24;

/** Art never changes between layouts, so it is built once per page, not per scene. */
type Art = { size: CastleSize; anims: Map<string, Anim>; castles: Map<number, Anim>; scenery: Scenery; life: LifeArt; sails: Img[]; arrow: Img[]; ice: Img[] };
let sharedArt: Art | null = null;
/** Characters look the same everywhere. */
let figures: Map<string, Anim> | null = null;
/** Yields between pieces, so loading never holds the page up. */
function* loadArt(land: Land, size: CastleSize): Generator<void, Art> {
  if (sharedArt?.size === size && sharedArt.scenery.land.id === land.id) return sharedArt;
  // the old pictures go first, so that two sets are never held at once
  sharedArt?.scenery.dispose();
  sharedArt?.castles.forEach((a) => a.dispose());
  sharedArt = null;
  yield* prepareCastle(size, (pc) => land.dress(pc));
  const scenery = yield* buildScenery(land);
  yield;
  const turning: Img[] = [];
  for (let f = 0; f < SAIL_FRAMES && land.landmark === 'windmill'; f++) { turning.push(toImage(sails(f))); yield; }
  return (sharedArt = {
    size, anims: figures ??= new Map(SPRITES.map((d) => [d.id, new Anim(d.draw, d.frames, d.frameMs, d.anchorY)])),
    castles: new Map(), scenery, life: buildLifeArt(), sails: turning,
    arrow: rotations(arrow(), HEADINGS),
    ice: rotations(iceShard(), HEADINGS),
  });
}

/** Least and most loading work between two screen updates, in ms; slow devices get longer slices. */
const SLICE = [14, 45];

export class KingdomScene {
  private ctx: CanvasRenderingContext2D;
  private low = document.createElement('canvas');
  private c = this.low.getContext('2d')!;
  private cam: Camera = { orientation: 'tall', scale: 1, W: 1, H: 1, ox: 0, oy: 0 };
  /** CSS size the current layout was built for */
  private cssW = 0;
  private cssH = 0;
  private raf = 0;
  private resizeTimer = 0;
  private seenLevel = new WeakMap<Defender, number>();
  private last = 0;

  private art!: Art;
  /** loading or repainting the view, done in slices; nothing is drawn or simulated meanwhile */
  private job: Generator<void, void> | null = null;
  private skyImg!: Img;
  private terrainImg!: Img;
  private shaftImg!: Img;
  private fogImg!: Img;
  private farImg!: Img;
  private mistImg: Img | null = null;
  private vignetteImg!: Img;
  private world!: World;
  private life!: Life;
  private relief!: Relief;
  private fx = new Fx();
  private groundTop = 0;
  private gate: Pt = { x: 0, y: 0 };
  private spots: Pt[] = [];
  /** open water of the river, from one side to the other */
  private current: Pt[] = [];
  private clouds: { x: number; y: number; v: number; img: Img }[] = [];
  private cloudShadows: { x: number; y: number; v: number; img: Img }[] = [];
  private motes: Mote[] = [];
  private flakes: Mote[] = [];
  private sky = new WeatherLayer();
  private lightDiscs = new Map<string, Img>();
  /** which way each unit looks; kept while it walks straight up or down the screen */
  private facing = new WeakMap<object, boolean>();
  /** knights on their way between spot and post: 0 at the spot, 1 on the road */
  private walked = new WeakMap<Defender, number>();
  /** how far each held enemy has stepped aside, so a crowd spreads over the road instead of hiding the knight */
  private aside = new WeakMap<Enemy, number>();
  /** how far each enemy is pushed back by the last blows, in view px */
  private pushed = new WeakMap<Enemy, Pt>();
  /** ms of slow motion left, after a boss goes down */
  private slowed = 0;
  /** falls whose landing has been shown, and arrows that rain down */
  private landed = new Set<number>();
  private volleys: { x: number; y: number; t0: number; id: number }[] = [];
  /** brief cold light over everything (winter bell) */
  private chill = 0;
  /** newest effect and shot already given their sparks */
  private seen = 0;

  triesLeft = 5;
  /** Player's torch: a dim light that follows the cursor. Only shows at night. */
  torch = false;
  /** Called after the view changes, so the UI can move what it pins to the map. */
  onLayout: (() => void) | null = null;
  /** Called for shots, blows and thunder; `pan` runs from -1 (left) to 1 (right). */
  onSound: ((name: SoundName, pan: number) => void) | null = null;
  private cursor: { x: number; y: number } | null = null;
  /** Un-darkened copy of the scene under the torch, captured before the night tint. */
  private torchBuf = document.createElement('canvas');
  private torchCtx = this.torchBuf.getContext('2d')!;

  constructor(private canvas: HTMLCanvasElement, private game: Game, public mood: Mood, private land: Land) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
  }

  start(): void {
    this.job = this.load();
    window.addEventListener('resize', this.onResize);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private *load(): Generator<void, void> {
    this.art = yield* loadArt(this.land, this.game.layout.castle);
    yield* this.relayout();
  }

  stop(): void {
    this.job = null;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.resizeTimer);
    window.removeEventListener('resize', this.onResize);
    this.release();
    release(this.low);
    release(this.torchBuf);
    for (const d of this.lightDiscs.values()) release(d);
    this.lightDiscs.clear();
  }

  setWeather(w: Weather): void {
    // on a winter day rain comes down as snow
    this.sky.kind = this.land.snow && (w === 'rain' || w === 'storm') ? 'snow' : w;
  }

  /** Which defender spot (if any) is under this client (CSS) point. */
  pick(clientX: number, clientY: number): number | null {
    const x = clientX / this.cam.scale, y = clientY / this.cam.scale;
    let best: number | null = null, bestD = 25;
    this.spots.forEach((s, i) => {
      // the character stands above its spot, so accept taps on the body too
      const d = Math.min(Math.hypot(x - s.x, (y - s.y) * 1.6), Math.hypot(x - s.x, (y - (s.y - 26)) * 0.95));
      if (d < bestD) { bestD = d; best = i; }
    });
    // a knight can be tapped where he stands, on the road
    for (const k of this.game.defenders) if (k.type === 'knight' && !k.leaves) {
      const s = this.at(this.standing(k)), d = Math.min(Math.hypot(x - s.x, (y - s.y) * 1.6), Math.hypot(x - s.x, (y - (s.y - 26)) * 0.95));
      if (d < bestD) { bestD = d; best = k.spot; }
    }
    return best;
  }

  /** The enemy under this client (CSS) point, and how far off the tap was; null if there is none near. */
  pickEnemy(clientX: number, clientY: number): { id: number; off: number } | null {
    const x = clientX / this.cam.scale, y = clientY / this.cam.scale;
    let best: { id: number; off: number } | null = null;
    for (const e of this.game.enemies) {
      const p = e.flying ? this.flat(e) : this.at(this.place(e)), tall = this.art.anims.get(enemySprite(e.type, e.look))!.anchorY;
      const mid = p.y - (e.flying ? FLY_Z : tall * 0.5), off = Math.hypot(x - p.x, (y - mid) * (e.flying ? 1 : 22 / Math.max(22, tall * 0.6))) - (e.flying ? 26 : e.type === 'cyclops' || e.type === 'warlord' ? 10 : 0);
      if (off < 20 && (!best || off < best.off)) best = { id: e.id, off };
    }
    return best;
  }
  /** Where a point of the map is on screen in CSS px. */
  toClient(p: Pt): Pt { const v = this.at(p), k = this.cam.scale; return { x: v.x * k, y: v.y * k }; }
  /** Where an enemy is on screen in CSS px. */
  enemyToClient(e: Enemy): Pt { return this.toClient(this.place(e)); }

  /** Track the pointer (client CSS px) for the torch light; null when it leaves the page. */
  setCursor(clientX: number | null, clientY = 0): void {
    this.cursor = clientX === null ? null : { x: clientX / this.cam.scale, y: clientY / this.cam.scale };
  }

  /** Where a spot is on screen in CSS px, and how tall a character on it is (for placing the build menu). */
  spotToClient(i: number): { x: number; y: number; bodyH: number } {
    const s = this.spots[i], k = this.cam.scale;
    return { x: s.x * k, y: s.y * k, bodyH: 60 * k };
  }

  /**
   * Repainting the world is expensive, so resizing waits for the size to settle, and a
   * phone's address bar sliding in and out (same width, a bit less height) is ignored.
   */
  private onResize = (): void => {
    const w = window.innerWidth, h = window.innerHeight;
    if (w === this.cssW && h <= this.cssH && h > this.cssH * 0.82 && window.matchMedia('(pointer: coarse)').matches) return;
    clearTimeout(this.resizeTimer);
    this.resizeTimer = window.setTimeout(() => {
      if (window.innerWidth !== this.cssW || window.innerHeight !== this.cssH) this.job = this.load();
    }, 180);
  };

  /** Give layer memory back at once; Safari keeps dropped canvases alive for a long time. */
  private release(): void {
    for (const img of [this.skyImg, this.farImg, this.terrainImg, this.shaftImg, this.fogImg, this.vignetteImg, this.mistImg ?? undefined]) release(img);
    for (const cl of [...this.clouds, ...this.cloudShadows]) release(cl.img);
    this.clouds = []; this.cloudShadows = [];
  }

  // ------------------------------------------------------------------ layout

  /** Where a point of the map would be if the land were level. */
  private flat(p: Pt): Pt {
    const v = toView(this.cam.orientation, p);
    return { x: v.x + this.cam.ox, y: v.y + this.cam.oy };
  }

  /** Where a point of the ground is seen, up on its hill or down in its hollow. */
  private at(p: Pt): Pt {
    const v = this.flat(p);
    return { x: v.x, y: v.y - this.relief.lift(v.x, v.y) };
  }

  /** Where a defender stands on the map; a knight may be anywhere between his spot and his post. */
  private standing(d: Defender): Pt {
    const k = d.type === 'knight' ? this.walked.get(d) ?? 0 : 0;
    return { x: d.x + (d.post.x - d.x) * k, y: d.y + (d.post.y - d.y) * k };
  }
  /** Where an enemy is drawn on the map. */
  private place(e: Enemy): Pt {
    const k = this.aside.get(e) ?? 0, n = Math.hypot(e.dx, e.dy) || 1;
    return k ? { x: e.x - (e.dy / n) * k, y: e.y + (e.dx / n) * k } : e;
  }
  private resting(d: Defender): boolean { return this.game.phase === 'wave' && this.game.time < d.restUntil; }

  private *relayout(): Generator<void, void> {
    this.release();
    this.fx.clear();
    this.cssW = window.innerWidth;
    this.cssH = window.innerHeight;
    const L = this.game.layout;
    this.cam = fitCamera(L, this.cssW, this.cssH);
    const { W, H, scale } = this.cam;

    this.gate = this.flat(L.gate);
    const near = (p: Pt) => p.x > -60 && p.x < W + 60 && p.y > -60 && p.y < H + 100;
    const level = L.road.map((p) => this.flat(p)).filter(near), hills = L.hills.map((q) => ({ ...this.flat(q), r: q.r, h: q.h }));
    const tops = [...L.spots.map((p) => this.flat(p).y - 20), ...level.map((p) => p.y - 26)];
    this.groundTop = Math.round(Math.max(24, Math.min(this.gate.y - 74, ...tops)));
    const groundTop = this.groundTop;
    this.relief = new Relief(hills, W, H, groundTop, this.gate, CASTLES[L.castle].half);
    this.spots = L.spots.map((p) => { const q = this.at(p); return { x: q.x, y: Math.round(q.y) }; });
    const road = L.road.map((p) => this.at(p)).filter(near);
    // distances are measured on the level map, then looked up for the ground each pixel shows
    const tall = H + this.relief.top + 8, flatDist = roadDistance(W, tall, level, 60);
    yield;
    const under = yield* this.relief.seen(), dist = new Float32Array(W * H);
    for (let i = 0; i < dist.length; i++) dist[i] = flatDist[Math.max(0, Math.min(tall - 1, Math.round(under[i]))) * W + (i % W)];
    yield;
    // the river's bed and the special stretches of road, where the view has them
    let riverDist: Float32Array | null = null;
    if (L.river) {
      const bed = roadDistance(W, tall, L.river.map((p) => this.flat(p)), 40);
      riverDist = new Float32Array(W * H);
      for (let i = 0; i < riverDist.length; i++) riverDist[i] = bed[Math.max(0, Math.min(tall - 1, Math.round(under[i]))) * W + (i % W)];
      yield;
    }
    const zones = L.zones.map((z) => ({ ...z, ...this.flat(z), ...toViewDir(this.cam.orientation, z.dx, z.dy) }));
    this.current = (L.river ?? []).filter((_, i) => i % 2 === 0).map((p) => this.at(p)).filter((p) => p.x > -10 && p.x < W + 10 && p.y > groundTop + 2 && p.y < H + 4 && !zones.some((z) => Math.hypot(z.x - p.x, z.y - p.y) < 24));
    const distAt = (x: number, y: number) => dist[Math.max(0, Math.min(H - 1, Math.floor(y))) * W + Math.max(0, Math.min(W - 1, Math.floor(x)))];
    /** the same, counting the river as road, for whatever must stand clear of both */
    const clearAt = (x: number, y: number) => (riverDist ? Math.min(distAt(x, y), riverDist[Math.max(0, Math.min(H - 1, Math.floor(y))) * W + Math.max(0, Math.min(W - 1, Math.floor(x)))] - RIVER_HALF + ROAD_HALF - 2) : distAt(x, y));
    const hudW = 112 / scale, hudH = 66 / scale;
    const wide = this.cam.orientation !== 'tall';
    const barW = (wide ? 250 : 300) / scale, barH = 76 / scale;
    const avoid: Rect[] = [
      { x: 0, y: 0, w: hudW, h: hudH }, { x: W - hudW, y: 0, w: hudW, h: hudH },
      { x: this.cam.orientation === 'left' ? 0 : wide ? W - barW : (W - barW) / 2, y: H - barH, w: barW, h: barH },
    ];
    this.world = plantWorld({ seed: L.seed, W, H, groundTop, haze: HAZE[this.mood], gate: this.gate, castle: CASTLES[L.castle], spots: this.spots, road, roadHalf: ROAD_HALF, distAt: clearAt, river: L.river ? L.river.filter((_, i) => i % 4 === 0).map((p) => this.at(p)).filter(near) : [], inRiver: (x, y) => riverDist !== null && riverDist[Math.max(0, Math.min(H - 1, Math.floor(y))) * W + Math.max(0, Math.min(W - 1, Math.floor(x)))] < RIVER_HALF + 6, bridges: zones.filter((z) => z.kind === 'bridge'), shrine: this.spots[L.shrine] ?? null, lake: L.lake && { ...this.at(L.lake), r: L.lake.r }, slopeAt: (x, y) => { const g = this.relief; return Math.hypot(g.lift(x + 6, y) - g.lift(x - 6, y), g.lift(x, y + 6) - g.lift(x, y - 6)) / 12; }, avoid, panel: { x: W / 2 - 104 / scale, y: 0, w: 208 / scale, h: 80 / scale } }, this.art.scenery);
    yield;
    const { ponds, meadows, shadows } = this.world;
    this.life = new Life(this.art.life, this.world, W, H, groundTop, this.mood, this.land, L.seed, (x, y) => clearAt(x, y) > ROAD_HALF + 8 && pondAt(ponds, x, y, 0) > 1.4);

    const ground = [...shadows, { x: this.gate.x + 8, y: this.gate.y - 14, rx: CASTLES[L.castle].half, ry: 12 }];
    this.terrainImg = canvasFrom(yield* paintTerrain({ W, H, seed: L.seed, groundTop, road, roadHalf: ROAD_HALF, spots: this.spots, gate: this.gate, castle: CASTLES[L.castle].half, ponds, meadows, shadows: ground, flat: this.world.flat, haze: HAZE[this.mood], land: this.land, relief: this.relief, under, river: riverDist && { dist: riverDist, half: RIVER_HALF }, zones, fields: this.world.fields, paths: this.world.paths, shrine: this.spots[L.shrine] ?? null }, dist));
    yield;
    ({ sky: this.skyImg, far: this.farImg } = paintSky(W, groundTop + 6, this.mood, L.seed, this.land, this.gate.x));
    yield;
    this.shaftImg = this.paintShafts();
    this.fogImg = this.paintFog();
    this.mistImg = this.land.site.wet && !this.land.snow ? paintMist(W, this.mood, L.seed) : null;
    this.vignetteImg = this.paintVignette();
    const r = rng(L.seed + 1);
    const n = Math.ceil(W / 110) + 1;
    this.clouds = [];
    for (let k = 0; k < n; k++) {
      yield;
      const img = paintCloud(r, this.mood);
      this.clouds.push({ x: ((k + r() * 0.6) / n) * (W + 60) - 40, y: Math.round(groundTop * (0.05 + r() * 0.75) - img.height * 0.45), v: 1.2 + r() * 2, img });
    }
    this.clouds.sort((a, b) => a.y - b.y);
    yield;
    if (this.mood !== 'night') this.cloudShadows = Array.from({ length: Math.ceil(W / 260) + 1 }, () => ({ x: r() * W, y: groundTop + r() * (H - groundTop - 40), v: 7 + r() * 4, img: paintCloudShadow(r) }));
    this.motes = Array.from({ length: Math.min(60, Math.round((W * H) / 7000)) }, () => ({
      x: r() * W, y: groundTop + r() * (H - groundTop), vx: (r() - 0.5) * 4, vy: -1 - r() * 3, phase: r() * 6.28,
    }));
    this.flakes = !this.land.snow ? [] : Array.from({ length: Math.min(170, Math.round((W * H) / 1700)) }, () => ({
      x: r() * W, y: r() * H, vx: -5 - r() * 5, vy: 13 + r() * 15, phase: r() * 6.28,
    }));
    if (this.land.snow) this.motes = []; // no fireflies or pollen in the cold
    this.castleAnim(this.triesLeft).frame(0);
    yield;
    // the old picture stays up until the new one is ready
    const pixel = Math.min(MAX_PIXEL, Math.max(1, Math.ceil(scale * (window.devicePixelRatio || 1) - 0.05)));
    this.canvas.width = W * pixel;
    this.canvas.height = H * pixel;
    this.canvas.style.width = `${W * scale}px`;
    this.canvas.style.height = `${H * scale}px`;
    this.low.width = W;
    this.low.height = H;
    this.canvas.classList.add('ready');
    this.onLayout?.();
  }

  private paintShafts(): Img {
    const { W, H } = this.cam;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    if (this.mood !== 'dusk') return cv; // midday stays crisp, with no soft overlays
    const g = cv.getContext('2d')!;
    const r = rng(this.game.layout.seed + 8);
    const col = '255,170,90';
    for (let k = 0; k < 4; k++) {
      const x = W * (0.2 + r() * 0.9), w = 16 + r() * 30, slant = H * 0.55;
      const grad = g.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, `rgba(${col},0.13)`);
      grad.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w - slant, H); g.lineTo(x - slant, H);
      g.fill();
    }
    return cv;
  }

  /** Low mist along the horizon; twice the view wide so it can scroll forever. */
  private paintFog(): Img {
    const { W } = this.cam;
    const h = 56, cv = document.createElement('canvas');
    cv.width = W * 2; cv.height = h;
    const g = cv.getContext('2d')!;
    const r = rng(this.game.layout.seed + 12);
    const col = this.mood === 'night' ? '90,120,165' : '240,190,170';
    for (let k = 0; k < W / 9; k++) {
      const x = r() * W * 2, y = h / 2 + (r() - 0.5) * 16, rx = 30 + r() * 50;
      for (const wrap of [0, -W * 2, W * 2]) {
        const grad = g.createRadialGradient(x + wrap, 0, 0, x + wrap, 0, rx);
        grad.addColorStop(0, `rgba(${col},0.12)`);
        grad.addColorStop(1, `rgba(${col},0)`);
        g.setTransform(1, 0, 0, 0.26, 0, y);
        g.fillStyle = grad;
        g.fillRect(x + wrap - rx, -rx, rx * 2, rx * 2);
      }
    }
    return cv;
  }

  private paintVignette(): Img {
    const { W, H } = this.cam;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d')!;
    const grad = g.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.45, W / 2, H * 0.5, Math.hypot(W, H) * 0.6);
    grad.addColorStop(0, 'rgba(14,17,20,0)');
    grad.addColorStop(1, this.mood === 'night' ? 'rgba(6,8,16,0.42)' : 'rgba(14,17,20,0.24)');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    return cv;
  }

  private castleAnim(left: number): Anim {
    const tries = Math.max(0, Math.min(5, left));
    let a = this.art.castles.get(tries);
    if (!a) this.art.castles.set(tries, (a = new Anim((f) => castle(tries, f, this.game.layout.castle), CASTLE.frames, 170, CASTLE.size[this.game.layout.castle].h + 10)));
    return a;
  }

  // ------------------------------------------------------------------ frame

  private tick = (now: number): void => {
    this.raf = requestAnimationFrame(this.tick);
    const dt = now - this.last;
    if (dt < 12) return; // 120 Hz screens gain nothing from twice the work
    this.last = now;
    if (this.job) {
      const end = performance.now() + Math.min(SLICE[1], Math.max(SLICE[0], dt * 0.75));
      while (this.job) {
        if (this.job.next().done) this.job = null;
        else if (performance.now() >= end) return;
      }
      return;
    }
    const step = Math.min(100, dt);
    this.slowed = Math.max(0, this.slowed - step);
    this.chill = Math.max(0, this.chill - step / 700);
    this.game.update(this.slowed ? step * 0.3 : step);
    for (const d of this.game.defenders) if (d.type === 'knight') {
      const far = Math.max(1, Math.hypot(d.post.x - d.x, d.post.y - d.y)), go = (this.resting(d) ? -1 : 1) * step * 0.06 * this.game.speed;
      this.walked.set(d, Math.max(0, Math.min(1, (this.walked.get(d) ?? 0) + go / far)));
    }
    for (const e of this.game.enemies) {
      const now = this.aside.get(e) ?? 0, want = e.heldBy ? [-10, 9, 0][e.id % 3] : 0;
      if (now !== want) this.aside.set(e, Math.abs(want - now) < 0.5 ? want : now + Math.sign(want - now) * Math.min(Math.abs(want - now), step * 0.03 * this.game.speed));
    }
    for (const e of this.game.enemies) {
      const p = this.pushed.get(e);
      if (p) { const k = Math.exp(-step / 90); p.x *= k; p.y *= k; if (Math.abs(p.x) + Math.abs(p.y) < 0.4) this.pushed.delete(e); }
    }
    this.ambient(now, step);
    this.sparks();
    this.fx.update(step);
    this.draw(now);
    warm(3);
  };

  private ambient(t: number, dt: number): void {
    const { W, H } = this.cam;
    for (const cl of this.clouds) { cl.x += (cl.v * dt) / 1000; if (cl.x > W + 10) cl.x = -cl.img.width - 10; }
    for (const cl of this.cloudShadows) { cl.x += (cl.v * dt) / 1000; if (cl.x > W + 10) cl.x = -cl.img.width - 10; }
    for (const m of this.motes) {
      m.x += ((m.vx + Math.sin(t / 900 + m.phase) * 3) * dt) / 1000;
      m.y += (m.vy * dt) / 1000;
      if (m.y < this.groundTop) { m.y = H; m.x = Math.random() * W; }
    }
    for (const f of this.flakes) {
      f.x += ((f.vx + Math.sin(t / 700 + f.phase) * 7) * dt) / 1000;
      f.y += (f.vy * dt) / 1000;
      if (f.y > H) { f.y = -2; f.x = Math.random() * (W + 40); }
      if (f.x < -2) f.x = W + 1;
    }
    this.life.update(dt, this.fx);
    if (this.sky.update(dt, W, H, this.groundTop)) this.onSound?.('thunder', 0);
  }

  /** On-screen position of a shot. It leaves from the hand or bow, not the middle of the body. */
  private shotAt(s: Shot): Pt & { heading: number } {
    const p = this.flat(s), to = this.flat({ x: s.tx, y: s.ty });
    const left = Math.min(1, Math.hypot(s.tx - s.x, s.ty - s.y, s.tz - s.z) / (s.d0 || 1));
    // it flies straight from one height to the other, whatever the ground does in between
    const k = 1 / Math.max(0.05, left), g = this.relief, end = s.kind !== 'fireball' && s.tz > 60 ? 0 : g.lift(to.x, to.y);
    const start = s.kind === 'fireball' || s.kind === 'pot' ? 0 : g.lift(to.x + (p.x - to.x) * k, to.y + (p.y - to.y) * k);
    p.y -= end + (start - end) * left; to.y -= end;
    const reach = s.kind === 'fireball' ? 46 : s.kind === 'pot' ? 0 : 16;
    const side = to.x < p.x ? -1 : 1;
    // a thrown pot flies in a high curve
    const x = p.x + side * reach * left, y = p.y - s.z - (s.kind === 'pot' ? Math.sin(left * Math.PI) * 46 : 0);
    return { x, y, heading: Math.atan2(to.y - s.tz - y, to.x - x) };
  }

  /** Turn new game events and flying shots into particles. */
  private sparks(): void {
    const { game: g, fx } = this;
    let top = this.seen;
    for (const e of g.effects) if (e.kind === 'death' && e.how !== 'ice' && !this.landed.has(e.id) && (g.time - e.t0) / FALL_MS[e.enemy!] >= LANDS[e.enemy!]) this.crash(e);
    if (this.landed.size > 80) this.landed.clear();
    for (const e of g.effects) if (e.id > this.seen) { this.spark(e); this.hear(EFFECT_SOUND[e.kind], e, e); top = Math.max(top, e.id); }
    for (const s of g.shots) {
      const p = this.shotAt(s);
      const fresh = s.id > this.seen;
      if (fresh) { top = Math.max(top, s.id); if (s.kind !== 'sword') this.hear(s.kind, s); }
      if (s.kind === 'magicBolt') {
        if (fresh) fx.burst(p.x, p.y, 10, 34, 320, ['#ffe8ff', '#f0a8ff', '#8a48d0'], { lit: true, size: 2 });
        fx.add(p.x + (Math.random() - 0.5) * 4, p.y + (Math.random() - 0.5) * 4, 0, 0, 360, ['#f0a8ff', '#c070f0', '#5a2ea0'], { lit: true, size: 2 });
      } else if (s.kind === 'iceShard') {
        if (fresh) fx.burst(p.x, p.y, 8, 30, 320, ['#ffffff', '#9ce4f8', '#60bce8'], { lit: true });
        fx.add(p.x, p.y, (Math.random() - 0.5) * 8, 6 + Math.random() * 8, 420, ['#ffffff', '#9ce4f8', '#3a88c8'], { lit: true });
      } else if (s.kind === 'pot') {
        fx.add(p.x + (Math.random() - 0.5) * 5, p.y - 5, 0, -8, 480, ['#ffc040', '#ff8030', '#a02428', '#4a4050'], { lit: true, size: 2 });
      } else if (s.kind === 'fireball') {
        for (let k = 0; k < 2; k++) fx.add(p.x + (Math.random() - 0.5) * 6, p.y + (Math.random() - 0.5) * 6, 0, -14, 520, ['#fff080', '#ffc040', '#ff8030', '#a02428', '#4a4050'], { lit: true, size: 3 });
      } else fx.add(p.x - Math.cos(p.heading) * 7, p.y - Math.sin(p.heading) * 7, 0, 0, 150, ['#f4ecd8', '#c8c0b0'], { fade: true });
    }
    this.seen = top;
    // oil burns on the road: flames, and smoke above them
    for (const f of g.fires) {
      const p = this.at(f), left = Math.min(1, (f.until - g.time) / 900);
      for (let k = 0; k < 3; k++) if (Math.random() < left) {
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * f.r;
        const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d * 0.5;
        fx.add(x, y, (Math.random() - 0.5) * 6, -16 - Math.random() * 16, 480, ['#ffe9a0', '#f0a840', '#d8662c', '#8a2f22'], { lit: true, size: Math.random() < 0.5 ? 3 : 2 });
        if (Math.random() < 0.14) fx.add(x, y - 14, 5, -18, 900, ['#5a524c', '#4a4440'], { size: 3, fade: true });
      }
    }
    // walkers kick up dust, chilled ones shed snow, cursed ones trail purple smoke
    if (g.phase === 'wave') for (const e of g.enemies) {
      if (e.flying) { if (Math.random() < 0.12) { const p = this.flat(e); fx.add(p.x + (Math.random() - 0.5) * 40, p.y - FLY_Z, 0, 16, 800, ['#ffc040', '#e04828', '#a02428'], { lit: true }); } continue; }
      if (g.time < e.curseUntil && Math.random() < 0.2) { const p = this.at(e); fx.add(p.x + (Math.random() - 0.5) * 14, p.y - 8 - Math.random() * 22, 0, -12, 560, ['#b487cf', '#7d4aa0', '#432858'], { lit: true, size: 2 }); }
      if (g.time < e.sprintUntil && Math.random() < 0.35) { const p = this.at(e); fx.add(p.x, p.y, 0, -5, 420, ['#e4d6b4', '#b8a484'], { size: 3, fade: true }); }
      if (e.heldBy) continue;
      const heavy = e.type === 'cyclops' || e.type === 'warlord' ? 0.22 : e.type === 'orc' ? 0.1 : 0.06;
      if (Math.random() < heavy) { const p = this.at(e); fx.add(p.x + (Math.random() - 0.5) * 12, p.y, (Math.random() - 0.5) * 8, -7, 480, ['#d8c8a4', '#b8a484'], { size: 2, fade: true }); }
      if (g.time < e.slowUntil && Math.random() < 0.15) { const p = this.at(e); fx.add(p.x + (Math.random() - 0.5) * 16, p.y - Math.random() * 26, 0, 12, 500, ['#ffffff', '#9ce4f8']); }
    }
  }

  /** The body of a fallen enemy hits the ground. */
  private crash(e: Effect): void {
    this.landed.add(e.id);
    const { fx } = this, type = e.enemy!, w = this.fallsTo(e), p = this.at(e), x = p.x + w * (type === 'dragon' ? 30 : 12), n = { goblin: 5, orc: 10, cyclops: 24, warlord: 26, dragon: 46 }[type];
    fx.burst(x, p.y, n, 30 + n, 560, ['#e4d6b4', '#b8a484', '#8c7a5e'], { size: 3, fade: true, flat: 0.4, up: 9 });
    if (type === 'goblin' || type === 'orc') return;
    fx.wave(x, p.y, type === 'dragon' ? 60 : 34, 420, ['#ecd6a4', '#ac8c66', '#6a5844']);
    fx.shake(type === 'cyclops' ? 2 : 3.5, type === 'cyclops' ? 180 : 420);
    this.hear('smash', e);
    if (type === 'dragon') fx.burst(x, p.y - 8, 50, 90, 1100, ['#fff0b8', '#f0a840', '#d8662c', '#7a2a20', '#3a3633'], { lit: true, size: 3, up: 40, g: 80 });
  }
  /** Side an enemy falls to: backwards, away from where it was going. */
  private fallsTo(e: Effect): number { return toViewDir(this.cam.orientation, e.px ?? 0, e.py ?? 0).dx < 0 ? 1 : -1; }

  /** Knocks an enemy back a few pixels; the rules know nothing of it. */
  private push(e: Effect): void {
    const it = this.game.enemies.find((q) => q.id === e.on);
    if (!it || this.game.time < it.frozenUntil) return;
    const d = toViewDir(this.cam.orientation, e.px ?? 0, e.py ?? 0), n = Math.hypot(d.dx, d.dy) || 1, k = (e.force ?? 1) * { goblin: 2.6, orc: 1.6, cyclops: 0.8, warlord: 0.7, dragon: 0.6 }[it.type], was = this.pushed.get(it) ?? { x: 0, y: 0 };
    this.pushed.set(it, { x: Math.max(-8, Math.min(8, was.x + (d.dx / n) * k)), y: Math.max(-4, Math.min(4, was.y + (d.dy / n) * k * 0.6)) });
  }

  private hear(name: SoundName | null, at: Pt, e?: Effect): void {
    if (e?.kind === 'hit' && e.color === '#f0a8ff') name = 'blast';
    if (e?.kind === 'hit' && e.color === '#ff8030') name = 'smash';
    if (e?.kind === 'death' && (e.enemy === 'dragon' || e.enemy === 'warlord' || e.enemy === 'cyclops')) name = 'bigDeath';
    if (name) this.onSound?.(name, (this.flat(at).x / this.cam.W) * 1.4 - 0.7);
  }

  private spark(e: Effect): void {
    const { fx } = this, p = e.z >= 50 ? this.flat(e) : this.at(e), y = p.y - e.z; // the dragon keeps its own height
    if (e.on !== undefined) this.push(e);
    const way = toViewDir(this.cam.orientation, e.px ?? 0, e.py ?? 0).dx < 0 ? -1 : 1, strong = e.level ?? 0;
    if (e.kind === 'hit') {
      if (e.color === '#f0a8ff') {
        fx.burst(p.x, y, 18 + strong * 8, 56 + strong * 14, 460, ['#ffffff', '#f0a8ff', '#c070f0', '#5a2ea0'], { lit: true, size: 2 + (strong > 1 ? 1 : 0) });
        fx.wave(p.x, p.y, 16 + strong * 8, 300, ['#f6d8ff', '#c070f0', '#6a3aa8']);
        if (strong > 1) fx.shake(1.2, 110);
      }
      else if (e.color === '#9ce4f8') { fx.burst(p.x, y, 10 + strong * 4, 46 + strong * 8, 460, ['#ffffff', '#9ce4f8', '#60bce8'], { lit: true, g: 130, up: 14, size: 2 }); fx.wave(p.x, p.y, 11 + strong * 5, 260, ['#e8fbff', '#8ccfe6']); }
      else if (e.color === '#ff8030') { fx.burst(p.x, y, 26, 64, 620, ['#ffffe0', '#ffc040', '#ff8030', '#a02428', '#403848'], { lit: true, size: 3, up: 12 }); fx.shake(1.5, 160); }
      else { // splinters fly on in the direction of the arrow
        for (let i = 0; i < 5 + strong * 3; i++) fx.add(p.x, y, way * (20 + Math.random() * 60), -20 - Math.random() * 40, 260 + Math.random() * 140, ['#ffffff', '#ffe8b0', '#b08a58', '#6a4c30'], { g: 260 });
        if ((e.force ?? 0) > 2) fx.wave(p.x, y, 7, 150, ['#fff6da', '#d8b47c'], 1);
        if ((e.force ?? 0) > 4) { // a sharpshooter's third arrow goes right through
          for (let i = 0; i < 16; i++) fx.add(p.x, y, way * (90 + Math.random() * 130), (Math.random() - 0.5) * 34, 260 + Math.random() * 120, ['#ffffff', '#ffe8b0', '#c8803a'], { lit: true, size: 2 });
          fx.wave(p.x, y, 15, 220, ['#ffffff', '#f0c878', '#a86a34'], 1);
        }
      }
    } else if (e.kind === 'death') {
      const boss = e.enemy === 'dragon' || e.enemy === 'warlord';
      if (e.how === 'ice') { // shatters
        fx.burst(p.x, y - 14, 34, 78, 640, ['#ffffff', '#d2f0fa', '#8ccfe6', '#4c93b8'], { lit: true, size: 3, up: 30, g: 230 });
        fx.wave(p.x, p.y, 24, 280, ['#ffffff', '#9ce4f8']);
      } else if (e.how === 'fire') fx.burst(p.x, y - 10, 20, 34, 760, ['#ffe9a0', '#f0a840', '#d8662c', '#5a524c', '#3a3633'], { lit: true, size: 3, up: 34 });
      else fx.burst(p.x, y - 12, 7, 34, 360, ['#ffffff', '#e8dcc0', '#a89878'], { size: 2, up: 8 });
      if (boss) { this.slowed = 750; fx.shake(3, 260); fx.wave(p.x, p.y, 70, 620, ['#fff4cc', '#f0b860', '#b0582c']); }
      if (e.enemy === 'warlord') fx.burst(p.x, y - 26, 26, 60, 900, ['#fff0b8', '#eec05a', '#a8702c'], { lit: true, size: 2, up: 40, g: 120 });
      if (e.enemy === 'dragon') fx.burst(p.x, y, 50, 90, 1000, ['#ffffe0', '#ffc040', '#ff8030', '#a02428'], { lit: true, size: 3, g: 60 });
    } else if (e.kind === 'coin') {
      fx.label(p.x, y - 6, `+${e.value ?? 0}`, '#ffe070');
      fx.burst(p.x, y, 5, 40, 520, ['#fff8c0', '#ffe070', '#c07c2c'], { g: 160, up: 46, lit: true, size: 2 });
    } else if (e.kind === 'blow') {
      fx.slash(p.x - way * 7, y, 11 + strong * 3, way, 170, ['#ffffff', '#f0e6cc', '#b8a888']);
      fx.burst(p.x, y, 6 + strong * 3, 56, 260, ['#ffffff', '#ffe0a0', '#c8803a'], { g: 160, lit: true });
      if (strong > 1) fx.shake(1, 80);
    } else if (e.kind === 'heal') { // breath of green over everyone near
      fx.wave(p.x, p.y, HEAL.radius, 620, ['#dcecb4', '#9cbc68', '#5f7d3c'], 0.6);
      for (const q of this.game.enemies) if (!q.flying && Math.hypot(q.x - e.x, q.y - e.y) < HEAL.radius) { const w = this.at(this.place(q)); fx.burst(w.x, w.y - 10, 5, 16, 700, ['#e4f0c0', '#a6c86a', '#5f7d3c'], { lit: true, size: 2, up: 22 }); }
    } else if (e.kind === 'steal') {
      fx.label(p.x, p.y - CASTLE.climb - 34, `-${e.value ?? 0}`, '#e8764e');
      fx.burst(p.x, p.y - CASTLE.climb - 12, 12, 46, 560, ['#fff8c0', '#ffe070', '#c07c2c'], { g: 170, up: 40, lit: true, size: 2 });
    } else if (e.kind === 'doom') {
      fx.wave(p.x, p.y, BURST_RADIUS, 340, ['#f0dcfa', '#a86ccc', '#4c2a68'], 0.6);
      fx.burst(p.x, p.y - 12, 24, 72, 560, ['#f0dcfa', '#b487cf', '#7d4aa0', '#2c1a3c'], { lit: true, size: 3, up: 16 });
    } else if (e.kind === 'slain') {
      fx.slash(p.x - way * 9, y - 3, 20, way, 240, ['#ffffff', '#f4e4c0', '#c8603c']);
      fx.shake(1.4, 120);
    } else if (e.kind === 'fall') {
      fx.burst(p.x, p.y - 12, 16, 40, 620, ['#d0d4d6', '#8a8f94', '#b8a484'], { size: 3, fade: true, up: 10 });
    } else if (e.kind === 'guard') {
      fx.burst(p.x, p.y - CASTLE.climb - 14, 16, 60, 420, ['#ffffff', '#d8dce0', '#8a8f94'], { lit: true, size: 2, up: 16, g: 90 });
    } else if (e.kind === 'rain') {
      this.volleys.push({ x: e.x, y: e.y, t0: e.t0, id: e.id });
    } else if (e.kind === 'frost') {
      this.chill = 1;
      // a gust of snow sweeps out from the castle over the whole field
      const far = Math.hypot(this.cam.W, this.cam.H);
      for (let i = 0; i < 260; i++) {
        const a = Math.random() * Math.PI * 2, v = far * (0.25 + Math.random() * 0.75), r = Math.random() * 40;
        fx.add(p.x + Math.cos(a) * r, p.y - 20 + Math.sin(a) * r * 0.6, Math.cos(a) * v, Math.sin(a) * v * 0.6, 700 + Math.random() * 600, ['#ffffff', '#e4f4fa', '#c4e0ea', '#9cc4d4'], { lit: true, size: 1 + (i % 3), fade: true });
      }
      for (const q of this.game.enemies) if (!q.flying) { const w = this.at(this.place(q)); fx.burst(w.x, w.y - 14, 10, 40, 620, ['#ffffff', '#c4ecf8', '#7cc0dc'], { lit: true, size: 2, up: 12, g: 80 }); }
      fx.shake(1.5, 260);
    } else if (e.kind === 'muster' || e.kind === 'leave') {
      fx.burst(p.x, p.y, 18, 40, 620, ['#e4d6b4', '#b8a484', '#8c7a5e'], { size: 3, fade: true, flat: 0.5, up: 10 });
    } else if (e.kind === 'clang') {
      fx.burst(p.x, y, 5, 60, 240, ['#ffffff', '#ffe8b0', '#c8903a'], { lit: true, g: 160 });
    } else if (e.kind === 'break') {
      fx.burst(p.x, y, 18, 58, 700, ['#d0d4d6', '#8a8f94', '#4c5054'], { size: 3, up: 26, g: 170 });
    } else if (e.kind === 'oil') {
      fx.burst(p.x, p.y, 40, 74, 620, ['#fff0b8', '#f0a840', '#d8662c', '#7a2a20'], { lit: true, size: 3, flat: 0.5, up: 16 });
      fx.shake(2.5, 220);
    } else if (e.kind === 'smash') {
      fx.burst(p.x, y, 26, 70, 520, ['#ecd6a4', '#ac8c66', '#856a50'], { size: 3, flat: 0.45, up: 14, g: 60 });
      fx.shake(2.5, 220);
    } else {
      fx.burst(p.x, p.y - CASTLE.climb - 10, 24, 60, 700, ['#ffc040', '#ff8030', '#a02428', '#6c635e'], { lit: true, size: 2, up: 26, g: 90 });
      fx.shake(3, 280);
    }
  }

  private faceLeft(o: Enemy | Defender): boolean {
    const dx = toViewDir(this.cam.orientation, o.dx, o.dy).dx;
    const was = this.facing.get(o);
    if (was !== undefined && Math.abs(dx) < Math.hypot(o.dx, o.dy) * 0.18) return was;
    this.facing.set(o, dx < 0);
    return dx < 0;
  }

  private draw(t: number): void {
    const { c, game: g, world } = this;
    const { W, H } = this.cam;
    const glows: GlowQueue = [];
    const lights: LightQueue = [];
    c.imageSmoothingEnabled = false;
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;

    c.drawImage(this.skyImg, 0, 0);
    for (const cl of this.clouds) c.drawImage(cl.img, Math.round(cl.x), cl.y);
    c.drawImage(this.farImg, 0, 0);
    this.sky.drawSky(c, W, this.groundTop + 6, this.mood);
    // the ground hides the lower part of clouds that hang behind the hills
    c.drawImage(this.terrainImg, 0, 0);
    this.life.drawGround(c, t);
    this.drawCurrent(t);
    this.drawArrows(t);
    this.drawOil(t, lights);
    this.drawSpots(t);

    const { gate } = this;
    const stands: Stand[] = world.props.map((p) => ({ y: p.y, draw: () => this.drawProp(p, t, glows, lights) }));
    for (const s of this.life.sheep) stands.push({ y: s.y, draw: () => this.life.drawSheep(c, s, t) });
    for (const a of this.life.critters) stands.push({ y: a.y, draw: () => this.life.drawCritter(c, a, t) });
    stands.push({ y: gate.y - 16, draw: () => drawAnim(c, this.castleAnim(this.triesLeft), t, gate.x, gate.y, false, 0, glows, lights) });
    for (const d of g.defenders) {
      const p = this.at(this.standing(d));
      stands.push({ y: p.y + (d.type === 'knight' ? 9 : 0), draw: () => this.drawDefender(d, p, t, glows, lights) });
    }
    for (const e of g.enemies) {
      if (e.flying) { pixelEllipse(c, this.at(e).x, this.at(e).y, 36, 7, 'rgba(14,17,20,0.28)'); continue; }
      const p = this.at(this.place(e));
      stands.push({ y: p.y, draw: () => this.drawEnemy(e, p, t, glows, lights) });
    }
    for (const fx of g.effects) if (fx.kind === 'death' && fx.enemy) {
      const p = fx.enemy === 'dragon' ? this.flat(fx) : this.at(fx);
      stands.push({ y: p.y, draw: () => this.drawCorpse(fx, p) });
    }
    for (const f of g.fires) for (let i = 0; i < 13; i++) {
      const p = this.at(f), a = i * 2.4, d = f.r * 0.88 * Math.sqrt((i + 0.5) / 13), y = p.y + Math.sin(a) * d * 0.52;
      const k = Math.min(1, (g.time - f.t0) / 200) * Math.min(1, (f.until - g.time) / 700);
      stands.push({ y, draw: () => this.drawFlame(p.x + Math.cos(a) * d, y, (11 + ((i * 7) % 8)) * k, i + f.id, t) });
    }
    stands.sort((a, b) => a.y - b.y);
    for (const s of stands) s.draw();

    for (const e of g.enemies) {
      if (!e.flying) continue;
      const p = this.flat(e);
      this.drawEnemy(e, { x: p.x, y: p.y - this.hover(t) }, t, glows, lights);
    }
    for (const s of g.shots) this.drawShot(s, t, glows, lights);
    this.drawVolleys();
    for (const fx of g.effects) if (fx.kind === 'smash') {
      const k = (g.time - fx.t0) / 600, p = this.at(fx);
      if (k < 1) ring(c, p.x, p.y, 8 + k * 42, 4 + k * 20, `rgba(236,214,164,${0.9 - k * 0.9})`, 0, 1);
    }
    c.globalAlpha = this.sky.overcast ? 0.05 : this.mood === 'dusk' ? 0.12 : 0.17;
    c.globalCompositeOperation = 'multiply';
    for (const cl of this.cloudShadows) c.drawImage(cl.img, Math.round(cl.x), cl.y);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    if (this.mistImg) for (let k = 0; k < 4; k++) { // over the marsh, in slow layers
      const off = (t / (70 + k * 23) + k * W * 0.6) % (W * 2), y = Math.round(this.groundTop + (H - this.groundTop) * (0.06 + k * 0.25));
      c.globalAlpha = 0.17 - k * 0.022;
      c.drawImage(this.mistImg, -Math.round(off), y); c.drawImage(this.mistImg, W * 2 - Math.round(off), y);
    }
    c.globalAlpha = 1;
    this.life.drawAir(c, t);
    this.fx.draw(c, false);

    this.lighting(t, glows, lights);
    if (this.chill > 0) { c.fillStyle = `rgba(190,226,240,${0.34 * this.chill})`; c.fillRect(0, 0, W, H); }
    // health bars go above every body and stay bright at night, so a crowd is readable
    for (const e of g.enemies) {
      const p = e.flying ? this.flat(e) : this.at(this.place(e));
      this.drawHealth(e, e.flying ? { x: p.x, y: p.y - this.hover(t) } : p);
    }
    for (const d of g.defenders) if (d.type === 'knight') this.drawKnightHealth(d);
    this.fx.draw(c, true);
    const [sx, sy] = this.fx.offset(), k = this.canvas.width / W;
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.drawImage(this.low, sx * k, sy * k, W * k, H * k);
  }

  /** Light carried along by the river. */
  private drawCurrent(t: number): void {
    const { c, current } = this;
    if (!current.length || this.land.snow) return;
    for (let k = 0; k < current.length / 3; k++) { // thin threads of light sliding downstream
      const p = current[Math.floor((k * 3 + t / 70 + (k % 3) * 1.7) % current.length)], off = ((k * 7) % 17) - 8, tw = Math.sin(t / 420 + k * 1.9);
      if (tw < 0) continue;
      const wide = this.cam.orientation !== 'tall', long = 3 + (k % 4);
      c.fillStyle = tw > 0.7 ? 'rgba(222,236,232,0.6)' : 'rgba(158,192,198,0.42)';
      c.fillRect(Math.round(p.x + (wide ? off : 0)), Math.round(p.y + (wide ? 0 : off * 0.8)), wide ? 1 : long, wide ? long : 1);
    }
  }

  /** Red arrows on the roads the next wave takes, on maps where that changes. */
  private drawArrows(t: number): void {
    const { c, game: g } = this, use = g.phase === 'build' ? g.roadsOf(g.wave) : null;
    if (!use) return;
    for (const k of use) {
      const lane = g.layout.lanes[k];
      for (let n = 0; n < 8; n++) {
        const s = 26 + ((t / 34 + n * 30) % 240), [x, y, dx, dy] = pointOnPath(lane, s), a = this.at({ x, y }), b = this.at({ x: x + dx, y: y + dy }), len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
        c.globalAlpha = Math.min(1, (s - 26) / 40, (266 - s) / 70);
        for (const [tone, o] of [['#2a1413', 1], ['#d2492e', 0]] as const) {
          c.fillStyle = tone;
          for (let q = -6; q <= 6; q++) c.fillRect(Math.round(a.x - ux * Math.abs(q) - uy * q), Math.round(a.y - uy * Math.abs(q) + ux * q * 0.8) + o, 3, 2);
        }
      }
    }
    c.globalAlpha = 1;
  }

  /** Scorched road under burning oil, and the mark where the player aims the next pot. */
  private drawOil(t: number, lights: LightQueue): void {
    const { c, game: g } = this;
    for (const f of g.fires) {
      const p = this.at(f), k = Math.min(1, (g.time - f.t0) / 160) * Math.min(1, (f.until - g.time) / 500);
      pixelEllipse(c, p.x, p.y, f.r * k, f.r * 0.52 * k, 'rgba(24,17,14,0.55)');
      for (let i = 0; i < 5; i++) { // embers glow in patches, not as one disc
        const a = i * 2.4 + f.id, d = f.r * 0.5 * k;
        pixelEllipse(c, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d * 0.5, f.r * 0.34 * k, f.r * 0.15 * k, `rgba(188,78,32,${0.42 + 0.14 * Math.sin(t / 110 + i * 2)})`);
      }
      lights.push({ x: p.x, y: p.y - 6, r: 46, color: '#ff8030' });
    }
    if (!g.aiming) return;
    // the whole road glows faintly; the aimed stretch is circled
    for (let i = 0; i < g.layout.path.length; i += 14) { const p = this.at(g.layout.path[i]); c.fillStyle = `rgba(255,190,110,${0.5 + 0.3 * Math.sin(t / 260 - i / 40)})`; c.fillRect(Math.round(p.x) - 1, Math.round(p.y), 3, 2); }
    const m = this.cursor && this.roadAt(this.cursor);
    if (m) {
      const p = this.at(m), oil = g.aiming === 'oil', r = oil ? g.oilRadius : g.power === 'rain' ? RAIN.radius : 22;
      pixelEllipse(c, p.x, p.y, r, r * 0.6, oil ? 'rgba(216,102,44,0.28)' : 'rgba(236,226,190,0.24)');
      ring(c, p.x, p.y, r, r * 0.6, oil ? '#ffc878' : '#fff2c8', t / 4000, 3);
    }
  }

  /** Arrows of the great volley, falling steeply from the upper left and staying in the ground for a while. */
  private drawVolleys(): void {
    const { c, game: g } = this, now = g.time, N = 84;
    if (g.phase !== 'wave') { this.volleys = []; return; }
    this.volleys = this.volleys.filter((v) => now - v.t0 < RAIN.ms + 1100);
    const down = this.art.arrow[Math.round((1.13 / (Math.PI * 2)) * HEADINGS)];
    for (const v of this.volleys) {
      const p = this.at(v), since = now - v.t0, dark = Math.min(1, since / 300) * Math.max(0, Math.min(1, (RAIN.ms - since) / 300));
      pixelEllipse(c, p.x, p.y, RAIN.radius, RAIN.radius * 0.6, `rgba(14,17,20,${0.26 * dark})`); // so many arrows cast a shadow
      for (let i = 0; i < N; i++) {
        const lands = 420 + (i / N) * (RAIN.ms - 420) + ((i * 53) % 90), a = i * 2.4 + v.id, d = RAIN.radius * Math.sqrt(((i * 29) % N) / N), k = since - lands;
        const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d * 0.6;
        if (k < -340 || k > 1000) continue;
        const up = k < 0 ? -k * 0.62 : 0;
        if (up) for (let q = 1; q < 13; q++) { c.globalAlpha = 0.7 * (1 - q / 13); c.fillStyle = '#f0e8d0'; c.fillRect(Math.round(x - (up + q * 2 + 6) * 0.47), Math.round(y - 8 - up - q * 2), 1, 2); }
        c.globalAlpha = k > 700 ? 1 - (k - 700) / 300 : 1;
        c.drawImage(down, Math.round(x - down.width / 2 - up * 0.47), Math.round(y - down.height / 2 - 4 - up));
        if (k >= 0 && k < 20) this.fx.burst(x, y, 2, 26, 300, ['#e4d6b4', '#a08a68'], { up: 18, g: 120, size: 2 });
      }
    }
    c.globalAlpha = 1;
  }

  /** One flame of burning oil, a few pixels wide, licking upwards. */
  private drawFlame(x: number, y: number, size: number, seed: number, t: number): void {
    const { c } = this, h = Math.round(size * (0.75 + 0.25 * Math.sin(t / 70 + seed * 5)));
    for (const [tone, wide, tall] of [['#8a2f22', 4.6, 1], ['#cf5f2a', 3.4, 0.78], ['#eda244', 2.1, 0.52], ['#fbe3a0', 1, 0.28]] as const) {
      c.fillStyle = tone;
      const top = Math.max(1, Math.round(h * tall));
      for (let j = 0; j < top; j++) {
        const k = j / top, w = Math.round(wide * Math.sin(Math.PI * Math.min(1, 0.3 + k * 0.7)) + 0.4);
        if (w > 0) c.fillRect(Math.round(x - w / 2 + Math.sin(t / 95 + seed + k * 2.6) * k * 2.4), Math.round(y) - j, w, 1);
      }
    }
  }

  /** Point of the enemies' path nearest to a view point, or null if that is well off the road. */
  private roadAt(v: Pt): Pt | null {
    let best: Pt | null = null, d = 44;
    this.game.layout.path.forEach((q, i) => { if (i % 3) return; const p = this.at(q), k = Math.hypot(p.x - v.x, p.y - v.y); if (k < d) { d = k; best = q; } });
    return best;
  }

  /** Map position of the road under a client point, or null if there is none near. */
  aimAt(clientX: number, clientY: number): Pt | null {
    this.setCursor(clientX, clientY);
    return this.cursor && this.roadAt(this.cursor);
  }

  private drawSpots(t: number): void {
    const { c, game: g } = this;
    const canBuild = g.phase === 'build' || g.phase === 'wave';
    if (canBuild) this.spots.forEach((s, i) => {
      const who = g.defenderAt(i);
      if (who?.type === 'knight') { this.drawPennant(s, t); return; }
      if (who) return;
      const sel = g.selectedSpot === i, pulse = 0.7 + 0.3 * Math.sin(t / 380 + i);
      const col = sel ? 'rgba(255,240,160,1)' : i === g.layout.shrine ? `rgba(156,228,248,${pulse})` : `rgba(255,244,200,${pulse})`;
      pixelEllipse(c, s.x, s.y, 11, 5, `rgba(255,232,140,${sel ? 0.45 : pulse * 0.28})`);
      ring(c, s.x, s.y, 16, 8, col, t / 9000, 3);
      c.fillStyle = col;
      c.fillRect(s.x - 3, s.y - 1, 7, 2);
      c.fillRect(s.x - 1, s.y - 3, 2, 6);
      // high ground: a small chevron over the plus
      if (g.layout.high[i]) for (const [tone, o] of [['#3a2418', 1], ['#eec05a', 0]] as const) {
        c.fillStyle = tone;
        for (const up of [0, 4]) for (let q = -3; q <= 3; q++) c.fillRect(s.x + q, s.y - 15 - up + Math.abs(q) + o, 1, 2);
      }
    });
    const d = g.selectedSpot === null ? undefined : g.defenderAt(g.selectedSpot);
    if (d) {
      const p = this.at(d.type === 'knight' ? d.post : d), { range } = g.stats(d);
      c.beginPath();
      c.ellipse(p.x, p.y, range, range, 0, 0, Math.PI * 2);
      c.fillStyle = 'rgba(255,241,161,0.1)';
      c.fill();
      ring(c, p.x, p.y, range, range, 'rgba(255,241,161,0.9)', t / 9000, 5);
    }
  }

  /** Marks the spot a knight belongs to while he is out on the road. */
  private drawPennant(s: Pt, t: number): void {
    const { c } = this;
    pixelEllipse(c, s.x, s.y, 9, 4, 'rgba(14,17,20,0.25)');
    c.fillStyle = '#3a2c23'; c.fillRect(s.x, s.y - 26, 2, 27);
    c.fillStyle = '#7a6048'; c.fillRect(s.x, s.y - 26, 1, 27);
    for (let i = 0; i < 11; i++) {
      const w = Math.round(Math.sin(t / 260 - i * 0.6) * (i / 8)), h = Math.max(1, 8 - Math.floor(i * 0.7));
      c.fillStyle = i % 4 === 3 ? '#77602f' : '#9a7c3c'; c.fillRect(s.x + 2 + i, s.y - 25 + Math.floor((8 - h) / 2) + w, 1, h);
    }
  }

  private drawProp(p: Prop, t: number, glows: GlowQueue, lights: LightQueue): void {
    // wind: gusts roll across the map from the left
    const n = p.imgs.length;
    const k = n > 1 ? Math.max(0, Math.min(n - 1, Math.round((Math.sin(t / 900 - p.phase * 2.2) + Math.sin(t / 2300 - p.phase)) * 0.75 + (SWAY.length - 1) / 2))) : 0;
    const img = p.imgs[k];
    const x = Math.round(p.x - img.width / 2), y = p.y - img.height + 2;
    this.c.drawImage(img, x, y);
    if (p.glow) glows.push({ img: p.glow, x, y });
    if (p.lights) for (const l of p.lights) lights.push({ x: x + l.x, y: y + l.y, r: l.r, color: l.color });
    if (p.kind === 'windmill') {
      const s = this.art.sails[Math.floor(t / 95) % SAIL_FRAMES];
      this.c.drawImage(s, x + MILL_HUB.x - SAIL_C, y + MILL_HUB.y - SAIL_C);
    }
  }

  /**
   * What a hero is doing: gathering strength just before a shot, following through after it, or
   * standing. `lunge` moves the body towards the target (a knight's step into the blow).
   */
  private action(d: Defender, t: number): { attacking: boolean; animT: number; lunge: number } {
    const g = this.game, since = g.time - (d.attackUntil - ATTACK_MS), frame = this.art.anims.get(heroSprite(d.type, 0, true))!.frameMs, spell = d.type === 'mage' || d.type === 'icewizard';
    if (g.time < d.attackUntil) {
      const k = since / ATTACK_MS, f = spell ? SPELL.gather + Math.floor(k * (SPELL.frames - SPELL.gather)) : d.type === 'archer' ? 1 + Math.floor(k * 3) : Math.floor(k * 4);
      return { attacking: true, animT: (f + 0.5) * frame, lunge: d.type === 'knight' ? Math.sin(Math.min(1, k * 1.25) * Math.PI) * 7 : 0 };
    }
    const soon = d.type === 'knight' ? 160 : 200;
    if (g.phase === 'wave' && d.cd > 0 && d.cd < soon && g.time >= d.stunUntil && this.hasTarget(d)) {
      if (d.type === 'knight') return { attacking: false, animT: t, lunge: -3 * (1 - d.cd / soon) };
      return { attacking: true, animT: (spell && d.cd < soon / 2 ? 1.5 : 0.5) * frame, lunge: 0 };
    }
    return { attacking: false, animT: t, lunge: 0 };
  }
  private hasTarget(d: Defender): boolean {
    const g = this.game;
    if (d.type === 'knight') return g.enemies.some((e) => e.heldBy === d.id);
    const { range } = g.stats(d), air = DEFENDERS[d.type].hitsAir;
    return g.enemies.some((e) => (air || !e.flying) && Math.hypot(e.x - d.x, e.y - d.y) <= range);
  }

  private drawDefender(d: Defender, p: Pt, t: number, glows: GlowQueue, lights: LightQueue): void {
    const { c, game: g } = this;
    const { attacking, animT, lunge } = this.action(d, t), a = this.art.anims.get(heroSprite(d.type, outfit(d.level, d.path), attacking))!;
    if (lunge) { const v = toViewDir(this.cam.orientation, d.dx, d.dy), n = Math.hypot(v.dx, v.dy) || 1; p = { x: p.x + (v.dx / n) * lunge, y: p.y + (v.dy / n) * lunge * 0.6 }; }
    // a few sparks as the new gear appears
    if (d.level > (this.seenLevel.get(d) ?? d.level)) {
      const tones = d.type === 'archer' ? ['#fff8c0', '#eec05a', '#c8903a'] : d.type === 'mage' ? ['#ffe8ff', '#f0a8ff', '#8a48d0'] : d.type === 'knight' ? ['#ffffff', '#c9ccc8', '#8a8f94'] : ['#ffffff', '#9ce4f8', '#3a88c8'];
      this.fx.burst(p.x, p.y - 26, 12, 30, 600, tones, { lit: true, up: 14, g: 30 });
    }
    this.seenLevel.set(d, d.level);
    const step = d.type === 'knight' ? this.walked.get(d) ?? 0 : 0, walking = step > 0 && step < 1, rest = d.type === 'knight' && this.resting(d);
    if (walking) p = { x: p.x, y: p.y - Math.round(Math.abs(Math.sin(t / 90)) * 2) };
    if (rest) c.globalAlpha = 0.8;
    pixelEllipse(c, p.x, p.y, 11, 4, SHADOW);
    pixelEllipse(c, p.x + 12, p.y + 2, 17, 4, CAST);
    drawAnim(c, a, animT, p.x, p.y + 1, this.faceLeft(d), attacking ? 0 : d.offset, glows, lights);
    c.globalAlpha = 1;
    // a gold chevron for each upgrade
    for (let k = 0; k < d.level; k++) {
      const x = Math.round(p.x) - (d.level * 4 - 2) + k * 8, y = p.y + 5;
      c.fillStyle = '#3a2418'; c.fillRect(x - 1, y - 1, 7, 5);
      c.fillStyle = '#c8903a'; c.fillRect(x + 2, y, 1, 1); c.fillRect(x + 1, y + 1, 3, 1); c.fillRect(x, y + 2, 5, 1);
    }
    if (g.time < d.stunUntil) for (let k = 0; k < 4; k++) {
      const q = t / 220 + (k * Math.PI) / 2;
      const x = Math.round(p.x + Math.cos(q) * 10), y = Math.round(p.y - a.anchorY - 2 + Math.sin(q) * 3);
      c.fillStyle = '#ffd040'; c.fillRect(x - 1, y, 3, 1); c.fillRect(x, y - 1, 1, 3);
      c.fillStyle = '#ffffe0'; c.fillRect(x, y, 1, 1);
    }
  }

  private drawEnemy(e: Enemy, p: Pt, t: number, glows: GlowQueue, lights: LightQueue): void {
    const { c, game: g } = this;
    const a = this.art.anims.get(enemySprite(e.type, e.look))!;
    const left = this.faceLeft(e);
    const y = p.y - this.climb(e) + (this.pushed.get(e)?.y ?? 0);
    // fade in at the edge of the map and out through the gate
    c.globalAlpha = e.flying ? 1 : Math.max(0, Math.min(1, e.s / 14, g.left(e) / 9));
    if (!e.flying) {
      if (e.type === 'warlord') { // everyone inside is under his protection
        const r = AURA.radius;
        pixelEllipse(c, p.x, y, r, r * 0.6, 'rgba(120,34,28,0.13)');
        ring(c, p.x, y, r, r * 0.6, 'rgba(196,84,60,0.75)', t / 16000, 4);
      }
      if (e.shielded) pixelEllipse(c, p.x, y, e.type === 'cyclops' ? 22 : 13, e.type === 'cyclops' ? 7 : 5, 'rgba(178,58,44,0.6)');
      pixelEllipse(c, p.x, y, e.type === 'cyclops' || e.type === 'warlord' ? 19 : e.type === 'orc' ? 12 : 9, e.type === 'cyclops' || e.type === 'warlord' ? 5 : 3.5, SHADOW);
      const k = e.type === 'cyclops' || e.type === 'warlord' ? 1.6 : 1;
      pixelEllipse(c, p.x + 11 * k, y + 2, 15 * k, 3.5 * k, CAST);
      if (g.time < e.slowUntil) pixelEllipse(c, p.x, y, 11, 4, 'rgba(156,228,248,0.6)');
      // the wolf orc's howl drives on everyone in this circle
      if (e.trait === 'shaman') ring(c, p.x, y, HEAL.radius, HEAL.radius * 0.6, 'rgba(150,186,98,0.5)', t / 14000, 4);
      if (e.trait === 'pack') { const w = (t / 1500) % 1; ring(c, p.x, y, PACK.radius * w, PACK.radius * 0.6 * w, `rgba(222,190,140,${0.6 * (1 - w)})`, 0, 2); }
      else if (e.urged) for (const k of [0, 1]) { c.fillStyle = 'rgba(222,190,140,0.75)'; c.fillRect(Math.round(p.x + (left ? 11 : -14) + (left ? 1 : -1) * ((t / 45 + k * 4) % 7)), y - 5 - k * 6, 4, 1); }
    }
    const back = this.pushed.get(e);
    if (back) p = { x: p.x + back.x, y: p.y };
    const frozen = g.time < e.frozenUntil;
    if (frozen) t = 0; // caught in mid-step
    else if (e.heldBy) { // shoves against the knight instead of walking
      const k = ((t + e.offset * 3) / 700) % 1, push = k < 0.25 ? Math.sin((k / 0.25) * Math.PI) * 4 : 0, v = this.flat({ x: e.dx, y: e.dy }), o = this.flat({ x: 0, y: 0 }), n = Math.hypot(v.x - o.x, v.y - o.y) || 1;
      p = { x: p.x + ((v.x - o.x) / n) * push, y: p.y };
      t = Math.floor(t / 700) * 60;
    }
    drawAnim(c, a, t, p.x, y + 1, left, e.offset, glows, lights);
    if (g.focus === e.id) this.drawMark(p.x, y - a.anchorY, t);
    if (frozen) this.drawIce(p.x, y, e.type === 'cyclops' ? 17 : e.type === 'orc' ? 12 : 9, a.anchorY);
    if (g.time < e.hitUntil) {
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha *= 0.45;
      drawAnim(c, a, t, p.x, y + 1, left, e.offset);
      c.globalCompositeOperation = 'source-over';
    }
    c.globalAlpha = 1;
  }

  /** A red wedge over the enemy everyone aims at. */
  private drawMark(x: number, y: number, t: number): void {
    const { c } = this, bob = Math.round(Math.sin(t / 130) * 2), cx = Math.round(x), top = Math.round(y) - 17 + bob;
    for (const [tone, grow] of [['#24120f', 1], ['#d2492e', 0]] as const) {
      c.fillStyle = tone;
      for (let j = -grow; j < 9 + grow; j++) { const w = Math.max(0, Math.round((9 - j) * 0.62) + grow); c.fillRect(cx - w, top + j, w * 2 + 1, 1); }
    }
    c.fillStyle = '#f0a070'; c.fillRect(cx - 4, top + 1, 5, 1); c.fillRect(cx - 3, top + 2, 2, 1);
  }

  /** Block of ice around a frozen enemy. */
  private drawIce(x: number, y: number, w: number, h: number): void {
    const { c } = this, cx = Math.round(x), top = Math.round(y - h * 0.8);
    for (let j = top; j <= y + 2; j++) {
      const k = (j - top) / (y + 2 - top), half = Math.round(w * Math.min(1, 0.45 + k * 1.1) + (j % 7 < 3 ? 1 : 0));
      c.fillStyle = 'rgba(150,204,224,0.42)'; c.fillRect(cx - half, j, half * 2, 1);
      c.fillStyle = 'rgba(236,248,252,0.8)'; c.fillRect(cx - half, j, 1, 1);
      c.fillStyle = 'rgba(58,110,140,0.8)'; c.fillRect(cx + half - 1, j, 1, 1);
    }
    c.fillStyle = 'rgba(244,252,255,0.75)';
    for (let k = 0; k < 7; k++) c.fillRect(cx - Math.round(w * 0.5) + k, Math.round(y - h * 0.3) - k, 1, 2);
  }

  private hover(t: number): number {
    return FLY_Z - Math.round(Math.sin(t / 500) * 3);
  }

  private climb(e: Enemy): number {
    const rest = this.game.left(e);
    return e.flying || rest > RAMP ? 0 : Math.round(CASTLE.climb * (1 - rest / RAMP));
  }

  /** A knight's health while he fights, or how far he has recovered. */
  private drawKnightHealth(d: Defender): void {
    const g = this.game, full = g.stats(d).hp ?? 1, rest = this.resting(d);
    const k = rest ? Math.max(0, 1 - (d.restUntil - g.time) / g.restOf(d)) : d.hp / full;
    if (k >= 1 || g.phase !== 'wave') return;
    const p = this.at(this.standing(d)), c = this.c, x = Math.round(p.x) - 11, y = Math.round(p.y - this.art.anims.get(heroSprite('knight', 0))!.anchorY) - 1;
    c.fillStyle = '#14171b'; c.fillRect(x - 1, y - 1, 24, 5);
    c.fillStyle = '#3f3d3a'; c.fillRect(x, y, 22, 3);
    const w = Math.max(1, Math.round(22 * k));
    c.fillStyle = rest ? '#6d665a' : '#5f83a0'; c.fillRect(x, y, w, 3);
    c.fillStyle = rest ? '#938a7d' : '#a4c4d8'; c.fillRect(x, y, w, 1);
  }

  private drawHealth(e: Enemy, p: Pt): void {
    if (e.hp >= e.maxHp) return;
    const c = this.c, k = Math.max(0, e.hp / e.maxHp);
    const w = e.type === 'dragon' ? 64 : e.type === 'warlord' ? 44 : e.type === 'cyclops' ? 30 : e.type === 'orc' ? 22 : 16;
    const x = Math.round(p.x - w / 2), y = Math.round(p.y - this.climb(e) - this.art.anims.get(e.type)!.anchorY - (e.flying ? 5 : 1));
    const [lit, base] = k > 0.6 ? ['#c2d468', '#7c9c38'] : k > 0.3 ? ['#eec05a', '#b07830'] : ['#e0643e', '#96342a'];
    c.fillStyle = '#14171b'; c.fillRect(x - 1, y - 1, w + 2, 5);
    c.fillStyle = '#3f3d3a'; c.fillRect(x, y, w, 3);
    const fill = Math.max(1, Math.round(w * k));
    c.fillStyle = base; c.fillRect(x, y, fill, 3);
    c.fillStyle = lit; c.fillRect(x, y, fill, 1);
  }

  /** A fallen enemy; see fall.ts. Whoever dies frozen leaves only splinters. */
  private drawCorpse(e: Effect, p: Pt): void {
    const type = e.enemy!, since = this.game.time - e.t0, k = since / FALL_MS[type];
    if (k >= 1 || e.how === 'ice') return;
    const { c } = this, a = this.art.anims.get(enemySprite(type, e.look))!, way = this.fallsTo(e), f = a.frame(0, way > 0).img;
    const ground = type === 'dragon' ? this.at(e).y : p.y, high = type === 'dragon' ? FLY_Z + ground - p.y : 0;
    pixelEllipse(c, p.x, ground, type === 'goblin' ? 9 : type === 'orc' ? 12 : 20, 4, `rgba(14,17,20,${0.3 * (1 - k)})`);
    if (type === 'dragon' && k < 0.55 && Math.random() < 0.8) this.fx.add(p.x + way * 60 * k + (Math.random() - 0.5) * 40, ground - high * (1 - (k * 2) ** 2) - Math.random() * 20, 0, -20, 700, ['#ffc040', '#ff8030', '#a02428', '#4a4440'], { lit: true, size: 3 });
    drawFall(c, f, a.anchorY, type, p.x, ground, high, way, k);
    if (since < 110) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.6; drawFall(c, f, a.anchorY, type, p.x, ground, high, way, k); c.globalCompositeOperation = 'source-over'; }
    c.globalAlpha = 1;
  }

  private drawShot(s: Shot, t: number, glows: GlowQueue, lights: LightQueue): void {
    const p = this.shotAt(s);
    if (s.kind === 'arrow' || s.kind === 'iceShard') {
      const set = s.kind === 'arrow' ? this.art.arrow : this.art.ice;
      const img = set[((Math.round((p.heading / (Math.PI * 2)) * HEADINGS) % HEADINGS) + HEADINGS) % HEADINGS];
      const x = Math.round(p.x - img.width / 2), y = Math.round(p.y - img.height / 2);
      this.c.drawImage(img, x, y);
      if (s.kind === 'iceShard') { glows.push({ img, x, y }); lights.push({ x: p.x, y: p.y, r: 16, color: '#9ce4f8' }); }
      return;
    }
    const a = this.art.anims.get(s.kind)!;
    drawAnim(this.c, a, t, p.x, p.y + a.h / 2, Math.cos(p.heading) < 0, 0, glows, lights);
  }

  // ------------------------------------------------------------------ light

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

  /** Soft round light, painted once per colour and size. */
  private lightDisc(r: number, color: string, strength: number): Img {
    const key = `${r}|${color}|${strength}`;
    let d = this.lightDiscs.get(key);
    if (!d) {
      d = document.createElement('canvas');
      d.width = d.height = r * 2;
      const g = d.getContext('2d')!, grad = g.createRadialGradient(r, r, 0, r, r, r);
      grad.addColorStop(0, hexA(color, strength));
      grad.addColorStop(0.5, hexA(color, strength * 0.35));
      grad.addColorStop(1, hexA(color, 0));
      g.fillStyle = grad;
      g.fillRect(0, 0, r * 2, r * 2);
      this.lightDiscs.set(key, d);
    }
    return d;
  }

  private lighting(t: number, glows: GlowQueue, lights: LightQueue): void {
    const c = this.c;
    const { W, H } = this.cam;
    const mood = this.mood;
    const torch = mood === 'night' && this.torch && this.cursor ? this.captureTorch(t) : null;
    if (mood !== 'day') {
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = mood === 'night' ? '#8490c2' : '#f4bc94';
      c.fillRect(0, 0, W, H);
    }
    if (mood === 'dusk') {
      c.globalCompositeOperation = 'screen';
      c.globalAlpha = 0.75 + Math.sin(t / 2400) * 0.2;
      c.drawImage(this.shaftImg, 0, 0);
      c.globalAlpha = 1;
    }
    c.globalCompositeOperation = 'source-over';
    const off = (t / 120) % (W * 2), fogY = this.groundTop - 24;
    if (mood !== 'day') {
      c.drawImage(this.fogImg, -off, fogY);
      c.drawImage(this.fogImg, W * 2 - off, fogY);
    }
    if (torch) c.drawImage(this.torchBuf, torch.x - TORCH_R, torch.y - TORCH_R); // the un-darkened, warm-tinted map
    if (mood !== 'day') {
      for (const gq of glows) c.drawImage(gq.img, gq.x, gq.y);
      c.globalCompositeOperation = 'lighter';
      const strength = mood === 'night' ? 0.34 : 0.18;
      for (const l of lights) {
        const r = Math.round(l.r);
        c.drawImage(this.lightDisc(r, l.color, strength), Math.round(l.x - r), Math.round(l.y - r));
      }
    }
    if (torch) {
      // faint warm glow on top, so the lit circle reads as firelight
      c.globalCompositeOperation = 'lighter';
      c.drawImage(this.lightDisc(60, '#ffaa5a', 0.16), torch.x - 60, torch.y - 60);
    }
    c.globalCompositeOperation = mood === 'night' ? 'lighter' : 'source-over';
    for (const m of this.motes) {
      const blink = Math.sin(t / 400 + m.phase * 3);
      const x = Math.round(m.x), y = Math.round(m.y);
      if (mood === 'night') {
        if (blink < -0.2) continue;
        c.fillStyle = 'rgba(220,255,120,0.9)';
        c.fillRect(x, y, 1, 1);
        c.fillStyle = 'rgba(180,255,90,0.25)';
        c.fillRect(x - 1, y, 3, 1);
        c.fillRect(x, y - 1, 1, 3);
      } else if (blink > 0.3) {
        c.fillStyle = mood === 'dusk' ? 'rgba(255,200,120,0.8)' : 'rgba(255,250,200,0.7)';
        c.fillRect(x, y, 1, 1);
      }
    }
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = mood === 'night' ? 'rgba(150,168,196,0.75)' : 'rgba(244,247,246,0.9)';
    for (const f of this.flakes) c.fillRect(Math.round(f.x), Math.round(f.y), f.vy > 23 ? 2 : 1, f.vy > 23 ? 2 : 1);
    this.sky.drawFront(c, W, H, this.groundTop, mood);
    c.drawImage(this.vignetteImg, 0, 0);
  }
}

/** Most effects are heard under their own name. */
const EFFECT_SOUND: Record<Effect['kind'], SoundName | null> = { heal: 'heal', steal: 'steal', doom: 'blast', slain: 'blow', rain: 'volley', frost: 'bell', muster: 'muster', leave: null, hit: 'hit', death: 'death', coin: 'coin', smash: 'smash', keep: 'keep', clang: 'clang', break: 'break', oil: 'oil', blow: 'blow', fall: 'fall', guard: 'guard' };

/** Torch capture size (view px); the lit circle flickers inside it. */
const TORCH_R = 66;

function release(img: Img | undefined): void {
  if (img) { img.width = 0; img.height = 0; }
}

function canvasFrom(img: ImageData): Img {
  const cv = document.createElement('canvas');
  cv.width = img.width; cv.height = img.height;
  cv.getContext('2d')!.putImageData(img, 0, 0);
  return cv;
}

/** Pixel ellipse outline. With dash > 1 it is broken into dashes that slowly turn (phase in turns). */
function ring(c: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, color: string, phase: number, dash: number): void {
  c.fillStyle = color;
  const n = Math.max(24, Math.round((rx + ry) * 3.2)), dashes = Math.max(4, Math.round(n / (dash * 3)));
  for (let i = 0; i < n; i++) {
    if (dash > 1 && (((i / n + phase) * dashes) % 1) > 0.62) continue;
    const a = (i / n) * Math.PI * 2;
    c.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 1, 1);
  }
}

function hexA(hex: string, a: number): string {
  const h = hex.replace('#', '');
  return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`;
}

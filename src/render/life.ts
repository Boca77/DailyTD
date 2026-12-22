// Ambient life: nothing here affects the game. Sheep graze, ducks paddle, birds cross,
// butterflies visit flowers, chimneys smoke, leaves fall and cloud shadows slide by.
import { rng } from '../art/pixel';
import { C } from '../art/palette';
import type { Land } from '../art/lands';
import { CHIMNEY, COTTAGE, bird, butterfly, duck, lilyPad, sheep } from '../art/props';
import { CRITTERS, critter, type CritterKind } from '../art/critters';
import type { Pt } from '../game/layout';
import type { Fx } from './fx';
import type { Mood } from './sky';
import { toImage, type Img } from './spriteCache';
import { PASTURE, type Prop, type World } from './world';

type Pose = [right: Img, left: Img];
export type LifeArt = { sheep: Pose[]; duck: Pose[]; bird: Pose[]; butterflies: Img[][]; lily: Img; critters: Record<CritterKind, Pose[]> };
export function buildLifeArt(): LifeArt {
  const poses = (f: (n: number) => ReturnType<typeof sheep>, n: number): Pose[] => Array.from({ length: n }, (_, i) => [toImage(f(i)), toImage(f(i).flipped())]);
  return {
    sheep: poses(sheep, 4), duck: poses(duck, 2), bird: poses(bird, 4), lily: toImage(lilyPad()), critters: Object.fromEntries(CRITTERS.map((k) => [k, Array.from({ length: 4 }, (_, i) => [toImage(critter(k, i)), toImage(critter(k, i).flipped())])])) as LifeArt['critters'],
    butterflies: [C.gold, C.arcane, C.ice, C.roofTile].map((ramp) => [toImage(butterfly(0, ramp)), toImage(butterfly(1, ramp))]),
  };
}

type Sheep = Pt & { tx: number; ty: number; wait: number; left: boolean; phase: number };
/** An animal about the place; it wanders around where it lives. */
type Critter = Sheep & { kind: CritterKind; home: Pt };
/** how far each strays, how fast it walks (px/ms) and the longest it stands still (ms) */
const HABITS: Record<CritterKind, [number, number, number]> = { hen: [12, 0.016, 3200], heron: [0, 0, 1e9], deer: [12, 0.012, 9000], crow: [12, 0.02, 4200] };
type Bird = Pt & { v: number; phase: number };

export class Life {
  readonly sheep: Sheep[] = [];
  readonly critters: Critter[] = [];
  private birds: Bird[] = [];
  private nextFlock = 2500;
  private flutter: (Pt & { phase: number; art: Img[] })[] = [];
  private glints: Pt[] = [];
  private smokeAt = 0;
  private leafAt = 0;
  private chimneys: Pt[];
  private leafy: Prop[];

  constructor(private art: LifeArt, private world: World, private W: number, private H: number, private groundTop: number, private mood: Mood, private land: Land, seed: number, private walkable: (x: number, y: number) => boolean) {
    const r = rng(seed + 77);
    const { pasture } = world;
    if (pasture) for (let k = 0; k < 40 && this.sheep.length < 3; k++) {
      const x = pasture.x + (r() - 0.5) * PASTURE.w * 0.8, y = pasture.y - r() * 26;
      if (walkable(x, y)) this.sheep.push({ x, y, tx: x, ty: y, wait: r() * 6000, left: r() < 0.5, phase: r() * 1000 });
    }
    for (const q of world.critters) if (mood !== 'night' || q.kind === 'deer') this.critters.push({ x: q.x, y: q.y, home: { x: q.x, y: q.y }, kind: q.kind, tx: q.x, ty: q.y, wait: r() * 5000, left: r() < 0.5, phase: r() * 4000 });
    for (const m of world.meadows) if (mood !== 'night' && land.season !== 'autumn') this.flutter.push({ x: m.x, y: m.y, phase: r() * 100, art: art.butterflies[Math.floor(r() * art.butterflies.length)] });
    if (!land.snow) for (const p of world.ponds) for (let k = 0; k < 9; k++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * 0.75;
      this.glints.push({ x: Math.round(p.x + Math.cos(a) * d * p.rx), y: Math.round(p.y + Math.sin(a) * d * p.ry) });
    }
    this.chimneys = world.props.filter((p) => p.kind === 'cottage').map((p) => ({ x: p.x - COTTAGE.w / 2 + CHIMNEY.x, y: p.y - COTTAGE.h + 2 + CHIMNEY.y }));
    this.leafy = world.props.filter((p) => p.sheds && land.falling.length > 0);
  }

  update(dt: number, fx: Fx): void {
    for (const s of this.sheep) {
      if ((s.wait -= dt) > 0) continue;
      const d = Math.hypot(s.tx - s.x, s.ty - s.y);
      if (d < 1) {
        const home = this.world.pasture!;
        const x = home.x + (Math.random() - 0.5) * PASTURE.w * 0.8, y = home.y - Math.random() * 26;
        if (this.walkable(x, y)) { s.tx = x; s.ty = y; s.left = x < s.x; }
        s.wait = 2500 + Math.random() * 7000;
        continue;
      }
      s.x += ((s.tx - s.x) / d) * dt * 0.007; s.y += ((s.ty - s.y) / d) * dt * 0.007;
    }
    for (const s of this.critters) {
      const [far, speed, rest] = HABITS[s.kind];
      if (!far || (s.wait -= dt) > 0) continue;
      const d = Math.hypot(s.tx - s.x, s.ty - s.y);
      if (d < 1) {
        const x = s.home.x + (Math.random() - 0.5) * far * 2, y = s.home.y + (Math.random() - 0.5) * far * 0.7;
        if (this.walkable(x, y) && this.walkable((x + s.x) / 2, (y + s.y) / 2)) { s.tx = x; s.ty = y; s.left = x < s.x; }
        s.wait = 600 + Math.random() * rest;
        continue;
      }
      s.x += ((s.tx - s.x) / d) * dt * speed; s.y += ((s.ty - s.y) / d) * dt * speed;
    }
    for (const b of this.birds) b.x += (b.v * dt) / 1000;
    this.birds = this.birds.filter((b) => b.x > -40 && b.x < this.W + 40);
    if (this.mood !== 'night' && (this.nextFlock -= dt) < 0) {
      this.nextFlock = 9000 + Math.random() * 12000;
      const right = Math.random() < 0.5, y = this.groundTop * 0.4 + Math.random() * this.H * 0.35, v = (right ? 1 : -1) * (26 + Math.random() * 10);
      for (let k = 0; k < 3 + Math.random() * 4; k++) {
        const row = Math.ceil(k / 2) * (k % 2 ? 1 : -1);
        this.birds.push({ x: (right ? -8 : this.W + 8) - Math.sign(v) * Math.abs(row) * 9, y: y + row * 6, v, phase: Math.random() * 400 });
      }
    }
    if ((this.smokeAt -= dt) < 0) {
      this.smokeAt = 190;
      for (const p of this.chimneys) fx.add(p.x + Math.random() * 2, p.y, 3 + Math.random() * 3, -9 - Math.random() * 4, 2600, ['#d5d2c6', '#c0beb6', '#a8a8a4'], { size: 4, fade: true });
    }
    if ((this.leafAt -= dt) < 0 && this.leafy.length) {
      this.leafAt = this.land.fallMs * (1 + Math.random() * 1.2);
      const t = this.leafy[Math.floor(Math.random() * this.leafy.length)];
      const ramp = this.land.falling[Math.floor(Math.random() * this.land.falling.length)];
      fx.add(t.x + (Math.random() - 0.5) * 24, t.y - t.imgs[0].height * 0.5, 7 + Math.random() * 6, 7 + Math.random() * 5, 2600, [ramp[1], ramp[2], ramp[1], ramp[3]], { size: 2 });
    }
  }

  /** Things lying on the ground or water, under everything that stands. */
  drawGround(c: CanvasRenderingContext2D, t: number): void {
    if (this.land.snow) return; // the pond is frozen, the ducks have gone
    for (const [k, p] of this.world.ponds.entries()) {
      for (const [i, g] of this.glints.entries()) {
        const tw = Math.sin(t / 480 + i * 1.7);
        if (tw < 0.1) continue;
        c.fillStyle = tw > 0.75 ? '#e4f8f4' : '#8cc8d8';
        c.fillRect(g.x - (tw > 0.75 ? 2 : 1), g.y, tw > 0.75 ? 5 : 3, 1);
      }
      c.drawImage(this.art.lily, Math.round(p.x - p.rx * 0.62), Math.round(p.y + p.ry * 0.2));
      c.drawImage(this.art.lily, Math.round(p.x + p.rx * 0.3), Math.round(p.y - p.ry * 0.55));
      const a = t / 5200 + k;
      const x = p.x + Math.cos(a) * p.rx * 0.5, y = p.y + Math.sin(a) * p.ry * 0.42;
      const left = Math.sin(a) > 0;
      c.fillStyle = 'rgba(216,244,244,0.6)';
      const w = 6 + Math.floor((t / 260) % 4);
      c.fillRect(Math.round(x - w), Math.round(y + 3), w * 2, 1);
      c.fillRect(Math.round(x + (left ? 6 : -12)), Math.round(y + 1), 6, 1);
      c.drawImage(this.art.duck[Math.floor(t / 420) % 2][left ? 1 : 0], Math.round(x - 6), Math.round(y - 7));
    }
  }

  drawSheep(c: CanvasRenderingContext2D, s: Sheep, t: number): void {
    const moving = s.wait <= 0;
    const f = moving ? 2 + (Math.floor(t / 170) % 2) : Math.floor((t + s.phase) / 700) % 4 === 0 ? 1 : 0;
    c.fillStyle = 'rgba(14,17,20,0.28)';
    c.fillRect(Math.round(s.x - 11), Math.round(s.y - 1), 22, 2);
    c.drawImage(this.art.sheep[f][s.left ? 1 : 0], Math.round(s.x - 16), Math.round(s.y - 22));
  }

  drawCritter(c: CanvasRenderingContext2D, s: Critter, t: number): void {
    const walks = s.wait <= 0, quick = s.kind === 'hen' || s.kind === 'crow', beat = (t + s.phase) / (quick ? 420 : 2300);
    const f = walks ? 2 + (Math.floor(t / (quick ? 110 : 190)) % 2) : quick ? (Math.floor(beat) % 5 < 2 && Math.floor(beat * 2.4) % 2 ? 1 : 0) : Math.floor(beat) % (s.kind === 'deer' ? 3 : 5) ? 0 : 1;
    const img = this.art.critters[s.kind][f][s.left ? 1 : 0], x = Math.round(s.x - img.width / 2), y = Math.round(s.y - img.height + 1);
    if (s.kind === 'heron') { c.fillStyle = 'rgba(214,232,230,0.5)'; const w = 4 + Math.floor((t / 340 + s.phase) % 4); c.fillRect(Math.round(s.x - w), Math.round(s.y), w * 2, 1); }
    else { c.fillStyle = 'rgba(14,17,20,0.28)'; c.fillRect(x + 2, Math.round(s.y - 1), Math.round(img.width * 0.75), 2); }
    c.drawImage(img, x, y);
  }

  /** Butterflies and birds, above the scenery. */
  drawAir(c: CanvasRenderingContext2D, t: number): void {
    for (const b of this.flutter) {
      const k = t / 1000 + b.phase;
      const x = b.x + Math.sin(k * 0.7) * 16 + Math.sin(k * 1.9) * 5, y = b.y - 6 + Math.cos(k * 0.9) * 7 + Math.sin(k * 3.1) * 2;
      c.drawImage(b.art[Math.floor(t / 110 + b.phase) % 2], Math.round(x), Math.round(y));
    }
    for (const b of this.birds) {
      const y = b.y + Math.sin((t + b.phase) / 600) * 2;
      c.fillStyle = 'rgba(14,17,20,0.2)';
      if (y + 46 > this.groundTop) c.fillRect(Math.round(b.x - 2), Math.round(y + 46), 6, 1);
      c.drawImage(this.art.bird[Math.floor((t + b.phase) / 130) % 4][b.v < 0 ? 1 : 0], Math.round(b.x - 5), Math.round(y));
    }
  }
}

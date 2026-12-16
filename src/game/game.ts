// Game state and simulation. No rendering here; the renderer and the React UI
// both read from this object. Everything is in world coordinates and ms.
import {
  CYCLOPS_STUN, DEFENDERS, DRAGON_FIRE, ENEMIES, KEEP_HP, SELL_REFUND, START_GOLD, WAVE_COUNT,
  type DefType, type EnemyType,
} from './config';
import { generateLayout, pointOnPath, type Layout } from './layout';
import { generateWaves, type Wave } from './waves';

export type Phase = 'ready' | 'build' | 'wave' | 'won' | 'lost';

/** How long a defender shows its attack pose after each shot (ms). */
export const ATTACK_MS = 340;

export type Enemy = {
  id: number; type: EnemyType; s: number; hp: number; maxHp: number;
  x: number; y: number; flip: boolean; flying: boolean;
  slowUntil: number; slowAmt: number; nextAbility: number; offset: number; hitUntil: number;
};
export type Defender = {
  id: number; spot: number; type: DefType; level: 0 | 1 | 2;
  x: number; y: number; cd: number; flip: boolean; attackUntil: number; stunUntil: number;
  invested: number; offset: number;
};
export type Shot = {
  id: number; kind: 'arrow' | 'magicBolt' | 'iceShard' | 'fireball';
  x: number; y: number; targetEnemy?: number; targetDef?: number; tx: number; ty: number;
  dmg: number; magic: boolean; splash: number; slow: number; slowMs: number; speed: number;
};
export type Effect = { kind: 'hit' | 'death' | 'coin' | 'smash' | 'keep'; x: number; y: number; t0: number; color: string };

export type Result = { won: boolean; score: number; wave: number; hp: number; kills: number; breakdown: [string, number][] };

export type Snapshot = {
  phase: Phase; gold: number; hp: number; score: number; wave: number; waveCount: number;
  enemiesLeft: number; speed: number; result: Result | null; selectedSpot: number | null; version: number;
};

export class Game {
  readonly layout: Layout;
  readonly waves: Wave[];
  phase: Phase = 'ready';
  gold = START_GOLD;
  hp = KEEP_HP;
  score = 0;
  /** index of the current (or next) wave */
  wave = 0;
  time = 0;
  speed = 1;
  kills = 0;
  enemies: Enemy[] = [];
  defenders: Defender[] = [];
  shots: Shot[] = [];
  effects: Effect[] = [];
  result: Result | null = null;
  selectedSpot: number | null = null;

  private queue: { type: EnemyType; at: number }[] = [];
  private nextId = 1;
  private version = 0;
  private snap: Snapshot | null = null;
  private listeners = new Set<() => void>();
  onFinish: ((r: Result) => void) | null = null;

  constructor(seed: number) {
    this.layout = generateLayout(seed);
    this.waves = generateWaves(seed);
  }

  // ---------------------------------------------------------------- UI plumbing

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = (): Snapshot => {
    if (!this.snap || this.snap.version !== this.version) {
      this.snap = {
        phase: this.phase, gold: this.gold, hp: this.hp, score: this.score, wave: this.wave, waveCount: WAVE_COUNT,
        enemiesLeft: this.enemies.length + this.queue.length, speed: this.speed, result: this.result,
        selectedSpot: this.selectedSpot, version: this.version,
      };
    }
    return this.snap;
  };

  private changed(): void {
    this.version++;
    for (const fn of this.listeners) fn();
  }

  // ---------------------------------------------------------------- actions

  /** Fresh attempt on the same daily map. */
  startAttempt(): void {
    this.phase = 'build';
    this.gold = START_GOLD;
    this.hp = KEEP_HP;
    this.score = 0;
    this.wave = 0;
    this.time = 0;
    this.kills = 0;
    this.enemies = [];
    this.defenders = [];
    this.shots = [];
    this.effects = [];
    this.queue = [];
    this.result = null;
    this.selectedSpot = null;
    this.changed();
  }

  startWave(): void {
    if (this.phase !== 'build') return;
    this.phase = 'wave';
    let at = this.time;
    this.queue = this.waves[this.wave].spawns.map((s) => ({ type: s.type, at: (at += s.delay) }));
    this.changed();
  }

  setSpeed(s: number): void {
    this.speed = s;
    this.changed();
  }

  select(spot: number | null): void {
    this.selectedSpot = spot;
    this.changed();
  }

  defenderAt(spot: number): Defender | undefined {
    return this.defenders.find((d) => d.spot === spot);
  }

  canAct(): boolean {
    return this.phase === 'build' || this.phase === 'wave';
  }

  place(spot: number, type: DefType): boolean {
    const spec = DEFENDERS[type];
    if (!this.canAct() || this.defenderAt(spot) || this.gold < spec.cost) return false;
    const p = this.layout.spots[spot];
    this.gold -= spec.cost;
    this.defenders.push({
      id: this.nextId++, spot, type, level: 0, x: p.x, y: p.y, cd: 300, flip: p.x > this.layout.gate.x,
      attackUntil: 0, stunUntil: 0, invested: spec.cost, offset: (spot * 377) % 1000,
    });
    this.selectedSpot = null;
    this.changed();
    return true;
  }

  upgradeCost(d: Defender): number | null {
    return d.level >= 2 ? null : DEFENDERS[d.type].upgradeCost[d.level as 0 | 1];
  }

  upgrade(spot: number): boolean {
    const d = this.defenderAt(spot);
    if (!d || !this.canAct()) return false;
    const cost = this.upgradeCost(d);
    if (cost === null || this.gold < cost) return false;
    this.gold -= cost;
    d.invested += cost;
    d.level = (d.level + 1) as 1 | 2;
    this.selectedSpot = null;
    this.changed();
    return true;
  }

  sellValue(d: Defender): number {
    return Math.floor(d.invested * SELL_REFUND);
  }

  sell(spot: number): void {
    const d = this.defenderAt(spot);
    if (!d || !this.canAct()) return;
    this.gold += this.sellValue(d);
    this.defenders = this.defenders.filter((x) => x !== d);
    this.selectedSpot = null;
    this.changed();
  }

  // ---------------------------------------------------------------- simulation

  update(realDt: number): void {
    if (this.phase !== 'wave') {
      this.effects = this.effects.filter((e) => this.time - e.t0 < 600);
      return;
    }
    // fixed sub-steps keep the simulation stable at 2x
    let left = Math.min(100, realDt) * this.speed;
    while (left > 0) {
      const dt = Math.min(20, left);
      left -= dt;
      this.step(dt);
      if (this.phase !== 'wave') break;
    }
  }

  private step(dt: number): void {
    this.time += dt;
    const t = this.time;
    let dirty = false;

    // spawns
    while (this.queue.length && this.queue[0].at <= t) {
      const { type } = this.queue.shift()!;
      const spec = ENEMIES[type];
      const e: Enemy = {
        id: this.nextId++, type, s: 0, hp: spec.hp, maxHp: spec.hp, x: 0, y: 0, flip: false, flying: spec.flying,
        slowUntil: 0, slowAmt: 0, nextAbility: t + 2500, offset: Math.floor(Math.random() * 1000), hitUntil: 0,
      };
      this.placeEnemy(e);
      this.enemies.push(e);
      dirty = true;
    }

    // movement + abilities
    for (const e of this.enemies) {
      const spec = ENEMIES[e.type];
      const slow = t < e.slowUntil ? 1 - e.slowAmt : 1;
      e.s += (spec.speed * slow * dt) / 1000;
      this.placeEnemy(e);
      if (e.type === 'cyclops' && t >= e.nextAbility) {
        e.nextAbility = t + CYCLOPS_STUN.every;
        let hit = false;
        for (const d of this.defenders) {
          if (Math.hypot(d.x - e.x, d.y - e.y) < CYCLOPS_STUN.radius) { d.stunUntil = t + CYCLOPS_STUN.ms; hit = true; }
        }
        if (hit) this.effects.push({ kind: 'smash', x: e.x, y: e.y, t0: t, color: '#e0c890' });
      }
      if (e.type === 'dragon' && t >= e.nextAbility) {
        e.nextAbility = t + DRAGON_FIRE.every;
        const targets = this.defenders.filter((d) => Math.hypot(d.x - e.x, d.y - e.y) < DRAGON_FIRE.range);
        if (targets.length) {
          const d = targets[Math.floor(Math.random() * targets.length)];
          this.shots.push({
            id: this.nextId++, kind: 'fireball', x: e.x + (e.flip ? -30 : 30), y: e.y - 30, targetDef: d.id, tx: d.x, ty: d.y - 20,
            dmg: 0, magic: true, splash: 0, slow: 0, slowMs: 0, speed: 0.11,
          });
        }
      }
    }

    // enemies reaching the keep
    const arrived = this.enemies.filter((e) => e.s >= this.travel(e));
    if (arrived.length) {
      for (const e of arrived) {
        this.hp = Math.max(0, this.hp - ENEMIES[e.type].damage);
        this.effects.push({ kind: 'keep', x: this.layout.gate.x, y: this.layout.gate.y - 20, t0: t, color: '#e04828' });
      }
      this.enemies = this.enemies.filter((e) => !arrived.includes(e));
      dirty = true;
      if (this.hp <= 0) { this.finish(false); return; }
    }

    // defenders fire
    for (const d of this.defenders) {
      d.cd -= dt;
      if (t < d.stunUntil) continue;
      const spec = DEFENDERS[d.type], lv = spec.levels[d.level];
      let best: Enemy | null = null, bestProgress = -1;
      for (const e of this.enemies) {
        if (e.flying && !spec.hitsAir) continue;
        if (Math.hypot(e.x - d.x, (e.y - d.y) * 1.15) > lv.range) continue;
        const progress = e.s / this.travel(e);
        if (progress > bestProgress) { best = e; bestProgress = progress; }
      }
      if (!best) continue;
      d.flip = best.x < d.x;
      if (d.cd > 0) continue;
      d.cd = lv.cooldown;
      d.attackUntil = t + ATTACK_MS;
      const mx = d.x + (d.flip ? -10 : 10);
      const my = d.y - (d.type === 'icewizard' ? 44 : d.type === 'mage' ? 26 : 22);
      this.shots.push({
        id: this.nextId++, kind: spec.shot, x: mx, y: my, targetEnemy: best.id, tx: best.x, ty: best.y,
        dmg: lv.dmg, magic: spec.magic, splash: lv.splash ?? 0, slow: lv.slow ?? 0, slowMs: lv.slowMs ?? 0,
        speed: spec.shot === 'magicBolt' ? 0.17 : 0.24,
      });
    }

    // projectiles
    for (const s of this.shots) {
      if (s.targetEnemy !== undefined) {
        const e = this.enemies.find((x) => x.id === s.targetEnemy);
        if (e) { s.tx = e.x; s.ty = e.y - (e.flying ? 40 : 12); }
      } else if (s.targetDef !== undefined) {
        const d = this.defenders.find((x) => x.id === s.targetDef);
        if (d) { s.tx = d.x; s.ty = d.y - 20; }
      }
      const dist = Math.hypot(s.tx - s.x, s.ty - s.y);
      const stepLen = s.speed * dt;
      if (dist > stepLen) {
        s.x += ((s.tx - s.x) / dist) * stepLen;
        s.y += ((s.ty - s.y) / dist) * stepLen;
        continue;
      }
      s.speed = -1; // spent
      if (s.kind === 'fireball') {
        const d = this.defenders.find((x) => x.id === s.targetDef);
        if (d) d.stunUntil = t + DRAGON_FIRE.ms;
        this.effects.push({ kind: 'hit', x: s.tx, y: s.ty, t0: t, color: '#ff8030' });
        continue;
      }
      const color = s.kind === 'arrow' ? '#fffaf0' : s.kind === 'iceShard' ? '#9ce4f8' : '#f0a8ff';
      this.effects.push({ kind: 'hit', x: s.tx, y: s.ty, t0: t, color });
      const victims = s.splash
        ? this.enemies.filter((e) => !e.flying && Math.hypot(e.x - s.tx, (e.y - 12 - s.ty) * 1.3) <= s.splash)
        : this.enemies.filter((e) => e.id === s.targetEnemy);
      for (const e of victims) {
        const armor = s.magic ? 0 : ENEMIES[e.type].armor;
        e.hp -= Math.max(1, s.dmg - armor);
        e.hitUntil = t + 90;
        if (s.slow) {
          const k = e.type === 'dragon' ? 0.5 : 1; // the boss shrugs off half the chill
          e.slowAmt = t < e.slowUntil ? Math.max(e.slowAmt, s.slow * k) : s.slow * k;
          e.slowUntil = t + s.slowMs * k;
        }
      }
    }
    this.shots = this.shots.filter((s) => s.speed > 0);

    // deaths
    const dead = this.enemies.filter((e) => e.hp <= 0);
    if (dead.length) {
      for (const e of dead) {
        const spec = ENEMIES[e.type];
        this.gold += spec.gold;
        this.score += spec.score;
        this.kills++;
        this.effects.push({ kind: 'death', x: e.x, y: e.y - (e.flying ? 40 : 10), t0: t, color: '#ffffff' });
        this.effects.push({ kind: 'coin', x: e.x, y: e.y - (e.flying ? 50 : 20), t0: t, color: '#ffe070' });
      }
      const ids = new Set(dead.map((e) => e.id));
      this.enemies = this.enemies.filter((e) => !ids.has(e.id));
      dirty = true;
    }
    this.effects = this.effects.filter((e) => t - e.t0 < 700);

    // wave cleared
    if (!this.queue.length && !this.enemies.length) {
      this.score += 100 * (this.wave + 1);
      this.gold += 20 + 5 * this.wave;
      this.wave++;
      if (this.wave >= WAVE_COUNT) { this.finish(true); return; }
      this.phase = 'build';
      this.shots = [];
      dirty = true;
    }
    if (dirty) this.changed();
  }

  /** How far this enemy travels before reaching the keep. */
  private travel(e: Enemy): number {
    if (!e.flying) return this.layout.total;
    const f = this.layout.flyFrom, g = this.layout.gate;
    return Math.hypot(g.x - f.x, g.y - 10 - f.y);
  }

  private placeEnemy(e: Enemy): void {
    if (e.flying) {
      const f = this.layout.flyFrom, g = this.layout.gate;
      const len = this.travel(e), k = Math.min(1, e.s / len);
      e.x = f.x + (g.x - f.x) * k;
      e.y = f.y + (g.y - 10 - f.y) * k;
      e.flip = g.x < f.x;
      return;
    }
    const [x, y, dx] = pointOnPath(this.layout, e.s);
    e.x = x; e.y = y;
    if (Math.abs(dx) > 0.4) e.flip = dx < 0;
  }

  private finish(won: boolean): void {
    const breakdown: [string, number][] = [['Enemies defeated', this.score - this.waveBonusSoFar()], ['Waves held', this.waveBonusSoFar()]];
    if (won) {
      breakdown.push(['Keep health', this.hp * 100], ['Gold left', this.gold]);
      this.score += this.hp * 100 + this.gold;
      if (this.hp === KEEP_HP) { breakdown.push(['Flawless defence', 2000]); this.score += 2000; }
    }
    this.phase = won ? 'won' : 'lost';
    this.result = { won, score: this.score, wave: Math.min(this.wave + (won ? 0 : 1), WAVE_COUNT), hp: this.hp, kills: this.kills, breakdown };
    this.shots = [];
    this.changed();
    this.onFinish?.(this.result);
  }

  private waveBonusSoFar(): number {
    let s = 0;
    for (let w = 1; w <= this.wave; w++) s += 100 * w;
    return s;
  }
}

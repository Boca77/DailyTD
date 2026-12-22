// Game state and simulation. No rendering here; the renderer and the React UI
// both read from this object. Positions are ground coordinates on the map plus a height
// `z` above the ground, all in world px and ms, so any view of the map can draw them.
import {
  AURA, BURST_RADIUS, HEAL, HEROIC, HILL, KNIGHT, CURSE, CYCLOPS_STUN, DEFENDERS, DRAGON_FIRE, ENEMIES, FREEZE_REST, KEEP_HP, MASTERY_AFTER, MIN_DAMAGE, OIL, PACK, PLATE_ARMOR, SELL_REFUND, SHIELD, SPRINT, THEFT, TRAITS, SPLASH_SHARE, START_GOLD, WAVE_COUNT, YOUNG_DRAGON_DAMAGE, toughness, waveGold,
  type DefLevel, type DefType, type EnemyType, type Level, type Look, type Trait,
} from './config';
import { CHOOSES, SHAPES, SHRINE_DMG, TAR_BURN, type Stage } from './stage';
import type { Twist } from './twists';
import { generateOffers, type Boon } from './boons';
import { FROST, GUARDS, POWERS, RAIN, RECHARGE, type PowerId } from './powers';
import { thousandth, generateLayout, gradeAt, meetsAt, paceAt, pointOnPath, type Layout } from './layout';
import { generateWaves, planLanes, type Spawn, type Wave } from './waves';

export type Phase = 'ready' | 'build' | 'wave' | 'won' | 'lost';

/** How long a defender shows its attack pose after each shot (ms). */
export const ATTACK_MS = 340;

/** How long effects stay in the list (ms); a boss takes longer to fall. */
export const FALL_MS: Record<EnemyType, number> = { goblin: 620, orc: 800, cyclops: 1300, warlord: 2100, dragon: 2300 };
const effectMs = (e: Effect): number => (e.kind === 'death' ? Math.max(900, FALL_MS[e.enemy!]) : 900);

/** The battle moves in steps of this many ms on every device, so the same moves always give the same siege. */
export const STEP = 10;

/** Heights in world px: how high the dragon flies, and where shots leave and land. */
export const FLY_Z = 36;
const MUZZLE_Z: Record<DefType, number> = { archer: 32, mage: 44, icewizard: 48, knight: 24 };
const CHEST_Z: Record<EnemyType, number> = { goblin: 14, orc: 20, cyclops: 30, warlord: 28, dragon: FLY_Z + 6 };

export type Enemy = {
  id: number; type: EnemyType; /** the road it walks on, and how far it has come */ lane: number; s: number; hp: number; maxHp: number;
  x: number; y: number;
  /** walking direction on the map */
  dx: number; dy: number; flying: boolean;
  slowUntil: number; slowAmt: number; nextAbility: number; offset: number; hitUntil: number;
  look: Look; trait: Trait | null;
  /** iron plate still whole */
  plated: boolean;
  sprintUntil: number; frozenUntil: number; curseUntil: number;
  /** walking faster because a wolf orc is near */
  urged: boolean;
  /** protected by a warlord */
  shielded: boolean;
  /** the knight who holds it */
  heldBy: number;
  /** burning oil hurt it last */
  burnt: boolean;
  /** damage it takes while frozen, compared with usual */
  brittle: number;
  /** bursts if it dies cursed, with this share of its full health */
  doom: number;
};
export type Defender = {
  id: number; spot: number; type: DefType; level: Level;
  /** training chosen at the third level */
  path: 0 | 1;
  x: number; y: number; cd: number;
  /** direction the defender faces on the map */
  dx: number; dy: number; attackUntil: number; stunUntil: number;
  invested: number; offset: number;
  /** knights: their post on the road, health, and until when they rest at their spot */
  post: { x: number; y: number; /** how far along each road the post is, null for roads that pass elsewhere */ at: (number | null)[] }; hp: number; restUntil: number;
  /** castle guards called for a while: when they leave; 0 for heroes */
  leaves: number;
  /** shots so far, for masters who do something special every few of them */
  fired: number;
};
export type Shot = {
  id: number; /** the hero who fired */ owner?: number; kind: 'sword' | 'arrow' | 'magicBolt' | 'iceShard' | 'fireball' | 'pot';
  x: number; y: number; z: number; targetEnemy?: number; targetDef?: number; tx: number; ty: number; tz: number;
  /** distance to the target when fired */
  d0: number;
  dmg: number; magic: boolean; splash: number; slow: number; slowMs: number; speed: number;
  pierce: number; curseMs: number; freezeMs: number;
  /** what masters add: see DefLevel */
  heavy: boolean; burnMs: number; burn: number; burst: number; brittle: number; freezeAll: boolean;
};
/** Arrows coming down from the walls. */
export type Rain = { id: number; x: number; y: number; r: number; t0: number; until: number; next: number };
/** Fire on the road, from the oil or from a master mage. `dps`: damage per second. */
export type Fire = { id: number; x: number; y: number; r: number; t0: number; until: number; dps: number };
export type Effect = {
  id: number; kind: 'hit' | 'death' | 'coin' | 'smash' | 'keep' | 'clang' | 'break' | 'oil' | 'blow' | 'fall' | 'guard' | 'rain' | 'frost' | 'muster' | 'leave' | 'heal' | 'steal' | 'doom' | 'slain'; x: number; y: number; z: number; t0: number; color: string;
  /** gold earned (coin) */
  value?: number;
  /** who died (death) */
  enemy?: EnemyType;
  look?: Look;
  /** the enemy that was struck, which way it was pushed on the map, and how hard */
  on?: number; px?: number; py?: number; force?: number;
  /** died frozen or in burning oil */
  how?: 'ice' | 'fire';
  /** who struck (blow, hit) */
  level?: Level;
};
export type Aim = 'oil' | 'power';
/** One move of the player: the step it was made in, what it was, and with what. */
export type Move = [step: number, act: 'place' | 'train' | 'sell' | 'card' | 'wave' | 'oil' | 'pick' | 'power' | 'mark', a?: number | string, b?: number | string];

// Squares instead of square roots: these come out the same in every browser, even at an exact tie.
const within = (dx: number, dy: number, r: number): boolean => dx * dx + dy * dy <= r * r;
const inside = (dx: number, dy: number, r: number): boolean => dx * dx + dy * dy < r * r;

const TYPES = Object.keys(DEFENDERS);

/** A shot that does nothing special. */
const PLAIN_HIT = { dmg: 0, magic: true, splash: 0, slow: 0, slowMs: 0, pierce: 0, curseMs: 0, freezeMs: 0, heavy: false, burnMs: 0, burn: 0, burst: 0, brittle: 0, freezeAll: false };

export type Result = { won: boolean; score: number; wave: number; hp: number; kills: number; heroic: boolean; breakdown: [string, number][];
  /** how it was done, for badges */
  feats: { flawless: boolean; oil: number; heroes: number; kinds: number; gold: number; /** times the power was used */ power: number; /** heroes at the last level */ masters: number } };

export type Snapshot = {
  phase: Phase; gold: number; hp: number; score: number; wave: number; waveCount: number;
  enemiesLeft: number; speed: number; result: Result | null; selectedSpot: number | null; version: number;
  /** seconds until the oil is hot again, 0 when ready */
  oilWait: number; aiming: Aim | null;
  power: PowerId | null; charges: number;
  /** cards to choose from before the next wave */
  offer: Boon[] | null; boons: Boon[]; heroic: boolean;
  /** hearts at the start */
  hearts: number;
};

export class Game {
  readonly layout: Layout;
  readonly waves: Wave[];
  private readonly offers: Boon[][];
  offer: Boon[] | null = null;
  boons: Boon[] = [];
  /** hero stats already worked out; only a new card changes them */
  private known = new Map<number, DefLevel>();
  heroic = false;
  private lostHearts = 0;
  private guard = 0;
  /** how much bigger the next wave is */
  private more = 0;
  phase: Phase = 'ready';
  gold: number;
  hp = KEEP_HP;
  score = 0;
  /** index of the current (or next) wave */
  wave = 0;
  time = 0;
  speed = 1;
  /** the first siege stands still while something is explained */
  paused = false;
  kills = 0;
  enemies: Enemy[] = [];
  defenders: Defender[] = [];
  shots: Shot[] = [];
  effects: Effect[] = [];
  fires: Fire[] = [];
  /** ms until the castle can throw oil again; runs only during waves */
  oilCd = 0;
  /** the player is choosing where the oil lands */
  aiming: Aim | null = null;
  rains: Rain[] = [];
  /** the great power of this siege, and how often it can still be used */
  power: PowerId | null = null;
  charges = 0;
  /** everything the player did, enough to play the siege again */
  moves: Move[] = [];
  private steps = 0;
  /** real time not yet simulated */
  private owed = 0;
  private oilUsed = 0;
  private mostHeroes = 0;
  private kinds = new Set<DefType>();
  result: Result | null = null;
  /** the enemy all heroes aim at first, 0 for none */
  focus = 0;
  selectedSpot: number | null = null;

  private queue: (Spawn & { at: number; lane: number })[] = [];
  private nextId = 1;
  private version = 0;
  private snap: Snapshot | null = null;
  private listeners = new Set<() => void>();
  onFinish: ((r: Result) => void) | null = null;

  readonly twist: Twist;
  /** the roads each wave uses */
  private readonly plan: number[][];

  constructor(readonly stage: Stage) {
    this.twist = stage.twist;
    this.gold = this.purse;
    this.layout = generateLayout(stage);
    this.waves = generateWaves(stage.seed, stage.twist);
    this.plan = planLanes(stage.seed, stage.shape, this.layout.lanes.length, this.waves.length);
    this.offers = generateOffers(stage.seed, this.waves.length);
  }

  /** The roads a wave uses, when the player should be told; otherwise null. */
  roadsOf(wave: number): number[] | null {
    const use = this.plan[wave];
    return use && (CHOOSES.includes(this.stage.shape) || use.length < this.layout.lanes.length) ? use : null;
  }

  /** The road the n-th enemy of a wave takes. */
  laneOf(wave: number, n: number, type: EnemyType): number {
    if (this.stage.shape === 'shortcut') return type === 'goblin' ? 1 : 0;
    const use = this.plan[wave];
    return use[n % use.length];
  }

  // ---------------------------------------------------------------- UI plumbing

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = (): Snapshot => {
    if (!this.snap || this.snap.version !== this.version) {
      this.snap = {
        phase: this.phase, gold: this.gold, hp: this.hp, score: this.score, wave: this.wave, waveCount: this.waveCount,
        enemiesLeft: this.enemies.length + this.queue.length, speed: this.speed, result: this.result,
        selectedSpot: this.selectedSpot, version: this.version,
        oilWait: Math.ceil(this.oilCd / 1000), aiming: this.aiming, offer: this.offer, boons: this.boons, heroic: this.heroic, power: this.power, charges: this.charges, hearts: this.hearts,
      };
    }
    return this.snap;
  };

  private changed(): void {
    this.version++;
    for (const fn of this.listeners) fn();
  }

  // ---------------------------------------------------------------- actions

  get waveCount(): number { return WAVE_COUNT + (this.heroic ? HEROIC.waves : 0); }

  /** Product of a multiplier over all chosen cards. */
  private times(f: (b: Boon) => number | undefined): number { return this.boons.reduce((a, b) => a * (f(b) ?? 1), 1); }
  private sum(f: (b: Boon) => number | undefined): number { return this.boons.reduce((a, b) => a + (f(b) ?? 0), 0); }

  /** Take one of the offered cards. */
  choose(id: string): void {
    const b = this.offer?.find((q) => q.id === id);
    if (!b) return;
    this.note('card', id);
    this.boons = [...this.boons, b];
    this.known.clear();
    this.offer = null;
    this.gold += b.gold ?? 0;
    this.hp += b.hearts ?? 0;
    this.more = b.more ?? 0;
    this.changed();
  }

  /** What comes next, as the player will meet it. */
  upcoming(): Wave {
    const { spawns } = this.waves[this.wave], every = this.more ? Math.round(1 / this.more) : 0;
    return { spawns: every ? spawns.flatMap((s, i) => (i % every === every - 1 && ENEMIES[s.type].cost ? [s, { ...s, delay: Math.round(s.delay * 0.6) }] : [s])) : spawns };
  }

  /** Hearts at the start. */
  get hearts(): number { return this.twist.hearts ?? KEEP_HP; }
  private get purse(): number { return (this.twist.startGold ?? START_GOLD) + (SHAPES[this.stage.shape].purse ?? 0); }

  /** Fresh attempt on the same daily map. */
  startAttempt(heroic = false): void {
    this.heroic = heroic;
    this.offer = null;
    this.boons = [];
    this.known.clear();
    this.lostHearts = 0;
    this.more = 0;
    this.phase = 'build';
    this.gold = this.purse;
    this.hp = this.hearts;
    this.focus = 0;
    this.score = 0;
    this.wave = 0;
    this.time = 0;
    this.kills = 0;
    this.enemies = [];
    this.defenders = [];
    this.shots = [];
    this.effects = [];
    this.fires = [];
    this.oilCd = 0;
    this.aiming = null;
    this.rains = [];
    this.power = null;
    this.charges = 1;
    this.moves = [];
    this.steps = 0;
    this.owed = 0;
    this.oilUsed = 0;
    this.mostHeroes = 0;
    this.kinds.clear();
    this.queue = [];
    this.result = null;
    this.selectedSpot = null;
    this.changed();
  }

  private note(act: Move[1], a?: number | string, b?: number | string): void {
    this.moves.push(b === undefined ? (a === undefined ? [this.steps, act] : [this.steps, act, a]) : [this.steps, act, a, b]);
  }

  /** Choose the great power, once, before the first wave or right after it. */
  pickPower(id: PowerId): void {
    if (this.power || this.phase !== 'build' || this.wave > 1 || !POWERS[id]) return;
    this.note('pick', id);
    this.power = id;
    this.changed();
  }

  get powerReady(): boolean { return this.phase === 'wave' && !!this.power && this.charges > 0; }

  /** Use the great power; `x`, `y` is the piece of road it is meant for, if it needs one. */
  usePower(x = 0, y = 0): boolean {
    if (!this.powerReady) return false;
    x = Math.round(x); y = Math.round(y);
    const id = this.power!, t = this.time, p = POWERS[id].aim ? this.onRoad(x, y) : this.layout.gate;
    if (!p) return false;
    this.note('power', x, y);
    this.charges--;
    this.aiming = null;
    if (id === 'rain') {
      this.rains.push({ id: this.nextId++, x: p.x, y: p.y, r: RAIN.radius, t0: t, until: t + RAIN.ms, next: t + 450 });
      this.effect({ kind: 'rain', x: p.x, y: p.y, z: 0, color: '#f4ecd8' });
    } else if (id === 'frost') {
      for (const e of this.enemies) {
        if (e.trait === 'calm') continue;
        if (e.flying || e.type === 'warlord') { e.slowAmt = FROST.slow; e.slowUntil = t + FROST.slowMs; } else e.frozenUntil = t + FROST.ms;
      }
      this.effect({ kind: 'frost', x: p.x, y: p.y, z: 0, color: '#9ce4f8' });
    } else {
      const at = this.postOf(p).at, lane = at.findIndex((s) => s !== null), road = this.layout.lanes[lane];
      for (let k = 0; k < GUARDS.count; k++) {
        const [gx, gy, dx, dy] = pointOnPath(road, Math.max(20, Math.min(road.total - 20, at[lane]! + (k ? GUARDS.gap : 0)))), n = Math.hypot(dx, dy) || 1, side = k ? 1 : -1;
        const post = this.postOf({ x: gx, y: gy });
        this.defenders.push({
          id: this.nextId++, spot: -1, type: 'knight', level: 1, path: 0, x: gx - (dy / n) * 30 * side, y: gy + (dx / n) * 30 * side, cd: 300, dx: -dx, dy: -dy,
          attackUntil: 0, stunUntil: 0, invested: 0, offset: k * 400, post, hp: this.statsAt('knight', 1, 0, -1).hp ?? 0, restUntil: 0, leaves: t + GUARDS.ms, fired: 0,
        });
      }
      this.effect({ kind: 'muster', x: p.x, y: p.y, z: 0, color: '#eec05a' });
    }
    this.changed();
    return true;
  }

  startWave(): void {
    if (this.phase !== 'build' || this.offer) return;
    this.note('wave');
    this.owed = 0;
    this.phase = 'wave';
    this.guard = this.sum((b) => b.guard);
    let at = this.time;
    this.queue = this.upcoming().spawns.map((s, i) => ({ ...s, lane: this.laneOf(this.wave, i, s.type), at: (at += s.delay) }));
    this.more = 0;
    for (const d of this.defenders) { d.hp = this.stats(d).hp ?? 0; d.restUntil = d.stunUntil = d.attackUntil = 0; }
    this.changed();
  }

  setSpeed(s: number): void {
    this.speed = s;
    this.changed();
  }

  select(spot: number | null): void {
    this.selectedSpot = spot;
    this.aiming = null;
    this.changed();
  }

  defenderAt(spot: number): Defender | undefined {
    return this.defenders.find((d) => d.spot === spot && !d.leaves);
  }

  canAct(): boolean {
    return this.phase === 'build' || this.phase === 'wave';
  }

  /** Whether this week's or day's rule lets this kind of hero in. */
  allows(type: DefType): boolean { return this.twist.heroes?.includes(type) ?? true; }
  /** How many more heroes may be placed; Infinity on most days. */
  get room(): number { return (this.twist.most ?? Infinity) - this.defenders.filter((d) => !d.leaves).length; }

  /** Everyone who can reach this enemy aims at it first; the same enemy again takes that back. */
  mark(id: number): boolean {
    if (this.phase !== 'wave' || !this.enemies.some((e) => e.id === id)) return false;
    this.note('mark', id);
    this.focus = this.focus === id ? 0 : id;
    this.changed();
    return true;
  }

  heroCost(type: DefType): number {
    return Math.round((DEFENDERS[type].cost * (this.twist.heroCost ?? 1) * (this.twist.sale?.[type] ?? 1)) / 5) * 5;
  }

  /** What a hero can do at a level on a spot, with the day's twist, the hills and the chosen cards worked in. */
  statsAt(type: DefType, level: Level, path: 0 | 1, spot: number): DefLevel {
    const key = TYPES.indexOf(type) * 1000 + spot * 8 + level * 2 + path;
    let lv = this.known.get(key);
    if (!lv) this.known.set(key, (lv = this.workOut(type, level, path, spot)));
    return lv;
  }
  private workOut(type: DefType, level: Level, path: 0 | 1, spot: number): DefLevel {
    const spec = DEFENDERS[type], lv = level === 3 ? spec.paths[path].master : level === 2 ? spec.paths[path] : spec.levels[level], high = this.layout.high[spot] && type !== 'knight';
    const far = type === 'knight' ? 1 : (this.twist.range ?? 1) * this.times((b) => b.range) * (high ? HILL.range : 1);
    const dmg = lv.dmg * (spot === this.layout.shrine && type !== 'knight' ? SHRINE_DMG : 1) * this.times((b) => b.dmg?.[type]) * (high ? this.times((b) => b.highDmg) : 1);
    return {
      ...lv, range: Math.round(lv.range * far), dmg: Math.round(dmg * 10) / 10, cooldown: lv.cooldown * (this.twist.haste ?? 1) * this.times((b) => b.cooldown?.[type]),
      slowMs: (lv.slowMs ?? 0) * (this.twist.slowMs ?? 1) * this.times((b) => b.slowMs), hp: lv.hp && Math.round(lv.hp * this.times((b) => b.knightHp)),
      pierce: Math.min(0.9, (lv.pierce ?? 0) + (type === 'archer' ? this.sum((b) => b.pierce) : 0)),
    };
  }
  stats(d: Defender): DefLevel { return this.statsAt(d.type, d.level, d.path, d.spot); }

  setAiming(what: Aim | null): void {
    this.aiming = what === 'oil' ? (this.phase === 'wave' && this.oilCd <= 0 ? what : null) : what && this.powerReady ? what : null;
    this.selectedSpot = null;
    this.changed();
  }

  get oilRadius(): number { return OIL.radius * this.times((b) => b.oilRadius); }

  /** Nearest piece of road to a point, or null if the point is well off it. */
  onRoad(x: number, y: number, reach = 44): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null, d = reach * reach;
    for (const q of this.layout.path) { const k = (q.x - x) ** 2 + (q.y - y) ** 2; if (k < d) { d = k; best = q; } }
    return best;
  }

  /** The castle throws a pot of boiling oil at the road. */
  pourOil(x: number, y: number): boolean {
    x = Math.round(x); y = Math.round(y);
    const p = this.onRoad(x, y), g = this.layout.gate;
    if (!p || this.phase !== 'wave' || this.oilCd > 0) return false;
    this.note('oil', x, y);
    this.oilUsed++;
    this.oilCd = OIL.every * (this.twist.oilEvery ?? 1) * this.times((b) => b.oilEvery);
    this.aiming = null;
    this.shots.push({
      ...PLAIN_HIT, id: this.nextId++, kind: 'pot', x: g.x, y: g.y - 30, z: 60, tx: p.x, ty: p.y, tz: 0,
      d0: Math.hypot(p.x - g.x, p.y - g.y + 30, 60), dmg: OIL.dmg, speed: 0.42,
    });
    this.changed();
    return true;
  }

  place(spot: number, type: DefType): boolean {
    const cost = this.heroCost(type);
    if (!this.canAct() || this.defenderAt(spot) || this.gold < cost || !this.allows(type) || this.room < 1) return false;
    const p = this.layout.spots[spot], post = this.postOf(p), lane = post.at.findIndex((s) => s !== null), road = pointOnPath(this.layout.lanes[lane], post.at[lane]!);
    this.note('place', spot, type);
    this.gold -= cost;
    this.kinds.add(type);
    this.defenders.push({
      id: this.nextId++, spot, type, level: 0, path: 0, x: p.x, y: p.y, cd: 300, ...(type === 'knight' ? { dx: -road[2], dy: -road[3] } : this.towardRoad(p)),
      attackUntil: 0, stunUntil: 0, invested: cost, offset: (spot * 377) % 1000,
      post, hp: this.statsAt(type, 0, 0, spot).hp ?? 0, restUntil: this.time + 500, leaves: 0, fired: 0,
    });
    this.mostHeroes = Math.max(this.mostHeroes, this.defenders.filter((d) => !d.leaves).length);
    this.selectedSpot = null;
    this.changed();
    return true;
  }

  /** Where a knight of this spot stands on the road. */
  postOf(p: { x: number; y: number }): Defender['post'] {
    const at = this.onRoad(p.x, p.y, Infinity)!;
    return { ...at, at: this.layout.lanes.map((l) => meetsAt(l, at)) };
  }

  /** Direction from a spot to the nearest piece of road. */
  private towardRoad(p: { x: number; y: number }): { dx: number; dy: number } {
    let best = this.layout.path[0], bestD = Infinity;
    for (const q of this.layout.path) {
      const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
      if (d < bestD) { bestD = d; best = q; }
    }
    return { dx: best.x - p.x, dy: best.y - p.y };
  }

  private effect(e: Omit<Effect, 'id' | 't0'>): void {
    this.effects.push({ ...e, id: this.nextId++, t0: this.time });
  }

  get masteryOpen(): boolean { return this.wave >= MASTERY_AFTER; }
  upgradeCost(d: Defender): number | null {
    return d.level >= 3 || this.twist.noTraining ? null : Math.round((DEFENDERS[d.type].upgradeCost[d.level as 0 | 1 | 2] * (this.twist.upgradeCost ?? 1) * this.times((b) => b.trainCost)) / 5) * 5;
  }

  /** `path` is the training to take when this is the step to the third level. */
  upgrade(spot: number, path: 0 | 1 = 0): boolean {
    const d = this.defenderAt(spot);
    if (!d || !this.canAct()) return false;
    const cost = this.upgradeCost(d);
    if (cost === null || this.gold < cost || (d.level === 2 && !this.masteryOpen)) return false;
    this.note('train', spot, path);
    this.gold -= cost;
    d.invested += cost;
    d.level = (d.level + 1) as Level;
    if (d.level === 2) d.path = path;
    d.hp = this.stats(d).hp ?? 0; // new armour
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
    this.note('sell', spot);
    this.gold += this.sellValue(d);
    this.defenders = this.defenders.filter((x) => x !== d);
    this.selectedSpot = null;
    this.changed();
  }

  // ---------------------------------------------------------------- simulation

  update(realDt: number): void {
    if (this.paused) return;
    if (this.phase !== 'wave') {
      // the clock keeps running between waves so the last effects can finish
      if (this.effects.length) {
        this.time += Math.round(Math.min(100, realDt));
        this.effects = this.effects.filter((e) => this.time - e.t0 < effectMs(e));
      }
      return;
    }
    this.owed += Math.min(100, realDt) * this.speed;
    while (this.owed >= STEP && this.phase === 'wave') { this.owed -= STEP; this.step(STEP); }
  }

  private step(dt: number): void {
    this.time += dt;
    this.steps++;
    const t = this.time;
    let dirty = false;

    // spawns
    while (this.queue.length && this.queue[0].at <= t) {
      const { type, look, trait, lane } = this.queue.shift()!;
      // young dragons that come before the last wave are smaller
      const spec = ENEMIES[type], own = trait ? TRAITS[trait].hp ?? 1 : 1, young = Math.min(1, ((this.wave + 1) / WAVE_COUNT) * ((this.wave + 1) / WAVE_COUNT));
      const hp = Math.max(1, Math.round(spec.hp * own * (type === 'dragon' ? (this.twist.dragonHp ?? 1) * young : toughness(this.wave) * this.layout.might * (this.twist.might ?? 1))));
      const e: Enemy = {
        id: this.nextId++, type, lane, s: 0, hp, maxHp: hp, x: 0, y: 0, dx: 0, dy: -1, flying: spec.flying,
        slowUntil: 0, slowAmt: 0, nextAbility: t + 2500, offset: (this.nextId * 397) % 1000, hitUntil: 0,
        look, trait, plated: trait === 'plate', sprintUntil: 0, frozenUntil: 0, curseUntil: 0, urged: false, shielded: false, heldBy: 0, burnt: false, brittle: 1, doom: 0,
      };
      this.placeEnemy(e);
      this.enemies.push(e);
      dirty = true;
    }

    // movement + abilities
    const wolves = this.enemies.filter((e) => e.trait === 'pack'), lords = this.enemies.filter((e) => e.type === 'warlord');
    const caltrops = this.times((b) => b.walk);
    this.holdRoad(dt);
    for (const e of this.enemies) {
      e.urged = !e.flying && wolves.some((q) => inside(q.x - e.x, q.y - e.y, PACK.radius));
      e.shielded = !e.flying && e.type !== 'warlord' && lords.some((q) => inside(q.x - e.x, q.y - e.y, AURA.radius));
      if (t < e.frozenUntil) continue;
      const pace = (t < e.slowUntil ? 1 - e.slowAmt : 1) * (e.urged ? PACK.speed : 1) * (t < e.sprintUntil ? SPRINT.speed : 1);
      const road = this.layout.lanes[e.lane], hill = e.flying ? 1 : caltrops * Math.max(0.7, Math.min(1.3, 1 - gradeAt(road, e.s) * HILL.climb)) * paceAt(road, e.s);
      if (!e.heldBy) e.s += (ENEMIES[e.type].speed * (e.trait ? TRAITS[e.trait].speed ?? 1 : 1) * (this.twist.speed?.[e.type] ?? 1) * pace * hill * dt) / 1000;
      e.s = Math.round(e.s * 1e6) / 1e6;
      this.placeEnemy(e);
      if (e.type === 'cyclops' && t >= e.nextAbility) {
        e.nextAbility = t + CYCLOPS_STUN.every;
        let hit = false;
        for (const d of this.defenders) {
          const at = d.type === 'knight' ? d.post : d;
          if (inside(at.x - e.x, at.y - e.y, CYCLOPS_STUN.radius)) { d.stunUntil = t + CYCLOPS_STUN.ms; hit = true; }
        }
        if (hit) this.effect({ kind: 'smash', x: e.x, y: e.y, z: 0, color: '#e0c890' });
      }
      if (e.trait === 'shaman' && t >= e.nextAbility) {
        e.nextAbility = t + HEAL.every;
        let any = false;
        for (const q of this.enemies) if (q !== e && !q.flying && q.hp > 0 && q.hp < q.maxHp && inside(q.x - e.x, q.y - e.y, HEAL.radius)) {
          q.hp = Math.min(q.maxHp, q.hp + q.maxHp * (q.type === 'warlord' ? HEAL.boss : HEAL.share));
          any = true;
        }
        if (any) this.effect({ kind: 'heal', x: e.x, y: e.y, z: 0, color: '#a8c080', on: e.id });
      }
      if (e.type === 'dragon' && t >= e.nextAbility) {
        e.nextAbility = t + DRAGON_FIRE.every;
        // the best-trained hero it can reach, the same for every player
        const targets = this.defenders.filter((d) => d.type !== 'knight' && t >= d.stunUntil && inside(d.x - e.x, d.y - e.y, DRAGON_FIRE.range)).sort((a, b) => b.invested - a.invested || a.id - b.id);
        if (targets.length) {
          const d = targets[0];
          this.shots.push({
            ...PLAIN_HIT, id: this.nextId++, kind: 'fireball', x: e.x, y: e.y, z: FLY_Z + 8, targetDef: d.id, tx: d.x, ty: d.y, tz: 24,
            d0: Math.hypot(d.x - e.x, d.y - e.y, FLY_Z - 16),
            speed: 0.11,
          });
        }
      }
    }

    // enemies reaching the keep
    const arrived = this.enemies.filter((e) => e.s >= this.travel(e));
    if (arrived.length) {
      for (const e of arrived) {
        if (e.trait === 'thief') {
          const take = Math.min(this.gold, Math.round((THEFT.gold + THEFT.perWave * this.wave) * (this.twist.theft ?? 1)));
          this.gold -= take;
          this.effect({ kind: 'steal', x: this.layout.gate.x, y: this.layout.gate.y, z: 24, color: '#e0643e', value: take });
          continue;
        }
        if (this.guard > 0 && e.type !== 'dragon') { this.guard--; this.effect({ kind: 'guard', x: this.layout.gate.x, y: this.layout.gate.y, z: 0, color: '#c9ccc8' }); continue; }
        const harm = e.type === 'dragon' && this.wave < WAVE_COUNT - 1 ? YOUNG_DRAGON_DAMAGE : ENEMIES[e.type].damage;
        this.lostHearts += harm;
        this.hp = Math.max(0, this.hp - harm);
        this.effect({ kind: 'keep', x: this.layout.gate.x, y: this.layout.gate.y, z: 0, color: '#e04828' });
      }
      this.enemies = this.enemies.filter((e) => !arrived.includes(e));
      dirty = true;
      if (this.hp <= 0) { this.finish(false); return; }
    }

    // defenders fire
    for (const d of this.defenders) {
      d.cd -= dt;
      if (t < d.stunUntil) continue;
      const spec = DEFENDERS[d.type], lv = this.stats(d);
      if (d.type === 'knight') { this.strike(d, lv); continue; }
      const seen = this.enemies.filter((e) => (!e.flying || spec.hitsAir) && within(e.x - d.x, e.y - d.y, lv.range))
        .map((e) => ({ e, k: e.id === this.focus ? -1 : this.left(e) })).sort((a, b) => a.k - b.k);
      if (!seen.length) continue;
      // aim at the marked one, or whoever is furthest along
      const first = seen[0].e;
      d.dx = first.x - d.x; d.dy = first.y - d.y;
      if (d.cd > 0) continue;
      d.cd = lv.cooldown;
      d.attackUntil = t + ATTACK_MS;
      d.fired++;
      for (let k = 0; k < (lv.arrows ?? 1); k++) {
        const e = seen[Math.min(k, seen.length - 1)].e, z = MUZZLE_Z[d.type] - k * 5, tz = CHEST_Z[e.type];
        this.shots.push({
          id: this.nextId++, owner: d.id, kind: spec.shot, x: d.x, y: d.y, z, targetEnemy: e.id, tx: e.x, ty: e.y, tz,
          d0: Math.hypot(e.x - d.x, e.y - d.y, tz - z),
          dmg: lv.dmg, magic: spec.magic, splash: lv.splash ?? 0, slow: lv.slow ?? 0, slowMs: lv.slowMs ?? 0,
          pierce: lv.pierce ?? 0, curseMs: lv.curseMs ?? 0, freezeMs: lv.freezeMs ?? 0,
          heavy: !!lv.heavy && d.fired % lv.heavy === 0, burnMs: lv.burnMs ?? 0, burn: lv.burn ?? 0, burst: lv.burst ?? 0, brittle: lv.brittle ?? 1,
          freezeAll: !!lv.deepEvery && d.fired % lv.deepEvery === 0,
          speed: spec.shot === 'magicBolt' ? 0.17 : 0.24,
        });
      }
    }

    // projectiles
    for (const s of this.shots) {
      if (s.targetEnemy !== undefined) {
        const e = this.enemies.find((x) => x.id === s.targetEnemy);
        if (e) { s.tx = e.x; s.ty = e.y; }
      } else if (s.targetDef !== undefined) {
        const d = this.defenders.find((x) => x.id === s.targetDef);
        if (d) { s.tx = d.x; s.ty = d.y; }
      }
      const dist = Math.hypot(s.tx - s.x, s.ty - s.y, s.tz - s.z);
      const stepLen = s.speed * dt;
      if (dist > stepLen) {
        s.x = thousandth(s.x + ((s.tx - s.x) / dist) * stepLen);
        s.y = thousandth(s.y + ((s.ty - s.y) / dist) * stepLen);
        s.z = thousandth(s.z + ((s.tz - s.z) / dist) * stepLen);
        continue;
      }
      const from = this.defenders.find((x) => x.id === s.owner);
      s.speed = -1; // spent
      if (s.kind === 'fireball') {
        const d = this.defenders.find((x) => x.id === s.targetDef);
        if (d) d.stunUntil = t + DRAGON_FIRE.ms;
        this.effect({ kind: 'hit', x: s.tx, y: s.ty, z: s.tz, color: '#ff8030' });
        continue;
      }
      if (s.kind === 'pot') {
        this.effect({ kind: 'oil', x: s.tx, y: s.ty, z: 0, color: '#ff8030' });
        this.fires.push({ id: this.nextId++, x: s.tx, y: s.ty, r: this.oilRadius, t0: t, dps: OIL.perSecond, until: t + OIL.ms * (this.twist.oilMs ?? 1) * (this.layout.zones.some((z) => z.kind === 'tar' && inside(z.x - s.tx, z.y - s.ty, z.r)) ? TAR_BURN : 1) });
        for (const e of this.enemies) if (!e.flying && within(e.x - s.tx, e.y - s.ty, this.oilRadius)) this.hurt(e, OIL.dmg, true, 0);
        continue;
      }
      const color = s.kind === 'arrow' ? '#fffaf0' : s.kind === 'iceShard' ? '#9ce4f8' : '#f0a8ff';
      this.effect({ kind: 'hit', x: s.tx, y: s.ty, z: s.tz, color, level: from?.level, on: s.targetEnemy, px: from ? s.tx - from.x : 0, py: from ? s.ty - from.y : 0, force: s.kind === 'arrow' ? (s.heavy ? 5 : Math.min(3, s.dmg / 5 + 0.6)) : s.kind === 'magicBolt' ? 2.4 : 0.8 });
      if (s.burnMs) this.fires.push({ id: this.nextId++, x: s.tx, y: s.ty, r: Math.round(s.splash * 0.55), t0: t, dps: s.burn, until: t + s.burnMs });
      const victims = this.enemies.filter((e) => e.id === s.targetEnemy || (s.splash > 0 && !e.flying && within(e.x - s.tx, e.y - s.ty, s.splash)));
      for (const e of victims) {
        if (s.kind === 'arrow' && !s.heavy && from && this.covered(e, from)) { this.effect({ kind: 'clang', x: e.x, y: e.y, z: s.tz, color: '#d8dce0' }); continue; }
        if (e.plated && s.magic) { e.plated = false; e.look = 0; this.effect({ kind: 'break', x: e.x, y: e.y, z: 24, color: '#9a9ea2' }); }
        else if (e.plated && s.kind === 'arrow') this.effect({ kind: 'clang', x: e.x, y: e.y, z: s.tz, color: '#d8dce0' });
        e.burnt = false;
        this.hurt(e, s.dmg * (e.id === s.targetEnemy ? 1 : SPLASH_SHARE) * (s.heavy ? 3 : 1), s.magic, s.heavy ? 1 : s.pierce);
        if (s.curseMs) { e.curseUntil = t + s.curseMs; e.doom = s.burst; }
        if (e.trait === 'calm') continue;
        const boss = e.type === 'dragon' || e.type === 'warlord', k = boss ? 0.5 : 1; // bosses shrug off half the chill
        if (s.slow) {
          e.slowAmt = t < e.slowUntil ? Math.max(e.slowAmt, s.slow * k) : s.slow * k;
          e.slowUntil = Math.max(e.slowUntil, t + s.slowMs * k);
        }
        // the masters of the group freeze strike only with every few shards
        const strikes = s.freezeAll || (s.freezeMs && s.splash === 0 && e.id === s.targetEnemy);
        if (strikes && !boss && t >= e.frozenUntil + FREEZE_REST) { e.frozenUntil = t + s.freezeMs; e.brittle = s.brittle; }
      }
    }
    this.shots = this.shots.filter((s) => s.speed > 0);

    // fire on the road
    for (const f of this.fires) for (const e of this.enemies) {
      if (!e.flying && within(e.x - f.x, e.y - f.y, f.r)) { e.burnt = true; e.hp -= (f.dps * (e.shielded ? AURA.share : 1) * (t < e.curseUntil ? CURSE : 1) * dt) / 1000; }
    }
    this.fires = this.fires.filter((f) => t < f.until);
    // arrows from the walls
    for (const a of this.rains) if (t >= a.next) {
      a.next += RAIN.every;
      for (const e of this.enemies) if (within(e.x - a.x, e.y - a.y, a.r)) this.hurt(e, e.flying ? RAIN.air : RAIN.dmg * toughness(this.wave), false, RAIN.pierce);
    }
    this.rains = this.rains.filter((a) => t < a.until);
    // the guards go home
    for (const d of this.defenders) if (d.leaves && t >= d.leaves) this.effect({ kind: 'leave', x: d.post.x, y: d.post.y, z: 0, color: '#9a9ea2' });
    this.defenders = this.defenders.filter((d) => !d.leaves || t < d.leaves);
    if (this.oilCd > 0) {
      const was = Math.ceil(this.oilCd / 1000);
      this.oilCd = Math.max(0, this.oilCd - dt);
      if (Math.ceil(this.oilCd / 1000) !== was) dirty = true;
    }

    // deaths; the doomed burst, which may take others along
    const dead = this.enemies.filter((e) => e.hp <= 0);
    for (let k = 0; k < dead.length; k++) {
      const e = dead[k];
      if (!e.doom || t >= e.curseUntil) continue;
      this.effect({ kind: 'doom', x: e.x, y: e.y, z: 12, color: '#c79be0' });
      for (const q of this.enemies) if (q !== e && q.hp > 0 && !q.flying && within(q.x - e.x, q.y - e.y, BURST_RADIUS)) {
        this.hurt(q, e.maxHp * e.doom, true, 0);
        if (q.hp <= 0) dead.push(q);
      }
    }
    if (dead.length) {
      for (const e of dead) {
        const spec = ENEMIES[e.type];
        const pay = Math.round((spec.gold * (e.trait ? TRAITS[e.trait].gold ?? 1 : 1) + this.sum((b) => b.bounty)) * (this.twist.killGold ?? 1));
        this.gold += pay;
        this.score += Math.round(spec.score * this.worth);
        this.kills++;
        const z = e.flying ? FLY_Z : 0;
        this.effect({ kind: 'death', x: e.x, y: e.y, z, color: '#ffffff', enemy: e.type, look: e.look, px: e.dx, py: e.dy, how: t < e.frozenUntil ? 'ice' : e.burnt ? 'fire' : undefined });
        this.effect({ kind: 'coin', x: e.x, y: e.y, z: z + 26, color: '#ffe070', value: pay });
      }
      const ids = new Set(dead.map((e) => e.id));
      this.enemies = this.enemies.filter((e) => !ids.has(e.id));
      dirty = true;
    }
    if (this.focus && !this.enemies.some((e) => e.id === this.focus)) this.focus = 0;
    this.effects = this.effects.filter((e) => t - e.t0 < effectMs(e));

    // wave cleared
    if (!this.queue.length && !this.enemies.length) {
      this.score += Math.round(100 * (this.wave + 1) * this.worth);
      this.gold += Math.round(waveGold(this.wave) * (this.twist.waveGold ?? 1));
      this.wave++;
      if (this.wave >= this.waveCount) { this.finish(true); return; }
      this.phase = 'build';
      this.offer = this.offers[this.wave - 1];
      if (this.wave % RECHARGE.every === 0) this.charges = Math.min(RECHARGE.most, this.charges + 1);
      this.defenders = this.defenders.filter((d) => !d.leaves);
      this.aiming = null;
      this.rains = [];
      this.fires = [];
      this.shots = [];
      dirty = true;
    }
    if (dirty) this.changed();
  }

  /** Knights at their posts take hold of whoever reaches them, and are worn down by them. */
  private holdRoad(dt: number): void {
    const t = this.time;
    for (const e of this.enemies) e.heldBy = this.defenders.some((d) => d.id === e.heldBy && t >= d.restUntil) ? e.heldBy : 0;
    for (const d of this.defenders) {
      if (d.type !== 'knight' || t < d.restUntil) continue;
      const lv = this.stats(d), full = lv.hp!; // everyone he holds stops where they met him
      let held = this.enemies.filter((e) => e.heldBy === d.id).length, worn = 0;
      for (const e of this.enemies) {
        const post = d.post.at[e.lane];
        if (held >= lv.block! || e.flying || e.heldBy || e.trait === 'thief' || post === null) continue;
        // they line up in front of him, big ones a step further off
        const gap = (e.type === 'cyclops' || e.type === 'warlord' ? 22 : 13) + Math.floor(held / 2) * 7;
        if (e.s >= post - gap && e.s <= post + 6) { e.heldBy = d.id; held++; }
      }
      for (const e of this.enemies) if (e.heldBy === d.id && t >= e.frozenUntil) worn += ENEMIES[e.type].melee * (this.wave > 5 ? 1 + 0.08 * (this.wave - 5) : 1);
      d.hp = Math.min(full, d.hp + ((held ? -worn : full * KNIGHT.heal) * dt) / 1000);
      if (d.hp <= 0) {
        d.hp = full;
        d.restUntil = t + this.restOf(d);
        if (d.leaves) d.leaves = t;
        this.effect({ kind: 'fall', x: d.post.x, y: d.post.y, z: 0, color: '#9a9ea2' });
      }
    }
  }

  /** How long a beaten knight takes to come back. */
  restOf(d: Defender): number { return this.stats(d).restMs ?? KNIGHT.restMs; }

  /** Whether a shield is between this enemy and whoever shot at it. A knight keeps the shield busy, frozen arms do not lift it. */
  private covered(e: Enemy, from: { x: number; y: number }): boolean {
    return !e.flying && this.enemies.some((q) => q.trait === 'shield' && q.hp > 0 && !q.heldBy && this.time >= q.frozenUntil && within(q.x - e.x, q.y - e.y, SHIELD.radius)
      && q.dx * (from.x - q.x) + q.dy * (from.y - q.y) > 0);
  }

  private strike(d: Defender, lv: DefLevel): void {
    if (this.time < d.restUntil) return;
    const held = this.enemies.filter((e) => e.heldBy === d.id).sort((a, b) => (b.id === this.focus ? 1 : 0) - (a.id === this.focus ? 1 : 0) || a.hp - b.hp);
    if (!held.length) return;
    d.dx = held[0].x - d.post.x || held[0].dx * -1; d.dy = held[0].y - d.post.y || held[0].dy * -1;
    if (d.cd > 0) return;
    d.cd = lv.cooldown;
    d.attackUntil = this.time + ATTACK_MS;
    for (const e of lv.sweep ? held : held.slice(0, 1)) {
      e.burnt = false;
      this.hurt(e, lv.dmg, false, lv.pierce ?? 0);
      if (lv.execute && e.type !== 'warlord' && e.hp > 0 && e.hp < e.maxHp * lv.execute) { e.hp = 0; this.effect({ kind: 'slain', x: e.x, y: e.y, z: CHEST_Z[e.type], color: '#ffe8b0' }); }
      this.effect({ kind: 'blow', x: e.x, y: e.y, z: CHEST_Z[e.type], color: '#ffe8b0', on: e.id, px: e.x - d.post.x, py: e.y - d.post.y, force: 1.4 + d.level * 0.6, level: d.level });
    }
  }

  /** Points count for more in the heroic siege. */
  private get worth(): number { return this.heroic ? HEROIC.score : 1; }

  private hurt(e: Enemy, dmg: number, magic: boolean, pierce: number): void {
    const armor = magic ? 0 : (e.plated ? PLATE_ARMOR : ENEMIES[e.type].armor) * (1 - pierce);
    e.hp -= Math.max(MIN_DAMAGE, dmg - armor) * (this.time < e.curseUntil ? CURSE : 1) * (this.time < e.frozenUntil ? e.brittle : 1) * (e.shielded ? AURA.share : 1) * (e.type === 'dragon' ? this.times((b) => b.dragonDmg) : 1);
    e.hitUntil = this.time + 90;
    if (e.trait === 'sprint') e.sprintUntil = this.time + SPRINT.ms;
  }

  /** How far an enemy still has to go. */
  left(e: Enemy): number { return this.travel(e) - e.s; }
  /** How far this enemy travels before reaching the keep. */
  private travel(e: Enemy): number {
    if (!e.flying) return this.layout.lanes[e.lane].total;
    const f = this.layout.flyFrom, g = this.layout.gate;
    return thousandth(Math.hypot(g.x - f.x, g.y - 10 - f.y));
  }

  private placeEnemy(e: Enemy): void {
    if (e.flying) {
      const f = this.layout.flyFrom, g = this.layout.gate;
      const len = this.travel(e), k = Math.min(1, e.s / len);
      e.x = thousandth(f.x + (g.x - f.x) * k);
      e.y = thousandth(f.y + (g.y - 10 - f.y) * k);
      e.dx = g.x - f.x; e.dy = g.y - f.y;
      return;
    }
    const [x, y, dx, dy] = pointOnPath(this.layout.lanes[e.lane], e.s);
    e.x = thousandth(x); e.y = thousandth(y); e.dx = thousandth(dx); e.dy = thousandth(dy);
  }

  private finish(won: boolean): void {
    const breakdown: [string, number][] = [['Enemies defeated', this.score - this.waveBonusSoFar()], ['Waves held', this.waveBonusSoFar()]];
    if (won) {
      breakdown.push(['Keep health', this.hp * 100], ['Gold left', this.gold]);
      this.score += this.hp * 100 + this.gold;
      if (!this.lostHearts) { breakdown.push(['Flawless defence', 2000]); this.score += 2000; }
    }
    this.phase = won ? 'won' : 'lost';
    this.result = { won, score: this.score, heroic: this.heroic, wave: Math.min(this.wave + (won ? 0 : 1), this.waveCount), hp: this.hp, kills: this.kills, breakdown,
      feats: { flawless: !this.lostHearts, oil: this.oilUsed, heroes: this.mostHeroes, kinds: this.kinds.size, gold: this.gold, power: this.moves.filter((m) => m[1] === 'power').length, masters: this.defenders.filter((d) => d.level === 3).length } };
    this.shots = [];
    this.fires = [];
    this.rains = [];
    this.aiming = null;
    this.changed();
    this.onFinish?.(this.result);
  }

  private waveBonusSoFar(): number {
    let s = 0;
    for (let w = 1; w <= this.wave; w++) s += Math.round(100 * w * this.worth);
    return s;
  }
}

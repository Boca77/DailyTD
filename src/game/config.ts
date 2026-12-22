// Balance numbers in one place. `npm run balance` shows what a change does to win rates.

export type DefType = 'archer' | 'mage' | 'icewizard' | 'knight';
export type EnemyType = 'goblin' | 'orc' | 'cyclops' | 'warlord' | 'dragon';

export type DefLevel = {
  dmg: number; cooldown: number; range: number;
  /** also hurts ground enemies this close to the target */
  splash?: number;
  slow?: number; slowMs?: number;
  /** share of armour ignored */
  pierce?: number;
  /** arrows per shot, each at its own target if there is one */
  arrows?: number;
  /** enemies hit take extra damage from everyone for this long */
  curseMs?: number;
  /** stops the target dead */
  freezeMs?: number;
  /** knights: enemies held at once, health, and whether a blow hits everyone held */
  block?: number; hp?: number; sweep?: boolean;
};
/** The third level is a choice between two trainings. */
export type Path = DefLevel & { name: string; blurb: string };
export type DefSpec = {
  name: string;
  blurb: string;
  cost: number;
  upgradeCost: [number, number];
  hitsAir: boolean;
  /** magic ignores armour and breaks plate */
  magic: boolean;
  shot: 'arrow' | 'magicBolt' | 'iceShard' | 'sword';
  levels: [DefLevel, DefLevel];
  paths: [Path, Path];
};

export const DEFENDERS: Record<DefType, DefSpec> = {
  archer: {
    name: 'Archer', blurb: 'Fast shots. Hits flyers. Weak against armour.', cost: 70, upgradeCost: [50, 100], hitsAir: true, magic: false, shot: 'arrow',
    levels: [
      { dmg: 3, cooldown: 650, range: 86 },
      { dmg: 4, cooldown: 580, range: 93 },
    ],
    paths: [
      { name: 'Longbow', blurb: 'Slow, heavy shots with a very long reach.', dmg: 13, cooldown: 1200, range: 118, pierce: 0.25 },
      { name: 'Twin shot', blurb: 'Two quick arrows at two enemies.', dmg: 4.5, cooldown: 560, range: 98, arrows: 2 },
    ],
  },
  mage: {
    name: 'Mage', blurb: 'Hits groups. Breaks armour. Ground only.', cost: 100, upgradeCost: [80, 130], hitsAir: false, magic: true, shot: 'magicBolt',
    levels: [
      { dmg: 5, cooldown: 1600, range: 76, splash: 19 },
      { dmg: 8, cooldown: 1450, range: 82, splash: 22 },
    ],
    paths: [
      { name: 'Firestorm', blurb: 'A much wider blast.', dmg: 13, cooldown: 1350, range: 88, splash: 34 },
      { name: 'Hexer', blurb: 'Cursed enemies take half as much damage again from everyone.', dmg: 10, cooldown: 1150, range: 92, splash: 22, curseMs: 2600 },
    ],
  },
  icewizard: {
    name: 'Ice Wizard', blurb: 'Slows enemies. Hits flyers.', cost: 70, upgradeCost: [55, 90], hitsAir: true, magic: false, shot: 'iceShard',
    levels: [
      { dmg: 2, cooldown: 1000, range: 80, slow: 0.5, slowMs: 1700 },
      { dmg: 3, cooldown: 900, range: 88, slow: 0.6, slowMs: 1900 },
    ],
    paths: [
      { name: 'Deep freeze', blurb: 'Freezes one enemy solid for a moment.', dmg: 8, cooldown: 900, range: 94, slow: 0.65, slowMs: 2000, freezeMs: 1100 },
      { name: 'Blizzard', blurb: 'Slows a whole group at once.', dmg: 4, cooldown: 900, range: 96, slow: 0.6, slowMs: 2100, splash: 34 },
    ],
  },
  knight: {
    name: 'Knight', blurb: 'Stands on the road and holds enemies there. Not flyers.', cost: 80, upgradeCost: [60, 100], hitsAir: false, magic: false, shot: 'sword',
    levels: [
      { dmg: 5, cooldown: 850, range: 16, block: 3, hp: 60, pierce: 0.3 },
      { dmg: 8, cooldown: 800, range: 16, block: 4, hp: 105, pierce: 0.3 },
    ],
    paths: [
      { name: 'Warden', blurb: 'Holds a whole crowd behind a tall shield.', dmg: 10, cooldown: 800, range: 16, block: 7, hp: 240, pierce: 0.3 },
      { name: 'Champion', blurb: 'Sweeping blows hit everyone he holds.', dmg: 16, cooldown: 850, range: 16, block: 4, hp: 150, pierce: 0.4, sweep: true },
    ],
  },
};

/** Share of the damage a blast does around its target. */
export const SPLASH_SHARE = 0.6;
/** Enemies toughen from the fourth wave on, faster from the seventh to the tenth (wave counts from 0). */
export const toughness = (wave: number): number => 1 + 0.255 * Math.max(0, wave - 2) + 0.63 * Math.max(0, Math.min(wave, 9) - 5) + 0.3 * Math.max(0, wave - 9);
/** Damage a hit always does, however thick the armour. */
export const MIN_DAMAGE = 0.4;
/** Extra damage taken while cursed. */
export const CURSE = 1.5;
/** An enemy that was frozen cannot be frozen again for this long after thawing. */
export const FREEZE_REST = 1800;

export type EnemySpec = { name: string; hp: number; speed: number; armor: number; gold: number; score: number; damage: number; flying: boolean; cost: number; /** health a knight loses per second while holding it */ melee: number };

export const ENEMIES: Record<EnemyType, EnemySpec> = {
  goblin: { name: 'Goblin', hp: 8, speed: 26, armor: 0, gold: 4, score: 10, damage: 1, flying: false, cost: 4, melee: 1.6 },
  orc: { name: 'Orc', hp: 22, speed: 16.5, armor: 1.5, gold: 8, score: 25, damage: 2, flying: false, cost: 10, melee: 3.2 },
  cyclops: { name: 'Cyclops', hp: 66, speed: 10.5, armor: 4, gold: 20, score: 80, damage: 4, flying: false, cost: 28, melee: 8 },
  /** shields everyone around him; comes in wave 5 */
  warlord: { name: 'Warlord', hp: 220, speed: 11, armor: 2, gold: 50, score: 400, damage: 6, flying: false, cost: 0, melee: 9 },
  /** if it reaches the keep, the keep falls */
  dragon: { name: 'Dragon', hp: 370, speed: 15, armor: 1, gold: 100, score: 1000, damage: 99, flying: true, cost: 0, melee: 0 },
};

/** Which of its three looks an enemy wears. Some looks come with a trait. */
export type Look = 0 | 1 | 2;
export type Trait = 'sprint' | 'plate' | 'pack' | 'calm';
export type TraitSpec = { type: EnemyType; look: Look; name: string; text: string; /** first wave it can appear in */ from: number; /** share of its kind that has it, once it appears */ share: number; cost: number };
export const TRAITS: Record<Trait, TraitSpec> = {
  sprint: { type: 'goblin', look: 1, name: 'Red hood', text: 'Sprints when hit.', from: 3, share: 0.35, cost: 5 },
  plate: { type: 'orc', look: 1, name: 'Iron orc', text: 'Arrows bounce off until a mage breaks the plate.', from: 5, share: 0.35, cost: 14 },
  pack: { type: 'orc', look: 2, name: 'Wolf orc', text: 'Everyone near it walks faster.', from: 7, share: 0.2, cost: 14 },
  calm: { type: 'cyclops', look: 2, name: 'Pale cyclops', text: 'Cannot be slowed or frozen.', from: 8, share: 0.4, cost: 31 },
};
export const SPRINT = { speed: 1.8, ms: 1300 };
export const PLATE_ARMOR = 14;
export const PACK = { speed: 1.35, radius: 58 };

/** Enemies this close to a living warlord take only a share of the damage. */
export const AURA = { radius: 60, share: 0.5 };
export const WARLORD_WAVE = 5;

/** High ground: spots this far up reach farther. Enemies walk slower uphill and faster down. */
export const HILL = { high: 13, range: 1.15, climb: 0.55 };
/** Knights: time to recover when beaten, and health regained per second while nobody is held (share). */
export const KNIGHT = { restMs: 9000, heal: 0.06 };
/** The heroic siege, open once the day's siege is won. */
export const HEROIC = { waves: 3, score: 1.5 };

export const START_GOLD = 150;
export const KEEP_HP = 20;
export const WAVE_COUNT = 10;
export const SELL_REFUND = 0.7;
export const TRIES_PER_DAY = 5;
/** Gold for holding wave n (from 0). */
export const waveGold = (wave: number): number => 24 + 5 * wave;

/** Cyclops smashes the ground, stunning nearby defenders. */
export const CYCLOPS_STUN = { every: 5000, radius: 46, ms: 1500 };
/** The dragon spits fireballs that stun the best-trained defender in reach. */
export const DRAGON_FIRE = { every: 3500, range: 130, ms: 2500 };
/** The castle's boiling oil: thrown at the road, it ignores armour and keeps burning. */
export const OIL = { every: 38000, radius: 30, dmg: 9, perSecond: 7, ms: 4000 };

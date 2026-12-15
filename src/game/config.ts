// Balance numbers in one place.

export type DefType = 'archer' | 'mage' | 'icewizard';
export type EnemyType = 'goblin' | 'orc' | 'cyclops' | 'dragon';

export type DefLevel = { dmg: number; cooldown: number; range: number; splash?: number; slow?: number; slowMs?: number };
export type DefSpec = {
  name: string;
  blurb: string;
  cost: number;
  upgradeCost: [number, number];
  hitsAir: boolean;
  /** magic ignores armour */
  magic: boolean;
  shot: 'arrow' | 'magicBolt' | 'iceShard';
  levels: [DefLevel, DefLevel, DefLevel];
};

export const DEFENDERS: Record<DefType, DefSpec> = {
  archer: {
    name: 'Archer', blurb: 'Fast shots. Hits flyers.', cost: 70, upgradeCost: [50, 90], hitsAir: true, magic: false, shot: 'arrow',
    levels: [
      { dmg: 3, cooldown: 650, range: 92 },
      { dmg: 4, cooldown: 580, range: 100 },
      { dmg: 6, cooldown: 500, range: 108 },
    ],
  },
  mage: {
    name: 'Mage', blurb: 'Arcane blast hits groups. Ignores armour. Ground only.', cost: 100, upgradeCost: [80, 130], hitsAir: false, magic: true, shot: 'magicBolt',
    levels: [
      { dmg: 5, cooldown: 1600, range: 82, splash: 22 },
      { dmg: 8, cooldown: 1450, range: 88, splash: 25 },
      { dmg: 13, cooldown: 1300, range: 94, splash: 28 },
    ],
  },
  icewizard: {
    name: 'Ice Wizard', blurb: 'Slows enemies. Hits flyers.', cost: 80, upgradeCost: [60, 100], hitsAir: true, magic: false, shot: 'iceShard',
    levels: [
      { dmg: 1, cooldown: 1100, range: 82, slow: 0.45, slowMs: 1500 },
      { dmg: 2, cooldown: 1000, range: 90, slow: 0.55, slowMs: 1700 },
      { dmg: 3, cooldown: 900, range: 98, slow: 0.65, slowMs: 1900 },
    ],
  },
};

export type EnemySpec = { name: string; hp: number; speed: number; armor: number; gold: number; score: number; damage: number; flying: boolean; cost: number };

export const ENEMIES: Record<EnemyType, EnemySpec> = {
  goblin: { name: 'Goblin', hp: 8, speed: 30, armor: 0, gold: 5, score: 10, damage: 1, flying: false, cost: 4 },
  orc: { name: 'Orc', hp: 20, speed: 19, armor: 1, gold: 10, score: 25, damage: 2, flying: false, cost: 10 },
  cyclops: { name: 'Cyclops', hp: 60, speed: 12, armor: 4, gold: 25, score: 80, damage: 4, flying: false, cost: 28 },
  dragon: { name: 'Dragon', hp: 420, speed: 15, armor: 1, gold: 100, score: 1000, damage: 10, flying: true, cost: 0 },
};

export const START_GOLD = 150;
export const KEEP_HP = 20;
export const WAVE_COUNT = 10;
export const SELL_REFUND = 0.7;
export const TRIES_PER_DAY = 5;

/** Cyclops smashes the ground, stunning nearby defenders. */
export const CYCLOPS_STUN = { every: 5000, radius: 46, ms: 1500 };
/** The dragon spits fireballs that stun a defender. */
export const DRAGON_FIRE = { every: 3500, range: 130, ms: 2500 };

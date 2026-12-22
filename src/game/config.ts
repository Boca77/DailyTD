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
  // masteries
  /** every n-th arrow does triple damage and goes through armour and shields */
  heavy?: number;
  /** the blast leaves the road burning for this long, with this much damage per second */
  burnMs?: number; burn?: number;
  /** whoever dies cursed bursts and does this share of their full health to those around them */
  burst?: number;
  /** damage taken by enemies this hero froze, from everyone */
  brittle?: number;
  /** every n-th shard freezes everyone it hits (freezeMs), not only the target */
  deepEvery?: number;
  /** knights: time to recover when beaten, instead of KNIGHT.restMs */
  restMs?: number;
  /** knights: enemies held below this share of their health fall at one blow */
  execute?: number;
};
/** 0 to 3: recruit, trained, one of two trainings, mastery of it. */
export type Level = 0 | 1 | 2 | 3;
type Named = DefLevel & { name: string; blurb: string };
/** The third level is a choice between two trainings; each ends in a mastery with a trick of its own. */
export type Path = Named & { master: Named };
export type DefSpec = {
  name: string;
  blurb: string;
  cost: number;
  upgradeCost: [number, number, number];
  hitsAir: boolean;
  /** magic ignores armour and breaks plate */
  magic: boolean;
  shot: 'arrow' | 'magicBolt' | 'iceShard' | 'sword';
  levels: [DefLevel, DefLevel];
  paths: [Path, Path];
};

export const DEFENDERS: Record<DefType, DefSpec> = {
  archer: {
    name: 'Archer', blurb: 'Fast shots. Hits flyers. Weak against armour.', cost: 70, upgradeCost: [50, 100, 160], hitsAir: true, magic: false, shot: 'arrow',
    levels: [
      { dmg: 3, cooldown: 650, range: 86 },
      { dmg: 4, cooldown: 580, range: 93 },
    ],
    paths: [
      { name: 'Longbow', blurb: 'Slow, heavy shots with a very long reach.', dmg: 13, cooldown: 1200, range: 118, pierce: 0.25,
        master: { name: 'Sharpshooter', blurb: 'Every third arrow does triple damage and goes through armour and shields.', dmg: 16, cooldown: 1080, range: 126, pierce: 0.35, heavy: 3 } },
      { name: 'Twin shot', blurb: 'Two quick arrows at two enemies.', dmg: 4.5, cooldown: 560, range: 98, arrows: 2,
        master: { name: 'Arrow storm', blurb: 'Four quick arrows at four enemies.', dmg: 5, cooldown: 540, range: 102, arrows: 4 } },
    ],
  },
  mage: {
    name: 'Mage', blurb: 'Hits groups. Breaks armour. Ground only.', cost: 100, upgradeCost: [80, 130, 190], hitsAir: false, magic: true, shot: 'magicBolt',
    levels: [
      { dmg: 5, cooldown: 1600, range: 76, splash: 19 },
      { dmg: 8, cooldown: 1450, range: 82, splash: 22 },
    ],
    paths: [
      { name: 'Firestorm', blurb: 'A much wider blast.', dmg: 13, cooldown: 1350, range: 88, splash: 34,
        master: { name: 'Wildfire', blurb: 'The blast leaves the road burning.', dmg: 17, cooldown: 1300, range: 92, splash: 37, burnMs: 1500, burn: 9 } },
      { name: 'Hexer', blurb: 'Cursed enemies take half as much damage again from everyone.', dmg: 10, cooldown: 1150, range: 92, splash: 22, curseMs: 2600,
        master: { name: 'Doomcaller', blurb: 'Whoever dies cursed bursts and hurts everyone near.', dmg: 13, cooldown: 1100, range: 96, splash: 26, curseMs: 3000, burst: 0.3 } },
    ],
  },
  icewizard: {
    name: 'Ice Wizard', blurb: 'Slows enemies. Hits flyers.', cost: 70, upgradeCost: [55, 90, 140], hitsAir: true, magic: false, shot: 'iceShard',
    levels: [
      { dmg: 2, cooldown: 1000, range: 80, slow: 0.5, slowMs: 1700 },
      { dmg: 3, cooldown: 900, range: 88, slow: 0.6, slowMs: 1900 },
    ],
    paths: [
      { name: 'Deep freeze', blurb: 'Freezes one enemy solid for a moment.', dmg: 8, cooldown: 900, range: 94, slow: 0.65, slowMs: 2000, freezeMs: 1100,
        master: { name: 'Shatter', blurb: 'Whoever this one freezes takes two thirds more damage from everyone.', dmg: 13, cooldown: 850, range: 98, slow: 0.65, slowMs: 2200, freezeMs: 1300, brittle: 1.66 } },
      { name: 'Blizzard', blurb: 'Slows a whole group at once.', dmg: 4, cooldown: 900, range: 96, slow: 0.6, slowMs: 2100, splash: 34,
        master: { name: 'Endless winter', blurb: 'Every fourth shard freezes the whole group.', dmg: 6, cooldown: 850, range: 100, slow: 0.65, slowMs: 2300, splash: 38, freezeMs: 900, deepEvery: 4 } },
    ],
  },
  knight: {
    name: 'Knight', blurb: 'Stands on the road and holds enemies there. Not flyers.', cost: 80, upgradeCost: [60, 100, 140], hitsAir: false, magic: false, shot: 'sword',
    levels: [
      { dmg: 5, cooldown: 850, range: 16, block: 3, hp: 60, pierce: 0.3 },
      { dmg: 8, cooldown: 800, range: 16, block: 4, hp: 105, pierce: 0.3 },
    ],
    paths: [
      { name: 'Warden', blurb: 'Holds a whole crowd behind a tall shield.', dmg: 10, cooldown: 800, range: 16, block: 7, hp: 240, pierce: 0.3,
        master: { name: 'Iron wall', blurb: 'Holds ten. When beaten, back on the road after three seconds.', dmg: 14, cooldown: 780, range: 16, block: 10, hp: 340, pierce: 0.3, restMs: 3000 } },
      { name: 'Champion', blurb: 'Sweeping blows hit everyone he holds.', dmg: 16, cooldown: 850, range: 16, block: 4, hp: 150, pierce: 0.4, sweep: true,
        master: { name: 'Executioner', blurb: 'Whoever is held and below a third of their health falls at one blow. Not bosses.', dmg: 21, cooldown: 800, range: 16, block: 5, hp: 210, pierce: 0.5, sweep: true, execute: 0.34 } },
    ],
  },
};

/** Share of the damage a blast does around its target. */
export const SPLASH_SHARE = 0.6;
/** Enemies toughen from the fourth wave on, faster from the seventh to the tenth (wave counts from 0). */
export const toughness = (wave: number): number => 1 + 0.27 * Math.max(0, wave - 2) + 0.74 * Math.max(0, Math.min(wave, 9) - 5) + 0.3 * Math.max(0, wave - 9);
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
  /** if it reaches the keep, the keep falls; only young ones, before the last wave, do less harm */
  dragon: { name: 'Dragon', hp: 370, speed: 15, armor: 1, gold: 100, score: 1000, damage: 99, flying: true, cost: 0, melee: 0 },
};

/** Which of its looks an enemy wears. Some looks come with a trait. */
export type Look = 0 | 1 | 2 | 3 | 4;
export type Trait = 'sprint' | 'thief' | 'plate' | 'shaman' | 'pack' | 'shield' | 'calm';
export type TraitSpec = { type: EnemyType; look: Look; name: string; text: string; /** first wave it can appear in */ from: number; /** share of its kind that has it, once it appears */ share: number; cost: number;
  /** compared with the rest of its kind; 1 when left out */
  hp?: number; speed?: number; gold?: number };
export const TRAITS: Record<Trait, TraitSpec> = {
  sprint: { type: 'goblin', look: 1, name: 'Red hood', text: 'Sprints when hit.', from: 3, share: 0.35, cost: 5 },
  thief: { type: 'goblin', look: 3, name: 'Cutpurse', text: 'Slips past knights. At the gate it takes your gold instead of hearts.', from: 4, share: 0.14, cost: 7, hp: 1.7, speed: 1.2, gold: 3 },
  plate: { type: 'orc', look: 1, name: 'Iron orc', text: 'Arrows bounce off until a mage breaks the plate.', from: 5, share: 0.35, cost: 14 },
  shaman: { type: 'goblin', look: 4, name: 'Shaman', text: 'Heals everyone around. Tap the shaman, and your heroes shoot there first.', from: 6, share: 0.1, cost: 15, hp: 2.8, speed: 0.7, gold: 3 },
  pack: { type: 'orc', look: 2, name: 'Wolf orc', text: 'Everyone near it walks faster.', from: 7, share: 0.2, cost: 14 },
  shield: { type: 'orc', look: 3, name: 'Shield orc', text: 'Stops arrows from the front, for those close by too. Hit it from behind, use magic, or let a knight hold it.', from: 8, share: 0.18, cost: 15, hp: 1.2, speed: 0.92 },
  calm: { type: 'cyclops', look: 2, name: 'Pale cyclops', text: 'Cannot be slowed or frozen.', from: 9, share: 0.4, cost: 31 },
};
export const SPRINT = { speed: 1.8, ms: 1300 };
export const PLATE_ARMOR = 14;
export const PACK = { speed: 1.35, radius: 58 };
/** Gold a cutpurse takes at the gate, more with every wave held. */
export const THEFT = { gold: 20, perWave: 5 };
/** The shaman gives everyone near this share of their full health back; bosses less. */
export const HEAL = { every: 2400, radius: 50, share: 0.14, boss: 0.03 };
/** A shield covers whoever is this close to its bearer. */
export const SHIELD = { radius: 20 };
/** How far the burst of a doomed enemy reaches. */
export const BURST_RADIUS = 30;

/** Enemies this close to a living warlord take only a share of the damage. */
export const AURA = { radius: 60, share: 0.5 };
export const YOUNG_DRAGON_DAMAGE = 7;
export const WARLORD_WAVE = 5;
/** Waves that must be held before anyone can become a master. */
export const MASTERY_AFTER = 5;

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

import type { LitCanvas } from './pixel';
import { fireball } from './enemies';
import { arrow, magicBolt, iceShard, oilPot } from './projectiles';
import { indexedFrame, type IndexedSheet } from './imported';
import { LOOKS, WARLORD_TOP, walkerFrame, warlordFrame, type Walker } from './warband';
import { CAST, castFrame } from './cast';
import { PAD, heroFrame, topOf, type HeroLevel } from './heroes';
import type { DefType, EnemyType, Level, Look } from '../game/config';
import { ARCHER_IDLE } from './generated/archer_idle';
import { ARCHER_ATTACK } from './generated/archer_attack';
import { ATTACK_MS } from '../game/game';
import { MAGE_IDLE } from './generated/mage_idle';
import { ICEWIZARD_IDLE } from './generated/icewizard_idle';
import { GOBLIN_WALK } from './generated/goblin_walk';
import { ORC_WALK } from './generated/orc_walk';
import { WARLORD_WALK } from './generated/warlord_walk';
import { CYCLOPS_WALK } from './generated/cyclops_walk';
import { DRAGON_FLY } from './generated/dragon_fly';

export type SpriteDef = {
  id: string;
  kind: 'defender' | 'enemy' | 'boss' | 'projectile';
  frames: number;
  /** ms per frame */
  frameMs: number;
  /** y of the ground point inside the frame (bottom-centre anchor). Default: h - 1 */
  anchorY?: number;
  draw: (frame: number) => LitCanvas;
};

type Kind = SpriteDef['kind'];

/** A character made with scripts/video-to-sprite.py from a generated video. */
function generated(id: string, kind: Kind, sheet: IndexedSheet, frameMs: number, anchorY = sheet.anchorY): SpriteDef {
  return { id, kind, frames: sheet.frames.length, frameMs, anchorY, draw: (f) => indexedFrame(sheet, f) };
}

/** Sprite id of an enemy in one of its looks; some looks come with a trait (TRAITS in config). */
export const enemySprite = (type: EnemyType, look: Look = 0) => (look && type !== 'dragon' && type !== 'warlord' ? `${type}_${look + 1}` : type);

/** A walking enemy in all its looks. */
function warband(type: Walker, sheet: IndexedSheet, frameMs: number): SpriteDef[] {
  return Array.from({ length: LOOKS[type] }, (_, look): SpriteDef => ({
    id: look ? `${type}_${look + 1}` : type, kind: 'enemy', frames: sheet.frames.length, frameMs, anchorY: sheet.anchorY + PAD.top,
    draw: (f) => walkerFrame(type, sheet, look, f),
  }));
}

/** Which outfit a hero wears. */
export const outfit = (level: Level, path: 0 | 1 = 0): HeroLevel => (level === 3 ? (path ? 5 : 4) : level === 2 && path ? 3 : level);
/** Sprite id of a hero in an outfit: archer, archer_2, archer_3, archer_4 (other training), archer_5 and archer_6 (masters), archer_attack_2 ... */
export const heroSprite = (type: DefType, level: HeroLevel, attacking = false) => `${type}${attacking ? '_attack' : ''}${level ? `_${level + 1}` : ''}`;

/** The knight has no painting of his own yet: he wears armour over the archer's, at every level. */
function knight(attacking: boolean, pose: string, sheet: IndexedSheet, frameMs: number): SpriteDef[] {
  return ([0, 1, 2, 3, 4, 5] as const).map((lv): SpriteDef => ({
    id: heroSprite('knight', lv, attacking), kind: 'defender', frames: sheet.frames.length, frameMs, anchorY: sheet.anchorY + topOf(lv),
    draw: (f) => heroFrame('knight', pose, sheet, lv, f),
  }));
}

/** A hero in all outfits. `pose` says where its gear sits on this sheet. */
function hero(type: DefType, attacking: boolean, pose: string, sheet: IndexedSheet, frameMs: number): SpriteDef[] {
  return [
    generated(heroSprite(type, 0, attacking), 'defender', sheet, frameMs),
    ...([1, 2, 3, 4, 5] as const).map((lv): SpriteDef => ({
      id: heroSprite(type, lv, attacking), kind: 'defender', frames: sheet.frames.length, frameMs, anchorY: sheet.anchorY + topOf(lv),
      draw: (f) => heroFrame(type, pose, sheet, lv, f),
    })),
  ];
}

/** The cast of a spell in all outfits. `stills`: which painted frame each frame of the cast is made from. */
function cast(type: DefType, sheet: IndexedSheet, stills: number[], orb: [string, string, string] | null): SpriteDef[] {
  return ([0, 1, 2, 3, 4, 5] as const).map((lv): SpriteDef => {
    const feet = sheet.anchorY + (lv ? topOf(lv) : 0);
    return { id: heroSprite(type, lv, true), kind: 'defender', frames: CAST.frames, frameMs: 100, anchorY: feet, draw: (f) => castFrame(lv ? heroFrame(type, type, sheet, lv, stills[f]) : indexedFrame(sheet, stills[f]), f, feet, orb) };
  });
}

// Walk cycles keep their full-loop length whatever the frame count, so stride still
// matches movement speed. The archer has a real shooting animation; mage and ice wizard
// cast with a body made to lean and throw (cast.ts).
const loop = (sheet: IndexedSheet, ms: number) => ms / sheet.frames.length;
export const SPRITES: SpriteDef[] = [
  ...hero('archer', false, 'archer', ARCHER_IDLE, loop(ARCHER_IDLE, 1280)),
  // one full shot (draw, release, follow-through, relax) per attack
  ...hero('archer', true, 'archer_attack', ARCHER_ATTACK, loop(ARCHER_ATTACK, ATTACK_MS)),
  ...hero('mage', false, 'mage', MAGE_IDLE, loop(MAGE_IDLE, 1200)),
  ...cast('mage', MAGE_IDLE, [0, 1, 3, 2, 1, 0], ['#f3cdf6', '#b45fe0', '#7034ac']),
  ...hero('icewizard', false, 'icewizard', ICEWIZARD_IDLE, loop(ICEWIZARD_IDLE, 1360)),
  ...cast('icewizard', ICEWIZARD_IDLE, [1, 2, 4, 3, 2, 0], null),
  ...knight(false, 'knight', ARCHER_IDLE, loop(ARCHER_IDLE, 1500)),
  ...knight(true, 'knight_attack', ARCHER_ATTACK, loop(ARCHER_ATTACK, ATTACK_MS)),
  ...warband('goblin', GOBLIN_WALK, loop(GOBLIN_WALK, 520)),
  ...warband('orc', ORC_WALK, loop(ORC_WALK, 800)),
  ...warband('cyclops', CYCLOPS_WALK, loop(CYCLOPS_WALK, 1050)),
  { id: 'warlord', kind: 'boss', frames: WARLORD_WALK.frames.length, frameMs: loop(WARLORD_WALK, 1150), anchorY: WARLORD_WALK.anchorY + WARLORD_TOP, draw: (f) => warlordFrame(WARLORD_WALK, f) },
  // flying: anchor sits ~72% down the frame, not at the feet
  generated('dragon', 'boss', DRAGON_FLY, loop(DRAGON_FLY, 640), Math.round(DRAGON_FLY.h * 0.72)),
  { id: 'arrow', kind: 'projectile', frames: 1, frameMs: 1000, draw: () => arrow() },
  { id: 'magicBolt', kind: 'projectile', frames: 2, frameMs: 100, draw: magicBolt },
  { id: 'iceShard', kind: 'projectile', frames: 1, frameMs: 1000, draw: () => iceShard() },
  { id: 'fireball', kind: 'projectile', frames: 2, frameMs: 100, draw: fireball },
  { id: 'pot', kind: 'projectile', frames: 2, frameMs: 110, draw: oilPot },
];

import type { LitCanvas } from './pixel';
import { fireball } from './enemies';
import { arrow, magicBolt, iceShard } from './projectiles';
import { indexedFrame, type IndexedSheet } from './imported';
import { LOOKS, walkerFrame, type Walker } from './warband';
import { PAD, heroFrame, type HeroLevel } from './heroes';
import type { DefType, EnemyType } from '../game/config';
import { ARCHER_IDLE } from './generated/archer_idle';
import { ARCHER_ATTACK } from './generated/archer_attack';
import { ATTACK_MS } from '../game/game';
import { MAGE_IDLE } from './generated/mage_idle';
import { ICEWIZARD_IDLE } from './generated/icewizard_idle';
import { GOBLIN_WALK } from './generated/goblin_walk';
import { ORC_WALK } from './generated/orc_walk';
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

/** Sprite id of an enemy; walking ones come in several looks, spread over a crowd by unit number. */
export const enemySprite = (type: EnemyType, unit = 0) => { const k = type === 'dragon' ? 0 : (unit * 7 + (unit >> 2)) % LOOKS; return k ? `${type}_${k + 1}` : type; };

/** A walking enemy in all its looks. */
function warband(type: Walker, sheet: IndexedSheet, frameMs: number): SpriteDef[] {
  return Array.from({ length: LOOKS }, (_, look): SpriteDef => ({
    id: look ? `${type}_${look + 1}` : type, kind: 'enemy', frames: sheet.frames.length, frameMs, anchorY: sheet.anchorY + PAD.top,
    draw: (f) => walkerFrame(type, sheet, look, f),
  }));
}

/** Sprite id of a hero at a level (0-based): archer, archer_2, archer_3, archer_attack_2 ... */
export const heroSprite = (type: DefType, level: HeroLevel, attacking = false) => `${type}${attacking ? '_attack' : ''}${level ? `_${level + 1}` : ''}`;

/** A hero at all three levels. `pose` says where its gear sits on this sheet. */
function hero(type: DefType, attacking: boolean, pose: string, sheet: IndexedSheet, frameMs: number): SpriteDef[] {
  return [
    generated(heroSprite(type, 0, attacking), 'defender', sheet, frameMs),
    ...([1, 2] as const).map((lv): SpriteDef => ({
      id: heroSprite(type, lv, attacking), kind: 'defender', frames: sheet.frames.length, frameMs, anchorY: sheet.anchorY + PAD.top,
      draw: (f) => heroFrame(type, pose, sheet, lv, f),
    })),
  ];
}

// Walk cycles keep their full-loop length whatever the frame count, so stride still
// matches movement speed. The archer has a real shooting animation; mage and ice wizard
// attacks reuse their idle frames at a quicker pace.
const loop = (sheet: IndexedSheet, ms: number) => ms / sheet.frames.length;
export const SPRITES: SpriteDef[] = [
  ...hero('archer', false, 'archer', ARCHER_IDLE, loop(ARCHER_IDLE, 1280)),
  // one full shot (draw, release, follow-through, relax) per attack
  ...hero('archer', true, 'archer_attack', ARCHER_ATTACK, loop(ARCHER_ATTACK, ATTACK_MS)),
  ...hero('mage', false, 'mage', MAGE_IDLE, loop(MAGE_IDLE, 1200)),
  ...hero('mage', true, 'mage', MAGE_IDLE, loop(MAGE_IDLE, 520)),
  ...hero('icewizard', false, 'icewizard', ICEWIZARD_IDLE, loop(ICEWIZARD_IDLE, 1360)),
  ...hero('icewizard', true, 'icewizard', ICEWIZARD_IDLE, loop(ICEWIZARD_IDLE, 520)),
  ...warband('goblin', GOBLIN_WALK, loop(GOBLIN_WALK, 520)),
  ...warband('orc', ORC_WALK, loop(ORC_WALK, 800)),
  ...warband('cyclops', CYCLOPS_WALK, loop(CYCLOPS_WALK, 1050)),
  // flying: anchor sits ~72% down the frame, not at the feet
  generated('dragon', 'boss', DRAGON_FLY, loop(DRAGON_FLY, 640), Math.round(DRAGON_FLY.h * 0.72)),
  { id: 'arrow', kind: 'projectile', frames: 1, frameMs: 1000, draw: () => arrow() },
  { id: 'magicBolt', kind: 'projectile', frames: 2, frameMs: 100, draw: magicBolt },
  { id: 'iceShard', kind: 'projectile', frames: 1, frameMs: 1000, draw: () => iceShard() },
  { id: 'fireball', kind: 'projectile', frames: 2, frameMs: 100, draw: fireball },
];

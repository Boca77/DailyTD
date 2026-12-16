import type { LitCanvas } from './pixel';
import { fireball } from './enemies';
import { arrow, magicBolt, iceShard } from './projectiles';
import { indexedFrame, type IndexedSheet } from './imported';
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

// Walk cycles keep the length of the old hand-drawn ones (4 frames x old ms), so
// stride still matches movement speed. The archer has a real shooting animation; mage
// and ice wizard attacks still reuse their idle frames at a quicker pace.
export const SPRITES: SpriteDef[] = [
  generated('archer', 'defender', ARCHER_IDLE, 320),
  // one full shot (draw, release, follow-through, relax) per attack
  generated('archer_attack', 'defender', ARCHER_ATTACK, ATTACK_MS / ARCHER_ATTACK.frames.length),
  generated('mage', 'defender', MAGE_IDLE, 300),
  generated('mage_attack', 'defender', MAGE_IDLE, 130),
  generated('icewizard', 'defender', ICEWIZARD_IDLE, 340),
  generated('icewizard_attack', 'defender', ICEWIZARD_IDLE, 130),
  generated('goblin', 'enemy', GOBLIN_WALK, 73),
  generated('orc', 'enemy', ORC_WALK, 107),
  generated('cyclops', 'enemy', CYCLOPS_WALK, 147),
  // flying: anchor sits ~72% down the frame like the old dragon (60 of 83), not at the feet
  generated('dragon', 'boss', DRAGON_FLY, 93, Math.round(DRAGON_FLY.h * 0.72)),
  { id: 'arrow', kind: 'projectile', frames: 1, frameMs: 1000, draw: () => arrow() },
  { id: 'magicBolt', kind: 'projectile', frames: 2, frameMs: 100, draw: magicBolt },
  { id: 'iceShard', kind: 'projectile', frames: 1, frameMs: 1000, draw: () => iceShard() },
  { id: 'fireball', kind: 'projectile', frames: 2, frameMs: 100, draw: fireball },
];

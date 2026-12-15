import type { LitCanvas } from './pixel';
import { archer, mage, iceWizard } from './defenders';
import { goblin, orc, cyclops, dragon, fireball } from './enemies';
import { arrow, magicBolt, iceShard } from './projectiles';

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

export const SPRITES: SpriteDef[] = [
  { id: 'archer', kind: 'defender', frames: 4, frameMs: 320, anchorY: 42, draw: (f) => archer(f) },
  { id: 'archer_attack', kind: 'defender', frames: 2, frameMs: 180, anchorY: 42, draw: (f) => archer(f, true) },
  { id: 'mage', kind: 'defender', frames: 4, frameMs: 300, anchorY: 46, draw: (f) => mage(f) },
  { id: 'mage_attack', kind: 'defender', frames: 2, frameMs: 160, anchorY: 46, draw: (f) => mage(f, true) },
  { id: 'icewizard', kind: 'defender', frames: 4, frameMs: 340, anchorY: 52, draw: (f) => iceWizard(f) },
  { id: 'icewizard_attack', kind: 'defender', frames: 2, frameMs: 160, anchorY: 52, draw: (f) => iceWizard(f, true) },
  { id: 'goblin', kind: 'enemy', frames: 4, frameMs: 110, anchorY: 26, draw: goblin },
  { id: 'orc', kind: 'enemy', frames: 4, frameMs: 160, anchorY: 34, draw: orc },
  { id: 'cyclops', kind: 'enemy', frames: 4, frameMs: 220, anchorY: 57, draw: cyclops },
  { id: 'dragon', kind: 'boss', frames: 4, frameMs: 140, anchorY: 60, draw: dragon },
  { id: 'arrow', kind: 'projectile', frames: 1, frameMs: 1000, draw: () => arrow() },
  { id: 'magicBolt', kind: 'projectile', frames: 2, frameMs: 100, draw: magicBolt },
  { id: 'iceShard', kind: 'projectile', frames: 1, frameMs: 1000, draw: () => iceShard() },
  { id: 'fireball', kind: 'projectile', frames: 2, frameMs: 100, draw: fireball },
];

import type { PixelCanvas } from './pixel';
import { archerTower, mageTower, iceWizard, arrow, magicBolt, iceShard } from './towers';
import { goblin, orc, cyclops, dragon, fireball } from './enemies';

export type SpriteDef = {
  id: string;
  kind: 'tower' | 'enemy' | 'boss' | 'projectile';
  frames: number;
  /** ms per frame */
  frameMs: number;
  /** y of the ground point inside the frame (bottom-centre anchor). Default: h - 1 */
  anchorY?: number;
  draw: (frame: number) => PixelCanvas;
};

export const SPRITES: SpriteDef[] = [
  { id: 'archer', kind: 'tower', frames: 2, frameMs: 400, anchorY: 47, draw: archerTower },
  { id: 'mage', kind: 'tower', frames: 4, frameMs: 220, anchorY: 51, draw: mageTower },
  { id: 'icewizard', kind: 'tower', frames: 4, frameMs: 260, anchorY: 45, draw: iceWizard },
  { id: 'goblin', kind: 'enemy', frames: 4, frameMs: 110, draw: goblin },
  { id: 'orc', kind: 'enemy', frames: 4, frameMs: 160, draw: orc },
  { id: 'cyclops', kind: 'enemy', frames: 4, frameMs: 220, draw: cyclops },
  { id: 'dragon', kind: 'boss', frames: 4, frameMs: 140, anchorY: 40, draw: dragon },
  { id: 'arrow', kind: 'projectile', frames: 1, frameMs: 1000, draw: () => arrow() },
  { id: 'magicBolt', kind: 'projectile', frames: 2, frameMs: 100, draw: magicBolt },
  { id: 'iceShard', kind: 'projectile', frames: 1, frameMs: 1000, draw: () => iceShard() },
  { id: 'fireball', kind: 'projectile', frames: 2, frameMs: 100, draw: fireball },
];

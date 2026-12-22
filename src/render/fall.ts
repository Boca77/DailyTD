// How each enemy goes down: goblins are thrown, orcs topple, a cyclops staggers and shakes the
// ground, the warlord holds on for a moment, the dragon drops burning out of the sky.
// `k` runs from 0 to 1 over FALL_MS. Pictures are turned, never stretched.
import type { EnemyType } from '../game/config';
import type { Img } from './spriteCache';

/** The moment (0..1) each kind hits the ground, for dust and shaking. */
export const LANDS: Record<EnemyType, number> = { goblin: 0.5, orc: 0.42, cyclops: 0.58, warlord: 0.66, dragon: 0.5 };
/** Part of the time during which the body still stands and reels. */
const REELS: Record<EnemyType, number> = { goblin: 0, orc: 0.08, cyclops: 0.32, warlord: 0.46, dragon: 0 };

const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** `way`: -1 falls to the left, 1 to the right. `high`: how far above the ground it was. */
export function drawFall(c: CanvasRenderingContext2D, img: Img, feet: number, type: EnemyType, x: number, y: number, high: number, way: number, k: number): void {
  const land = LANDS[type], reel = REELS[type], down = clamp((k - reel) / (land - reel));
  let turn = 0, dx = 0, dy = 0;
  if (type === 'dragon') { // wings give out: it sinks nose first, then lies there
    turn = way * 0.5 * down; dx = way * 30 * down; dy = -high * (1 - down * down);
  } else if (type === 'goblin') { // struck off its feet, once over in the air
    turn = way * down * Math.PI * 0.5; dx = way * 20 * down; dy = -Math.sin(down * Math.PI) * 13;
  } else {
    const sway = k < reel ? Math.sin((k / reel) * Math.PI * (type === 'warlord' ? 5 : 3)) * 0.09 : 0;
    // tips over slowly at first, bounces a little when it lands
    const bounce = k > land && k < land + 0.12 ? Math.sin(((k - land) / 0.12) * Math.PI) * 0.07 : 0;
    turn = way * (sway + down * down * down * Math.PI * 0.49 - bounce); dx = way * down * 4;
  }
  const lying = Math.abs(Math.sin(turn));
  c.globalAlpha = Math.min(c.globalAlpha, 1 - clamp((k - 0.78) / 0.22));
  c.save();
  c.translate(Math.round(x + dx), Math.round(y + dy - (type === 'dragon' ? 0 : lying * img.width * 0.2)));
  c.rotate(turn);
  c.drawImage(img, -Math.round(img.width / 2), -Math.round(feet));
  c.restore();
}

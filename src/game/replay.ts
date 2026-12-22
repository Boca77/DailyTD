// Plays a siege again from the player's moves. The leaderboard counts only what comes out here.
import type { DefType } from './config';
import { Game, STEP, type Move, type Result } from './game';
import type { PowerId } from './powers';
import type { Stage } from './stage';

/** Longest siege accepted, in steps (four hours at normal speed would be absurd; this is about one). */
const MOST_STEPS = 360000;

/** The result of these moves on a stage, or null if they do not end in one. */
export function replay(stage: Stage, moves: Move[], heroic: boolean): Result | null {
  const g = new Game(stage);
  g.startAttempt(heroic);
  let step = 0;
  const run = (to: number) => { for (; step < to && g.phase === 'wave'; step++) g.update(STEP); };
  for (const [at, act, a, b] of moves) {
    run(at);
    if (step !== at) return null; // made at a moment that never came
    if (act === 'place') g.place(Number(a), b as DefType);
    else if (act === 'train') g.upgrade(Number(a), b === 1 ? 1 : 0);
    else if (act === 'sell') g.sell(Number(a));
    else if (act === 'card') g.choose(String(a));
    else if (act === 'wave') g.startWave();
    else if (act === 'oil') g.pourOil(Number(a), Number(b));
    else if (act === 'pick') g.pickPower(a as PowerId);
    else if (act === 'mark') g.mark(Number(a));
    else if (act === 'power') g.usePower(Number(a), Number(b));
    else return null;
  }
  run(MOST_STEPS);
  return g.result;
}

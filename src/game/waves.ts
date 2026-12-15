import { rng } from '../art/pixel';
import { ENEMIES, WAVE_COUNT, type EnemyType } from './config';

export type Spawn = { type: EnemyType; delay: number };
export type Wave = { spawns: Spawn[] };

/** Seeded wave list. Each wave spends a growing budget on enemies. */
export function generateWaves(seed: number): Wave[] {
  const r = rng(seed ^ 0x9e3779b9);
  const waves: Wave[] = [];
  for (let w = 1; w <= WAVE_COUNT; w++) {
    let budget = 16 + w * 13 + w * w * 3.2;
    const pool: EnemyType[] = ['goblin'];
    if (w >= 2) pool.push('orc');
    if (w >= 4) pool.push('cyclops');
    const list: EnemyType[] = [];
    if (w === WAVE_COUNT) budget *= 0.6; // the dragon is the main threat
    while (budget >= ENEMIES.goblin.cost) {
      const affordable = pool.filter((t) => ENEMIES[t].cost <= budget);
      // bias toward stronger enemies in later waves
      const t = affordable[Math.min(affordable.length - 1, Math.floor(Math.pow(r(), 1.6 - w * 0.08) * affordable.length))];
      list.push(t);
      budget -= ENEMIES[t].cost;
    }
    // group into packs: sort lightly so tough ones come in the middle
    const spawns: Spawn[] = list.map((type) => ({ type, delay: type === 'goblin' ? 650 + r() * 400 : type === 'orc' ? 1000 + r() * 500 : 1900 + r() * 600 }));
    if (w === WAVE_COUNT) spawns.splice(Math.floor(spawns.length / 2), 0, { type: 'dragon', delay: 2500 });
    if (spawns.length) spawns[0].delay = 400;
    waves.push({ spawns });
  }
  return waves;
}

// Headless balance check: plays a shuffled stage with a simple bot.
// Usage: tsx scripts/simulate.ts [seed] [strategy]
import { Game } from '../src/game/game';
import { randomStage } from '../src/game/stage';
import { DEFENDERS, type DefType } from '../src/game/config';

const seed = Number(process.argv[2] ?? 12345);
const strategy = process.argv[3] ?? 'mixed';
const g = new Game(randomStage(seed));
g.startAttempt();
console.log(`seed ${seed}: ${g.layout.spots.length} spots, road ${g.layout.lanes.map((l) => Math.round(l.total)).join('/')}px, waves`, g.waves.map((w) => w.spawns.length).join(','));
const order: DefType[] = strategy === 'archers' ? ['archer'] : ['archer', 'icewizard', 'mage', 'archer'];
let k = 0;
const spend = () => {
  for (;;) {
    // prefer filling spots near the middle of the road, then upgrades
    const free = g.layout.spots.map((_, i) => i).filter((i) => !g.defenderAt(i));
    const type = order[k % order.length];
    if (free.length && g.gold >= DEFENDERS[type].cost) {
      const range = DEFENDERS[type].levels[0].range;
      const cover = (i: number) => g.layout.path.filter((p) => Math.hypot(p.x - g.layout.spots[i].x, (p.y - g.layout.spots[i].y) * 1.15) < range).length;
      free.sort((a, b) => cover(b) - cover(a));
      g.place(free[0], type); k++; continue;
    }
    const up = g.defenders.filter((d) => g.upgradeCost(d) !== null).sort((a, b) => a.level - b.level)[0];
    if (!free.length && up && g.gold >= g.upgradeCost(up)!) { g.upgrade(up.spot); continue; }
    break;
  }
};
while (g.phase === 'build' || g.phase === 'wave') {
  if (g.phase === 'build') { if (g.offer) g.choose(g.offer[0].id); spend(); g.startWave(); }
  g.update(50);
  if (g.phase === 'wave' && Math.random() < 0.01) spend();
}
console.log(`result: ${g.result!.won ? 'WON' : 'lost'} wave ${g.result!.wave} hp ${g.result!.hp} score ${g.result!.score}`);

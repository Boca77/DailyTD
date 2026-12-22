import type { Boon } from '../game/boons';
import type { Game, Snapshot } from '../game/game';

/** Small pixel mark per kind of card: sword, tower, coins. */
const MARK: Record<Boon['group'], [string, number, number, number, number][]> = {
  heroes: [['#c9ccc8', 6, 0, 2, 8], ['#8b8e90', 7, 1, 1, 7], ['#8c7146', 4, 8, 6, 1], ['#4a3526', 6, 9, 2, 3], ['#8c7146', 6, 12, 2, 1]],
  castle: [['#8a8478', 3, 1, 2, 3], ['#8a8478', 6, 1, 2, 3], ['#8a8478', 9, 1, 2, 3], ['#8a8478', 3, 3, 8, 10], ['#6a655c', 8, 4, 3, 9], ['#2c2a28', 6, 8, 2, 5]],
  gold: [['#8a5a24', 2, 10, 7, 3], ['#eec05a', 2, 9, 7, 2], ['#8a5a24', 5, 7, 7, 3], ['#eec05a', 5, 6, 7, 2], ['#8a5a24', 3, 4, 7, 3], ['#f4d684', 3, 3, 7, 2]],
};
const KIND: Record<Boon['group'], string> = { heroes: 'Heroes', castle: 'Castle', gold: 'Gold' };

/** The choice after each wave that was held. */
export function Reward({ game, snap }: { game: Game; snap: Snapshot }) {
  const names = [...new Set(snap.boons.map((b) => b.name))].map((n) => { const k = snap.boons.filter((b) => b.name === n).length; return k > 1 ? `${n} ×${k}` : n; });
  return (
    <div className="reward" onPointerDown={(e) => e.stopPropagation()}>
      <div className="reward-title">Wave {snap.wave} held. Choose one reward</div>
      <div className="reward-cards">
        {snap.offer!.map((b) => (
          <button key={b.id} className={`reward-card ${b.group}`} onClick={() => game.choose(b.id)}>
            <svg viewBox="0 0 14 14" width="42" height="42" shapeRendering="crispEdges" aria-hidden>
              {MARK[b.group].map(([fill, x, y, width, height], i) => <rect key={i} {...{ fill, x, y, width, height }} />)}
            </svg>
            <span className="reward-text">
              <span className="reward-kind">{KIND[b.group]}</span>
              <span className="reward-name">{b.name}</span>
              <span className="reward-blurb">{b.text}</span>
            </span>
          </button>
        ))}
      </div>
      {names.length > 0 && <div className="reward-have">You have: {names.join(', ')}</div>}
    </div>
  );
}

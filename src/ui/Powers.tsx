import type { Game, Snapshot } from '../game/game';
import { POWERS, POWER_IDS, RECHARGE, type PowerId } from '../game/powers';

type Bit = [fill: string, x: number, y: number, w: number, h: number];
/** Small pixel mark per power: falling arrows, a shield, a bell with frost. */
const MARK: Record<PowerId, Bit[]> = {
  rain: [2, 6, 10].flatMap((x, i): Bit[] => { const y = [2, 0, 4][i]; return [['#6a7076', x - 1, y, 1, 2], ['#6a7076', x + 1, y, 1, 2], ['#6b4526', x, y + 1, 1, 6], ['#4c5054', x - 1, y + 7, 3, 1], ['#6a7076', x, y + 7, 1, 2]]; }),
  guards: [['#4a3526', 2, 1, 10, 7], ['#4a3526', 3, 8, 8, 2], ['#4a3526', 4, 10, 6, 1], ['#4a3526', 5, 11, 4, 2], ['#9a9ea2', 3, 2, 4, 6], ['#7a7f84', 7, 2, 4, 6], ['#9a9ea2', 4, 8, 3, 2], ['#7a7f84', 7, 8, 3, 2], ['#7a7f84', 6, 10, 2, 2], ['#942d24', 6, 2, 2, 9], ['#942d24', 3, 4, 8, 2], ['#c8903a', 6, 4, 2, 2]],
  frost: [['#8a5a24', 6, 0, 2, 2], ['#c8903a', 5, 2, 4, 1], ['#c8903a', 4, 3, 6, 5], ['#8a5a24', 8, 3, 2, 5], ['#f4d684', 5, 3, 1, 4], ['#c8903a', 3, 8, 8, 1], ['#8a5a24', 2, 9, 10, 1], ['#4a3526', 6, 10, 2, 2], ['#9ce4f8', 0, 3, 1, 3], ['#9ce4f8', 13, 3, 1, 3], ['#d2f0fa', 1, 11, 2, 1], ['#d2f0fa', 11, 12, 2, 1]],
};
export function PowerMark({ id, size }: { id: PowerId; size: number }) {
  return (
    <svg viewBox="0 0 14 14" width={size} height={size} shapeRendering="crispEdges" aria-hidden>
      {MARK[id].map(([fill, x, y, width, height], i) => <rect key={i} {...{ fill, x, y, width, height }} />)}
    </svg>
  );
}

/** The choice before the first wave of a siege. */
export function PowerPick({ game }: { game: Game }) {
  return (
    <div className="reward" onPointerDown={(e) => e.stopPropagation()}>
      <div className="reward-title">Choose your power for this siege</div>
      <div className="reward-cards">
        {POWER_IDS.map((id) => (
          <button key={id} className="reward-card" onClick={() => game.pickPower(id)}>
            <PowerMark id={id} size={42} />
            <span className="reward-text">
              <span className="reward-name">{POWERS[id].name}</span>
              <span className="reward-blurb">{POWERS[id].text}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="reward-have">You can call on it once during a wave, and once more after every {RECHARGE.every} waves held</div>
    </div>
  );
}

/** Tap to use; if it is meant for a place, tap the road next. */
export function PowerButton({ game, snap }: { game: Game; snap: Snapshot }) {
  const id = snap.power;
  if (!id) return null;
  const { name, aim } = POWERS[id], aiming = snap.aiming === 'power';
  return (
    <button
      className={`oil power ${aiming ? 'aiming' : ''}`} disabled={!snap.charges} aria-pressed={aim ? aiming : undefined} title={name} aria-label={`${name}, ${snap.charges} left`}
      onClick={() => { if (aim) game.setAiming(aiming ? null : 'power'); else game.usePower(); }}
    >
      <PowerMark id={id} size={28} />
      <span>×{snap.charges}</span>
    </button>
  );
}

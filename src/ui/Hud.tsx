import type { Snapshot } from '../game/game';
import { KEEP_HP } from '../game/config';

type Props = { snap: Snapshot; triesLeft: number; siege: number };

export function Hud({ snap, triesLeft, siege }: Props) {
  const inGame = snap.phase !== 'ready';
  return (
    <div className="hud" onPointerDown={(e) => e.stopPropagation()}>
      <div className="panel">
        <span className="panel-label">Gold</span>
        <span className="panel-value gold">{snap.gold}</span>
      </div>
      <div className="hud-center">
        <div className="tries-banners" title={`${triesLeft} of 5 tries left`}>
          {Array.from({ length: 5 }, (_, i) => (
            <span key={i} className={`banner ${i < triesLeft ? 'up' : 'down'}`} />
          ))}
        </div>
        <span className="hud-sub">
          Siege #{siege}
          {inGame && <> · Wave {Math.min(snap.wave + 1, snap.waveCount)}/{snap.waveCount}</>}
        </span>
        {inGame && (
          <span className={`keep-hp ${snap.hp <= 5 ? 'low' : ''}`}>
            ♥ {snap.hp}/{KEEP_HP}
          </span>
        )}
      </div>
      <div className="panel right">
        <span className="panel-label">Score</span>
        <span className="panel-value score">{snap.score.toLocaleString()}</span>
      </div>
    </div>
  );
}

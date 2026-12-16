import { useEffect, useState } from 'react';
import type { Game, Snapshot } from '../game/game';
import { msUntilMidnight } from '../game/daily';

type Torch = { on: boolean; toggle: () => void };
type Props = {
  game: Game; snap: Snapshot; triesLeft: number; onStart: () => void;
  /** Free practice round (temporary) */
  onReplay: () => void;
  torch: Torch | null;
};

/** Small pixel torch: wooden handle, flame on top. Flame dims when off. */
function TorchButton({ on, toggle }: Torch) {
  return (
    <button
      className={`torch ${on ? 'on' : ''}`}
      onClick={toggle}
      aria-pressed={on}
      aria-label={on ? 'Put out the torch' : 'Light the torch'}
      title={on ? 'Torch on' : 'Torch off'}
    >
      <svg viewBox="0 0 8 14" width="16" height="28" shapeRendering="crispEdges" aria-hidden>
        <g className="flame">
          <rect x="3" y="0" width="2" height="1" />
          <rect x="2" y="1" width="4" height="2" />
          <rect x="1" y="3" width="6" height="2" />
        </g>
        <rect className="flame-core" x="3" y="2" width="2" height="3" />
        <rect x="1" y="5" width="6" height="2" fill="#7a84a0" />
        <rect x="3" y="7" width="2" height="7" fill="#9a643c" />
        <rect x="3" y="7" width="1" height="7" fill="#c88c58" />
      </svg>
    </button>
  );
}

function useCountdown(active: boolean): string {
  const [ms, setMs] = useState(msUntilMidnight());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setMs(msUntilMidnight()), 1000);
    return () => clearInterval(id);
  }, [active]);
  const s = Math.floor(ms / 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

export function BottomBar({ game, snap, triesLeft, onStart, onReplay, torch }: Props) {
  const done = triesLeft <= 0 && (snap.phase === 'ready' || snap.phase === 'won' || snap.phase === 'lost');
  const countdown = useCountdown(done);
  let content: React.ReactNode = null;

  if (done) {
    content = (
      <div className="bar-row">
        <div className="bar-note">New siege in {countdown}</div>
        {snap.phase === 'ready' && (
          <button className="action ghost" onClick={onReplay} title="Play again for practice. Does not use a try or change your best.">
            ↻ Replay
          </button>
        )}
      </div>
    );
  } else if (snap.phase === 'ready') {
    content = <button className="action" onClick={onStart}>Defend ▶</button>;
  } else if (snap.phase === 'build') {
    content = (
      <>
        {snap.wave === 0 && game.defenders.length === 0 && <div className="bar-hint">Tap a glowing spot to place a defender</div>}
        <div className="bar-row">
          <button className="action" onClick={() => { game.select(null); game.startWave(); }}>
            {snap.wave === 0 ? 'Start wave 1 ▶' : `Wave ${snap.wave + 1} ▶`}
          </button>
          {torch && <TorchButton {...torch} />}
        </div>
      </>
    );
  } else if (snap.phase === 'wave') {
    content = (
      <div className="bar-row">
        <div className="bar-status">
          <span className="panel-label">Wave {snap.wave + 1}</span>
          <span>{snap.enemiesLeft} left</span>
        </div>
        <button className="speed" onClick={() => game.setSpeed(snap.speed === 1 ? 2 : 1)}>
          {snap.speed === 1 ? '▶ 1x' : '▶▶ 2x'}
        </button>
        {torch && <TorchButton {...torch} />}
      </div>
    );
  }
  return (
    <div className="bottom-bar" onPointerDown={(e) => e.stopPropagation()}>
      {content}
    </div>
  );
}

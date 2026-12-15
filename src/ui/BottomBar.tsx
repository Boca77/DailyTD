import { useEffect, useState } from 'react';
import type { Game, Snapshot } from '../game/game';
import { msUntilMidnight } from '../game/daily';

type Props = { game: Game; snap: Snapshot; triesLeft: number; onStart: () => void };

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

export function BottomBar({ game, snap, triesLeft, onStart }: Props) {
  const done = triesLeft <= 0 && (snap.phase === 'ready' || snap.phase === 'won' || snap.phase === 'lost');
  const countdown = useCountdown(done);
  let content: React.ReactNode = null;

  if (done) {
    content = <div className="bar-note">New siege in {countdown}</div>;
  } else if (snap.phase === 'ready') {
    content = <button className="action" onClick={onStart}>Defend ▶</button>;
  } else if (snap.phase === 'build') {
    content = (
      <>
        {snap.wave === 0 && game.defenders.length === 0 && <div className="bar-hint">Tap a glowing spot to place a defender</div>}
        <button className="action" onClick={() => { game.select(null); game.startWave(); }}>
          {snap.wave === 0 ? 'Start wave 1 ▶' : `Wave ${snap.wave + 1} ▶`}
        </button>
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
      </div>
    );
  }
  return (
    <div className="bottom-bar" onPointerDown={(e) => e.stopPropagation()}>
      {content}
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import type { Game, Snapshot } from '../game/game';
import { msUntilMidnight, msUntilMonday } from '../game/daily';
import { POWERS } from '../game/powers';
import { PowerButton } from './Powers';
import { finishTip, tipFor } from './guide';
import { WavePreview } from './WavePreview';

type Torch = { on: boolean; toggle: () => void };
type Props = {
  game: Game; snap: Snapshot; triesLeft: number; onStart: (heroic?: boolean) => void;
  /** the day's siege is won, so the heroic one is open */
  heroicOpen: boolean;
  /** Free practice round (temporary) */
  onReplay: () => void;
  torch: Torch | null;
  /** the weekly challenge is on */
  week: boolean;
  /** the first siege is being explained */
  guiding: boolean;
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

/** Boiling oil: tap, then tap the road. Fills up again while a wave runs. */
function OilButton({ game, wait, aiming }: { game: Game; wait: number; aiming: boolean }) {
  return (
    <button
      className={`oil ${aiming ? 'aiming' : ''}`} disabled={wait > 0} aria-pressed={aiming}
      onClick={() => game.setAiming(aiming ? null : 'oil')} title="Boiling oil: pick a stretch of road to set on fire"
    >
      <svg viewBox="0 0 14 14" width="28" height="28" shapeRendering="crispEdges" aria-hidden>
        <g className="flame"><rect x="6" y="0" width="1" height="2" /><rect x="4" y="2" width="6" height="2" /><rect x="8" y="1" width="1" height="1" /></g>
        <rect className="flame-core" x="6" y="3" width="2" height="1" />
        <rect x="3" y="4" width="8" height="1" fill="#8a8f94" />
        <rect x="2" y="5" width="10" height="6" fill="#4c5054" /><rect x="3" y="11" width="8" height="1" fill="#33363a" />
        <rect x="3" y="6" width="2" height="3" fill="#7a7f84" /><rect x="3" y="12" width="2" height="1" fill="#33363a" /><rect x="9" y="12" width="2" height="1" fill="#33363a" />
      </svg>
      <span>{wait > 0 ? `${wait}s` : 'Oil'}</span>
    </button>
  );
}

/** A tip stays until its moment has passed or the player closes it. */
function Tip({ game }: { game: Game }) {
  const [, redraw] = useState(0), tip = tipFor(game), last = useRef<string | null>(null);
  const id = tip?.id ?? null;
  useEffect(() => {
    if (last.current && last.current !== id) finishTip(last.current);
    last.current = id;
  }, [id]);
  if (!tip) return null;
  return (
    <div className="tip">
      <span>{tip.text}</span>
      <button onClick={() => { finishTip(tip.id); redraw((n) => n + 1); }} aria-label="Close tip">✕</button>
    </div>
  );
}

function useCountdown(active: boolean, week: boolean): string {
  const until = week ? msUntilMonday : msUntilMidnight, [ms, setMs] = useState(until());
  useEffect(() => {
    if (!active) return;
    setMs(until());
    const id = setInterval(() => setMs(until()), 1000);
    return () => clearInterval(id);
  }, [active, until]);
  const s = Math.floor(ms / 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  if (s >= 86400) return `${Math.floor(s / 86400)} d ${Math.floor((s % 86400) / 3600)} h`;
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

export function BottomBar({ game, snap, triesLeft, onStart, onReplay, torch, heroicOpen, week, guiding }: Props) {
  const done = triesLeft <= 0 && (snap.phase === 'ready' || snap.phase === 'won' || snap.phase === 'lost');
  const countdown = useCountdown(done, week);
  let content: React.ReactNode = null;

  if (done) {
    content = (
      <div className="bar-row">
        <div className="bar-note">{week ? 'New challenge' : 'New siege'} in {countdown}</div>
        {snap.phase === 'ready' && (
          <button className="action ghost" onClick={onReplay} title="Play again for practice. Does not use a try or change your best.">
            ↻ Replay
          </button>
        )}
      </div>
    );
  } else if (snap.phase === 'ready') {
    content = (
      <div className="bar-row">
        <button className="action" onClick={() => onStart()}>Defend ▶</button>
        {heroicOpen && <button className="action heroic" onClick={() => onStart(true)}>Heroic ▶</button>}
      </div>
    );
  } else if (snap.phase === 'build' && (snap.power || snap.wave > 0 || guiding)) {
    content = (
      <>
        {!guiding && <WavePreview game={game} wave={snap.wave} version={snap.version} />}
        {!snap.offer && <div className="bar-row">
          <button className="action" onClick={() => { game.select(null); game.startWave(); }}>
            {snap.wave === 0 ? 'Start wave 1 ▶' : `Wave ${snap.wave + 1} ▶`}
          </button>
          {torch && <TorchButton {...torch} />}
        </div>}
      </>
    );
  } else if (snap.phase === 'wave') {
    content = (
      <>
      {snap.aiming && <div className="bar-hint">{snap.aiming === 'oil' ? 'Tap the road to pour the oil' : POWERS[snap.power!].hint}</div>}
      <div className="bar-row">
        <OilButton game={game} wait={snap.oilWait} aiming={snap.aiming === 'oil'} />
        <PowerButton game={game} snap={snap} />
        <div className="bar-status">
          <span className="panel-label">Wave {snap.wave + 1}</span>
          <span>{snap.enemiesLeft} left</span>
        </div>
        <button className="speed" onClick={() => game.setSpeed(snap.speed === 1 ? 2 : 1)}>
          {snap.speed === 1 ? '▶ 1x' : '▶▶ 2x'}
        </button>
        {torch && <TorchButton {...torch} />}
      </div>
      </>
    );
  }
  return (
    <div className="bottom-bar" onPointerDown={(e) => e.stopPropagation()}>
      {!guiding && <Tip game={game} />}
      {content}
    </div>
  );
}

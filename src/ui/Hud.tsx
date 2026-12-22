import type { Snapshot } from '../game/game';
import type { Stage } from '../game/stage';
import { BannerIcon, BookIcon } from './Icons';
import { ShuffleIcon } from './Shuffle';

type Props = { sound: { on: boolean; toggle: () => void }; snap: Snapshot; triesLeft: number; siege: number; stage: Stage; practice: boolean; /** the weekly challenge is on */ week: boolean; onShuffle: () => void; onOpen: (sheet: 'chronicle' | 'friends') => void };

export function Hud({ sound, snap, triesLeft, siege, stage, practice, week, onShuffle, onOpen }: Props) {
  const inGame = snap.phase !== 'ready', { twist } = stage;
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
          {practice ? 'Practice' : `${week ? 'Week' : snap.heroic ? 'Heroic' : 'Siege'} #${siege}`}
          {inGame && <> · Wave {Math.min(snap.wave + 1, snap.waveCount)}/{snap.waveCount}</>}
        </span>
        {inGame && <span className="hud-sub place">{stage.name}</span>}
        {inGame && twist.name && <span className="hud-sub twist" title={twist.text}>{twist.name}</span>}
        {inGame && (
          <span className={`keep-hp ${snap.hp <= Math.min(5, snap.hearts - 1) ? 'low' : ''}`}>
            ♥ {snap.hp}{snap.hp <= snap.hearts && `/${snap.hearts}`}
          </span>
        )}
      </div>
      <div className="hud-right">
        <div className="panel right">
          <span className="panel-label">Score</span>
          <span className="panel-value score">{snap.score.toLocaleString()}</span>
        </div>
        <button className="sound" onClick={sound.toggle} aria-pressed={sound.on} aria-label={sound.on ? 'Turn sound off' : 'Turn sound on'} title={sound.on ? 'Sound on' : 'Sound off'}>
          <svg viewBox="0 0 13 11" width="26" height="22" shapeRendering="crispEdges" aria-hidden>
            <path fill="currentColor" d="M1 4h2v3H1zM3 3h1v5H3zM4 2h1v7H4zM5 1h1v9H5z" />
            {sound.on ? <path fill="currentColor" d="M8 4h1v3H8zM10 2h1v1h1v5h-1v1h-1V8h1V3h-1z" /> : <path fill="#c8603c" d="M8 3h1v1H8zM9 4h1v1H9zM10 5h1v1h-1zM11 6h1v1h-1zM11 3h1v1h-1zM10 4h1v1h-1zM9 6h1v1H9zM8 7h1v1H8z" />}
          </svg>
        </button>
        {!inGame && <>
          <button className="sound" onClick={() => onOpen('chronicle')} aria-label="Chronicle: past days and badges" title="Past days and badges"><BookIcon /></button>
          <button className="sound" onClick={() => onOpen('friends')} aria-label="Friends" title="Friends"><BannerIcon /></button>
        </>}
        {inGame && (practice || snap.result) && <button className="sound" onClick={onShuffle} aria-label="Shuffle the stage" title="Shuffle the stage (free practice)"><ShuffleIcon /></button>}
      </div>
    </div>
  );
}

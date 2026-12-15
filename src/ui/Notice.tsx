import type { Daily } from '../game/daily';
import type { DayRecord } from '../game/storage';
import { loadStats } from '../game/storage';

type Props = { daily: Daily; record: DayRecord; triesLeft: number };

export function Notice({ daily, record, triesLeft }: Props) {
  const stats = loadStats();
  const date = new Date(daily.key + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  return (
    <div className="notice" onPointerDown={(e) => e.stopPropagation()}>
      <div className="notice-kicker">Siege #{daily.siege}</div>
      <div className="notice-date">{date}</div>
      <p className="notice-text">
        Goblins, orcs and cyclopes march on the keep. Hold out for 10 waves. A dragon comes last.
      </p>
      <div className="notice-stats">
        <div><span>{triesLeft}</span>tries left</div>
        <div><span>{record.best.toLocaleString()}</span>best today</div>
        <div><span>{stats.streak}</span>day streak</div>
      </div>
    </div>
  );
}

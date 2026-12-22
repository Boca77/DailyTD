import type { Daily } from '../game/daily';
import type { DayRecord } from '../game/storage';
import { loadStats } from '../game/storage';
import { HEROIC } from '../game/config';
import { HERALD, type Weather } from '../weather/weather';
import type { Twist } from '../game/twists';

type Props = { weather: Weather; twist: Twist; daily: Daily; record: DayRecord; triesLeft: number };

export function Notice({ weather, twist, daily, record, triesLeft }: Props) {
  const stats = loadStats();
  const date = new Date(daily.key + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  return (
    <div className="notice" onPointerDown={(e) => e.stopPropagation()}>
      <div className="notice-kicker">Siege #{daily.siege}</div>
      <div className="notice-date">{date}</div>
      {HERALD[weather] && <div className="notice-weather">{HERALD[weather]}</div>}
      <p className="notice-text">
        Goblins, orcs and cyclopes march on the keep. Hold out for 10 waves and pick a reward after each. A dragon comes last, and only archers and ice wizards can reach it.
      </p>
      {twist.name && <div className="notice-twist"><span>Today: {twist.name}</span>{twist.text}</div>}
      {record.attempts.some((a) => a.won) && <div className="notice-twist"><span>Heroic siege open</span>{HEROIC.waves} more waves with a second warlord and another dragon. Points count {HEROIC.score}×. Uses a try.</div>}
      <div className="notice-stats">
        <div><span>{triesLeft}</span>tries left</div>
        <div><span>{record.best.toLocaleString()}</span>best today</div>
        <div><span>{stats.streak}</span>day streak</div>
      </div>
    </div>
  );
}

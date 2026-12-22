import type { Daily } from '../game/daily';
import type { DayRecord } from '../game/storage';
import { streakNow } from '../game/storage';
import { HEROIC } from '../game/config';
import { HERALD, type Weather } from '../weather/weather';
import { FEATURES, SHAPES, type Stage } from '../game/stage';
import { ShuffleIcon } from './Shuffle';

type Props = { weather: Weather; stage: Stage; shuffled: number | null; /** a day gone by */ past: Daily | null; onShuffle: () => void; onToday: () => void; daily: Daily; record: DayRecord; triesLeft: number };

export function Notice({ weather, stage, shuffled, past, onShuffle, onToday, daily, record, triesLeft }: Props) {
  const away = shuffled !== null || past !== null, { twist } = stage, special = FEATURES[stage.feature];
  const date = new Date(daily.key + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  return (
    <div className="notice" onPointerDown={(e) => e.stopPropagation()}>
      <div className="notice-kicker">{shuffled === null ? `Siege #${daily.siege}` : 'Shuffled stage'}</div>
      <div className="notice-date">{shuffled !== null ? `No. ${shuffled} · free practice` : past ? `${date} · practice` : date}</div>
      <div className="notice-name">{stage.name}</div>
      {HERALD[weather] && <div className="notice-weather">{HERALD[weather]}</div>}
      <p className="notice-text">
        {SHAPES[stage.shape].text} Hold out for 10 waves. A dragon comes last, and only archers and ice wizards can reach it.
      </p>
      {(special.name || twist.name) && <div className="notice-twist">
        {special.name && <div><b>{special.name}</b>{special.text}</div>}
        {twist.name && <div><b>{twist.name}</b>{twist.text}</div>}
      </div>}
      {!away && record.attempts.some((a) => a.won) && <div className="notice-twist"><span>Heroic siege open</span>{HEROIC.waves} more waves with a second warlord and another dragon. Points count {HEROIC.score}×. Uses a try.</div>}
      {!away && <div className="notice-stats">
        <div><span>{triesLeft}</span>tries left</div>
        <div><span>{record.best.toLocaleString()}</span>best today</div>
        <div><span>{streakNow(daily.key)}</span>day streak</div>
      </div>}
      <div className="notice-shuffle">
        <button onClick={onShuffle} title="A random stage, as often as you like. Does not use a try."><ShuffleIcon /> Shuffle stage</button>
        {away && <button onClick={onToday}>Today's siege</button>}
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { BADGES } from '../game/badges';
import { KEEP_HP } from '../game/config';
import { LAUNCH_DATE, dailyOf, dayAfter, type Daily } from '../game/daily';
import { dailyStage } from '../game/stage';
import { loadBadges, loadStats, playedDays, streakNow } from '../game/storage';
import { BadgeMark } from './BadgeMark';
import { Sheet } from './Sheet';

const longDate = (key: string) => new Date(key + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'long', day: 'numeric' });

/** The days gone by and the badges won. */
export function Chronicle({ today, onPlay, onClose }: { today: Daily; onPlay: (day: Daily) => void; onClose: () => void }) {
  const days = useMemo(() => new Map(playedDays()), []), stats = loadStats(), badges = loadBadges();
  const [month, setMonth] = useState(today.key.slice(0, 7)), [day, setDay] = useState(today.key);
  const [y, m] = month.split('-').map(Number), first = new Date(y, m - 1, 1), blank = (first.getDay() + 6) % 7, count = new Date(y, m, 0).getDate();
  const turn = (n: number) => { const d = new Date(y, m - 1 + n, 1); setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); };
  const from = LAUNCH_DATE.slice(0, 7), to = today.key.slice(0, 7);
  const picked = dailyOf(day), record = days.get(day), best = record?.attempts.reduce((a, b) => (b.score > a.score ? b : a));
  const week = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(undefined, { weekday: 'narrow' }));
  return (
    <Sheet title="Chronicle" onClose={onClose}>
      <div className="notice-stats">
        <div><span>{stats.played}</span>days</div>
        <div><span>{stats.wins}</span>won</div>
        <div><span>{streakNow(today.key)}</span>in a row</div>
        <div><span>{stats.maxStreak}</span>longest</div>
      </div>
      <div className="cal-head">
        <button onClick={() => turn(-1)} disabled={month <= from} aria-label="Month before">◀</button>
        <span>{first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span>
        <button onClick={() => turn(1)} disabled={month >= to} aria-label="Next month">▶</button>
      </div>
      <div className="cal">
        {week.map((d, i) => <span key={i} className="cal-week">{d}</span>)}
        {Array.from({ length: blank }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const key = `${month}-${String(i + 1).padStart(2, '0')}`, rec = days.get(key), won = rec?.attempts.some((a) => a.won), heroic = rec?.attempts.some((a) => a.won && a.heroic);
          const state = heroic ? 'heroic' : won ? 'won' : rec ? 'fell' : '';
          return (
            <button key={key} className={`cal-day ${state} ${key === day ? 'picked' : ''} ${key === today.key ? 'today' : ''}`} disabled={key < LAUNCH_DATE || key > today.key} onClick={() => setDay(key)}
              aria-label={`${longDate(key)}${heroic ? ', heroic victory' : won ? ', victory' : rec ? ', fallen' : ''}`} aria-pressed={key === day}>
              {i + 1}
            </button>
          );
        })}
      </div>
      <div className="cal-key"><i className="won" /> won <i className="heroic" /> heroic <i className="fell" /> fell</div>
      <div className="cal-day-info">
        <b>#{picked.siege} {dailyStage(picked.siege, picked.seed).name}</b>
        <span>{best ? `${best.won ? `Held, ♥ ${best.hp}${best.hp <= KEEP_HP ? `/${KEEP_HP}` : ''}` : `Fell on wave ${best.wave}`} · best ${best.score.toLocaleString()}` : day === today.key ? 'Not finished yet' : 'Not played'}</span>
        {day !== today.key && <button className="action small" onClick={() => onPlay(picked)}>Play for practice</button>}
      </div>
      <div className="sheet-head">Badges {Object.keys(badges).length}/{BADGES.length}</div>
      <div className="badges">
        {BADGES.map((b) => (
          <div key={b.id} className={`badge ${badges[b.id] ? 'won' : ''}`} title={badges[b.id] ? `Won on ${longDate(badges[b.id])}` : undefined}>
            <BadgeMark id={b.id} won={!!badges[b.id]} />
            <b>{b.name}</b><span>{b.text}</span>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

/** What the next day brings. */
export function tomorrow(today: Daily): string {
  const next = dailyOf(dayAfter(today.key)), { name, twist } = dailyStage(next.siege, next.seed);
  return twist.name ? `${name}, ${twist.name.toLowerCase()}` : name;
}

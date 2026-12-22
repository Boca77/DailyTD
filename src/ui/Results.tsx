import { useState } from 'react';
import type { Result } from '../game/game';
import type { Daily } from '../game/daily';
import { streakNow, type DayRecord } from '../game/storage';
import type { Badge } from '../game/badges';
import { BadgeMark } from './BadgeMark';
import { tomorrow } from './Chronicle';
import { FriendsToday } from './Friends';
import { isWeek } from '../game/daily';
import type { Stage } from '../game/stage';
import { HEROIC, KEEP_HP, TRIES_PER_DAY, WAVE_COUNT } from '../game/config';

type Props = {
  result: Result; record: DayRecord; stage: Stage; /** the day's siege or the week's challenge */ daily: Daily; triesLeft: number;
  onRetry: (heroic?: boolean) => void;
  /** Free practice round that is not saved (temporary). */
  onReplay: () => void;
  practice: boolean;
  /** badges won with this siege */
  earned: Badge[];
  onOpen: (sheet: 'chronicle' | 'friends') => void;
  /** what was played instead of the day's siege */
  away: 'shuffled' | 'past' | null; onShuffle: () => void; onToday: () => void;
};

function shareText(daily: Daily, record: DayRecord, stage: Stage): string {
  const best = record.attempts.reduce((a, b) => (b.score > a.score ? b : a), record.attempts[0]);
  const bestTry = record.attempts.indexOf(best) + 1;
  const week = isWeek(daily.key), hearts = stage.twist.hearts ?? KEEP_HP;
  const waves = WAVE_COUNT + (best.heroic ? HEROIC.waves : 0);
  const row = Array.from({ length: waves }, (_, i) => {
    const w = i + 1;
    if (best.won || w < best.wave) return '🟩';
    if (w === best.wave) return '🟥';
    return '⬛';
  }).join('');
  return [
    week ? `Daily Keep weekly challenge #${daily.siege} 🏰 ${stage.twist.name}` : `Daily Keep #${daily.siege} 🏰${best.heroic ? ' Heroic' : ''}`,
    `Best: ${best.score.toLocaleString()} (try ${bestTry}/${TRIES_PER_DAY})`,
    row,
    best.won ? `❤️ ${best.hp}${best.hp <= hearts ? `/${hearts}` : ''}` : `Fell on wave ${best.wave}`,
    `${window.location.origin}${window.location.pathname}`,
  ].join('\n');
}

export function Results({ result, record, stage, daily, triesLeft, onRetry, onReplay, practice, earned, onOpen, away, onShuffle, onToday }: Props) {
  const [copied, setCopied] = useState(false);
  const week = isWeek(daily.key), streak = week ? 0 : streakNow(daily.key), heroicOpen = !away && !week && record.attempts.some((a) => a.won);
  const isBest = !practice && result.score >= record.best;
  const share = async () => {
    const text = shareText(daily, record, stage);
    try {
      if (navigator.share && /Mobi/i.test(navigator.userAgent)) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); }
    } catch { /* cancelled */ }
  };
  return (
    <div className={`results-backdrop ${result.won ? 'won' : 'lost'}`} onPointerDown={(e) => e.stopPropagation()}>
      <div className="scroll">
        <div className="scroll-title">{result.won ? (result.heroic ? 'Heroic victory!' : 'Victory!') : 'The keep has fallen'}</div>
        <div className="scroll-sub">
          {result.won ? `All ${result.wave} waves held` : `Overrun on wave ${result.wave}`} · {result.kills} foes defeated
        </div>
        <table className="scroll-table">
          <tbody>
            {result.breakdown.filter(([, v]) => v > 0).map(([k, v]) => (
              <tr key={k}><td>{k}</td><td>{v.toLocaleString()}</td></tr>
            ))}
            <tr className="total"><td>Score</td><td>{result.score.toLocaleString()}</td></tr>
          </tbody>
        </table>
        <div className="scroll-best">
          {practice ? 'Practice round · not counted' : isBest ? `★ New best ${week ? 'this week' : 'today'}` : `Best ${week ? 'this week' : 'today'}: ${record.best.toLocaleString()}`}
        </div>
        {!practice && <>
          {earned.length > 0 && <div className="earned">
            {earned.slice(0, 3).map((b) => <div key={b.id}><BadgeMark id={b.id} won size={40} /><span><b>{b.name}</b>{b.text}</span></div>)}
            {earned.length > 3 && <button className="text-button" onClick={() => onOpen('chronicle')}>and {earned.length - 3} more new badges</button>}
          </div>}
          {!week && <div className="results-streak">{streak > 1 ? `${streak} days in a row` : 'Come back tomorrow to start a streak'}<span>Tomorrow: {tomorrow(daily)}</span></div>}
          <FriendsToday key={result.score} today={daily.key} onOpen={() => onOpen('friends')} />
        </>}
        <div className="scroll-actions">
          {away ? <>
            {away === 'shuffled' && <button className="action" onClick={onShuffle}>Shuffle stage</button>}
            <button className="action ghost" onClick={onToday}>Today's siege</button>
          </> : triesLeft > 0 ? (
            <>
              {heroicOpen && (
                <>
                  <button className="action heroic" onClick={() => onRetry(true)}>Heroic siege ▶</button>
                  <div className="scroll-heroic">{HEROIC.waves} more waves, a second warlord, another dragon. Points count {HEROIC.score}×</div>
                </>
              )}
              <button className="action" onClick={() => onRetry()}>{heroicOpen ? 'Normal' : 'Try again'} ({triesLeft} left)</button>
            </>
          ) : (
            <div className="bar-note">No tries left {week ? 'this week' : 'today'}</div>
          )}
          <button className="action ghost" onClick={onReplay} title="Play again for practice. Does not use a try or change your best.">
            ↻ Replay
          </button>
          {week && <button className="action ghost" onClick={onToday}>Today's siege</button>}
          {!away && record.attempts.length > 0 && (
            <button className="action ghost" onClick={share}>{copied ? 'Copied!' : 'Share'}</button>
          )}
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import type { Result } from '../game/game';
import type { Daily } from '../game/daily';
import type { DayRecord } from '../game/storage';
import { HEROIC, KEEP_HP, TRIES_PER_DAY, WAVE_COUNT } from '../game/config';

type Props = {
  result: Result; record: DayRecord; daily: Daily; triesLeft: number;
  onRetry: (heroic?: boolean) => void;
  /** Free practice round that is not saved (temporary). */
  onReplay: () => void;
  practice: boolean;
  shuffled: boolean; onShuffle: () => void; onToday: () => void;
};

function shareText(daily: Daily, record: DayRecord): string {
  const best = record.attempts.reduce((a, b) => (b.score > a.score ? b : a), record.attempts[0]);
  const bestTry = record.attempts.indexOf(best) + 1;
  const waves = WAVE_COUNT + (best.heroic ? HEROIC.waves : 0);
  const row = Array.from({ length: waves }, (_, i) => {
    const w = i + 1;
    if (best.won || w < best.wave) return '🟩';
    if (w === best.wave) return '🟥';
    return '⬛';
  }).join('');
  return [
    `Daily Keep #${daily.siege} 🏰${best.heroic ? ' Heroic' : ''}`,
    `Best: ${best.score.toLocaleString()} (try ${bestTry}/${TRIES_PER_DAY})`,
    row,
    best.won ? `❤️ ${best.hp}${best.hp <= KEEP_HP ? `/${KEEP_HP}` : ''}` : `Fell on wave ${best.wave}`,
  ].join('\n');
}

export function Results({ result, record, daily, triesLeft, onRetry, onReplay, practice, shuffled, onShuffle, onToday }: Props) {
  const [copied, setCopied] = useState(false);
  const heroicOpen = !shuffled && record.attempts.some((a) => a.won);
  const isBest = !practice && result.score >= record.best;
  const share = async () => {
    const text = shareText(daily, record);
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
          {practice ? 'Practice round · not counted' : isBest ? '★ New best today' : `Best today: ${record.best.toLocaleString()}`}
        </div>
        <div className="scroll-actions">
          {shuffled ? <>
            <button className="action" onClick={onShuffle}>Shuffle stage</button>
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
            <div className="bar-note">No tries left today</div>
          )}
          <button className="action ghost" onClick={onReplay} title="Play again for practice. Does not use a try or change your best.">
            ↻ Replay
          </button>
          {!shuffled && record.attempts.length > 0 && (
            <button className="action ghost" onClick={share}>{copied ? 'Copied!' : 'Share'}</button>
          )}
        </div>
      </div>
    </div>
  );
}

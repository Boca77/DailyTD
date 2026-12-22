// Everything is saved in the browser; there is no server.
import { TRIES_PER_DAY } from './config';

export type Attempt = { score: number; won: boolean; wave: number; hp: number; heroic?: boolean };
export type DayRecord = { triesUsed: number; best: number; attempts: Attempt[] };
export type Stats = { played: number; wins: number; streak: number; maxStreak: number; lastDay: string | null };

const dayKey = (key: string) => `dailykeep:v1:day:${key}`;
const STATS = 'dailykeep:v1:stats';

function read<T>(k: string, fallback: T): T {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(k: string, v: unknown): void {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or disabled */ }
}

export function loadDay(key: string): DayRecord {
  return read<DayRecord>(dayKey(key), { triesUsed: 0, best: 0, attempts: [] });
}

/** Counts the try the moment it starts, so a refresh is not a free retry. */
export function beginAttempt(key: string): DayRecord {
  const rec = loadDay(key);
  rec.triesUsed = Math.min(TRIES_PER_DAY, rec.triesUsed + 1);
  write(dayKey(key), rec);
  return rec;
}

export function finishAttempt(key: string, a: Attempt): DayRecord {
  const rec = loadDay(key);
  rec.attempts.push(a);
  rec.best = Math.max(rec.best, a.score);
  write(dayKey(key), rec);

  const s = read<Stats>(STATS, { played: 0, wins: 0, streak: 0, maxStreak: 0, lastDay: null });
  if (s.lastDay !== key) {
    const y = new Date(key + 'T00:00:00');
    y.setDate(y.getDate() - 1);
    const yKey = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
    s.streak = s.lastDay === yKey ? s.streak + 1 : 1;
    s.maxStreak = Math.max(s.maxStreak, s.streak);
    s.played++;
    s.lastDay = key;
  }
  if (a.won && !rec.attempts.slice(0, -1).some((x) => x.won)) s.wins++;
  write(STATS, s);
  return rec;
}

export function loadStats(): Stats {
  return read<Stats>(STATS, { played: 0, wins: 0, streak: 0, maxStreak: 0, lastDay: null });
}

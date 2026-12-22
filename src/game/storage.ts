// Saved in the browser. Only a player who joins a group of friends sends scores anywhere (src/friends).
import { TRIES_PER_DAY } from './config';
import { dayAfter, isWeek } from './daily';

const dayBefore = (key: string) => dayAfter(key, -1);

export type Attempt = { score: number; won: boolean; wave: number; hp: number; heroic?: boolean };
export type DayRecord = { triesUsed: number; best: number; attempts: Attempt[] };
export type Stats = { played: number; wins: number; streak: number; maxStreak: number; lastDay: string | null };

/** Weekly challenges are kept apart from the days: they count for no streak. */
const dayKey = (key: string) => (isWeek(key) ? WEEK : DAY) + key;
const DAY = 'dailykeep:v1:day:', WEEK = 'dailykeep:v1:week:', STATS = 'dailykeep:v1:stats', BADGES = 'dailykeep:v1:badges';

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
  if (isWeek(key)) return rec;

  const s = read<Stats>(STATS, { played: 0, wins: 0, streak: 0, maxStreak: 0, lastDay: null });
  if (s.lastDay !== key) {
    s.streak = s.lastDay === dayBefore(key) ? s.streak + 1 : 1;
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

/** Days in a row up to now: 0 once a whole day was missed. */
export function streakNow(today: string): number {
  const s = loadStats();
  return s.lastDay === today || s.lastDay === dayBefore(today) ? s.streak : 0;
}

/** Every day with a finished siege, oldest first. */
export function playedDays(): [string, DayRecord][] {
  const keys: string[] = [];
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k?.startsWith(DAY)) keys.push(k.slice(DAY.length)); } } catch { /* storage disabled */ }
  return keys.sort().map((k): [string, DayRecord] => [k, loadDay(k)]).filter(([, d]) => d.attempts.length > 0);
}

/** Badge -> the day it was won. */
export const loadBadges = (): Record<string, string> => read<Record<string, string>>(BADGES, {});
export const saveBadges = (b: Record<string, string>): void => write(BADGES, b);

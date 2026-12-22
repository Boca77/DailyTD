// The daily siege: same date -> same seed -> same map and waves for everyone.
// Resets at the player's local midnight, like Wordle.

export const LAUNCH_DATE = '2026-12-15';

export function localDateKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** FNV-1a hash of the date key. */
export function seedFromKey(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function dayNumber(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

export function siegeNumber(key: string): number {
  return Math.max(1, dayNumber(key) - dayNumber(LAUNCH_DATE) + 1);
}

export function msUntilMidnight(now = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}

/** Time until the next Monday begins, when a new weekly challenge opens. */
export function msUntilMonday(now = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7 - ((now.getDay() + 6) % 7)).getTime() - now.getTime();
}

/** The date `n` days after another. */
export function dayAfter(key: string, n = 1): string {
  const [y, m, d] = key.split('-').map(Number);
  return localDateKey(new Date(y, m - 1, d + n));
}

/** The Monday of a day's week. */
export function mondayOf(key: string): string {
  const n = dayNumber(key);
  return new Date((n - ((n + 3) % 7)) * 86400000).toISOString().slice(0, 10); // day 0 was a Thursday
}
/** Under what name a weekly challenge is saved: w and its Monday. */
export const weekKey = (day: string): string => `w${mondayOf(day)}`;
export const WEEK_KEY = /^w\d{4}-\d\d-\d\d$/;
/** Number of a week's challenge, from 1. */
export const weekNumber = (key: string): number => Math.max(1, Math.round((dayNumber(key.slice(1)) - dayNumber(mondayOf(LAUNCH_DATE))) / 7) + 1);

export const isWeek = (key: string): boolean => WEEK_KEY.test(key);
/** A day's siege, or a week's challenge (then `siege` counts the weeks). */
export type Daily = { key: string; seed: number; siege: number };
export const dailyOf = (key: string): Daily => ({ key, seed: seedFromKey(key), siege: isWeek(key) ? weekNumber(key) : siegeNumber(key) });
/** The weekly challenge running on a day. */
export const weekOf = (day: string): Daily => dailyOf(weekKey(day));
export const today = (): Daily => dailyOf(localDateKey());

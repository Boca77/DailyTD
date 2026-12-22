// Badges for things done in a daily siege. Won once, kept in the browser with the day.
import type { Result } from './game';
import { TRIES_PER_DAY } from './config';
import { isWeek, siegeNumber, seedFromKey } from './daily';
import { dailyStage } from './stage';
import { loadBadges, loadStats, playedDays, saveBadges, type DayRecord } from './storage';

export type Badge = { id: string; name: string; text: string };
type Moment = { r: Result; record: DayRecord; streak: number };
/** `week`: only for the weekly challenge, or for both kinds of siege. */
type Rule = Badge & { week?: 'only' | 'too'; won: (m: Moment) => boolean };

const RULES: Rule[] = [
  { id: 'watch', name: 'First watch', text: 'Finish a daily siege', won: () => true },
  { id: 'held', name: 'The gate held', text: 'Win a daily siege', won: ({ r }) => r.won },
  { id: 'atonce', name: 'At first light', text: 'Win on the first try of the day', won: ({ r, record }) => r.won && record.triesUsed === 1 },
  { id: 'lastchance', name: 'Last chance', text: 'Win on the last try of the day', won: ({ r, record }) => r.won && record.triesUsed === TRIES_PER_DAY },
  { id: 'thread', name: 'By a thread', text: 'Win with three hearts or fewer', won: ({ r }) => r.won && r.hp <= 3 },
  { id: 'scratch', name: 'Not a scratch', text: 'Win without losing a heart', won: ({ r }) => r.won && r.feats.flawless },
  { id: 'cold', name: 'Cold cauldron', text: 'Win without the oil', won: ({ r }) => r.won && !r.feats.oil },
  { id: 'proud', name: 'Too proud to ask', text: 'Win without using your power', won: ({ r }) => r.won && !r.feats.power },
  { id: 'few', name: 'A handful', text: 'Win with no more than seven heroes', won: ({ r }) => r.won && r.feats.heroes <= 7 },
  { id: 'coffers', name: 'Full coffers', text: 'Win with 500 gold left', won: ({ r }) => r.won && r.feats.gold >= 500 },
  { id: 'heroic', name: 'Song of heroes', text: 'Win a heroic siege', won: ({ r }) => r.won && r.heroic },
  { id: 'masters', name: 'School of masters', text: 'Win with three masters on the field', week: 'too', won: ({ r }) => r.won && r.feats.masters >= 3 },
  { id: 'weekly', name: 'Against all rules', text: 'Win a weekly challenge', week: 'only', won: ({ r }) => r.won },
  { id: 'seasons', name: 'All four seasons', text: 'Win in spring, summer, autumn and winter', won: ({ r }) => r.won && new Set(playedDays().filter(([, d]) => d.attempts.some((a) => a.won)).map(([key]) => dailyStage(siegeNumber(key), seedFromKey(key)).season)).size === 4 },
  { id: 'days3', name: 'Night watch', text: 'Play three days in a row', won: ({ streak }) => streak >= 3 },
  { id: 'days7', name: 'Week of steel', text: 'Play seven days in a row', won: ({ streak }) => streak >= 7 },
  { id: 'days30', name: 'Sworn to the keep', text: 'Play thirty days in a row', won: ({ streak }) => streak >= 30 },
];
export const BADGES: readonly Badge[] = RULES;

/** Gives out what this siege has earned; returns only the new ones. Call after the siege is saved. */
export function award(day: string, r: Result, record: DayRecord): Badge[] {
  const have = loadBadges(), streak = loadStats().streak, week = isWeek(day), fresh = RULES.filter((b) => !have[b.id] && (week ? b.week : b.week !== 'only') && b.won({ r, record, streak }));
  if (fresh.length) saveBadges({ ...have, ...Object.fromEntries(fresh.map((b) => [b.id, week ? day.slice(1) : day])) });
  return fresh;
}

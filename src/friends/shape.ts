// What the game and the board on the server say to each other.
export const NAME_MAX = 16;
/** Letters and digits that cannot be mistaken for one another. */
export const CODE_SIGNS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE = new RegExp(`^[${CODE_SIGNS}]{6}$`);
export type Entry = { name: string; score: number; wave: number; won: boolean; hp: number; heroic: boolean };
/** `days`: dates, and the weekly challenges under their weekKey. */
export type BoardView = { days: Record<string, Record<string, Entry>>; members: { id: string; name: string }[] };

// Short tips for a first siege. Each belongs to a moment, is shown once, and is then remembered.
import { DEFENDERS, WAVE_COUNT } from '../game/config';
import type { Game } from '../game/game';

const KEY = 'dailykeep:v1:tips';
export type Tip = { id: string; text: string };
type Rule = Tip & { when: (g: Game) => boolean };

const has = (g: Game, f: (type: keyof typeof DEFENDERS) => boolean) => g.defenders.some((d) => f(d.type));
/** In order of importance; the first that fits is shown. */
const TIPS: Rule[] = [
  { id: 'place', text: 'Tap a glowing spot to place a hero', when: (g) => g.phase === 'build' && g.wave === 0 && !!g.power && !g.defenders.length },
  { id: 'high', text: 'Two gold chevrons mark high ground. Heroes there reach farther', when: (g) => g.phase === 'build' && g.wave === 0 && g.defenders.length > 0 },
  { id: 'roads', text: 'Red arrows show which road the next wave takes', when: (g) => g.phase === 'build' && g.defenders.length > 0 && !!g.roadsOf(g.wave) },
  { id: 'oil', text: 'When a crowd comes: tap Oil, then tap the road', when: (g) => g.phase === 'wave' && g.oilCd <= 0 && !g.aiming },
  { id: 'power', text: 'In real trouble? Your power sits next to the oil. Save it for a wave you cannot hold', when: (g) => g.phase === 'wave' && g.wave >= 2 && g.powerReady && !g.aiming },
  { id: 'train', text: 'Tap a hero to train them. The third level is a choice of two, and each choice has a mastery', when: (g) => g.phase === 'build' && g.wave === 1 },
  { id: 'mark', text: 'Tap an enemy, and every hero in reach aims at it first', when: (g) => g.phase === 'wave' && g.wave >= 3 && !g.focus && !g.aiming && g.enemies.length > 2 },
  { id: 'master', text: 'Masteries are open: tap a fully trained hero', when: (g) => g.phase === 'build' && g.masteryOpen && g.gold >= 140 && g.defenders.some((d) => d.level === 2) },
  { id: 'knight', text: 'A knight holds enemies on the road, so the others get more time to shoot', when: (g) => g.phase === 'build' && g.wave === 2 && !has(g, (t) => t === 'knight') },
  { id: 'mage', text: 'Armoured orcs are coming. You need a mage to break their plate', when: (g) => g.phase === 'build' && (g.wave === 3 || g.wave === 4) && !has(g, (t) => t === 'mage') },
  { id: 'dragon', text: `The dragon comes in wave ${WAVE_COUNT} and flies straight to the castle. Train archers and ice wizards`, when: (g) => g.phase === 'build' && g.wave >= 6 && g.wave < WAVE_COUNT },
];

function seen(): string[] {
  try { const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? (v as string[]) : []; } catch { return []; }
}
let done = seen();

/** The tip for this moment, if there is one the player has not had yet. */
export function tipFor(g: Game): Tip | null {
  return g.offer ? null : TIPS.find((t) => !done.includes(t.id) && t.when(g)) ?? null;
}
export function finishTip(id: string): void {
  if (done.includes(id)) return;
  done = [...done, id];
  try { localStorage.setItem(KEY, JSON.stringify(done)); } catch { /* storage full or disabled */ }
}

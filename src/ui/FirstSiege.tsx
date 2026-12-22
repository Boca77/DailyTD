// The first siege of a new player, hand in hand: where to put the first two heroes, when to pour
// the oil. Each step waits for the player and points at the thing to tap. The battle stands
// still while the oil is explained. After the first wave the small tips (guide.ts) take over.
import { useEffect, useRef, useState } from 'react';
import { DEFENDERS } from '../game/config';
import type { Game, Snapshot } from '../game/game';
import type { KingdomScene } from '../render/kingdomScene';
import { playedDays } from '../game/storage';

const KEY = 'dailykeep:v1:guide';
type Pt = { x: number; y: number };

/** Whether this player has never finished a siege nor been guided. */
export function isNew(): boolean {
  try { return !localStorage.getItem(KEY) && !localStorage.getItem('dailykeep:v1:tips') && !playedDays().length; } catch { return false; }
}
export function guided(): void {
  try { localStorage.setItem(KEY, 'done'); } catch { /* storage full or disabled */ }
}

/** The two spots that see most of the road the first wave takes, not side by side. */
function bestSpots(g: Game): number[] {
  const lanes = g.layout.lanes.filter((_, k) => g.roadsOf(0)?.includes(k) ?? true), reach = DEFENDERS.archer.levels[0].range;
  const seen = g.layout.spots.map((s, i) => ({ i, s, n: lanes.reduce((a, l) => a + l.path.filter((p) => Math.hypot(p.x - s.x, p.y - s.y) < reach).length, 0) })).sort((a, b) => b.n - a.n);
  const second = seen.find((q) => q.i !== seen[0].i && Math.hypot(q.s.x - seen[0].s.x, q.s.y - seen[0].s.y) > 50) ?? seen[1];
  return [seen[0].i, second.i];
}
/** Middle of the thickest crowd on the road, once there is one. */
function crowd(g: Game): Pt | null {
  let best: Pt | null = null, most = 1;
  for (const e of g.enemies) {
    if (e.s < 120) continue;
    const n = g.enemies.filter((q) => Math.hypot(q.x - e.x, q.y - e.y) < g.oilRadius).length;
    if (n > most && (n > 2 || e.s > 240)) { most = n; best = { x: e.x, y: e.y }; }
  }
  return best;
}
const middleOf = (css: string): Pt | null => {
  const r = document.querySelector(css)?.getBoundingClientRect();
  return r ? { x: r.left + r.width / 2, y: r.top } : null;
};

type Step = { text: string; /** what to tap */ at: (() => Pt | null) | null; still?: boolean };

export function FirstSiege({ game, snap, scene, onDone }: { game: Game; snap: Snapshot; scene: KingdomScene | null; onDone: () => void }) {
  const [, tick] = useState(0), arrow = useRef<HTMLDivElement>(null), aim = useRef<Pt | null>(null);
  const [spots] = useState(() => bestSpots(game)), [poured, setPoured] = useState(false);
  // crowds and menus come and go without a new snapshot
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 200); return () => clearInterval(id); }, []);
  useEffect(() => { if (snap.oilWait > 0) setPoured(true); }, [snap.oilWait]);
  useEffect(() => { if (snap.wave > 0) onDone(); }, [snap.wave, onDone]);

  const heroes = game.defenders.length, cheap = Math.min(...(Object.keys(DEFENDERS) as (keyof typeof DEFENDERS)[]).filter((t) => game.allows(t)).map((t) => game.heroCost(t)));
  let step: Step | null = null;
  if (snap.phase === 'build') {
    const spot = heroes ? spots.find((i) => !game.defenderAt(i)) : spots[0], more = heroes < 2 && snap.gold >= cheap && spot !== undefined;
    if (snap.selectedSpot !== null && !game.defenderAt(snap.selectedSpot)) step = { text: heroes ? 'Pick a second hero. An ice wizard slows enemies, so the first one gets more shots.' : 'Take the archer: quick shots, and later they can hit dragons.', at: () => middleOf('.build-menu .menu-row:not(:disabled)') };
    else if (more) step = { text: heroes ? 'You have gold for one more. Tap the next circle.' : 'Goblins will come down this road to your castle. Tap the circle to place your first hero.', at: () => { const p = scene?.spotToClient(spot!); return p ? { x: p.x, y: p.y - 12 } : null; } };
    else step = { text: 'Well placed. Heroes fight on their own. Start the first wave!', at: () => middleOf('.bottom-bar .action') };
  } else if (snap.phase === 'wave' && !poured) {
    const c = aim.current ?? crowd(game);
    if (c) aim.current ??= c;
    if (snap.aiming === 'oil') step = { text: 'Now tap the road, right where they are.', at: () => (c && scene ? scene.toClient(c) : null), still: true };
    else if (c) step = { text: 'Here they come together. Tap Oil!', at: () => middleOf('.oil:not(.power)'), still: true };
    else step = { text: 'Your heroes shoot at whoever comes near. Wait for a crowd…', at: null };
  } else if (snap.phase === 'wave') step = { text: snap.hp < snap.hearts ? 'Every enemy that gets through costs hearts. At zero the keep falls.' : 'That burns! The oil heats up again. You can also tap an enemy: everyone aims there first.', at: null };

  const still = !!step?.still;
  useEffect(() => { game.paused = still; return () => { game.paused = false; }; }, [game, still]);
  const at = useRef<Step['at']>(null);
  at.current = step?.at ?? null;
  useEffect(() => {
    let raf = 0;
    const follow = () => {
      raf = requestAnimationFrame(follow);
      const p = at.current?.() ?? null, el = arrow.current;
      if (!el) return;
      el.style.visibility = p ? 'visible' : 'hidden';
      if (p) el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
    };
    follow();
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <>
      <div ref={arrow} className="guide-arrow" aria-hidden>
        <svg viewBox="0 0 13 16" width="39" height="48" shapeRendering="crispEdges">
          <path fill="#24120f" d="M4 0h5v7h4v2h-1v1h-1v1h-1v1h-1v1H8v1H7v1H6v-1H5v-1H4v-1H3v-1H2v-1H1V9H0V7h4z" />
          <path fill="#d2492e" d="M5 1h3v7h3v1h-1v1H9v1H8v1H7v1H6v-1H5v-1H4v-1H3V9H2V8h3z" />
          <path fill="#f0a070" d="M5 1h1v7H5z" />
        </svg>
      </div>
      {step && (
        <div className="guide" role="status" onPointerDown={(e) => e.stopPropagation()}>
          <span>{step.text}</span>
          <button onClick={onDone}>Skip</button>
        </div>
      )}
    </>
  );
}

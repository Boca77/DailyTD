// A quiet tune for a lute and a low flute, in a minstrel's 6/8. Written from the day's seed, so
// every siege has its own. Drums join while enemies are on the road.
import { rng } from '../art/pixel';
import type { Synth } from './synth';

/** D dorian over two octaves, in half steps from D3. */
const SCALE = [0, 2, 3, 5, 7, 9, 10, 12, 14, 15, 17, 19, 21, 22, 24];
const hz = (step: number) => 146.83 * 2 ** (SCALE[Math.max(0, Math.min(SCALE.length - 1, step))] / 12);
/** Root of the chord in each bar, as a step of the scale. */
const ROUNDS = [[0, 6, 3, 4], [0, 3, 6, 0], [0, 2, 6, 4], [0, 4, 3, 0]];
const PULSES = 6, BARS = 16;

type Note = { step: number; long: number } | null;

export class Music {
  private readonly bars: { root: number; tune: Note[] }[] = [];
  private readonly beat: number;
  private pulse = 0;
  private next = 0;
  fighting = false;

  constructor(private readonly synth: Synth, seed: number) {
    const r = rng(seed ^ 0x6d757369), a = ROUNDS[Math.floor(r() * ROUNDS.length)], b = ROUNDS[Math.floor(r() * ROUNDS.length)];
    this.beat = 0.29 + r() * 0.05;
    const phrase = (roots: number[]): { root: number; tune: Note[] }[] => {
      let at = 7 + Math.floor(r() * 3);
      return roots.map((root, bar) => {
        const tune: Note[] = Array(PULSES).fill(null);
        for (let p = 0; p < PULSES;) {
          const long = bar === 3 && p === 0 ? 6 : [1, 2, 2, 3][Math.floor(r() * 4)];
          if (p === 0) at = nearest(root, at); // strong beats sit on the chord
          else at += Math.floor(r() * 3) - 1;
          at = Math.max(5, Math.min(13, at));
          if (p === 0 || r() < 0.8) tune[p] = { step: at, long: Math.min(long, PULSES - p) };
          p += long;
        }
        return { root, tune };
      });
    };
    const first = phrase(a), rest = a.map((root) => ({ root, tune: Array<Note>(PULSES).fill(null) }));
    this.bars = [...first, ...rest, ...first.slice(0, 2), ...phrase(b).slice(2), ...rest];
  }

  /** Writes ahead up to time `until`. Call it often. */
  fill(now: number, until: number): void {
    if (this.next < now) this.next = now + 0.05;
    while (this.next < until) {
      const p = this.pulse % PULSES, bar = this.bars[Math.floor(this.pulse / PULSES) % BARS], t = this.next, s = this.synth;
      // the lute walks up and down the chord
      const walk = [0, 2, 4, 7, 4, 2][p], f = hz((bar.root % 7) + walk);
      s.tone(t, -0.2, { f, dur: 0.85, vol: p % 3 === 0 ? 0.05 : 0.032, dull: 1700 });
      s.tone(t, -0.2, { f: f * 2, dur: 0.22, vol: 0.01, type: 'sine' });
      if (p === 0) s.tone(t, 0, { f: hz(bar.root % 7) / 2, dur: 1.5, vol: 0.055, type: 'sine', attack: 0.02 });
      const n = bar.tune[p];
      if (n) for (const [k, v] of [[1, 0.034], [2.003, 0.007]]) s.tone(t, 0.2, { f: hz(n.step) * k, dur: n.long * this.beat * 1.15, vol: v, type: 'sine', attack: 0.06 });
      if (this.fighting && (p === 0 || p === 3 || p === 5)) {
        s.tone(t, 0, { f: p === 0 ? 92 : 120, to: 52, dur: 0.2, vol: p === 0 ? 0.13 : 0.06, type: 'sine' });
        s.hiss(t, 0, { from: 420, to: 200, dur: 0.07, vol: p === 0 ? 0.045 : 0.025 });
      }
      this.pulse++;
      this.next += this.beat * (this.fighting ? 0.86 : 1);
    }
  }
}

/** The tone of the chord on `root` that lies closest to `from`. */
function nearest(root: number, from: number): number {
  let best = from, d = 99;
  for (const k of [0, 2, 4, 7, 9, 11]) { const q = (root % 7) + k; if (q >= 5 && Math.abs(q - from) < d) { d = Math.abs(q - from); best = q; } }
  return best;
}

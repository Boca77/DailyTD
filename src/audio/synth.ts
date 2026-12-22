// Every sound is made here from plain waves and noise; there are no sound files.
// Dull, woody and close: worn leather and iron, not arcade beeps.

type Tone = { f: number; to?: number; dur: number; vol: number; type?: OscillatorType; at?: number; attack?: number; /** cuts the top off */ dull?: number };
type Hiss = { from: number; to?: number; dur: number; vol: number; q?: number; type?: BiquadFilterType; at?: number; attack?: number };

export class Synth {
  private readonly noise: AudioBuffer;
  constructor(readonly ctx: BaseAudioContext, private readonly out: AudioNode) {
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  /** Volume that rises quickly and dies away. */
  private fade(t: number, dur: number, vol: number, attack: number, pan: number): GainNode {
    const g = this.ctx.createGain(), p = this.ctx.createStereoPanner();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.01, dur));
    p.pan.value = pan;
    g.connect(p).connect(this.out);
    return g;
  }

  tone(t0: number, pan: number, o: Tone): void {
    const t = t0 + (o.at ?? 0), osc = this.ctx.createOscillator();
    osc.type = o.type ?? 'triangle';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    let node: AudioNode = osc;
    if (o.dull) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.dull; node = osc.connect(f); }
    node.connect(this.fade(t, o.dur, o.vol, o.attack ?? 0.004, pan));
    osc.start(t); osc.stop(t + o.dur + 0.05);
  }

  hiss(t0: number, pan: number, o: Hiss): void {
    const t = t0 + (o.at ?? 0), src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter();
    src.buffer = this.noise; src.loop = true;
    f.type = o.type ?? 'bandpass'; f.Q.value = o.q ?? 1;
    f.frequency.setValueAtTime(o.from, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    src.connect(f).connect(this.fade(t, o.dur, o.vol, o.attack ?? 0.004, pan));
    src.start(t, Math.random() * 1.5); src.stop(t + o.dur + 0.05);
  }

  /** Struck metal: a few tones that do not fit together. */
  metal(t: number, pan: number, f: number, dur: number, vol: number): void {
    [1, 1.52, 2.27, 3.41].forEach((k, i) => this.tone(t, pan, { f: f * k, dur: dur / (1 + i * 0.45), vol: vol / (1 + i * 0.7), type: 'sine' }));
    this.hiss(t, pan, { from: 5200, dur: 0.03, vol: vol * 0.8, q: 0.7 });
  }

  /** War horn: a held brassy note that swells. */
  horn(t: number, f: number, dur: number, vol: number): void {
    for (const [k, v] of [[1, 1], [1.004, 0.7], [2, 0.25]]) this.tone(t, 0, { f: f * k * 0.97, to: f * k, dur, vol: vol * v, type: 'sawtooth', attack: dur * 0.3, dull: 900 });
  }

  /** Endless noise for rain and wind; returns its volume. */
  bed(freq: number, q: number, type: BiquadFilterType): GainNode {
    const src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    src.buffer = this.noise; src.loop = true;
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.value = 0;
    src.connect(f).connect(g).connect(this.out);
    src.start();
    return g;
  }
}

const vary = (f: number, by = 0.07) => f * (1 + (Math.random() * 2 - 1) * by);

/** `gap`: least time between two of the same sound in ms, so a crowd never turns into a roar. */
export const SOUNDS = {
  arrow: { gap: 70, play: (s, t, p) => { s.tone(t, p, { f: vary(210), to: 120, dur: 0.09, vol: 0.13 }); s.hiss(t, p, { from: 2600, to: 900, dur: 0.12, vol: 0.09, at: 0.01 }); } },
  magicBolt: { gap: 90, play: (s, t, p) => { s.tone(t, p, { f: vary(190), to: 430, dur: 0.26, vol: 0.1, type: 'sine' }); s.tone(t, p, { f: vary(286), to: 640, dur: 0.22, vol: 0.05, type: 'sine' }); s.hiss(t, p, { from: 500, to: 1500, dur: 0.24, vol: 0.06, q: 2, attack: 0.05 }); } },
  iceShard: { gap: 90, play: (s, t, p) => { for (const k of [0, 1, 2]) s.tone(t, p, { f: vary(1500 + k * 520), dur: 0.16, vol: 0.035, type: 'sine', at: k * 0.028 }); s.hiss(t, p, { from: 6000, to: 3000, dur: 0.12, vol: 0.035 }); } },
  fireball: { gap: 200, play: (s, t, p) => { s.hiss(t, p, { from: 300, to: 900, dur: 0.6, vol: 0.32, q: 0.7, attack: 0.1 }); s.tone(t, p, { f: 95, to: 55, dur: 0.5, vol: 0.2, type: 'sawtooth', dull: 400 }); } },
  pot: { gap: 200, play: (s, t, p) => s.hiss(t, p, { from: 500, to: 1300, dur: 0.55, vol: 0.16, q: 1.4, attack: 0.2 }) },
  hit: { gap: 60, play: (s, t, p) => { s.hiss(t, p, { from: vary(700), to: 260, dur: 0.07, vol: 0.13 }); s.tone(t, p, { f: vary(150), to: 80, dur: 0.07, vol: 0.09 }); } },
  blast: { gap: 100, play: (s, t, p) => { s.tone(t, p, { f: vary(170), to: 60, dur: 0.24, vol: 0.17, type: 'sine' }); s.hiss(t, p, { from: 1200, to: 300, dur: 0.2, vol: 0.1 }); } },
  blow: { gap: 90, play: (s, t, p) => { s.metal(t, p, vary(880, 0.12), 0.14, 0.06); s.hiss(t, p, { from: 900, to: 300, dur: 0.08, vol: 0.13 }); } },
  clang: { gap: 90, play: (s, t, p) => s.metal(t, p, vary(1350, 0.1), 0.2, 0.05) },
  break: { gap: 120, play: (s, t, p) => { s.metal(t, p, vary(420), 0.36, 0.13); s.hiss(t, p, { from: 2400, to: 500, dur: 0.24, vol: 0.15 }); } },
  death: { gap: 80, play: (s, t, p) => { s.tone(t, p, { f: vary(165, 0.15), to: 70, dur: 0.2, vol: 0.12, type: 'sawtooth', dull: 700 }); s.hiss(t, p, { from: 420, to: 160, dur: 0.18, vol: 0.13 }); } },
  bigDeath: { gap: 200, play: (s, t, p) => { s.tone(t, p, { f: 110, to: 38, dur: 0.7, vol: 0.3, type: 'sawtooth', dull: 420 }); s.hiss(t, p, { from: 260, to: 90, dur: 0.5, vol: 0.4, at: 0.25 }); } },
  coin: { gap: 110, play: (s, t, p) => { s.tone(t, p, { f: vary(1900, 0.03), dur: 0.07, vol: 0.022, type: 'sine' }); s.tone(t, p, { f: vary(2530, 0.03), dur: 0.11, vol: 0.02, type: 'sine', at: 0.045 }); } },
  heal: { gap: 700, play: (s, t, p) => { for (const [f, at] of [[196, 0], [233, 0.12], [294, 0.24]]) s.tone(t, p, { f, dur: 0.7, vol: 0.045, type: 'sine', at, attack: 0.08 }); s.hiss(t, p, { from: 1400, to: 700, dur: 0.6, vol: 0.05, attack: 0.15 }); } },
  steal: { gap: 200, play: (s, t, p) => { for (let k = 0; k < 6; k++) s.tone(t, p, { f: vary(1700, 0.2), dur: 0.08, vol: 0.03, type: 'sine', at: k * 0.05 }); s.tone(t, p, { f: 240, to: 120, dur: 0.3, vol: 0.14, at: 0.12 }); } },
  smash: { gap: 200, play: (s, t, p) => { s.tone(t, p, { f: 90, to: 34, dur: 0.4, vol: 0.4, type: 'sine' }); s.hiss(t, p, { from: 500, to: 120, dur: 0.34, vol: 0.3 }); } },
  oil: { gap: 300, play: (s, t, p) => { s.hiss(t, p, { from: 300, to: 1800, dur: 0.9, vol: 0.34, q: 0.6, attack: 0.05 }); for (let k = 0; k < 14; k++) s.hiss(t, p, { from: 2000 + Math.random() * 2500, dur: 0.025, vol: 0.1, at: 0.3 + Math.random() * 2.4 }); } },
  keep: { gap: 250, play: (s, t) => { s.tone(t, 0, { f: 78, to: 40, dur: 0.5, vol: 0.4, type: 'sine' }); s.hiss(t, 0, { from: 700, to: 200, dur: 0.3, vol: 0.24 }); s.metal(t, 0, 294, 1.3, 0.09); } },
  guard: { gap: 200, play: (s, t, p) => s.metal(t, p, 620, 0.5, 0.12) },
  fall: { gap: 200, play: (s, t, p) => { s.metal(t, p, 330, 0.4, 0.1); s.tone(t, p, { f: 120, to: 60, dur: 0.24, vol: 0.18 }); } },
  place: { gap: 60, play: (s, t) => { s.tone(t, 0, { f: 190, to: 110, dur: 0.1, vol: 0.2 }); s.hiss(t, 0, { from: 900, to: 400, dur: 0.08, vol: 0.12, at: 0.03 }); } },
  train: { gap: 60, play: (s, t) => { s.metal(t, 0, 740, 0.35, 0.09); s.metal(t + 0.17, 0, 880, 0.5, 0.09); } },
  sell: { gap: 60, play: (s, t) => s.tone(t, 0, { f: 180, to: 95, dur: 0.18, vol: 0.18 }) },
  card: { gap: 60, play: (s, t) => { s.hiss(t, 0, { from: 1800, to: 3600, dur: 0.12, vol: 0.09 }); [294, 440, 587].forEach((f, k) => s.tone(t, 0, { f, dur: 0.5, vol: 0.08, at: 0.05 + k * 0.08 })); } },
  start: { gap: 500, play: (s, t) => { s.horn(t, 147, 0.7, 0.13); s.horn(t + 0.55, 220, 1.1, 0.13); } },
  held: { gap: 500, play: (s, t) => [[294, 0], [370, 0.13], [440, 0.26], [587, 0.42]].forEach(([f, at]) => s.tone(t, 0, { f, dur: 0.6, vol: 0.11, at, dull: 2600 })) },
  warlord: { gap: 1000, play: (s, t) => { s.horn(t, 73, 1.9, 0.26); for (const at of [0, 0.42, 0.84, 1.26]) s.tone(t, 0, { f: 82, to: 40, dur: 0.3, vol: 0.4, type: 'sine', at }); } },
  dragon: { gap: 1000, play: (s, t) => { s.tone(t, 0, { f: 210, to: 52, dur: 1.7, vol: 0.26, type: 'sawtooth', attack: 0.15, dull: 800 }); s.tone(t, 0, { f: 223, to: 49, dur: 1.6, vol: 0.2, type: 'sawtooth', attack: 0.15, dull: 650 }); s.hiss(t, 0, { from: 1500, to: 260, dur: 1.7, vol: 0.34, attack: 0.2, q: 0.8 }); } },
  won: { gap: 1000, play: (s, t) => { [[294, 0, 0.3], [294, 0.24, 0.2], [370, 0.4, 0.4], [440, 0.72, 0.4], [587, 1.04, 1.8]].forEach(([f, at, d]) => { s.horn(t + at, f / 2, d + 0.3, 0.13); s.tone(t, 0, { f, dur: d + 0.4, vol: 0.08, at }); }); } },
  lost: { gap: 1000, play: (s, t) => { [[220, 0], [196, 0.5], [175, 1], [147, 1.5]].forEach(([f, at]) => s.horn(t + at, f / 2, 1.1, 0.14)); s.metal(t + 1.5, 0, 147, 2.6, 0.13); } },
  volley: { gap: 500, play: (s, t, p) => { s.horn(t, 196, 0.4, 0.12); for (let k = 0; k < 16; k++) { const at = 0.3 + k * 0.13; s.hiss(t, p, { from: 3200, to: 700, dur: 0.14, vol: 0.09, at }); s.tone(t, p, { f: vary(150), to: 80, dur: 0.06, vol: 0.09, at: at + 0.12 }); } } },
  bell: { gap: 500, play: (s, t) => { s.metal(t, 0, 262, 3.2, 0.2); s.metal(t + 0.02, 0, 524, 1.8, 0.06); s.hiss(t, 0, { from: 5200, to: 1800, dur: 1.4, vol: 0.09, attack: 0.1 }); for (let k = 0; k < 7; k++) s.tone(t, 0, { f: vary(1900, 0.3), dur: 0.2, vol: 0.02, type: 'sine', at: 0.1 + k * 0.07 }); } },
  muster: { gap: 500, play: (s, t) => { s.horn(t, 165, 0.35, 0.13); s.horn(t + 0.3, 247, 0.6, 0.13); for (let k = 0; k < 6; k++) s.tone(t, 0, { f: vary(120), to: 70, dur: 0.07, vol: 0.12, at: 0.2 + k * 0.12 }); } },
  thunder: { gap: 1500, play: (s, t) => { s.hiss(t, 0, { from: 240, to: 60, dur: 2.6, vol: 0.5, type: 'lowpass', attack: 0.08 }); s.hiss(t, 0, { from: 130, to: 50, dur: 1.9, vol: 0.4, type: 'lowpass', at: 0.7, attack: 0.3 }); } },
  bird: { gap: 900, play: (s, t, p) => { const f = 2300 + Math.random() * 1300; for (let k = 0; k < 2 + Math.random() * 3; k++) s.tone(t, p, { f: f * (1 + Math.random() * 0.2), to: f * 0.82, dur: 0.09, vol: 0.016, type: 'sine', at: k * 0.13, attack: 0.02 }); } },
  cricket: { gap: 700, play: (s, t, p) => { for (let k = 0; k < 6; k++) s.tone(t, p, { f: 4100, dur: 0.035, vol: 0.008, type: 'sine', at: k * 0.055, attack: 0.012 }); } },
} satisfies Record<string, { gap: number; play: (s: Synth, t: number, pan: number) => void }>;
export type SoundName = keyof typeof SOUNDS;

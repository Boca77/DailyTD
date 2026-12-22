// The game's one sound player: effects, music, and the air of the place (birds, rain, wind).
// Browsers allow sound only after the first tap, so everything waits for that.
import type { Game } from '../game/game';
import { Music } from './music';
import { SOUNDS, Synth, type SoundName } from './synth';

export type Air = { night: boolean; rain: number; wind: number; birds: boolean };

const KEY = 'dailykeep:v1:sound';
const LOUD = 2;

class Sound {
  private ctx: AudioContext | null = null;
  private synth!: Synth;
  private master!: GainNode;
  private rain!: GainNode;
  private wind!: GainNode;
  private music: Music | null = null;
  private seed = 1;
  private last = new Map<SoundName, number>();
  private air: Air = { night: false, rain: 0, wind: 0, birds: true };
  private timer = 0;
  private fighting = false;
  on = (() => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } })();

  /** Waits for the first tap or key. Returns how to stop listening. */
  arm(seed: number): () => void {
    this.seed = seed;
    const wake = () => this.wake(), sleep = () => { if (document.hidden) void this.ctx?.suspend(); else this.wake(); };
    const events = ['pointerup', 'click', 'keydown'];
    for (const e of events) window.addEventListener(e, wake);
    document.addEventListener('visibilitychange', sleep);
    return () => { for (const e of events) window.removeEventListener(e, wake); document.removeEventListener('visibilitychange', sleep); };
  }

  private wake(): void {
    if (!this.on || document.hidden) return;
    if (!this.ctx) {
      if (typeof AudioContext === 'undefined' || !navigator.userActivation?.hasBeenActive && navigator.userActivation) return;
      const ctx = (this.ctx = new AudioContext());
      this.master = ctx.createGain();
      this.master.gain.value = LOUD;
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -14; limit.ratio.value = 6;
      this.master.connect(limit).connect(ctx.destination);
      this.synth = new Synth(ctx, this.master);
      this.rain = this.synth.bed(1900, 0.4, 'bandpass');
      this.wind = this.synth.bed(260, 0.8, 'bandpass');
      this.music = new Music(this.synth, this.seed);
      this.music.fighting = this.fighting;
      this.setAir(this.air);
      this.timer = window.setInterval(() => this.beat(), 120);
    }
    if (this.ctx.state !== 'running') void this.ctx.resume();
  }

  private beat(): void {
    const { ctx } = this;
    if (!ctx || ctx.state !== 'running') return;
    this.music?.fill(ctx.currentTime, ctx.currentTime + 0.5);
    if (this.air.birds && !this.fighting && Math.random() < 0.02) this.play(this.air.night ? 'cricket' : 'bird', Math.random() * 1.6 - 0.8);
  }

  play(name: SoundName, pan = 0): void {
    const { ctx } = this;
    if (!this.on || !ctx || ctx.state !== 'running') return;
    const now = performance.now(), { gap, play } = SOUNDS[name];
    if (now - (this.last.get(name) ?? -1e9) < gap) return;
    this.last.set(name, now);
    play(this.synth, ctx.currentTime + 0.005, Math.max(-0.7, Math.min(0.7, pan)));
  }

  setOn(on: boolean): void {
    this.on = on;
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* storage full or disabled */ }
    if (on) this.wake(); else void this.ctx?.suspend();
  }

  setAir(air: Air): void {
    this.air = air;
    if (!this.ctx) return;
    this.rain.gain.setTargetAtTime(air.rain * 0.05, this.ctx.currentTime, 0.8);
    this.wind.gain.setTargetAtTime(air.wind * 0.06, this.ctx.currentTime, 0.8);
  }

  /** Plays what the player and the siege do; shots and blows come from the scene, which knows where they are. */
  follow(game: Game): () => void {
    const look = () => ({ phase: game.phase, wave: game.wave, heroes: game.defenders.filter((d) => !d.leaves).length, skill: game.defenders.reduce((a, d) => a + (d.leaves ? 0 : d.level), 0), cards: game.boons.length });
    let was = look(), met = new Set<number>();
    return game.subscribe(() => {
      const is = look();
      if (is.phase === 'wave' && was.phase === 'build') this.play('start');
      else if (is.phase === 'build' && was.phase === 'wave') this.play('held');
      else if (is.phase === 'won' && was.phase !== 'won') this.play('won');
      else if (is.phase === 'lost' && was.phase !== 'lost') this.play('lost');
      else if (is.cards > was.cards) this.play('card');
      else if (is.heroes > was.heroes) this.play('place');
      else if (is.heroes < was.heroes && is.phase !== 'ready' && is.heroes > 0) this.play('sell');
      else if (is.skill > was.skill) this.play('train');
      if (is.phase === 'build') met = new Set();
      else for (const e of game.enemies) if ((e.type === 'dragon' || e.type === 'warlord') && !met.has(e.id)) { met.add(e.id); this.play(e.type); }
      this.fighting = is.phase === 'wave';
      if (this.music) this.music.fighting = this.fighting;
      was = is;
    });
  }
}

export const sound = new Sound();

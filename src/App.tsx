import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { KingdomScene, type Mood } from './render/kingdomScene';
import { LANDMARKS, SEASONS, landFor, landOf, type Land } from './art/lands';
import { Game } from './game/game';
import { PLAIN, TWISTS, twistFor, type Twist } from './game/twists';
import { today } from './game/daily';
import { TRIES_PER_DAY } from './game/config';
import { beginAttempt, finishAttempt, loadDay, type DayRecord } from './game/storage';
import { sound } from './audio/sound';
import { findWeather, knownWeather, type Weather } from './weather/weather';
import { Hud } from './ui/Hud';
import { BottomBar } from './ui/BottomBar';
import { BuildMenu } from './ui/BuildMenu';
import { Notice } from './ui/Notice';
import { Reward } from './ui/Reward';
import { Results } from './ui/Results';

/** Mood from ?time=day|dusk|night, otherwise from the local clock. */
function currentMood(): Mood {
  const q = new URLSearchParams(window.location.search).get('time');
  if (q === 'day' || q === 'dusk' || q === 'night') return q;
  const h = new Date().getHours();
  return h >= 6 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'dusk' : 'night';
}

/** The day's land; ?season= and ?landmark= show another one. */
function currentLand(siege: number): Land {
  const q = new URLSearchParams(window.location.search), day = landFor(siege);
  return landOf(SEASONS.find((s) => s === q.get('season')) ?? day.season, LANDMARKS.find((l) => l === q.get('landmark')) ?? day.landmark);
}

/** The day's extra rule; ?twist= shows another one. */
function currentTwist(siege: number): Twist {
  const q = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('twist') : null;
  return [PLAIN, ...TWISTS].find((t) => t.id === q) ?? twistFor(siege, landFor(siege).season);
}

export function App() {
  const daily = useMemo(() => today(), []);
  const twist = useMemo(() => currentTwist(daily.siege), [daily.siege]);
  const game = useMemo(() => new Game(daily.seed, twist), [daily.seed, twist]);
  const snap = useSyncExternalStore(game.subscribe, game.getSnapshot);
  const [record, setRecord] = useState<DayRecord>(() => loadDay(daily.key));
  const mood = useMemo(currentMood, []);
  const land = useMemo(() => currentLand(daily.siege), [daily.siege]);
  const [weather, setWeather] = useState<Weather>(() => knownWeather() ?? 'clear');
  const weatherRef = useRef(weather);
  weatherRef.current = weather;
  const [soundOn, setSoundOn] = useState(sound.on);
  const [torch, setTorch] = useState(false);
  const torchRef = useRef(torch);
  torchRef.current = torch;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<KingdomScene | null>(null);
  /** Counts view changes; re-renders whatever is pinned to the map. */
  const [, setLayouts] = useState(0);
  const triesLeft = TRIES_PER_DAY - record.triesUsed;
  /** Practice replay: free, not saved, does not touch tries, best or streak. Temporary. */
  const [practice, setPractice] = useState(false);
  // banners on the keep: the current try still flies while you play it
  const playing = snap.phase === 'build' || snap.phase === 'wave';
  const bannersUp = triesLeft + (playing && !practice ? 1 : 0);

  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __game: Game }).__game = game;
  }, [game]);

  useEffect(() => {
    const scene = new KingdomScene(canvasRef.current!, game, mood, land);
    scene.setWeather(weatherRef.current);
    scene.onSound = (name, pan) => sound.play(name, pan);
    scene.torch = torchRef.current; // a rebuilt scene keeps the torch as the button shows it
    sceneRef.current = scene;
    scene.onLayout = () => setLayouts((n) => n + 1);
    scene.start();
    return () => scene.stop();
  }, [game, mood, land]);

  useEffect(() => {
    const quiet = sound.follow(game), disarm = sound.arm(daily.seed);
    return () => { quiet(); disarm(); };
  }, [game, daily.seed]);

  useEffect(() => {
    let live = true;
    void findWeather().then((w) => { if (live) setWeather(w); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    sceneRef.current?.setWeather(weather);
    const wet = weather === 'storm' ? 1.4 : weather === 'rain' && !land.snow ? 1 : 0;
    sound.setAir({ night: mood === 'night', rain: wet, wind: weather === 'storm' ? 1 : weather === 'snow' || land.snow ? 0.6 : weather === 'clear' ? 0.12 : 0.3, birds: !wet && !land.snow && weather !== 'snow' });
  }, [weather, mood, land]);

  useEffect(() => {
    if (sceneRef.current) sceneRef.current.torch = torch;
  }, [torch]);

  useEffect(() => {
    if (sceneRef.current) sceneRef.current.triesLeft = bannersUp;
  }, [bannersUp]);

  useEffect(() => {
    game.onFinish = (r) => {
      if (practice) return;
      setRecord(finishAttempt(daily.key, { score: r.score, won: r.won, wave: r.wave, hp: r.hp, heroic: r.heroic }));
    };
  }, [game, daily.key, practice]);

  const startAttempt = useCallback((heroic = false) => {
    if (loadDay(daily.key).triesUsed >= TRIES_PER_DAY) return;
    setPractice(false);
    const heroicOpen = loadDay(daily.key).attempts.some((a) => a.won);
    setRecord(beginAttempt(daily.key));
    game.startAttempt(heroic && heroicOpen);
  }, [game, daily.key]);

  const replay = useCallback(() => {
    setPractice(true);
    game.startAttempt(game.heroic); // the same siege again
  }, [game]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (!sceneRef.current || !game.canAct() || game.offer) return;
    if (game.aiming) {
      const p = sceneRef.current.aimAt(e.clientX, e.clientY);
      if (!p || !game.pourOil(p.x, p.y)) game.setAiming(false);
      return;
    }
    const spot = sceneRef.current.pick(e.clientX, e.clientY);
    game.select(spot === game.selectedSpot ? null : spot);
  };

  const anchor = snap.selectedSpot !== null && sceneRef.current ? sceneRef.current.spotToClient(snap.selectedSpot) : null;

  return (
    <div
      className="world"
      onPointerDown={onPointerDown}
      onPointerMove={(e) => sceneRef.current?.setCursor(e.clientX, e.clientY)}
      onPointerLeave={() => sceneRef.current?.setCursor(null)}
    >
      <canvas ref={canvasRef} className="world-canvas" />
      <div className="crt" aria-hidden />
      <Hud sound={{ on: soundOn, toggle: () => { sound.setOn(!soundOn); setSoundOn(!soundOn); } }} snap={snap} triesLeft={bannersUp} siege={daily.siege} twist={twist} />
      {snap.phase === 'ready' && <Notice weather={weather} twist={twist} daily={daily} record={record} triesLeft={triesLeft} />}
      {anchor && snap.selectedSpot !== null && <BuildMenu game={game} spot={snap.selectedSpot} gold={snap.gold} anchor={anchor} />}
      {(snap.phase === 'won' || snap.phase === 'lost') && snap.result && (
        <Results result={snap.result} record={record} daily={daily} triesLeft={triesLeft} onRetry={startAttempt} onReplay={replay} practice={practice} />
      )}
      {snap.offer && <Reward game={game} snap={snap} />}
      <BottomBar
        heroicOpen={record.attempts.some((a) => a.won)}
        game={game} snap={snap} triesLeft={triesLeft} onStart={startAttempt} onReplay={replay}
        torch={mood === 'night' ? { on: torch, toggle: () => setTorch((v) => !v) } : null}
      />
    </div>
  );
}

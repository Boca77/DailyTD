import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { KingdomScene, type Mood } from './render/kingdomScene';
import { SEASONS, landOf } from './art/lands';
import { Game } from './game/game';
import { FEATURES, PLACES, SEATS, SHAPES, findTwist, randomStage, stageOf, withParts, type Stage } from './game/stage';
import { today, weekOf, type Daily } from './game/daily';
import { award, type Badge } from './game/badges';
import { invitedTo, keepRun } from './friends/friends';
import { TRIES_PER_DAY } from './game/config';
import { beginAttempt, finishAttempt, loadDay, type DayRecord } from './game/storage';
import { sound } from './audio/sound';
import { findWeather, knownWeather, type Weather } from './weather/weather';
import { Hud } from './ui/Hud';
import { BottomBar } from './ui/BottomBar';
import { BuildMenu } from './ui/BuildMenu';
import { Notice } from './ui/Notice';
import { PowerPick } from './ui/Powers';
import { Reward } from './ui/Reward';
import { Chronicle } from './ui/Chronicle';
import { Friends } from './ui/Friends';
import { Results } from './ui/Results';
import { FirstSiege, guided, isNew } from './ui/FirstSiege';

/** Mood from ?time=day|dusk|night, otherwise from the local clock. */
function currentMood(): Mood {
  const q = new URLSearchParams(window.location.search).get('time');
  if (q === 'day' || q === 'dusk' || q === 'night') return q;
  const h = new Date().getHours();
  return h >= 6 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'dusk' : 'night';
}

/** The number in ?stage=123, which opens one particular shuffled stage. */
function askedStage(): number | null {
  const n = Number(new URLSearchParams(window.location.search).get('stage') ?? NaN);
  return Number.isInteger(n) && n > 0 && n < STAGES ? n : null;
}
/** Shuffled stages are numbered below this. */
const STAGES = 100000;

/** For looking at things: ?season= and ?landmark= change the looks; while developing also ?shape= ?place= ?feature= ?twist=. */
function preview(s: Stage): Stage {
  const q = new URLSearchParams(window.location.search), pick = <T extends string>(k: string, all: readonly T[]): T | undefined => all.find((v) => v === q.get(k));
  const swap: Parameters<typeof withParts>[1] = { season: pick('season', SEASONS) ?? s.season, landmark: pick('landmark', ['windmill', 'chapel', 'watchtower'] as const) ?? s.landmark };
  if (import.meta.env.DEV) Object.assign(swap, {
    seat: SEATS[Number(q.get('seat') || NaN)] ?? s.seat, left: q.get('left') ? q.get('left') === '1' : s.left,
    shape: pick('shape', Object.keys(SHAPES)) ?? s.shape, place: pick('place', Object.keys(PLACES)) ?? s.place, feature: pick('feature', Object.keys(FEATURES)) ?? s.feature, twist: findTwist(q.get('twist') ?? '') ?? s.twist,
  });
  return withParts(s, swap);
}

export function App() {
  const daily = useMemo(() => today(), []);
  /** Number of a shuffled stage, or null. Temporary. */
  const [shuffled, setShuffled] = useState<number | null>(askedStage);
  /** A day gone by that is played again, or null. */
  const [past, setPast] = useState<Daily | null>(null);
  /** The weekly challenge instead of the day's siege; it has its own tries and its own board. */
  const [week, setWeek] = useState(false), challenge = useMemo(() => weekOf(daily.key), [daily]);
  /** what is played for points */
  const current = week ? challenge : daily;
  /** Anything but the day's siege and the week's challenge is free practice. */
  const away = shuffled !== null || past !== null;
  const stage = useMemo(() => preview(shuffled !== null ? randomStage(shuffled) : stageOf(past ?? current)), [current, shuffled, past]);
  const [sheet, setSheet] = useState<'chronicle' | 'friends' | null>(() => (invitedTo() ? 'friends' : null));
  const closeSheet = useCallback(() => setSheet(null), []);
  /** badges won in the siege that just ended */
  const [earned, setEarned] = useState<Badge[]>([]);
  const game = useMemo(() => new Game(stage), [stage]);
  const snap = useSyncExternalStore(game.subscribe, game.getSnapshot);
  const [record, setRecord] = useState<DayRecord>(() => loadDay(current.key));
  const mood = useMemo(currentMood, []);
  const land = useMemo(() => landOf(stage.season, stage.landmark, stage.place), [stage]);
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
  const triesLeft = away ? TRIES_PER_DAY : TRIES_PER_DAY - record.triesUsed;
  /** Practice replay: free, not saved, does not touch tries, best or streak. Temporary. */
  const [replaying, setPractice] = useState(false);
  const practice = replaying || away;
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
    if (import.meta.env.DEV) (window as unknown as { __scene: KingdomScene }).__scene = scene;
    scene.onLayout = () => setLayouts((n) => n + 1);
    scene.start();
    const canvas = canvasRef.current!;
    return () => { scene.stop(); canvas.classList.remove('ready'); };
  }, [game, mood, land]);

  useEffect(() => {
    const quiet = sound.follow(game), disarm = sound.arm(stage.seed);
    return () => { quiet(); disarm(); };
  }, [game, stage.seed]);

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
      setEarned([]);
      if (practice) return;
      const rec = finishAttempt(current.key, { score: r.score, won: r.won, wave: r.wave, hp: r.hp, heroic: r.heroic });
      setRecord(rec);
      setEarned(award(current.key, r, rec));
      keepRun(current.key, r, game.moves);
    };
  }, [game, current.key, practice]);

  const startAttempt = useCallback((heroic = false) => {
    if (away) { game.startAttempt(heroic); return; }
    if (loadDay(current.key).triesUsed >= TRIES_PER_DAY) return;
    setPractice(false);
    const heroicOpen = !week && loadDay(current.key).attempts.some((a) => a.won);
    setGuiding(!week && isNew());
    setRecord(beginAttempt(current.key));
    game.startAttempt(heroic && heroicOpen);
  }, [game, current.key, away, week]);

  /** a new player's first wave is explained step by step */
  const [guiding, setGuiding] = useState(false);
  const endGuide = useCallback(() => { guided(); setGuiding(false); }, []);

  const goTo = useCallback((toWeek: boolean) => { setPractice(false); setShuffled(null); setPast(null); setWeek(toWeek); setRecord(loadDay((toWeek ? challenge : daily).key)); }, [challenge, daily]);
  const toWeek = useCallback(() => goTo(true), [goTo]);
  const shuffle = useCallback(() => { setPractice(false); setPast(null); setShuffled(1 + Math.floor(Math.random() * (STAGES - 1))); }, []);
  const toDaily = useCallback(() => goTo(false), [goTo]);
  const toPast = useCallback((day: Daily) => { setPractice(false); setShuffled(null); setPast(day); setSheet(null); }, []);

  const replay = useCallback(() => {
    setPractice(true);
    game.startAttempt(game.heroic); // the same siege again
  }, [game]);

  /** the siege has begun, but the power for it is not chosen yet; new players choose it after their first wave */
  const picking = snap.phase === 'build' && snap.wave <= 1 && !snap.power && !guiding && !snap.offer;

  const onPointerDown = (e: React.PointerEvent) => {
    if (!sceneRef.current || !game.canAct() || game.offer || picking) return;
    if (game.aiming) {
      const p = sceneRef.current.aimAt(e.clientX, e.clientY);
      if (!p || !(game.aiming === 'oil' ? game.pourOil(p.x, p.y) : game.usePower(p.x, p.y))) game.setAiming(null);
      return;
    }
    const foe = snap.phase === 'wave' ? sceneRef.current.pickEnemy(e.clientX, e.clientY) : null;
    const spot = sceneRef.current.pick(e.clientX, e.clientY);
    // a tap close to an enemy marks it; a hero or a spot wins only if the tap was clearly meant for it
    if (foe && (spot === null || foe.off < 7)) { game.select(null); game.mark(foe.id); return; }
    game.select(spot === game.selectedSpot ? null : spot);
  };

  const anchor = snap.selectedSpot !== null && sceneRef.current ? sceneRef.current.spotToClient(snap.selectedSpot) : null;

  return (
    <div
      className={`world${stage.left ? ' left' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={(e) => sceneRef.current?.setCursor(e.clientX, e.clientY)}
      onPointerLeave={() => sceneRef.current?.setCursor(null)}
    >
      <canvas ref={canvasRef} className="world-canvas" />
      <div className="crt" aria-hidden />
      <Hud sound={{ on: soundOn, toggle: () => { sound.setOn(!soundOn); setSoundOn(!soundOn); } }} snap={snap} triesLeft={bannersUp} siege={(past ?? current).siege} stage={stage} practice={practice} week={week && !away} onShuffle={shuffle} onOpen={setSheet} />
      {snap.phase === 'ready' && <Notice weather={weather} stage={stage} shuffled={shuffled} past={past} week={week && !away} challenge={challenge} onWeek={toWeek} onShuffle={shuffle} onToday={toDaily} daily={past ?? current} record={record} triesLeft={triesLeft} />}
      {anchor && snap.selectedSpot !== null && <BuildMenu game={game} spot={snap.selectedSpot} gold={snap.gold} anchor={anchor} />}
      {(snap.phase === 'won' || snap.phase === 'lost') && snap.result && (
        <Results result={snap.result} record={record} stage={stage} daily={current} triesLeft={triesLeft} onRetry={startAttempt} onReplay={replay} practice={practice} earned={earned} onOpen={setSheet} away={shuffled !== null ? 'shuffled' : past ? 'past' : null} onShuffle={shuffle} onToday={toDaily} />
      )}
      {guiding && playing && <FirstSiege game={game} snap={snap} scene={sceneRef.current} onDone={endGuide} />}
      {picking && <PowerPick game={game} />}
      {snap.offer && <Reward game={game} snap={snap} />}
      {sheet === 'chronicle' && <Chronicle today={daily} onPlay={toPast} onClose={closeSheet} />}
      {sheet === 'friends' && <Friends today={daily} onClose={closeSheet} />}
      <BottomBar
        week={week && !away} guiding={guiding && playing}
        heroicOpen={!away && !week && record.attempts.some((a) => a.won)}
        game={game} snap={snap} triesLeft={triesLeft} onStart={startAttempt} onReplay={replay}
        torch={mood === 'night' ? { on: torch, toggle: () => setTorch((v) => !v) } : null}
      />
    </div>
  );
}

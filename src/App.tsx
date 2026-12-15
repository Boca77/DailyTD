import { useEffect, useRef } from 'react';
import { KingdomScene, type Mood } from './render/kingdomScene';
import { Hud } from './ui/Hud';

function todaySeed(): number {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

/** Mood from ?time=day|dusk|night, otherwise from the local clock. Weather will refine this. */
function currentMood(): Mood {
  const q = new URLSearchParams(window.location.search).get('time');
  if (q === 'day' || q === 'dusk' || q === 'night') return q;
  const h = new Date().getHours();
  return h >= 6 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'dusk' : 'night';
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const scene = new KingdomScene(canvasRef.current!, todaySeed(), currentMood());
    scene.start();
    return () => scene.stop();
  }, []);

  return (
    <div className="world">
      <canvas ref={canvasRef} className="world-canvas" />
      <Hud gold={120} score={0} triesLeft={5} wave={1} waves={10} />
      <div className="crt" aria-hidden />
    </div>
  );
}

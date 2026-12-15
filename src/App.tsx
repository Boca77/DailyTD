import { useEffect, useRef } from 'react';
import { KingdomScene } from './render/kingdomScene';
import { Hud } from './ui/Hud';

function todaySeed(): number {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const scene = new KingdomScene(canvasRef.current!, todaySeed());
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

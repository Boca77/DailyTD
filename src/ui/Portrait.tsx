import { useEffect, useRef } from 'react';
import { SPRITES } from '../art/index';
import { PAD } from '../art/heroes';

/** Head and shoulders cut from a sprite. `fit` shows the whole body, made smaller, instead. */
export function Portrait({ sprite, w = 34, h = 30, padded = false, top = padded ? PAD.top : 0, fit = false, className = 'menu-portrait' }: { sprite: string; w?: number; h?: number; padded?: boolean; /** empty rows above the head */ top?: number; fit?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!, pc = SPRITES.find((s) => s.id === sprite)!.draw(0);
    const src = document.createElement('canvas');
    src.width = pc.w; src.height = pc.h;
    src.getContext('2d')!.putImageData(new ImageData(pc.toRGBA() as Uint8ClampedArray<ArrayBuffer>, pc.w, pc.h), 0, 0);
    const g = cv.getContext('2d')!;
    g.clearRect(0, 0, cv.width, cv.height);
    if (fit) { const k = Math.min(w / pc.w, h / pc.h); g.drawImage(src, (w - pc.w * k) / 2, (h - pc.h * k) / 2, pc.w * k, pc.h * k); }
    else g.drawImage(src, Math.round((cv.width - pc.w) / 2), 1 - top);
  }, [sprite, w, h, top, fit]);
  return <canvas ref={ref} width={w} height={h} className={className} aria-hidden />;
}

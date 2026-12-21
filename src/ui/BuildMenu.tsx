import { useEffect, useRef } from 'react';
import { SPRITES, heroSprite } from '../art/index';
import { PAD, type HeroLevel } from '../art/heroes';
import type { Game } from '../game/game';
import { DEFENDERS, type DefType } from '../game/config';

type Props = { game: Game; spot: number; gold: number; anchor: { x: number; y: number; bodyH: number } };

/** Hero portrait: head and shoulders cut from the idle sprite of that level. */
function Portrait({ type, level = 0 }: { type: DefType; level?: HeroLevel }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!, def = SPRITES.find((s) => s.id === heroSprite(type, level))!;
    const pc = def.draw(0);
    const src = document.createElement('canvas');
    src.width = pc.w; src.height = pc.h;
    src.getContext('2d')!.putImageData(new ImageData(pc.toRGBA() as Uint8ClampedArray<ArrayBuffer>, pc.w, pc.h), 0, 0);
    const g = cv.getContext('2d')!;
    g.clearRect(0, 0, cv.width, cv.height);
    g.drawImage(src, Math.round((cv.width - pc.w) / 2), 1 - (level ? PAD.top : 0));
  }, [type, level]);
  return <canvas ref={ref} width={34} height={30} className="menu-portrait" aria-hidden />;
}

export function BuildMenu({ game, spot, gold, anchor }: Props) {
  const d = game.defenderAt(spot);
  const wide = window.innerWidth >= 900;
  const width = wide ? 290 : 250;
  const left = Math.max(8, Math.min(window.innerWidth - width - 8, anchor.x - width / 2));
  // open above the spot if it is low on the screen, clear of whoever stands on it
  const below = anchor.y < window.innerHeight * 0.52;
  const style: React.CSSProperties = below
    ? { left, top: anchor.y + 20, width }
    : { left, bottom: window.innerHeight - anchor.y + (d ? anchor.bodyH + 6 : 22), width };

  return (
    <div className="build-menu" style={style} onPointerDown={(e) => e.stopPropagation()}>
      {!d ? (
        <>
          <div className="menu-title">Place a defender</div>
          {(Object.keys(DEFENDERS) as DefType[]).map((t) => {
            const s = DEFENDERS[t];
            const afford = gold >= s.cost;
            return (
              <button key={t} className="menu-row" disabled={!afford} onClick={() => game.place(spot, t)}>
                <Portrait type={t} />
                <span className="menu-text">
                  <span className="menu-name">{s.name}</span>
                  <span className="menu-blurb">{s.blurb}</span>
                </span>
                <span className="menu-cost">{s.cost}</span>
              </button>
            );
          })}
        </>
      ) : (
        <>
          <div className="menu-title">
            {DEFENDERS[d.type].name} <span className="menu-level">Lv {d.level + 1}</span>
          </div>
          {(() => {
            const cost = game.upgradeCost(d);
            const next = cost !== null ? DEFENDERS[d.type].levels[d.level + 1] : null;
            const cur = DEFENDERS[d.type].levels[d.level];
            return (
              <button className="menu-row" disabled={cost === null || gold < cost} onClick={() => game.upgrade(spot)}>
                <Portrait type={d.type} level={Math.min(2, d.level + 1) as HeroLevel} />
                <span className="menu-text">
                  <span className="menu-name">{cost === null ? 'Max level' : 'Upgrade'}</span>
                  <span className="menu-blurb">
                    {next ? `Damage ${cur.dmg}→${next.dmg} · Range ${cur.range}→${next.range}` : 'Fully trained'}
                  </span>
                </span>
                <span className="menu-cost">{cost ?? '—'}</span>
              </button>
            );
          })()}
          <button className="menu-row sell" onClick={() => game.sell(spot)}>
            <span className="menu-icon">✕</span>
            <span className="menu-text">
              <span className="menu-name">Dismiss</span>
              <span className="menu-blurb">Refunds 70%</span>
            </span>
            <span className="menu-cost plus">+{game.sellValue(d)}</span>
          </button>
        </>
      )}
    </div>
  );
}

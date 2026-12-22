import { heroSprite, outfit } from '../art/index';
import type { HeroLevel } from '../art/heroes';
import type { Game } from '../game/game';
import { DEFENDERS, type DefType } from '../game/config';
import { Portrait } from './Portrait';

type Props = { game: Game; spot: number; gold: number; anchor: { x: number; y: number; bodyH: number } };

const Face = ({ type, level = 0 }: { type: DefType; level?: HeroLevel }) => <Portrait sprite={heroSprite(type, level)} padded={level > 0} />;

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
            const s = DEFENDERS[t], cost = game.heroCost(t);
            const afford = gold >= cost;
            return (
              <button key={t} className="menu-row" disabled={!afford} onClick={() => game.place(spot, t)}>
                <Face type={t} />
                <span className="menu-text">
                  <span className="menu-name">{s.name}</span>
                  <span className="menu-blurb">{s.blurb}</span>
                </span>
                <span className="menu-cost">{cost}</span>
              </button>
            );
          })}
        </>
      ) : (
        <>
          <div className="menu-title">
            {d.level === 2 ? DEFENDERS[d.type].paths[d.path].name : DEFENDERS[d.type].name} <span className="menu-level">Lv {d.level + 1}</span>
          </div>
          {(() => {
            const cost = game.upgradeCost(d), cur = game.stats(d);
            if (cost === null) return (
              <div className="menu-row still">
                <Face type={d.type} level={outfit(2, d.path)} />
                <span className="menu-text"><span className="menu-name">Fully trained</span><span className="menu-blurb">{DEFENDERS[d.type].paths[d.path].blurb}</span></span>
              </div>
            );
            // the third level is a choice between two trainings
            const choices = d.level === 1 ? ([0, 1] as const) : ([0] as const);
            return choices.map((p) => {
              const next = game.statsAt(d.type, (d.level + 1) as 1 | 2, p), way = d.level === 1 ? DEFENDERS[d.type].paths[p] : null;
              return (
                <button key={p} className="menu-row" disabled={gold < cost} onClick={() => game.upgrade(spot, p)}>
                  <Face type={d.type} level={outfit((d.level + 1) as 1 | 2, p)} />
                  <span className="menu-text">
                    <span className="menu-name">{way ? way.name : 'Upgrade'}</span>
                    {way && <span className="menu-blurb">{way.blurb}</span>}
                    <span className="menu-blurb">{way ? `Damage ${next.dmg}${next.arrows ? ` ×${next.arrows}` : ''} · Range ${next.range}` : `Damage ${cur.dmg}→${next.dmg} · Range ${cur.range}→${next.range}`}</span>
                  </span>
                  <span className="menu-cost">{cost}</span>
                </button>
              );
            });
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

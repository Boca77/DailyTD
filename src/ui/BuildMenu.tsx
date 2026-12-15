import type { Game } from '../game/game';
import { DEFENDERS, type DefType } from '../game/config';

type Props = { game: Game; spot: number; gold: number; anchor: { x: number; y: number } };

const ICON: Record<DefType, string> = { archer: '🏹', mage: '🔮', icewizard: '❄' };

export function BuildMenu({ game, spot, gold, anchor }: Props) {
  const d = game.defenderAt(spot);
  const width = 220;
  const left = Math.max(8, Math.min(window.innerWidth - width - 8, anchor.x - width / 2));
  // open above the spot if it is low on the screen
  const below = anchor.y < window.innerHeight * 0.55;
  const style: React.CSSProperties = below ? { left, top: anchor.y + 14, width } : { left, bottom: window.innerHeight - anchor.y + 46, width };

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
                <span className="menu-icon">{ICON[t]}</span>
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
            {ICON[d.type]} {DEFENDERS[d.type].name} <span className="menu-level">Lv {d.level + 1}</span>
          </div>
          {(() => {
            const cost = game.upgradeCost(d);
            const next = cost !== null ? DEFENDERS[d.type].levels[d.level + 1] : null;
            const cur = DEFENDERS[d.type].levels[d.level];
            return (
              <button className="menu-row" disabled={cost === null || gold < cost} onClick={() => game.upgrade(spot)}>
                <span className="menu-icon">⬆</span>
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

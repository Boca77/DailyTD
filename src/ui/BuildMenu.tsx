import { heroSprite, outfit } from '../art/index';
import { topOf, type HeroLevel } from '../art/heroes';
import type { Game } from '../game/game';
import { DEFENDERS, HILL, MASTERY_AFTER, type DefLevel, type DefType, type Level } from '../game/config';
import { Portrait } from './Portrait';

type Props = { game: Game; spot: number; gold: number; anchor: { x: number; y: number; bodyH: number } };

const Face = ({ type, level = 0 }: { type: DefType; level?: HeroLevel }) => <Portrait sprite={heroSprite(type, level)} top={level > 0 || type === 'knight' ? topOf(level) : 0} />;
/** What a level does, in a few words. */
const facts = (type: DefType, lv: DefLevel): string => type === 'knight' ? `Damage ${lv.dmg} · Health ${lv.hp} · Holds ${lv.block}` : `Damage ${lv.dmg}${lv.arrows ? ` ×${lv.arrows}` : ''} · Range ${lv.range}`;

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
          {game.layout.high[spot] && <div className="menu-high">High ground: heroes here reach {Math.round((HILL.range - 1) * 100)}% farther. Knights stand on the road instead.</div>}
          {game.room < 9 && <div className="menu-high">{game.room > 0 ? `Room for ${game.room} more ${game.room === 1 ? 'hero' : 'heroes'} this week.` : 'No more heroes may stand this week. Dismiss one to make room.'}</div>}
          {(Object.keys(DEFENDERS) as DefType[]).filter((t) => game.allows(t)).map((t) => {
            const s = DEFENDERS[t], cost = game.heroCost(t);
            const afford = gold >= cost && game.room > 0;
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
            {d.level === 3 ? DEFENDERS[d.type].paths[d.path].master.name : d.level === 2 ? DEFENDERS[d.type].paths[d.path].name : DEFENDERS[d.type].name} <span className="menu-level">Lv {d.level + 1}</span>
          </div>
          {(() => {
            const cost = game.upgradeCost(d), cur = game.stats(d);
            if (cost === null) return (
              <div className="menu-row still">
                <Face type={d.type} level={outfit(d.level, d.path)} />
                <span className="menu-text">
                  <span className="menu-name">{d.level === 3 ? 'Master' : 'No training this week'}</span>
                  <span className="menu-blurb">{d.level === 3 ? DEFENDERS[d.type].paths[d.path].master.blurb : facts(d.type, cur)}</span>
                </span>
              </div>
            );
            // the last step is the mastery of the training that was chosen
            if (d.level === 2) {
              const { master } = DEFENDERS[d.type].paths[d.path], open = game.masteryOpen;
              return (
                <button className="menu-row master" disabled={gold < cost || !open} onClick={() => game.upgrade(spot, d.path)}>
                  <Face type={d.type} level={outfit(3, d.path)} />
                  <span className="menu-text">
                    <span className="menu-name">{master.name}</span>
                    <span className="menu-blurb">{master.blurb}</span>
                    <span className="menu-blurb">{open ? facts(d.type, game.statsAt(d.type, 3, d.path, spot)) : `Mastery opens once wave ${MASTERY_AFTER} is held`}</span>
                  </span>
                  <span className="menu-cost">{cost}</span>
                </button>
              );
            }
            // the third level is a choice between two trainings
            const choices = d.level === 1 ? ([0, 1] as const) : ([0] as const);
            return choices.map((p) => {
              const next = game.statsAt(d.type, (d.level + 1) as Level, p, spot), way = d.level === 1 ? DEFENDERS[d.type].paths[p] : null;
              return (
                <button key={p} className="menu-row" disabled={gold < cost} onClick={() => game.upgrade(spot, p)}>
                  <Face type={d.type} level={outfit((d.level + 1) as Level, p)} />
                  <span className="menu-text">
                    <span className="menu-name">{way ? way.name : 'Upgrade'}</span>
                    {way && <span className="menu-blurb">{way.blurb}</span>}
                    <span className="menu-blurb">{way || d.type === 'knight' ? facts(d.type, next) : `Damage ${cur.dmg}→${next.dmg} · Range ${cur.range}→${next.range}`}</span>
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

import { useMemo } from 'react';
import { enemySprite } from '../art/index';
import { ENEMIES, TRAITS, WAVE_COUNT } from '../game/config';
import type { Game } from '../game/game';
import { groupsOf } from '../game/waves';
import { Portrait } from './Portrait';

/** Who comes next, and what is new about them. */
export function WavePreview({ game, wave }: { game: Game; wave: number }) {
  const { groups, news } = useMemo(() => {
    const groups = groupsOf(game.waves[wave]);
    const before = new Set(game.waves.slice(0, wave).flatMap((w) => w.spawns.map((s) => s.trait)));
    const news = groups.flatMap((g) => (g.trait && !before.has(g.trait) ? [TRAITS[g.trait]] : [])).map((s) => ({ name: s.name, text: s.text }));
    if (wave === 4) news.unshift({ name: `Dragon in wave ${WAVE_COUNT}`, text: 'Only archers and ice wizards can reach it. If it gets through, the keep falls.' });
    return { groups, news };
  }, [game, wave]);
  return (
    <div className="preview">
      <div className="preview-row">
        {groups.map((g) => {
          const name = g.trait ? TRAITS[g.trait].name : ENEMIES[g.type].name;
          return (
            <span key={g.type + g.trait} className={`preview-foe ${g.trait || g.type === 'dragon' ? 'special' : ''}`} title={g.trait ? `${name}: ${TRAITS[g.trait].text}` : name} aria-label={`${g.count} ${name}`}>
              <Portrait sprite={enemySprite(g.type, g.look)} w={32} h={30} padded fit={g.type === 'dragon'} className="preview-face" />
              {g.count}
            </span>
          );
        })}
      </div>
      {news.map((n) => <div key={n.name} className="preview-news"><b>{n.name}</b> {n.text}</div>)}
    </div>
  );
}

import { useMemo } from 'react';
import { enemySprite } from '../art/index';
import { ENEMIES, TRAITS, WARLORD_WAVE, WAVE_COUNT } from '../game/config';
import type { Game } from '../game/game';
import { groupsOf } from '../game/waves';
import { PAD } from '../art/heroes';
import { WARLORD_TOP } from '../art/warband';
import { Portrait } from './Portrait';

/** Who comes next, and what is new about them. */
export function WavePreview({ game, wave, version }: { game: Game; wave: number; version: number }) {
  const { groups, news } = useMemo(() => {
    const groups = groupsOf(game.upcoming());
    const before = new Set(game.waves.slice(0, wave).flatMap((w) => w.spawns.map((s) => s.trait)));
    const news = groups.flatMap((g) => (g.trait && !before.has(g.trait) ? [TRAITS[g.trait]] : [])).map((s) => ({ name: s.name, text: s.text }));
    if (wave === WARLORD_WAVE - 1) news.unshift({ name: ENEMIES.warlord.name, text: 'Enemies inside his circle take half damage. Bring him down first.' });
    if (wave === WARLORD_WAVE && !game.twist.dragonsEvery) news.unshift({ name: `Dragon in wave ${WAVE_COUNT}`, text: 'Only archers and ice wizards can reach it. If it gets through, the keep falls.' });
    return { groups, news };
    // a chosen reward can change the wave
  }, [game, wave, version]);
  return (
    <div className="preview">
      <div className="preview-row">
        {groups.map((g) => {
          const name = g.trait ? TRAITS[g.trait].name : ENEMIES[g.type].name;
          return (
            <span key={g.type + g.trait} className={`preview-foe ${g.trait || g.type === 'dragon' || g.type === 'warlord' ? 'special' : ''}`} title={g.trait ? `${name}: ${TRAITS[g.trait].text}` : name} aria-label={`${g.count} ${name}`}>
              <Portrait sprite={enemySprite(g.type, g.look)} w={32} h={30} fit={g.type === 'dragon'} top={g.type === 'warlord' ? WARLORD_TOP + 3 : PAD.top} className="preview-face" />
              {g.count}
            </span>
          );
        })}
      </div>
      {news.map((n) => <div key={n.name} className="preview-news"><b>{n.name}</b> {n.text}</div>)}
    </div>
  );
}

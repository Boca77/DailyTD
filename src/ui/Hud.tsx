type HudProps = { gold: number; score: number; triesLeft: number; wave: number; waves: number };

export function Hud({ gold, score, triesLeft, wave, waves }: HudProps) {
  const siege = Math.floor((Date.now() - new Date(2026, 11, 1).getTime()) / 86400000) + 1;
  return (
    <div className="hud">
      <div className="hud-top">
        <div className="panel">
          <span className="panel-label">Gold</span>
          <span className="panel-value gold">{gold}</span>
        </div>
        <div className="tries" title={`${triesLeft} of 5 tries left`}>
          <div className="tries-banners">
            {Array.from({ length: 5 }, (_, i) => (
              <span key={i} className={`banner ${i < triesLeft ? 'up' : 'down'}`} />
            ))}
          </div>
          <span className="tries-label">Siege #{siege} · Wave {wave}/{waves}</span>
        </div>
        <div className="panel right">
          <span className="panel-label">Score</span>
          <span className="panel-value score">{score}</span>
        </div>
      </div>

      <div className="hud-bottom">
        <button className="action">Defend ▶</button>
      </div>
    </div>
  );
}

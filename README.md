# Daily Keep

A daily tower defense game in isometric pixel art. Every day brings one new siege, the same for every player, and you get 5 tries to set your best score.

```bash
npm install
npm run dev       # open the full-page kingdom
npm run sprites   # export sprite PNG strips to public/sprites/
npm run balance   # bots of different skill play many days: win rates and lost hearts (about a minute)
npm run simulate  # bot plays a siege headless (balance check): npm run simulate -- <stage number> [archers]
```

See [docs/DESIGN.md](docs/DESIGN.md) for the design.

- `src/game/`: game rules: the day's stage (`stage.ts`: road, place, castle, something special), special rules (`twists.ts`), the weekly challenge, map layout, waves, combat, powers, badges, saved tries; `replay.ts` plays a siege again from its moves
- `src/art/`: art drawn in code (castle, trees, buildings) and `generated/` characters. `scripts/make-sprites.sh` rebuilds the characters from `art/raw/`
- `src/render/`: canvas renderer: `view.ts` (turns and zooms the map to fit), `world.ts` (plants the scenery), `life.ts` (sheep, birds, smoke), `fx.ts` (sparks, gold numbers), lighting moods, units
- `src/server/board.ts`, `src/friends/`: the friends board. `netlify/functions/board.mts` runs it on Netlify at `/api/board`; `npm run dev` runs it in memory
- `src/audio/`: sounds and music, made in code
- `src/weather/`: the player's real weather (look and sound only); `netlify/edge-functions/geo.js` tells the game roughly where they are
- `src/ui/`: React HUD, build menu, notice, results scroll and the guided first siege

Add `?time=day`, `?time=dusk` or `?time=night` to the URL to preview a lighting mood, and `?weather=rain` (cloudy, storm, snow, fog, clear) to preview the weather.

For now a **Shuffle stage** button opens random stages as free practice. `?stage=<number>` opens one again.

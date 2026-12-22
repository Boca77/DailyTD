# Daily Keep

A daily tower defense game in isometric pixel art. Every day brings one new siege, the same for every player, and you get 5 tries to set your best score.

```bash
npm install
npm run dev       # open the full-page kingdom
npm run sprites   # export sprite PNG strips to public/sprites/
npm run balance   # bots of different skill play many days: win rates and lost hearts (about a minute)
npm run simulate  # bot plays a siege headless (balance check): npm run simulate -- <seed> [archers]
```

See [docs/DESIGN.md](docs/DESIGN.md) for the design.

- `src/game/`: game rules: daily seed, map layout, waves, combat, saved tries
- `src/art/`: art drawn in code (castle, trees, buildings) and `generated/` characters. `scripts/make-sprites.sh` rebuilds the characters from `art/raw/`
- `src/render/`: canvas renderer: `view.ts` (turns and zooms the map to fit), `world.ts` (plants the scenery), `life.ts` (sheep, birds, smoke), `fx.ts` (sparks, gold numbers), lighting moods, units
- `src/ui/`: React HUD, build menu, notice and results scroll

Add `?time=day`, `?time=dusk` or `?time=night` to the URL to preview a lighting mood.

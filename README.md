# Daily Keep

A daily tower defense game in isometric pixel art. Every day brings one new siege, the same for every player, and you get 5 tries to set your best score.

```bash
npm install
npm run dev       # open the full-page kingdom
npm run sprites   # export sprite PNG strips to public/sprites/
npm run simulate  # bot plays a siege headless (balance check): npm run simulate -- <seed> [archers]
```

See [docs/DESIGN.md](docs/DESIGN.md) for the design.

- `src/game/`: game rules: daily seed, map layout, waves, combat, saved tries
- `src/art/`: art drawn in code (environment, castle, placeholder characters)
- `src/render/`: canvas renderer (terrain, forest, lighting moods, units)
- `src/ui/`: React HUD, build menu, notice and results scroll

Add `?time=day`, `?time=dusk` or `?time=night` to the URL to preview a lighting mood.

# Daily Keep

A daily tower defense game in isometric pixel art. Every day brings one new siege, the same for every player, and you get 5 tries to set your best score.

```bash
npm install
npm run dev       # open the full-page kingdom
npm run sprites   # export sprite PNG strips to public/sprites/
```

See [docs/DESIGN.md](docs/DESIGN.md) for the design.

- `src/art/`: sprites drawn in code (towers, enemies, dragon boss, scenery)
- `src/render/`: canvas renderer (isometric field, road, animation)
- `src/ui/`: React HUD laid over the world

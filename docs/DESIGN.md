# Daily Keep — Design Doc (v0.1)

A daily tower defense game in isometric pixel art. Every day there is one new siege, the same for every player. You get **5 tries** to set your best score.

---

## 1. Vision

- **Short daily sessions:** one map a day, 5 attempts, 2–5 minutes per attempt.
- **The page is the world:** no game box inside a web page. The kingdom fills the whole browser window, and every piece of UI looks like part of that world (inspired by the full-page presentation of krillion.io).
- **Your sky, your kingdom:** the weather and time of day in the scene match the player's real local weather.
- **Fair:** every player gets the same map, waves and rules. Weather is cosmetic only.

---

## 2. Visual style

| Element | Direction |
|---|---|
| Reference | Painterly 16-bit fantasy: weathered stone, red tile roofs, olive grass, dark pines, rocky crags, billowing clouds over blue mountains |
| Colour rules | One earthy palette (`src/art/palette.ts`) sampled from the reference. Hard sun from the upper left, warm ochre lights, and every shadow falls to the same near-black ink. Saturated colour is kept for roofs, flags, water and magic. Imported characters and the menus are graded to match |
| Texture | Clusters, not smooth gradients: leaf sprigs over dark hollows, rubble masonry with pitted joints, upright rock slabs |
| Projection | 3/4 top-down pixel art (2.5D), fixed camera. The map is a fixed 360×640 world, so every screen gets the same layout. Wide screens show it turned a quarter turn (enemies march left to right, castle on the right) so everything is drawn 2–3× larger; distances and rules are identical |
| Pixel scale | Art drawn at 1x, enlarged by a whole number, then fitted to the screen exactly, so the battlefield always fills the page |
| Depth tricks | Tall towers, drop shadows, raised road and plots, parallax clouds, sorting by y position |
| Overlay | Subtle CRT scanlines and a soft vignette over the whole page |
| Font | Pixel / monospace font with wide letter spacing for labels ("DEPTH"-style small caps) |
| HUD | Small dark rounded pixel panels with bright accent numbers, kept to the corners |
| Motion | The world is always alive: clouds drift, banners wave, smoke rises, torches flicker |

### Page layout (portrait first, also works in landscape)

```
┌──────────────────────────────┐
│ [GOLD 120]  ■■■□□  [SCORE 0] │  ← HUD panels; ■ = tries left (banners)
│ ☰                        🔊  │
│      ☁        SKY      ☀/🌧   │  ← weather layer (real local weather)
│    ⛰  enemy spawn (pass)     │
│      ╲╲  road winds down ╱╱   │
│        ╱╱   tower plots ╲╲    │  ← battlefield (isometric)
│          ╲╲          ╱╱       │
│            🏰  THE KEEP        │
│  village / fields / river    │
├──────────────────────────────┤
│        [ DEFEND  ▶ ]         │  ← main action, bottom center
└──────────────────────────────┘
```

- On portrait phones the road runs **up the screen** to the castle at the top.
- On wide screens the same map is turned a quarter turn: the road runs sideways to the castle, which stands on the right or the left depending on the day. The action bar sits in the bottom corner below it.
- A thin wave ruler runs down the right edge (`W1 … W10`) to show progress, like a depth gauge.

### UI built into the world

| Function | In-world form |
|---|---|
| Today's siege (date, region, #) | Parchment notice nailed to a signpost |
| 5 tries | 5 banners on the keep wall; each lost try lowers one |
| Start / next wave | Bottom button styled as an iron-bound plank: `DEFEND ▶` |
| Build menu | Small wooden popup next to the tapped plot |
| Results / share | Royal proclamation scroll that unrolls |
| Weather info | Herald line: "Rain over the kingdom today" |
| Settings / sound | Tiny corner icons (☰, 🔊) |

Screen changes are camera moves (pan or zoom) inside one continuous world, never hard page loads.

---

## 3. Core loop

1. Open the page and see today's kingdom, the notice and the remaining banners.
2. Tap `DEFEND` to start an attempt with the starting gold, and choose one power for the siege.
3. Build or upgrade towers on fixed plots, then start a wave (or wait for the timer).
4. After each wave you hold, pick one of three reward cards.
5. Survive 10 waves (a warlord in wave 5, the dragon in wave 10), or the keep falls.
6. The scroll shows this attempt's score, your best score today and tries left.
7. Share an emoji result card, for example:
   ```
   Daily Keep #142 🌧  4/5 tries
   🏰 Best: 18,420
   🟩🟩🟩🟩🟩🟩🟩🟨🟥⬛
   ```

---

## 4. Daily system

- **Seed:** the player's local date, `YYYY-MM-DD`, hashed into a PRNG seed (e.g. mulberry32). Everyone on the same date gets the same siege.
- **Reset:** at the player's local midnight, like Wordle.
- **Siege number:** days since launch day.
- **Saved data:** `localStorage` only, under a key such as `dailykeep:v1:<date>` → `{ triesUsed, bestScore, attempts: [...] }`.
- **Tries:** an attempt counts the moment it starts, so refreshing doesn't give a free retry.
- Streaks and stats (days played, best ever) are also kept in `localStorage`.
- **Chronicle** (`src/ui/Chronicle.tsx`): a calendar of past days with the best result of each, and the badges. A past day can be played again as free practice.
- **Badges** (`src/game/badges.ts`): 17, won only in the day's own siege or the weekly challenge, kept in the browser with the date. The results show new ones, the days in a row and what comes tomorrow.
- **Sharing:** the result text ends with a link to the game. The link shows `public/share.jpg` (its full address comes from Netlify's `URL` when building). `public/manifest.webmanifest` lets phones put the game on the home screen.

### Weekly challenge

- One siege from Monday to Sunday with a rule of its own (`WEEKLY` in `src/game/twists.ts`), such as five heroes at most, a dragon every third wave, or a castle with five hearts. Its key is `w` and the Monday's date (`w2026-12-21`).
- Five tries for the whole week, a best score of its own and its own tab on the friends board. It does not touch the day's tries or the days in a row.
- Each rule carries a `might` that makes enemies tougher or softer, so all of them end up about as hard as a normal day. After changing one, run `npm run balance` and look at the `careful@<rule>` rows.

### Friends board

- A **group** is a random six-letter code; anyone with the code or the link (`/?group=CODE`) can join with a name. No accounts. Nothing is sent before a player joins.
- **Same rules everywhere:** a wave runs in fixed steps of 10 ms whatever the screen or speed, and positions are rounded, so the same moves always give the same siege (`src/game/replay.ts`). Never use `Math.random`, clocks or unrounded sines in `src/game`.
- **Cheating:** the browser sends the moves of the day's best siege, about 2 KB. The server plays them again and stores its own result; a score that is only claimed is ignored. The board cannot see how many tries someone used, because tries are kept in the browser.
- **Storage:** Netlify Blobs, one entry per group with its members, the last 7 days and the last two weekly challenges. Members who have not played for 45 days are dropped. Leaving removes the player's name and scores. A player is known by a random secret in their browser, stored only as a hash.
- **New rules in the middle of a day:** scores already stored stay; a siege played with the old rules is refused if it no longer works out.

---

## 5. Daily map generation

Generated from the seed and checked for playability:

A day's **stage** (`src/game/stage.ts`) is put together from parts. Each part is dealt from its own shuffled deck by the siege number, so nothing repeats two days running, every card comes round before one returns, and the pairings hardly ever repeat. Everyone meets the same stage.

- **Road (16 shapes):** one road (winding, switchbacks, hairpins, straight charge, lakeside, steps, zigzag, flank, horseshoe) or several (fork, crossroads, two roads, three roads, side road, short cut, braided road). A shape is a list of rough corners in `layout.ts`; smoothing turns them into bends, none tighter than a radius of 28. Every road is a *lane* from the edge to the gate, and lanes may share stretches. Side entrances come from the right of the upright map only, because its left side is the horizon on wide screens.
- **Several roads:** on two roads, three roads and the side road the waves choose; red arrows show the next wave's roads while building. On the others every wave uses both arms, except the first. The short cut is for goblins only.
- **Place (9):** meadow, forest, farmland, village, marsh, mountain pass, ruins, moor, old camp. It decides what stands about, colours and how hilly the land is (section 11).
- **Something special (5, or nothing on a quarter of the days):** a river with a plank bridge or deep mud (enemies walk at 60%), old paving (140%), a tar pit (oil burns twice as long there), an old shrine (a hero beside it hits a quarter harder, not knights).
- **Castle (3 sizes, 9 places):** a small keep, the castle, a great fortress. It stands further left, right, forward or back, and on wide screens on the right or the left (`SEATS`, `Stage.left`). The top of the road leans over to wherever the gate is. Size is looks only; the road before the gate is a little longer or shorter.
- **Fairness:** `might` scales the health of walking enemies for each road shape and `purse` adds starting gold where two places must be held, so that the careful bot wins about half its sieges on every shape. Check with `npm run balance -- 100 1 careful@fork,careful@braid` after changing a shape.
- **Hills:** the road climbs to a crest between bends and dips in them (`Layout.hills`). `src/render/relief.ts` lifts the ground and everything on it; raised road rests on a stone bank, sunken road runs in a cut, slopes are lit from the upper left. Height also counts in the rules, always taken from the map and never from the screen, so tall and wide screens play the same: enemies walk slower uphill and faster downhill (`HILL.climb`), and heroes on high ground reach 15% farther. Those spots (at most about two in five) carry two gold chevrons.
- **Hero spots:** 8–16 beside the road, never under the castle or in the water.
- **Daily twist (one per day, same for everyone):** one extra rule, listed in `src/game/twists.ts`. Every fifth day has the twist of that day's season (dry heat, thick fog, hard frost, fresh recruits); the days between take turns with goblin rush, lean treasury, two dragons and iron legion. A twist gives something and takes something, so no day is much easier: over 100 sieges each, the careful bot wins between about 45% and 60% on every one of them. Goblins pay the most gold for their strength, so a day with more of them must pay less elsewhere. It stands on the parchment before the siege and under the wave counter. While developing, `?twist=<id>` shows another one.
- **Checks:** a version of the map with a kink in the road, no room for the river or too few spots is thrown away and drawn again.
- **Shuffle (temporary):** a button on the parchment, in the corner and on the results opens a random stage. It is free practice: it never uses a try or touches scores and the streak. The number on the parchment opens the same stage again with `?stage=<number>`. While developing, `?shape= ?place= ?feature= ?season= ?twist= ?seat=0..8 ?left=0|1` swap one part.

---

## 6. Defenders (v1)

Defenders are people placed on fixed spots beside the road, not buildings.

| Defender | Role | Cost | Notes |
|---|---|---|---|
| Archer | Fast single target | 70 | Hits ground and flying |
| Mage | Arcane blast, splash | 100 | Ignores armour, breaks plate; ground only |
| Ice Wizard | Slow + light damage | 70 | Slows 50–65%; hits flying |
| Knight | Blocks the road | 80 | Leaves his spot for the nearest piece of road and holds a few enemies there. They wear him down; beaten, he rests 9 seconds at his spot. Cannot touch flyers |

Each has 3 levels, and the third is a choice between two trainings, each with its own outfit:

| Defender | Either | Or |
|---|---|---|
| Archer | Longbow: slow, heavy, far-reaching shots | Twin shot: two quick arrows at two enemies |
| Mage | Firestorm: a much wider blast | Hexer: cursed enemies take 50% more damage from everyone |
| Ice Wizard | Deep freeze: stops one enemy for a moment | Blizzard: slows a whole group |
| Knight | Warden: holds a crowd behind a tall shield | Champion: sweeping blows hit everyone he holds |

**Masteries:** once wave 5 is held, a fully trained hero can take one last, dear step. It follows from the training chosen before:

| Training | Mastery |
|---|---|
| Longbow | Sharpshooter: every third arrow does triple damage, through armour and shields |
| Twin shot | Arrow storm: four arrows at four enemies |
| Firestorm | Wildfire: the road burns where the blast lands |
| Hexer | Doomcaller: whoever dies cursed bursts and hurts the others around |
| Deep freeze | Shatter: frozen enemies take much more damage |
| Blizzard | Endless winter: every fourth shard freezes the whole group |
| Warden | Iron wall: holds a bigger crowd and is back on his feet after 3 seconds |
| Champion | Executioner: badly hurt enemies fall in one blow, bosses excepted |

**Aim:** tapping an enemy marks it, and every hero who can reach it shoots there first. Tapping again takes the mark away.

**Boiling oil:** once a wave runs, the castle can throw a pot at any stretch of road. It ignores armour and burns for a few seconds, then needs 38 seconds of battle to heat up again.

**Power** (`src/game/powers.ts`): chosen once before the first wave. One use, and one more after every fifth wave held.

| Power | What it does |
|---|---|
| Arrow rain | Volleys on one stretch of road for 2.4 seconds. Hits flyers too, armour stops most of it |
| Castle guard | Two guards block a piece of road for 15 seconds |
| Winter bell | Freezes everyone on foot for 2.6 seconds; bosses only slow down |

**Reward cards** (`src/game/boons.ts`): after each wave the player picks one of three: one for the heroes, one for the castle, one for the purse. The three offered after a given wave are the same for everyone that day; they last for the attempt and stack. The next wave is shown while choosing.

**Heroic siege:** opens for the day once the siege is won. Three more waves (a second warlord in wave 12, another dragon in wave 13) and points count 1.5×. It uses one of the five tries. Good bots win it about one time in five.

Dismissing refunds 70%. Exact numbers live in `src/game/config.ts`.

**Balance target:** a careful player wins about half of their tries, so most people beat the siege within the day's five. Archers alone rarely win, a team without a mage rarely wins, few win without preparing for the dragon, and picking cards at random does worse than choosing. `npm run balance` plays many days with bots of different skill and shows how often each wins and where hearts are lost; run it after any change to the rules. Nothing in the rules is random at play time.

## 7. Enemies (v1)

| Enemy | Trait |
|---|---|
| Goblin | Fast, low health, comes in swarms |
| – red hood (wave 3 on) | Sprints when hit |
| – cutpurse with a sack (wave 4 on) | Takes gold at the gate instead of hearts; killed on the way he pays well |
| – shaman with a staff (wave 6 on) | Heals everyone around him. Mark him |
| Orc | Medium speed, armored, solid health |
| – iron orc (wave 5 on) | Arrows bounce off until a mage breaks the plate |
| – wolf orc (wave 7 on) | Everyone near it walks faster |
| – shield orc (wave 8 on) | His shield stops arrows from the front for all close by. Magic, oil, a knight's grip or a freeze gets past it |
| Cyclops | Slow, heavy armour (arrows barely scratch it); its club smash stuns nearby defenders |
| – pale cyclops (wave 9 on) | Cannot be slowed or frozen |
| **Warlord** (wave 5) | Enemies inside his circle take half damage. Slow, tough, costs 6 hearts |
| **Boss: Dragon** (final wave) | Flies, so it ignores the road and goes straight for the keep. If it gets there, the keep falls. Its fire stuns the best-trained defender in reach. Only Archer and Ice Wizard can hit it |

The wave mix comes from the seed and an overall difficulty budget per wave.

## 8. Scoring

```
score = Σ(enemy kill value)
      + wave clear bonus × wave number
      + keep HP left × 100
      + gold left × 1
      + perfect bonus (no keep damage) 2,000
```

Losing still scores everything earned up to that point, so every try counts toward your best.

---

## 9. Weather and time of day

- **Location:**
  1. Rough place from our own `/geo` (`netlify/edge-functions/geo.js`): Netlify already knows it from the request, so there is no permission prompt and no other location service.
  2. If anything fails: clear sky. Time of day always comes from the device clock.
  3. Not built: precise location from GPS behind a button.
- **Weather:** Open-Meteo `current` API (free, no key): only `weather_code` is asked for.
- **Mapping:**

| Condition | Scene |
|---|---|
| Clear | Sun, light shimmer, birds |
| Cloudy | More or darker clouds, flat lighting |
| Rain / drizzle | Rain and splashes, grey sky, darker tint; falls as snow on a winter land |
| Thunderstorm | Heavier rain, thunder, one soft swell of light every 11–25 s (none with reduced motion) |
| Snow | Snowflakes, grey sky |
| Fog | Drifting mist, thick at the horizon and thin over the road |
| Night (`is_day = 0`) | Dark blue tint, lit torches and windows, stars |

- **Code:** `src/weather/weather.ts` finds it, `src/render/weatherLayer.ts` draws it over the finished scene. Preview with `?weather=rain` (cloudy, storm, snow, fog, clear).
- **Gameplay effect:** none. Weather is visual only, to keep things fair.
- **Privacy:** coordinates are rounded to about 0.1° and never stored. Only the kind of weather is cached for 30 minutes.

---

## 10. Tech stack

- **React + TypeScript + Vite.**
- **World rendering:** one full-window `<canvas>` (2D context) with `imageSmoothingEnabled = false` and whole-number scaling. The game loop runs outside React, with a fixed timestep (`requestAnimationFrame`).
- **UI:** React components layered over the canvas (HUD panels, notice, build menu, scroll). The game engine and React communicate through a small store (e.g. Zustand) or an event emitter.
- **Effects:** weather particles and the CRT scanlines in the canvas or as CSS overlays.
- **Storage:** `localStorage`; the friends board uses Netlify Blobs.
- **Deploy:** Netlify (edge function for the weather, function for the friends board).

```
src/
  engine/      game loop, entities, pathing, combat
  daily/       seed, PRNG, map generation, wave generation
  render/      iso projection, sprite atlas, depth sorting, particles
  weather/     location, Open-Meteo client, scene mapping
  ui/          React HUD and in-world components
  storage/     localStorage persistence
  assets/      sprites (placeholders → final art)
```

---

## 11. Art pipeline (placeholders → generated sprites)

- **Scale:** a hero is 52 px tall and everything else is sized against that. Doors 34, cottage 97, windmill 116, grown trees 90–125, young trees 55–70, lantern 45, fence 23, sheep 22, castle gate 47. If heroes change size, change these too. Draw new sizes; never stretch a sprite.
- **Depth:** the sun is front-left, everywhere. Far things are smaller and veiled in the mood's `HAZE` colour in flat steps (`airAt` in `terrain.ts`), never blurred. Ground has swells and rocky ledges, which keep away from the road, defender spots and buildings. Everything standing throws a long shadow to the right (`dx`/`dy` on a shadow). Buildings show two sides: a lit front and a shaded gable, with doors and windows set back. Dark leaves along the bottom edge frame the view but never cover the road or a defender spot.
- **Hero levels:** `src/art/heroes.ts` re-tints the original painting and adds rough cloth and fur. Each level must be obvious at game size: a new main colour at every level, a close collar at level 2, a slightly larger one and a narrow cloak at level 3. A master keeps his clothes and carries a torn pennant in his training's colour. Keep the body lean and believable: worn, muted, no bulky shoulders, shiny gold, horns, wings or floating props. Archer: green scout, steel helmet and breastplate, black steel with bear fur and an oxblood cloak. Mage: purple, wine red with fur, black with raven feathers. Ice wizard: blue, navy with wolf fur, pale robe with snow fur and a navy cloak. Knight: he has no video yet, so `dressKnight` paints mail, helmet, sword and shield over the archer's body; brown cloth, then ochre, then pale with a tall shield (Warden) or rust red with a long blade (Champion). If a hero video is replaced, check the first-frame positions in `POSES`.
- **Warband:** each walking enemy has three to five looks (`src/art/warband.ts`), decided when the wave is generated, so everyone sees the same ones. Seven looks mean something (section 7); the others are for the eye only. The panel before each wave shows who comes and explains a trait the first time. Same rules as the heroes: worn, dull, close-fitting. The warlord is cut from the orc's video at a larger size and dressed in `warlordFrame`.
- **Fights:** mage and ice wizard cast with frames made from their own painting (`src/art/cast.ts` leans whole rows of pixels, nothing is stretched). Blows push enemies back a few pixels, for the eye only. Each kind falls in its own way (`src/render/fall.ts`); whoever dies frozen shatters. A boss's fall runs in slow motion, and the results wait for it.
- **Lands:** each day has a season (summer, autumn, winter, spring) and a landmark (windmill, chapel, watchtower) and a place, dealt with the stage and dressed in `src/art/lands.ts`. `PLACE_LOOKS` says how each place differs from open meadow: tints, how open the woods are, ponds, fields, cottages, rocks, and which things from `src/art/relics.ts` stand about (arches, pillars, standing stones, tents, carts, wells, scarecrows). A season swaps the greenery ramps, roofs, flowers and falling leaves; winter also settles snow on anything facing the sky. Looks only, apart from how hilly a place is. Preview with `?season=winter&landmark=chapel`.
- **Countryside** (looks only, never the rules): the river and ponds have uneven banks, gravel, shallows and reeds; the marsh has puddles and low mist (`wet`). Turf wears through to soil (`worn`), long grass grows in swathes, not everywhere, or the road gets hard to read. Paths run from every door to the road (`tracks` in `world.ts`). Sheds, stalls, gardens, washing, boats and rock outcrops are in `src/art/homestead.ts`, hens, herons, deer and crows in `src/art/critters.ts`. The same thing should not stand twice side by side. Deer keep well away from the road, and nothing tall stands behind the castle. Mountains and hills are a layer of their own in front of the clouds.
- **Castle:** three builds from the same towers and walls (`stonework` in `src/art/scenery.ts`), never one picture stretched, so its pixels always match the rest.
- **v0 (now):** pixel art drawn in code (`src/art/`) with a shared palette, light from the upper left and automatic outlines. `npm run sprites` exports every sprite as a PNG strip to `public/sprites/` with `sprites.json` frame data.
- **Later:** swap in real sprite sheets with no code changes, by following this spec:
  - Tiles: 32×16 px iso diamond (tile surface), 32×24 including side depth.
  - Towers: 32×48 px, anchor at bottom center, 3 levels each.
  - Enemies: 16×16 px, 2 directions (down-left, down-right; mirrored for the others), 4-frame walk.
  - Palette: a limited palette of about 32 colors shared across all art.
  - Sprites are packed into an atlas with a JSON frame map.

---

## 12. Sound and first steps

- **Sound** (`src/audio/`): made in code from waves and noise, no files. `synth.ts` holds every sound, `music.ts` writes a tune from the day's seed (drums join during a wave), `sound.ts` plays them. Browsers allow sound only after the first tap. The same sound has a least gap between two plays, so a crowd never turns into a roar.
- **First siege** (`src/ui/FirstSiege.tsx`): a new player follows an arrow through the first wave: two heroes, start, oil. The game waits while oil is explained. A wrong tap never breaks it, `Skip` ends it, and it never comes back. The power is chosen after that wave instead of before it.
- **Tips** (`src/ui/guide.ts`): eleven one-line tips, each shown once at the moment it matters, then remembered in the browser. A new rule needs a new tip or a line in the wave preview.

## 13. Milestones

1. **M0 — Skeleton:** Vite + React + TS app, full-window canvas, iso projection, placeholder tiles, CRT overlay.
2. **M1 — Daily map:** seeded generation of the road, plots and region from the date.
3. **M2 — Combat:** enemies follow the road, 5 towers, waves, keep HP, gold.
4. **M3 — Daily rules:** 5 tries, scoring, results scroll, `localStorage`, share card.
5. **M4 — Weather:** IP and GPS location → Open-Meteo → weather and night scenes.
6. **M5 — Feel:** in-world UI polish, camera transitions, sound, mobile tuning.
7. **M6 — Art:** replace placeholders with final sprites.

## 14. Decisions

- Daily reset at the player's local midnight (like Wordle).
- Music on by default, with a mute button in the corner. A quiet lute and flute instead of chiptune, to fit the painted look.

## 15. Open questions

- Should the share card use emoji wave squares, or a small screenshot?

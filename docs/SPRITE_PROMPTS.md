# Character sprite prompts

The environment stays code-drawn. Defenders and enemies get generated with a pixel-art tool (PixelLab, Retro Diffusion or similar), then cleaned up and wired in by script.

## 1. Rules for every character

Paste this **style block** at the start of every prompt:

> 16-bit pixel art game sprite, detailed SNES-era fantasy JRPG style, 3/4 top-down view, character facing right, full body, realistic proportions (not chibi), crisp pixels, no anti-aliasing, limited palette, light from the upper left, shadows shifted toward cool teal and purple, highlights warm, dark purple selective outline (#141028) instead of black, transparent background, centered, feet near the bottom of the frame

Settings to keep the same for every sprite:

| Setting | Value |
|---|---|
| View | 3/4 top-down, facing **right** (the game mirrors for left) |
| Light | upper left |
| Outline | dark purple `#141028`, selective (lighter where lit) |
| Background | transparent |
| Frame size | see table below; keep the character the **same size in every frame** |
| Feet | bottom-center of the frame, about 4 px above the bottom edge |

Frame sizes, so characters match the world's scale:

| Character | Frame | Body height |
|---|---|---|
| Archer, Mage, Ice Wizard, Knight | 64 × 64 | ~46 px |
| Goblin | 48 × 48 | ~30 px |
| Orc | 64 × 64 | ~44 px |
| Cyclops | 96 × 96 | ~78 px |
| Dragon (flying) | 160 × 128 | wingspan ~150 px |

Optional palette anchors, so characters sit well with the environment:

- Greens `#e2f08a #b0d85a #78b444 #4c8c3e #2e6a3e #1c4a3c`
- Teals `#78d0a8 #46a890 #2e8080 #215c66`
- Stone `#eeeaf0 #c8c4d4 #a09cb4 #7a7894 #575674`
- Skin `#fff0d8 #f8cca8 #e0a080 #b87464 #8a5052`
- Leather `#d8a878 #b07c56 #86583e #603c30`
- Gold `#fff8c0 #ffe070 #f0b040 #c07c2c`

## 2. Animations needed

| Character | Animations (frames) |
|---|---|
| Archer | idle (4), attack: draw + release (4) |
| Mage | idle (4), cast (4) |
| Ice Wizard | idle (4), cast (4) |
| Knight | idle (6), walk (8), attack (6) |
| Goblin | walk (6), death (4) |
| Orc | walk (6), death (4) |
| Cyclops | walk (6), death (4) |
| Dragon | fly (6), fire breath (4), death (4) |

Start with **idle** or **walk** for each character. That single animation is enough to judge the style before generating the rest.

## 3. Prompts

### Defenders

**Archer**
> [style block] Elven ranger archer, slim, forest-green hooded cloak over brown leather armor, quiver of red-fletched arrows on the back, longbow held in the left hand, leather bracers and tall boots, calm alert stance, face partly shadowed by the hood

- *attack:* drawing the longbow to full draw, then releasing the arrow, string snapping forward

**Mage**
> [style block] Arcane battle mage, deep violet robes with gold trim and runes, hood up with a glowing violet eye, one hand raised holding a floating glowing purple orb of arcane energy, wide sleeves, belt with a small spellbook

- *cast:* the orb swells and flares bright purple, then the arm thrusts forward to launch it, faint rune circle glowing at the feet

**Ice Wizard**
> [style block] Old frost wizard, long white beard, tall pointed deep-blue hat with a silver snowflake, flowing blue robes with icy white trim, frost on the hem, wooden staff topped with a glowing pale-cyan ice crystal, a thin layer of frost on the ground at his feet

- *cast:* raises the staff, the crystal flares with a ring of ice shards and snowflakes

**Knight** (still needed, and the only hero without a painting; the game dresses up the archer's body for now)

Made the way the archer was: one still picture first, then three short videos that all start from that same still.

*Still picture*
> 16-bit pixel art game character, detailed SNES-era fantasy JRPG style, painterly pixel shading, full body, realistic lean proportions (not chibi), standing in 3/4 view facing right, light from the upper left, dark outline. A weathered human knight: worn steel plate over chainmail, dented open-faced helmet with chainmail around the neck, short faded ochre surcoat over the armor, narrow ragged ochre cape behind him, brown leather belt with pouch and scabbard, steel greaves over leather boots. In his right hand a plain steel longsword held low and away from the body, on his left arm a battered wooden heater shield with an iron rim. Calm, tired, alert. Muted, dirty, believable colors, nothing shiny or golden. Plain flat solid magenta background (#FF00FF), no ground, no shadow, no text, whole body, sword and shield inside the picture with empty space around them

*Videos from that still: 3 seconds, 1280 x 720, camera locked, magenta background unchanged*

- `knight_idle.mp4`: He stands in place and breathes calmly, shoulders rise and fall, the cape moves gently, the sword tip dips a little. Feet do not move. Seamless loop.
- `knight_walk.mp4`: He walks in place to the right with a steady heavy march, full steps, knees bending, shield held in front, cape swinging behind. He stays in the center of the picture. Seamless loop.
- `knight_attack.mp4`: He raises the sword over his shoulder, steps forward and swings it down hard to the right in one fast cut, then returns to the starting pose. No sparks, no glow, no motion trail.

### Enemies

**Goblin**
> [style block] Small sneaky goblin raider, olive-green skin, huge pointed ears, long hooked nose, glowing yellow eyes, wicked grin, ragged brown leather tunic with a rope belt, rusty curved dagger, hunched forward, running

- *walk:* fast scampering run cycle
- *death:* tumbles backward and fades into smoke

**Orc**
> [style block] Brutal orc warrior, grey-green skin, heavy jaw with tusks, red glowing eyes, black topknot, bare muscular chest with a leather harness, one steel pauldron, bone belt buckle, large double-bladed battle axe held over the shoulder

- *walk:* heavy stomping march
- *death:* drops to the knees and falls forward

**Cyclops**
> [style block] Hulking cyclops giant, tan weathered skin, single large yellow eye, short horn on the forehead, big belly, crude fur loincloth with a rope belt, carrying a huge studded wooden club, slow and heavy

- *walk:* slow lumbering walk, club swinging
- *death:* topples backward and the ground shakes

**Dragon (boss)**
> [style block] Fearsome red dragon flying, crimson scales with darker back plates, golden-cream belly plates, large leathery wings with dark membranes, curved bone-white horns, glowing golden eyes, embers in the mouth, long tail with a spade tip, side view in flight

- *fly:* full wing-flap cycle
- *fire breath:* rears its head and breathes a cone of fire forward
- *death:* wings fold and it spirals down

## 4. Delivering the files

Put the raw files in `art/raw/`, one file per animation, named `<character>_<animation>.png`, for example:

```
art/raw/archer_idle.png
art/raw/archer_attack.png
art/raw/goblin_walk.png
art/raw/dragon_fly.png
```

Frames side by side in one strip, or separate files (`goblin_walk_1.png`, `goblin_walk_2.png`, …). Either works. Don't worry about small size or color differences: the cleanup script fits every image to the exact frame size, snaps it to a clean pixel grid, maps colors toward the palette, removes the background and lines up the feet.

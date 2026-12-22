# Wirebound, rebuilt

A neon wireframe beat 'em up across six eras, written again from an empty folder with Claude Opus 5.6.
No code comes from the first version in `games/wirebound/`, which is still there to compare.

```bash
npx serve games/wirebound-opus56
```

There is no build step and there are no asset files: every character, weapon, building, sound and tune
is made by code. three.js r187 loads from jsDelivr.

## Playing

| | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Move, in depth too | WASD or arrows | Left stick or D-pad | Left thumb |
| Light attack | J or Z | X | Hit |
| Heavy attack | K or X | Y | Heavy |
| Jump | Space | A | Jump |
| Dash | L, C or Shift | B | Dash |
| Burst, when the bar is full | I, V or E | RB | Burst |
| Change weapon | Q or Tab | LB | Swap |
| Pause | Esc or P | Start | II |

- **Combos:** light attacks chain into a finisher. After two light hits, a heavy attack is a stronger ender.
- **Launch:** a heavy attack on its own throws enemies up. Jump after them, or press heavy in the air to dive.
- **Perfect dodge:** dash as a hit lands. Time slows and your next hits do 50% more damage.
- **Return shots** by swinging at them. **Break shields** with heavy attacks.
- **Bosses** have a guard bar under their health. Empty it to stagger them. At half health they get new attacks.

| Pickup | What it does |
|---|---|
| Heart | +30 health. At full health it adds 15 shield instead |
| Feast | Full health. At full health it adds 40 shield instead |
| Shield | +50 shield, a bubble that absorbs hits |
| Fury | +60% damage for 12 seconds |
| Extra life | +1 life |
| Weapon | You start each era with the worst one. Better ones drop after fights 1, 3 and 5 |

| Era | Enemies | Boss |
|---|---|---|
| Bloomvale, 1247 AD | Goblin, Knight, Archer | The Thorn King |
| Cogsmoke Yard, 1888 | Clockwork Soldier, Steam Brute, Gyro Drone | Brass Colossus |
| Neon Spire, 2299 | Android Trooper, Cyber Ninja, Riot Mech, Hover Drone | OMEGA-9 |
| Glimmerwood, once upon a time | Sporeling, Wisp Pixie, Bramble Witch, Bark Troll | Queen Mycelia |
| Aetherpolis, 1931 | Tin Sentry, Ray Gunner, Rocket Bandit, Deco Golem | The Iron Mayor |
| Starfall Armada, 4012 | Void Legionnaire, Blade Acolyte, Siege Sentinel, Seeker Probe | Vharos |

All eras are open from the start. Glow (soft, strong, off), reflections, shake and volume are in Settings.

## How it is built

| File | Job |
|---|---|
| `src/game.js`, `eras.js`, `moves.js` | The rules and all tuning numbers. No three.js and no page access, so node can play them |
| `src/bot.js` | A simple player for tests |
| `src/sculpt.js`, `wire.js` | Curved surfaces with contour lines, and the one material that draws them |
| `src/rig.js`, `motion.js` | Skeleton, poses, steps tied to distance walked, cloth and hair |
| `src/hero.js`, `face.js`, `cast.js`, `parts.js`, `weapons.js` | Kai, the enemies, the bosses, the weapons |
| `src/scenery.js`, `render.js` | The six streets, sky, reflective floor, glow, camera |
| `src/view.js`, `fx.js`, `feel.js` | Game state to pictures, effects, and what each event looks and sounds like |
| `src/audio.js`, `input.js`, `hud.js`, `icons.js`, `main.js` | Sound, controls, HUD, menu pictures, screens and loop |
| `gallery.html` | Development page that draws any character from any angle |

The rules time every hit from the same numbers the animations use (`moves.js`), so what you see is what connects.

## Tests

```bash
node tests/balance.mjs 8 0.6 normal   # the bot plays every era in node: runs, skill, difficulty
node tests/playtest.mjs desktop       # real key presses in a headless browser (needs Playwright)
node tests/playtest.mjs eras          # every boss on screen, draw calls and triangles
node tests/playtest.mjs phone         # touch controls
```

`__game` in the console has `start(era)`, `auto()` (let the bot play), `god()` and `skip(seconds)`.

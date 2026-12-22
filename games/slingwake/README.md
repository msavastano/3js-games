# Slingwake

Zero-gravity arena battles for two crews. There is no floor and nothing slows you down, so you
swing on an energy tether, kick off the walls and ride the arena to build speed. Speed is your
weapon: the faster you fly, the harder your bolts hit, and past a point you can ram a rival out
of the air.

```bash
npx serve games/slingwake
# or: python3 -m http.server -d games/slingwake
```

No build step: `index.html` + ES modules, three.js r187 from a pinned CDN import map. All models,
textures, sound and music are generated in code.

## How a match works

- Knock a rival out and they drop a **cinder**. Fly through it to score 1. Their crew can grab it
  first to save the point and get some guard back, so a knockout alone is not enough.
- Every so often a light column marks a **Heart Cinder**, worth 3 to whoever takes it.
- First crew to the target wins. A tie at the bell goes to overtime, next point wins.
- **Rush** is the ring around your sight. It fills with speed, multiplies bolt damage up to 2.35x,
  and past halfway you can ram. Two flyers who ram each other bounce apart.
- Knocked-out flyers are back in about four seconds. Guard refills if you avoid hits for a while.

## Controls

| Action | Mouse and keyboard | Gamepad | Touch |
|---|---|---|---|
| Look | Mouse or arrows | Right stick | Drag on the right |
| Jets | <kbd>WASD</kbd>, <kbd>R</kbd>/<kbd>F</kbd> up and down | Left stick | Drag on the left |
| Coilbow | Left click or <kbd>J</kbd> | RT | FIRE (also fires by itself on a lock) |
| Tether, let go to sling | Hold right click or <kbd>K</kbd> | LT | TETHER |
| Boost | <kbd>Shift</kbd> | LB | BOOST |
| Kick off a surface, or dodge in the open | <kbd>Space</kbd> | A or RB | KICK |
| Roll | <kbd>Q</kbd> / <kbd>E</kbd> | D-pad | |
| Turn to the nearest rival (hold to keep facing them) | <kbd>C</kbd> | X | Find |
| Change camera | <kbd>V</kbd> | Y | Cam |
| Pause, mute | <kbd>P</kbd> or <kbd>Esc</kbd>, <kbd>M</kbd> | Start | II |

Every rival has a marker with a distance: filled when you have a clear line, hollow when something is in the way,
and an arrow when they are off screen. The nearest is the largest. **Rival markers: Subtle** in the settings tones this down.

## The arenas

| Level | Shape | What is different | Rivals |
|---|---|---|---|
| 1. Hothouse Nine | A glass greenhouse sphere with a garden planetoid in the middle | Drifting water globes swallow bolts and refill your boost | The Brineguard, 3 a side |
| 2. The Long Organ | A crystal tunnel inside a comet | A gale runs down the core and back along the walls: free speed | The Glass Choir, 4 a side |
| 3. The Slag Crown | A foundry drum around a captive star | Gravity pulls you in, so you can orbit and sling; the star flares every 21 seconds | The Soot Court, 5 a side |

You fly Odessa Quill, captain of the Lanternjacks.

## Cameras

Four views: chase, shoulder, helmet and wide. On top of those, short action cams cut in for big
slings (a planted fly-by), knockouts and rams (a slow-motion orbit), and being knocked out (your
rival's victory shot). They slow time while they run. Settings can limit cuts to knockouts or turn
them off, and "Reduce camera motion" calms shake, blur, roll and field-of-view changes.

## Code layout

| File | What it does |
|---|---|
| `src/config.js` | All tuning, crews and levels |
| `src/arenas.js` | Arena shapes as distance fields, plus wind and gravity. One function serves collisions, bolts, tethers, line of sight and AI avoidance |
| `src/sim.js` | The rules, with no rendering: flight, tethers, bolts, rams, cinders, scoring. Emits events |
| `src/ai.js` | Rivals and crewmates. They fill in the same input a player does |
| `src/flyers.js` | Suits (one skinned mesh each), four crew helmets, four builds, procedural poses, the captain's scarf |
| `src/world.js` | Arena scenery, skies, light and reflections |
| `src/fx.js`, `src/post.js` | Trails, prows, particles, dust streaks; bloom and the speed lens |
| `src/camera.js` | Views, action cams, fly-in, menu director, slow motion |
| `src/hud.js`, `src/input.js`, `src/sfx.js` | Display, controls, synthesised sound and music |
| `src/main.js` | App states, frame loop, settings, flight tips, test hook |

`post.js` filters broken (NaN or infinite) pixels before bloom. Without that, a single one blacks out the whole
screen on real GPUs. In new shaders, keep the base of `pow` at zero or above: `pow(max(x, 0.0), n)`.

Quality is automatic: it lowers resolution, then shadows, then bloom if frames run long.

## Tests

```bash
node games/slingwake/tests/playtest.mjs            # real clicks, keys and touch; saves screenshots
node games/slingwake/tests/playtest.mjs desktop    # or one part: desktop, levels, phone
node games/slingwake/tests/balance.mjs 10          # autopilot matches per level
```

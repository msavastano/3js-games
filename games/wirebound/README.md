# Wirebound

A neon wireframe beat 'em up across three eras. The Time Grid has shattered: Kai, a spiky-haired
wireframe swordfighter, chases its three Time Shards through a legend-age garden, a steam-age
city and a neon future. The screen scrolls sideways, but you fight on a wide floor: step up and
down in depth to line up hits and slip out of attack lanes.

```bash
npx serve games/wirebound
# or: python3 -m http.server -d games/wirebound
```

No build step: `index.html` + ES modules, three.js r187 from a pinned CDN import map.

## Controls

| Action | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Move (left/right and in depth) | <kbd>WASD</kbd> / arrows | Left stick / d-pad | Drag on the left side |
| Attack (3-hit combo; air spin when jumping) | <kbd>J</kbd> or <kbd>Z</kbd> | X | ATTACK |
| Heavy (launches; big weapons add a special) | <kbd>K</kbd> or <kbd>X</kbd> | Y | HEAVY |
| Jump (also clears shockwaves) | <kbd>Space</kbd> or <kbd>C</kbd> | A | JUMP |
| Dash (brief invulnerability) | <kbd>Shift</kbd> or <kbd>L</kbd> | B / RB | DASH |
| Pause, mute | <kbd>P</kbd> / <kbd>Esc</kbd>, <kbd>M</kbd> | Start | II button |

## The eras

Each era is a scrolling level with five fights and a boss. The arena locks during a fight and
opens when the last wave falls. Beat the boss, grab its Time Shard, and the era is graded S to C
on time, damage taken and best combo. Cleared eras unlock on the menu.

| Era | Look | Foes | Boss |
|---|---|---|---|
| 1. Bloomvale, 1247 AD | Giant roses, crystal rocks, a castle under the moon | Goblins, Horned Knights (armored), Briar Archers | **The Thorn King**: sword combos, leaps with a shockwave, charges, summons |
| 2. Cogsmoke Yard, 1888 | Smokestacks, spinning gears, a clock tower, gas lamps | Clockwork Soldiers (lunge), Steam Brutes (armored, slam), Gyro Drones (flying) | **Brass Colossus**: steam beam lanes, rivet volleys, leaps |
| 3. Neon Spire, 2299 | Towers with billboards, flying cars, a ringed planet | Android Troopers (blaster bursts), Cyber Ninjas (dashers), Riot Mechs (armored), Hover Drones | **OMEGA-9**: double beam lanes, orbital rain, charges, volleys |

Bosses enrage at half health, and enough hits in a row stagger them for free damage. Foes take
turns: at most two fight you up close while the rest circle and wait.

## Weapons

Every era starts you with its worst weapon. Better ones wait on pedestals, in chests and in the
open. Walk over one to equip it; a weaker one than you carry is refused.

| Era | Tier 1 (start) | Tier 2 | Tier 3 | Tier 4 |
|---|---|---|---|---|
| Bloomvale | Twig | Iron Sword | War Hammer (slam shockwave) | Runeblade (rune wave) |
| Cogsmoke | Spanner | Sword Cane (fast) | Piston Hammer (steam slam) | Tesla Lance (chain lightning) |
| Neon Spire | Shock Baton | Laser Katana (fast) | Gravity Maul (gravity slam) | Photon Blade (photon crescent) |

## Pickups

Break crates and barrels, or find them dropped by foes:

- **Heart** +25 HP, **Feast** +60 HP. At full health they stay on the ground, dimmed, until you need them
- **Shield** absorbs 50 damage (blue bar under your health)
- **Fury** ×1.6 damage for 12 seconds
- **1UP** an extra try

You have 3 tries per era. Losing all of them lets you retry the era with fresh tries.

## Code layout

| File | What it does |
|---|---|
| `src/config.js` | All tuning: hero stats, attacks, weapons, enemies, bosses, pickups, camera, glow |
| `src/levels.js` | The three eras: zones, waves, weapon and crate placement |
| `src/game.js` | The rules, with no three.js or DOM: hero state machine, combat, enemy AI, bosses, pickups. Emits events for sound, particles and HUD |
| `src/models.js` | Every character, weapon and prop built from primitives as wireframe parts on a shared skeleton |
| `src/anim.js` | Procedural poses: idle, run, combos, jump, hurt, knockdown, aim, cast, victory |
| `src/rig.js` | The wireframe renderer: CPU-skinned rigs written into one fat-line batch plus fills (2 draw calls for every fighter), and a static batch for scenery |
| `src/world.js` | The era scenery |
| `src/main.js` | Renderer, bloom, camera, drawing, HUD, menus, app states, test hook |
| `src/input.js`, `src/sfx.js` | Keyboard, gamepad and touch input; procedural sound and per-era music |
| `src/bot.js` | An autoplayer used for the menu backdrop and the balance test |

The rules run separately from drawing, so `__game.debug.simulate(seconds)` can fast-forward a
level with the bot. About 20 draw calls and 25k-50k triangles per frame with glow on.

## Tests

Both need Playwright (`npm i -D playwright && npx playwright install chromium`).

```bash
node games/wirebound/tests/playtest.mjs --out /tmp/wirebound-pt   # real keys + touch, screenshots of every era and boss
node games/wirebound/tests/balance.mjs --runs 3                   # the bot plays each era; prints clear rate, time, deaths
```

Last balance run (bot, 3 runs each): every era cleared 3 of 3 in about 2.5 minutes, 0 to 0.7
deaths. The bot dodges perfectly, so people will take more hits.

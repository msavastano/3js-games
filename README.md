# 3js-games

Browser 3D games built with [three.js](https://threejs.org).

## Games

| Game | What it is |
|---|---|
| [Sunveil](games/sunveil/) | Build a Dyson swarm around a moody star: place collector panels on orbits, manage heat and collisions, and turn your shield to block solar flares |
| [Wirebound](games/wirebound/) | A neon wireframe beat 'em up across six eras (fantasy, steampunk, sci-fi, fairy forest, retro-future city, space fleet): fight in depth, find better weapons, beat a boss per era |
| [Wirebound, rebuilt](games/wirebound-opus56/) | The same game made again from an empty folder with Claude Opus 5.6: new renderer, new Kai, new combat, 22 enemies, 6 bosses and 24 weapons across the six eras |
| [Slingwake](games/slingwake/) | Zero-gravity arena battles between two crews: swing on a tether, build speed, ram rivals and claim the cinders they drop, across three arenas |

Run any game with a static server, e.g. `npx serve games/wirebound`.

## Claude skill: `threejs-game`

`.claude/skills/threejs-game/` teaches Claude how to build three.js games well. Claude Code
picks it up automatically in this repo when you ask for a game, a new mechanic, or a fix.

| Path | What it is |
|---|---|
| `SKILL.md` | The workflow and the rules: setup, game loop, input, states, look, verification |
| `templates/starter/` | A complete small game (Orb Dash) to copy as the starting point for a new game |
| `scripts/smoke-test.mjs` | Headless check: loads a game, plays it, screenshots it, fails on errors or a blank screen |
| `references/` | Deeper notes: architecture, gameplay recipes (incl. Rapier physics), rendering, version pitfalls |

Try the starter locally:

```bash
npx serve .claude/skills/threejs-game/templates/starter
# or: python3 -m http.server -d .claude/skills/threejs-game/templates/starter
```

Smoke-test any game folder (needs Playwright: `npm i -D playwright && npx playwright install chromium`):

```bash
node .claude/skills/threejs-game/scripts/smoke-test.mjs path/to/game --monkey 30
```

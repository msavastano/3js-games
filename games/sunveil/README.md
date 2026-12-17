# Sunveil

Build a Dyson swarm around a moody young star. Launch light collectors into orbit, keep your
homeworld's power above demand, and turn your shield to catch solar flares. Hold 90% sphere
power to win.

```bash
npx serve games/sunveil
# or: python3 -m http.server -d games/sunveil
```

No build step: `index.html` + ES modules, three.js r187 from a pinned CDN import map.

New to it? Press **Watch a demo** on the menu. The AI plays a whole game (about 3.5 minutes, at
2× speed by default) while a coach explains each choice: which orbit and why, when to buy shield
plates, where the shield waits between flares, and why it never spreads out. You can switch
between 1×, 2× and 4× speed, or press **Take over** at any point to keep playing the AI's swarm
yourself. The end screen sums up the strategy in six points.

## How to play

| Action | Mouse / keyboard | Touch |
|---|---|---|
| Launch a panel | Click around the star | Tap |
| Turn the shield | <kbd>A</kbd>/<kbd>D</kbd> or arrows, or click near the star | Arrow buttons, or tap near the star |
| Buy a shield plate | <kbd>B</kbd> or the button | Button |
| Clear debris / reboost a knocked panel | Click it | Tap it |
| Orbit / zoom the camera | Drag, mouse wheel | Drag, pinch |
| Pause, mute | <kbd>P</kbd>, <kbd>M</kbd> | |

## Rules

- **Orbits and slots.** A click makes a new orbit at that radius, or joins the orbit it is near.
  Each orbit has equal slots one panel wide; panels on one orbit move together and never collide,
  and a full orbit catches all of the light. Inner orbits turn faster than outer ones.
- **Light.** In every direction, the innermost panel catches the light, so outer panels behind
  inner ones go dark (shaded) until the orbits turn apart.
- **Heat.** Closer orbits need fewer panels but run hot. Hot panels convert light less
  efficiently, and flares add heat: at 1.0 a panel burns up. Inside the dashed red line, panels melt.
- **Overlapping orbits.** Orbits closer than 0.45 overlap, so placement refuses them. A flare also
  knocks panels outward; a knocked panel drifts home and smashes any panel of another orbit it meets
  on the way, leaving debris that spirals inward and hits more panels. Space orbits about 1 apart to
  be safe, or click knocked panels to reboost them.
- **Star moods.** The star goes from Calm to Restless to Stormy and back, getting worse over
  time. Most flares erupt from the active region (dark sunspots, red arc at the star's edge), which
  turns with the star. A flare is telegraphed by a red wedge for about 3 seconds, then a wavefront
  sweeps out. Shield plates (30 degrees each) block plasma in their arc but cost upkeep.
- **Economy.** Each panel costs more than the last (more so on deep and crowded orbits). Your
  homeworld's demand grows every second. If the bank is empty and output is below demand, a
  blackout timer runs; at zero the grid collapses and you lose.
- **Goal.** Sphere power = energy collected / the star's output. Hold 90% for 4 seconds.

## Code

| File | What it is |
|---|---|
| `src/config.js` | Every tuning number |
| `src/sim.js` | The rules: orbits, light, heat, flares, shields, debris, economy. No three.js, no DOM |
| `src/ai.js` | A builder AI that plays through the same actions as the human |
| `src/coach.js` | Captions for the demo: watches the sim while the AI plays and explains its choices |
| `src/view.js` | three.js rendering of the sim (star shader, instanced panels, flare shader, shield) |
| `src/main.js` | States, human controls, HUD, sound, loop, `window.__game` test hook |
| `src/input.js`, `src/sfx.js`, `src/fx.js` | Click/drag/pinch input, procedural sound, particles and shake |

### Adding a rival builder (next step)

Everything a player owns hangs off a builder (`sim.builders`), and controllers only call the
public sim actions (`placePanel`, `buyShield`, `aimShield`, `rotateShield`, `zap`, `reboost`).
Light goes to the innermost panel in each direction whoever owns it, flares and collisions ignore
ownership, and every shield blocks plasma for everyone behind it. So a rival is mostly wiring:

```js
const sim = new Sim({ builders: [
  { id: 'player', name: 'You', human: true },
  { id: 'rival', name: 'Rival', shieldAngle: Math.PI },
] });
const rival = createBuilderAI(sim, sim.builders[1], { orbits: [3.8, 5.2, 6.6, 8.0], reactionDelay: 0.8 });
// each frame, before sim.step(dt): rival.update(dt);
```

Then: draw the rival's shield collar and pass it to the flare shader (`view.js` marks both
spots), show the rival's share in the HUD, and decide the goal (first to a share of the light,
which `sim._checkEnd` already does per builder). Panels already tint by owner (`COLORS.rival`).

## Tests

```bash
node games/sunveil/tests/balance.mjs          # rules only, no browser: AI wins in ~3.5 min, idle loses, no shields loses
node games/sunveil/tests/playtest.mjs --out playtest-out   # real clicks/taps in headless Chromium + screenshots
node games/sunveil/tests/record-demo.mjs --out sunveil-demo.mp4   # renders the narrated demo to video (needs ffmpeg)
node .claude/skills/threejs-game/scripts/smoke-test.mjs games/sunveil --monkey 30
```

`playtest.mjs`, `record-demo.mjs` and the smoke test need Playwright (`npm i -D playwright && npx playwright install chromium`).

---
name: threejs-game
description: Build, extend or fix browser 3D games with three.js, from a one-file prototype to a multi-file game. Use for any request to make a 3D web game, add a mechanic, improve game feel, or debug a broken three.js game.
---

# Making three.js games

The bar: the game loads with zero console errors, is playable within 5 seconds, has a goal,
a way to lose, a restart, and controls that feel good on keyboard and touch. Ship a small
complete game first, then add scope.

## Workflow

1. **Pin down the design in five lines** before coding: core verb (dodge, collect, shoot,
   jump), goal and scoring, fail state, camera, controls. If the user gave little detail,
   decide yourself and state your choices; don't send a list of questions.
   Keep it original: genres and mechanics are fine, recreating a specific existing game's
   name, characters, levels or look is not.
2. **Check what exists**: other games in the repo, their layout, three version, build tool.
   Match them.
3. **Start from the template**: copy `templates/starter/` (a complete small game with loop,
   states, input, HUD, procedural sound, particles, screen shake and a test hook) into the
   new game folder, then replace the game-specific parts. Don't rebuild the skeleton from memory.
4. **Build in playable slices**, running the smoke test after each: movement feels right →
   goal → fail state → restart → difficulty ramp → juice → polish.
5. **Verify** (below) before saying it works.
6. **Report**: how to run it, controls, what you verified and what you could not
   (e.g. "tested headless with software WebGL, not on a real phone").

## Setup

Default: no build step. `index.html` + ES modules + an import map pinned to one version.
Runs on any static server and GitHub Pages.

```html
<script type="importmap">
{ "imports": {
  "three": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js",
  "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/"
} }
</script>
<script type="module" src="./src/main.js"></script>
```
```js
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
```

- **Version**: three r187 (`three@0.187.0`, October 2026) is the pinned default. If you can reach
  npm, run `npm view three version`; if it is newer, skim the migration guide
  (https://github.com/mrdoob/three.js/wiki/Migration-Guide) before bumping.
- One copy of three: every import of three or an addon goes through the import map.
- ES modules don't load from `file://`. Serve over http (`npx serve`, `python3 -m http.server`),
  or let the smoke test serve the folder.
- **Vite** instead when the game needs npm packages bundled, TypeScript, or many modules:
  `npm create vite@latest my-game -- --template vanilla`, `npm i three@0.187.0`; same import
  names. Set `base: './'` in `vite.config.js` for GitHub Pages.
- **Single HTML file** (shareable prototype or artifact): inline the modules into one
  `<script type="module">`, keep the import map. If the host blocks CDNs, say so; don't fall
  back to an old global `three.min.js` build.

## Non-negotiables (the template already does all of these)

- **Renderer**: `antialias: true`; `setPixelRatio(Math.min(devicePixelRatio, 2))`; a resize
  handler that sets `camera.aspect`, calls `updateProjectionMatrix()` and `renderer.setSize()`.
- **Loop**: `renderer.setAnimationLoop(fn)` with `THREE.Timer` (`Clock` is deprecated since
  r183): `timer.connect(document)` once, `timer.update(timestamp)` every frame, clamp
  `dt = Math.min(timer.getDelta(), 1/20)`. Physics engines get a fixed timestep
  (references/architecture.md §2).
- **Frame-rate independence**: everything that moves multiplies by `dt`; smoothing uses
  `1 - Math.exp(-k * dt)` or `THREE.MathUtils.damp`, never a bare `lerp(a, b, 0.1)`.
- **States**: menu → playing ⇄ paused → over → playing. Start from a click or key press
  (unlocks audio and pointer lock). Pause on tab hide and window blur. Restart resets
  everything without reloading the page.
- **Input**: held keys by `e.code` (WASD works on any keyboard layout), per-frame edge
  detection for presses, ignore `e.repeat`, `preventDefault` on arrows and Space, clear keys
  on blur. Touch controls too, unless the user says desktop-only.
- **HUD and menus in HTML/CSS** over the canvas, not 3D text. Touch the DOM only when a value changes.
- **No allocations in the frame loop**: module-level scratch vectors; pools for bullets,
  enemies, particles; `InstancedMesh` for many copies.
- **All tuning numbers in one `CFG` object** at the top.
- **Test hook**: `window.__game` with getters (`state`, `score`, `lives`, …) and `start()`.

## Minimal skeleton (if the template isn't available)

```js
import * as THREE from 'three';
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d1020);
scene.fog = new THREE.Fog(0x0d1020, 30, 70);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 200);
scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x40305a, 1.5));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(10, 20, 8); sun.castShadow = true; scene.add(sun);

const keys = new Set(), pressed = new Set();
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (!e.repeat) { keys.add(e.code); pressed.add(e.code); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

const game = { state: 'menu', score: 0 };
function start() { game.score = 0; /* reset entities */ game.state = 'playing'; }
function update(dt) {
  if (game.state === 'paused') { if (pressed.has('KeyP')) game.state = 'playing'; return; }
  if (game.state !== 'playing') { if (pressed.has('Enter') || pressed.has('Space')) start(); return; }
  if (pressed.has('KeyP')) { game.state = 'paused'; return; }
  // gameplay: input → player → enemies → collisions → spawns → camera → HUD
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
document.addEventListener('visibilitychange', () => { if (document.hidden && game.state === 'playing') game.state = 'paused'; });

const timer = new THREE.Timer(); timer.connect(document);
renderer.setAnimationLoop((t) => {
  timer.update(t);
  update(Math.min(timer.getDelta(), 1 / 20));
  pressed.clear();
  renderer.render(scene, camera);
});
window.__game = { get state() { return game.state; }, get score() { return game.score; }, start };
```
Add HTML screens, touch input, sound and juice as in the template.

## Gameplay → references/gameplay.md

- **Collisions**: distance checks for most arcade games; circle-vs-box push-out for walls;
  raycasts for ground and aim. Rapier (`@dimforge/rapier3d-compat`) only for stacking,
  rolling, vehicles, ragdolls, or a character walking slopes and stairs. Its kinematic
  character controller needs `QueryFilterFlags.EXCLUDE_SENSORS`, and sensors need
  `KINEMATIC_FIXED` collision types to report a kinematic player.
- Platformer feel (coyote time, jump buffer, variable jump), projectiles and pools, enemy
  steering and wind-up telegraphs, spawning and difficulty curves, juice recipes, tuning rules.

## Look → references/rendering.md

- No assets needed: low-poly primitives, `flatShading`, a 4-6 color palette, background
  color = fog color, hemisphere + one directional light with a tight shadow box,
  `NeutralToneMapping` to keep the palette saturated.
- Physically based light units: directional 1.5-3, hemisphere 1-2, point lights 20-200 with decay 2.
  Too dark means raise intensities, not more lights.
- Color textures need `colorSpace = THREE.SRGBColorSpace`; data maps stay linear.
- Models only from the user or CC0 libraries they agree to; GLTFLoader with Draco/Meshopt;
  `SkeletonUtils.clone` for animated copies.
- Post-processing (EffectComposer → RenderPass → UnrealBloomPass → OutputPass) only when it
  clearly helps; it costs fill rate on phones.
- Stay on `WebGLRenderer` unless you need TSL or GPU compute (`WebGPURenderer` from `three/webgpu`).
- Budget: under ~150 draw calls (`renderer.info.render.calls`), ~500k triangles, one shadowed light.

## Structure, cameras, UI, audio → references/architecture.md

Fixed timestep with interpolation, state machine, entity update order, rebindable input,
pointer lock, touch buttons, gamepad, camera rigs (follow, third person, first person,
side-scroller, isometric), world-space labels, sound files and music, loading screens,
saving, ASCII level maps, debug tools.

## Verify before saying it works

```bash
node <skill-dir>/scripts/smoke-test.mjs path/to/game \
  --keys "KeyW:800,Space:100,KeyD:600" --expect "__game.state === 'playing'"
node <skill-dir>/scripts/smoke-test.mjs path/to/game --monkey 30   # random play through game over + restart
node <skill-dir>/scripts/smoke-test.mjs path/to/game --mobile --out smoke-out/mobile
```
- It serves the folder, opens headless Chromium (software WebGL if there is no GPU), clicks
  the first visible button (or `--click SEL`), holds the keys, saves screenshots and
  `summary.json`, and fails on page/console errors, failed requests, a blank canvas, or a false
  `--expect`. `--monkey` mashes keys and clicks "Play again" whenever it appears, so the
  game-over and restart paths run too; `statesSeen` should include `over`. Fix anything in
  `threeWarnings` (deprecations).
- Add getters to `window.__game` for the mechanic you just built (lane, ammo, enemies alive)
  and assert on them with `--expect`.
- Needs Playwright: `npm i -D playwright && npx playwright install chromium` if it's missing.
- Software WebGL runs at 10-20 fps; judge performance by `drawCalls` and `triangles` from the
  test hook, not by that fps.
- **Look at the screenshots** (desktop and mobile): player visible, HUD readable, nothing
  clipped, colors as intended.
- Then walk the checklist: start works by click, Enter and tap; controls respond; you can
  score; you can lose; restart resets score, enemies, particles and timers; pause works;
  resize works; difficulty ramps but stays fair; game over shows score and best.

## Traps → references/pitfalls.md

- Old tutorial patterns: global `THREE`, `examples/js/`, `three.min.js` (removed r161),
  `three@0.128` CDN scripts. Use ES modules and `three/addons/`.
- Renamed or deprecated: `Clock` → `Timer` (r183), `PCFSoftShadowMap` → `PCFShadowMap` (r182),
  `RGBELoader` → `HDRLoader` (r180), `PostProcessing` → `RenderPipeline` (WebGPU, r183).
- `InstancedMesh`: set `instanceMatrix.needsUpdate = true` after `setMatrixAt`, and recompute the
  bounding sphere (or `frustumCulled = false`) when instances move.
- Sound and pointer lock only start inside a user gesture.
- Hit flashes on a shared material flash every enemy: clone the material or use instance colors.

## Files

- `templates/starter/`: complete small game to copy (`index.html`, `src/main.js`, `input.js`, `sfx.js`, `fx.js`)
- `scripts/smoke-test.mjs`: headless load/render/input check with screenshots
- `references/architecture.md`, `references/gameplay.md`, `references/rendering.md`, `references/pitfalls.md`

# Architecture: structure, loop, input, cameras, UI, audio, loading

## Contents
1. File layout
2. The loop: variable vs fixed timestep
3. States and screens
4. Entities and update order
5. Input: rebinding, pointer lock, touch, gamepad
6. Camera rigs
7. HUD and world-space labels
8. Audio
9. Loading assets
10. Saving
11. Levels as data
12. Debug tools

---

## 1. File layout

Small game (under ~600 lines): the starter's layout is enough.
```
my-game/
  index.html        import map, HUD markup, CSS
  src/main.js       config, setup, states, update, loop
  src/input.js  src/sfx.js  src/fx.js
```
Bigger game: split by responsibility, not by class count.
```
  src/config.js     every tuning number
  src/world.js      scene, lights, level building
  src/player.js     player state + update(dt)
  src/enemies.js    pools + AI
  src/ui.js         screens, HUD, popups
  src/assets.js     loaders, LoadingManager, caches
  assets/           models (.glb), textures, sounds: keep them small
```
In a repo that holds several games, give each game its own folder with its own `index.html`,
and follow whatever layout the existing games use.

## 2. The loop

Variable timestep (the starter): good for arcade games with hand-rolled movement.
```js
const timer = new THREE.Timer();
timer.connect(document); // zero delta while the tab is hidden
renderer.setAnimationLoop((t) => {
  timer.update(t);
  const dt = Math.min(timer.getDelta(), 1 / 20); // clamp spikes (GC, tab switch, slow device)
  update(dt);
  renderer.render(scene, camera);
});
```

Fixed timestep with interpolation: use it with a physics engine, for deterministic replays,
or when gameplay must not change with frame rate (jump heights at 30 vs 144 fps).
```js
const STEP = 1 / 60;
let acc = 0;
renderer.setAnimationLoop((t) => {
  timer.update(t);
  acc += Math.min(timer.getDelta(), 0.25);
  while (acc >= STEP) {
    for (const e of entities) e.prev.copy(e.pos); // remember last state
    fixedUpdate(STEP);                           // gameplay + physics
    acc -= STEP;
  }
  const alpha = acc / STEP;                      // 0..1 between the last two states
  for (const e of entities) e.mesh.position.lerpVectors(e.prev, e.pos, alpha);
  updateCamera(timer.getDelta());
  renderer.render(scene, camera);
});
```
Without the interpolation step, a 60 Hz simulation stutters on 120/144 Hz screens.

Rules:
- Use `renderer.setAnimationLoop`, not a hand-made `requestAnimationFrame` loop: WebXR and
  `WebGPURenderer` need it, and `setAnimationLoop(null)` stops it cleanly.
- Read input once per frame at the top of `update`; clear edge-triggered presses at the end.
- Everything that moves multiplies by `dt`. Smoothing uses `1 - Math.exp(-k * dt)` or
  `THREE.MathUtils.damp(current, target, k, dt)`.

## 3. States and screens

```js
const STATES = {
  menu:    { enter() { show('#menu'); }, update(dt) { if (input.wasPressed('Enter')) go('playing'); } },
  playing: { enter() { hideAll(); },     update(dt) { /* gameplay */ } },
  paused:  { enter() { show('#paused'); } },
  over:    { enter() { show('#over'); saveBest(); } },
};
let state = 'menu';
function go(next) { STATES[state].exit?.(); state = next; STATES[next].enter?.(); }
// in the loop: STATES[state].update?.(dt)
```
- Start the game from a click or key press: it unlocks audio, pointer lock and fullscreen.
- Pause on `document.visibilitychange` (hidden) and `window.blur`; never auto-resume.
- Restart = reset all state (score, timers, entities back to pools, particles cleared, camera)
  without reloading the page. Write one `reset()` that `startGame()` calls every time,
  including the first time, so restart can't drift from a fresh start.
- Keep rendering in menu, pause and game-over (a slow camera orbit makes menus feel alive).

## 4. Entities and update order

Plain objects in arrays are enough; an ECS is overkill below a few thousand entities.
```js
const enemy = { mesh, pos: mesh.position, vel: new THREE.Vector3(), hp: 3, state: 'chase', alive: true };
```
Update order each frame: input → player → AI → movement → collisions → spawns/despawns → camera → HUD.
Remove entities by flag (`alive = false`, back to the pool) during iteration, never by
splicing the array you are looping over.

## 5. Input

The starter's `Input` class covers keyboard (`e.code`), drag-anywhere touch stick and gamepad.
Additions:

Rebindable actions:
```js
const BINDINGS = { jump: ['Space', 'KeyK', 'PadA'], fire: ['KeyJ', 'MouseLeft'], left: ['KeyA', 'ArrowLeft'] };
const action = (name) => input.isDown(...BINDINGS[name]);
```

First-person mouse look with pointer lock:
```js
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
const controls = new PointerLockControls(camera, document.body);
startButton.addEventListener('click', () => controls.lock());          // must be inside a gesture
controls.addEventListener('lock', () => go('playing'));
controls.addEventListener('unlock', () => { if (state === 'playing') go('paused'); }); // Esc unlocks
// per frame, with axis from input.axis(): x = strafe, y = forward (negative = forward)
controls.moveRight(axis.x * speed * dt);
controls.moveForward(-axis.y * speed * dt);
```
Browsers refuse to re-lock for about a second after Esc; let the "Resume" button retry.

Swipe gestures (lane runners, puzzle moves) from the same stick: fire once when it crosses
60 % of its radius, re-arm when it returns near the center or is released.
```js
if (!input.stick.active || Math.hypot(input.stick.x, input.stick.y) < 0.3) swipeArmed = true;
else if (swipeArmed && (Math.abs(input.stick.x) > 0.6 || Math.abs(input.stick.y) > 0.6)) {
  swipeArmed = false;
  if (Math.abs(input.stick.x) > Math.abs(input.stick.y)) moveLane(Math.sign(input.stick.x));
  else if (input.stick.y < 0) jump(); // up
}
```

Touch: drag-anywhere stick is the most robust default. For action buttons, add real DOM
buttons (big, bottom-right, `touch-action: none`) that set a flag on `pointerdown`.
Show touch hints only when `matchMedia('(pointer: coarse)').matches`.

Gamepad: poll `navigator.getGamepads()` every frame (there is no event per button), dead zone ~0.15.

## 6. Camera rigs

Smooth everything with damping, add shake after smoothing, and pick near/far as tight as the
scene allows (near 0.1, far 100-500).

Top-down / three-quarter follow (starter):
```js
goal.copy(player.position).add(OFFSET);          // e.g. OFFSET = (0, 15, 12)
camPos.lerp(goal, 1 - Math.exp(-4 * dt));
camera.position.copy(camPos).add(shake.offset);
camera.lookAt(player.position);
```

Third person behind the player, mouse/stick rotates (yaw/pitch):
```js
// pitch > 0 puts the camera above the player; mouse down = look down
yaw -= mouseDX * 0.0025; pitch = THREE.MathUtils.clamp(pitch + mouseDY * 0.0025, -0.3, 1.1);
_off.set(0, 0, dist).applyEuler(_euler.set(-pitch, yaw, 0, 'YXZ'));
goal.copy(player.position).add(HEAD).add(_off);
camera.position.lerp(goal, 1 - Math.exp(-12 * dt));
camera.lookAt(_look.copy(player.position).add(HEAD));
// movement relative to camera: forward = (-sin(yaw), 0, -cos(yaw)), right = (cos(yaw), 0, -sin(yaw))
```
Keep the camera out of walls: raycast from the head toward `goal` and stop short of the hit.

Side-scroller: lock z, follow x with look-ahead in the facing direction, follow y loosely
(dead zone) so jumps don't jerk the view.

Isometric / strategy: `OrthographicCamera`, keep the frustum in world units on resize:
```js
const VIEW = 20; // world units visible vertically
function fitOrtho() {
  const a = innerWidth / innerHeight;
  Object.assign(camera, { left: -VIEW * a / 2, right: VIEW * a / 2, top: VIEW / 2, bottom: -VIEW / 2 });
  camera.updateProjectionMatrix();
}
camera.position.set(20, 20, 20); camera.lookAt(0, 0, 0);
```

Portrait phones: widen the view when `camera.aspect < 1` (pull the camera back or raise the
fov) so the play area still fits; check with the smoke test's `--mobile` screenshot.

## 7. HUD and world-space labels

- Menus, score, health bars, dialog: HTML/CSS over the canvas (`position: fixed`,
  `pointer-events: none` on the container, `auto` on buttons). Accessible, crisp, cheap.
- Update DOM text only when the value changes.
- Labels that follow 3D objects (names, damage numbers):
  ```js
  _v.copy(enemy.position).setY(2).project(camera);
  const x = (_v.x * 0.5 + 0.5) * innerWidth, y = (-_v.y * 0.5 + 0.5) * innerHeight;
  el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
  el.hidden = _v.z > 1; // behind the camera
  ```
  Many labels: `CSS2DRenderer` from `three/addons/renderers/CSS2DRenderer.js`.
- Respect safe areas on phones: `padding: env(safe-area-inset-top) ...` with
  `<meta name="viewport" content="..., viewport-fit=cover">`.

## 8. Audio

- Procedural WebAudio (starter `sfx.js`): zero files, instant, good for retro and arcade.
- Sound files: keep them short and small (`.ogg`/`.mp3`, mono for effects).
  ```js
  const listener = new THREE.AudioListener(); camera.add(listener);
  const buffers = {};
  const audioLoader = new THREE.AudioLoader(manager);
  buffers.hit = await audioLoader.loadAsync('assets/hit.ogg');
  function play(name, vol = 1) {
    const s = new THREE.Audio(listener); s.setBuffer(buffers[name]); s.setVolume(vol);
    s.setPlaybackRate(0.95 + Math.random() * 0.1); s.play();
  }
  ```
  3D-positioned sounds: `THREE.PositionalAudio` added to the emitting mesh.
- `AudioContext` starts suspended until a user gesture: resume it in the first click/keydown.
- Music: one looping `THREE.Audio` (`setLoop(true)`), lower volume than effects, a mute
  toggle (key `M`) saved in localStorage.

## 9. Loading assets

```js
const manager = new THREE.LoadingManager();
manager.onProgress = (url, done, total) => { bar.style.width = `${(done / total) * 100}%`; };
const gltfLoader = new GLTFLoader(manager);
const [ship, level] = await Promise.all([gltfLoader.loadAsync('assets/ship.glb'), gltfLoader.loadAsync('assets/level.glb')]);
await renderer.compileAsync(scene, camera); // compile shaders up front: no hitch on first sight
hideLoadingScreen();
```
Load everything before the menu appears; never load mid-game on first use.

## 10. Saving

```js
const save = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
```
Prefix keys with the game's name; localStorage throws in some sandboxed iframes.
Save best score, settings (mute, sensitivity), unlocked levels. Not mid-run state unless asked.

## 11. Levels as data

ASCII maps are quick to write and easy to tune:
```js
const LEVEL = [
  '##########',
  '#P...o...#',
  '#.##.###.#',
  '#...E..o.#',
  '##########',
];
LEVEL.forEach((row, z) => [...row].forEach((ch, x) => {
  if (ch === '#') addWall(x, z);  // collect walls into one InstancedMesh
  if (ch === 'P') player.position.set(x, 0, z);
  if (ch === 'o') addCoin(x, z);
  if (ch === 'E') addEnemy(x, z);
}));
```
Procedural levels: seed a small PRNG (mulberry32) so a level can be replayed from its seed.

## 12. Debug tools

- `?debug` in the URL turns on helpers, so they never ship on by default:
  `const DEBUG = new URLSearchParams(location.search).has('debug');`
- FPS panel: `import Stats from 'three/addons/libs/stats.module.js'`.
- Live tuning: `import GUI from 'three/addons/libs/lil-gui.module.min.js'`; `gui.add(CFG.player, 'speed', 1, 20)`.
- Shadow box: `scene.add(new THREE.CameraHelper(sun.shadow.camera))`.
- Hitboxes: `THREE.Box3Helper`, or wireframe spheres at collision radius.
- `renderer.info.render.calls` / `.triangles` for the performance budget.

// Orb Dash: a small but complete three.js game skeleton.
// Read top to bottom: config → renderer/scene → world → entities → states → update → loop.
// Replace the game-specific parts (world, entities, rules); keep the skeleton (loop, states,
// input, resize, HUD, test hook).
import * as THREE from 'three';
import { Input } from './input.js';
import { Sfx } from './sfx.js';
import { Shake, Particles } from './fx.js';

// ------------------------------------------------------------------ config (all tuning lives here)
const CFG = {
  arenaRadius: 12,
  player: { radius: 0.6, speed: 8, response: 12, dashSpeed: 24, dashTime: 0.14, dashCooldown: 0.7, invulnTime: 1.4 },
  orb: { radius: 0.45, count: 3, comboWindow: 2 },
  hazard: { radius: 0.7, baseSpeed: 2.6, speedPerLevel: 0.5, turn: 0.8, firstSpawn: 2,
            spawnEvery: 5, minSpawnEvery: 1.6, warnTime: 1, max: 24 },
  lives: 3,
  levelEvery: 15, // seconds per difficulty step
};
const COLORS = { bg: 0x0d1020, floor: 0x2a2f55, edge: 0x5ee7ff, player: 0xffd166, orb: 0x7cff6b, hazard: 0xff4d6d };

// ------------------------------------------------------------------ renderer, scene, camera, lights
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // cap: 3x phones would quadruple the fill cost
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // soft since r182; PCFSoftShadowMap is gone
renderer.toneMapping = THREE.NeutralToneMapping; // keeps saturated game colors; ACES washes them toward white
renderer.domElement.tabIndex = 0; // focusable, so keys work inside iframes after a click
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(COLORS.bg);
scene.fog = new THREE.Fog(COLORS.bg, 30, 70); // same color as the background hides the far edge

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 200);
const CAM_OFFSET = new THREE.Vector3(0, 15, 12);

scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x40305a, 1.5));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(10, 20, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 });
sun.shadow.camera.updateProjectionMatrix(); // fit the shadow box tightly to the play area
sun.shadow.bias = -0.0004;
scene.add(sun);

// ------------------------------------------------------------------ world (procedural: no asset files)
function makeCheckerTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#d4d9ff'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; // color textures are sRGB; data textures (normal, roughness) are not
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 12);
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

const floorTop = new THREE.Mesh(
  new THREE.CircleGeometry(CFG.arenaRadius + 0.6, 64),
  new THREE.MeshStandardMaterial({ color: COLORS.floor, roughness: 0.9, map: makeCheckerTexture() }),
);
floorTop.rotation.x = -Math.PI / 2;
floorTop.receiveShadow = true;
const floorSide = new THREE.Mesh(
  new THREE.CylinderGeometry(CFG.arenaRadius + 0.6, CFG.arenaRadius - 1, 3, 64, 1, true),
  new THREE.MeshStandardMaterial({ color: 0x1c2040, roughness: 1 }),
);
floorSide.position.y = -1.5;
const edge = new THREE.Mesh(
  new THREE.TorusGeometry(CFG.arenaRadius + 0.6, 0.08, 8, 128),
  new THREE.MeshBasicMaterial({ color: COLORS.edge, toneMapped: false }),
);
edge.rotation.x = Math.PI / 2;
scene.add(floorTop, floorSide, edge);

// Background pillars: many copies of one mesh = one InstancedMesh = one draw call.
{
  const count = 36;
  const pillars = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x3b4280, roughness: 0.8 }),
    count,
  );
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.1;
    const r = CFG.arenaRadius + 5 + Math.random() * 14;
    const h = 2 + Math.random() * 9;
    p.set(Math.cos(a) * r, h / 2 - 4, Math.sin(a) * r);
    s.set(1.2 + Math.random(), h, 1.2 + Math.random());
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.random() * Math.PI);
    pillars.setMatrixAt(i, m.compose(p, q, s));
  }
  pillars.computeBoundingSphere(); // after placing instances, so frustum culling uses the right bounds
  scene.add(pillars);
}

// ------------------------------------------------------------------ entities
const input = new Input(renderer.domElement);
const sfx = new Sfx();
const shake = new Shake(0.6);
const particles = new Particles(scene, 500);

// Player: a group, so the visuals can squash, blink and rotate independently of the position.
const player = { mesh: new THREE.Group(), vel: new THREE.Vector3(), facing: 0, dashT: 0, dashCd: 0, invuln: 0 };
const body = new THREE.Mesh(
  new THREE.SphereGeometry(CFG.player.radius, 32, 16),
  new THREE.MeshStandardMaterial({ color: COLORS.player, roughness: 0.35 }),
);
body.position.y = CFG.player.radius;
body.castShadow = true;
const visor = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.3), new THREE.MeshBasicMaterial({ color: 0x1b1b2f }));
visor.position.set(0, CFG.player.radius * 1.15, CFG.player.radius * 0.75); // local +Z = facing direction
player.mesh.add(body, visor);
scene.add(player.mesh);

// Orbs share one geometry and one material.
const orbGeo = new THREE.IcosahedronGeometry(CFG.orb.radius, 1);
const orbMat = new THREE.MeshStandardMaterial({ color: COLORS.orb, emissive: COLORS.orb, emissiveIntensity: 0.5, flatShading: true });
const orbs = Array.from({ length: CFG.orb.count }, () => {
  const m = new THREE.Mesh(orbGeo, orbMat);
  m.castShadow = true;
  scene.add(m);
  return m;
});

// Hazards come from a pool: no new meshes during play, nothing to dispose on restart.
const hazardGeo = new THREE.IcosahedronGeometry(CFG.hazard.radius, 0);
const hazardMat = new THREE.MeshStandardMaterial({ color: COLORS.hazard, emissive: COLORS.hazard, emissiveIntensity: 0.3, flatShading: true });
const warnGeo = new THREE.RingGeometry(0.55, 0.9, 32);
const warnMat = new THREE.MeshBasicMaterial({ color: COLORS.hazard, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
const hazards = [];

function getHazard() {
  let h = hazards.find((x) => x.state === 'off');
  if (!h && hazards.length < CFG.hazard.max) {
    h = { mesh: new THREE.Mesh(hazardGeo, hazardMat), warn: new THREE.Mesh(warnGeo, warnMat), vel: new THREE.Vector3(), state: 'off', t: 0 };
    h.mesh.castShadow = true;
    h.warn.rotation.x = -Math.PI / 2;
    h.mesh.visible = h.warn.visible = false;
    scene.add(h.mesh, h.warn);
    hazards.push(h);
  }
  return h ?? null;
}
function despawnHazard(h) { h.state = 'off'; h.mesh.visible = h.warn.visible = false; }

// ------------------------------------------------------------------ helpers (scratch objects reused every frame)
const _v = new THREE.Vector3();
const _axis = { x: 0, y: 0 };
const flatDist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const damp = (lambda, dt) => 1 - Math.exp(-lambda * dt); // frame-rate independent lerp factor
function dampAngle(a, b, lambda, dt) {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * damp(lambda, dt);
}
/** Keep a position inside the round arena; slide along the wall, or bounce when `bounce` is true. */
function keepInArena(pos, vel, radius, bounce) {
  const R = CFG.arenaRadius - radius;
  const d = Math.hypot(pos.x, pos.z);
  if (d <= R) return;
  const nx = pos.x / d, nz = pos.z / d;
  pos.x = nx * R; pos.z = nz * R;
  const vn = vel.x * nx + vel.z * nz;
  if (vn > 0) { const k = bounce ? 2 : 1; vel.x -= k * vn * nx; vel.z -= k * vn * nz; }
}
/** Random point on the arena floor at least `minDist` from the player. */
function randomSpot(out, margin, minDist) {
  for (let i = 0; i < 30; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * (CFG.arenaRadius - margin); // sqrt = uniform over the disc
    out.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    if (flatDist(out, player.mesh.position) >= minDist) break;
  }
  return out;
}

// ------------------------------------------------------------------ game state, HUD, screens
const $ = (sel) => document.querySelector(sel);
const ui = {
  score: $('#score'), lives: $('#lives'), final: $('#final'),
  screens: { menu: $('#menu'), paused: $('#paused'), over: $('#over') },
};
const storage = { // localStorage throws in some sandboxed iframes
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};

const game = {
  state: 'menu', // 'menu' | 'playing' | 'paused' | 'over'
  score: 0, best: storage.get('orbdash.best', 0), lives: CFG.lives,
  time: 0, level: 1, spawnT: 0, combo: 0, comboT: 0, hitStop: 0,
};

function setState(next) {
  game.state = next;
  for (const [name, el] of Object.entries(ui.screens)) el.classList.toggle('show', name === next);
  if (next === 'playing') renderer.domElement.focus();
}

let hudKey = '';
function updateHud() {
  const key = `${game.score}|${game.combo}|${game.lives}`;
  if (key === hudKey) return; // touch the DOM only when something changed
  hudKey = key;
  ui.score.textContent = game.combo > 0 ? `${game.score}  x${game.combo + 1}` : `${game.score}`;
  ui.lives.textContent = '♥'.repeat(Math.max(0, game.lives));
}

function startGame() {
  Object.assign(game, { score: 0, lives: CFG.lives, time: 0, level: 1, spawnT: CFG.hazard.firstSpawn, combo: 0, comboT: 0, hitStop: 0 });
  player.mesh.position.set(0, 0, 0);
  player.vel.set(0, 0, 0);
  player.dashT = player.dashCd = player.invuln = 0;
  player.mesh.visible = true;
  hazards.forEach(despawnHazard);
  orbs.forEach(placeOrb);
  particles.clear();
  setState('playing');
}

function gameOver() {
  game.best = Math.max(game.best, game.score);
  storage.set('orbdash.best', game.best);
  ui.final.textContent = `Score ${game.score} · Best ${game.best}`;
  sfx.gameOver();
  setState('over');
}

// Buttons: one delegated listener. Audio unlocks on the first gesture of any kind.
document.addEventListener('click', (e) => {
  const action = e.target.closest('[data-action]')?.dataset.action;
  if (action === 'start' || action === 'restart') startGame();
  else if (action === 'resume') setState('playing');
});
for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => sfx.unlock());
// Pause when the tab is hidden or the window loses focus.
document.addEventListener('visibilitychange', () => { if (document.hidden && game.state === 'playing') setState('paused'); });
window.addEventListener('blur', () => { if (game.state === 'playing') setState('paused'); });

// ------------------------------------------------------------------ gameplay
function placeOrb(orb) {
  randomSpot(orb.position, 1.5, 4);
  orb.position.y = 0.8;
  orb.userData.phase = Math.random() * Math.PI * 2;
  orb.scale.setScalar(0.01); // grows back in, see animateOrbs()
}

function updatePlayer(dt) {
  const P = CFG.player, p = player, pos = p.mesh.position;
  input.axis(_axis);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.invuln = Math.max(0, p.invuln - dt);

  if (input.wasPressed('Space', 'ShiftLeft', 'Tap', 'PadA') && p.dashCd === 0) {
    _v.set(_axis.x, 0, _axis.y);
    if (_v.lengthSq() < 0.01) _v.set(Math.sin(p.facing), 0, Math.cos(p.facing)); // idle: dash forward
    p.vel.copy(_v.normalize()).multiplyScalar(P.dashSpeed);
    p.dashT = P.dashTime;
    p.dashCd = P.dashCooldown;
    sfx.dash();
    particles.burst(pos, COLORS.player, 10, 3, 0.35);
  }

  if (p.dashT > 0) p.dashT -= dt; // dash keeps its velocity and gives i-frames
  else p.vel.lerp(_v.set(_axis.x, 0, _axis.y).multiplyScalar(P.speed), damp(P.response, dt));

  pos.addScaledVector(p.vel, dt);
  keepInArena(pos, p.vel, P.radius, false);

  if (p.vel.lengthSq() > 0.5) p.facing = dampAngle(p.facing, Math.atan2(p.vel.x, p.vel.z), 14, dt);
  p.mesh.rotation.y = p.facing;

  // squash & stretch while dashing, blink while invulnerable
  const stretch = p.dashT > 0 ? 1.4 : 1;
  const k = damp(20, dt);
  body.scale.x += (1 / Math.sqrt(stretch) - body.scale.x) * k;
  body.scale.y += (1 / Math.sqrt(stretch) - body.scale.y) * k;
  body.scale.z += (stretch - body.scale.z) * k;
  p.mesh.visible = p.invuln <= 0 || Math.floor(p.invuln * 12) % 2 === 0;
}

function updateOrbs(dt) {
  game.comboT = Math.max(0, game.comboT - dt);
  if (game.comboT === 0) game.combo = 0;
  for (const orb of orbs) {
    if (flatDist(orb.position, player.mesh.position) > CFG.orb.radius + CFG.player.radius) continue;
    game.combo = game.comboT > 0 ? game.combo + 1 : 0;
    game.comboT = CFG.orb.comboWindow;
    game.score += 1 + game.combo;
    sfx.pickup(game.combo);
    particles.burst(orb.position, COLORS.orb, 28, 7);
    shake.add(0.15);
    placeOrb(orb);
  }
}

function animateOrbs(t, dt) {
  for (const orb of orbs) {
    orb.position.y = 0.8 + Math.sin(t * 3 + orb.userData.phase) * 0.2;
    orb.rotation.y += dt * 2;
    orb.scale.setScalar(orb.scale.x + (1 - orb.scale.x) * damp(10, dt));
  }
}

function spawnHazard() {
  const h = getHazard();
  if (!h) return;
  randomSpot(h.mesh.position, 2, 6);
  h.mesh.position.y = CFG.hazard.radius;
  h.warn.position.set(h.mesh.position.x, 0.02, h.mesh.position.z);
  h.state = 'warn'; // telegraph first: a hazard that appears on top of the player feels unfair
  h.t = CFG.hazard.warnTime;
  h.warn.visible = true;
  sfx.spawn();
}

function updateHazards(dt) {
  const speed = CFG.hazard.baseSpeed + (game.level - 1) * CFG.hazard.speedPerLevel;
  const ppos = player.mesh.position;
  for (const h of hazards) {
    if (h.state === 'warn') {
      h.t -= dt;
      h.warn.scale.setScalar(1 + Math.sin(h.t * 25) * 0.15);
      if (h.t <= 0) {
        h.state = 'live';
        h.warn.visible = false;
        h.mesh.visible = true;
        h.vel.subVectors(ppos, h.mesh.position).setY(0).normalize().multiplyScalar(speed);
        particles.burst(h.mesh.position, COLORS.hazard, 16, 4);
      }
      continue;
    }
    if (h.state !== 'live') continue;

    // gentle homing: turns toward the player slowly, so a dash can shake it off
    _v.subVectors(ppos, h.mesh.position).setY(0).normalize().multiplyScalar(speed);
    h.vel.lerp(_v, damp(CFG.hazard.turn, dt));
    h.mesh.position.addScaledVector(h.vel, dt);
    keepInArena(h.mesh.position, h.vel, CFG.hazard.radius, true);
    h.mesh.rotation.x += dt * 3;
    h.mesh.rotation.y += dt * 2;

    const vulnerable = player.invuln <= 0 && player.dashT <= 0;
    // slightly smaller hitbox than the visuals: near misses should feel like skill
    if (vulnerable && flatDist(h.mesh.position, ppos) < (CFG.hazard.radius + CFG.player.radius) * 0.85) hitPlayer(h);
  }
}

function hitPlayer(h) {
  game.lives -= 1;
  game.combo = game.comboT = 0;
  player.invuln = CFG.player.invulnTime;
  player.vel.subVectors(player.mesh.position, h.mesh.position).setY(0).normalize().multiplyScalar(14); // knockback
  particles.burst(h.mesh.position, COLORS.hazard, 30, 8);
  particles.burst(player.mesh.position, COLORS.player, 20, 6);
  despawnHazard(h);
  shake.add(0.6);
  game.hitStop = 0.08; // a few frozen frames sell the impact
  sfx.hit();
  if (game.lives <= 0) gameOver();
}

function updateDifficulty(dt) {
  game.time += dt;
  game.level = 1 + Math.floor(game.time / CFG.levelEvery);
  game.spawnT -= dt;
  if (game.spawnT <= 0) {
    spawnHazard();
    game.spawnT = Math.max(CFG.hazard.minSpawnEvery, CFG.hazard.spawnEvery - (game.level - 1) * 0.6);
  }
}

// ------------------------------------------------------------------ camera
const camBase = new THREE.Vector3(0, 14, 20);
const camLook = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();
camera.position.copy(camBase);

function updateCamera(dt, t) {
  if (game.state === 'menu') { // attract mode: slow orbit around the arena
    const a = t * 0.15;
    _camGoal.set(Math.sin(a) * 20, 13, Math.cos(a) * 20);
    _lookGoal.set(0, 0, 0);
  } else {
    const fit = Math.max(1, 1.1 / camera.aspect); // portrait phones: pull back so the arena fits
    _lookGoal.copy(player.mesh.position).multiplyScalar(0.5); // halfway to the player keeps the arena in view
    _camGoal.copy(_lookGoal).addScaledVector(CAM_OFFSET, fit);
  }
  const k = damp(4, dt);
  camBase.lerp(_camGoal, k);
  camLook.lerp(_lookGoal, k);
  camera.position.copy(camBase).add(shake.offset); // shake on top of the smoothed position, never into it
  camera.lookAt(camLook);
}

// ------------------------------------------------------------------ update + loop
function update(dt, realDt, t) {
  // state transitions from the keyboard (buttons are handled by the click listener)
  if (game.state === 'playing' && input.wasPressed('KeyP', 'Escape')) setState('paused');
  else if (game.state === 'paused' && input.wasPressed('KeyP', 'Escape', 'Enter')) setState('playing');
  else if ((game.state === 'menu' || game.state === 'over') && input.wasPressed('Enter', 'Space')) startGame();

  if (game.state === 'playing') {
    updatePlayer(dt);
    updateOrbs(dt);
    updateHazards(dt);
    updateDifficulty(dt);
  }
  const fxDt = game.state === 'paused' ? 0 : dt;
  animateOrbs(t, fxDt);
  particles.update(fxDt);
  shake.update(realDt, t);
  updateCamera(realDt, t);
  updateHud();
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', onResize);

const timer = new THREE.Timer(); // THREE.Clock is deprecated since r183
timer.connect(document);         // delta is 0 while the tab is hidden

renderer.setAnimationLoop((timestamp) => {
  timer.update(timestamp);
  const realDt = Math.min(timer.getDelta(), 1 / 20); // clamp: one long frame must not teleport things through walls
  let dt = realDt;
  if (game.hitStop > 0) { game.hitStop -= realDt; dt = 0; }
  update(dt, realDt, timer.getElapsed());
  input.endFrame();
  renderer.render(scene, camera);
});

orbs.forEach(placeOrb);
setState('menu');

// ------------------------------------------------------------------ test hook (used by scripts/smoke-test.mjs)
window.__game = {
  get state() { return game.state; },
  get score() { return game.score; },
  get lives() { return game.lives; },
  get level() { return game.level; },
  get activeHazards() { return hazards.filter((h) => h.state !== 'off').length; },
  get drawCalls() { return renderer.info.render.calls; },
  get triangles() { return renderer.info.render.triangles; },
  start: startGame,
};

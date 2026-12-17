# Gameplay recipes

Collisions, physics, movement, enemies, spawning and game feel. All snippets assume
`import * as THREE from 'three'` and module-level scratch vectors (`const _v = new THREE.Vector3()`).

## Contents
1. Pick a collision approach
2. Hand-rolled collision snippets
3. Platformer movement (no engine)
4. Rapier physics (verified with rapier3d-compat 0.21)
5. Projectiles and pools
6. Enemies: steering and simple AI
7. Spawning and difficulty
8. Juice recipes
9. Tuning rules of thumb

---

## 1. Pick a collision approach

| Game needs | Use |
|---|---|
| Arcade: pickups, bullets, enemies touching the player, top-down arenas | Distance checks (circles on XZ, spheres) |
| Walls and boxes in a top-down or grid game | Circle vs AABB push-out, or a tile grid lookup |
| Walking on uneven ground, line of sight, mouse picking | `THREE.Raycaster` (add three-mesh-bvh for big meshes) |
| Stacking, toppling, rolling balls, vehicles, ragdolls, doors on hinges | Rapier rigid bodies |
| A character on stairs, slopes and moving platforms | Rapier `KinematicCharacterController` |

Do not pull in a physics engine for a game that only needs "did A touch B".
Do not hand-roll stacking or rotation physics: it never feels right.

## 2. Hand-rolled collision snippets

```js
// circle vs circle on the ground plane (most arcade games)
const hit = Math.hypot(a.x - b.x, a.z - b.z) < ra + rb;

// sphere vs sphere: compare squared distances, no sqrt
const hit3 = a.distanceToSquared(b) < (ra + rb) ** 2;

// circle (x,z,r) vs axis-aligned box {minX,maxX,minZ,maxZ}: push the circle out, slide along walls
function pushOutOfBox(pos, r, box) {
  const cx = THREE.MathUtils.clamp(pos.x, box.minX, box.maxX);
  const cz = THREE.MathUtils.clamp(pos.z, box.minZ, box.maxZ);
  const dx = pos.x - cx, dz = pos.z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return false;
  if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; pos.x += dx * k; pos.z += dz * k; }
  else { // center inside the box: exit through the nearest face
    const exits = [pos.x - box.minX + r, box.maxX - pos.x + r, pos.z - box.minZ + r, box.maxZ - pos.z + r];
    const i = exits.indexOf(Math.min(...exits));
    if (i === 0) pos.x -= exits[0]; else if (i === 1) pos.x += exits[1];
    else if (i === 2) pos.z -= exits[2]; else pos.z += exits[3];
  }
  return true;
}
```

- **Box3 for 3D boxes**: compute `new THREE.Box3().setFromObject(mesh)` once for static
  geometry; for moving boxes keep a local-space box and `box.copy(local).translate(pos)` each
  frame. `setFromObject` walks every vertex of the hierarchy: never call it per frame on big meshes.
- **Tile maps**: if the level is a grid, collision is `grid[Math.floor(z)][Math.floor(x)]`.
  Resolve X and Z separately (move X, fix, move Z, fix) so the player slides along walls.
- **Fast objects tunnel** through thin walls when `speed * dt > thickness`. Clamp dt, split the
  move into substeps, or raycast along the velocity:
  `raycaster.set(pos, dir); raycaster.far = speed * dt;`.
- **Many entities** (>200 pairwise checks a frame): bucket them in a spatial hash
  (`key = (Math.floor(x / cell) * 73856093) ^ (Math.floor(z / cell) * 19349663)`) and only test neighbors.

### Ground height with a raycast
```js
const raycaster = new THREE.Raycaster();
const DOWN = new THREE.Vector3(0, -1, 0);
function groundHeight(x, z, groundMeshes, fromY = 100) { // cast from just above the feet in multi-level games
  raycaster.set(_v.set(x, fromY, z), DOWN);
  raycaster.far = 1000;
  const hit = raycaster.intersectObjects(groundMeshes, false)[0]; // test only ground, never the whole scene
  return hit ? hit.point.y : -Infinity;
}
```
For heightmap terrain you generated yourself, sample the height function directly instead.

### Mouse aim on the ground plane (top-down shooters)
```js
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); // y = 0
const ndc = new THREE.Vector2(), aimPoint = new THREE.Vector3();
addEventListener('pointermove', (e) => {
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
});
// each frame:
raycaster.setFromCamera(ndc, camera);
if (raycaster.ray.intersectPlane(groundPlane, aimPoint)) player.rotation.y = Math.atan2(aimPoint.x - pos.x, aimPoint.z - pos.z);
```

## 3. Platformer movement (no engine)

The tricks that make jumping feel fair: coyote time, jump buffering, variable jump height,
stronger gravity when falling.

```js
// pos and vel are THREE.Vector3s owned by the player
const P = { speed: 7, accel: 60, airAccel: 25, jumpV: 9, gravity: 30, fallMult: 1.8, maxFall: 25,
            coyote: 0.1, buffer: 0.12, cutMult: 0.45 };
let vy = 0, grounded = false, coyoteT = 0, bufferT = 0;

function updatePlatformer(dt, axisX, jumpPressed, jumpHeld) {
  bufferT = jumpPressed ? P.buffer : Math.max(0, bufferT - dt);
  coyoteT = grounded ? P.coyote : Math.max(0, coyoteT - dt);

  // horizontal: accelerate toward target speed; less control in the air
  const target = axisX * P.speed, a = grounded ? P.accel : P.airAccel;
  vel.x += THREE.MathUtils.clamp(target - vel.x, -a * dt, a * dt);

  if (bufferT > 0 && coyoteT > 0) { vy = P.jumpV; bufferT = coyoteT = 0; grounded = false; }
  if (!jumpHeld && vy > P.jumpV * P.cutMult) vy = P.jumpV * P.cutMult; // release early = shorter jump
  vy = Math.max(-P.maxFall, vy - P.gravity * (vy < 0 ? P.fallMult : 1) * dt);

  const prevY = pos.y;
  pos.x += vel.x * dt;
  pos.y += vy * dt;
  const floor = groundHeight(pos.x, pos.z, groundMeshes, prevY + 0.5); // from the old feet, so fast falls can't skip the floor
  grounded = pos.y <= floor + 0.001 && vy <= 0;
  if (grounded) { pos.y = floor; vy = 0; }
}
```

## 4. Rapier physics

Rapier is the default engine: fast (Rust/WASM), deterministic, good character controller.
The `-compat` build inlines the WASM, so it loads from a CDN with no extra files.

```html
<script type="importmap">
{ "imports": {
  "three": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js",
  "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/",
  "@dimforge/rapier3d-compat": "https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.21.0/dist/rapier.mjs"
} }
</script>
```
(With Vite: `npm i @dimforge/rapier3d-compat@0.21.0`, same import.)

```js
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init(); // must finish before any other Rapier call

const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
world.timestep = 1 / 60;
const eventQueue = new RAPIER.EventQueue(true);
const entityByCollider = new Map(); // collider.handle -> your game object

// static ground (no rigid body = fixed)
world.createCollider(RAPIER.ColliderDesc.cuboid(20, 0.5, 20).setTranslation(0, -0.5, 0));

// dynamic body + collider, linked to a mesh. Shapes take HALF extents.
const synced = [];
function addCrate(mesh, x, y, z) {
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z));
  const col = world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 0.5, 0.5).setRestitution(0.2).setFriction(0.8), body);
  entityByCollider.set(col.handle, { kind: 'crate', mesh });
  synced.push({ body, mesh });
}

// fixed-timestep stepping inside your frame update
let acc = 0;
function stepPhysics(dt) {
  acc += dt;
  while (acc >= world.timestep) {
    movePlayer(world.timestep);  // kinematic moves go BEFORE step
    world.step(eventQueue);
    eventQueue.drainCollisionEvents((h1, h2, started) => {
      onContact(entityByCollider.get(h1), entityByCollider.get(h2), started);
    });
    acc -= world.timestep;
  }
  for (const { body, mesh } of synced) {
    mesh.position.copy(body.translation());
    mesh.quaternion.copy(body.rotation());
  }
}
```

### Character controller (walks slopes and steps, collides with the world)
```js
const playerBody = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 2, 0));
const playerCol = world.createCollider(RAPIER.ColliderDesc.capsule(0.5, 0.4), playerBody); // halfHeight, radius
const controller = world.createCharacterController(0.01); // small skin gap
controller.enableAutostep(0.4, 0.2, true);  // max step height, min width, include dynamic bodies
controller.enableSnapToGround(0.3);
controller.setMaxSlopeClimbAngle(THREE.MathUtils.degToRad(45));

let vy = 0, grounded = false;
function movePlayer(dt) {
  if (grounded) vy = jumpQueued ? 7 : -1; // small downward push keeps it glued to slopes
  else vy -= 20 * dt;
  jumpQueued = false;
  controller.computeColliderMovement(
    playerCol,
    { x: moveX * 6 * dt, y: vy * dt, z: moveZ * 6 * dt },
    RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, // otherwise pickups/triggers block the player like walls
  );
  const m = controller.computedMovement();
  grounded = controller.computedGrounded();
  const p = playerBody.translation();
  playerBody.setNextKinematicTranslation({ x: p.x + m.x, y: p.y + m.y, z: p.z + m.z });
}
```

### Sensors (pickups, triggers, kill zones)
```js
const coin = world.createCollider(
  RAPIER.ColliderDesc.ball(0.5).setTranslation(3, 1, 0)
    .setSensor(true)
    .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
    // a kinematic player vs a fixed sensor reports NOTHING without this line:
    .setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.DEFAULT | RAPIER.ActiveCollisionTypes.KINEMATIC_FIXED),
);
entityByCollider.set(coin.handle, { kind: 'coin' });
```
Events arrive in `drainCollisionEvents` with `started = true` on enter, `false` on exit.
Remove colliders/bodies only after draining (`world.removeRigidBody(body)` also removes its colliders).

### Raycast
```js
const ray = new RAPIER.Ray({ x: 0, y: 10, z: 0 }, { x: 0, y: -1, z: 0 });
const hit = world.castRay(ray, 20, true);
if (hit) { const point = ray.pointAt(hit.timeOfImpact); const what = entityByCollider.get(hit.collider.handle); }
```

### Rapier gotchas
- Shapes use half extents (`cuboid(0.5,0.5,0.5)` is a 1x1x1 box); `capsule(halfHeight, radius)`
  differs from `THREE.CapsuleGeometry(radius, height)` where `height` is the straight middle part.
- Fast small bodies (bullets): `RigidBodyDesc.dynamic().setCcdEnabled(true)`.
- Upright characters as dynamic bodies: `.lockRotations()`.
- Debug view: `const { vertices, colors } = world.debugRender();` into a `LineSegments` each frame.
- three.js also ships `three/addons/physics/RapierPhysics.js`, a minimal wrapper for demos;
  for a game, use Rapier directly as above.

## 5. Projectiles and pools

Never `new THREE.Mesh` per bullet, and never `scene.remove` + dispose per bullet.

```js
class Pool {
  constructor(create, size) { this.items = Array.from({ length: size }, create); }
  get() { const it = this.items.find((x) => !x.alive); if (it) it.alive = true; return it ?? null; }
  forEachAlive(fn) { for (const it of this.items) if (it.alive) fn(it); }
}
const bulletGeo = new THREE.SphereGeometry(0.12, 8, 6);
const bulletMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
const bullets = new Pool(() => {
  const mesh = new THREE.Mesh(bulletGeo, bulletMat);
  mesh.visible = false; scene.add(mesh);
  return { mesh, vel: new THREE.Vector3(), life: 0, alive: false };
}, 200);

function fire(origin, dir, speed = 30) {
  const b = bullets.get(); if (!b) return;
  b.mesh.position.copy(origin).addScaledVector(dir, 0.8); // spawn at the muzzle, not inside the shooter
  b.vel.copy(dir).multiplyScalar(speed);
  b.life = 1.5; b.mesh.visible = true;
}
function updateBullets(dt) {
  bullets.forEachAlive((b) => {
    b.mesh.position.addScaledVector(b.vel, dt);
    if ((b.life -= dt) <= 0) { b.alive = false; b.mesh.visible = false; }
  });
}
```
Hundreds of identical things on screen at once: one `InstancedMesh` and a data array instead of
one mesh each (see `templates/starter/src/fx.js` Particles for the pattern).

## 6. Enemies: steering and simple AI

```js
// seek: steer toward a target with a turn rate (lower = easier to dodge)
desired.subVectors(target, pos).setY(0).normalize().multiplyScalar(maxSpeed);
vel.lerp(desired, 1 - Math.exp(-turnRate * dt));

// separation: keep a crowd from stacking into one blob
for (const other of neighbors) {
  const d = pos.distanceTo(other.pos);
  if (d > 0 && d < 1.5) vel.addScaledVector(_v.subVectors(pos, other.pos).divideScalar(d * d), 4 * dt);
}
```

A tiny state machine is enough for most enemies:
```js
const AI = {
  idle(e, dt)   { if (dist(e, player) < 10 && canSee(e, player)) e.state = 'chase'; },
  chase(e, dt)  { seek(e, player.pos, dt); if (dist(e, player) < 2) { e.state = 'windup'; e.t = 0.4; } },
  windup(e, dt) { e.t -= dt; flash(e); if (e.t <= 0) { attack(e); e.state = 'recover'; e.t = 0.8; } }, // telegraph
  recover(e, dt){ e.t -= dt; if (e.t <= 0) e.state = 'chase'; },
};
for (const e of enemies) AI[e.state](e, dt);
```
Always telegraph attacks (wind-up pose, flash, sound) for at least 0.3 s.

## 7. Spawning and difficulty

- Spawn away from the player (min distance) and telegraph spawns (ring on the ground, 0.5-1 s).
- Drive difficulty from one number (`level` from elapsed time or score) and derive spawn interval,
  enemy speed and count from it with clamps (`Math.max(minInterval, base - level * k)`).
- Waves as data:
  ```js
  const WAVES = [
    { at: 0,  spawn: [['walker', 3]] },
    { at: 20, spawn: [['walker', 5], ['runner', 1]] },
    { at: 45, spawn: [['runner', 4], ['tank', 1]] },
  ];
  ```
- First 10 seconds: nothing can kill the player. Teach one thing at a time.
- Cap simultaneous enemies; pools enforce it for free.

## 8. Juice recipes

| Effect | How | When |
|---|---|---|
| Screen shake | trauma 0..1, offset = trauma^2 * max * noise, decays ~1.5/s; apply on top of the smoothed camera position | hits, explosions, big pickups |
| Hit-stop | freeze simulation dt for 50-100 ms, keep rendering | the player hits or gets hit |
| Squash and stretch | scale along velocity on jump/dash/land, keep volume (x*y*z ≈ 1), ease back | anything that moves fast |
| Flash | set `material.emissive` white for 60 ms; give each enemy its own material clone or use instance colors, or every enemy flashes | damage taken |
| Particles | pooled InstancedMesh burst, gravity, shrink with life | pickups, deaths, landings, dashes |
| Floating text | DOM element positioned with `v.project(camera)`, CSS transition up and fade | score popups, damage numbers |
| FOV kick | `camera.fov += 8` on dash/boost, damp back, `updateProjectionMatrix()` | speed boosts |
| Pitch variation | random detune ±5% per play; rising pitch for combos | every repeated sound |
| Slow motion | scale dt by 0.3 for 0.5 s on the final kill or a near miss | climaxes |

Easing helpers:
```js
const easeOutCubic = (t) => 1 - (1 - t) ** 3;
const easeOutBack = (t, s = 1.70158) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2;
const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;
```

## 9. Tuning rules of thumb

- Pickup hitboxes generous (larger than the mesh); hazard hitboxes strict (about 80-85 % of the mesh).
- Give the player brief invulnerability (1-1.5 s, blinking) after a hit, and knock them out of danger.
- Accelerate to max speed in about 0.1-0.15 s; instant feels twitchy, 0.5 s feels like ice.
- Buffer inputs (jump, attack) for ~0.1 s so presses slightly early still count.
- Keep every number in `CFG` and tweak while playing; note the values that felt right.
- A run of the core loop should last 30 s to 3 min before game over for a casual player.

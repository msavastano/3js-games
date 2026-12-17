# Rendering: look, lighting, models, post-processing, performance, mobile

## Contents
1. Renderer defaults
2. Four looks that work without assets
3. Lights, units and shadows
4. Materials
5. Procedural content
6. Sky and environment
7. Models and animation
8. Post-processing (WebGLRenderer)
9. WebGPURenderer, briefly
10. Performance
11. Mobile

---

## 1. Renderer defaults

```js
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;  // soft since r182
renderer.toneMapping = THREE.NeutralToneMapping; // or ACESFilmic / AgX for a filmic look
// outputColorSpace is already SRGBColorSpace: leave it.
```
- `NeutralToneMapping` keeps saturated, stylized colors close to what you picked.
  `ACESFilmicToneMapping` pushes bright colors toward white (cinematic, but washes out a palette).
  `AgXToneMapping` handles very bright highlights well. Pick one and tune lights under it.
- An opaque `scene.background` color is cheaper and avoids blending surprises; use
  `alpha: true` only if the page must show through.

## 2. Four looks that work without assets

| Look | Background / fog | Lights | Materials | Extras |
|---|---|---|---|---|
| Toybox (bright, friendly) | sky blue `0x9ad7ff`, fog same color | Hemisphere (sky `0xffffff`, ground `0x88aa66`, 1.8) + Directional 2.5 with shadows | `MeshStandardMaterial` roughness 0.6-0.9, pastel palette | rounded shapes (`RoundedBoxGeometry` from `three/addons/geometries/RoundedBoxGeometry.js`), soft shadows |
| Neon arena (dark, glowing) | near-black blue `0x0d1020` | dim Hemisphere 0.6-1.5, one Directional | dark matte floor; bright `emissive` or `MeshBasicMaterial` for glowing parts | `UnrealBloomPass` with threshold ~0.8, glow only on emissive things |
| Low-poly nature | warm sky, distance fog | Hemisphere + low warm sun (golden hour) | `flatShading: true`, vertex colors, `MeshLambertMaterial` is enough | noise-displaced terrain, instanced trees and rocks |
| Retro pixel | flat color | one Directional, no shadow softness | `MeshLambertMaterial` or `MeshToonMaterial` | `RenderPixelatedPass`, or render at low res with `setPixelRatio(0.25)` and CSS `image-rendering: pixelated` |

Palette discipline: 4-6 colors. The player and hazards get the most saturated colors; the
floor and scenery the least. Readability beats realism: a player must find themselves in 0.2 s.

## 3. Lights, units and shadows

three.js uses physically based light units (since r155; the old `useLegacyLights` is gone):
- `DirectionalLight`: 1.5-3 for daylight. `HemisphereLight` / `AmbientLight`: 0.5-2 as fill.
- `PointLight` / `SpotLight`: intensity in candela with `decay = 2`, so they need values like
  20-200 to light things a few units away. Set `distance` to bound their cost.
- Scene too dark? Raise intensities or exposure (`renderer.toneMappingExposure`), don't stack lights.
- Prefer 1 shadow-casting light. Each extra shadowed light re-renders the scene.

Shadows:
```js
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);              // 1024 on phones
const s = sun.shadow.camera;                      // orthographic box: as SMALL as the play area
s.left = s.bottom = -15; s.right = s.top = 15; s.near = 1; s.far = 60;
s.updateProjectionMatrix();
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; // fix acne / peter-panning
mesh.castShadow = true; floor.receiveShadow = true;      // opt in per mesh
```
Big worlds: move the light and its target with the player each frame
(`sun.position.copy(player.position).add(SUN_OFFSET); sun.target.position.copy(player.position); sun.target.updateMatrixWorld();`,
and add `sun.target` to the scene), or use `CSM` from `three/addons/csm/CSM.js`.
A cheap alternative for many small objects: a dark transparent circle under each one (blob shadow).

## 4. Materials

| Material | Use for |
|---|---|
| `MeshStandardMaterial` | default lit material (roughness/metalness) |
| `MeshPhysicalMaterial` | glass, clearcoat, sheen: expensive, use sparingly |
| `MeshLambertMaterial` | cheap matte lighting, great for low-poly and mobile |
| `MeshToonMaterial` | cel shading (pass a small `gradientMap` with `NearestFilter`) |
| `MeshBasicMaterial` | unlit: UI-like elements, glow cores, particles, skyboxes |
| `MeshNormalMaterial` | debugging only |

- Share one material between all meshes that look the same. Clone it only when one instance
  must change independently (hit flash), or use per-instance colors on an `InstancedMesh`.
- `flatShading: true` gives the faceted low-poly look from any geometry.
- Unlit glowing things that should not be dimmed by tone mapping: `toneMapped: false`.
- Transparent objects sort by object, not by triangle: keep them few, set `depthWrite: false`
  for effects, and use `renderOrder` when two overlap wrongly.

## 5. Procedural content

Canvas textures (labels, patterns, gradients):
```js
const c = document.createElement('canvas'); c.width = c.height = 256;
const g = c.getContext('2d'); /* draw */;
const tex = new THREE.CanvasTexture(c);
tex.colorSpace = THREE.SRGBColorSpace; // it holds colors
```

Terrain from noise (vertex displacement + vertex colors):
```js
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
const geo = new THREE.PlaneGeometry(200, 200, 128, 128); geo.rotateX(-Math.PI / 2);
const noise = new ImprovedNoise(), pos = geo.attributes.position, colors = [];
const low = new THREE.Color(0x4c8c4a), high = new THREE.Color(0xe8e2c8), c = new THREE.Color();
for (let i = 0; i < pos.count; i++) {
  const x = pos.getX(i), z = pos.getZ(i);
  const h = noise.noise(x * 0.02, 0, z * 0.02) * 12 + noise.noise(x * 0.08, 1, z * 0.08) * 2;
  pos.setY(i, h);
  c.lerpColors(low, high, THREE.MathUtils.smoothstep(h, 2, 10)); colors.push(c.r, c.g, c.b);
}
geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
geo.computeVertexNormals();
const terrain = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
```
Sample the same height function in gameplay code instead of raycasting the terrain.

Static scenery made of many parts: merge into one geometry
(`mergeGeometries` from `three/addons/utils/BufferGeometryUtils.js`; geometries must share the
same attributes) or use an `InstancedMesh` per repeated shape.

## 6. Sky and environment

- Simplest: `scene.background = new THREE.Color(...)` + `scene.fog = new THREE.Fog(sameColor, near, far)`.
- Gradient sky: a big `SphereGeometry` with `side: THREE.BackSide`, a vertical canvas gradient
  texture, `MeshBasicMaterial`, `fog: false`.
- Physical daytime sky: `Sky` from `three/addons/objects/Sky.js`
  (`sky.scale.setScalar(450000)`; set `sky.material.uniforms.sunPosition.value`).
- Reflections on metal/glossy materials without an HDR file:
  ```js
  import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  ```
- HDR environment files: `HDRLoader` (it was `RGBELoader` before r180) + `EquirectangularReflectionMapping`.

## 7. Models and animation

Only use models the user supplies or ones from CC0 libraries they agree to (for example Kenney,
Quaternius, Poly Haven for textures and HDRIs). Record the source and license next to the file.
Never pull art from a commercial game.

```js
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/libs/draco/gltf/');
const loader = new GLTFLoader(manager).setDRACOLoader(draco);
const gltf = await loader.loadAsync('assets/robot.glb');

// normalize: scale to a target height, stand it on y = 0
const model = gltf.scene;
const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3());
model.scale.setScalar(1.8 / size.y);
model.position.y -= box.min.y * model.scale.y;
model.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });

// animation
const mixer = new THREE.AnimationMixer(model);
const clip = (name) => THREE.AnimationClip.findByName(gltf.animations, name);
let current = mixer.clipAction(clip('Idle')).play();
function playAnim(name, fade = 0.2) {
  const next = mixer.clipAction(clip(name));
  if (next === current) return;
  next.reset().play(); current.crossFadeTo(next, fade, false); current = next;
}
// per frame: mixer.update(dt)

// many copies of a skinned (animated) model: clone with SkeletonUtils, not .clone()
const enemyModel = SkeletonUtils.clone(gltf.scene);
```
Meshopt-compressed files: `loader.setMeshoptDecoder(MeshoptDecoder)` from
`three/addons/libs/meshopt_decoder.module.js`. KTX2 textures: `KTX2Loader` with
`.setTranscoderPath('.../examples/jsm/libs/basis/').detectSupport(renderer)`.
Textures you load yourself: `colorSpace = THREE.SRGBColorSpace` for color/emissive maps only.

## 8. Post-processing (WebGLRenderer)

Add it only when it clearly improves the look; it costs fill rate on phones.
```js
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.8, 0.4, 0.85)); // strength, radius, threshold
composer.addPass(new OutputPass()); // tone mapping + sRGB: must be last
// loop: composer.render() instead of renderer.render(scene, camera)
// resize: composer.setSize(innerWidth, innerHeight) (and setPixelRatio if you change it)
```
- Bloom threshold near 0.8-1 so only emissive/bright things glow. Selective bloom on specific
  objects needs a layer-based two-pass setup; usually tuning emissive + threshold is enough.
- Other useful passes: `RenderPixelatedPass` (retro), `OutlinePass` (selection), `FXAAPass`/`SMAAPass`
  (antialiasing is off on composer render targets, add one of these if edges get jaggy),
  `AfterimagePass` (motion trails), `GlitchPass` (hit feedback, briefly).

## 9. WebGPURenderer, briefly

Use it only for TSL node materials or GPU compute (huge particle counts). Otherwise stay on
`WebGLRenderer`.
- Imports: `import * as THREE from 'three/webgpu'` and TSL from `three/tsl` (add both to the
  import map: `"three/webgpu": ".../build/three.webgpu.js"`, `"three/tsl": ".../build/three.tsl.js"`).
- Call `await renderer.init()` before sync calls outside `setAnimationLoop`.
- Post-processing is `THREE.RenderPipeline` (named `PostProcessing` before r183), not `EffectComposer`.
- `ShaderMaterial` GLSL and most WebGL-only addons don't work; it falls back to WebGL2 when WebGPU
  is unavailable, so test both paths.

## 10. Performance

Budget for 60 fps on a mid laptop and a recent phone:
- Draw calls (`renderer.info.render.calls`) under ~150 on desktop, ~80 on phones.
- Triangles under ~500k desktop, ~150k phones. One shadow-casting light. Pixel ratio ≤ 2.

Biggest wins, in order:
1. Same mesh many times → `InstancedMesh` (one draw call). Different geometries, same material →
   `BatchedMesh` (`addGeometry`, then `addInstance`, then `setMatrixAt`).
   After moving instances: `instanceMatrix.needsUpdate = true`, then `computeBoundingSphere()`
   or set `frustumCulled = false`, or instances vanish at screen edges.
2. Merge static scenery; set `matrixAutoUpdate = false` on objects that never move (call
   `updateMatrix()` once after placing them).
3. Reuse geometries/materials; pools instead of create/destroy.
4. Fewer, smaller textures (1024² is plenty for most game textures); KTX2 for big sets.
5. Tight shadow camera, smaller shadow map, fewer shadow casters (`castShadow` on characters,
   not on every pebble).
6. `renderer.compileAsync(scene, camera)` before play to avoid first-use shader hitches.
7. No allocations in the loop (scratch vectors at module level) to avoid GC stutters.

Disposal: when removing something for good, call `geometry.dispose()`, `material.dispose()`,
and `texture.dispose()` for each texture, unless shared with things still in use.
Restarting a level should reuse pooled objects rather than rebuild and leak.

## 11. Mobile

- `<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">`,
  `canvas { touch-action: none }`, `user-select: none` on the body, no long-press menu
  (`addEventListener('contextmenu', e => e.preventDefault())`).
- Pixel ratio cap 2 (or 1.5 if heavy); shadow map 1024; skip post-processing or make it optional.
- Portrait layouts: check the HUD and the play area with the smoke test `--mobile` screenshot.
- Touch controls are part of the game, not an afterthought: drag stick plus 1-2 big buttons.
- Audio unlock and fullscreen (`document.documentElement.requestFullscreen?.()`) need a tap.

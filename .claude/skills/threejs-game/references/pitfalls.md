# Pitfalls: version traps and symptom → fix

## Contents
1. Outdated patterns (tutorials and memory are often pre-r150)
2. API changes r150 → r188 that matter for games
3. Symptom → cause → fix
4. Debugging order when something is wrong

---

## 1. Outdated patterns to avoid

| Don't | Do |
|---|---|
| `<script src=".../three.min.js">`, global `THREE` | ES modules + import map (`build/three.js` and `three.min.js` were removed in r161) |
| `THREE.OrbitControls`, `examples/js/...` | `import { OrbitControls } from 'three/addons/controls/OrbitControls.js'` |
| `three@0.128` from cdnjs (old artifact habit) | Pinned current version, e.g. `three@0.187.0` from jsdelivr or unpkg |
| `new THREE.Clock()` | `new THREE.Timer()` + `timer.connect(document)` + `timer.update(t)` (Clock deprecated r183) |
| `PCFSoftShadowMap` | `PCFShadowMap` (soft since r182; PCFSoft is ignored with a warning) |
| `renderer.outputEncoding`, `texture.encoding`, `sRGBEncoding` | `outputColorSpace` (default sRGB), `texture.colorSpace = THREE.SRGBColorSpace` |
| `renderer.physicallyCorrectLights`, `useLegacyLights` | gone: lights are physically based; raise intensities |
| `Geometry`, `Face3` | `BufferGeometry` (Geometry was removed long ago) |
| `mergeBufferGeometries` | `mergeGeometries` |
| `RGBELoader` | `HDRLoader` (r180) |
| `CapsuleGeometry(radius, length)` | `CapsuleGeometry(radius, height)`: same meaning, renamed in r176 |
| `TextGeometry({ height })` | `TextGeometry({ depth })` (r163) |
| `requestAnimationFrame(loop)` | `renderer.setAnimationLoop(loop)` |
| `PostProcessing` (WebGPU) | `RenderPipeline` (r183) |
| `transformControls` added to scene | `scene.add(controls.getHelper())` (r169) |
| `PointerLockControls.getObject()` | `controls.object` (r168) |

## 2. API changes that matter for games (newest first)

- **r188 (next)**: `AmbientLight`/`HemisphereLight` add specular to standard materials (metals
  no longer black without an env map; fills may look brighter). `LightProbe` deprecated.
  `Object3D.DEFAULT_MATRIX_AUTO_UPDATE` deprecated: set `matrixAutoUpdate = false` per object.
- **r187**: PMREM rebuilt on cube render targets (environment reflections look slightly different).
- **r186**: `Object3D.dispose()` exists; custom classes with their own `dispose()` must call `super.dispose()`.
- **r185**: `Object3D.updateWorldMatrix()` honors `matrixWorldNeedsUpdate`: if you set
  `matrixAutoUpdate = false` and edit `.matrix` directly, also set `matrixWorldNeedsUpdate = true`.
- **r184**: `FirstPersonControls` has a new interaction model. Background/environment rotation
  aligned with object rotation. FBXLoader converts Z-up to Y-up itself.
- **r183**: `Clock` deprecated → `Timer`. `PostProcessing` → `RenderPipeline`. `Sky` looks different.
- **r182**: `PCFSoftShadowMap` deprecated → `PCFShadowMap`.
- **r181**: PBR materials brighter/more energy-conserving; WebGPU `renderAsync()` deprecated
  (call `await renderer.init()` once, then sync `render()`).
- **r180**: `RGBELoader` → `HDRLoader`.
- **r179**: `Timer` is in core (`THREE.Timer`), no addon import.
- **r176**: `CapsuleGeometry` `length` → `height`.
- **r174**: `Timer` no longer uses the Page Visibility API unless you call `timer.connect(document)`.
- **r171**: WebGPU imports are `three/webgpu` and `three/tsl`.
- **r163**: WebGL 1 removed. `stencil` is off by default (pass `stencil: true` if you use it).
- **r155**: physically based lighting is the only mode: old scenes render darker; point/spot
  `decay` is 2.
- **r152**: color management on by default; textures need `colorSpace` set correctly.

Updating an old project: step 10 releases at a time; deprecation warnings last about 10 releases.
Full list: https://github.com/mrdoob/three.js/wiki/Migration-Guide

## 3. Symptom → cause → fix

| Symptom | Likely cause | Fix |
|---|---|---|
| Black/empty screen, no errors | Camera inside or looking away from objects; nothing lit; `render` never called | Log `camera.position`, add `AxesHelper`, add a `MeshBasicMaterial` test cube at the origin |
| Page blank, console "Failed to resolve module specifier" | Import not covered by the import map, or the map comes after the module script | Map before any module script; import addons as `three/addons/...` |
| "Multiple instances of Three.js being imported" | Two URLs/versions of three (CDN + npm, or an addon pulled from another CDN) | One import map entry; every addon through `three/addons/` |
| CORS errors opening `index.html` directly | `file://` can't load modules | Serve over http (`npx serve`, `python3 -m http.server`, the smoke test) |
| Scene far too dark | Legacy light intensities with physical lighting | Directional 1.5-3, hemi 1-2, point lights 20-200 |
| Colors washed out / pastel | ACES tone mapping on saturated colors, or emissive too strong | `NeutralToneMapping`, lower `emissiveIntensity` |
| Texture colors too dark or too bright | Missing or wrong `colorSpace` | Color maps sRGB; normal/roughness/metalness maps stay linear |
| No shadows | Missing one of: `shadowMap.enabled`, `light.castShadow`, `mesh.castShadow`, `floor.receiveShadow`; or object outside the shadow camera box | Check all four; `CameraHelper(light.shadow.camera)` |
| Striped "acne" on surfaces / shadows detached | Bias | `shadow.bias = -0.0005`, `shadow.normalBias = 0.02`, tighter shadow box |
| Flicker where two surfaces meet (z-fighting) | Coplanar faces, or tiny `near` / huge `far` | Offset by 0.01, `near` ≥ 0.1, `far` as small as possible, `polygonOffset` on decals |
| Object missing from one side | Single-sided faces seen from behind | Fix normals/winding; `side: THREE.DoubleSide` only if needed |
| Instanced objects vanish near screen edges | Stale bounding sphere after moving instances | `computeBoundingSphere()` after updates, or `frustumCulled = false` |
| Instances don't move | Missing `instanceMatrix.needsUpdate = true` (and `instanceColor.needsUpdate` for colors) | Set it after `setMatrixAt` / `setColorAt` |
| Game runs faster on 120/144 Hz screens | Movement per frame, not per second | Multiply by `dt`; use exp-based damping |
| Objects pass through walls on lag spikes | Unclamped `dt`, no substeps | Clamp `dt` to 1/20, substep fast movers, sweep with a ray |
| Keys do nothing in an embedded page / iframe | Focus not on the page | Make the canvas focusable (`tabIndex = 0`) and `focus()` it on start; listen on `window` |
| Arrow keys or Space scroll the page | Default browser action | `preventDefault()` for those codes in `keydown` |
| Stuck keys after alt-tab | `keyup` lost while unfocused | Clear the held-keys set on `blur` |
| No sound | `AudioContext` created/resumed before a user gesture | Resume inside the first click/keydown handler |
| Pointer lock error | `requestPointerLock` outside a user gesture, or re-lock within ~1 s of Esc | Lock from a click handler; let the user click again |
| Memory/draw calls grow after each restart | Rebuilding meshes without disposing, listeners added again | Pools + one-time setup; dispose what you truly remove; add listeners once |
| Stutter every few seconds | Garbage collection from per-frame allocations | Scratch vectors, pools, no closures/arrays created in the loop |
| Hitch the first time something appears | Shader compiled on first use | `await renderer.compileAsync(scene, camera)` during loading |
| GLTF model huge, tiny, or sideways | Authoring scale/orientation | Normalize with `Box3` (see rendering.md §7) |
| Cloned animated enemies all share one pose or freeze | `object.clone()` on a skinned mesh | `SkeletonUtils.clone()` and one `AnimationMixer` per clone |
| Hit flash makes every enemy flash | Shared material | Clone the material per enemy, or use instance colors |
| Transparent things pop in front of/behind each other | Per-object sorting | Fewer transparent layers, `depthWrite: false`, `renderOrder` |
| Rapier pickup/sensor never fires for the player | Kinematic vs fixed collisions not enabled; or sensor blocks the character controller | `setActiveCollisionTypes(DEFAULT \| KINEMATIC_FIXED)` on the sensor; pass `QueryFilterFlags.EXCLUDE_SENSORS` to `computeColliderMovement` |
| WebGL context lost on mobile | GPU memory pressure (huge textures, many render targets) | Smaller textures, fewer render targets, listen for `webglcontextlost` and show a reload message |

## 4. Debugging order

1. Read the console: run the smoke test, which collects errors, failed requests and three.js warnings.
2. Confirm the loop runs (`renderer.info.render.frame` increases) and the canvas is sized (not 0×0).
3. Put a lit test cube at the origin in front of the camera. If it shows, the problem is your
   content; if not, it's the renderer/camera/lights setup.
4. Add helpers (`AxesHelper`, `GridHelper`, `CameraHelper` for shadows, `Box3Helper` for hitboxes).
5. Expose state on `window.__game` and inspect it from the console or the smoke test `--expect`.
6. Bisect: comment out systems (post-processing, shadows, physics) until it works, then add back.

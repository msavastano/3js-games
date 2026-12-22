// Pictures for the menus and the HUD: Kai's face with each expression and every weapon, drawn once
// with the same models the game uses.
import * as THREE from 'three';
import { Actor } from './rig.js';
import { Animator } from './motion.js';
import { kaiModel } from './hero.js';
import { castModel } from './cast.js';
import { weapon } from './weapons.js';
import { EXPR } from './face.js';
import { shared, wireMaterial } from './wire.js';

let R = null; const cache = {}; const cam = new THREE.PerspectiveCamera(16, 1, 0.1, 60);
function shot(key, w, h, build, frame) {
  if (cache[key]) return cache[key]; R ??= new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); R.setPixelRatio(1); R.setSize(w, h); R.setClearColor(0, 0);
  const res = shared.uRes.value.clone(), px = shared.uPx.value; shared.uRes.value.set(w, h); shared.uPx.value = 1.3; const s = new THREE.Scene(), done = build(s); cam.aspect = w / h; frame(cam); cam.updateProjectionMatrix(); R.render(s, cam); done?.(); shared.uRes.value.copy(res); shared.uPx.value = px; return (cache[key] = R.domElement.toDataURL('image/png'));
}
const look = (c, x, y, z, d, up = 0.02) => { c.position.set(x, y + d * up, z + d); c.lookAt(x, y, z); };
const pose = (a, stance, yaw) => { const an = new Animator(a, stance); for (let i = 0; i < 24; i++) { an.play('i', { clip: 'idle', time: 1, t: 1 }, 0.001, 1 / 60); an.apply(1 / 60); } a.group.rotation.y = yaw; };
export const face = (e) => shot('face-' + e, 192, 192, (s) => { const a = new Actor(kaiModel()); s.add(a.group); pose(a, 'relax', 0.5); a.mat.uniforms.uExpr.value = EXPR[e]; return () => a.dispose(); }, (c) => look(c, 0.02, 1.60, 0, 1.95));
export const villain = (id) => shot('v-' + id, 220, 220, (s) => { const a = new Actor(castModel(id)); s.add(a.group); pose(a, 'relax', 0.5); return () => a.dispose(); }, (c) => { const y = castModel(id).p.headY; look(c, 0.02, y + 0.10, 0, 3.0); });
export const arm = (w) => shot('w-' + w.id, 200, 100, (s) => { const m = new THREE.Mesh(weapon(w.id, w.len).geo, wireMaterial({ fog: 0 })); m.rotation.set(0, 0.35, -Math.PI / 2 + 0.22, 'ZYX'); s.add(m); return () => m.material.dispose(); }, (c) => look(c, w.len * 0.42, 0.06 + w.len * 0.09, 0, w.len * 2.7 + 0.8, 0));
export const finish = () => { R?.dispose(); R?.forceContextLoss(); R = null; };

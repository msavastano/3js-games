// Development page: draws any character from any angle. Open gallery.html and use window.G in the console.
import * as THREE from 'three';
import { Actor } from './rig.js';
import { shared, wireMaterial } from './wire.js';
import { kaiModel } from './hero.js';
import { Animator, STANCE, SWINGS } from './motion.js';
import { Sculpt } from './sculpt.js';
import { weapon, WEAPON_IDS } from './weapons.js';
import { ERAS } from './eras.js';
import { CAST, castModel, shieldGeo } from './cast.js';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
document.body.append(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#070914');
const cam = new THREE.PerspectiveCamera(20, 1, 0.1, 100);
const models = { kai: kaiModel }; for (const id in CAST) models[id] = () => castModel(id);
window.G = {
  THREE, scene, cam, renderer, models, Actor, shared, Animator, STANCE, SWINGS, Sculpt, weapon, WEAPON_IDS, ERAS, CAST, shieldGeo,
  arm(a, id) { const c = CAST[id], an = a.anim; if (c.weapon) { const w = weapon(c.weapon[0]); a.setWeapon(w.geo, c.weapon[1] ?? 'R'); } if (c.shield) a.setShield(shieldGeo(c.shield)); },
  /** Poses an actor by playing a clip for a while, so cloth settles. info(t) returns the clip state. */
  act(a, stance, info, T = 0.6) { const an = new Animator(a, stance); for (let t = 0; t <= T; t += 1 / 60) { an.play('x', info(t), 0.001, 1 / 60); an.apply(1 / 60); } return an; },
  /** cells: [{ who, yaw, y, h, expr, pose(actor) }] drawn left to right in a grid. */
  sheet(cells, cols, cw, ch) {
    const rows = Math.ceil(cells.length / cols);
    renderer.setPixelRatio(1); renderer.setSize(cols * cw, rows * ch); shared.uRes.value.set(cw, ch); shared.uPx.value = 1;
    renderer.setScissorTest(true); const out = [];
    cells.forEach((c, i) => {
      const a = c.geo ? { group: new THREE.Group(), mat: wireMaterial({ fog: 0 }), dispose() { this.group.removeFromParent(); } } : new Actor(models[c.who]()); if (c.geo) a.group.add(new THREE.Mesh(c.geo, a.mat)); scene.add(a.group); a.group.rotation.y = c.yaw ?? 0; a.mat.uniforms.uExpr.value = c.expr ?? 0; if (c.weapon) a.setWeapon(c.weapon); c.pose?.(a);
      const h = c.h ?? 2, d = h / 2 / Math.tan(Math.PI / 18); cam.aspect = cw / ch; cam.position.set(c.x ?? 0, (c.y ?? 0.95) + d * (c.tilt ?? 0.08), d); cam.lookAt(c.x ?? 0, c.y ?? 0.95, 0); cam.updateProjectionMatrix();
      const x = (i % cols) * cw, y = (rows - 1 - Math.floor(i / cols)) * ch; renderer.setViewport(x, y, cw, ch); renderer.setScissor(x, y, cw, ch); renderer.render(scene, cam);
      out.push({ tris: renderer.info.render.triangles, calls: renderer.info.render.calls }); a.dispose();
    });
    return out;
  },
};
window.ready = true;

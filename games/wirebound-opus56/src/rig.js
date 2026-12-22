// Rig: the shared two-legged skeleton (proportions in, joints out), dangling chains for hair, scarves
// and capes, and the class that owns one character on screen.
import * as THREE from 'three';
import { Sculpt } from './sculpt.js';
import { wireMaterial } from './wire.js';

export const BASE = {
  hipY: 0.90, spineY: 1.03, chestY: 1.18, neckY: 1.41, headY: 1.475, hipW: 0.092, legU: 0.41, legL: 0.395, ankleY: 0.085,
  shW: 0.168, shY: 1.345, shZ: -0.005, armU: 0.262, armL: 0.235, armA: 0.70, hand: 0.075, lean: 0,
};

/** Joint positions in character space (facing +z, right hand at -x). */
export function joints(p = {}) {
  p = { ...BASE, ...p };
  const J = { hips: [0, p.hipY, 0], spine: [0, p.spineY, 0], chest: [0, p.chestY, 0], neck: [0, p.neckY, p.neckZ ?? -0.005], head: [0, p.headY, p.headZ ?? 0.004] };
  for (const [k, s] of [['R', -1], ['L', 1]]) {
    const dx = Math.sin(p.armA) * s, dy = -Math.cos(p.armA), a = [p.shW * s, p.shY, p.shZ];
    const e = [a[0] + dx * p.armU, a[1] + dy * p.armU, a[2]], w = [e[0] + dx * p.armL, e[1] + dy * p.armL, e[2]];
    J['armU' + k] = a; J['armF' + k] = e; J['hand' + k] = w;
    const top = p.ankleY + p.legL + p.legU;
    J['leg' + k] = [p.hipW * s, top, 0]; J['shin' + k] = [p.hipW * s * 1.04, p.ankleY + p.legL, 0.004]; J['foot' + k] = [p.hipW * s * 1.08, p.ankleY, -0.008];
  }
  return { p, J };
}
const PARENT = { hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', armUR: 'chest', armFR: 'armUR', handR: 'armFR', armUL: 'chest', armFL: 'armUL', handL: 'armFL', legR: 'hips', shinR: 'legR', footR: 'shinR', legL: 'hips', shinL: 'legL', footL: 'shinL' };

/**
 * spec: { p: proportions, dangles: [{ name, parent, pts, stiff, damp, grav, wind }], sculpt(s, k), face, outline }
 * Returns a shared model: geometry plus everything needed to make instances.
 */
export function makeModel(spec) {
  const { p, J } = joints(spec.p);
  const names = Object.keys(PARENT), parent = { ...PARENT }, at = { ...J };
  const dangles = typeof spec.dangles === 'function' ? spec.dangles({ p, J }) : spec.dangles ?? [];
  for (const d of dangles) for (let i = 0; i < d.pts.length - 1; i++) { const n = d.name + i; names.push(n); parent[n] = i ? d.name + (i - 1) : d.parent; at[n] = d.pts[i]; }
  const index = Object.fromEntries(names.map((n, i) => [n, i]));
  const s = new Sculpt(index);
  spec.sculpt(s, { p, J, d: Object.fromEntries(dangles.map((d) => [d.name, d])) });
  const geometry = s.geometry();
  geometry.boundingSphere.radius *= 2.2;
  return { spec, p, J, names, parent, at, index, dangles, geometry, face: spec.face ?? null };
}

export class Actor {
  constructor(model, o = {}) {
    this.model = model;
    this.group = new THREE.Group();
    const inverses = [];
    this.bones = model.names.map((n) => {
      const b = new THREE.Bone(); b.name = n; const pn = model.parent[n], a = model.at[n], q = pn ? model.at[pn] : [0, 0, 0];
      b.position.set(a[0] - q[0], a[1] - q[1], a[2] - q[2]); inverses.push(new THREE.Matrix4().makeTranslation(-a[0], -a[1], -a[2])); return b;
    });
    this.b = Object.fromEntries(model.names.map((n, i) => [n, this.bones[i]]));
    model.names.forEach((n, i) => { const pn = model.parent[n]; (pn ? this.b[pn] : this.group).add(this.bones[i]); });
    this.rest = this.bones.map((b) => b.position.clone());
    this.mat = wireMaterial({ face: model.face, outline: model.spec.outline ?? 1.5, fog: 0, ...o.mat });
    this.mesh = new THREE.SkinnedMesh(model.geometry, this.mat);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    this.mesh.bind(new THREE.Skeleton(this.bones, inverses), new THREE.Matrix4());
    this.sockets = {};
    for (const k of ['R', 'L']) { // weapon sockets: blade along +y of the socket, edge along +x
      const h = new THREE.Group(), sgn = k === 'R' ? -1 : 1, A = model.p.armA, d = new THREE.Vector3(Math.sin(A) * sgn, -Math.cos(A), 0);
      h.position.copy(d).multiplyScalar(model.p.hand);
      h.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(d, new THREE.Vector3(0, 0, 1), new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 0, 1))));
      this.b['hand' + k].add(h); this.sockets[k] = h;
    }
    this.weapon = null;
  }
  setWeapon(geo, hand = 'R', mat = null) {
    if (this.weapon) this.weapon.removeFromParent();
    this.weapon = null; if (!geo) return;
    this.weapon = new THREE.Mesh(geo, mat ?? this.mat); this.weapon.frustumCulled = false;
    this.sockets[hand].add(this.weapon);
  }
  /** Shields face forward from the left forearm. */
  setShield(geo) {
    const h = new THREE.Group(), m = this.model, A = m.p.armA; h.position.set(Math.sin(A) * m.p.hand * 0.5, -Math.cos(A) * m.p.hand * 0.5, 0.03);
    this.shield = new THREE.Mesh(geo, this.mat); this.shield.frustumCulled = false; h.add(this.shield); this.b.handL.add(h); this.shieldPivot = h;
  }
  dispose() { this.group.removeFromParent(); this.mat.dispose(); this.mesh.skeleton.dispose(); }
}

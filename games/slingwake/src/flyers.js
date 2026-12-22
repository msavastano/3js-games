// The flyers: suits built from primitives, one skinned mesh each (a single draw call), and the
// procedural animation that makes them lean, trail their limbs, aim, swing, kick and tumble.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CREWS, BUILDS, CFG } from './config.js';

const { Vector3, Quaternion, Euler, Matrix4, Color } = THREE;

// ---------------------------------------------------------------- skeleton (faces -Z, +X is right)
const BONES = [
  ['pelvis', null, 0, 0, 0],
  ['spine', 'pelvis', 0, 0.13, 0],
  ['chest', 'spine', 0, 0.2, 0],
  ['neck', 'chest', 0, 0.38, 0.01],
  ['head', 'neck', 0, 0.09, 0],
  ['armR', 'chest', 0.31, 0.27, 0], ['foreR', 'armR', 0, -0.34, 0], ['handR', 'foreR', 0, -0.33, 0],
  ['armL', 'chest', -0.31, 0.27, 0], ['foreL', 'armL', 0, -0.34, 0], ['handL', 'foreL', 0, -0.33, 0],
  ['thighR', 'pelvis', 0.135, -0.09, 0], ['shinR', 'thighR', 0, -0.45, 0], ['footR', 'shinR', 0, -0.45, 0],
  ['thighL', 'pelvis', -0.135, -0.09, 0], ['shinL', 'thighL', 0, -0.45, 0], ['footL', 'shinL', 0, -0.45, 0],
  ['vaneRU', 'chest', 0.13, 0.27, 0.23], ['vaneLU', 'chest', -0.13, 0.27, 0.23],
  ['vaneRD', 'chest', 0.12, 0.04, 0.22], ['vaneLD', 'chest', -0.12, 0.04, 0.22],
];
const BI = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
for (const b of BONES) { // absolute rest position of each joint; parents come first in the list
  b.abs = new Vector3(b[2], b[3], b[4]);
  if (b[1]) b.abs.add(BONES[BI[b[1]]].abs);
}

// ---------------------------------------------------------------- geometry kit
const S = {
  shell: [0.34, 0.25, 0], lacquer: [0.2, 0.35, 0], cloth: [0.92, 0, 0], rubber: [0.7, 0.05, 0],
  brass: [0.28, 0.95, 0], steel: [0.32, 0.9, 0], glass: [0.05, 0.6, 0.12], glow: [0.4, 0, 2.6], dim: [0.4, 0, 0.9],
};
class Kit {
  constructor() { this.parts = []; }
  /** Adds a primitive to a bone, in that bone's space. r = [x, y, z] rotation, s = scale. */
  add(bone, geo, color, surf, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const sc = Array.isArray(s) ? new Vector3(...s) : new Vector3(s, s, s);
    const m = new Matrix4().compose(new Vector3(...p), new Quaternion().setFromEuler(new Euler(...r)), sc);
    g.applyMatrix4(m);
    if (m.determinant() < 0) { // mirrored: flip the winding back
      for (const name of ['position', 'normal']) {
        const a = g.attributes[name].array;
        for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; }
      }
    }
    const b = BONES[BI[bone]].abs;
    g.translate(b.x, b.y, b.z);
    const n = g.attributes.position.count, c = new Color(color);
    const col = new Float32Array(n * 3), sf = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { col.set([c.r, c.g, c.b], i * 3); sf.set(surf, i * 3); si[i * 4] = BI[bone]; sw[i * 4] = 1; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSurf', new THREE.BufferAttribute(sf, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    this.parts.push(g);
  }
  build() { const g = mergeGeometries(this.parts); g.computeBoundingSphere(); return g; }
}
/** A curved armour plate: a slice of a lathe, centred on the front (-Z), `wide` radians across. */
const plate = (pts, wide, seg = 16) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg, Math.PI - wide / 2, wide);
const lathe = (pts, seg = 20) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
const box = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
const ball = (r, w = 16, h = 10) => new THREE.SphereGeometry(r, w, h);
const cyl = (a, b, h, seg = 16) => new THREE.CylinderGeometry(a, b, h, seg);
const ring = (R, r, seg = 24, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, 5, Math.min(seg, 18), arc);
const caps = (r, h) => (r < 0.02 ? new THREE.CapsuleGeometry(r, h, 2, 6) : new THREE.CapsuleGeometry(r, h, 4, 12));

/** A curved shell plate: part of a sphere-ish lathe, scaled. Good for pauldrons and chest armour. */
const dome = (r, cut = 0.5) => new THREE.SphereGeometry(r, 18, 7, 0, Math.PI * 2, 0, Math.PI * cut);

function vaneShape(long) {
  const s = new THREE.Shape();
  s.moveTo(0, -0.05); s.quadraticCurveTo(long * 0.45, -0.2, long, -0.02);
  s.quadraticCurveTo(long * 0.92, 0.06, long * 0.74, 0.09); s.quadraticCurveTo(long * 0.4, 0.1, 0, 0.05); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 10 });
}

const HELMS = {
  // Lanternjacks: a leather-and-brass flying helmet with one wide goggle
  aviator(k, C) {
    k.add('head', ball(0.172, 26, 18), C.main, S.lacquer, [0, 0.14, 0.01], [0, 0, 0], [0.96, 1.06, 1.08]);
    k.add('head', new THREE.SphereGeometry(0.168, 26, 12, Math.PI * 1.13, Math.PI * 0.74, Math.PI * 0.33, Math.PI * 0.27), C.visor, S.glass, [0, 0.145, -0.022], [0, 0, 0], [1.02, 1.04, 1.12]);
    k.add('head', ring(0.166, 0.0125, 30, Math.PI * 0.86), C.trim, S.brass, [0, 0.205, -0.012], [Math.PI / 2 + 0.02, 0, Math.PI * 1.07], [1.0, 1.1, 1]);
    k.add('head', ring(0.166, 0.0125, 30, Math.PI * 0.86), C.trim, S.brass, [0, 0.092, -0.012], [Math.PI / 2 - 0.02, 0, Math.PI * 1.07], [1.0, 1.1, 1]);
    for (const x of [-1, 1]) {
      k.add('head', cyl(0.062, 0.07, 0.05, 20), C.second, S.shell, [x * 0.168, 0.13, 0.02], [0, 0, Math.PI / 2]);
      k.add('head', ring(0.05, 0.01), C.trim, S.brass, [x * 0.197, 0.13, 0.02], [0, Math.PI / 2, 0]);
      k.add('head', ball(0.022, 10, 8), C.glow, S.glow, [x * 0.196, 0.13, 0.02]);
    }
    k.add('head', box(0.036, 0.05, 0.3, 0.015), C.trim, S.lacquer, [0, 0.312, 0.035], [0.16, 0, 0]); // crest ridge
    k.add('head', box(0.13, 0.075, 0.09, 0.03), C.second, S.shell, [0, 0.035, -0.135]);             // breather
    for (const x of [-1, 1]) k.add('head', cyl(0.024, 0.028, 0.05, 12), C.trim, S.brass, [x * 0.052, 0.022, -0.17], [Math.PI / 2 - 0.3, 0, x * -0.3]);
  },
  // Brineguard: a riveted diving bell with three portholes
  bell(k, C) {
    k.add('head', ball(0.2, 28, 20), C.main, S.steel, [0, 0.14, 0], [0, 0, 0], [1, 1.03, 1]);
    k.add('head', lathe([[0.2, -0.05], [0.225, -0.04], [0.235, 0], [0.215, 0.03], [0.19, 0.04]], 28), C.second, S.brass, [0, 0.0, 0]);
    for (const [ang, r] of [[0, 0.098], [1.15, 0.06], [-1.15, 0.06]]) {
      const d = 0.186, x = -Math.sin(ang) * d, z = -Math.cos(ang) * d;
      k.add('head', cyl(r, r * 1.08, 0.04, 24), C.second, S.brass, [x, 0.145, z], [Math.PI / 2, 0, -ang]);
      k.add('head', dome(r * 0.86, 0.5), C.visor, [0.06, 0.4, 0.8], [x * 1.02, 0.145, z * 1.02], [-Math.PI / 2, 0, -ang], [1, 0.45, 1]);
      if (r > 0.08) for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; k.add('head', ball(0.0095, 6, 5), C.trim, S.brass, [Math.cos(a) * r * 0.97, 0.145 + Math.sin(a) * r * 0.97, z - 0.022]); }
    }
    k.add('head', cyl(0.03, 0.045, 0.05, 14), C.second, S.brass, [0, 0.355, 0]);
    k.add('head', ring(0.035, 0.01), C.trim, S.brass, [0, 0.4, 0]);
    for (const x of [-1, 1]) k.add('head', ring(0.1, 0.02, 14, Math.PI * 0.8), C.under, S.rubber, [x * 0.13, 0.06, 0.13], [0, x * 0.9, x > 0 ? -0.4 : 2.9 + 0.2]);
  },
  // Glass Choir: a tall faceted crystal with a lit seam and a crown of shards
  prism(k, C) {
    const gem = new THREE.IcosahedronGeometry(0.18, 1);
    k.add('head', gem, C.main, [0.12, 0.5, 0], [0, 0.15, 0.01], [0.2, 0.3, 0], [0.9, 1.25, 1.02]);
    k.add('head', new THREE.OctahedronGeometry(0.1, 0), C.visor, S.dim, [0, 0.16, -0.125], [0, 0, 0], [0.5, 1.7, 0.75]);
    k.add('head', new THREE.OctahedronGeometry(0.1, 0), C.second, [0.1, 0.7, 0], [0, 0.16, -0.112], [0, 0, 0], [0.95, 1.95, 0.72]);
    for (let i = 0; i < 7; i++) {
      const a = ((i - 3) / 3) * 1.25, h = 0.2 - Math.abs(i - 3) * 0.03;
      k.add('head', new THREE.ConeGeometry(0.024, h, 5), i % 2 ? C.trim : C.glow, i % 2 ? [0.08, 0.4, 0.2] : S.dim, [Math.sin(a) * 0.16, 0.24 + Math.cos(a) * 0.12, 0.06], [0.5, 0, -a * 0.85]);
    }
  },
  // Soot Court: a cast-iron furnace door with a burning grille and two swept exhaust stacks
  furnace(k, C) {
    k.add('head', lathe([[0.0, 0.34], [0.09, 0.325], [0.155, 0.27], [0.178, 0.17], [0.172, 0.05], [0.13, -0.03], [0, -0.04]], 8), C.main, [0.45, 0.75, 0], [0, 0, 0.012], [0, Math.PI / 8, 0]);
    k.add('head', box(0.21, 0.19, 0.06, 0.02), C.under, S.steel, [0, 0.135, -0.155], [0.06, 0, 0]);
    for (let i = 0; i < 4; i++) k.add('head', box(0.165 - Math.abs(i - 1.2) * 0.012, 0.016, 0.03, 0.006), C.visor, S.glow, [0, 0.085 + i * 0.036, -0.178], [0.06, 0, 0]);
    k.add('head', box(0.25, 0.04, 0.09, 0.015), C.second, S.lacquer, [0, 0.245, -0.14], [0.35, 0, 0]);
    for (const x of [-1, 1]) {
      k.add('head', ring(0.17, 0.034, 16, Math.PI * 0.62), C.main, S.steel, [x * 0.16, 0.2, 0.17], [0, Math.PI / 2 + x * -0.28, 0], [1, 1, 1]);
      k.add('head', cyl(0.042, 0.036, 0.045, 14), C.trim, S.brass, [x * 0.235, 0.375, 0.21], [0.9, 0, x * -0.2]);
      k.add('head', cyl(0.028, 0.028, 0.05, 12), C.glow, S.glow, [x * 0.236, 0.38, 0.214], [0.9, 0, x * -0.2]);
    }
    k.add('head', box(0.05, 0.03, 0.26, 0.01), C.trim, S.brass, [0, 0.335, 0.02], [0.1, 0, 0]);
  },
};

const cache = new Map();
function suitGeometry(crewId, build) {
  const key = `${crewId}:${build}`;
  if (cache.has(key)) return cache.get(key);
  const C = CREWS[crewId], k = new Kit();
  const heavy = build === 'anchor', slim = build === 'scout', gun = build === 'gunner', cap = build === 'captain';
  const w = heavy ? 1.18 : slim ? 0.92 : 1;

  // torso: ribbed undersuit, sculpted chest shell, belt
  k.add('pelvis', lathe([[0, -0.13], [0.09, -0.125], [0.155, -0.06], [0.168, 0.02], [0.15, 0.1], [0, 0.11]], 22), C.under, S.cloth, [0, 0, 0], [0, 0, 0], [1.08 * w, 1, 0.82]);
  k.add('pelvis', ring(0.163, 0.024, 28), C.second, S.shell, [0, 0.055, 0], [Math.PI / 2, 0, 0], [1.1 * w, 0.86, 1.4]);
  k.add('pelvis', box(0.085, 0.065, 0.035, 0.012), C.trim, S.brass, [0, 0.055, -0.152]);
  k.add('pelvis', ball(0.02, 10, 8), C.glow, S.glow, [0, 0.055, -0.17]);
  for (const x of [-1, 1]) k.add('pelvis', box(0.07, 0.15, 0.2, 0.03), C.main, S.lacquer, [x * 0.185 * w, -0.035, 0], [0, 0, x * 0.16]);
  for (const x of [-1, 1]) k.add('pelvis', box(0.06, 0.08, 0.06, 0.015), C.second, S.cloth, [x * 0.12 * w, 0.03, 0.14]);
  for (let i = 0; i < 4; i++) k.add('spine', ring(0.128 + i * 0.005, 0.026, 24), i % 2 ? C.under : C.second, S.rubber, [0, -0.02 + i * 0.052, 0], [Math.PI / 2, 0, 0], [1.1 * w, 0.84, 1]);
  k.add('chest', lathe([[0, -0.07], [0.12, -0.06], [0.175, 0.03], [0.212, 0.15], [0.205, 0.26], [0.14, 0.345], [0.07, 0.38], [0, 0.385]], 26), C.under, S.cloth, [0, 0, 0], [0, 0, 0], [1.14 * w, 1, 0.8]);
  // breastplate: a broad shield with a keel, a darker rib plate below and trimmed edges
  const cs = [1.17 * w, 1, 0.86];
  k.add('chest', plate([[0.15, 0.03], [0.2, 0.045], [0.226, 0.14], [0.224, 0.22], [0.19, 0.29], [0.15, 0.315]], 2.75, 22), C.main, S.lacquer, [0, 0, -0.004], [0, 0, 0], cs);
  k.add('chest', plate([[0.12, -0.085], [0.166, -0.05], [0.19, 0.02], [0.2, 0.05], [0.17, 0.055]], 2.3, 18), C.second, S.shell, [0, 0, 0], [0, 0, 0], cs);
  for (const [r, y, arc] of [[0.203, 0.046, 2.75], [0.186, 0.292, 2.6]]) k.add('chest', ring(r, 0.0095, 24, arc), C.trim, S.brass, [0, y, -0.004], [Math.PI / 2, 0, Math.PI * 1.5 - arc / 2], [cs[0], cs[2], 1]);
  k.add('chest', box(0.034, 0.22, 0.05, 0.014), C.main, S.lacquer, [0, 0.165, -0.183], [0.04, 0, 0]); // keel
  for (const x of [-1, 1]) {
    k.add('chest', box(0.05, 0.16, 0.024, 0.01), C.second, S.cloth, [x * 0.14 * w, 0.31, -0.07], [-0.95, 0, x * 0.12]); // harness
  }
  k.add('chest', cyl(0.047, 0.055, 0.035, 20), C.trim, S.brass, [0, 0.15, -0.2], [Math.PI / 2, 0, 0]); // chest lamp
  k.add('chest', dome(0.04, 0.5), C.glow, S.glow, [0, 0.15, -0.215], [-Math.PI / 2, 0, 0], [1, 0.6, 1]);
  k.add('chest', lathe([[0.1, 0], [0.128, 0.01], [0.13, 0.045], [0.1, 0.06]], 24), C.second, S.shell, [0, 0.335, 0]); // collar
  k.add('neck', cyl(0.07, 0.085, 0.12, 16), C.under, S.rubber, [0, 0.03, 0]);

  // back: the wake lamp, a glowing reservoir in a brass cage, with two jets
  k.add('chest', box(0.27 * w, 0.32, 0.12, 0.04), C.second, S.shell, [0, 0.155, 0.185]);
  k.add('chest', caps(0.062, 0.17), C.glow, [0.3, 0, 1.7], [0, 0.165, 0.275]);
  for (const y of [0.045, 0.165, 0.285]) k.add('chest', ring(0.072, 0.0105, 18), C.trim, S.brass, [0, y, 0.275], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++) { const a = i * 1.05 - 1.57; k.add('chest', cyl(0.007, 0.007, 0.27, 6), C.trim, S.brass, [Math.sin(a) * 0.073, 0.165, 0.275 + Math.cos(a) * 0.073]); }
  for (const x of [-1, 1]) {
    k.add('chest', lathe([[0.035, 0.12], [0.055, 0.1], [0.055, 0.0], [0.04, -0.04], [0.065, -0.11], [0.055, -0.112], [0.03, -0.05]], 18), C.main, S.steel, [x * 0.155 * w, 0.02, 0.235], [0.22, 0, x * 0.1]);
    k.add('chest', cyl(0.045, 0.05, 0.02, 14), C.glow, S.glow, [x * 0.163 * w, -0.055, 0.216], [0.22, 0, x * 0.1]);
    k.add('chest', ring(0.09, 0.012, 12, Math.PI * 0.9), C.under, S.rubber, [x * 0.12 * w, 0.32, 0.12], [0.2, Math.PI / 2, 0]);
  }

  // arms
  const pr = heavy ? 0.165 : slim ? 0.105 : 0.128;
  for (const [s, x] of [['R', 1], ['L', -1]]) {
    k.add('arm' + s, ball(0.085, 16, 12), C.under, S.rubber);
    k.add('arm' + s, dome(pr, 0.56), C.main, S.lacquer, [x * 0.025, 0.012, 0], [0, 0, x * -0.42], [1, 0.95, 1.06]);
    k.add('arm' + s, ring(pr * 0.985, 0.011, 24), C.trim, S.brass, [x * 0.018, -0.008, 0], [Math.PI / 2, 0, 0], [1, 1.06, 1]);
    if (heavy) k.add('arm' + s, dome(pr * 1.12, 0.36), C.second, S.lacquer, [x * 0.045, 0.045, 0], [0, 0, x * -0.5]);
    k.add('arm' + s, caps(0.062 * w, 0.17), C.under, S.cloth, [0, -0.17, 0]);
    for (let i = 0; i < 2; i++) k.add('arm' + s, ring(0.064 * w, 0.013, 16), C.second, S.cloth, [0, -0.14 - i * 0.07, 0], [Math.PI / 2, 0, 0]);
    k.add('fore' + s, ball(0.07 * w, 14, 10), C.under, S.rubber);
    k.add('fore' + s, dome(0.062 * w, 0.5), C.main, S.lacquer, [0, 0, 0.022], [Math.PI / 2, 0, 0]); // elbow cap
    k.add('fore' + s, lathe([[0.05, 0.0], [0.07, -0.03], [0.082, -0.12], [0.07, -0.25], [0.06, -0.28], [0.05, -0.285]].map(([a, b]) => [a * w, b]).reverse(), 18), C.main, S.lacquer, [0, -0.01, 0]);
    k.add('fore' + s, ring(0.066 * w, 0.013, 18), C.trim, S.brass, [0, -0.275, 0], [Math.PI / 2, 0, 0]);
    // gloves: palm, fingers, thumb
    k.add('hand' + s, box(0.085, 0.085, 0.045, 0.018), C.under, S.rubber, [0, -0.045, 0]);
    for (let i = 0; i < 4; i++) k.add('hand' + s, caps(0.0115, 0.05), C.under, S.rubber, [-0.031 + i * 0.0205, -0.115, -0.012], [0.45, 0, 0]);
    k.add('hand' + s, caps(0.013, 0.04), C.under, S.rubber, [x * -0.05, -0.05, -0.02], [0.4, 0, x * -0.6]);
    k.add('hand' + s, box(0.09, 0.05, 0.03, 0.012), C.second, S.shell, [0, -0.04, 0.025]);
  }
  // right forearm: the coilbow, a pair of bent rails that throw bolts
  const L = gun ? 0.44 : 0.33;
  k.add('foreR', box(0.075, 0.2, 0.075, 0.02), C.second, S.steel, [0.012, -0.16, 0.088]);
  for (const x of [-1, 1]) k.add('foreR', caps(0.0145, L), C.trim, S.brass, [0.012 + x * 0.045, -0.2 - L * 0.32, 0.1], [0, 0, x * 0.07]);
  for (let i = 0; i < (gun ? 5 : 4); i++) k.add('foreR', ring(0.04 - i * 0.002, 0.009, 14), i % 2 ? C.glow : C.main, i % 2 ? S.glow : S.steel, [0.012, -0.16 - i * 0.075, 0.1], [Math.PI / 2, 0, 0]);
  k.add('foreR', ball(0.021, 10, 8), C.glow, S.glow, [0.012, -0.22 - L * 0.62, 0.1]);
  if (gun) k.add('foreR', cyl(0.05, 0.05, 0.09, 16), C.second, S.steel, [0.075, -0.13, 0.1], [0, 0, Math.PI / 2]);
  // left forearm: the tether reel
  k.add('foreL', cyl(0.066, 0.066, 0.055, 22), C.trim, S.brass, [-0.03, -0.14, 0.085], [0, 0, Math.PI / 2]);
  k.add('foreL', ring(0.052, 0.017, 20), C.glow, S.glow, [-0.03, -0.14, 0.085], [0, Math.PI / 2, 0]);
  k.add('foreL', cyl(0.018, 0.026, 0.12, 12), C.second, S.steel, [-0.015, -0.245, 0.08]);

  // legs
  for (const [s, x] of [['R', 1], ['L', -1]]) {
    k.add('thigh' + s, ball(0.098 * w, 16, 12), C.under, S.rubber);
    k.add('thigh' + s, lathe([[0.06, -0.42], [0.075, -0.34], [0.098, -0.16], [0.095, -0.02], [0.05, 0.03]].map(([a, b]) => [a * w, b]), 18), C.under, S.cloth);
    k.add('thigh' + s, plate([[0.07, -0.32], [0.094, -0.3], [0.112, -0.16], [0.108, -0.05], [0.09, -0.02]].map(([a, b]) => [a * w, b]), 3.1, 14), C.main, S.lacquer, [0, 0, -0.002], [0, x * -0.55, 0]);
    k.add('thigh' + s, ring(0.084 * w, 0.014, 18), C.second, S.cloth, [0, -0.315, 0], [Math.PI / 2, 0, 0]);
    k.add('thigh' + s, box(0.03, 0.1, 0.07, 0.01), C.trim, S.brass, [x * 0.112 * w, -0.17, 0]);
    k.add('shin' + s, ball(0.077 * w, 14, 10), C.under, S.rubber);
    k.add('shin' + s, dome(0.07 * w, 0.5), C.main, S.lacquer, [0, 0.0, -0.034], [-Math.PI / 2, 0, 0], [0.95, 0.75, 1.15]);
    k.add('shin' + s, ring(0.066 * w, 0.01, 18), C.trim, S.brass, [0, 0.0, -0.036], [0, 0, 0], [0.98, 1.18, 1]);
    k.add('shin' + s, lathe([[0.05, -0.4], [0.075, -0.36], [0.088, -0.26], [0.092, -0.14], [0.07, -0.04], [0.05, -0.02]].map(([a, b]) => [a * w, b]), 18), C.main, S.lacquer, [0, 0, 0.012]);
    k.add('shin' + s, box(0.05, 0.24, 0.03, 0.012), C.second, S.shell, [0, -0.19, -0.082]);
    k.add('shin' + s, lathe([[0.02, 0.05], [0.038, 0.03], [0.034, -0.03], [0.046, -0.08], [0.03, -0.08]], 14), C.under, S.steel, [0, -0.25, 0.105]);
    k.add('shin' + s, cyl(0.03, 0.034, 0.015, 12), C.glow, S.glow, [0, -0.325, 0.105]);
    if (slim) k.add('shin' + s, vaneShape(0.26), C.glow, S.dim, [x * 0.07, -0.16, 0.03], [0, x > 0 ? -0.5 : Math.PI + 0.5, 0.5 * x]);
    k.add('foot' + s, box(0.12, 0.1, 0.25, 0.04), C.second, S.shell, [0, -0.035, -0.045]);
    k.add('foot' + s, box(0.128, 0.035, 0.27, 0.015), C.under, S.rubber, [0, -0.088, -0.045]);
    k.add('foot' + s, box(0.09, 0.05, 0.08, 0.02), C.trim, S.brass, [0, -0.02, -0.14]);
    k.add('foot' + s, box(0.09, 0.014, 0.16, 0.006), C.glow, S.dim, [0, -0.107, -0.045]);
  }

  // wake vanes: four steering fins that fan open with speed
  for (const [b, x, up] of [['vaneRU', 1, 1], ['vaneLU', -1, 1], ['vaneRD', 1, -1], ['vaneLD', -1, -1]]) {
    const long = up > 0 ? 0.66 : 0.48;
    k.add(b, ball(0.036, 12, 8), C.trim, S.brass);
    k.add(b, vaneShape(long), C.main, S.lacquer, [0, 0, 0], [0, 0, 0], [x, up, 1]);
    k.add(b, vaneShape(long * 0.8), C.second, S.shell, [x * 0.07, up * 0.008, -0.004], [0, 0, 0], [x, up * 0.72, 1.6]);
    for (let i = 0; i < 4; i++) { // lit ribs
      const t = 0.24 + i * 0.17;
      k.add(b, caps(0.007, 0.105 - i * 0.014), C.glow, S.glow, [x * long * t, up * (-0.032 + i * 0.004), 0.006], [0, 0, x * up * (0.5 + i * 0.06)], [1, 1, 2.4]);
    }
    k.add(b, caps(0.011, long * 0.8), C.trim, S.brass, [x * long * 0.45, up * -0.075, 0.006], [0, 0, Math.PI / 2 - x * up * 0.03]);
  }

  HELMS[C.helm](k, C);
  if (cap) { // captains wear a tall stripe and a shoulder badge
    k.add('chest', box(0.05, 0.05, 0.03, 0.008), C.glow, S.dim, [0.12, 0.27, -0.155], [-0.3, -0.3, 0.78]);
    k.add('armL', box(0.09, 0.1, 0.02, 0.008), C.trim, S.lacquer, [-0.125, -0.03, 0], [0, Math.PI / 2, 0]);
  }
  if (gun) k.add('chest', cyl(0.035, 0.045, 0.16, 14), C.second, S.steel, [0.21, 0.36, 0.05], [Math.PI / 2, 0, 0]), k.add('chest', dome(0.033, 0.5), C.visor, S.glow, [0.21, 0.36, -0.03], [-Math.PI / 2, 0, 0]);
  const g = k.build();
  cache.set(key, g);
  return g;
}

// ---------------------------------------------------------------- material
export function suitMaterial(glow) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 1.1 });
  m.userData.u = { uFlash: { value: 0 }, uShield: { value: 0 }, uPower: { value: 1 }, uRim: { value: new Color(glow) }, uRimK: { value: 0.3 }, uFade: { value: 0 }, uFind: { value: 0 } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, m.userData.u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aSurf; varying vec3 vSurf; varying vec3 vBind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf; vBind = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vSurf; varying vec3 vBind;
        uniform float uFlash, uShield, uPower, uRimK, uFade, uFind; uniform vec3 uRim;
        float h31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float n31(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
          return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float wear = n31(vBind * 34.0) * 0.6 + n31(vBind * 90.0) * 0.4;
        float weave = vSurf.x > 0.85 ? 0.82 + 0.18 * sin(vBind.y * 420.0) * sin((vBind.x + vBind.z) * 420.0) : 1.0;
        if (vSurf.z < 0.1) diffuseColor.rgb *= weave * (0.86 + 0.24 * wear);
        if (uFade > 0.0 && n31(vBind * 16.0) < uFade) discard;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vSurf.x + (wear - 0.5) * 0.22, 0.04, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <emissivemap_fragment>', `
        totalEmissiveRadiance += vColor.rgb * vSurf.z * uPower;
        float fres = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.6);
        totalEmissiveRadiance += uRim * fres * uRimK + diffuseColor.rgb * 0.22 * (1.0 - vSurf.y * 0.4); // a little fill so suits read in dark arenas
        totalEmissiveRadiance += vec3(0.55, 0.85, 1.0) * (fres * 2.2 + 0.12) * uShield;
        totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(1.6, 1.25, 1.0), uFlash * 0.75);
        if (uFade > 0.0) totalEmissiveRadiance += uRim * smoothstep(0.12, 0.0, n31(vBind * 16.0) - uFade) * 4.0;`)
      .replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb += uRim * (0.22 + fres * 1.5) * uFind; // after fog, so far rivals keep their colour');
  };
  m.customProgramCacheKey = () => 'slingwake-suit';
  return m;
}

// ---------------------------------------------------------------- poses: Euler angles per bone
// +x swings a limb forward, -x back (knees bend with -x). Right side given, left mirrored.
const P = (o) => {
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    if (k.endsWith('*')) { const b = k.slice(0, -1); out[b + 'R'] = v; out[b + 'L'] = [v[0], -v[1], -v[2]]; } else out[k] = v;
  }
  return out;
};
const POSES = {
  drift: P({ spine: [0.08, 0, 0], chest: [0.05, 0, 0], head: [0, 0, 0], 'arm*': [0.35, 0, 0.62], 'fore*': [0.75, 0, 0], thighR: [0.75, 0, 0.12], shinR: [-1.05, 0, 0], thighL: [0.22, 0, -0.14], shinL: [-0.55, 0, 0], 'foot*': [-0.5, 0, 0] }),
  cruise: P({ spine: [-0.06, 0, 0], chest: [-0.08, 0, 0], 'arm*': [-0.35, 0, 0.42], 'fore*': [0.5, 0, 0], thighR: [0.12, 0, 0.07], shinR: [-0.42, 0, 0], thighL: [-0.12, 0, -0.07], shinL: [-0.18, 0, 0], 'foot*': [-0.8, 0, 0] }),
  rush: P({ spine: [-0.1, 0, 0], chest: [-0.12, 0, 0], 'arm*': [-0.62, 0, 0.2], 'fore*': [0.12, 0, 0], 'thigh*': [-0.1, 0, 0.03], 'shin*': [-0.1, 0, 0], 'foot*': [-1.0, 0, 0] }),
  swing: P({ spine: [0.1, 0.1, 0], chest: [0.05, 0.25, 0], 'arm*': [0.3, 0, 0.7], 'fore*': [0.5, 0, 0], thighR: [0.2, 0, 0.1], shinR: [-0.9, 0, 0], thighL: [-0.25, 0, -0.1], shinL: [-0.6, 0, 0], 'foot*': [-0.7, 0, 0] }),
  coil: P({ spine: [0.35, 0, 0], chest: [0.3, 0, 0], 'arm*': [0.9, 0, 0.5], 'fore*': [1.5, 0, 0], 'thigh*': [1.9, 0, 0.18], 'shin*': [-2.1, 0, 0], 'foot*': [0.2, 0, 0] }),
  tuck: P({ spine: [0.4, 0, 0], chest: [0.35, 0, 0], 'arm*': [0.8, 0, 0.1], 'fore*': [2.0, 0, 0], 'thigh*': [1.7, 0, 0.05], 'shin*': [-1.9, 0, 0], 'foot*': [-0.4, 0, 0] }),
  limp: P({ spine: [-0.15, 0, 0], chest: [-0.2, 0, 0], head: [-0.4, 0.2, 0], 'arm*': [0.7, 0, 1.25], 'fore*': [0.55, 0, 0], 'thigh*': [0.55, 0, 0.3], 'shin*': [-0.75, 0, 0], 'foot*': [-0.6, 0, 0] }),
  cheer: P({ spine: [-0.12, 0, 0], chest: [-0.12, 0, 0], head: [0.1, 0, 0], armR: [2.9, 0, 0.35], foreR: [0.35, 0, 0], armL: [0.5, 0, -0.9], foreL: [1.9, 0, 0], 'thigh*': [0.2, 0, 0.2], 'shin*': [-0.5, 0, 0], 'foot*': [-0.5, 0, 0] }),
};
const POSE_NAMES = Object.keys(POSES);
const DOWN = new Vector3(0, -1, 0), UP = new Vector3(0, 1, 0);
const eu = new Euler(), qa = new Quaternion(), qb = new Quaternion(), qc = new Quaternion(), va = new Vector3(), vb = new Vector3(), vc = new Vector3();
const damp = (k, dt) => 1 - Math.exp(-k * dt);

/** The drawn body of one sim flyer. */
export class FlyerView {
  constructor(crewId, build) {
    const C = CREWS[crewId];
    this.crew = C; this.build = build; this.scale = BUILDS[build].scale * 1.22;
    this.root = new THREE.Group();
    this.bones = {};
    const list = BONES.map(([name, parent, x, y, z]) => {
      const b = new THREE.Bone(); b.position.set(x, y, z); this.bones[name] = b;
      if (parent) this.bones[parent].add(b);
      return b;
    });
    this.material = suitMaterial(C.glow);
    this.u = this.material.userData.u;
    this.mesh = new THREE.SkinnedMesh(suitGeometry(crewId, build), this.material);
    this.mesh.add(list[0]);
    this.mesh.updateMatrixWorld(true); // bind in the rest pose
    this.mesh.bind(new THREE.Skeleton(list));
    this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    this.root.add(this.mesh); this.root.scale.setScalar(this.scale);
    this.w = Object.fromEntries(POSE_NAMES.map((n) => [n, n === 'drift' ? 1 : 0]));
    this.body = new Quaternion(); this.sway = new Vector3(); this.phase = Math.random() * 6; this.spin = new Vector3(1, 0, 0); this.aimW = 0; this.ropeW = 0; this.recoil = 0; this.roll = 0;
    this.bank = 0; this.prevFwd = new Vector3(0, 0, -1);
    this.scarf = build === 'captain' ? new Scarf(C) : null;
  }

  place(pos, quat) { this.root.position.copy(pos); this.root.quaternion.copy(quat); this.body.copy(quat); }

  /** Poses the body from a sim flyer. */
  update(f, dt, t) {
    const B = this.bones, out = f.state === 'out', W = this.w;
    const rush = f.rush, sp = f.speed;
    // ---- which poses, how much
    const target = this._t ??= {};
    for (const n of POSE_NAMES) target[n] = 0;
    if (out) target.limp = 1;
    else if (f.cheer) target.cheer = 1;
    else if (f.kickT > 0.3) target.coil = 1;
    else if (f.dodgeT > 0) target.tuck = 1;
    else if (f.tether.on) { target.swing = 0.8; target.rush = rush * 0.6; }
    else {
      const c = Math.min(1, sp / 16);
      target.drift = 1 - c; target.cruise = c * (1 - rush); target.rush = Math.max(c * rush, f.boosting ? 0.8 : 0);
    }
    const kw = damp(f.kickT > 0.3 || f.dodgeT > 0 ? 26 : 9, dt);
    let sum = 0;
    for (const n of POSE_NAMES) { W[n] += (target[n] - W[n]) * kw; sum += W[n]; }

    // ---- body direction: head leads into the wind the faster you go
    if (out) {
      if (f.outT < 0.05) { this.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); this.spinRate = 5 + Math.random() * 5; }
      qa.setFromAxisAngle(this.spin, (this.spinRate ?? 6) * Math.exp(-f.outT * 0.5) * dt);
      this.body.premultiply(qa);
    } else {
      va.copy(f.vel).applyQuaternion(qa.copy(f.quat).invert());
      const l = va.length();
      if (l > 0.5) va.divideScalar(l); else va.set(0, 1, 0);
      let lean = Math.min(1.25, 0.12 + sp * 0.024 + (f.boosting ? 0.22 : 0));
      if (va.z > 0) lean *= 0.35;
      if (f.fireT < 0.5) lean *= 0.8;
      vb.copy(va); if (vb.y < -0.4) vb.y = -0.4;
      vb.lerp(UP, 1 - Math.min(1, lean / 1.35)).normalize();
      qa.setFromUnitVectors(UP, vb);
      // bank into turns
      vc.copy(f.fwd).sub(this.prevFwd); this.prevFwd.copy(f.fwd);
      vc.applyQuaternion(qb.copy(f.quat).invert());
      const turn = dt > 0 ? THREE.MathUtils.clamp(vc.x / dt, -4, 4) : 0;
      this.bank += (-turn * 0.24 - this.bank) * damp(6, dt);
      this.roll = f.dodgeT > 0 ? (1 - f.dodgeT / 0.42) * Math.PI * 2 * -f.dodgeDir : 0;
      qb.setFromAxisAngle(va.set(0, 0, 1), this.bank + this.roll);
      qc.copy(f.quat).multiply(qb).multiply(qa);
      if (this.roll) this.body.copy(qc); else this.body.slerp(qc, damp(10, dt));
    }
    this.root.position.copy(f.pos); this.root.quaternion.copy(this.body);

    // ---- limbs lag behind acceleration
    va.copy(f.accel).applyQuaternion(qa.copy(this.body).invert()).multiplyScalar(0.011).clampLength(0, 0.75);
    this.sway.lerp(va, damp(7, dt));
    const sw = this.sway, br = Math.sin(t * 1.7 + this.phase), br2 = Math.sin(t * 2.3 + this.phase * 2);
    const flut = Math.sin(t * 38 + this.phase) * rush * 0.035;
    for (const [name, bone] of Object.entries(B)) {
      if (name.startsWith('vane')) continue;
      let x = 0, y = 0, z = 0;
      for (const n of POSE_NAMES) { const w = W[n]; if (w < 0.002) continue; const e = POSES[n][name]; if (e) { x += e[0] * w; y += e[1] * w; z += e[2] * w; } }
      x /= sum; y /= sum; z /= sum;
      const right = name.endsWith('R') ? 1 : -1;
      if (name.startsWith('arm') || name.startsWith('thigh')) { x += sw.z * 1.0 + br * 0.05 * right + flut; z += -sw.x * 0.8 + br2 * 0.04; }
      else if (name.startsWith('shin') || name.startsWith('fore')) x += (name[0] === 's' ? -1 : 1) * (Math.abs(sw.y) * 0.5 + 0.06 * br2 * right) + flut * 1.5;
      else if (name === 'spine' || name === 'chest') { x += sw.z * 0.25; z += -sw.x * 0.2; y += br * 0.02; }
      bone.quaternion.setFromEuler(eu.set(x, y, z));
    }
    // head keeps looking where the flyer looks
    if (!out) {
      this.root.updateMatrixWorld(true);
      B.neck.getWorldQuaternion(qa).invert();
      qb.copy(qa).multiply(f.quat);
      qc.identity().rotateTowards(qb, 1.15);
      B.head.quaternion.copy(qc);
    }
    // right arm points the coilbow, left arm holds the tether
    this.aimW += (((!out && f.fireT < 0.7 && f.dodgeT <= 0) ? 1 : 0) - this.aimW) * damp(16, dt);
    if (f.fireT < 0.03) this.recoil = 1;
    this.recoil *= Math.exp(-14 * dt);
    if (this.aimW > 0.01 && !out) this.point('armR', 'foreR', f.lock ? va.subVectors(f.lock.pos, f.pos).normalize() : va.copy(f.fwd), this.aimW, 0.12 + this.recoil * 0.4);
    this.ropeW += ((f.tether.on ? 1 : 0) - this.ropeW) * damp(18, dt);
    if (this.ropeW > 0.01 && !out) this.point('armL', 'foreL', va.subVectors(f.tether.point, f.pos).normalize(), this.ropeW, 0.08);
    // vanes fan open with speed and flick with turns
    const open = out ? 0.9 + Math.sin(t * 20) * 0.1 : 0.28 + Math.min(1, sp / 34) * 0.62 + (f.boosting ? 0.15 : 0);
    for (const [n, x, up] of [['vaneRU', 1, 1], ['vaneLU', -1, 1], ['vaneRD', 1, -1], ['vaneLD', -1, -1]]) {
      const lift = up * (1.35 - open * (up > 0 ? 0.75 : 0.85)) + this.bank * 0.4 * x;
      B[n].quaternion.setFromEuler(eu.set(0, x * -(1.0 - open * 0.6 + flut), x * lift));
    }
    // ---- surface
    this.u.uFlash.value = f.hitFlash * (f.isPlayer ? 0.35 : 0.7);
    this.u.uShield.value = Math.min(1, f.shield) * (0.6 + 0.4 * Math.sin(t * 9));
    this.u.uPower.value = out ? Math.max(0, 0.6 - f.outT) * (Math.sin(t * 60) > 0 ? 1 : 0.2) : 0.8 + rush * 0.9 + (f.boosting ? 0.5 : 0);
    this.u.uFade.value = out ? THREE.MathUtils.smoothstep(f.outT, 1.3, 2.6) * 1.05 : 0;
    this.mesh.visible = !(out && f.outT > 2.7) && !f.hidden;
    this.root.updateMatrixWorld(true);
    if (this.scarf) this.scarf.update(this, f, dt, t);
  }

  point(upper, fore, worldDir, w, bend) {
    const U = this.bones[upper], F = this.bones[fore];
    U.parent.getWorldQuaternion(qa).invert();
    vb.copy(worldDir).applyQuaternion(qa);
    qb.setFromUnitVectors(DOWN, vb);
    U.quaternion.slerp(qb, w);
    F.quaternion.slerp(qc.setFromEuler(eu.set(bend, 0, 0)), w);
  }

  /** World position of a bone-space point. */
  at(bone, x, y, z, out) { return out.set(x, y, z).applyMatrix4(this.bones[bone].matrixWorld); }

  dispose() { this.material.dispose(); this.mesh.skeleton.dispose(); this.scarf?.dispose(); }
}

// ---------------------------------------------------------------- the captain's scarf: a small cloth ribbon
class Scarf {
  constructor(C) {
    this.n = 13; this.seg = 0.15;
    this.p = Array.from({ length: this.n }, () => new Vector3());
    this.o = Array.from({ length: this.n }, () => new Vector3());
    const g = this.geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(this.n * 2 * 3), 3); this.pos.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    const idx = [], col = [], a = new Color(C.trim), b = new Color(C.main);
    for (let i = 0; i < this.n; i++) { const c = i % 4 === 3 ? b : a; col.push(c.r, c.g, c.b, c.r, c.g, c.b); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); } }
    g.setIndex(idx); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n * 6), 3));
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85, emissive: C.main, emissiveIntensity: 0.12 }));
    this.mesh.frustumCulled = false; this.fresh = true;
  }
  update(view, f, dt, t) {
    const { p, o, n } = this;
    this.mesh.visible = view.mesh.visible;
    view.at('neck', 0.05, 0.02, 0.11, va);
    if (this.fresh || p[0].distanceTo(va) > 12) { for (let i = 0; i < n; i++) { p[i].copy(va); o[i].copy(va); } this.fresh = false; }
    const h = Math.min(dt, 1 / 30);
    for (let i = 1; i < n; i++) {
      vb.subVectors(p[i], o[i]).multiplyScalar(0.93);
      o[i].copy(p[i]);
      p[i].add(vb);
      const k = i / n;
      p[i].x += Math.sin(t * 7 + i * 0.9) * 0.25 * k * h; p[i].y += Math.sin(t * 5.3 + i * 1.1) * 0.3 * k * h; p[i].z += Math.cos(t * 6.1 + i) * 0.25 * k * h;
    }
    p[0].copy(va); o[0].copy(va);
    const L = this.seg * view.scale;
    for (let it = 0; it < 3; it++) for (let i = 1; i < n; i++) { vb.subVectors(p[i], p[i - 1]); const d = vb.length() || 1e-4; p[i].addScaledVector(vb, (L - d) / d); }
    const A = this.pos.array, N = this.geo.attributes.normal.array;
    vc.set(1, 0, 0).applyQuaternion(view.body);
    for (let i = 0; i < n; i++) {
      const w = 0.075 * view.scale * (0.75 + 0.45 * (i / n));
      const tw = Math.sin(t * 4 + i * 0.6) * 0.35 * (i / n);
      vb.copy(vc).applyAxisAngle(va.subVectors(p[Math.min(n - 1, i + 1)], p[Math.max(0, i - 1)]).normalize(), tw);
      for (let s = 0; s < 2; s++) { const k = i * 6 + s * 3, q = s ? w : -w; A[k] = p[i].x + vb.x * q; A[k + 1] = p[i].y + vb.y * q; A[k + 2] = p[i].z + vb.z * q; }
      va.cross(vb).normalize();
      N.set([va.x, va.y, va.z, va.x, va.y, va.z], i * 6);
    }
    this.pos.needsUpdate = true; this.geo.attributes.normal.needsUpdate = true;
  }
  dispose() { this.geo.dispose(); this.mesh.material.dispose(); }
}

// Every wireframe model in the game, built from primitives. No asset files.
// Humanoids share one skeleton (so they share animations); weapons, pickups and props are
// single-bone models. Model space: +y up, +z forward (the way the character faces), -x = its right.
import * as THREE from 'three';
import { ModelBuilder, S, tf, jitter } from './rig.js';
import { HERO_COLORS, WEAPONS, ENEMIES, BOSSES } from './config.js';

const PI = Math.PI;
const _q = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);
const _d = new THREE.Vector3();

/** Place a +y-pointing shape (cone, cylinder) at `p` pointing along direction `dir`. */
function aim(geo, p, dir, s = 1) {
  _d.set(dir[0], dir[1], dir[2]).normalize();
  _q.setFromUnitVectors(_up, _d);
  geo.applyQuaternion(_q);
  if (s !== 1) geo.scale(s, s, s);
  geo.translate(p[0], p[1], p[2]);
  return geo;
}
/** A cylinder from point a to point b. */
function rod(a, b, r0, r1 = r0, seg = 6) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  const g = S.cyl(r1, r0, len, seg, 1);
  g.translate(0, len / 2, 0);
  return aim(g, a, [dx, dy, dz]);
}

/**
 * A tube along a smooth curve through `pts`, tapering from radius r0 to r1 (hair locks, lapels,
 * horns). `radial` sides: 4 reads as a sharp anime spike, 6+ as a rounded strand.
 */
function taperTube(pts, r0, r1, { radial = 4, segs = 8, twist = 0 } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(q[0], q[1], q[2])));
  const frames = curve.computeFrenetFrames(segs, false);
  const pos = [], idx = [];
  const P = new THREE.Vector3(), V = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    curve.getPointAt(u, P);
    const r = r0 + (r1 - r0) * u;
    const N = frames.normals[i], Bn = frames.binormals[i];
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * PI * 2 + twist;
      V.copy(N).multiplyScalar(Math.cos(a) * r).addScaledVector(Bn, Math.sin(a) * r).add(P);
      pos.push(V.x, V.y, V.z);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
    const a = i * radial + j, b = i * radial + ((j + 1) % radial), c = a + radial, d = b + radial;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** A flat outline (pts in the y-z plane: [z, y]) extruded across x: boots, coat tails, brows. */
function sideShape(pts, width) {
  const g = S.extrude(pts, width);
  return tf(g, [0, 0, 0], [0, -PI / 2, 0]);
}

/** Lathe from a profile of [radius, y] points, squashed front-to-back. */
function latheBody(pts, segs, sx = 1, sz = 1, y = 0) {
  return tf(S.lathe(pts, segs), [0, y, 0], [0, PI / segs, 0], [sx, 1, sz]);
}

// ------------------------------------------------------------------ the shared humanoid skeleton
/** Bones and proportions shared by every humanoid (so they share animations). */
function skeleton(o) {
  const k = (o.h ?? 1.8) / 1.8;
  const m = { legs: 1, torso: 1, head: 1, width: 1, arms: 1, bulk: 1, ...o.dims };
  const d = {
    thigh: 0.42 * k * m.legs, shin: 0.42 * k * m.legs,
    torsoH: 0.44 * k * m.torso, headR: 0.25 * k * m.head, neck: 0.05 * k,
    shW: 0.23 * k * m.width, hipW: 0.11 * k * m.width,
    upper: 0.3 * k * m.arms, fore: 0.28 * k * m.arms,
    armR: 0.06 * k * m.bulk, legR: 0.075 * k * m.bulk, k,
  };
  const B = new ModelBuilder();
  B.bone('flip').bone('root', 'flip')
    .bone('hips', 'root', 0, d.thigh + d.shin, 0)
    .bone('spine', 'hips')
    .bone('head', 'spine', 0, d.torsoH + d.neck, 0)
    .bone('armR', 'spine', -d.shW, d.torsoH * 0.9, 0).bone('foreR', 'armR', 0, -d.upper, 0).bone('hand', 'foreR', 0, -d.fore, 0)
    .bone('armL', 'spine', d.shW, d.torsoH * 0.9, 0).bone('foreL', 'armL', 0, -d.upper, 0).bone('handL', 'foreL', 0, -d.fore, 0)
    .bone('legR', 'hips', -d.hipW, 0, 0).bone('shinR', 'legR', 0, -d.thigh, 0).bone('footR', 'shinR', 0, -d.shin, 0)
    .bone('legL', 'hips', d.hipW, 0, 0).bone('shinL', 'legL', 0, -d.thigh, 0).bone('footL', 'shinL', 0, -d.shin, 0);
  return { B, d };
}

/**
 * Builds the bones and a simple faceted body. Returns the builder (add a head, weapon, extras)
 * and the dimensions. o.dims multiplies the default proportions.
 */
function humanoid(o) {
  const { B, d } = skeleton(o);
  const k = d.k;
  const c = o.colors;
  const fill = o.fill ?? 0.14;
  // torso: tapered hexagonal prism, flattened front-to-back
  B.part('spine', tf(S.cyl(d.shW * 0.95, d.hipW * 1.7, d.torsoH, 6, 1), [0, d.torsoH / 2, 0], [0, PI / 6, 0], [1, 1, 0.68]), c.body, { fill });
  // pelvis
  B.part('hips', tf(S.cyl(d.hipW * 1.7, d.hipW * 1.45, 0.14 * k, 6, 1), [0, -0.02 * k, 0], [0, PI / 6, 0], [1, 1, 0.7]), c.body, { fill });
  // neck
  B.part('spine', tf(S.cyl(d.armR * 0.9, d.armR, d.neck + 0.04 * k, 5), [0, d.torsoH + d.neck / 2, 0]), c.limb, { fill });
  for (const s of [-1, 1]) {
    const arm = s < 0 ? 'armR' : 'armL', fore = s < 0 ? 'foreR' : 'foreL', hand = s < 0 ? 'hand' : 'handL';
    const leg = s < 0 ? 'legR' : 'legL', shin = s < 0 ? 'shinR' : 'shinL', foot = s < 0 ? 'footR' : 'footL';
    B.part(arm, tf(S.sphere(d.armR * 1.35, 6, 4), [0, 0, 0]), c.body, { fill });
    B.part(arm, tf(S.cyl(d.armR, d.armR * 0.85, d.upper, 6, 1), [0, -d.upper / 2, 0]), c.limb, { fill });
    B.part(fore, tf(S.cyl(d.armR * 0.85, d.armR * 0.7, d.fore, 6, 1), [0, -d.fore / 2, 0]), c.limb, { fill });
    if (!o.noHands) B.part(hand, tf(S.box(d.armR * 1.6, d.armR * 1.8, d.armR * 1.6), [0, -d.armR * 0.6, 0]), c.body, { fill });
    B.part(leg, tf(S.cyl(d.legR * 1.15, d.legR * 0.9, d.thigh, 6, 1), [0, -d.thigh / 2, 0]), c.limb, { fill });
    B.part(shin, tf(S.cyl(d.legR * 0.9, d.legR * 0.75, d.shin, 6, 1), [0, -d.shin / 2, 0]), c.limb, { fill });
    // boot pointing forward, on the ankle so the feet can stay flat on the ground
    B.part(foot, tf(S.box(d.legR * 1.9, d.legR * 1.2, d.legR * 3.4), [0, d.legR * 0.55, d.legR * 0.9]), c.body, { fill });
  }
  return { B, d, c };
}

/** Big-eyed anime head with spiky hair (the hero) or a variant. */
function animeHead(B, d, c, { spikes = true, hairColor = c.hair } = {}) {
  const r = d.headR;
  B.part('head', tf(S.sphere(r, 10, 8), [0, r, 0], [0, 0, 0], [0.9, 1, 0.95]), c.body);
  // pointed anime chin
  B.part('head', tf(S.cone(r * 0.62, r * 0.7, 6), [0, r * 0.42, r * 0.18], [PI * 0.86, 0, 0]), c.body);
  for (const s of [-1, 1]) {
    B.part('head', tf(S.box(r * 0.24, r * 0.36, 0.02), [s * r * 0.34, r * 1.0, r * 0.87], [0, s * 0.38, 0]), c.eye, { fill: 0.55 });
    B.part('head', tf(S.box(r * 0.1, r * 0.14, 0.02), [s * r * 0.34, r * 0.98, r * 0.9], [0, s * 0.38, 0]), '#ffffff', { fill: 0.9 });
  }
  if (!spikes) return;
  const hair = [
    [[0, 1, -0.35], 1.25], [[0.55, 0.8, -0.5], 1.05], [[-0.55, 0.8, -0.5], 1.05], [[0, 0.45, -1], 1.15],
    [[0.65, 0.3, -0.85], 0.95], [[-0.65, 0.3, -0.85], 0.95], [[0.3, 1, 0.35], 0.8], [[-0.25, 1, 0.2], 0.85],
    [[0.95, 0.45, -0.1], 0.7], [[-0.95, 0.45, -0.1], 0.7], [[0.35, 0.05, -1], 0.85], [[-0.35, 0.05, -1], 0.85],
  ];
  for (const [dir, len] of hair) {
    const L = r * len;
    const g = S.cone(r * 0.3, L, 5);
    g.translate(0, L / 2, 0);
    _d.set(dir[0], dir[1], dir[2]).normalize();
    B.part('head', aim(g, [_d.x * r * 0.6, r + _d.y * r * 0.6, _d.z * r * 0.6], dir), hairColor, { fill: 0.18 });
  }
  // bangs falling over the forehead
  for (const x of [-0.45, 0, 0.45]) {
    const g = S.cone(r * 0.2, r * 0.75, 4);
    g.translate(0, r * 0.37, 0);
    B.part('head', aim(g, [x * r, r * 1.55, r * 0.55], [x * 0.3, -0.75, 0.8]), hairColor, { fill: 0.18 });
  }
}

function helmetHead(B, d, color, eyeColor, { horns = false, crown = false, plume = null } = {}) {
  const r = d.headR;
  B.part('head', tf(S.sphere(r * 1.05, 8, 6), [0, r, 0], [0, 0, 0], [0.95, 1.05, 1]), color);
  B.part('head', tf(S.box(r * 1.3, r * 0.14, 0.05), [0, r * 1.0, r * 0.92]), eyeColor, { fill: 0.5 });
  B.part('head', tf(S.cyl(r * 1.12, r * 1.12, r * 0.18, 8, 1, true), [0, r * 0.62, 0]), color, { fill: 0 });
  if (horns) {
    for (const s of [-1, 1]) {
      const g1 = rod([s * r * 0.8, r * 1.3, 0], [s * r * 1.5, r * 1.9, -r * 0.1], r * 0.18, r * 0.12, 5);
      const g2 = S.cone(r * 0.12, r * 0.6, 5); g2.translate(0, r * 0.3, 0);
      B.part('head', g1, color).part('head', aim(g2, [s * r * 1.5, r * 1.9, -r * 0.1], [s * 0.2, 1, 0.1]), color);
    }
  }
  if (crown) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * PI * 2;
      const g = S.cone(r * 0.14, r * 0.7, 4); g.translate(0, r * 0.35, 0);
      B.part('head', aim(g, [Math.cos(a) * r * 0.85, r * 1.75, Math.sin(a) * r * 0.85], [Math.cos(a) * 0.25, 1, Math.sin(a) * 0.25]), '#ffd84d', { fill: 0.2 });
    }
    B.part('head', tf(S.torus(r * 0.9, r * 0.06, 4, 14), [0, r * 1.72, 0], [PI / 2, 0, 0]), '#ffd84d');
  }
  if (plume) {
    const g = S.cone(r * 0.25, r * 1.3, 5); g.translate(0, r * 0.65, 0);
    B.part('head', aim(g, [0, r * 1.9, -r * 0.2], [0, 1, -0.9]), plume, { fill: 0.2 });
  }
}

function shoulderPads(B, d, color, size = 1.9) {
  for (const s of [-1, 1]) {
    B.part(s < 0 ? 'armR' : 'armL', tf(S.sphere(d.armR * size, 7, 4, 0, PI * 2, 0, PI / 2), [s * d.armR * 0.3, d.armR * 0.5, 0], [0, 0, -s * 0.35]), color);
  }
}

// ------------------------------------------------------------------ weapons (one bone: grip; blade along +z)
/** Blade outline: from z0 to tip, half-widths w0..w1. Flat faces point along x (toward the camera). */
function bladeShape(z0, len, w0, w1 = w0 * 0.85, tipLen = w0 * 2.4) {
  return [[z0, -w0], [z0 + len - tipLen, -w1], [z0 + len, 0], [z0 + len - tipLen, w1], [z0, w0]];
}
function bladeGeo(pts, thick = 0.035) { return tf(S.extrude(pts, thick), [0, 0, 0], [0, -PI / 2, 0]); }
function along(geo, z) { return tf(geo, [0, 0, z], [PI / 2, 0, 0]); }

const WEAPON_BUILDERS = {
  twig(B, c) {
    B.part('grip', rod([0, 0, -0.12], [0, 0.04, 0.95], 0.035, 0.02, 5), c);
    B.part('grip', rod([0, 0.02, 0.45], [0, 0.22, 0.62], 0.018, 0.01, 4), c);
    B.part('grip', rod([0, 0.03, 0.7], [0, -0.15, 0.85], 0.015, 0.008, 4), '#7dff4d');
    return 0.95;
  },
  ironSword(B, c) {
    B.part('grip', bladeGeo(bladeShape(0.12, 1.0, 0.06, 0.05, 0.14)), c);
    B.part('grip', tf(S.box(0.05, 0.34, 0.06), [0, 0, 0.1]), '#9fb5ff');
    B.part('grip', along(S.cyl(0.028, 0.028, 0.22, 6), -0.02), '#9fb5ff');
    B.part('grip', tf(S.sphere(0.045, 6, 4), [0, 0, -0.15]), '#9fb5ff');
    return 1.12;
  },
  warHammer(B, c) {
    B.part('grip', along(S.cyl(0.03, 0.03, 1.1, 6), 0.4), '#d9a066');
    B.part('grip', tf(S.box(0.22, 0.52, 0.24), [0, 0.04, 0.9]), c);
    B.part('grip', tf(S.cone(0.08, 0.22, 4), [0, -0.32, 0.9], [PI, 0, 0]), c);
    B.part('grip', tf(S.torus(0.07, 0.015, 4, 8), [0, 0, 0.72]), c);
    return 1.0;
  },
  runeblade(B, c) {
    B.part('grip', bladeGeo([[0.12, -0.09], [0.55, -0.11], [0.8, -0.06], [1.25, 0], [0.8, 0.09], [0.5, 0.13], [0.12, 0.09]]), c);
    B.part('grip', tf(S.torus(0.13, 0.02, 4, 12), [0, 0, 0.08], [0, PI / 2, 0]), '#e6ff9a');
    B.part('grip', tf(S.oct(0.05), [0, 0, 0.08]), '#ffffff', { fill: 0.6 });
    B.part('grip', along(S.cyl(0.03, 0.03, 0.22, 6), -0.04), c);
    return 1.25;
  },
  spanner(B, c) {
    B.part('grip', tf(S.box(0.04, 0.09, 0.8), [0, 0, 0.3]), c);
    B.part('grip', bladeGeo([[0.66, -0.16], [0.9, -0.16], [0.95, -0.06], [0.82, -0.06], [0.82, 0.06], [0.95, 0.06], [0.9, 0.16], [0.66, 0.16]], 0.05), c);
    return 0.95;
  },
  swordCane(B, c) {
    B.part('grip', along(S.cyl(0.012, 0.018, 1.15, 5), 0.68), '#f6f0e0');
    B.part('grip', tf(S.torus(0.07, 0.012, 4, 10), [0, 0, 0.1], [0, PI / 2, 0]), c);
    B.part('grip', tf(S.torus(0.09, 0.025, 4, 10, PI), [0, 0.09, -0.12], [0, PI / 2, 0]), c);
    return 1.25;
  },
  pistonHammer(B, c) {
    B.part('grip', along(S.cyl(0.032, 0.032, 1.1, 6), 0.38), '#a0a0a0');
    B.part('grip', tf(S.cyl(0.16, 0.16, 0.6, 8, 2), [0, 0, 0.88]), c);
    B.part('grip', tf(S.cyl(0.05, 0.05, 0.3, 6), [0.12, 0.1, 0.62], [PI / 2, 0, 0]), '#ffd36e');
    B.part('grip', tf(S.torus(0.06, 0.015, 4, 10), [0.12, 0.1, 0.48], [0, PI / 2, 0]), '#ffd36e');
    return 1.0;
  },
  teslaLance(B, c) {
    B.part('grip', along(S.cyl(0.02, 0.03, 1.55, 6), 0.6), '#c08a4a');
    for (const z of [0.55, 0.8, 1.05]) B.part('grip', tf(S.torus(0.08, 0.018, 4, 10), [0, 0, z]), c);
    B.part('grip', tf(S.sphere(0.09, 8, 6), [0, 0, 1.42]), '#ffffff', { fill: 0.5 });
    return 1.45;
  },
  shockBaton(B, c) {
    B.part('grip', along(S.cyl(0.035, 0.035, 0.95, 8), 0.3), c);
    for (const z of [0.45, 0.6, 0.75]) B.part('grip', tf(S.torus(0.05, 0.012, 4, 10), [0, 0, z]), '#ffffff');
    B.part('grip', tf(S.sphere(0.05, 6, 4), [0, 0, 0.8]), '#ffffff', { fill: 0.5 });
    return 0.85;
  },
  laserKatana(B, c) {
    B.part('grip', bladeGeo([[0.14, -0.035], [1.1, -0.03], [1.25, 0.02], [1.1, 0.04], [0.14, 0.04]], 0.02), c, { fill: 0.5 });
    B.part('grip', along(S.cyl(0.03, 0.03, 0.3, 6), -0.02), '#d0d0ff');
    B.part('grip', tf(S.cyl(0.08, 0.08, 0.02, 8), [0, 0, 0.13], [PI / 2, 0, 0]), '#d0d0ff');
    return 1.25;
  },
  gravityMaul(B, c) {
    B.part('grip', along(S.cyl(0.032, 0.032, 1.15, 6), 0.4), '#d0d0ff');
    B.part('grip', tf(S.cyl(0.2, 0.2, 0.5, 6, 1), [0, 0, 0.92]), c);
    B.part('grip', tf(S.torus(0.32, 0.015, 4, 16), [0, 0, 0.92], [0.5, 0.3, 0]), '#ffffff');
    return 1.05;
  },
  thistleStick(B, c) {
    B.part('grip', rod([0, 0, -0.12], [0, 0.03, 0.85], 0.03, 0.02, 5), '#6bd94a');
    B.part('grip', tf(S.sphere(0.075, 7, 5), [0, 0.03, 0.92]), c, { fill: 0.3 });
    for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2; const g = S.cone(0.018, 0.12, 3); g.translate(0, 0.06, 0); B.part('grip', aim(g, [0, 0.03, 0.92], [Math.cos(a), Math.sin(a), 0.6]), '#ff7ad9', { fill: 0 }); }
    B.part('grip', tf(S.extrude([[0, 0], [0.12, 0.04], [0.2, 0], [0.12, -0.03]], 0.01), [0, 0.02, 0.4], [0, -PI / 2, 0.5]), '#6bd94a', { fill: 0.2 });
    return 1.0;
  },
  thornRapier(B, c) {
    B.part('grip', bladeGeo([[0.12, -0.022], [1.12, -0.012], [1.3, 0], [1.12, 0.012], [0.12, 0.022]], 0.014), c, { fill: 0.35 });
    for (const z of [0.4, 0.7, 0.95]) { const g = S.cone(0.012, 0.06, 3); g.translate(0, 0.03, 0); B.part('grip', aim(g, [0, 0.015, z], [0, 1, 0.6]), '#9dff6b', { fill: 0 }); }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2; B.part('grip', tf(S.sphere(0.04, 5, 3, 0, PI), [Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.1], [0, 0, a]), '#ff4f8a', { fill: 0.2 }); }
    B.part('grip', along(S.cyl(0.022, 0.026, 0.22, 6), -0.02), '#6bd94a');
    return 1.3;
  },
  toadstoolMallet(B, c) {
    B.part('grip', along(S.cyl(0.03, 0.034, 1.05, 6), 0.38), '#f4e6c8');
    B.part('grip', latheBody([[0.0, 0.0], [0.26, 0.0], [0.27, 0.06], [0.2, 0.17], [0.0, 0.22]], 10, 1, 1, 0.02).translate(0, 0, 0.9), c, { fill: 0.2 });
    B.part('grip', tf(S.cyl(0.09, 0.1, 0.22, 8), [0, -0.1, 0.9]), '#f4e6c8', { fill: 0.15 });
    for (const [x, y] of [[0.12, 0.16], [-0.1, 0.17], [0.02, 0.21]]) B.part('grip', tf(S.oct(0.028), [x, y, 0.9 + (y - 0.15) * 0.5]), '#ffffff', { fill: 0.6 });
    return 1.0;
  },
  moonpetalGlaive(B, c) {
    B.part('grip', along(S.cyl(0.024, 0.024, 1.25, 6), 0.45), '#a0f0ff');
    B.part('grip', bladeGeo([[1.0, -0.05], [1.2, -0.13], [1.48, -0.07], [1.68, 0.06], [1.42, 0.08], [1.16, 0.05]], 0.025), c, { fill: 0.35 });
    B.part('grip', tf(S.torus(0.09, 0.012, 4, 14, PI * 1.6), [0, 0, 1.0], [0, PI / 2, 0]), '#ffffff', { fill: 0 });
    return 1.65;
  },
  umbrella(B, c) {
    B.part('grip', along(S.cyl(0.014, 0.014, 1.05, 5), 0.42), '#b0b0c8');
    B.part('grip', tf(S.cone(0.075, 0.72, 8), [0, 0, 0.62], [PI / 2, 0, 0]), c, { fill: 0.18 });
    B.part('grip', tf(S.torus(0.07, 0.014, 4, 10, PI), [0, -0.07, -0.1], [0, PI / 2, PI / 2]), '#d9a066', { fill: 0 });
    B.part('grip', tf(S.cone(0.012, 0.08, 4), [0, 0, 1.0], [PI / 2, 0, 0]), '#ffffff', { fill: 0 });
    return 1.0;
  },
  decoSaber(B, c) {
    B.part('grip', bladeGeo(bladeShape(0.12, 1.05, 0.045, 0.035, 0.14), 0.03), '#e8f4ff');
    B.part('grip', tf(S.box(0.06, 0.26, 0.05), [0, 0, 0.1]), c);
    B.part('grip', tf(S.box(0.05, 0.16, 0.05), [0, 0, 0.14]), c);
    B.part('grip', along(S.cyl(0.026, 0.026, 0.2, 6), -0.02), '#2a2a2a');
    B.part('grip', tf(S.oct(0.04), [0, 0, -0.15]), c, { fill: 0.4 });
    return 1.17;
  },
  rivetHammer(B, c) {
    B.part('grip', along(S.cyl(0.032, 0.032, 1.08, 6), 0.38), '#a0a0a0');
    B.part('grip', tf(S.cyl(0.15, 0.15, 0.52, 8, 2), [0, 0, 0.9]), c);
    for (const y of [-0.2, 0.2]) B.part('grip', tf(S.torus(0.155, 0.018, 4, 12), [0, y, 0.9], [PI / 2, 0, 0]), '#ffd24d', { fill: 0 });
    B.part('grip', tf(S.cyl(0.05, 0.05, 0.16, 6), [0, 0.0, 0.7], [PI / 2, 0, 0]), '#ffd24d');
    return 1.0;
  },
  rayRapier(B, c) {
    B.part('grip', along(S.cyl(0.012, 0.02, 1.05, 5), 0.68), '#e8f4ff');
    for (const z of [0.35, 0.6, 0.85]) B.part('grip', tf(S.torus(0.05 - z * 0.02, 0.01, 4, 10), [0, 0, z]), c, { fill: 0 });
    B.part('grip', tf(S.sphere(0.06, 8, 6), [0, 0, 0.14]), c, { fill: 0.5 });
    B.part('grip', tf(S.torus(0.085, 0.014, 4, 12, PI), [0, 0.06, 0.0], [0, PI / 2, 0]), '#ffd24d', { fill: 0 });
    return 1.25;
  },
  pulseBaton(B, c) {
    B.part('grip', along(S.cyl(0.035, 0.035, 0.85, 8), 0.28), '#4a5a80');
    for (const z of [0.5, 0.62]) B.part('grip', tf(S.cyl(0.045, 0.045, 0.05, 8), [0, 0, z], [PI / 2, 0, 0]), c, { fill: 0.4 });
    B.part('grip', tf(S.cone(0.035, 0.14, 8), [0, 0, 0.78], [PI / 2, 0, 0]), c, { fill: 0.5 });
    return 0.88;
  },
  plasmaSaber(B, c) {
    B.part('grip', along(S.cyl(0.032, 0.03, 0.26, 8), 0.0), '#c8d0e0');
    B.part('grip', tf(S.cyl(0.045, 0.045, 0.04, 8), [0, 0, 0.12], [PI / 2, 0, 0]), '#c8d0e0');
    B.part('grip', along(S.cyl(0.022, 0.026, 1.08, 8), 0.68), c, { fill: 0.75 });
    return 1.22;
  },
  novaHammer(B, c) {
    B.part('grip', along(S.cyl(0.032, 0.032, 1.1, 6), 0.4), '#c8d0e0');
    B.part('grip', tf(S.extrude(starPts(0.3, 0.13, 6), 0.14), [0, 0, 0.92], [0, PI / 2, 0]), c, { fill: 0.3 });
    B.part('grip', tf(S.oct(0.08), [0, 0, 0.92]), '#ffffff', { fill: 0.6 });
    return 1.05;
  },
  starlance(B, c) {
    B.part('grip', along(S.cyl(0.022, 0.026, 1.45, 6), 0.55), '#a8c0ff');
    B.part('grip', bladeGeo(bladeShape(1.25, 0.5, 0.07, 0.05, 0.22), 0.03), c, { fill: 0.4 });
    B.part('grip', tf(S.torus(0.1, 0.014, 4, 14), [0, 0, 1.22]), '#4dd2ff', { fill: 0 });
    return 1.75;
  },
  photonBlade(B, c) {
    B.part('grip', bladeGeo([[0.12, -0.11], [1.0, -0.09], [1.4, 0], [1.0, 0.13], [0.6, 0.16], [0.12, 0.11]], 0.03), c, { fill: 0.35 });
    B.part('grip', tf(S.torus(0.14, 0.02, 4, 12), [0, 0, 0.08], [0, PI / 2, 0]), '#ffffff');
    B.part('grip', along(S.cyl(0.03, 0.03, 0.24, 6), -0.05), '#ffffff');
    return 1.4;
  },
};

export function buildWeapon(id) {
  const w = WEAPONS[id];
  const B = new ModelBuilder().bone('grip');
  const len = WEAPON_BUILDERS[id](B, w.color);
  return B.build({ kind: 'weapon', tip: [0, 0, len], base: [0, 0, 0.15] });
}

// ------------------------------------------------------------------ the hero
// Kai is built with more care than anyone else: lathed limbs with muscle curves, curved hair
// locks, a coat with swinging tails, and an anime face with lids, irises, highlights, brows and
// a mouth on their own bones (blinks and expressions).

/** The skull: a sphere pulled into a heart-shaped anime face with a narrow jaw and pointed chin. */
function skullPoint(x, y, z, r) {
  const t = Math.max(0, -y / r);
  if (t > 0) {
    x *= 1 - 0.4 * t ** 1.35;
    if (z > 0) { z *= 1 + 0.1 * t; y *= 1 + 0.14 * t; } else z *= 1 - 0.3 * t;
  }
  return [x * 0.9, y, z * 0.95];
}
function animeSkull(r) {
  const g = S.sphere(r, 14, 11);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const q = skullPoint(pos.getX(i), pos.getY(i), pos.getZ(i), r);
    pos.setXYZ(i, q[0], q[1] + r, q[2]);
  }
  return g;
}
/** A point on the skull surface in the direction (theta around y from +z, elevation phi). */
function onSkull(r, theta, phi, out = 1) {
  const x = Math.sin(theta) * Math.cos(phi) * r * out, y = Math.sin(phi) * r * out, z = Math.cos(theta) * Math.cos(phi) * r * out;
  const q = skullPoint(x, y, z, r * out);
  return [q[0], q[1] + r, q[2]];
}
function polyline(pts) { const f = []; for (let i = 0; i < pts.length - 1; i++) f.push(...pts[i], ...pts[i + 1]); return f; }
function ellipsePts(cx, cy, rx, ry, n = 14, a0 = 0, a1 = PI * 2) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, 0]); }
  return pts;
}

/** One anime eye on its own bone (local x = across, y = up, z = out of the face). */
function animeEye(B, bone, w, h, side, c) {
  // bold upper lid: a crescent with a flick at the outer corner
  const lid = [[-w, h * 0.05], [-w * 0.55, h * 0.62], [0, h * 0.82], [w * 0.6, h * 0.62], [w * 1.05, h * 0.25], [w * 1.3, h * 0.5],
    [w * 1.02, h * 0.06], [w * 0.55, h * 0.42], [0, h * 0.6], [-w * 0.5, h * 0.42]];
  B.part(bone, tf(S.extrude(lid.map(([x, y]) => [x * side, y]), 0.004), [0, 0, 0.004]), c.lid, { fill: 0.9, lines: false });
  // lower lid: a short thin line under the outer half
  B.segs(bone, polyline([[w * 0.1 * side, -h * 0.72, 0.004], [w * 0.6 * side, -h * 0.6, 0.004], [w * 0.92 * side, -h * 0.25, 0.004]]), c.lid);
  // iris (ring + dark fill), pupil, two highlights
  const ix = w * 0.08 * side, iy = -h * 0.1;
  B.segs(bone, polyline(ellipsePts(ix, iy, w * 0.56, h * 0.62, 16)), c.iris);
  B.part(bone, tf(S.cyl(1, 1, 0.002, 16), [ix, iy, 0.001], [PI / 2, 0, 0], [w * 0.55, 1, h * 0.6]), c.iris, { fill: 0.32, lines: false });
  B.part(bone, tf(S.cyl(1, 1, 0.002, 12), [ix, iy - h * 0.06, 0.003], [PI / 2, 0, 0], [w * 0.26, 1, h * 0.32]), c.pupil, { fill: 0.9, lines: false });
  B.part(bone, tf(S.cyl(1, 1, 0.002, 8), [ix - w * 0.22 * side, iy + h * 0.25, 0.005], [PI / 2, 0, 0], [w * 0.16, 1, h * 0.16]), '#ffffff', { fill: 1, lines: false });
  B.part(bone, tf(S.cyl(1, 1, 0.002, 6), [ix + w * 0.2 * side, iy - h * 0.3, 0.005], [PI / 2, 0, 0], [w * 0.08, 1, h * 0.08]), '#ffffff', { fill: 1, lines: false });
}

function buildHero() {
  const c = HERO_COLORS;
  const { B, d } = skeleton({ h: 1.8, dims: { head: 1.2, legs: 1.05, torso: 0.95, width: 0.95 } });
  const r = d.headR;
  const fill = 0.16;
  const L = { edge: 14, fill };

  // ---- torso: lathed chest and waist inside an open coat
  B.part('spine', latheBody([[0.118, -0.01], [0.112, 0.08], [0.128, 0.17], [0.158, 0.27], [0.168, 0.33], [0.15, 0.39], [0.09, 0.425], [0.05, 0.44]], 7, 1.22, 0.7), c.body, L);
  // sternum line and pecs, so the chest reads in 3/4 view
  B.segs('spine', polyline([[0, 0.38, 0.118], [0, 0.27, 0.12], [0, 0.17, 0.095]]), c.limb);
  B.segs('spine', polyline([[-0.13, 0.25, 0.098], [-0.06, 0.22, 0.118], [0, 0.24, 0.12], [0.06, 0.22, 0.118], [0.13, 0.25, 0.098]]), c.limb);
  // coat lapels: curved bands from the collar to the belt on both sides of an open front
  for (const s of [-1, 1]) {
    B.part('spine', taperTube([[s * 0.06, 0.41, 0.09], [s * 0.1, 0.33, 0.125], [s * 0.095, 0.2, 0.115], [s * 0.08, 0.04, 0.1]], 0.018, 0.012, { radial: 4, segs: 7 }), c.accent, { fill: 0.3, edge: 25 });
  }
  // high collar standing up behind the neck
  B.part('spine', tf(S.cyl(0.085, 0.1, 0.11, 12, 1, true, 0), [0, 0.465, -0.012], [-0.15, 0, 0], [1.15, 1, 0.95]), c.accent, { fill: 0.25, edge: 25 });
  // neck
  B.part('spine', latheBody([[0.045, 0.40], [0.04, 0.46], [0.043, 0.5]], 7), c.skin, { fill, edge: 20 });
  // the scarf wraps the neck here; its tails are cloth simulated in main.js
  B.part('spine', tf(latheBody([[0.075, -0.03], [0.095, 0.0], [0.08, 0.035]], 10), [0, 0.43, 0.005], [-0.25, 0, 0], [1.12, 1, 1]), c.scarf, { fill: 0.3, edge: 20 });

  // ---- pelvis, belt and coat tails (on their own bones so they swing)
  B.part('hips', latheBody([[0.05, -0.13], [0.11, -0.1], [0.128, -0.03], [0.12, 0.03]], 7, 1.18, 0.75), c.limb, L);
  B.part('hips', latheBody([[0.128, -0.018], [0.131, 0.018]], 10, 1.2, 0.78), c.accent, { fill: 0.3, edge: 20 });
  B.part('hips', tf(S.box(0.05, 0.04, 0.012), [0, 0.0, 0.098]), '#ffe95a', { fill: 0.7 });
  for (const s of [-1, 1]) {
    const bone = s < 0 ? 'tailR' : 'tailL';
    B.bone(bone, 'hips', s * 0.07, 0.02, -0.07);
    const tail = [[0.0, 0.0], [0.035, -0.2], [0.05, -0.42], [-0.06, -0.5], [-0.12, -0.36], [-0.08, -0.12], [-0.03, 0.0]];
    B.part(bone, tf(sideShape(tail, 0.012), [s * 0.02, 0, 0], [0, s * 0.5, 0]), c.body, { fill: 0.2, edge: 30 });
  }

  // ---- arms: shoulder caps, lathed upper arm and forearm, elbow, gloves
  for (const s of [-1, 1]) {
    const arm = s < 0 ? 'armR' : 'armL', fore = s < 0 ? 'foreR' : 'foreL', hand = s < 0 ? 'hand' : 'handL';
    B.part(arm, tf(S.sphere(0.072, 10, 5, 0, PI * 2, 0, PI / 2), [s * 0.012, 0.012, 0], [0, 0, -s * 0.3], [1, 0.9, 1.05]), c.accent, { fill: 0.22, edge: 20 });
    B.part(arm, latheBody([[0.058, 0.01], [0.064, -0.06], [0.058, -0.15], [0.048, -0.25], [0.043, -d.upper]], 7, 1, 0.95), c.body, L);
    B.part(fore, tf(S.sphere(0.045, 7, 5), [0, 0, 0]), c.limb, { fill, lines: false });
    B.part(fore, latheBody([[0.046, -0.01], [0.052, -0.06], [0.044, -0.16], [0.034, -d.fore + 0.03]], 7, 1, 0.9), c.limb, L);
    B.part(fore, latheBody([[0.04, -d.fore + 0.01], [0.043, -d.fore + 0.05]], 7), c.accent, { fill: 0.3, edge: 20 });
    // fist: rounded knuckles, a palm and a thumb
    B.part(hand, tf(S.sphere(1, 7, 5), [0, -0.035, 0.004], [0, 0, 0], [0.04, 0.05, 0.046]), c.body, { fill: 0.25, lines: false });
    B.part(hand, tf(S.box(0.075, 0.03, 0.05), [0, -0.075, 0.006]), c.body, { fill: 0.2 });
    B.part(hand, taperTube([[-s * 0.025, -0.02, 0.03], [-s * 0.035, -0.05, 0.05], [-s * 0.02, -0.07, 0.055]], 0.013, 0.009, { radial: 5, segs: 3 }), c.body, { fill: 0.2, edge: 30 });
  }
  // arm guard on the left forearm
  B.part('foreL', latheBody([[0.055, -0.08], [0.06, -0.14], [0.052, -0.21]], 7), c.accent, { fill: 0.22, edge: 20 });

  // ---- legs: lathed thighs and calves, knee caps, boots with a curved toe
  for (const s of [-1, 1]) {
    const leg = s < 0 ? 'legR' : 'legL', shin = s < 0 ? 'shinR' : 'shinL', foot = s < 0 ? 'footR' : 'footL';
    B.part(leg, latheBody([[0.078, 0.02], [0.084, -0.06], [0.078, -0.2], [0.062, -d.thigh + 0.02]], 8, 1, 0.95), c.limb, L);
    B.part(shin, tf(S.sphere(0.056, 7, 5, 0, PI * 2, 0, PI * 0.6), [0, 0.005, 0.02], [0.4, 0, 0]), c.limb, { fill, lines: false });
    B.part(shin, latheBody([[0.058, -0.01], [0.064, -0.11], [0.05, -0.25], [0.042, -d.shin + 0.1]], 8, 1, 0.95), c.limb, L);
    const boot = [[-0.065, -0.005], [0.15, -0.005], [0.19, 0.02], [0.185, 0.055], [0.11, 0.085], [0.055, 0.13], [0.06, 0.2], [-0.06, 0.2], [-0.07, 0.08]];
    B.part(foot, sideShape(boot, 0.105), c.body, { fill: 0.2, edge: 30 });
    B.part(foot, latheBody([[0.064, 0.18], [0.066, 0.215]], 8), c.accent, { fill: 0.3, edge: 20 });
  }

  // ---- head: anime skull, face lines, ears, eyes, brows, mouth, hair
  B.part('head', animeSkull(r), c.skin, { fill: 0.075, lines: false });
  // face outline: from each ear down the jaw to the chin
  for (const s of [-1, 1]) {
    const jaw = [];
    for (let i = 0; i <= 8; i++) { const u = i / 8; jaw.push(onSkull(r, s * (1.45 - 1.45 * u), -0.05 - 1.0 * Math.sin(u * PI / 2) ** 1.2, 1.01)); }
    B.segs('head', polyline(jaw), c.skin);
    // cheek / temple line up to the hair
    const temple = [];
    for (let i = 0; i <= 4; i++) { const u = i / 4; temple.push(onSkull(r, s * (1.45 - 0.15 * u), -0.05 + 0.55 * u, 1.01)); }
    B.segs('head', polyline(temple), c.skin);
    // ear
    const e0 = onSkull(r, s * 1.5, 0.05, 1.0);
    B.part('head', tf(S.torus(1, 0.12, 3, 10, PI * 1.3), e0, [0, s * PI / 2, -PI * 0.2], [r * 0.16, r * 0.24, r * 0.16]), c.skin, { fill: 0.3, edge: 30 });
  }
  // nose: a small hooked line; mouth on its own bone
  B.segs('head', polyline([onSkull(r, 0.02, -0.18, 1.02), onSkull(r, 0.0, -0.36, 1.07), onSkull(r, -0.06, -0.4, 1.04)]), c.skin);
  const mp = onSkull(r, 0, -0.68, 0.99);
  B.bone('mouth', 'head', mp[0], mp[1], mp[2]);
  B.part('mouth', tf(S.cyl(1, 1, 0.002, 12), [0, 0, 0.004], [PI / 2, 0, 0], [r * 0.15, 1, r * 0.05]), c.mouth, { fill: 0.7, lines: false });
  // eyes and brows on bones: the face can blink, squint and frown
  const ew = r * 0.17, eh = r * 0.2;
  for (const s of [-1, 1]) {
    const theta = s * 0.42, phi = -0.12;
    const p = onSkull(r, theta, phi, 1.0);
    const eye = s < 0 ? 'eyeR' : 'eyeL', brow = s < 0 ? 'browR' : 'browL';
    B.bone(eye, 'head', p[0], p[1], p[2]);
    animeEye(B, eye, ew, eh, -s, c);
    const bp = onSkull(r, s * 0.4, 0.17, 1.0);
    B.bone(brow, 'head', bp[0], bp[1], bp[2]);
    const brw = [[-ew * 1.1, 0], [ew * 0.2, eh * 0.18], [ew * 1.15, eh * 0.05], [ew * 1.2, -eh * 0.1], [ew * 0.2, eh * 0.02], [-ew * 1.0, -eh * 0.14]];
    B.part(brow, tf(S.extrude(brw.map(([x, y]) => [x * -s, y]), 0.004), [0, 0, 0.005]), c.hair, { fill: 0.9, lines: false });
  }
  // eye and brow bones face outward from the skull: rotate their rest pose via the parts above
  for (const name of ['eyeR', 'eyeL', 'browR', 'browL']) {
    const i = B.index.get(name), s = name.endsWith('R') ? -1 : 1;
    for (const part of B.parts) if (part.bone === i) rotatePart(part, s * 0.4);
  }
  // hair: a cap plus curved, tapered locks on a bone that lags behind the head
  B.bone('hair', 'head', 0, r, 0);
  const hp = (x, y, z) => [x * r, y * r, z * r];
  B.part('hair', tf(S.sphere(r * 1.07, 9, 5, 0, PI * 2, 0, PI * 0.52), [0, r * 0.02, -r * 0.05], [-0.25, 0, 0], [0.95, 1, 1]), c.hair, { fill: 0.12, edge: 45 });
  const locks = [
    // top spikes sweeping up and back
    [[0, 0.85, 0.25], [0.05, 1.3, -0.05], [0, 1.55, -0.55], 0.3],
    [[0.35, 0.8, 0.15], [0.55, 1.2, -0.15], [0.75, 1.35, -0.6], 0.27],
    [[-0.35, 0.8, 0.15], [-0.55, 1.2, -0.15], [-0.75, 1.35, -0.6], 0.27],
    [[0.15, 0.95, -0.2], [0.25, 1.3, -0.65], [0.2, 1.3, -1.15], 0.28],
    [[-0.2, 0.95, -0.25], [-0.3, 1.25, -0.7], [-0.3, 1.15, -1.2], 0.28],
    // back spikes
    [[0.45, 0.5, -0.6], [0.7, 0.45, -1.0], [0.85, 0.2, -1.45], 0.25],
    [[-0.45, 0.5, -0.6], [-0.7, 0.45, -1.0], [-0.85, 0.2, -1.45], 0.25],
    [[0, 0.3, -0.85], [0.05, 0.05, -1.25], [0.0, -0.35, -1.5], 0.26],
    [[0.6, 0.0, -0.6], [0.8, -0.25, -0.85], [0.75, -0.55, -1.05], 0.2],
    [[-0.6, 0.0, -0.6], [-0.8, -0.25, -0.85], [-0.75, -0.55, -1.05], 0.2],
    // side locks framing the face
    [[0.78, 0.45, 0.35], [0.9, 0.0, 0.45], [0.82, -0.55, 0.42], 0.17],
    [[-0.78, 0.45, 0.35], [-0.9, 0.0, 0.45], [-0.82, -0.55, 0.42], 0.17],
    // bangs sweeping across the forehead
    [[-0.45, 0.75, 0.72], [-0.32, 0.5, 1.0], [-0.12, 0.22, 1.05], 0.2],
    [[-0.05, 0.8, 0.75], [0.1, 0.52, 1.03], [0.28, 0.25, 1.04], 0.19],
    [[0.35, 0.75, 0.7], [0.5, 0.48, 0.95], [0.62, 0.2, 0.9], 0.17],
  ];
  for (const [a, b2, tip, rad] of locks) {
    B.part('hair', taperTube([hp(...a), hp((a[0] + b2[0]) / 2, (a[1] + b2[1]) / 2 + 0.05, (a[2] + b2[2]) / 2), hp(...b2), hp(...tip)], r * rad, r * 0.01, { radial: 3, segs: 6, twist: PI / 2 }), c.hair, { fill: 0.12, edge: 30 });
  }
  return B.build({ kind: 'humanoid', h: 1.8, neckY: d.thigh + d.shin + d.torsoH, headR: d.headR, headY: d.thigh + d.shin + d.torsoH + d.neck + r });
}

/** Turn a part's geometry about its bone's y axis (used to face eyes and brows outward). */
function rotatePart(part, ay) {
  const c = Math.cos(ay), s = Math.sin(ay);
  for (const arr of [part.lines, part.tris]) {
    for (let i = 0; i < arr.length; i += 3) {
      const x = arr[i], z = arr[i + 2];
      arr[i] = x * c + z * s; arr[i + 2] = -x * s + z * c;
    }
  }
}

// ------------------------------------------------------------------ enemies
function weaponOnHand(B, id, color) {
  // enemy weapons baked into the hand bone
  const sub = new ModelBuilder().bone('grip');
  const len = (ENEMY_WEAPONS[id] ?? WEAPON_BUILDERS[id])(sub, color);
  for (const p of sub.parts) B.parts.push({ ...p, bone: B.index.get('hand') });
  return len;
}

const ENEMY_WEAPONS = {
  club(B, c) {
    B.part('grip', rod([0, 0, -0.1], [0, 0, 0.75], 0.03, 0.09, 6), c);
    for (let i = 0; i < 4; i++) B.part('grip', tf(S.cone(0.025, 0.08, 4), [Math.cos(i * 1.6) * 0.08, Math.sin(i * 1.6) * 0.08, 0.6], [0, 0, i * 1.6 - PI / 2]), '#ffffff');
    return 0.75;
  },
  rifle(B, c) {
    B.part('grip', tf(S.box(0.06, 0.1, 1.0), [0, 0.05, 0.3]), c);
    B.part('grip', bladeGeo(bladeShape(0.8, 0.45, 0.025, 0.02, 0.1), 0.02), '#ffffff');
    return 1.25;
  },
  blaster(B, c) {
    B.part('grip', tf(S.box(0.08, 0.14, 0.55), [0, 0.06, 0.2]), c);
    B.part('grip', along(S.cyl(0.03, 0.03, 0.35, 6), 0.62), '#ffffff');
    B.part('grip', tf(S.box(0.04, 0.06, 0.18), [0, 0.17, 0.22]), '#ffffff');
    return 0.8;
  },
  bigSword(B, c) {
    B.part('grip', bladeGeo(bladeShape(0.18, 1.45, 0.1, 0.08, 0.22), 0.05), c);
    B.part('grip', tf(S.box(0.06, 0.5, 0.08), [0, 0, 0.14]), '#ffd84d');
    B.part('grip', along(S.cyl(0.035, 0.035, 0.3, 6), -0.02), '#ffd84d');
    return 1.62;
  },
  energyBlade(B, c) {
    B.part('grip', bladeGeo([[0.1, -0.06], [1.3, -0.02], [1.5, 0.05], [1.2, 0.08], [0.1, 0.06]], 0.02), c, { fill: 0.4 });
    return 1.5;
  },
  baton(B, c) {
    B.part('grip', along(S.cyl(0.04, 0.04, 0.8, 6), 0.3), c);
    return 0.7;
  },
  staff(B, c) {
    B.part('grip', rod([0, 0, -0.5], [0, 0.04, 0.95], 0.025, 0.02, 5), '#8a5a3a');
    B.part('grip', tf(S.ico(0.09, 0), [0, 0.05, 1.03]), c, { fill: 0.6 });
    B.part('grip', tf(S.torus(0.12, 0.012, 3, 10), [0, 0.05, 1.03], [0.6, 0.3, 0]), '#ffffff', { fill: 0 });
    return 1.0;
  },
  zapProd(B, c) {
    B.part('grip', along(S.cyl(0.03, 0.03, 0.75, 6), 0.28), '#a0a0a0');
    for (const s of [-1, 1]) B.part('grip', rod([0, s * 0.02, 0.62], [0, s * 0.07, 0.82], 0.012, 0.01, 4), c);
    B.part('grip', tf(S.oct(0.03), [0, 0, 0.82]), '#ffffff', { fill: 0.6 });
    return 0.85;
  },
  rayGun(B, c) {
    B.part('grip', tf(S.box(0.05, 0.16, 0.08), [0, -0.05, 0.02], [0.3, 0, 0]), '#d9a066');
    B.part('grip', latheBody([[0.0, 0.0], [0.07, 0.03], [0.08, 0.12], [0.03, 0.2], [0.025, 0.42]], 8).rotateX(PI / 2).translate(0, 0.05, 0.05), c, { fill: 0.2 });
    for (const z of [0.26, 0.33, 0.4]) B.part('grip', tf(S.torus(0.04, 0.008, 3, 10), [0, 0.05, z]), '#ffd24d', { fill: 0 });
    return 0.5;
  },
  blasterRifle(B, c) {
    B.part('grip', tf(S.box(0.06, 0.11, 0.85), [0, 0.04, 0.25]), c);
    B.part('grip', along(S.cyl(0.022, 0.022, 0.35, 6), 0.8), '#c8d0e0');
    B.part('grip', tf(S.box(0.03, 0.05, 0.22), [0, 0.13, 0.25]), '#c8d0e0');
    B.part('grip', tf(S.box(0.05, 0.14, 0.06), [0, -0.06, 0.05]), c);
    return 0.98;
  },
  arcBlade(B, c) {
    B.part('grip', along(S.cyl(0.028, 0.028, 0.26, 6), 0.0), '#c8c8d8');
    B.part('grip', bladeGeo([[0.13, -0.035], [0.7, -0.07], [1.2, -0.02], [1.38, 0.08], [1.1, 0.05], [0.6, 0.02], [0.13, 0.035]], 0.02), c, { fill: 0.6 });
    return 1.35;
  },
  cane(B, c) {
    B.part('grip', along(S.cyl(0.02, 0.026, 1.25, 6), 0.45), '#2a2a3a');
    B.part('grip', tf(S.sphere(0.07, 8, 6), [0, 0, -0.15]), c, { fill: 0.4 });
    B.part('grip', tf(S.cone(0.03, 0.08, 6), [0, 0, 1.08], [PI / 2, 0, 0]), c, { fill: 0.4 });
    return 1.1;
  },
  voidGlaive(B, c) {
    B.part('grip', along(S.cyl(0.026, 0.026, 1.9, 6), 0.35), '#40304a');
    B.part('grip', bladeGeo([[1.1, -0.04], [1.3, -0.2], [1.62, -0.16], [1.85, 0.02], [1.55, 0.0], [1.3, 0.04]], 0.03), c, { fill: 0.55 });
    B.part('grip', bladeGeo([[-0.55, -0.03], [-0.85, 0.0], [-0.55, 0.03]], 0.03), c, { fill: 0.55 });
    B.part('grip', tf(S.oct(0.06), [0, 0, 1.08]), '#ffffff', { fill: 0.5 });
    return 1.85;
  },
  mushroomStaff(B, c) {
    B.part('grip', rod([0, 0, -0.55], [0, 0.05, 1.0], 0.028, 0.022, 5), '#c8a070');
    B.part('grip', latheBody([[0.0, 0.0], [0.17, 0.0], [0.15, 0.07], [0.0, 0.13]], 9).rotateX(-PI / 2 + 0.3).translate(0, 0.08, 1.02), c, { fill: 0.25 });
    B.part('grip', tf(S.ico(0.06, 0), [0, 0.05, 0.92]), '#7dffea', { fill: 0.7 });
    return 1.05;
  },
};

function buildGoblin() {
  const col = ENEMIES.goblin.color;
  const { B, d } = humanoid({ h: 1.3, colors: { body: col, limb: '#4fd93a' }, dims: { head: 1.45, arms: 1.15, legs: 0.85, width: 1.1 } });
  const r = d.headR;
  B.part('head', tf(S.sphere(r, 8, 6), [0, r, 0], [0, 0, 0], [1, 0.9, 1]), col);
  for (const s of [-1, 1]) {
    const g = S.cone(r * 0.28, r * 1.3, 4); g.translate(0, r * 0.65, 0);
    B.part('head', aim(g, [s * r * 0.85, r * 1.05, -r * 0.1], [s, 0.35, -0.3]), col);
    B.part('head', tf(S.box(r * 0.28, r * 0.16, 0.02), [s * r * 0.35, r * 1.05, r * 0.92], [0, s * 0.35, s * 0.3]), '#ffee55', { fill: 0.6 });
  }
  const nose = S.cone(r * 0.14, r * 0.55, 4); nose.translate(0, r * 0.27, 0);
  B.part('head', aim(nose, [0, r * 0.8, r * 0.85], [0, -0.2, 1]), col);
  B.part('head', tf(S.box(r * 0.9, r * 0.08, 0.02), [0, r * 0.45, r * 0.9]), '#ffffff', { fill: 0.5 });
  weaponOnHand(B, 'club', '#d9a066');
  return B.build({ kind: 'humanoid', h: 1.3 });
}

function buildKnight() {
  const col = ENEMIES.knight.color;
  const { B, d } = humanoid({ h: 1.95, colors: { body: col, limb: '#8a5cff' }, dims: { bulk: 1.35, width: 1.2 } });
  helmetHead(B, d, col, '#ff4f7a', { horns: true });
  shoulderPads(B, d, col, 2.2);
  // shield on the left forearm, facing outward
  B.part('foreL', tf(S.cyl(0.32, 0.32, 0.05, 8, 1), [0.09, -d.fore * 0.5, 0], [0, 0, PI / 2], [1, 1, 1.25]), '#d6b8ff');
  B.part('foreL', tf(S.oct(0.08), [0.13, -d.fore * 0.5, 0]), '#ff4f7a');
  weaponOnHand(B, 'ironSword', '#e8dcff');
  return B.build({ kind: 'humanoid', h: 1.95 });
}

function buildArcher() {
  const col = ENEMIES.archer.color;
  const { B, d } = humanoid({ h: 1.7, colors: { body: col, limb: '#ff8a5c' }, dims: { bulk: 0.9, width: 0.9 } });
  const r = d.headR;
  B.part('head', tf(S.sphere(r * 0.95, 8, 6), [0, r, 0]), col);
  B.part('head', tf(S.cone(r * 1.25, r * 2.0, 6, 1), [0, r * 1.45, -r * 0.25], [-0.35, 0, 0]), '#ff3d5a', { fill: 0.16 });
  for (const s of [-1, 1]) B.part('head', tf(S.box(r * 0.25, r * 0.1, 0.02), [s * r * 0.33, r * 1.0, r * 0.9], [0, s * 0.35, 0]), '#ffee55', { fill: 0.6 });
  // quiver
  B.part('spine', tf(S.cyl(0.08, 0.07, 0.55, 6), [0.06, d.torsoH * 0.6, -0.17], [0.3, 0, -0.3]), '#d9a066');
  for (let i = 0; i < 3; i++) B.part('spine', tf(S.cone(0.03, 0.08, 3), [0.12 + i * 0.03, d.torsoH * 0.6 + 0.33, -0.08], [0.3, 0, -0.3]), '#ffffff');
  // bow on the left hand (the drawing arm holds the string)
  // built so that with the arm raised forward the bow stands upright, string toward the archer
  const bow = S.torus(0.55, 0.022, 4, 14, PI * 0.9);
  tf(bow, [0, 0, 0], [0, 0, -PI * 0.45]);
  tf(bow, [0, 0, 0], [0, 0, -PI / 2]);
  tf(bow, [0, 0.49, 0], [0, -PI / 2, 0]);
  B.part('handL', bow, '#d9a066');
  B.segs('handL', [0, 0.404, 0.543, 0, 0.404, -0.543], '#ffffff');
  return B.build({ kind: 'humanoid', h: 1.7 });
}

function buildClockSoldier() {
  const col = ENEMIES.clockSoldier.color;
  const { B, d } = humanoid({ h: 1.85, colors: { body: col, limb: '#d9a33a' }, dims: { width: 1.05 } });
  const r = d.headR;
  B.part('head', tf(S.sphere(r, 8, 6), [0, r, 0]), col);
  B.part('head', tf(S.cyl(r * 0.8, r * 0.9, r * 1.4, 8, 2), [0, r * 2.2, 0]), '#ff6a3d');
  B.part('head', tf(S.cyl(r * 1.15, r * 1.15, r * 0.1, 8), [0, r * 1.55, r * 0.15]), '#ff6a3d');
  B.part('head', tf(S.sphere(r * 0.25, 6, 4), [0, r * 2.95, 0]), '#ffffff');
  for (const s of [-1, 1]) B.part('head', tf(S.torus(r * 0.17, r * 0.04, 4, 8), [s * r * 0.36, r * 1.02, r * 0.88], [0, s * 0.35, 0]), '#ffffff', { fill: 0.4 });
  // mustache gear-teeth
  B.part('head', tf(S.box(r * 0.8, r * 0.1, 0.03), [0, r * 0.65, r * 0.93]), '#ffffff', { fill: 0.4 });
  // wind-up key on the back (its own bone so it can turn)
  B.bone('key', 'spine', 0, d.torsoH * 0.55, -0.2);
  B.part('key', tf(S.cyl(0.025, 0.025, 0.22, 5), [0, 0, -0.1], [PI / 2, 0, 0]), '#ffffff');
  B.part('key', tf(S.torus(0.09, 0.02, 4, 8), [0, 0.09, -0.22], [0, PI / 2, 0]), '#ffffff');
  B.part('key', tf(S.torus(0.09, 0.02, 4, 8), [0, -0.09, -0.22], [0, PI / 2, 0]), '#ffffff');
  // cross belts
  B.segs('spine', [-d.shW * 0.8, d.torsoH * 0.95, 0.12, d.shW * 0.6, 0.02, 0.13, d.shW * 0.8, d.torsoH * 0.95, 0.12, -d.shW * 0.6, 0.02, 0.13], '#ffffff');
  weaponOnHand(B, 'rifle', '#d9a066');
  return B.build({ kind: 'humanoid', h: 1.85 });
}

function buildSteamBrute() {
  const col = ENEMIES.steamBrute.color;
  const { B, d } = humanoid({ h: 2.2, colors: { body: col, limb: '#d9662f' }, dims: { bulk: 1.9, width: 1.5, head: 0.8, arms: 1.25, legs: 0.85 } });
  const r = d.headR;
  B.part('head', tf(S.sphere(r, 8, 6), [0, r, r * 0.2]), col);
  for (const s of [-1, 1]) B.part('head', tf(S.torus(r * 0.24, r * 0.07, 4, 10), [s * r * 0.38, r * 1.15, r * 1.0], [0, s * 0.3, 0]), '#26ffd0', { fill: 0.4 });
  // boiler on the back with a chimney
  B.part('spine', tf(S.cyl(0.32, 0.32, 0.75, 10, 2), [0, d.torsoH * 0.55, -0.38]), '#ffb347');
  B.part('spine', tf(S.cyl(0.07, 0.09, 0.5, 6), [0.15, d.torsoH * 1.1, -0.42]), '#ffb347');
  B.part('spine', tf(S.torus(0.33, 0.03, 4, 12), [0, d.torsoH * 0.35, -0.38], [PI / 2, 0, 0]), '#ffd36e');
  // huge fists
  for (const h of ['hand', 'handL']) B.part(h, tf(S.box(0.3, 0.3, 0.3), [0, -0.16, 0.02]), '#ffd36e');
  shoulderPads(B, d, '#ffd36e', 1.9);
  return B.build({ kind: 'humanoid', h: 2.2 });
}

function buildDrone(col, ring) {
  const B = new ModelBuilder().bone('flip').bone('root', 'flip').bone('body', 'root', 0, 0, 0).bone('rotor', 'body', 0, 0.42, 0);
  B.part('body', S.sphere(0.32, 8, 6), col, { fill: 0.15 });
  B.part('body', tf(S.box(0.3, 0.08, 0.02), [0, 0.04, 0.31]), '#ffffff', { fill: 0.7 });
  B.part('body', tf(S.torus(0.5, 0.025, 4, 16), [0, 0, 0], [PI / 2, 0, 0]), ring);
  B.part('body', rod([0, 0.25, 0], [0, 0.42, 0], 0.03, 0.03, 5), ring);
  for (const s of [-1, 1]) {
    B.part('body', rod([s * 0.2, -0.15, 0.05], [s * 0.25, -0.5, 0.18], 0.025, 0.02, 4), col);
    B.part('body', tf(S.cone(0.05, 0.14, 4), [s * 0.25, -0.56, 0.2], [PI, 0, 0]), '#ffffff');
  }
  for (let i = 0; i < 3; i++) B.part('rotor', tf(S.box(0.7, 0.015, 0.08), [0.35, 0, 0], [0, 0, 0]).rotateY((i * PI * 2) / 3), '#ffffff', { fill: 0 });
  return B.build({ kind: 'drone', h: 0.9 });
}

function buildTrooper() {
  const col = ENEMIES.trooper.color;
  const { B, d } = humanoid({ h: 1.9, colors: { body: col, limb: '#c22a50' }, dims: { width: 1.05 } });
  const r = d.headR;
  B.part('head', tf(S.sphere(r, 8, 6), [0, r, 0], [0, 0, 0], [1, 1.1, 1]), '#ffffff', { fill: 0.1 });
  B.part('head', tf(S.box(r * 1.5, r * 0.35, 0.06), [0, r * 1.05, r * 0.88]), col, { fill: 0.6 });
  B.part('head', rod([r * 0.7, r * 1.4, -r * 0.2], [r * 0.9, r * 2.4, -r * 0.4], 0.012, 0.008, 4), '#ffffff');
  shoulderPads(B, d, '#ffffff', 1.7);
  B.part('spine', tf(S.box(d.shW * 1.4, d.torsoH * 0.5, 0.06), [0, d.torsoH * 0.62, 0.14]), '#ffffff', { fill: 0.1 });
  weaponOnHand(B, 'blaster', '#ffffff');
  return B.build({ kind: 'humanoid', h: 1.9 });
}

function buildNinja() {
  const col = ENEMIES.ninja.color;
  const { B, d } = humanoid({ h: 1.8, colors: { body: col, limb: '#8a4ad9' }, dims: { bulk: 0.85, width: 0.92, head: 1.05 } });
  const r = d.headR;
  B.part('head', tf(S.sphere(r, 8, 6), [0, r, 0], [0, 0, 0], [0.92, 1, 0.95]), col);
  B.part('head', tf(S.box(r * 1.5, r * 0.18, 0.04), [0, r * 1.05, r * 0.86]), '#ff3df0', { fill: 0.7 });
  B.part('head', tf(S.torus(r * 0.98, 0.025, 4, 12), [0, r * 1.3, 0], [PI / 2 - 0.15, 0, 0]), '#ff3df0');
  B.segs('head', [0, r * 1.3, -r, -0.1, r * 1.1, -r - 0.45, 0, r * 1.3, -r, 0.08, r * 0.95, -r - 0.5], '#ff3df0');
  weaponOnHand(B, 'laserKatana', '#ff3df0');
  return B.build({ kind: 'humanoid', h: 1.8 });
}

function buildRiotMech() {
  const col = ENEMIES.riotMech.color;
  const { B, d } = humanoid({ h: 2.3, colors: { body: col, limb: '#d9b82f' }, dims: { bulk: 2.0, width: 1.55, head: 0.75, arms: 1.15, legs: 0.9 } });
  const r = d.headR;
  B.part('head', tf(S.box(r * 1.8, r * 1.5, r * 1.6), [0, r * 0.8, 0]), col);
  B.part('head', tf(S.box(r * 1.5, r * 0.3, 0.04), [0, r * 0.95, r * 0.82]), '#ff3355', { fill: 0.7 });
  B.part('spine', tf(S.box(d.shW * 2.1, d.torsoH * 0.9, 0.5), [0, d.torsoH * 0.55, 0]), col);
  // riot shield on the left forearm
  B.part('foreL', tf(S.box(0.06, 1.1, 0.7), [0.2, -d.fore * 0.45, 0.1]), '#ffffff', { fill: 0.08 });
  B.part('foreL', tf(S.box(0.07, 0.12, 0.5), [0.21, -d.fore * 0.25, 0.1]), '#ff3355', { fill: 0.6 });
  weaponOnHand(B, 'baton', '#ff3355');
  return B.build({ kind: 'humanoid', h: 2.3 });
}

// ------------------------------------------------------------------ bosses (built small, drawn scaled up)
function buildThornKing() {
  const col = BOSSES.thornKing.color;
  const { B, d } = humanoid({ h: 1.9, colors: { body: col, limb: '#c22a5f' }, dims: { bulk: 1.5, width: 1.25 } });
  helmetHead(B, d, col, '#ffe95a', { horns: true, crown: true });
  shoulderPads(B, d, '#ff8ab0', 2.4);
  // cape: a tall thin panel behind, plus thorns along the arms
  B.part('spine', tf(S.box(d.shW * 2.2, 1.1, 0.03), [0, d.torsoH * 0.4 - 0.3, -0.2], [-0.12, 0, 0]), '#ff2a55', { fill: 0.1 });
  for (const a of ['foreR', 'foreL']) for (let i = 0; i < 3; i++) {
    const g = S.cone(0.025, 0.13, 4); g.translate(0, 0.065, 0);
    B.part(a, aim(g, [0, -0.05 - i * 0.08, -0.06], [0, 0.3, -1]), '#7dff4d');
  }
  weaponOnHand(B, 'bigSword', '#ffe0ea');
  return B.build({ kind: 'humanoid', h: 1.9, scale: BOSSES.thornKing.h / 1.9 });
}

function buildBrassColossus() {
  const col = BOSSES.brassColossus.color;
  const { B, d } = humanoid({ h: 1.9, colors: { body: col, limb: '#d98a2f' }, dims: { bulk: 1.9, width: 1.6, head: 0.75, arms: 1.25, legs: 0.85 }, noHands: true });
  const r = d.headR;
  B.part('head', tf(S.cyl(r * 0.9, r, r * 1.4, 8, 2), [0, r * 0.75, 0]), col);
  B.part('head', tf(S.torus(r * 0.3, r * 0.07, 4, 10), [0, r * 0.9, r * 0.95]), '#ff3d3d', { fill: 0.7 });
  B.part('spine', tf(S.cyl(0.24, 0.24, 0.1, 10), [0, d.torsoH * 0.55, 0.2], [PI / 2, 0, 0]), '#ff3d3d', { fill: 0.7 });
  B.part('spine', tf(S.torus(0.28, 0.03, 4, 14), [0, d.torsoH * 0.55, 0.22]), '#ffd36e');
  for (const s of [-1, 1]) {
    B.part('spine', tf(S.cyl(0.08, 0.1, 0.6, 8), [s * d.shW * 0.75, d.torsoH + 0.25, -0.15]), '#ffd36e');
    B.part('spine', tf(S.torus(0.1, 0.02, 4, 8), [s * d.shW * 0.75, d.torsoH + 0.55, -0.15], [PI / 2, 0, 0]), '#ffd36e');
  }
  // piston fists
  for (const h of ['hand', 'handL']) {
    B.part(h, tf(S.cyl(0.2, 0.2, 0.38, 8, 2), [0, -0.2, 0]), '#ffd36e');
    B.part(h, tf(S.cyl(0.06, 0.06, 0.25, 6), [0, 0.06, 0.16]), '#ffffff');
  }
  shoulderPads(B, d, '#ffd36e', 2.2);
  return B.build({ kind: 'humanoid', h: 1.9, scale: BOSSES.brassColossus.h / 1.9 });
}

function buildOmega() {
  const col = BOSSES.omega.color;
  const { B, d } = humanoid({ h: 1.9, colors: { body: col, limb: '#a02ad9' }, dims: { bulk: 1.2, width: 1.15, head: 0.95, arms: 1.15 } });
  const r = d.headR;
  B.part('head', tf(S.oct(r * 1.15), [0, r, 0], [0, PI / 4, 0], [1, 1.3, 1]), '#ffffff', { fill: 0.08 });
  B.part('head', tf(S.box(r * 0.9, r * 0.18, 0.05), [0, r * 1.05, r * 0.75]), '#ff3df0', { fill: 0.8 });
  B.part('head', tf(S.torus(r * 1.6, 0.03, 4, 20), [0, r * 1.6, -r * 0.4], [PI / 2 - 0.4, 0, 0]), '#ffe95a');
  shoulderPads(B, d, '#ffffff', 2.0);
  B.part('spine', tf(S.oct(0.16), [0, d.torsoH * 0.6, 0.18]), '#ffe95a', { fill: 0.6 });
  // wing fins
  for (const s of [-1, 1]) B.part('spine', tf(S.box(0.04, 0.9, 0.3), [s * 0.35, d.torsoH * 0.9, -0.3], [0.5, 0, s * 0.7]), col, { fill: 0.1 });
  weaponOnHand(B, 'energyBlade', '#ff3df0');
  const sub = new ModelBuilder().bone('grip');
  ENEMY_WEAPONS.energyBlade(sub, '#ffe95a');
  for (const p of sub.parts) B.parts.push({ ...p, bone: B.index.get('handL') });
  return B.build({ kind: 'humanoid', h: 1.9, scale: BOSSES.omega.h / 1.9 });
}

// ------------------------------------------------------------------ era 4: Glimmerwood
function mushroomCap(B, bone, y, rad, h, color, spots = '#ffffff', z = 0) {
  B.part(bone, latheBody([[rad * 0.55, 0], [rad, h * 0.15], [rad * 0.92, h * 0.5], [rad * 0.55, h * 0.88], [0, h]], 10, 1, 1, y).translate(0, 0, z), color, { fill: 0.16, edge: 18 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2 + 0.4, rr = rad * (i % 2 ? 0.55 : 0.75);
    B.part(bone, tf(S.oct(rad * 0.1), [Math.cos(a) * rr, y + h * (i % 2 ? 0.78 : 0.55), Math.sin(a) * rr + z]), spots, { fill: 0.6 });
  }
}

function buildSporeling() {
  const col = ENEMIES.sporeling.color;
  const { B, d } = humanoid({ h: 1.25, colors: { body: col, limb: '#d94aa8' }, dims: { head: 1.5, arms: 1.1, legs: 0.85, width: 1.05 } });
  const r = d.headR;
  B.part('head', tf(S.sphere(r * 0.85, 8, 6), [0, r * 0.8, 0]), '#d8c8a0', { fill: 0.1 });
  mushroomCap(B, 'head', r * 1.1, r * 1.55, r * 1.25, col);
  for (const s of [-1, 1]) B.part('head', tf(S.box(r * 0.22, r * 0.3, 0.02), [s * r * 0.3, r * 0.8, r * 0.78], [0, s * 0.35, 0]), '#ffee55', { fill: 0.7 });
  B.segs('head', [-r * 0.25, r * 0.45, r * 0.8, r * 0.25, r * 0.45, r * 0.8], '#ffffff');
  weaponOnHand(B, 'club', '#9dff6b');
  return B.build({ kind: 'humanoid', h: 1.25 });
}

function buildPixie() {
  const col = ENEMIES.pixie.color;
  const B = new ModelBuilder().bone('flip').bone('root', 'flip').bone('body', 'root').bone('rotor', 'body', 0, -0.45, 0)
    .bone('wingR', 'body', -0.06, 0.12, -0.08).bone('wingL', 'body', 0.06, 0.12, -0.08);
  B.part('body', latheBody([[0.03, 0.18], [0.07, 0.05], [0.16, -0.22], [0.0, -0.24]], 8), col, { fill: 0.18 });
  B.part('body', tf(S.sphere(0.12, 8, 6), [0, 0.3, 0]), '#b8ffe8', { fill: 0.12 });
  B.part('body', tf(S.sphere(0.07, 6, 4), [0, 0.4, -0.1]), col, { fill: 0.2 });
  for (const s of [-1, 1]) B.part('body', tf(S.box(0.03, 0.05, 0.01), [s * 0.045, 0.3, 0.11]), '#ff4fd8', { fill: 0.8 });
  for (const s of [-1, 1]) B.part('body', rod([s * 0.06, 0.12, 0], [s * 0.16, -0.02, 0.1], 0.018, 0.014, 4), '#b8ffe8', { fill: 0.1 });
  const leaf = (w, l) => [[0, 0], [w * 0.6, l * 0.4], [w * 0.4, l * 0.9], [0, l], [-w * 0.3, l * 0.6]];
  for (const s of [-1, 1]) {
    const bone = s < 0 ? 'wingR' : 'wingL';
    B.part(bone, tf(S.extrude(leaf(0.22, 0.5), 0.006), [0, 0, 0], [-0.4, s * PI / 2, s * 0.6]), '#ff9af0', { fill: 0.18 });
    B.part(bone, tf(S.extrude(leaf(0.16, 0.34), 0.006), [0, -0.03, 0], [-1.7, s * PI / 2, s * 0.6]), col, { fill: 0.18 });
  }
  B.part('rotor', tf(S.extrude(starPts(0.07, 0.03), 0.01), [0, 0, 0]), '#ffe95a', { fill: 0.7 });
  return B.build({ kind: 'drone', h: 0.9 });
}

function buildWitch() {
  const col = ENEMIES.witch.color;
  const { B, d } = humanoid({ h: 1.75, colors: { body: col, limb: '#7a3dc2' }, dims: { bulk: 0.9, width: 0.92 } });
  const r = d.headR;
  B.part('head', tf(S.sphere(r * 0.95, 8, 6), [0, r, 0], [0, 0, 0], [0.9, 1, 0.95]), '#c8ffd8', { fill: 0.1 });
  for (const s of [-1, 1]) B.part('head', tf(S.box(r * 0.26, r * 0.12, 0.02), [s * r * 0.32, r * 1.0, r * 0.88], [0, s * 0.35, s * -0.3]), '#7dff4d', { fill: 0.8 });
  B.part('head', tf(S.cyl(r * 2.1, r * 2.1, 0.015, 14), [0, r * 1.45, 0]), col, { fill: 0.12 });
  B.part('head', taperTube([[0, r * 1.4, 0], [0, r * 2.3, -r * 0.2], [0, r * 3.0, -r * 0.8], [r * 0.2, r * 3.2, -r * 1.5]], r * 0.95, r * 0.03, { radial: 7, segs: 7 }), col, { fill: 0.14, edge: 20 });
  for (let i = 0; i < 6; i++) B.part('head', taperTube([[(i - 2.5) * r * 0.3, r * 1.3, -r * 0.5], [(i - 2.5) * r * 0.38, r * 0.4, -r * 0.8], [(i - 2.5) * r * 0.42, -r * 0.6, -r * 0.7]], r * 0.12, r * 0.02, { radial: 3, segs: 4 }), '#4dffb0', { fill: 0.1, edge: 30 });
  B.part('hips', latheBody([[d.hipW * 1.7, 0.05], [0.2, -0.3], [0.33, -0.72]], 9), col, { fill: 0.12, edge: 18 });
  weaponOnHand(B, 'staff', '#ff5ec4');
  return B.build({ kind: 'humanoid', h: 1.75 });
}

function buildBarkTroll() {
  const col = ENEMIES.barkTroll.color;
  const { B, d } = humanoid({ h: 2.3, colors: { body: '#d9a066', limb: '#a07040' }, dims: { bulk: 2.0, width: 1.5, head: 0.8, arms: 1.3, legs: 0.85 } });
  const r = d.headR, R = (() => { let a = 7; return () => ((a = (a * 16807) % 2147483647) / 2147483647); })();
  B.part('head', tf(jitter(S.ico(r, 1), r * 0.25, R), [0, r, r * 0.2]), '#d9a066', { fill: 0.14, edge: 8 });
  for (const s of [-1, 1]) B.part('head', tf(S.oct(r * 0.16), [s * r * 0.38, r * 1.1, r * 1.05]), '#ffe95a', { fill: 0.8 });
  mushroomCap(B, 'head', r * 1.7, r * 0.6, r * 0.5, '#ff4f6a');
  for (const s of [-1, 1]) {
    B.part(s < 0 ? 'armR' : 'armL', tf(jitter(S.ico(0.2, 1), 0.06, R), [s * 0.04, 0.06, 0]), col, { fill: 0.16, edge: 8 });
    B.part(s < 0 ? 'hand' : 'handL', tf(jitter(S.ico(0.17, 1), 0.05, R), [0, -0.14, 0.02]), '#d9a066', { fill: 0.16, edge: 8 });
  }
  for (let i = 0; i < 5; i++) B.segs('spine', [(i - 2) * 0.09, 0.02, 0.2, (i - 2) * 0.1 + 0.03, d.torsoH * 0.95, 0.19], '#a07040');
  B.part('spine', tf(jitter(S.ico(0.25, 1), 0.08, R), [0, d.torsoH * 0.9, -0.15], [0, 0, 0], [1.4, 0.6, 1]), col, { fill: 0.16, edge: 8 });
  return B.build({ kind: 'humanoid', h: 2.3 });
}

function buildMycelia() {
  const col = BOSSES.mycelia.color;
  const { B, d } = humanoid({ h: 1.9, colors: { body: col, limb: '#c24aa8' }, dims: { bulk: 1.15, width: 1.1, head: 1.1 } });
  const r = d.headR;
  B.part('head', tf(S.sphere(r * 0.95, 10, 8), [0, r, 0], [0, 0, 0], [0.88, 1, 0.95]), '#d8c0f0', { fill: 0.1 });
  for (const s of [-1, 1]) B.part('head', tf(S.box(r * 0.3, r * 0.16, 0.02), [s * r * 0.32, r * 1.0, r * 0.88], [0, s * 0.35, s * -0.25]), '#7dffea', { fill: 0.85 });
  mushroomCap(B, 'head', r * 1.6, r * 2.0, r * 1.35, col, '#ffe95a');
  for (let i = 0; i < 5; i++) { const a = -0.6 + i * 0.3; B.part('head', tf(S.cone(r * 0.12, r * 0.6, 4), [Math.sin(a) * r * 0.6, r * 2.0, Math.cos(a) * r * 0.5], [0.3, 0, -a]), '#7dffea', { fill: 0.3 }); }
  B.part('hips', latheBody([[d.hipW * 1.8, 0.08], [0.26, -0.35], [0.5, -0.82]], 12), col, { fill: 0.12, edge: 18 });
  const leaf = (w, l) => [[0, 0], [w * 0.7, l * 0.35], [w * 0.5, l * 0.9], [0, l], [-w * 0.35, l * 0.55]];
  for (const s of [-1, 1]) for (const [ang, l] of [[0.5, 1.0], [1.6, 0.75]]) {
    B.part('spine', tf(S.extrude(leaf(0.4, l), 0.01), [s * 0.08, d.torsoH * 0.8, -0.18], [-ang * 0.3, s * (PI / 2 + 0.5), s * ang]), '#7dffea', { fill: 0.1 });
  }
  weaponOnHand(B, 'mushroomStaff', col);
  return B.build({ kind: 'humanoid', h: 1.9, scale: BOSSES.mycelia.h / 1.9 });
}

// ------------------------------------------------------------------ era 5: Aetherpolis
function buildTinSentry() {
  const col = ENEMIES.tinSentry.color;
  const { B, d } = humanoid({ h: 1.9, colors: { body: col, limb: '#c9a23a' }, dims: { width: 1.1, bulk: 1.2 } });
  const r = d.headR;
  B.part('head', tf(S.sphere(r * 1.05, 10, 6, 0, PI * 2, 0, PI / 2), [0, r * 0.9, 0]), '#a8b4cc', { fill: 0.1 });
  B.part('head', tf(S.cyl(r * 1.05, r * 1.05, r * 0.7, 10, 1), [0, r * 0.55, 0]), col, { fill: 0.12 });
  B.part('head', rod([0, r * 1.9, 0], [0, r * 2.6, 0], 0.01, 0.01, 4), '#a8b4cc');
  B.part('head', tf(S.sphere(r * 0.15, 6, 4), [0, r * 2.7, 0]), '#ff4fd8', { fill: 0.7 });
  for (const s of [-1, 1]) B.part('head', tf(S.torus(r * 0.2, r * 0.05, 4, 10), [s * r * 0.4, r * 0.6, r * 0.98], [0, s * 0.35, 0]), '#4dffd2', { fill: 0.5 });
  B.part('spine', tf(S.torus(0.08, 0.015, 4, 12), [0, d.torsoH * 0.6, 0.14]), '#4dffd2', { fill: 0 });
  B.segs('spine', [0, d.torsoH * 0.6, 0.15, 0.05, d.torsoH * 0.66, 0.15], '#ffffff');
  for (let i = 0; i < 3; i++) B.segs('spine', [-0.1, 0.06 + i * 0.04, 0.12, 0.1, 0.06 + i * 0.04, 0.12], '#ffffff');
  weaponOnHand(B, 'zapProd', '#4dffd2');
  return B.build({ kind: 'humanoid', h: 1.9 });
}

function buildRayGunner() {
  const col = ENEMIES.rayGunner.color;
  const { B, d } = humanoid({ h: 1.85, colors: { body: col, limb: '#2fbfa0' }, dims: { width: 1.0 } });
  const r = d.headR;
  B.part('head', tf(S.sphere(r * 0.85, 8, 6), [0, r, 0]), '#ffe6cc', { fill: 0.1 });
  for (const s of [-1, 1]) B.part('head', tf(S.box(r * 0.22, r * 0.12, 0.02), [s * r * 0.3, r * 1.02, r * 0.8], [0, s * 0.35, 0]), '#ffffff', { fill: 0.7 });
  B.part('head', tf(S.sphere(r * 1.4, 10, 7), [0, r * 1.05, 0]), '#bff', { fill: 0.04, edge: 24 });
  B.part('head', tf(S.torus(r * 1.15, r * 0.08, 4, 14), [0, r * 0.05, 0], [PI / 2, 0, 0]), col, { fill: 0.2 });
  B.part('head', rod([r * 0.6, r * 2.2, 0], [r * 0.9, r * 2.9, -r * 0.2], 0.008, 0.008, 3), '#ffffff');
  for (const s of [-1, 1]) B.part(s < 0 ? 'armR' : 'armL', tf(S.extrude([[0, 0], [0.18, 0.05], [0, 0.22]], 0.01), [s * 0.04, 0.0, -0.06], [0, PI / 2, 0]), '#ffd24d', { fill: 0.2 });
  B.part('spine', tf(S.box(0.06, d.torsoH * 0.9, 0.02), [0, d.torsoH * 0.5, 0.13]), '#ffd24d', { fill: 0.3 });
  weaponOnHand(B, 'rayGun', col);
  return B.build({ kind: 'humanoid', h: 1.85 });
}

function buildRocketeer() {
  const col = ENEMIES.rocketeer.color;
  const { B, d } = humanoid({ h: 1.8, colors: { body: col, limb: '#d9662f' }, dims: { bulk: 0.95 } });
  const r = d.headR;
  B.part('head', latheBody([[r * 0.95, 0.0], [r * 1.0, r * 0.9], [r * 0.7, r * 1.7], [0, r * 2.2]], 10), '#a8b4cc', { fill: 0.1, edge: 16 });
  B.part('head', tf(S.extrude([[0, 0], [r * 1.2, r * 0.2], [r * 1.0, r * 1.1], [0.0, r * 1.5]], 0.01), [0, r * 1.0, -r * 0.2], [0, PI / 2, 0]), col, { fill: 0.25 });
  B.part('head', tf(S.box(r * 1.5, r * 0.3, 0.05), [0, r * 0.95, r * 0.88]), '#4dffd2', { fill: 0.6 });
  for (const s of [-1, 1]) {
    B.part('spine', tf(S.cyl(0.08, 0.08, 0.5, 8, 1), [s * 0.1, d.torsoH * 0.55, -0.22]), '#a8b4cc', { fill: 0.1 });
    B.part('spine', tf(S.cone(0.08, 0.16, 8), [s * 0.1, d.torsoH * 0.55 + 0.33, -0.22]), col, { fill: 0.2 });
    B.part('spine', tf(S.cone(0.06, 0.12, 6), [s * 0.1, d.torsoH * 0.55 - 0.31, -0.22], [PI, 0, 0]), '#ffd24d', { fill: 0.5 });
  }
  weaponOnHand(B, 'spanner', '#a8b4cc');
  return B.build({ kind: 'humanoid', h: 1.8 });
}

function buildDecoGolem() {
  const col = ENEMIES.decoGolem.color;
  const { B, d } = humanoid({ h: 2.4, colors: { body: col, limb: '#9a6fe0' }, dims: { bulk: 2.1, width: 1.6, head: 0.8, arms: 1.25, legs: 0.9 } });
  const r = d.headR;
  B.part('head', tf(S.box(r * 1.6, r * 1.5, r * 1.4), [0, r * 0.8, 0]), col, { fill: 0.12 });
  B.part('head', tf(S.box(r * 1.1, r * 0.4, r * 1.1), [0, r * 1.75, 0]), col, { fill: 0.12 });
  B.part('head', tf(S.box(r * 0.5, r * 0.4, r * 0.6), [0, r * 2.15, 0]), '#ffd24d', { fill: 0.2 });
  B.part('head', tf(S.box(r * 1.2, r * 0.14, 0.04), [0, r * 0.95, r * 0.72]), '#4dffd2', { fill: 0.8 });
  B.part('spine', tf(S.box(d.shW * 2.1, d.torsoH * 0.95, 0.42), [0, d.torsoH * 0.55, 0]), col, { fill: 0.12 });
  const cx = 0, cy = d.torsoH * 0.6, cz = 0.22;
  for (let i = 0; i < 9; i++) { const a = PI * 0.1 + (i / 8) * PI * 0.8; B.segs('spine', [cx, cy, cz, cx + Math.cos(a) * 0.28, cy + Math.sin(a) * 0.28, cz], '#ffd24d'); }
  B.part('spine', tf(S.cyl(0.08, 0.08, 0.02, 10), [cx, cy, cz], [PI / 2, 0, 0]), '#ffd24d', { fill: 0.7 });
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) B.part(s < 0 ? 'armR' : 'armL', tf(S.box(0.34 - k * 0.08, 0.08, 0.34 - k * 0.08), [s * 0.04, 0.1 + k * 0.08, 0]), k === 2 ? '#ffd24d' : col, { fill: 0.14 });
    B.part(s < 0 ? 'hand' : 'handL', tf(S.box(0.26, 0.26, 0.26), [0, -0.14, 0.02]), '#ffd24d', { fill: 0.16 });
  }
  return B.build({ kind: 'humanoid', h: 2.4 });
}

function buildIronMayor() {
  const col = BOSSES.ironMayor.color;
  const { B, d } = humanoid({ h: 1.9, colors: { body: col, limb: '#d99a2f' }, dims: { bulk: 1.8, width: 1.55, head: 0.9, arms: 1.2, legs: 0.9 } });
  const r = d.headR;
  B.part('head', tf(S.cyl(r * 0.95, r, r * 1.5, 10, 2), [0, r * 0.8, 0]), col, { fill: 0.12 });
  B.part('head', tf(S.cyl(r * 1.6, r * 1.6, 0.03, 14), [0, r * 1.6, 0]), '#8a6ad0', { fill: 0.3 });
  B.part('head', tf(S.cyl(r * 0.95, r * 1.0, r * 1.6, 12), [0, r * 2.4, 0]), '#8a6ad0', { fill: 0.2 });
  B.part('head', tf(S.cyl(r * 1.01, r * 1.01, r * 0.25, 12, 1, true), [0, r * 1.75, 0]), '#ff3d6e', { fill: 0.4 });
  B.part('head', tf(S.torus(r * 0.26, r * 0.04, 4, 12), [-r * 0.38, r * 1.0, r * 0.95], [0, -0.35, 0]), '#ffffff', { fill: 0 });
  B.segs('head', [-r * 0.6, r * 0.85, r * 0.85, -r * 0.8, r * 0.2, r * 0.5], '#ffffff');
  B.part('head', tf(S.oct(r * 0.14), [r * 0.38, r * 1.0, r * 0.97]), '#ff3d6e', { fill: 0.8 });
  B.part('head', tf(S.oct(r * 0.14), [-r * 0.38, r * 1.0, r * 0.97]), '#ff3d6e', { fill: 0.8 });
  const stache = [[0, 0], [r * 0.7, -r * 0.05], [r * 0.95, r * 0.2], [r * 0.6, -r * 0.2], [0, -r * 0.12], [-r * 0.6, -r * 0.2], [-r * 0.95, r * 0.2], [-r * 0.7, -r * 0.05]];
  B.part('head', tf(S.extrude(stache, 0.02), [0, r * 0.6, r * 0.98]), '#ffffff', { fill: 0.6 });
  B.part('spine', tf(S.box(d.shW * 2.0, d.torsoH * 0.95, 0.45), [0, d.torsoH * 0.55, 0]), col, { fill: 0.12 });
  for (let i = 0; i < 4; i++) B.part('spine', tf(S.box(0.34, 0.025, 0.02), [0, d.torsoH * 0.35 + i * 0.07, 0.235]), '#ff8a3d', { fill: 0.7 });
  B.part('spine', tf(S.box(0.1, d.torsoH * 1.25, 0.02), [0.02, d.torsoH * 0.55, 0.24], [0, 0, 0.65]), '#ff3d6e', { fill: 0.4 });
  shoulderPads(B, d, '#ffd24d', 2.2);
  weaponOnHand(B, 'cane', '#ffd24d');
  return B.build({ kind: 'humanoid', h: 1.9, scale: BOSSES.ironMayor.h / 1.9 });
}

// ------------------------------------------------------------------ era 6: Starfall Armada
function buildLegionnaire() {
  const col = ENEMIES.legionnaire.color;
  const { B, d } = humanoid({ h: 1.9, colors: { body: col, limb: '#b8303f' }, dims: { width: 1.05 } });
  const r = d.headR;
  B.part('head', tf(S.sphere(r, 8, 6), [0, r, 0], [0, 0, 0], [0.95, 1.12, 1.05]), '#8a5a6a', { fill: 0.2 });
  B.part('head', tf(S.box(r * 0.16, r * 0.9, 0.05), [0, r * 0.95, r * 0.98]), '#ffe95a', { fill: 0.85 });
  B.part('head', tf(S.extrude([[0, 0], [r * 1.4, r * 0.5], [r * 1.1, r * 1.0], [0, r * 0.7]], 0.012), [0, r * 1.55, -r * 0.6], [0, PI / 2, 0]), col, { fill: 0.25 });
  for (const s of [-1, 1]) B.part(s < 0 ? 'armR' : 'armL', tf(S.box(0.2, 0.08, 0.2), [s * 0.04, 0.06, 0], [0, 0.4, s * 0.4]), col, { fill: 0.2 });
  B.part('spine', tf(S.box(d.shW * 1.5, d.torsoH * 0.55, 0.07), [0, d.torsoH * 0.62, 0.13]), col, { fill: 0.2 });
  B.part('spine', tf(S.box(d.shW * 1.9, 0.75, 0.02), [0, d.torsoH * 0.5 - 0.2, -0.17], [-0.1, 0, 0]), '#5a1a2a', { fill: 0.3 });
  weaponOnHand(B, 'blasterRifle', '#c8d0e0');
  return B.build({ kind: 'humanoid', h: 1.9 });
}

function buildAcolyte() {
  const col = ENEMIES.acolyte.color;
  const { B, d } = humanoid({ h: 1.85, colors: { body: '#8a5ab0', limb: '#6a4a90' }, dims: { bulk: 0.9, width: 0.95 } });
  const r = d.headR;
  B.part('head', tf(S.sphere(r * 0.9, 8, 6), [0, r, 0]), '#4a2a5a', { fill: 0.3 });
  B.part('head', latheBody([[r * 1.15, -r * 0.1], [r * 1.2, r * 0.9], [r * 0.8, r * 1.7], [0, r * 2.2]], 9), '#a050c0', { fill: 0.14, edge: 16 });
  for (const s of [-1, 1]) B.part('head', tf(S.box(r * 0.24, r * 0.08, 0.02), [s * r * 0.3, r * 1.0, r * 0.86], [0, s * 0.35, -s * 0.2]), col, { fill: 0.9 });
  B.part('hips', latheBody([[d.hipW * 1.7, 0.05], [0.2, -0.35], [0.28, -0.75]], 9), '#a050c0', { fill: 0.12, edge: 18 });
  B.segs('spine', [-d.shW * 0.8, d.torsoH * 0.95, 0.12, d.shW * 0.6, 0.02, 0.13], col);
  weaponOnHand(B, 'arcBlade', col);
  return B.build({ kind: 'humanoid', h: 1.85 });
}

function buildSentinel() {
  const col = ENEMIES.sentinel.color;
  const { B, d } = humanoid({ h: 2.5, colors: { body: col, limb: '#8a9ad9' }, dims: { bulk: 2.2, width: 1.6, head: 0.7, arms: 1.2, legs: 0.95 } });
  const r = d.headR;
  B.part('head', tf(S.box(r * 2.0, r * 1.2, r * 1.8), [0, r * 0.7, 0.05]), col, { fill: 0.12 });
  B.part('head', tf(S.box(r * 1.6, r * 0.3, 0.04), [0, r * 0.8, r * 0.97]), '#ff3d5e', { fill: 0.85 });
  B.part('spine', tf(S.box(d.shW * 2.2, d.torsoH * 0.95, 0.5), [0, d.torsoH * 0.55, 0]), col, { fill: 0.12 });
  for (const s of [-1, 1]) {
    B.part('spine', tf(S.box(0.3, 0.26, 0.4), [s * (d.shW + 0.2), d.torsoH + 0.18, -0.05]), '#5a6aa0', { fill: 0.2 });
    for (let i = 0; i < 4; i++) B.part('spine', tf(S.cyl(0.035, 0.035, 0.02, 6), [s * (d.shW + 0.14 + (i % 2) * 0.12), d.torsoH + 0.12 + Math.floor(i / 2) * 0.12, 0.16], [PI / 2, 0, 0]), '#ff9a3d', { fill: 0.7 });
    B.part(s < 0 ? 'hand' : 'handL', tf(S.box(0.28, 0.3, 0.28), [0, -0.15, 0.02]), '#5a6aa0', { fill: 0.16 });
  }
  return B.build({ kind: 'humanoid', h: 2.5 });
}

function buildSeeker() {
  const col = ENEMIES.seeker.color;
  const B = new ModelBuilder().bone('flip').bone('root', 'flip').bone('body', 'root').bone('rotor', 'body', 0, 0, 0);
  B.part('body', tf(S.cyl(0.42, 0.3, 0.1, 12), [0, 0, 0]), '#7d8cc8', { fill: 0.12 });
  B.part('body', tf(S.sphere(0.2, 10, 5, 0, PI * 2, 0, PI / 2), [0, 0.05, 0]), col, { fill: 0.16 });
  B.part('body', tf(S.box(0.16, 0.06, 0.02), [0, 0.12, 0.17]), '#ff3d5e', { fill: 0.85 });
  for (const s of [-1, 1]) B.part('body', tf(S.extrude([[0, 0], [0.3, -0.05], [0.32, 0.12]], 0.01), [s * 0.4, 0, -0.05], [0, 0, s > 0 ? 0 : PI]), col, { fill: 0.2 });
  B.part('rotor', tf(S.torus(0.5, 0.015, 3, 18), [0, -0.05, 0], [PI / 2, 0, 0]), '#ffe95a', { fill: 0 });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2; B.part('rotor', tf(S.oct(0.04), [Math.cos(a) * 0.5, -0.05, Math.sin(a) * 0.5]), '#ffe95a', { fill: 0.7 }); }
  return B.build({ kind: 'drone', h: 0.9 });
}

function buildVharos() {
  const col = BOSSES.vharos.color;
  const { B, d } = humanoid({ h: 1.9, colors: { body: '#a03a6a', limb: '#7a3a8a' }, dims: { bulk: 1.3, width: 1.2, arms: 1.1, head: 1.0 } });
  const r = d.headR;
  B.part('head', tf(S.sphere(r, 10, 8), [0, r, 0], [0, 0, 0], [0.95, 1.1, 1.0]), '#7a3a8a', { fill: 0.2 });
  B.part('head', tf(S.extrude([[-r * 0.75, r * 0.2], [0, -r * 0.35], [r * 0.75, r * 0.2], [r * 0.6, r * 0.35], [0, -r * 0.05], [-r * 0.6, r * 0.35]], 0.02), [0, r * 1.05, r * 0.98]), col, { fill: 0.9 });
  for (let i = 0; i < 5; i++) { const x = (i - 2) * r * 0.38; B.part('head', taperTube([[x, r * 1.7, -r * 0.1], [x * 1.2, r * 2.3, -r * 0.6], [x * 1.3, r * 2.5, -r * 1.3]], r * 0.14, r * 0.01, { radial: 3, segs: 5 }), col, { fill: 0.3, edge: 30 }); }
  shoulderPads(B, d, col, 2.4);
  B.part('spine', tf(S.box(d.shW * 2.4, 1.5, 0.02), [0, d.torsoH * 0.5 - 0.55, -0.22], [-0.08, 0, 0]), '#5a0a1a', { fill: 0.35 });
  B.part('spine', tf(S.box(d.shW * 1.5, d.torsoH * 0.5, 0.06), [0, d.torsoH * 0.62, 0.14]), col, { fill: 0.25 });
  weaponOnHand(B, 'voidGlaive', col);
  return B.build({ kind: 'humanoid', h: 1.9, scale: BOSSES.vharos.h / 1.9 });
}

// ------------------------------------------------------------------ projectiles, pickups, props (one bone: 'root')
function single(build, meta = {}) {
  const B = new ModelBuilder().bone('root');
  build(B);
  return B.build({ kind: 'prop', ...meta });
}

function heartShape(s) {
  const h = new THREE.Shape();
  h.moveTo(0, -0.3 * s);
  h.bezierCurveTo(0.35 * s, 0, 0.35 * s, 0.32 * s, 0.17 * s, 0.32 * s);
  h.bezierCurveTo(0.05 * s, 0.32 * s, 0, 0.22 * s, 0, 0.17 * s);
  h.bezierCurveTo(0, 0.22 * s, -0.05 * s, 0.32 * s, -0.17 * s, 0.32 * s);
  h.bezierCurveTo(-0.35 * s, 0.32 * s, -0.35 * s, 0, 0, -0.3 * s);
  return h;
}
function starPts(R, r, n = 5) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) { const a = PI / 2 + (i * PI) / n; const rr = i % 2 ? r : R; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  return pts;
}

const PROPS = {
  arrow: () => single((B) => {
    B.part('root', rod([0, 0, -0.45], [0, 0, 0.4], 0.012, 0.012, 4), '#ffd27a');
    B.part('root', tf(S.cone(0.04, 0.14, 4), [0, 0, 0.45], [PI / 2, 0, 0]), '#ffffff');
    B.part('root', tf(S.box(0.01, 0.12, 0.14), [0, 0, -0.4]), '#ff6a4d');
  }),
  rivet: () => single((B) => {
    B.part('root', tf(S.cyl(0.07, 0.07, 0.3, 6), [0, 0, 0], [PI / 2, 0, 0]), '#ffd36e');
    B.part('root', tf(S.cone(0.07, 0.15, 6), [0, 0, 0.22], [PI / 2, 0, 0]), '#ffffff');
  }),
  bolt: () => single((B) => { B.part('root', tf(S.oct(0.12), [0, 0, 0], [0, 0, 0], [0.8, 0.8, 3]), '#ff3355', { fill: 0.5 }); }),
  plasma: () => single((B) => { B.part('root', S.ico(0.22, 0), '#ff3df0', { fill: 0.5 }); B.part('root', S.ico(0.12, 0), '#ffffff', { fill: 0.6 }); }),
  rune: () => single((B) => {
    B.part('root', tf(S.torus(0.75, 0.04, 4, 12, PI), [0, 0, 0], [0, PI / 2, -PI / 2]), '#b8ff4d');
    B.part('root', tf(S.torus(0.55, 0.03, 4, 10, PI), [0, 0, -0.12], [0, PI / 2, -PI / 2]), '#ffffff');
  }),
  photon: () => single((B) => {
    B.part('root', tf(S.torus(0.85, 0.05, 4, 14, PI), [0, 0, 0], [0, PI / 2, -PI / 2]), '#fff36b');
    B.part('root', tf(S.torus(0.62, 0.03, 4, 12, PI), [0, 0, -0.14], [0, PI / 2, -PI / 2]), '#ffffff');
  }),
  spore: () => single((B) => { B.part('root', S.ico(0.2, 1), '#ff5ec4', { fill: 0.45 }); B.part('root', tf(S.torus(0.3, 0.012, 3, 12), [0, 0, 0], [PI / 2, 0, 0]), '#7dffea', { fill: 0 }); }),
  ray: () => single((B) => {
    for (const [rr, z] of [[0.32, 0], [0.22, -0.25], [0.12, -0.45]]) B.part('root', tf(S.torus(rr, 0.02, 3, 16), [0, 0, z]), '#4dffd2', { fill: 0 });
  }),
  laser: () => single((B) => { B.part('root', tf(S.box(0.05, 0.05, 1.0), [0, 0, 0]), '#ff4d5e', { fill: 0.8 }); B.part('root', tf(S.box(0.02, 0.02, 0.8), [0, 0, 0.02]), '#ffffff', { fill: 1, lines: false }); }),
  disc: () => single((B) => {
    B.part('root', tf(S.cyl(0.36, 0.36, 0.04, 12), [0, 0, 0]), '#ff2a4d', { fill: 0.5 });
    for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2; B.segs('root', [0, 0.03, 0, Math.cos(a) * 0.36, 0.03, Math.sin(a) * 0.36], '#ffffff'); }
  }),
  petal: () => single((B) => {
    B.part('root', tf(S.torus(0.8, 0.05, 4, 14, PI), [0, 0, 0], [0, PI / 2, -PI / 2]), '#d6b8ff');
    B.part('root', tf(S.torus(0.58, 0.03, 4, 12, PI), [0, 0, -0.12], [0, PI / 2, -PI / 2]), '#ff9af0');
  }),
  nova: () => single((B) => {
    B.part('root', tf(S.torus(0.9, 0.05, 4, 14, PI), [0, 0, 0], [0, PI / 2, -PI / 2]), '#f4f8ff');
    B.part('root', tf(S.extrude(starPts(0.35, 0.12), 0.05), [0, 0, -0.1], [0, PI / 2, 0]), '#ffe95a', { fill: 0.5 });
  }),
  health: () => single((B) => { B.part('root', S.shape(heartShape(1.0), 0.12), '#ff4f7a', { fill: 0.3 }); }),
  feast: () => single((B) => {
    B.part('root', S.shape(heartShape(1.5), 0.16), '#ff2f5f', { fill: 0.3 });
    B.part('root', tf(S.torus(0.55, 0.02, 4, 16), [0, 0.02, 0]), '#ffffff');
  }),
  shield: () => single((B) => {
    B.part('root', tf(S.cyl(0.36, 0.36, 0.1, 6), [0, 0, 0], [PI / 2, 0, 0]), '#4fc3ff', { fill: 0.3 });
    B.part('root', tf(S.cyl(0.2, 0.2, 0.14, 6), [0, 0, 0], [PI / 2, 0, 0]), '#ffffff', { fill: 0.2 });
  }),
  fury: () => single((B) => {
    B.part('root', S.extrude([[0.05, 0.45], [-0.22, -0.02], [-0.02, -0.02], [-0.1, -0.45], [0.22, 0.08], [0.02, 0.08]], 0.1), '#ff9a2f', { fill: 0.35 });
  }),
  life: () => single((B) => {
    B.part('root', S.extrude(starPts(0.42, 0.18), 0.1), '#ffe95a', { fill: 0.35 });
    B.part('root', tf(S.torus(0.5, 0.02, 4, 16), [0, 0, 0]), '#ffffff');
  }),
  shard: () => single((B) => {
    B.part('root', tf(S.oct(0.45), [0, 0, 0], [0, 0, 0], [0.7, 1.6, 0.7]), '#ffffff', { fill: 0.25 });
    B.part('root', tf(S.oct(0.25), [0, 0, 0], [0, PI / 4, 0], [0.7, 1.6, 0.7]), '#7df9ff', { fill: 0.5 });
    B.part('root', tf(S.torus(0.75, 0.025, 4, 18), [0, 0, 0], [PI / 2, 0, 0]), '#ff4fd8');
  }),
  barrel: () => single((B) => {
    B.part('root', tf(S.cyl(0.38, 0.38, 0.95, 8, 1), [0, 0.475, 0]), '#ff9a4d', { fill: 0.12 });
    for (const y of [0.18, 0.77]) B.part('root', tf(S.torus(0.4, 0.025, 4, 12), [0, y, 0], [PI / 2, 0, 0]), '#ffd36e');
  }),
  crate: () => single((B) => {
    B.part('root', tf(S.box(0.9, 0.9, 0.9), [0, 0.45, 0]), '#d9a066', { fill: 0.12 });
    B.segs('root', [-0.45, 0, 0.46, 0.45, 0.9, 0.46, 0.45, 0, 0.46, -0.45, 0.9, 0.46], '#d9a066');
  }),
  chest: () => single((B) => {
    B.part('root', tf(S.box(1.0, 0.55, 0.65), [0, 0.28, 0]), '#ffd84d', { fill: 0.15 });
    B.part('root', tf(new THREE.CylinderGeometry(0.33, 0.33, 1.0, 8, 1, false, 0, PI), [0, 0.56, 0], [0, 0, PI / 2]), '#ffd84d', { fill: 0.15 });
    B.part('root', tf(S.box(0.16, 0.2, 0.05), [0, 0.55, 0.34]), '#ffffff', { fill: 0.5 });
  }),
  boiler: () => single((B) => {
    B.part('root', tf(S.cyl(0.42, 0.42, 1.0, 10, 2), [0, 0.5, 0]), '#ff8a3d', { fill: 0.12 });
    B.part('root', tf(S.torus(0.16, 0.025, 4, 10), [0, 0.6, 0.42]), '#26ffd0');
    B.part('root', tf(S.cyl(0.06, 0.06, 0.4, 6), [0.2, 1.15, 0]), '#ffd36e');
  }),
  pod: () => single((B) => {
    B.part('root', tf(S.cyl(0.45, 0.45, 0.9, 6, 1), [0, 0.45, 0]), '#8a5cff', { fill: 0.12 });
    B.part('root', tf(S.cyl(0.47, 0.47, 0.12, 6, 1), [0, 0.45, 0]), '#3dffb0', { fill: 0.4 });
  }),
  acorn: () => single((B) => {
    B.part('root', latheBody([[0.0, 0.05], [0.3, 0.2], [0.36, 0.5], [0.3, 0.72], [0.0, 0.74]], 10), '#ff9a4d', { fill: 0.12, edge: 16 });
    B.part('root', latheBody([[0.0, 0.95], [0.3, 0.86], [0.4, 0.72], [0.33, 0.66]], 10), '#c87a3a', { fill: 0.16, edge: 16 });
    B.part('root', tf(S.cyl(0.03, 0.04, 0.15, 5), [0, 1.0, 0]), '#9dff6b', { fill: 0 });
  }),
  canister: () => single((B) => {
    B.part('root', tf(S.cyl(0.36, 0.36, 0.9, 10, 1), [0, 0.45, 0]), '#4dd2ff', { fill: 0.12 });
    B.part('root', tf(S.sphere(0.36, 10, 4, 0, PI * 2, 0, PI / 2), [0, 0.9, 0]), '#ffd24d', { fill: 0.14 });
    for (const y of [0.25, 0.65]) B.part('root', tf(S.cyl(0.38, 0.38, 0.06, 10, 1, true), [0, y, 0]), '#ffd24d', { fill: 0 });
  }),
  cargo: () => single((B) => {
    B.part('root', tf(S.box(1.0, 0.75, 0.75), [0, 0.375, 0]), '#8a9ad9', { fill: 0.12 });
    for (const x of [-0.3, 0, 0.3]) B.part('root', tf(S.box(0.08, 0.6, 0.02), [x, 0.375, 0.38]), '#ff9a3d', { fill: 0.5 });
  }),
  supply: () => single((B) => {
    B.part('root', tf(S.box(1.0, 0.7, 0.7), [0, 0.35, 0]), '#3dffb0', { fill: 0.12 });
    B.part('root', tf(S.box(0.5, 0.1, 0.02), [0, 0.45, 0.36]), '#ffe95a', { fill: 0.6 });
  }),
};

// ------------------------------------------------------------------ registry
const BUILDERS = {
  hero: buildHero,
  goblin: buildGoblin, knight: buildKnight, archer: buildArcher,
  clockSoldier: buildClockSoldier, steamBrute: buildSteamBrute, gyroDrone: () => buildDrone(ENEMIES.gyroDrone.color, '#ffd36e'),
  trooper: buildTrooper, ninja: buildNinja, riotMech: buildRiotMech, hoverDrone: () => buildDrone(ENEMIES.hoverDrone.color, '#ff3df0'),
  thornKing: buildThornKing, brassColossus: buildBrassColossus, omega: buildOmega,
  sporeling: buildSporeling, pixie: buildPixie, witch: buildWitch, barkTroll: buildBarkTroll, mycelia: buildMycelia,
  tinSentry: buildTinSentry, rayGunner: buildRayGunner, rocketeer: buildRocketeer, decoGolem: buildDecoGolem, ironMayor: buildIronMayor,
  legionnaire: buildLegionnaire, acolyte: buildAcolyte, sentinel: buildSentinel, seeker: buildSeeker, vharos: buildVharos,
  ...PROPS,
};
const cache = new Map();

/** Model template by id: 'hero', an enemy/boss id, a weapon id ('w:ironSword'), or a prop id. */
export function model(id) {
  let t = cache.get(id);
  if (!t) {
    t = id.startsWith('w:') ? buildWeapon(id.slice(2)) : BUILDERS[id]();
    cache.set(id, t);
  }
  return t;
}

/** Build every template up front (avoids a hitch the first time an enemy appears). */
export function prebuildAll() {
  for (const id of Object.keys(BUILDERS)) model(id);
  for (const id of Object.keys(WEAPONS)) model(`w:${id}`);
}

export { jitter };

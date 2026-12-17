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

// ------------------------------------------------------------------ the shared humanoid skeleton
/**
 * Builds the bones and body of a humanoid. Returns the builder (add a head, weapon, extras) and
 * the dimensions. o.dims multiplies the default proportions.
 */
function humanoid(o) {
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
    .bone('legR', 'hips', -d.hipW, 0, 0).bone('shinR', 'legR', 0, -d.thigh, 0)
    .bone('legL', 'hips', d.hipW, 0, 0).bone('shinL', 'legL', 0, -d.thigh, 0);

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
    const leg = s < 0 ? 'legR' : 'legL', shin = s < 0 ? 'shinR' : 'shinL';
    B.part(arm, tf(S.sphere(d.armR * 1.35, 6, 4), [0, 0, 0]), c.body, { fill });
    B.part(arm, tf(S.cyl(d.armR, d.armR * 0.85, d.upper, 6, 1), [0, -d.upper / 2, 0]), c.limb, { fill });
    B.part(fore, tf(S.cyl(d.armR * 0.85, d.armR * 0.7, d.fore, 6, 1), [0, -d.fore / 2, 0]), c.limb, { fill });
    if (!o.noHands) B.part(hand, tf(S.box(d.armR * 1.6, d.armR * 1.8, d.armR * 1.6), [0, -d.armR * 0.6, 0]), c.body, { fill });
    B.part(leg, tf(S.cyl(d.legR * 1.15, d.legR * 0.9, d.thigh, 6, 1), [0, -d.thigh / 2, 0]), c.limb, { fill });
    B.part(shin, tf(S.cyl(d.legR * 0.9, d.legR * 0.75, d.shin, 6, 1), [0, -d.shin / 2, 0]), c.limb, { fill });
    // boot pointing forward
    B.part(shin, tf(S.box(d.legR * 1.9, d.legR * 1.2, d.legR * 3.4), [0, -d.shin + d.legR * 0.55, d.legR * 0.9]), c.body, { fill });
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
function buildHero() {
  const c = HERO_COLORS;
  const { B, d } = humanoid({ h: 1.8, colors: c, dims: { head: 1.15, legs: 1.04, torso: 0.95, width: 0.95 } });
  animeHead(B, d, c);
  shoulderPads(B, d, c.accent, 1.6);
  // jacket collar and belt
  B.part('spine', tf(S.torus(d.shW * 0.55, 0.035, 4, 10), [0, d.torsoH * 0.98, 0], [PI / 2, 0, 0], [1, 0.75, 1]), c.accent);
  B.part('hips', tf(S.torus(d.hipW * 1.62, 0.025, 4, 12), [0, 0.04, 0], [PI / 2, 0, 0], [1, 0.72, 1]), c.accent);
  // coat tails behind the hips
  for (const s of [-1, 1]) {
    B.part('hips', tf(S.box(0.13, 0.42, 0.025), [s * 0.08, -0.2, -0.11], [-0.22, 0, s * 0.06]), c.body, { fill: 0.12 });
  }
  // arm guard on the left forearm
  B.part('foreL', tf(S.cyl(d.armR * 1.25, d.armR * 1.1, d.fore * 0.55, 6), [0, -d.fore * 0.55, 0]), c.accent);
  return B.build({ kind: 'humanoid', h: 1.8, neckY: d.thigh + d.shin + d.torsoH, headR: d.headR });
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

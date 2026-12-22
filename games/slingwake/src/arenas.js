// The three arenas as pure geometry and forces. No rendering here: world.js draws the same data.
//
// Every arena is a signed distance field, so one function answers "how far is the nearest
// solid thing?" for collisions, bolts, tether rays, line of sight and AI avoidance.

import { Vector3, Quaternion } from 'three';

const _a = new Vector3(), _b = new Vector3(), _c = new Vector3();

/** Small seeded random generator, so an arena looks the same every time. */
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------------------------------------------------------------- solids
const sphere = (x, y, z, r, extra = {}) => ({ kind: 'sphere', c: new Vector3(x, y, z), r, ...extra });
const capsule = (a, b, ra, rb = ra, extra = {}) => ({ kind: 'capsule', a: a.clone(), b: b.clone(), ra, rb, ...extra });
const torus = (c, axis, R, r, extra = {}) => ({ kind: 'torus', c: c.clone(), n: axis.clone().normalize(), R, r, ...extra });

function solidDist(s, p) {
  if (s.kind === 'sphere') return p.distanceTo(s.c) - s.r;
  if (s.kind === 'capsule') {
    _a.subVectors(s.b, s.a);
    let t = _b.subVectors(p, s.a).dot(_a) / _a.lengthSq();
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    _c.copy(s.a).addScaledVector(_a, t);
    return p.distanceTo(_c) - (s.ra + (s.rb - s.ra) * t);
  }
  // torus
  _a.subVectors(p, s.c);
  const h = _a.dot(s.n);
  _a.addScaledVector(s.n, -h);
  return Math.hypot(_a.length() - s.R, h) - s.r;
}

class Arena {
  constructor(id) {
    this.id = id;
    this.solids = [];
    this.globes = [];   // water: soaks bolts, refills boost
    this.star = null;   // gravity well
    this.time = 0;
    this.bounds = 60;   // rough radius, for spawns and the map edge
    this.up = new Vector3(0, 1, 0);
    this.lastSolid = null;
  }

  shell() { return 1e9; }

  /** Distance to the nearest solid. Sets lastSolid (null = the outer shell). */
  dist(p) {
    let d = this.shell(p);
    this.lastSolid = null;
    for (const s of this.solids) {
      const e = solidDist(s, p);
      if (e < d) { d = e; this.lastSolid = s; }
    }
    return d;
  }

  /** Surface normal pointing into free space. */
  normal(p, out) {
    const e = 0.08, q = this._q ??= new Vector3();
    const dx = this.dist(q.set(p.x + e, p.y, p.z)) - this.dist(q.set(p.x - e, p.y, p.z));
    const dy = this.dist(q.set(p.x, p.y + e, p.z)) - this.dist(q.set(p.x, p.y - e, p.z));
    const dz = this.dist(q.set(p.x, p.y, p.z + e)) - this.dist(q.set(p.x, p.y, p.z - e));
    out.set(dx, dy, dz);
    return out.lengthSq() > 1e-12 ? out.normalize() : out.set(0, 1, 0);
  }

  /** Marches a ray. Returns the hit distance or -1. The point goes into `out`. */
  raycast(from, dir, max, out, skin = 0.12) {
    let t = 0;
    for (let i = 0; i < 72 && t < max; i++) {
      out.copy(from).addScaledVector(dir, t);
      const d = this.dist(out);
      if (d < skin) return t;
      t += Math.max(d, 0.12);
    }
    return -1;
  }

  /** True if nothing solid stands between two points. */
  clear(a, b) {
    const d = this._d ??= new Vector3(), o = this._o ??= new Vector3();
    d.subVectors(b, a);
    const len = d.length();
    if (len < 0.01) return true;
    d.divideScalar(len);
    return this.raycast(a, d, len - 0.5, o, 0.05) < 0;
  }

  update(dt) {
    this.time += dt;
    for (const g of this.globes) {
      const t = this.time * g.speed + g.phase;
      g.c.set(g.home.x + Math.sin(t) * g.sway, g.home.y + Math.sin(t * 0.73 + 1) * g.sway, g.home.z + Math.cos(t * 0.9) * g.sway);
      g.ripple = Math.max(0, g.ripple - dt * 1.4);
    }
  }

  /** Changes a velocity for wind or gravity. Returns the strength 0..1, for sound and camera. */
  force() { return 0; }
}

// ---------------------------------------------------------------- 1. Hothouse Nine: a sphere
function hothouse() {
  const A = new Arena('hothouse');
  A.radius = 62; A.bounds = 58;
  A.shell = (p) => A.radius - p.length();
  // a garden planetoid in the middle, planter islands around it, two trellis hoops to swing on
  A.garden = sphere(0, 0, 0, 9, { tag: 'garden' });
  A.solids.push(A.garden);
  const R = rng(9);
  A.islands = [];
  const spots = [[30, 14, -6], [-28, -16, 8], [-12, 28, -22], [14, -30, 20], [-34, 12, -14], [33, -12, 17]];
  for (const [x, y, z] of spots) {
    const s = sphere(x, y, z, 3.4 + R() * 1.6, { tag: 'island' });
    A.solids.push(s); A.islands.push(s);
  }
  A.hoops = [
    torus(new Vector3(0, 0, 0), new Vector3(0.35, 1, 0.1), 25, 1.1, { tag: 'hoop' }),
    torus(new Vector3(0, 0, 0), new Vector3(1, -0.25, 0.55), 41, 1.25, { tag: 'hoop' }),
  ];
  A.solids.push(...A.hoops);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.5, h = (R() - 0.5) * 44, rr = 20 + R() * 16;
    const home = new Vector3(Math.cos(a) * rr, h, Math.sin(a) * rr);
    A.globes.push({ home, c: home.clone(), r: 3.6 + R() * 2.6, sway: 3 + R() * 4, speed: 0.12 + R() * 0.14, phase: R() * 6, ripple: 0 });
  }
  A.spawns = [new Vector3(0, 4, 50), new Vector3(0, -4, -50)];
  A.heartAt = new Vector3(0, 16.5, 0);
  return A;
}

// ---------------------------------------------------------------- 2. The Long Organ: a capsule tunnel
function longOrgan() {
  const A = new Arena('longorgan');
  A.radius = 36; A.half = 72; A.bounds = 95;
  A.shell = (p) => {
    const z = Math.max(0, Math.abs(p.z) - A.half);
    return A.radius - Math.hypot(p.x, p.y, z);
  };
  const R = rng(21);
  A.crystals = [];
  // clusters grow inward from the wall; tapered, so tips are easy to swing around
  for (let i = 0; i < 26; i++) {
    const z = -A.half + (i + 0.5) * (2 * A.half / 26) + (R() - 0.5) * 3;
    const a = i * 2.399 + R() * 0.4;
    const len = 12 + R() * 11;
    const base = new Vector3(Math.cos(a) * 38, Math.sin(a) * 38, z);
    const tip = new Vector3(Math.cos(a + (R() - 0.5) * 0.4) * (37 - len), Math.sin(a + (R() - 0.5) * 0.4) * (37 - len), z + (R() - 0.5) * 12);
    const c = capsule(base, tip, 2.6 + R() * 1.2, 0.7, { tag: 'crystal', hue: R() });
    A.crystals.push(c); A.solids.push(c);
  }
  A.hoops = [-46, 0, 46].map((z, i) => torus(new Vector3(0, 0, z), new Vector3(0, 0, 1), i === 1 ? 17 : 13.5, 1.0, { tag: 'hoop' }));
  A.solids.push(...A.hoops);
  A.spawns = [new Vector3(0, 0, 88), new Vector3(0, 0, -88)];
  A.heartAt = new Vector3(0, 0, 0);
  A.windCore = 10.5; A.windWall = 25; A.windSpeed = 30;
  A.force = (p, v, dt) => {
    if (Math.abs(p.z) > A.half + 6) return 0;
    const r = Math.hypot(p.x, p.y);
    let want = 0, k = 0;
    if (r < A.windCore) { want = -A.windSpeed; k = 1 - (r / A.windCore) ** 3; }
    else if (r > A.windWall) { want = A.windSpeed; k = Math.min(1, (r - A.windWall) / 4); }
    if (!k) return 0;
    // the gale only ever pushes: it never slows someone already flying faster downwind
    if ((want - v.z) * Math.sign(want) > 0) v.z += (want - v.z) * (1 - Math.exp(-1.25 * k * dt));
    return k;
  };
  return A;
}

// ---------------------------------------------------------------- 3. The Slag Crown: a flat drum around a star
function slagCrown() {
  const A = new Arena('slagcrown');
  A.radius = 66; A.halfH = 27; A.round = 16; A.bounds = 62;
  A.shell = (p) => {
    const qx = Math.hypot(p.x, p.z) - (A.radius - A.round), qy = Math.abs(p.y) - (A.halfH - A.round);
    const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0);
    return A.round - out;
  };
  A.star = { c: new Vector3(0, 0, 0), r: 8.5, pull: 15, flareT: 14, wave: -1, waveMax: 36, waveSpeed: 34, every: 21, warn: 3 };
  A.core = sphere(0, 0, 0, A.star.r, { tag: 'star' });
  A.solids.push(A.core);
  A.pylons = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2, r = i % 2 ? 46 : 38;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, up = i % 2 ? 1 : -1;
    const p = capsule(new Vector3(x, -up * 30, z), new Vector3(x * 0.93, up * 7, z * 0.93), 2.5, 1.7, { tag: 'pylon', up });
    A.pylons.push(p); A.solids.push(p);
  }
  A.hoops = [torus(new Vector3(0, 0, 0), new Vector3(0.16, 1, 0.1), 23, 1.05, { tag: 'hoop' })];
  A.solids.push(...A.hoops);
  const R = rng(5);
  A.chunks = [];
  for (let i = 0; i < 9; i++) {
    const s = sphere(0, 0, 0, 1.8 + R() * 1.7, { tag: 'chunk', orbit: { r: 29 + R() * 25, a: (i / 9) * 6.283 + R() * 0.4, h: (R() - 0.5) * 26, w: 0.05 + R() * 0.05 } });
    A.chunks.push(s); A.solids.push(s);
  }
  const base = A.update.bind(A);
  A.flares = 0;
  A.update = (dt) => {
    base(dt);
    for (const s of A.chunks) {
      const a = s.orbit.a + A.time * s.orbit.w;
      s.c.set(Math.cos(a) * s.orbit.r, s.orbit.h, Math.sin(a) * s.orbit.r);
    }
    const S = A.star;
    S.flareT -= dt;
    if (S.flareT <= 0) { S.flareT = S.every; S.wave = S.r; A.flares++; }
    if (S.wave >= 0) { S.wave += S.waveSpeed * dt; if (S.wave > S.waveMax) S.wave = -1; }
  };
  A.update(0);
  A.spawns = [new Vector3(0, 0, 56), new Vector3(0, 0, -56)];
  A.heartAt = new Vector3(0, 17, 0);
  A.force = (p, v, dt) => {
    const r = Math.max(p.length(), 6);
    const g = Math.min(1.25, (22 / r) ** 1.5);
    v.addScaledVector(p, (-A.star.pull * g * dt) / r);
    return Math.max(0, g - 0.35);
  };
  return A;
}

export const ARENAS = { hothouse, longorgan: longOrgan, slagcrown: slagCrown };
export function makeArena(id) { return ARENAS[id](); }

/** Orientation that looks along `dir` (-Z forward), keeping `up` upwards. */
const _m = { z: new Vector3(), x: new Vector3(), y: new Vector3() };
export function lookQuat(dir, up, out = new Quaternion()) {
  const { x, y, z } = _m;
  z.copy(dir).negate().normalize();
  x.crossVectors(up, z);
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0).crossVectors(x, z);
  x.normalize(); y.crossVectors(z, x);
  const t = x.x + y.y + z.z;
  if (t > 0) { const s = 0.5 / Math.sqrt(t + 1); out.set((y.z - z.y) * s, (z.x - x.z) * s, (x.y - y.x) * s, 0.25 / s); }
  else if (x.x > y.y && x.x > z.z) { const s = 2 * Math.sqrt(1 + x.x - y.y - z.z); out.set(0.25 * s, (y.x + x.y) / s, (z.x + x.z) / s, (y.z - z.y) / s); }
  else if (y.y > z.z) { const s = 2 * Math.sqrt(1 + y.y - x.x - z.z); out.set((y.x + x.y) / s, 0.25 * s, (z.y + y.z) / s, (z.x - x.z) / s); }
  else { const s = 2 * Math.sqrt(1 + z.z - x.x - y.y); out.set((z.x + x.z) / s, (z.y + y.z) / s, 0.25 * s, (x.y - y.x) / s); }
  return out;
}

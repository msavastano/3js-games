// Kai, the hero: every curve of the body, clothes, hair and face.
import * as THREE from 'three';
import { faceTexture } from './face.js';
import { makeModel } from './rig.js';
import { TAU, lerp } from './sculpt.js';

export const C = { skin: '#ffb38f', hair: '#27c4f2', hair2: '#4fd8ff', coat: '#2f7dff', coat2: '#38d6ff', scarf: '#ff3d9e', gold: '#ffc24a', pants: '#7a5cff', boot: '#4a8cff', shirt: '#38d6ff', glove: '#5b6dff' };
const SK = { fill: 0.46, line: 0, color: C.skin };

/** A hair spike or thorn: a flattened, curved cone from p along dir, bending by curl. */
export function spike(s, p, dir, len, w, curl = [0, 0, 0], o = {}) {
  const d = new THREE.Vector3(...dir).normalize(), c = new THREE.Vector3(...curl), pt = new THREE.Vector3(), rings = [];
  const n = o.n ?? 5, prof = o.prof ?? [1, 0.98, 0.74, 0.40, 0];
  for (let i = 0; i < n; i++) { const t = i / (n - 1); pt.set(...p).addScaledVector(d, len * t).addScaledVector(c, len * t * t); const r = w * prof[i]; rings.push([pt.x, pt.y, pt.z, Math.max(r, 1e-4), Math.max(r * (o.flat ?? 0.5), 1e-4)]); }
  s.loft(rings, { nu: 7, sub: 2, gu: 4, gv: 0, line: 0.5, ...o });
}

/** Local frame at a hand: -y runs down the hand, +x faces the palm side, z runs along the grip. */
export function handFrame(p, J) {
  const d = new THREE.Vector3(-Math.sin(p.armA), -Math.cos(p.armA), 0), y = d.clone().negate(), z = new THREE.Vector3(0, 0, 1), x = new THREE.Vector3().crossVectors(y, z);
  return new THREE.Matrix4().makeBasis(x, y, z).setPosition(...J.handR);
}
export function fist(s, k, o, r = 1) {
  s.mirror((sd) => s.with(handFrame(k.p, k.J).multiply(new THREE.Matrix4().makeScale(r, r, r)), () => {
    const w = 'hand' + (sd < 0 ? 'R' : 'L');
    s.loft([[0, 0.02, 0, 0.020, 0.026], [0, -0.015, 0, 0.021, 0.034], [-0.004, -0.05, 0, 0.021, 0.042], [-0.004, -0.078, 0, 0.016, 0.040], [0, -0.09, 0, 0.004, 0.02]], { ...o, w, nu: 10, gu: 0, gv: 0 });
    for (let i = 0; i < 4; i++) { const z = -0.031 + i * 0.0205, l = [0.95, 1, 0.97, 0.86][3 - i]; s.tube([[-0.012, -0.075, z], [-0.006, -0.102 * l, z], [0.022, -0.106 * l, z], [0.036, -0.086, z], [0.026, -0.066, z]], [0.011, 0.0125, 0.012, 0.011, 0.009], { ...o, w, nu: 6, sub: 2, outline: 0.7 }); }
    s.tube([[0.008, -0.022, 0.03], [0.026, -0.045, 0.046], [0.040, -0.072, 0.034]], [0.012, 0.0135, 0.010], { ...o, w, nu: 6, outline: 0.7 });
  }));
}

/** Planar face mapping for a head centred at (0, y, 0): w and h are the size of the painted square. */
export const faceUV = (y, w, h) => (p) => [p.x / w + 0.5 + (p.z < 0 ? Math.sign(p.x) * -p.z * 6 : 0), (p.y - y) / h + 0.5 - (p.z < 0 ? -p.z * 14 : 0)];

/** Smooth anime head with ears, drawn in Kai's head space (chin 1.463, crown 1.765). */
export function animeHead(s, wy, HS, skin = SK) {
  const hw = 'head';
  s.loft([[0, 1.463, 0.044, 0.001, 0.001, 0.001], [0, 1.4665, 0.044, 0.022, 0.024, 0.030], [0, 1.482, 0.036, 0.046, 0.046, 0.056], [0, 1.512, 0.020, 0.073, 0.072, 0.080], [0, 1.555, 0.006, 0.096, 0.092, 0.098], [0, 1.60, 0, 0.104, 0.100, 0.112], [0, 1.66, -0.004, 0.106, 0.098, 0.116], [0, 1.715, -0.006, 0.090, 0.080, 0.098], [0, 1.75, -0.006, 0.055, 0.050, 0.062], [0, 1.765, -0.006, 0.002, 0.002]],
      { ...skin, w: hw, nu: 30, sub: 4, gu: 0, gv: 0, fuv: faceUV(wy, 0.205 * HS, 0.232 * HS), warp: (q) => { // brow, cheeks, jaw line, nose
        const f = Math.max(0, q.z) / 0.1; q.z += 0.020 * f * f * f * Math.exp(-(q.x * q.x) / 0.00016 - Math.pow((q.y - 1.553) / 0.016, 2));
        q.z -= 0.007 * f * Math.exp(-Math.pow((Math.abs(q.x) - 0.042) / 0.026, 2) - Math.pow((q.y - 1.592) / 0.024, 2)); } });
    // ears
  s.mirror(() => s.sheet((u, v, o) => { const a = u * TAU, t = (v - 0.5) * Math.PI; o.set(-0.106 - Math.cos(t) * Math.cos(a) * 0.012, 1.578 + Math.sin(t) * 0.030, -0.012 + Math.cos(t) * Math.sin(a) * 0.018); }, { ...skin, closed: true, w: hw, nu: 8, nv: 6, flip: true, outline: 0.7 }));
}
/** Moves Kai's head space onto any character's head bone, scaled. */
export function headSpace(s, k, hs, fn) {
  const H = k.J.head; s.with(new THREE.Matrix4().makeTranslation(...H).multiply(new THREE.Matrix4().makeScale(hs, hs, hs)).multiply(new THREE.Matrix4().makeTranslation(0, -1.475, -0.004)), () => fn(H[1] + (1.592 - 1.475) * hs));
}

const HS = 1.2; // anime head scale
function sculptKai(s, k) {
  const { p, J, d } = k, both = (fn) => s.mirror((sd) => fn(sd < 0 ? 'R' : 'L'));
  const torso = { chain: [['hips', J.hips], ['spine', J.spine], ['chest', J.chest]], k: 0.07 };

  // --- body
  both((K) => {
    const L = J.legR, N = J.shinR, F = J.footR;
    const leg = { chain: [['hips', [L[0], L[1] + 0.10, 0]], ['leg' + K, [L[0], L[1] + 0.02, 0]], ['shin' + K, N], ['foot' + K, F]], k: 0.055 };
    // trousers: fuller thigh, gathered over the boot
    s.loft([[-0.070, 0.965, -0.004, 0.066, 0.088, 0.096], [-0.086, 0.88, 0, 0.083, 0.090, 0.104], [-0.093, 0.78, 0.004, 0.082, 0.088, 0.092], [-0.095, 0.65, 0.008, 0.070, 0.075, 0.076], [-0.096, 0.53, 0.012, 0.060, 0.064, 0.060], [-0.096, 0.45, 0.010, 0.061, 0.062, 0.064], [-0.097, 0.375, 0.002, 0.068, 0.064, 0.074], [-0.097, 0.335, 0, 0.058, 0.056, 0.062]],
      { color: C.pants, w: leg, nu: 16, gu: 4, gv: 2, fill: 0.10, line: 0.55 });
    // knee guard
    s.sheet((u, v, o) => { const a = (u - 0.5) * 2.1, y = (v - 0.5); o.set(-0.096 + Math.sin(a) * 0.066, 0.495 + y * 0.115, 0.012 + Math.cos(a) * (0.072 - y * y * 0.10)); }, { color: C.gold, w: 'shin' + K, nu: 8, nv: 5, gu: 1, gv: 1, double: true, line: 0.8 });
    // boot: shaft, foot, sole
    s.loft([[-0.0985, 0.40, 0.0, 0.066, 0.064, 0.076], [-0.0985, 0.37, 0.0, 0.069, 0.067, 0.080], [-0.0985, 0.28, -0.004, 0.058, 0.056, 0.074], [-0.099, 0.17, -0.006, 0.046, 0.048, 0.054], [-0.0995, 0.10, -0.004, 0.047, 0.056, 0.054], [-0.0995, 0.045, 0.0, 0.048, 0.060, 0.056]],
      { color: C.boot, w: { chain: [['shin' + K, N], ['foot' + K, [F[0], 0.10, F[2]]]], k: 0.035 }, nu: 14, gu: 2, gv: 0, fill: 0.095, line: 0.55 });
    s.ring([-0.0985, 0.388, -0.004], 0.073, 0.009, { color: C.coat2, w: 'shin' + K, glow: 0.35, outline: false });
    s.loft([[-0.0995, 0.048, -0.064, 0.022, 0.030, 0.026], [-0.0995, 0.052, -0.045, 0.043, 0.044, 0.040], [-0.0995, 0.056, 0.02, 0.046, 0.052, 0.044], [-0.102, 0.046, 0.085, 0.050, 0.038, 0.034], [-0.105, 0.040, 0.14, 0.047, 0.029, 0.028], [-0.107, 0.036, 0.175, 0.024, 0.016, 0.018], [-0.107, 0.034, 0.182, 0.002, 0.002]],
      { front: [0, 1, 0], color: C.boot, w: 'foot' + K, nu: 14, gu: 2, gv: 0, fill: 0.095, line: 0.55 });
    s.loft([[-0.0995, 0.014, -0.07, 0.034, 0.012], [-0.0995, 0.012, -0.03, 0.049, 0.013], [-0.1005, 0.012, 0.03, 0.047, 0.012], [-0.104, 0.012, 0.10, 0.055, 0.012], [-0.107, 0.015, 0.165, 0.040, 0.011], [-0.108, 0.017, 0.19, 0.012, 0.007]],
      { front: [0, 1, 0], color: C.coat2, w: 'foot' + K, nu: 10, glow: 0.12, outline: 0.8 });
    // sleeves, cuff, forearm, glove
    const A = J.armUR, E = J.armFR, W = J.handR, mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    const arm = { chain: [['chest', [A[0] + 0.1, A[1] + 0.03, A[2]]], ['armU' + K, [A[0] + 0.012, A[1] - 0.006, A[2]]], ['armF' + K, E], ['hand' + K, W]], k: 0.045 };
    s.loft([[...[-0.085, 1.372, -0.006], 0.052, 0.056, 0.058], [...[-0.135, 1.362, -0.006], 0.063, 0.065, 0.066], [...mix(A, E, 0.10), 0.067, 0.066, 0.066], [...mix(A, E, 0.42), 0.057, 0.058, 0.057], [...mix(A, E, 0.8), 0.049, 0.050, 0.049], [...mix(E, W, 0.03), 0.047, 0.050, 0.049], [...mix(E, W, 0.22), 0.056, 0.058, 0.056], [...mix(E, W, 0.34), 0.054, 0.056, 0.054]],
      { color: C.coat, w: arm, nu: 14, gu: 6, gv: 1, fill: 0.095, line: 0.55 });
    s.loft([[...mix(E, W, 0.30), 0.060, 0.063, 0.060], [...mix(E, W, 0.40), 0.058, 0.061, 0.058]], { color: C.coat2, w: 'armF' + K, nu: 14, linear: true, sub: 1, gv: 1, glow: 0.25 });
    s.loft([[...mix(E, W, 0.36), 0.040, 0.042, 0.040], [...mix(E, W, 0.6), 0.040, 0.042, 0.040], [...mix(E, W, 0.92), 0.031, 0.036, 0.034], [...mix(E, W, 1.03), 0.033, 0.040, 0.038]], { color: C.glove, w: { chain: [['armF' + K, E], ['hand' + K, W]], k: 0.03 }, nu: 12, gu: 2, gv: 0, fill: 0.16 });
  });
  fist(s, k, { color: C.glove, fill: 0.2, line: 0 });

  // --- jacket torso
  s.loft([[0, 0.925, -0.006, 0.142, 0.096, 0.104, 2.3], [0, 0.985, -0.002, 0.134, 0.092, 0.098, 2.3], [0, 1.05, 0.004, 0.128, 0.090, 0.092, 2.3], [0, 1.14, 0.006, 0.143, 0.100, 0.098, 2.4], [0, 1.24, 0.004, 0.163, 0.112, 0.106, 2.5], [0, 1.325, -0.002, 0.160, 0.102, 0.104, 2.5], [0, 1.385, -0.008, 0.112, 0.074, 0.080, 2.2], [0, 1.42, -0.010, 0.066, 0.056, 0.058, 2]],
    { color: C.coat, w: torso, nu: 26, gu: 10, gv: 2, fill: 0.095, line: 0.55, sub: 4 });
  // shirt panel and lapels, laid over the chest
  const front = (x, y) => { const t = Math.min(1, Math.max(0, (y - 0.94) / 0.44)); return 0.094 + Math.sin(t * Math.PI * 0.86) * 0.021 - x * x * 2.3 - Math.max(0, y - 1.30) * 0.42; };
  s.sheet((u, v, o) => { const y = lerp(1.10, 1.40, v), hw = lerp(0.008, 0.072, Math.pow(v, 0.85)), x = (0.5 - u) * 2 * hw; o.set(x, y, front(x, y) + 0.013); }, { color: C.shirt, w: 'chest', nu: 8, nv: 8, gu: 2, gv: 5, outline: false, fill: 0.09, line: 0.5 });
  both(() => {
    s.sheet((u, v, o) => { const y = lerp(1.095, 1.405, v), ix = lerp(0.006, 0.070, Math.pow(v, 0.85)), wd = 0.010 + 0.046 * Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.62), x = -(ix + u * wd); o.set(x, y, front(x, y) + 0.018 + u * 0.004); }, { color: C.coat2, w: 'chest', nu: 4, nv: 10, gu: 1, gv: 0, fill: 0.20, line: 0.9, outline: 0.8, double: true });
    // chest strap and pocket flap
    s.sheet((u, v, o) => { const x = -0.075 - u * 0.05, y = 1.215 - v * 0.028; o.set(x, y, front(x, y) + 0.016); }, { color: C.gold, w: 'chest', nu: 3, nv: 1, gu: 1, gv: 1, outline: 0.7, line: 0.9 });
  });
  s.wire([[0, 0.985, front(0, 0.985) + 0.012], [0, 1.04, front(0, 1.04) + 0.013], [0, 1.10, front(0, 1.10) + 0.013]], 0.0035, { color: C.gold, w: torso });
  // belt
  s.loft([[0, 0.962, -0.003, 0.143, 0.101, 0.108, 2.3], [0, 0.998, -0.002, 0.140, 0.099, 0.104, 2.3]], { color: C.gold, w: 'hips', nu: 26, sub: 1, linear: true, gv: 1, gu: 0, fill: 0.18, line: 0.9 });
  s.box([0, 0.980, 0.104], [0.052, 0.046, 0.016], { color: C.gold, w: 'hips', fill: 0.5, g: [1, 1, 1] });
  s.box([-0.118, 0.945, 0.052], [0.045, 0.062, 0.05], { color: C.boot, w: 'hips', fill: 0.16, g: [1, 2, 1] });

  // coat skirt: a curved panel around the back and sides that follows three dangling chains
  const tail = [d.tailR, d.tailB, d.tailL];
  const skirtW = (q) => {
    const a = Math.atan2(q.x, -q.z) / 1.15, w = [Math.max(0, -a), Math.max(0, 1 - Math.abs(a)), Math.max(0, a)], out = [], t = (0.975 - q.y) / 0.30;
    const top = Math.max(0, 1 - t * 6); if (top > 0) out.push(['hips', top]);
    const seg = Math.min(1, Math.max(0, (t - 0.42) * 3));
    w.forEach((x, i) => { if (x > 0.02) { out.push([tail[i].name + '0', x * (1 - top) * (1 - seg) + 1e-5]); out.push([tail[i].name + '1', x * (1 - top) * seg + 1e-5]); } });
    return out;
  };
  s.sheet((u, v, o) => {
    const a = (u - 0.5) * 2 * 2.18, sl = Math.abs(a), split = Math.max(0, 1 - sl * 7) * v; // vent at the back
    const r = 1 + v * 0.42 + Math.sin(a * 5) * 0.035 * v, len = 0.27 + 0.05 * Math.cos(a * 2) - split * 0.10 - Math.max(0, sl - 1.5) * 0.12;
    o.set(Math.sin(a) * 0.146 * r, 0.972 - v * len, -Math.cos(a) * 0.108 * r - 0.002);
  }, { color: C.coat, w: skirtW, nu: 32, nv: 7, gu: 10, gv: 3, double: true, fill: 0.095, line: 0.55, flip: true });
  s.sheet((u, v, o) => {
    const a = (u - 0.5) * 2 * 2.18, sl = Math.abs(a), split = Math.max(0, 1 - sl * 7), r = 1.425 + Math.sin(a * 5) * 0.035, len = 0.27 + 0.05 * Math.cos(a * 2) - split * 0.10 - Math.max(0, sl - 1.5) * 0.12;
    o.set(Math.sin(a) * 0.146 * r, 0.972 - len - 0.004 + v * 0.022, -Math.cos(a) * 0.108 * r - 0.002);
  }, { color: C.coat2, w: skirtW, nu: 32, nv: 1, double: true, outline: false, glow: 0.45, flip: true });

  // shoulder guard on the sword arm
  s.at([-0.196, 1.352, -0.004], [0, 0, 0.62], 1, () => {
    for (const [r, y, c] of [[0.088, 0, C.gold], [0.082, -0.040, C.coat2]]) s.sheet((u, v, o) => { const a = u * TAU, t = lerp(0.01, 1.32, v); o.set(Math.cos(a) * Math.sin(t) * r, y + Math.cos(t) * r * 0.78, Math.sin(a) * Math.sin(t) * r); }, { closed: true, color: c, w: [['armUR', 0.7], ['chest', 0.3]], nu: 18, nv: 5, gu: 6, gv: 1, double: true, fill: 0.2, line: 0.7, flip: true });
  });

  // --- neck, head
  s.loft([[0, 1.37, -0.012, 0.048, 0.048, 0.050], [0, 1.43, -0.010, 0.043, 0.043, 0.047], [0, 1.50, -0.002, 0.045, 0.045, 0.050]], { ...SK, w: { chain: [['chest', J.chest], ['neck', J.neck], ['head', J.head]], k: 0.03 }, nu: 12, gu: 0, gv: 0 });
  s.with(new THREE.Matrix4().makeTranslation(...J.head).multiply(new THREE.Matrix4().makeScale(HS, HS, HS)).multiply(new THREE.Matrix4().makeTranslation(-J.head[0], -J.head[1], -J.head[2])), () => {
    const hw = 'head', cy = 1.592;
    const wy = J.head[1] + (cy - J.head[1]) * HS;
    animeHead(s, wy, HS);
    s.mirror(() => s.ball([-0.116, 1.556, -0.004], 0.006, { color: C.gold, w: hw, glow: 0.8, gu: 0, gv: 0, nu: 6, nv: 4, outline: false }));

    // hair: a cap, then layered locks
    const H = { color: C.hair, w: hw, fill: 0.13, line: 0.75 }, H2 = { ...H, color: C.hair2, fill: 0.13 };
    s.sheet((u, v, o) => { // cap: covers skull above the hairline
      const a = u * TAU, front = Math.max(0, Math.sin(a)), low = lerp(1.535, 1.655, Math.pow(front, 0.7)), t = v * Math.PI / 2, yy = lerp(low, 1.783, Math.sin(t)), r = Math.sqrt(Math.max(0, 1 - Math.pow((yy - 1.625) / 0.160, 2)));
      o.set(Math.cos(a) * 0.119 * r, yy, -0.008 + Math.sin(a) * (Math.sin(a) > 0 ? 0.113 : 0.130) * r);
    }, { ...H, closed: true, nu: 28, nv: 9, gu: 12, gv: 0, flip: false });
    // fringe: swept to one side, leaves the eyes clear
    const F = [[-0.092, 1.708, 0.048, -0.30, -1, 0.30, 0.150, 0.036, 0.06], [-0.064, 1.735, 0.070, -0.34, -1, 0.46, 0.150, 0.038, 0.10], [-0.026, 1.750, 0.080, -0.16, -1, 0.50, 0.158, 0.038, 0.10], [0.016, 1.750, 0.080, 0.24, -1, 0.50, 0.140, 0.036, 0.20], [0.056, 1.738, 0.070, 0.46, -1, 0.44, 0.150, 0.038, 0.16], [0.092, 1.708, 0.044, 0.34, -1, 0.26, 0.150, 0.036, 0.02]];
    F.forEach(([x, y, z, dx, dy, dz, l, w, c], i) => spike(s, [x, y, z], [dx, dy, dz], l, w, [c, 0, -0.42], { ...(i % 2 ? H2 : H), front: [x * 3, 0.1, 1], flat: 0.40 }));
    // side locks in front of the ears
    s.mirror(() => { spike(s, [-0.104, 1.672, 0.030], [-0.22, -1, 0.12], 0.200, 0.030, [0.16, 0, 0.10], { ...H, front: [-1, 0, 0.6] }); spike(s, [-0.112, 1.66, -0.005], [-0.42, -1, -0.10], 0.170, 0.034, [0.10, 0, -0.10], { ...H2, front: [-1, 0, 0] }); });
    // crown: big swept-back spikes
    const S = [[-0.010, 1.735, 0.050, 0.10, 1, 0.10, 0.150, 0.050, -0.8], [-0.052, 1.715, 0.030, -0.80, 1, 0.05, 0.185, 0.054, -0.7], [0.048, 1.715, 0.030, 0.75, 1, 0.05, 0.170, 0.054, -0.7], [-0.022, 1.725, -0.015, -0.30, 1, -0.55, 0.230, 0.062, -0.5], [0.040, 1.720, -0.020, 0.55, 1, -0.60, 0.215, 0.060, -0.5], [-0.078, 1.685, -0.010, -1, 0.42, -0.40, 0.190, 0.054, -0.4], [0.078, 1.685, -0.014, 1, 0.36, -0.45, 0.190, 0.054, -0.4],
      [-0.050, 1.685, -0.060, -0.6, 0.50, -1, 0.250, 0.066, -0.2], [0.010, 1.700, -0.070, 0.1, 0.62, -1, 0.275, 0.068, -0.2], [0.060, 1.680, -0.060, 0.75, 0.40, -1, 0.245, 0.064, -0.2], [-0.080, 1.635, -0.045, -0.9, -0.05, -0.8, 0.200, 0.056, -0.2], [0.080, 1.635, -0.045, 0.9, -0.05, -0.8, 0.200, 0.056, -0.2]];
    S.forEach(([x, y, z, dx, dy, dz, l, w, g], i) => spike(s, [x, y, z], [dx, dy, dz], l, w, [0, g * 0.35, -0.34], { ...(i % 3 === 1 ? H2 : H), front: [-dz * 0.2 + x, 1, 0.2], flat: 0.62 }));
    // back of the head
    const B = [[-0.050, 1.610, -0.080, -0.45, -0.50, -1, 0.200, 0.058], [0.004, 1.625, -0.095, 0, -0.30, -1, 0.225, 0.062], [0.050, 1.610, -0.080, 0.45, -0.50, -1, 0.200, 0.058], [-0.034, 1.575, -0.080, -0.2, -1, -0.62, 0.180, 0.050], [0.034, 1.575, -0.080, 0.2, -1, -0.62, 0.180, 0.050], [-0.078, 1.600, -0.050, -0.4, -1, -0.32, 0.175, 0.046], [0.078, 1.600, -0.050, 0.4, -1, -0.32, 0.175, 0.046]];
    B.forEach(([x, y, z, dx, dy, dz, l, w], i) => spike(s, [x, y, z], [dx, dy, dz], l, w, [0, 0.14, 0.18], { ...(i % 2 ? H2 : H), front: [x * 4, 0.2, -1], flat: 0.55 }));
  });

  // --- collar and scarf
  s.sheet((u, v, o) => { const a = lerp(0.75, TAU - 0.75, u) + Math.PI / 2, r = 0.072 + v * 0.026, back = 0.5 - 0.5 * Math.cos((u) * TAU); o.set(Math.cos(a) * r * 1.05, 1.375 + v * (0.062 + back * 0.022), -0.008 + Math.sin(a) * r); }, { color: C.coat2, w: 'chest', nu: 22, nv: 3, gu: 6, gv: 1, double: true, fill: 0.18, line: 0.8 });
  const SC = { color: C.scarf, fill: 0.24, line: 0.55 };
  s.at([0, 1.418, 0.004], [0.16, 0, 0.05], 1, () => s.sheet((u, v, o) => { const a = v * TAU, b = u * TAU, R = 0.073 + Math.sin(a * 3 + 1) * 0.004, r = 0.027 + Math.sin(a * 5) * 0.003; o.set(Math.cos(a) * (R + Math.cos(b) * r), Math.sin(b) * r * 1.05 + Math.sin(a * 2) * 0.004, Math.sin(a) * (R + Math.cos(b) * r)); }, { ...SC, w: [['chest', 0.5], ['neck', 0.5]], closed: true, nu: 12, nv: 30, gu: 4, gv: 0, flip: true }));
  for (const nm of ['scarfA', 'scarfB']) {
    const q = d[nm].pts, n = q.length - 1, chain = [['chest', [q[0][0], q[0][1] + 0.05, q[0][2] + 0.05]], ...q.slice(0, -1).map((pt, i) => [nm + i, pt])];
    s.loft(q.map((pt, i) => { const t = i / n, w = lerp(0.030, 0.056, Math.min(1, t * 1.6)) * (i === n ? 0.9 : 1); return [pt[0], pt[1], pt[2], w, 0.007]; }).concat([[q[n][0], q[n][1] - 0.004, q[n][2] - 0.003, 0.0005, 0.0005]]), { ...SC, w: { chain, k: 0.045 }, front: [0, 0.3, -1], nu: 10, gu: 4, gv: 1, sub: 3 });
  }
}

export const kaiSpec = {
  outline: 1.5,
  dangles: () => [
    { name: 'scarfA', parent: 'chest', pts: [[0.035, 1.405, -0.078], [0.05, 1.325, -0.125], [0.058, 1.235, -0.150], [0.064, 1.140, -0.165], [0.068, 1.045, -0.175], [0.07, 0.95, -0.182]], stiff: 5, damp: 2.4, grav: 5, wind: 1 },
    { name: 'scarfB', parent: 'chest', pts: [[-0.01, 1.405, -0.082], [-0.012, 1.330, -0.130], [-0.02, 1.250, -0.155], [-0.028, 1.165, -0.168], [-0.034, 1.08, -0.176]], stiff: 6, damp: 2.6, grav: 5, wind: 1 },
    { name: 'tailR', parent: 'hips', pts: [[-0.150, 0.955, -0.005], [-0.178, 0.84, -0.008], [-0.20, 0.69, -0.01]], stiff: 26, damp: 6, grav: 4, wind: 0.4 },
    { name: 'tailB', parent: 'hips', pts: [[0, 0.955, -0.112], [0, 0.84, -0.135], [0, 0.69, -0.152]], stiff: 26, damp: 6, grav: 4, wind: 0.4 },
    { name: 'tailL', parent: 'hips', pts: [[0.150, 0.955, -0.005], [0.178, 0.84, -0.008], [0.20, 0.69, -0.01]], stiff: 26, damp: 6, grav: 4, wind: 0.4 },
  ],
  sculpt: sculptKai,
};
let model = null;
export function kaiModel() { return (model ??= makeModel({ ...kaiSpec, face: faceTexture({ iris: '#2fd8ff', iris2: '#123c9a', brow: '#1a7fb0', lash: '#101a3a' }) })); }

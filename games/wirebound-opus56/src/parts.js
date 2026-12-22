// Reusable body parts for the cast. Everything is placed from the skeleton's joints, so the same
// parts fit a goblin and a colossus.
import * as THREE from 'three';
import { lerp, TAU, clamp } from './sculpt.js';
import { BASE } from './rig.js';
import { handFrame, fist, spike } from './hero.js';

export { fist, spike };
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Skeleton proportions from a few multipliers. */
export function build({ leg = 1, torso = 1, sh = 1, arm = 1, hip = 1, hand = 1, ankle = 1, bulk = 1, headZ = 0, lean = 0 } = {}) {
  const legU = BASE.legU * leg, legL = BASE.legL * leg, ankleY = BASE.ankleY * ankle, hipY = legU + legL + ankleY + 0.01;
  return { legU, legL, ankleY, hipY, spineY: hipY + 0.13 * torso, chestY: hipY + 0.28 * torso, neckY: hipY + 0.51 * torso, headY: hipY + 0.575 * torso, shY: hipY + 0.445 * torso, shW: BASE.shW * sh, hipW: BASE.hipW * hip, armU: BASE.armU * arm, armL: BASE.armL * arm, hand: BASE.hand * hand, bulk, headZ: 0.004 + headZ, neckZ: -0.005 + headZ * 0.6, foot: ankle };
}
export const mirrorK = (s, fn) => s.mirror((sd) => fn(sd < 0 ? 'R' : 'L'));

export function legs(s, k, o) {
  const { J } = k, r = o.r ?? 1, L = J.legR, N = J.shinR, F = J.footR;
  mirrorK(s, (K) => {
    const w = { chain: [['hips', [L[0], L[1] + 0.09, 0]], ['leg' + K, [L[0], L[1] + 0.01, 0]], ['shin' + K, N], ['foot' + K, F]], k: 0.05 };
    if (o.c) s.loft([[L[0] * 0.82, L[1] + 0.06, 0, 0.068 * r, 0.082 * r, 0.09 * r], [...mix(L, N, 0.02), 0.082 * r, 0.088 * r, 0.098 * r], [...mix(L, N, 0.35), 0.077 * r, 0.082 * r, 0.086 * r], [...mix(L, N, 0.8), 0.060 * r, 0.064 * r, 0.062 * r], [...mix(N, F, 0.05), 0.058 * r, 0.062 * r, 0.062 * r], [...mix(N, F, 0.32), 0.056 * r, 0.052 * r, 0.070 * r], [...mix(N, F, 0.75), 0.040 * r, 0.040 * r, 0.044 * r], [...mix(N, F, 1.02), 0.038 * r, 0.042 * r, 0.042 * r]], { nu: 12, gu: 4, gv: 1, sub: 2, ...o.legStyle, color: o.c, w });
    if (o.boot) boot(s, k, K, o);
    if (o.knee) s.ball([N[0], N[1], N[2] + 0.035 * r], [0.052 * r, 0.062 * r, 0.045 * r], { color: o.knee, w: 'shin' + K, nu: 10, nv: 6, gu: 4, gv: 2 });
    if (o.greave) s.loft([[...mix(N, F, 0.08), 0.066 * r, 0.074 * r, 0.070 * r], [...mix(N, F, 0.35), 0.066 * r, 0.066 * r, 0.080 * r], [...mix(N, F, 0.85), 0.050 * r, 0.056 * r, 0.054 * r]], { color: o.greave, w: 'shin' + K, nu: 12, gu: 4, gv: 1, sub: 2 });
    if (o.thigh) s.loft([[...mix(L, N, 0.12), 0.095 * r, 0.102 * r, 0.106 * r], [...mix(L, N, 0.4), 0.092 * r, 0.098 * r, 0.096 * r], [...mix(L, N, 0.68), 0.074 * r, 0.080 * r, 0.076 * r]], { color: o.thigh, w: 'leg' + K, nu: 12, gu: 4, gv: 1, sub: 2 });
  });
}
export function boot(s, k, K, o) {
  const F = k.J.footR, r = o.br ?? o.r ?? 1, x = F[0], y = F[1], c = o.boot, W = 'foot' + K;
  s.loft([[x, y * 0.56, -0.066 * r, 0.02 * r, y * 0.36, y * 0.3], [x, y * 0.62, -0.045 * r, 0.044 * r, y * 0.52, y * 0.5], [x, y * 0.66, 0.02 * r, 0.048 * r, y * 0.60, y * 0.58], [x - 0.003, y * 0.52, 0.09 * r, 0.053 * r, y * 0.44, y * 0.48], [x - 0.006, y * 0.42, 0.15 * r, 0.046 * r, y * 0.32, y * 0.38], [x - 0.008, y * 0.38, 0.182 * r, 0.018 * r, y * 0.14, y * 0.2]], { front: [0, 1, 0], color: c, w: W, nu: 12, gu: 4, gv: 1, sub: 2 });
  s.loft([[x, y * 1.05, -0.002, 0.050 * r, 0.056 * r, 0.056 * r], [x, y * 1.7, -0.004, 0.047 * r, 0.050 * r, 0.054 * r]], { color: c, w: { chain: [['shin' + K, k.J.shinR], [W, [F[0], y * 1.2, F[2]]]], k: 0.03 }, nu: 12, gu: 4, gv: 1, sub: 2 });
}
export function arms(s, k, o) {
  const { J, p } = k, r = o.r ?? 1, f = o.fr ?? r, A = J.armUR, E = J.armFR, W = J.handR;
  mirrorK(s, (K) => {
    const w = { chain: [['chest', [A[0] + 0.1, A[1] + 0.03, A[2]]], ['armU' + K, [A[0] + 0.01, A[1], A[2]]], ['armF' + K, E], ['hand' + K, W]], k: 0.045 };
    if (o.c) s.loft([[A[0] * 0.55, A[1] + 0.02, A[2], 0.045 * r, 0.052 * r], [...mix(A, E, 0.02), 0.064 * r, 0.064 * r], [...mix(A, E, 0.4), 0.056 * r, 0.057 * r], [...mix(A, E, 0.85), 0.046 * r, 0.048 * r], [...mix(E, W, 0.1), 0.047 * f, 0.050 * f], [...mix(E, W, 0.35), 0.049 * f, 0.051 * f], [...mix(E, W, 0.9), 0.034 * f, 0.038 * f], [...mix(E, W, 1.02), 0.033 * f, 0.038 * f]], { nu: 12, gu: 4, gv: 1, sub: 2, ...o.armStyle, color: o.c, w });
    if (o.brace) s.loft([[...mix(E, W, 0.18), 0.058 * f, 0.062 * f], [...mix(E, W, 0.45), 0.060 * f, 0.063 * f], [...mix(E, W, 0.92), 0.044 * f, 0.049 * f]], { color: o.brace, w: 'armF' + K, nu: 12, gu: 4, gv: 1, sub: 2 });
    if (o.upper) s.loft([[...mix(A, E, 0.16), 0.074 * r, 0.075 * r], [...mix(A, E, 0.45), 0.068 * r, 0.070 * r], [...mix(A, E, 0.74), 0.056 * r, 0.058 * r]], { color: o.upper, w: 'armU' + K, nu: 12, gu: 4, gv: 1, sub: 2 });
    if (o.pad) { const q = o.padR ?? 1; s.at([A[0] - 0.022 * q, A[1] + 0.012 * q, A[2]], [0, 0, 0.5], 1, () => s.lathe([[0.090 * q, -0.052 * q], [0.094 * q, 0], [0.074 * q, 0.046 * q], [0.035 * q, 0.070 * q], [0, 0.075 * q]], { color: o.pad, w: [['armU' + K, 0.65], ['chest', 0.35]], nu: 14, gu: 8, double: true })); if (o.pad2) s.at([A[0] - 0.036 * q, A[1] - 0.026 * q, A[2]], [0, 0, 0.72], 1, () => s.lathe([[0.084 * q, -0.052 * q], [0.088 * q, 0], [0.070 * q, 0.04 * q], [0.03 * q, 0.05 * q]], { color: o.pad2, w: [['armU' + K, 0.85], ['chest', 0.15]], nu: 14, gu: 8, double: true })); }
    if (o.padSpike) for (const a of [-0.6, 0, 0.6]) spike(s, [A[0] - 0.05, A[1] + 0.05, A[2] + a * 0.09], [-0.8, 1, a * 0.8], o.padSpike, 0.026, [0, 0, 0], { color: o.spikeC ?? o.pad, w: 'armU' + K });
  });
  if (o.hand) fist(s, k, { color: o.hand, fill: 0.18, line: 0, ...o.handStyle }, o.hr ?? f * 1.02);
}
/** o: c, w (width), d (depth), belly, waist, style */
export function torso(s, k, o) {
  const { J, p } = k, h = J.hips[1], T = (J.neck[1] - h) / 0.51, w = (o.w ?? 1), d = o.d ?? 1, wa = o.waist ?? 1, b = o.belly ?? 0, sw = p.shW / 0.168;
  s.loft([[0, h + 0.015 * T, -0.004, 0.136 * w * wa, (0.094 + b * 0.5) * d, 0.104 * d, 2.3], [0, h + 0.085 * T, 0, 0.130 * w * wa, (0.092 + b) * d, 0.098 * d, 2.3], [0, h + 0.16 * T, 0.004, 0.128 * w * wa, (0.092 + b) * d, 0.094 * d, 2.3], [0, h + 0.25 * T, 0.006, 0.146 * w, (0.104 + b * 0.6) * d, 0.10 * d, 2.4], [0, h + 0.34 * T, 0.004, 0.160 * sw, 0.114 * d, 0.108 * d, 2.5], [0, h + 0.425 * T, -0.002, 0.158 * sw, 0.102 * d, 0.106 * d, 2.5], [0, h + 0.485 * T, -0.008, 0.108 * sw, 0.076 * d, 0.082 * d, 2.2], [0, h + 0.52 * T, -0.01, 0.060, 0.055, 0.058]],
    { nu: 22, gu: 10, gv: 1, sub: 3, ...o.style, color: o.c, w: { chain: [['hips', J.hips], ['spine', J.spine], ['chest', J.chest]], k: 0.07 } });
  if (o.belt) s.loft([[0, h + 0.035 * T, -0.003, 0.142 * w * wa, (0.102 + b * 0.8) * d, 0.110 * d, 2.3], [0, h + 0.080 * T, -0.002, 0.139 * w * wa, (0.101 + b * 0.95) * d, 0.107 * d, 2.3]], { color: o.belt, w: 'hips', nu: 22, sub: 1, linear: true, gv: 1, gu: 0, fill: 0.18 });
  if (o.buckle) s.box([0, h + 0.058 * T, (0.106 + b * 0.9) * d], [0.055, 0.048, 0.02], { color: o.buckle, w: 'hips', fill: 0.4, glow: 0.3 });
  if (o.neck) s.loft([[...J.neck.slice(0, 1), J.neck[1] - 0.05, J.neck[2], 0.050 * (o.nr ?? 1)], [0, J.neck[1] + 0.02, J.neck[2], 0.045 * (o.nr ?? 1)], [0, J.head[1] + 0.03, J.head[2], 0.047 * (o.nr ?? 1)]], { color: o.neck, w: { chain: [['chest', J.chest], ['neck', J.neck], ['head', J.head]], k: 0.03 }, nu: 10, gu: 0, gv: 0, fill: 0.3 });
}
/** Chest plate over the torso. */
export function plateChest(s, k, o) {
  const { J, p } = k, h = J.hips[1], T = (J.neck[1] - h) / 0.51, sw = (p.shW / 0.168) * (o.w ?? 1), d = o.d ?? 1;
  s.loft([[0, h + 0.17 * T, 0.006, 0.132 * sw, 0.104 * d, 0.102 * d, 2.4], [0, h + 0.27 * T, 0.008, 0.158 * sw, 0.128 * d, 0.112 * d, 2.5], [0, h + 0.36 * T, 0.005, 0.172 * sw, 0.134 * d, 0.120 * d, 2.6], [0, h + 0.44 * T, -0.002, 0.160 * sw, 0.108 * d, 0.110 * d, 2.5], [0, h + 0.495 * T, -0.006, 0.092 * sw, 0.074 * d, 0.078 * d, 2.2]], { color: o.c, w: 'chest', nu: 22, gu: 6, gv: 1, sub: 3, fill: 0.13, ...o.style });
  if (o.gem) s.ball([0, h + 0.34 * T, 0.136 * d], [0.032, 0.040, 0.016], { color: o.gem, w: 'chest', glow: 0.9, gu: 0, gv: 0, nu: 10, nv: 6 });
}
/** Two glowing eyes. o: c, dx, w, h, slant, z, part of the head at y */
export function eyes(s, o) {
  s.mirror(() => s.at([-(o.dx ?? 0.04), o.y, o.z], [0, -(o.turn ?? 0.3), -(o.slant ?? 0.25)], 1, () => s.ball([0, 0, 0], [o.w ?? 0.026, o.h ?? 0.014, 0.012], { color: o.c, w: 'head', glow: o.glow ?? 1.5, gu: 0, gv: 0, nu: 10, nv: 6, outline: false })));
}

// ---------------------------------------------------------------- cloth: capes, robes, tabards
/** c: { name, parent, cols, segs, closed, f(u, v) -> [x, y, z], ...physics }. Use dangles(c) in the spec and cloth(s, c, style) in the sculpt. */
export const dangles = (c) => Array.from({ length: c.cols }, (_, i) => ({ name: c.name + String.fromCharCode(97 + i), parent: c.parent, pts: Array.from({ length: c.segs + 1 }, (_, j) => c.f(c.closed ? i / c.cols : i / (c.cols - 1), j / c.segs)), stiff: 8, damp: 3, grav: 6, wind: 0.8, ...c.phys }));
export function cloth(s, c, o = {}) {
  const w = (_, u, v) => {
    const x = c.closed ? u * c.cols : u * (c.cols - 1), i = Math.floor(x), f = x - i, a = i % c.cols, b = c.closed ? (i + 1) % c.cols : Math.min(c.cols - 1, i + 1), y = v * c.segs, j = Math.min(c.segs - 1, Math.floor(y)), q = y - j, out = [];
    const up = j > 0 && q < 0.35 ? 0.5 * (1 - q / 0.35) : 0, top = v < 0.02 ? 1 : 0;
    for (const [col, ww] of [[a, 1 - f], [b, f]]) if (ww > 0.01) { const n = c.name + String.fromCharCode(97 + col); if (top) out.push([c.parent, ww]); else { out.push([n + j, ww * (1 - up)]); if (up) out.push([n + (j - 1), ww * up]); } }
    return out;
  };
  const f = (u, v, out) => { const q = c.f(u, v); out.set(q[0], q[1], q[2]); };
  s.sheet(f, { nu: c.cols * 5, nv: c.segs * 3, gu: c.cols * 2, gv: c.segs * 2, double: true, closed: c.closed, flip: c.flip, ...o, w });
  if (o.hem) s.sheet((u, v, out) => { const q = c.f(u, 1), t = c.f(u, 0.94); out.set(lerp(q[0], t[0], v), lerp(q[1], t[1], v) - 0.003, lerp(q[2], t[2], v) + (c.closed ? 0 : -0.003)); }, { nu: c.cols * 5, nv: 1, double: true, closed: c.closed, flip: c.flip, color: o.hem, glow: 0.4, outline: false, w: (p, u) => w(p, u, 0.99) });
}
/** A cape hanging from the shoulders. */
export const cape = (k, o = {}) => { const { J, p } = k, W = p.shW * (o.w ?? 1.05), y0 = J.armUR[1] + 0.045, L = o.len ?? 0.8, z0 = -(o.z ?? 0.10); return { name: o.name ?? 'cape', parent: 'chest', cols: o.cols ?? 4, segs: o.segs ?? 4, f: (u, v) => { const a = (u - 0.5) * 2, fl = 1 + v * (o.flare ?? 0.45); return [-a * W * fl, y0 - v * L - (o.scallop ? Math.abs(Math.sin(u * Math.PI * o.scallop)) * -0.05 * v : 0), z0 - 0.05 * Math.cos(a * 1.4) - v * 0.13 + Math.sin(u * Math.PI * 6) * 0.014 * v]; }, phys: { stiff: 4.5, damp: 2.4, grav: 6, wind: 0.9, ...o.phys }, flip: true }; };
/** A robe or gown around the hips. */
export const robe = (k, o = {}) => { const { J } = k, y0 = J.hips[1] + (o.up ?? 0.06), y1 = o.y1 ?? 0.05, r0 = o.r0 ?? 0.135, r1 = o.r1 ?? 0.30, d = o.d ?? 0.8; return { name: o.name ?? 'robe', parent: 'hips', cols: o.cols ?? 6, segs: o.segs ?? 3, closed: true, f: (u, v) => { const a = u * TAU, r = lerp(r0, r1, Math.pow(v, o.pow ?? 0.8)) * (1 + Math.sin(a * (o.folds ?? 9)) * 0.045 * v); return [Math.cos(a) * r, lerp(y0, y1, v) + (o.zig ? Math.abs(Math.sin(a * o.zig)) * 0.07 * v : 0), Math.sin(a) * r * lerp(d, 1, v)]; }, phys: { stiff: 16, damp: 5, grav: 3, wind: 0.3, ...o.phys }, flip: true }; };
/** A hanging panel in front (z > 0) or behind. */
export const panel = (k, o) => { const { J } = k, y0 = J.hips[1] + (o.up ?? 0.05); return { name: o.name, parent: 'hips', cols: 2, segs: o.segs ?? 3, f: (u, v) => [-(u - 0.5) * (o.w ?? 0.16) * (1 + v * 0.25), y0 - v * o.len, o.z + Math.sign(o.z) * v * 0.03], phys: { stiff: 14, damp: 5, grav: 4, wind: 0.5 }, flip: o.z < 0 }; };
export function gear(s, c, R, th, n, o) { const P = []; for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * TAU, r = i % 4 < 2 ? R : R * 0.80; P.push([Math.cos(a) * r, Math.sin(a) * r]); } s.at(c, o.rot ?? [0, 0, 0], 1, () => { s.plate(P, th, { inset: R * 0.06, ...o }); s.at([0, 0, th * 0.5], [Math.PI / 2, 0, 0], 1, () => s.ring([0, 0, 0], R * 0.42, R * 0.08, { ...o, glow: 0.4, outline: false })); }); }
export { handFrame, mix, lerp, TAU, clamp };

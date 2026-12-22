// Motion: a pose is a flat list of numbers (hips, chest, head, hand and foot targets). Clips write
// poses, the Animator crossfades them, and apply() turns a pose into bones with two-bone IK, so
// planted feet stay planted and hands really hold the weapon.
import * as THREE from 'three';

const KEYS = ['hx', 'hy', 'hz', 'hp', 'hw', 'hr', 'cp', 'cw', 'cr', 'np', 'nw', 'nr', 'rx', 'ry', 'rz', 'rbx', 'rby', 'rbz', 'lx', 'ly', 'lz', 'lbx', 'lby', 'lbz', 'la', 'two', 'er', 'el',
  'frx', 'fry', 'frz', 'frp', 'frw', 'flx', 'fly', 'flz', 'flp', 'flw'];
export const I = Object.fromEntries(KEYS.map((k, i) => [k, i]));
const N = KEYS.length, PI = Math.PI, TAU = PI * 2, D2R = PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
const ss = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, outC = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3), outBack = (t) => { t = clamp(t, 0, 1) - 1; return 1 + 2.2 * t * t * t + 1.2 * t * t; };
export const newPose = () => new Float32Array(N);
const mk = (base, o) => { const p = base ? Float32Array.from(base) : newPose(); for (const k in o) { if (I[k] === undefined) throw new Error('pose key ' + k); p[I[k]] = o[k]; } return p; };
const mix = (out, a, b, t) => { for (let i = 0; i < N; i++) out[i] = a[i] + (b[i] - a[i]) * t; return out; };
const set = (out, a) => { out.set(a); return out; };

// ---------------------------------------------------------------- stances, one per way of holding a weapon
const NEUTRAL = mk(null, { hy: -0.02, rx: -0.42, ry: -0.86, rz: 0.10, rbx: -0.1, rby: -0.3, rbz: 1, lx: 0.42, ly: -0.86, lz: 0.10, lbz: 1, frw: -0.18, flw: 0.18 });
export const STANCE = {
  relax: NEUTRAL,
  blade: mk(NEUTRAL, { hy: -0.10, hz: 0.01, hp: 0.05, hw: -0.42, cp: 0.13, cw: -0.12, np: 0.02, rx: -0.46, ry: -0.56, rz: 0.36, rbx: 0.10, rby: 0.62, rbz: 0.78, lx: 0.26, ly: -0.40, lz: 0.52, er: 0.1, el: -0.1, frx: -0.07, frz: -0.30, frw: -0.95, frp: 0.10, flx: 0.0, flz: 0.32, flw: 0.02 }),
  rapier: mk(NEUTRAL, { hy: -0.09, hp: 0.02, hw: 0.55, cp: 0.02, cw: 0.2, rx: -0.22, ry: -0.34, rz: 0.66, rbx: 0.05, rby: 0.18, rbz: 1, lx: 0.44, ly: -0.10, lz: -0.55, el: 0.8, frz: 0.34, frw: 0.05, flz: -0.30, flw: 1.05 }),
  heavy: mk(NEUTRAL, { hy: -0.11, hp: 0.06, hw: -0.50, cp: 0.10, cw: -0.15, rx: -0.36, ry: -0.48, rz: 0.34, rbx: -0.12, rby: 0.80, rbz: -0.50, two: 1, frx: -0.10, frz: -0.32, frw: -0.9, flx: 0.03, flz: 0.32 }),
  pole: mk(NEUTRAL, { hy: -0.12, hp: 0.05, hw: -0.55, cp: 0.10, cw: -0.10, rx: -0.40, ry: -0.60, rz: 0.10, rbx: 0.16, rby: 0.30, rbz: 0.92, two: 1, frx: -0.08, frz: -0.34, frw: -0.95, flz: 0.34 }),
  staff: mk(NEUTRAL, { hy: -0.04, rx: -0.55, ry: -0.42, rz: 0.42, rbx: 0, rby: 1, rbz: 0.08, lx: 0.40, ly: -0.55, lz: 0.35, frz: -0.12, flz: 0.14, frw: -0.4 }),
  gun: mk(NEUTRAL, { hy: -0.08, hw: -0.35, cw: -0.1, cp: 0.06, rx: -0.24, ry: -0.42, rz: 0.50, rbx: 0.02, rby: 0.16, rbz: 1, two: 0.9, frz: -0.26, frw: -0.7, flz: 0.26 }),
  bow: mk(NEUTRAL, { hy: -0.05, hw: -0.75, cw: -0.2, rx: -0.20, ry: -0.40, rz: 0.32, rbz: 1, lx: 0.30, ly: -0.38, lz: 0.66, lbx: 0.1, lby: 1, lbz: 0.2, la: 1, frz: -0.24, frw: -1.0, flz: 0.24 }),
  shield: mk(NEUTRAL, { hy: -0.12, hp: 0.05, hw: -0.35, cp: 0.12, rx: -0.55, ry: -0.42, rz: 0.12, rbx: -0.10, rby: 0.80, rbz: 0.45, lx: 0.10, ly: -0.32, lz: 0.62, el: -0.3, frz: -0.28, frw: -0.85, flz: 0.30 }),
  fist: mk(NEUTRAL, { hy: -0.12, hp: 0.10, hw: -0.35, cp: 0.24, np: -0.05, rx: -0.44, ry: -0.42, rz: 0.46, rbx: 0.7, rby: 0.5, rbz: 0.2, lx: 0.44, ly: -0.36, lz: 0.58, frx: -0.10, frz: -0.24, frw: -0.7, flx: 0.10, flz: 0.26, flw: 0.15 }),
  brute: mk(NEUTRAL, { hy: -0.12, hp: 0.10, cp: 0.30, np: -0.12, rx: -0.72, ry: -0.70, rz: 0.30, rbx: 0.3, rby: 0.2, rbz: 0.9, lx: 0.72, ly: -0.70, lz: 0.30, frx: -0.16, frw: -0.4, flx: 0.16, flw: 0.4, frz: -0.10, flz: 0.12 }),
  float: mk(NEUTRAL, { hy: 0.10, hp: 0.10, cp: 0.05, rx: -0.55, ry: -0.35, rz: 0.40, rby: 0.9, rbz: 0.3, lx: 0.60, ly: -0.30, lz: 0.30, fry: 0.26, frz: -0.22, frp: 0.9, fly: 0.18, flz: -0.05, flp: 0.8 }),
  drag: mk(NEUTRAL, { hy: -0.14, hp: 0.12, hw: -0.45, cp: 0.26, cw: -0.2, np: -0.12, rx: -0.62, ry: -0.80, rz: -0.15, rbx: -0.25, rby: -0.25, rbz: -0.93, lx: 0.40, ly: -0.45, lz: 0.42, frz: -0.30, frw: -0.9, flz: 0.32 }),
};
/** How the arms carry each weapon class while running (hand R, blade, two-hand weight). */
const CARRY = {
  blade: { rx: -0.60, ry: -0.62, rz: -0.24, rbx: -0.22, rby: 0.10, rbz: -0.97, two: 0 }, rapier: { rx: -0.55, ry: -0.60, rz: 0.02, rbx: -0.25, rby: -0.35, rbz: -0.9, two: 0 },
  heavy: { rx: -0.34, ry: -0.32, rz: 0.36, rbx: -0.22, rby: 0.62, rbz: -0.75, two: 1 }, pole: { rx: -0.50, ry: -0.62, rz: -0.05, rbx: 0.10, rby: 0.22, rbz: 0.95, two: 0 },
  gun: { rx: -0.24, ry: -0.44, rz: 0.46, rbx: 0.05, rby: 0.25, rbz: 1, two: 0.9 }, shield: { rx: -0.58, ry: -0.45, rz: -0.02, rbx: -0.1, rby: 0.85, rbz: 0.1, two: 0 }, drag: { rx: -0.62, ry: -0.80, rz: -0.22, rbx: -0.25, rby: -0.22, rbz: -0.93, two: 0 },
  staff: { rx: -0.55, ry: -0.42, rz: 0.34, rbx: 0, rby: 1, rbz: 0.15, two: 0 },
};

// ---------------------------------------------------------------- gait
export const GAIT = {
  run: { cycle: 2.95, duty: 0.33, front: 0.40, kick: 0.50, knee: 0.30, lean: 0.20, bob: 0.045, sink: -0.075, arm: 0.62, hip: 0.24, width: -0.03 },
  jog: { cycle: 2.2, duty: 0.42, front: 0.40, kick: 0.34, knee: 0.20, lean: 0.14, bob: 0.035, sink: -0.06, arm: 0.45, hip: 0.18, width: -0.01 },
  walk: { cycle: 1.45, duty: 0.60, front: 0.45, kick: 0.16, knee: 0.08, lean: 0.06, bob: -0.018, sink: -0.045, arm: 0.30, hip: 0.14, width: 0 },
  stomp: { cycle: 1.75, duty: 0.62, front: 0.48, kick: 0.20, knee: 0.20, lean: 0.10, bob: -0.03, sink: -0.07, arm: 0.26, hip: 0.20, width: 0.05 },
};
const REF_LEG = 0.805; // strides scale with leg length
/** World units covered in one full cycle, for a given leg length. */
export const strideOf = (name, legLen) => (GAIT[name].cycle * legLen) / REF_LEG;
function foot(out, k, ph, g) {
  ph = ((ph % 1) + 1) % 1;
  const span = (g.cycle * g.duty) / REF_LEG, z0 = span * g.front, z1 = z0 - span; // planted foot travels exactly at ground speed
  let y = 0, z, p;
  if (ph < g.duty) {
    const t = ph / g.duty; z = lerp(z0, z1, t);
    p = t < 0.14 ? lerp(-0.30, 0, t / 0.14) : Math.pow(clamp((t - 0.55) / 0.45, 0, 1), 1.6) * 0.95;
  } else {
    const t = (ph - g.duty) / (1 - g.duty), e = ss(t) * 0.72 + t * 0.28;
    z = lerp(z1, z0, e) + Math.sin(t * PI) * 0.06 + Math.max(0, t - 0.7) * (1 - t) * 0.9;
    y = Math.pow(Math.sin(Math.pow(t, 0.72) * PI), 1.25) * lerp(g.kick, g.knee, t);
    p = t < 0.3 ? lerp(0.95, 1.15 * Math.min(1, g.kick * 2.4), t / 0.3) : lerp(1.15 * Math.min(1, g.kick * 2.4), -0.30, ss((t - 0.3) / 0.62));
  }
  const L = k === 'r' ? 1 : -1;
  out[I[`f${k}x`]] = -L * g.width; out[I[`f${k}y`]] = y; out[I[`f${k}z`]] = z; out[I[`f${k}p`]] = p; out[I[`f${k}w`]] = -L * 0.06;
}
/** phase: cycles walked so far. amt blends from a stand. */
export function gait(out, phase, name, carry) {
  const g = GAIT[name], a = phase * TAU, duty = g.duty;
  set(out, NEUTRAL);
  foot(out, 'r', phase, g); foot(out, 'l', phase + 0.5, g);
  const s = Math.cos(a - duty * PI * 0.4), mid = Math.cos(2 * (a - duty * PI)); // s: +1 right foot forward; mid: +1 in mid stance
  out[I.hy] = g.sink - mid * g.bob; out[I.hx] = -Math.cos(a - duty * PI) * 0.03; out[I.hz] = 0.02;
  out[I.hp] = g.lean * 0.7; out[I.hw] = s * g.hip; out[I.hr] = Math.cos(a - duty * PI) * 0.06;
  out[I.cp] = g.lean * 0.9 + mid * 0.03; out[I.cw] = -s * g.hip * 2.1; out[I.cr] = -Math.cos(a - duty * PI) * 0.05;
  out[I.np] = 0.02 - mid * 0.03; out[I.nw] = 0;
  // free arm pumps against the legs, elbow bent
  const A = g.arm, L = s; // right leg forward: left arm forward
  out[I.lx] = 0.44 - Math.max(0, L) * 0.20; out[I.ly] = -0.62 + Math.max(0, L) * 0.26 + Math.max(0, -L) * 0.06; out[I.lz] = 0.10 + L * A; out[I.el] = 0.1;
  const c = CARRY[carry];
  if (c) { for (const k in c) out[I[k]] = c[k]; out[I.rz] += -s * 0.10 * A * 2; out[I.ry] += mid * 0.02; out[I.rby] += s * 0.10; }
  else { out[I.rx] = -0.44 + Math.max(0, -L) * 0.20; out[I.ry] = -0.62 + Math.max(0, -L) * 0.26; out[I.rz] = 0.10 - L * A; out[I.rbx] = 0.3; out[I.rby] = 0.6; out[I.rbz] = 0.5; }
  return out;
}

// ---------------------------------------------------------------- swings
// A swing moves the hand on an arc in a plane given by two directions (deg angles from e1 toward e2).
const F = [0, 0, 1], UP = [0, 1, 0], RT = [-1, 0, 0];
const nrm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const LUNGE = { hy: -0.20, hz: 0.20, frz: -0.42, frw: -0.7, frp: 0.55, flz: 0.56, flw: 0 }, LUNGE_R = { hy: -0.18, hz: 0.18, flz: -0.40, flw: 0.7, flp: 0.6, frz: 0.54, frw: 0 }, WIDE = { hy: -0.17, hz: 0.04, frz: -0.34, frw: -0.8, flz: 0.38 };
export const SWINGS = {
  // name: e1, e2, a0 -> a1, r0 -> r1 (arm reach), off, body at the wind-up (b0) and at the end (b1)
  slashR: { e1: F, e2: nrm([-1, 0.42, 0]), a0: 128, a1: -78, r0: 0.72, r1: 0.92, off: [0.05, -0.22, 0.05], b0: { hw: -0.75, cw: -0.65, cp: 0.02, hy: -0.12, frz: -0.32, frw: -1, flz: 0.26 }, b1: { hw: 0.25, cw: 0.62, cp: 0.24, cr: 0.08, ...LUNGE } },
  slashL: { e1: F, e2: nrm([-1, -0.30, 0]), a0: -100, a1: 88, r0: 0.62, r1: 0.95, off: [0.0, -0.20, 0.06], b0: { hw: 0.32, cw: 0.72, cp: 0.20, ...WIDE }, b1: { hw: -0.45, cw: -0.70, cp: 0.14, ...LUNGE_R } },
  over: { e1: F, e2: nrm([-0.22, 1, 0]), a0: 150, a1: -52, r0: 0.80, r1: 0.95, off: [0.04, -0.12, 0.06], b0: { hw: -0.45, cw: -0.35, cp: -0.26, np: 0.18, hy: -0.03, flz: 0.18, fly: 0.10, frz: -0.26, frw: -0.9 }, b1: { hw: 0.10, cw: 0.30, cp: 0.52, np: -0.30, ...LUNGE } },
  rise: { e1: F, e2: nrm([-0.35, 1, 0]), a0: -128, a1: 96, r0: 0.86, r1: 0.96, off: [0.03, -0.18, 0.04], b0: { hw: -0.6, cw: -0.55, cp: 0.48, np: -0.3, hy: -0.32, hz: -0.02, frz: -0.34, frw: -1, flz: 0.32 }, b1: { hw: 0.22, cw: 0.35, cp: -0.24, np: -0.28, hy: 0.0, hz: 0.12, frz: -0.30, frp: 0.8, flz: 0.30 } },
  spin: { e1: F, e2: nrm([-1, 0.08, 0]), a0: 118, a1: -120, r0: 0.80, r1: 0.98, off: [0, -0.24, 0.03], spin: 1, b0: { hw: -0.8, cw: -0.75, cp: 0.10, hy: -0.20, ...{ frz: -0.3, frw: -1, flz: 0.3 } }, b1: { hw: 0.3, cw: 0.6, cp: 0.18, ...WIDE, hy: -0.22 } },
  slam: { e1: F, e2: nrm([-0.10, 1, 0]), a0: 158, a1: -58, r0: 0.72, r1: 0.92, off: [0.02, -0.12, 0.08], b0: { hw: -0.2, cw: -0.18, cp: -0.38, np: 0.25, hy: 0.0, frz: -0.24, frw: -0.7, flz: 0.24 }, b1: { hw: 0.05, cw: 0.12, cp: 0.74, np: -0.45, ...LUNGE, hy: -0.30 } },
  sweep: { e1: F, e2: nrm([-1, 0.14, 0]), a0: 122, a1: -92, r0: 0.62, r1: 0.80, off: [0.04, -0.28, 0.06], b0: { hw: -0.85, cw: -0.75, cp: 0.10, hy: -0.16, frz: -0.34, frw: -1.1, flz: 0.30 }, b1: { hw: 0.40, cw: 0.72, cp: 0.22, ...LUNGE } },
  sweepB: { e1: F, e2: nrm([-1, -0.18, 0]), a0: -112, a1: 98, r0: 0.62, r1: 0.80, off: [0.0, -0.26, 0.06], b0: { hw: 0.45, cw: 0.75, cp: 0.16, ...WIDE }, b1: { hw: -0.55, cw: -0.65, cp: 0.12, ...LUNGE_R } },
  clawR: { e1: F, e2: nrm([-1, 0.75, 0]), a0: 118, a1: -60, r0: 0.80, r1: 0.95, off: [0, -0.14, 0.04], b0: { hw: -0.5, cw: -0.7, cp: 0.05, frz: -0.28, frw: -0.8, flz: 0.24, hy: -0.10, lx: 0.5, lz: 0.5, ly: -0.3 }, b1: { hw: 0.3, cw: 0.7, cp: 0.42, ...LUNGE, lx: 0.6, lz: -0.3, ly: -0.5 } },
  thrust: { line: 1, from: [-0.50, -0.34, -0.30], to: [-0.02, -0.16, 1.0], dir0: [0.10, 0.08, 1], dir1: [0.04, 0.02, 1], b0: { hw: -0.85, cw: -0.55, cp: 0.05, hy: -0.18, hz: -0.08, frz: -0.38, frw: -1.1, flz: 0.26 }, b1: { hw: 0.10, cw: 0.55, cp: 0.24, ...LUNGE, hz: 0.28, hy: -0.22 } },
  thrustR: { line: 1, from: [-0.40, -0.28, 0.10], to: [-0.10, -0.12, 1.02], dir0: [0.05, 0.16, 1], dir1: [0.02, 0.0, 1], b0: { hw: 0.6, cw: 0.15, cp: -0.02, hy: -0.12, frz: 0.22, frw: 0, flz: -0.34, flw: 1.1 }, b1: { hw: 0.75, cw: 0.45, cp: 0.12, hy: -0.27, hz: 0.18, frz: 0.62, frw: 0, flz: -0.52, flw: 1.2, flp: 0.2, lx: 0.55, ly: -0.25, lz: -0.75 } },
  jab: { line: 1, from: [-0.40, -0.30, 0.05], to: [-0.08, -0.08, 0.98], dir0: [0.7, 0.6, 0.2], dir1: [0.9, 0.35, 0.1], b0: { hw: -0.6, cw: -0.45, cp: 0.12, frz: -0.26, frw: -0.8, flz: 0.24, hy: -0.12, lx: 0.3, ly: -0.25, lz: 0.6 }, b1: { hw: 0.15, cw: 0.60, cp: 0.24, ...LUNGE, lx: 0.45, ly: -0.35, lz: 0.05 } },
  cast: { line: 1, from: [-0.50, -0.10, 0.10], to: [-0.30, 0.02, 0.80], dir0: [0, 1, -0.35], dir1: [0, 0.75, 0.75], b0: { hw: -0.3, cw: -0.3, cp: -0.16, np: -0.1, hy: 0, frz: -0.2, flz: 0.16 }, b1: { hw: 0.1, cw: 0.2, cp: 0.20, hy: -0.10, frz: -0.26, flz: 0.32, lx: 0.55, ly: -0.2, lz: 0.4 } },
  shoot: { line: 1, from: [-0.18, -0.18, 0.56], to: [-0.18, -0.10, 0.48], dir0: [0.02, 0.0, 1], dir1: [0.02, 0.12, 1], b0: { hw: -0.5, cw: -0.1, cp: 0.10, hy: -0.12, frz: -0.32, frw: -0.9, flz: 0.32 }, b1: { hw: -0.5, cw: -0.18, cp: -0.02, hy: -0.12, frz: -0.32, frw: -0.9, flz: 0.32 } },
  bow: { line: 1, from: [-0.30, 0.02, -0.02], to: [-0.45, 0.10, -0.30], dir0: [0, 0, 1], dir1: [0, 0.4, 1], b0: { hw: -1.0, cw: -0.30, cp: -0.02, lx: 0.12, ly: 0.04, lz: 0.98, lbx: 0.05, lby: 1, lbz: 0.0, la: 1, frz: -0.28, frw: -1.3, flz: 0.28 }, b1: { hw: -1.0, cw: -0.42, cp: -0.04, lx: 0.12, ly: 0.04, lz: 0.98, lby: 1, la: 1, frz: -0.28, frw: -1.3, flz: 0.28 } },
  bash: { line: 1, from: [-0.55, -0.40, 0.0], to: [-0.60, -0.45, -0.20], dir0: [-0.1, 0.9, 0.2], dir1: [-0.1, 0.9, -0.2], b0: { hw: -0.4, cw: -0.45, cp: 0.10, hy: -0.18, lx: 0.20, ly: -0.30, lz: 0.35, frz: -0.32, frw: -0.9, flz: 0.26 }, b1: { hw: -0.15, cw: -0.35, cp: 0.34, ...LUNGE, lx: 0.02, ly: -0.16, lz: 0.98 } },
  stomp: { line: 1, from: [-0.80, 0.10, 0.10], to: [-0.80, -0.55, 0.35], dir0: [0, 1, 0.2], dir1: [0, 0.4, 0.8], b0: { cp: -0.15, hy: 0.02, lx: 0.80, ly: 0.10, lz: 0.10, fry: 0.42, frz: 0.25, frp: 0.1, flz: -0.05 }, b1: { cp: 0.45, hy: -0.24, lx: 0.80, ly: -0.55, lz: 0.35, frz: 0.32, frx: -0.1, flz: -0.25 } },
  roar: { line: 1, from: [-0.45, -0.55, 0.45], to: [-0.95, 0.15, 0.10], dir0: [0.2, 0.6, 0.6], dir1: [-0.5, 0.9, 0.1], b0: { cp: 0.40, np: 0.25, hy: -0.20, lx: 0.45, ly: -0.55, lz: 0.45, frx: -0.1, flx: 0.1 }, b1: { cp: -0.32, np: -0.40, hy: -0.06, lx: 0.95, ly: 0.15, lz: 0.10, frx: -0.16, flx: 0.16, two: 0 } },
  raise: { line: 1, from: [-0.40, -0.30, 0.45], to: [-0.45, 0.62, 0.30], dir0: [0, 0.9, 0.3], dir1: [0, 1, 0.05], b0: { cp: 0.18, hy: -0.12, frz: -0.2, flz: 0.2, two: 0 }, b1: { cp: -0.20, np: -0.35, hy: 0, frz: -0.2, flz: 0.2, two: 0, lx: 0.65, ly: -0.2, lz: 0.35 } },
};
const V = [0, 0, 0];
function arc(out, sw, u, two) { // u: 0 at the start of the strike, 1 at the end
  if (sw.line) {
    for (let i = 0; i < 3; i++) { out[I.rx + i] = lerp(sw.from[i], sw.to[i], u); out[I.rbx + i] = lerp(sw.dir0[i], sw.dir1[i], u); }
    return out;
  }
  const a = lerp(sw.a0, sw.a1, u) * D2R, sg = Math.sign(sw.a1 - sw.a0), r = lerp(sw.r0, sw.r1, Math.sin(Math.min(1, u * 1.3) * PI / 2)) * (two ? 0.86 : 1);
  const lag = lerp(82, -34, ss(u * 1.15)) * D2R, b = a - sg * lag;
  for (let i = 0; i < 3; i++) { out[I.rx + i] = sw.off[i] + (Math.cos(a) * sw.e1[i] + Math.sin(a) * sw.e2[i]) * r; out[I.rbx + i] = Math.cos(b) * sw.e1[i] + Math.sin(b) * sw.e2[i]; }
  return out;
}
const _A = newPose(), _B = newPose(), _C = newPose();
/** mv: { anim, wind, hit, rec } in seconds; t: time since the attack began; base: the stance to leave and return to. */
export function attack(out, mv, t, base, air = 0) {
  const sw = SWINGS[mv.anim], two = base[I.two] > 0.5;
  set(_A, base); for (const k in sw.b0) _A[I[k]] = sw.b0[k]; arc(_A, sw, 0, two);
  set(_B, base); for (const k in sw.b1) _B[I[k]] = sw.b1[k]; arc(_B, sw, 1, two);
  if (t < mv.wind) {
    const w = mv.wind > 0.3 ? outBack(t / (mv.wind * 0.72)) : outC(t / mv.wind); mix(out, base, _A, w);
    if (mv.wind > 0.3) { const q = Math.sin(t * 46) * 0.012 * clamp(t / mv.wind, 0, 1); out[I.rx] += q; out[I.cp] -= clamp((t / mv.wind - 0.72) / 0.28, 0, 1) * 0.06; }
  } else if (t < mv.wind + mv.hit) {
    const u = (t - mv.wind) / mv.hit, e = 1 - Math.pow(1 - u, 2.2); mix(out, _A, _B, ss(e * 1.05)); arc(out, sw, e, two); if (sw.spin) out[I.hw] += -TAU * ss(u) * sw.spin;
  } else {
    const u = (t - mv.wind - mv.hit) / Math.max(0.05, mv.rec), over = Math.sin(clamp(u * 3, 0, 1) * PI) * 0.05; set(_C, _B); _C[I.cw] *= 1 + over; _C[I.hy] -= over * 0.4;
    mix(out, _C, base, ss((u - 0.30) / 0.70));
    if (sw.spin) out[I.hw] += -TAU * sw.spin; // finish the full turn
  }
  if (air) { out[I.fry] += 0.26 * air; out[I.fly] += 0.40 * air; out[I.frp] += 0.6 * air; out[I.flp] += 0.4 * air; out[I.frz] -= 0.10 * air; out[I.flz] -= 0.12 * air; }
  return out;
}

// ---------------------------------------------------------------- everything else
const JUMP_UP = { hy: 0.02, cp: 0.10, np: -0.12, frz: -0.32, fry: 0.12, frp: 1.0, flz: 0.26, fly: 0.44, flp: 0.35, lx: 0.55, ly: -0.10, lz: 0.40 }, JUMP_DN = { hy: 0.0, cp: 0.16, np: 0.14, frz: -0.24, fry: 0.24, frp: 0.7, flz: 0.18, fly: 0.12, flp: 0.25, lx: 0.75, ly: 0.05, lz: 0.05 };
const HURT = { hy: -0.12, hz: -0.10, hp: -0.10, cp: -0.30, cw: -0.30, np: -0.20, nr: 0.15, rx: -0.62, ry: -0.35, rz: 0.30, lx: 0.62, ly: -0.25, lz: 0.35, frz: -0.36, frw: -0.7, flz: 0.18 }, HURT2 = { hy: -0.18, hz: -0.04, hp: 0.25, cp: 0.50, np: 0.30, nr: -0.10, rx: -0.45, ry: -0.60, rz: 0.36, lx: 0.20, ly: -0.55, lz: 0.42, frz: -0.30, frw: -0.7, flz: 0.20 };
const FLY = { hy: 0.0, hp: -0.95, cp: 0.22, np: 0.30, rx: -0.75, ry: 0.10, rz: 0.55, rbx: -0.6, rby: 0.5, rbz: 0.5, lx: 0.75, ly: 0.15, lz: 0.55, fry: 0.40, frz: 0.52, frp: -0.4, fly: 0.62, flz: 0.46, flp: -0.2, two: 0, la: 0 };
const LIE = { hy: -1.0, hz: 0.10, hp: -1.52, cp: -0.03, np: 0.10, rx: -0.95, ry: -0.02, rz: 0.15, rbx: -1, rby: 0.05, rbz: 0.3, lx: 0.85, ly: -0.02, lz: -0.35, frx: -0.10, fry: 0.02, frz: 1.02, frp: -1.2, frw: -0.5, flx: 0.10, fly: 0.02, flz: 0.92, flp: -1.1, flw: 0.5, two: 0, la: 0 };
const KNEEL = { hy: -0.50, hz: -0.05, hp: 0.15, cp: 0.42, np: 0.10, rx: -0.45, ry: -0.70, rz: 0.45, rbx: -0.3, rby: -0.1, rbz: 0.9, lx: 0.40, ly: -0.80, lz: 0.35, frz: -0.46, frp: 1.15, frw: -0.2, flz: 0.28, flw: 0.1, two: 0 };
const DASH = { hy: -0.26, hz: 0.14, hp: 0.42, cp: 0.34, np: -0.52, hw: -0.35, rx: -0.62, ry: -0.42, rz: -0.62, rbx: -0.2, rby: 0.18, rbz: -0.96, lx: 0.50, ly: -0.30, lz: -0.50, frz: -0.70, fry: 0.12, frp: 1.15, flz: 0.36, fly: 0.03, flp: 0.1, two: 0 };
const DIVE = { hy: 0.05, hp: 0.35, cp: 0.42, np: -0.25, rx: -0.10, ry: -0.42, rz: 0.55, rbx: 0.02, rby: -0.94, rbz: 0.34, lx: 0.14, ly: -0.20, lz: 0.50, fry: 0.62, frz: -0.36, frp: 1.2, fly: 0.46, flz: -0.10, flp: 1.0 };
const CHEER = { hy: -0.03, hw: 0.1, cp: -0.12, np: -0.12, rx: -0.42, ry: 0.78, rz: 0.18, rbx: -0.1, rby: 1, rbz: 0.05, lx: 0.42, ly: -0.62, lz: -0.02, el: 0.9, frx: -0.05, frz: -0.08, frw: -0.5, flx: 0.05, flz: 0.1, flw: 0.3, two: 0 };
const BLOCK = { hy: -0.20, hp: 0.05, cp: 0.22, np: 0.12, rx: -0.12, ry: -0.18, rz: 0.52, rbx: 0.80, rby: 0.55, rbz: 0.05, lx: 0.12, ly: -0.10, lz: 0.66, frz: -0.34, frw: -0.9, flz: 0.32 };
const TELE = { hy: 0.05, cp: -0.1, np: -0.1, rx: -0.7, ry: -0.3, rz: 0.3, lx: 0.7, ly: -0.3, lz: 0.3, fry: 0.1, fly: 0.1, frp: 0.8, flp: 0.8 };
const over = (out, base, o) => { set(out, base); for (const k in o) out[I[k]] = o[k]; return out; };

/** a: { clip, t, vy, phase, gait, mv, speed... }. Writes the pose for this moment. */
export function clip(out, a, st) {
  const base = STANCE[st] ?? NEUTRAL, t = a.t;
  switch (a.clip) {
    case 'move': gait(out, a.phase, a.gait ?? 'run', st); break;
    case 'fly': set(out, base); { const l = clamp(a.speed ?? 0, 0, 1); out[I.hp] += l * 0.35; out[I.cp] += l * 0.15; out[I.np] -= l * 0.4; out[I.hy] += Math.sin(a.time * 2.6) * 0.05; out[I.frz] -= l * 0.25; out[I.flz] -= l * 0.2; out[I.lz] -= Math.sin(a.time * 2.6 + 1) * 0.05; } break;
    case 'attack': case 'air': attack(out, a.mv, t, base, a.clip === 'air' ? 1 : a.float ? 0.5 : 0); if (st === 'float') { out[I.hy] += 0.12; out[I.fry] = Math.max(out[I.fry], 0.2); out[I.fly] = Math.max(out[I.fly], 0.14); out[I.frp] = out[I.flp] = 0.8; } break;
    case 'jump': over(_A, base, JUMP_UP); over(_B, base, JUMP_DN); mix(out, _A, _B, ss(0.5 - (a.vy ?? 0) * 0.12)); break;
    case 'land': over(_A, base, { hy: -0.30, cp: 0.34, np: -0.1, ly: -0.6 }); mix(out, _A, base, ss(t / 0.18)); break;
    case 'dash': over(out, base, DASH); { const k = Math.sin(clamp(t / 0.3, 0, 1) * PI); out[I.fly] = 0.03 + 0.12 * k; out[I.flz] = 0.36 + 0.2 * k; } break;
    case 'dive': over(out, base, DIVE); break;
    case 'hurt': over(_A, base, a.alt ? HURT2 : HURT); mix(out, base, _A, outBack(t / 0.09) * (1 - ss((t - 0.16) / 0.26) * 0.75)); break;
    case 'knock': over(out, base, FLY); out[I.hp] -= clamp(t * 1.6, 0, 0.5); break;
    case 'juggle': over(out, base, FLY); out[I.hp] = -0.7 - Math.sin(t * 6) * 0.35; out[I.hr] = Math.sin(t * 5) * 0.3; out[I.rz] += Math.sin(t * 9) * 0.2; out[I.lz] -= Math.sin(t * 8) * 0.2; break;
    case 'down': over(out, base, LIE); { const b = Math.max(0, Math.sin(clamp(t / 0.22, 0, 1) * PI)) * 0.14; out[I.hy] += b; out[I.fry] += b * 1.3; out[I.fly] += b; } break;
    case 'getup': over(_A, base, LIE); over(_B, base, KNEEL); { const u = t / (a.dur ?? 0.45); if (u < 0.55) mix(out, _A, _B, ss(u / 0.55)); else mix(out, _B, base, ss((u - 0.55) / 0.45)); } break;
    case 'stun': over(out, base, HURT2); out[I.hx] += Math.sin(t * 3.4) * 0.05; out[I.cr] += Math.sin(t * 3.4) * 0.16; out[I.nw] += Math.sin(t * 3.4 + 0.6) * 0.3; out[I.nr] += Math.cos(t * 3.4) * 0.15; break;
    case 'kneel': over(out, base, KNEEL); out[I.cp] += Math.sin(t * 5) * 0.05; break;
    case 'block': over(out, base, st === 'shield' ? { hy: -0.24, cp: 0.26, lx: 0.02, ly: -0.12, lz: 0.66, frz: -0.36, frw: -0.9, flz: 0.32 } : BLOCK); break;
    case 'cheer': over(_A, base, CHEER); mix(out, base, _A, outBack(t / 0.35)); out[I.ry] += Math.sin(t * 4) * 0.02; break;
    case 'tele': over(out, base, TELE); break;
    case 'die': over(_A, base, HURT); over(_B, base, KNEEL); if (t < 0.25) mix(out, base, _A, outC(t / 0.25)); else if (t < 0.8) mix(out, _A, _B, ss((t - 0.25) / 0.45)); else { over(_A, base, LIE); mix(out, _B, _A, ss((t - 0.8) / 0.4)); } break;
    default: { // idle: breathing, weight shift, small looks around
      set(out, base); const b = Math.sin(a.time * 2.1), w = Math.sin(a.time * 1.05);
      out[I.hy] -= 0.012 + b * 0.012; out[I.cp] += b * 0.022; out[I.ry] += b * 0.018; out[I.ly] += b * 0.022; out[I.hx] += w * 0.014; out[I.cr] += w * 0.018; out[I.np] -= b * 0.012; out[I.nw] += Math.sin(a.time * 0.7) * 0.05;
      if (st === 'float') out[I.hy] += Math.sin(a.time * 2.6) * 0.05;
    }
  }
  return out;
}

// ---------------------------------------------------------------- applying a pose
const v = () => new THREE.Vector3(), q = () => new THREE.Quaternion();
const _e = new THREE.Euler(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _x = v(), _y = v(), _z = v(), _q = q(), _q2 = q(), ID = q();
const eul = (out, p, y, r) => out.setFromEuler(_e.set(p, y, r, 'YXZ'));
/** Rotation taking the frame (d0, side0) to (d1, side1); each pair is made orthogonal first. */
function basisQ(out, d0, s0, d1, s1) {
  _x.copy(d0).normalize(); _y.copy(s0).addScaledVector(_x, -s0.dot(_x)).normalize(); _z.crossVectors(_x, _y); _m.makeBasis(_x, _y, _z).transpose();
  _x.copy(d1).normalize(); _y.copy(s1).addScaledVector(_x, -s1.dot(_x)); if (_y.lengthSq() < 1e-8) _y.set(_x.y, -_x.x, 0.01).addScaledVector(_x, -_x.x * _x.y + _x.y * _x.x); _y.normalize(); _z.crossVectors(_x, _y); _m2.makeBasis(_x, _y, _z);
  return out.setFromRotationMatrix(_m2.multiply(_m));
}
const _d = v(), _n = v(), _pp = v(), _mid = v(), _d1 = v(), _d2 = v();
/** Two-bone IK. Returns the actual end position in T. */
function ik(S, T, l1, l2, pole, d0, d0b, n0, q1, q2) {
  _d.subVectors(T, S); let L = _d.length(); const mx = (l1 + l2) * 0.9985, mn = Math.abs(l1 - l2) * 1.02 + 0.02;
  if (L < 1e-5) { _d.set(0, -1, 0); L = 1e-5; } else _d.divideScalar(L);
  if (L > mx) L = mx; if (L < mn) L = mn; T.copy(S).addScaledVector(_d, L);
  _pp.copy(pole).addScaledVector(_d, -pole.dot(_d)); if (_pp.lengthSq() < 1e-7) _pp.set(0, 0, 1).addScaledVector(_d, -_d.z); _pp.normalize();
  const c = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), s = Math.sqrt(1 - c * c);
  _mid.copy(S).addScaledVector(_d, l1 * c).addScaledVector(_pp, l1 * s);
  _d1.subVectors(_mid, S).normalize(); _d2.subVectors(T, _mid).normalize(); _n.crossVectors(_d, _pp).normalize();
  basisQ(q1, d0, n0, _d1, _n); basisQ(q2, d0b, n0, _d2, _n);
}

export class Animator {
  constructor(actor, stance = 'relax') {
    this.a = actor; this.stance = stance; this.cur = Float32Array.from(STANCE[stance] ?? NEUTRAL); this.from = newPose(); this.next = newPose(); this.fade = 1; this.fadeT = 0.1; this.key = '';
    const m = actor.model, p = m.p; this.LL = p.legU + p.legL; this.AL = p.armU + p.armL; this.scale = 1; this.gripLen = 0.22;
    const J = m.J, dir = (a, b) => v().subVectors(new THREE.Vector3(...J[b]), new THREE.Vector3(...J[a]));
    this.bind = { arm: {}, leg: {} };
    for (const k of ['R', 'L']) {
      const d = dir('armU' + k, 'armF' + k).normalize(); this.bind.arm[k] = { d, n: v().crossVectors(d, new THREE.Vector3(0, 0, -1)).normalize() };
      const a = dir('leg' + k, 'shin' + k), b = dir('shin' + k, 'foot' + k); this.bind.leg[k] = { l1: a.length(), l2: b.length(), d1: a.normalize(), d2: b.normalize(), n: v().crossVectors(a, new THREE.Vector3(0, 0, 1)).normalize() };
    }
    this.Q = {}; this.P = {}; for (const n of m.names) { this.Q[n] = q(); this.P[n] = v(); }
    this.grip = { R: v(), L: v() }; this.tip = v(); this.base = v();
    this.chains = m.dangles.map((d) => ({ d, rest: d.pts.slice(1).map((p2, i) => new THREE.Vector3(p2[0] - d.pts[i][0], p2[1] - d.pts[i][1], p2[2] - d.pts[i][2])), p: d.pts.slice(1).map(() => v()), o: d.pts.slice(1).map(() => v()), off: new THREE.Vector3(...d.pts[0]).sub(new THREE.Vector3(...m.at[d.parent])), fresh: true, seed: Math.random() * 10 }));
  }
  /** key changes start a crossfade. info: see clip(). */
  play(key, info, fade, dt) {
    if (key !== this.key) { this.key = key; this.from.set(this.cur); this.fade = 0; this.fadeT = Math.max(0.001, fade); }
    this.fade = Math.min(1, this.fade + dt / this.fadeT);
    clip(this.next, info, this.stance);
    mix(this.cur, this.from, this.next, this.fade >= 1 ? 1 : ss(this.fade));
    return this;
  }
  /** Writes bones. dt drives cloth; look: extra head yaw. */
  apply(dt, look = 0, wind = 0) {
    const c = this.cur, { p, J, at, parent } = this.a.model, { Q, P, LL, AL } = this, B = this.a.b;
    P.hips.set(J.hips[0] + c[I.hx] * LL, J.hips[1] + c[I.hy] * LL, J.hips[2] + c[I.hz] * LL); eul(Q.hips, c[I.hp], c[I.hw], c[I.hr]);
    // feet first: the foot pivots on the ball (heel up) or the heel (toe up), so it never sinks
    const ank = this._ank ??= { R: v(), L: v() };
    for (const [K, k] of [['R', 'r'], ['L', 'l']]) {
      const i = I[`f${k}x`], pit = c[i + 3], yaw = c[i + 4], piv = (pit > 0 ? 0.115 : -0.055) * (p.foot ?? 1);
      eul(Q['foot' + K], pit, yaw, 0);
      _x.set(0, p.ankleY, -piv).applyQuaternion(Q['foot' + K]); _y.set(0, 0, piv).applyQuaternion(eul(_q, 0, yaw, 0));
      ank[K].set(J['foot' + K][0] + c[i] * LL + _x.x + _y.x, c[i + 1] * LL + _x.y, J['foot' + K][2] + c[i + 2] * LL + _x.z + _y.z);
    }
    for (let n = 0; n < 3; n++) for (const K of ['R', 'L']) { // drop the pelvis until planted feet can reach
      const bl = this.bind.leg[K]; if (c[I[K === 'R' ? 'fry' : 'fly']] > 0.06) continue;
      this._off(_x, 'leg' + K, 'hips'); const d = _x.distanceTo(ank[K]), mx = (bl.l1 + bl.l2) * 0.997; if (d > mx) P.hips.y -= (d - mx) * 1.15;
    }
    eul(_q, c[I.cp] * 0.45, c[I.cw] * 0.45, c[I.cr] * 0.45); Q.spine.multiplyQuaternions(Q.hips, _q); this._off(P.spine, 'spine', 'hips');
    eul(_q, c[I.cp] * 0.55, c[I.cw] * 0.55, c[I.cr] * 0.55); Q.chest.multiplyQuaternions(Q.spine, _q); this._off(P.chest, 'chest', 'spine');
    eul(Q.head, c[I.np], c[I.nw] + look, c[I.nr]).multiply(_q2.slerpQuaternions(ID, Q.chest, 0.22)); Q.neck.slerpQuaternions(Q.chest, Q.head, 0.5);
    this._off(P.neck, 'neck', 'chest'); this._off(P.head, 'head', 'neck');
    // legs
    for (const K of ['R', 'L']) {
      const bl = this.bind.leg[K], sd = K === 'R' ? -1 : 1, yaw = c[I[K === 'R' ? 'frw' : 'flw']]; this._off(P['leg' + K], 'leg' + K, 'hips');
      const pole = this._pole ??= v(); pole.set(Math.sin(yaw * 0.75) + sd * 0.10, 0.12, Math.cos(yaw * 0.75));
      P['foot' + K].copy(ank[K]); ik(P['leg' + K], P['foot' + K], bl.l1, bl.l2, pole, bl.d1, bl.d2, bl.n, Q['leg' + K], Q['shin' + K]); P['shin' + K].copy(_mid);
    }
    // arms: hand targets are measured from the middle of the shoulders
    const mid = this._mid ??= v(); mid.set(0, p.shY - p.chestY, p.shZ).applyQuaternion(Q.chest).add(P.chest);
    const blade = this._bl ??= v(); blade.set(c[I.rbx], c[I.rby], c[I.rbz]).normalize();
    this.grip.R.set(c[I.rx], c[I.ry], c[I.rz]).multiplyScalar(AL).add(mid);
    this._arm('R', this.grip.R, blade, c[I.er], 1);
    this.grip.L.set(c[I.lx], c[I.ly], c[I.lz]).multiplyScalar(AL).add(mid);
    const two = clamp(c[I.two], 0, 1), lb = this._lb ??= v();
    if (two > 0.01) { _x.copy(this.grip.R).addScaledVector(blade, this.gripLen); this.grip.L.lerp(_x, two); }
    lb.set(c[I.lbx], c[I.lby], c[I.lbz]); if (two > 0.5) lb.copy(blade); lb.normalize();
    this._arm('L', this.grip.L, lb, c[I.el], Math.max(two, c[I.la]));
    // write local rotations
    B.hips.position.copy(P.hips); B.hips.quaternion.copy(Q.hips);
    for (const n of BODY) B[n].quaternion.copy(_q.copy(Q[parent[n]]).invert().multiply(Q[n]));
    if (this.a.shieldPivot) this.a.shieldPivot.quaternion.copy(_q.copy(Q.handL).invert().multiply(_q2.slerpQuaternions(ID, Q.chest, 0.5)));
    if (this.chains.length) this._cloth(dt, wind, at, B);
  }
  _off(out, n, pn) { const a = this.a.model.at[n], b = this.a.model.at[pn]; return out.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]).applyQuaternion(this.Q[pn]).add(this.P[pn]); }
  _arm(K, grip, blade, flare, aim) {
    const { p } = this.a.model, { Q, P } = this, b = this.bind.arm[K], sd = K === 'R' ? -1 : 1, U = 'armU' + K, FA = 'armF' + K, H = 'hand' + K;
    this._off(P[U], U, 'chest');
    const pole = this._ap ??= v(), W = P[H], ed = this._ed ??= v(); W.copy(grip);
    for (let i = 0; i < 2; i++) {
      pole.set(sd * (0.55 + flare), -0.55 + flare * 0.6, -0.55).applyQuaternion(_q.slerpQuaternions(ID, Q.chest, 0.7));
      ik(P[U], W, p.armU, p.armL, pole, b.d, b.d, b.n, Q[U], Q[FA]);
      ed.copy(_d2); if (i === 0) { // the fist sits a hand's length past the wrist
        if (aim > 0.5) { const k = ed.dot(blade); ed.y -= 0.5 * k * k; ed.addScaledVector(blade, -ed.dot(blade)).normalize().lerp(_d2, 0.35).normalize(); }
        W.copy(grip).addScaledVector(ed, -p.hand);
      }
    }
    P[FA].copy(_mid); ed.copy(_d2); const k = Math.abs(ed.dot(blade)); ed.y -= 0.6 * k * k * k;
    if (aim > 0.02) { // knuckles follow the forearm, blade follows the target
      basisQ(_q2, Z, b.d, blade, ed); Q[H].slerpQuaternions(Q[FA], _q2, Math.min(1, aim));
    } else Q[H].copy(Q[FA]);
  }
  _cloth(dt, wind, at, B) {
    const g = this.a.group, sc = this.scale, { Q, P } = this; dt = Math.min(dt, 0.04);
    const gq = g.quaternion, w = this._w ??= [v(), v(), v(), v(), v()], cq = this._cq ??= [q(), q(), q()];
    const toW = (o, r) => o.copy(r).multiplyScalar(sc).applyQuaternion(gq).add(g.position);
    // bodies the cloth must stay outside of
    const sp = this._sp ??= [v(), v(), v(), v()]; toW(sp[0], _x.copy(P.chest).lerp(P.neck, 0.35)); toW(sp[1], P.spine);
    for (const [i, K] of [[2, 'R'], [3, 'L']]) toW(sp[i], _x.copy(P['leg' + K]).lerp(P['shin' + K], 0.55));
    const bulk = this.a.model.p.bulk ?? 1, rad = [0.125 * sc * bulk, 0.115 * sc * bulk, 0.085 * sc * bulk, 0.085 * sc * bulk];
    for (const ch of this.chains) {
      const d = ch.d, pn = d.parent, pq = cq[0].multiplyQuaternions(gq, Q[pn]), prev = w[0]; toW(prev, _x.copy(ch.off).applyQuaternion(Q[pn]).add(P[pn]));
      if (ch.fresh || prev.distanceTo(ch.p[0]) > 2.5 * sc) { _z.copy(prev); ch.rest.forEach((r, i) => { _z.add(_x.copy(r).multiplyScalar(sc).applyQuaternion(pq)); ch.p[i].copy(_z); ch.o[i].copy(_z); }); ch.fresh = false; }
      const damp = Math.exp(-(d.damp ?? 3) * dt), pull = 1 - Math.exp(-(d.stiff ?? 8) * dt), tm = shared.t + ch.seed; let accQ = cq[1].copy(Q[pn]);
      for (let i = 0; i < ch.rest.length; i++) {
        const pt = ch.p[i], old = ch.o[i], len = ch.rest[i].length() * sc, tgt = w[1];
        tgt.copy(ch.rest[i]).multiplyScalar(sc).applyQuaternion(pq).add(prev);
        w[2].subVectors(pt, old).multiplyScalar(damp); old.copy(pt); pt.add(w[2]); pt.y -= (d.grav ?? 5) * dt * dt;
        const wd = (d.wind ?? 0) * dt * dt; pt.x += wd * (Math.sin(tm * 2.3 + i * 0.8) * 1.6 + wind * 3); pt.z += wd * Math.sin(tm * 1.7 + i) * 1.8;
        pt.lerp(tgt, pull * (d.taper ? Math.pow(d.taper, i) : 1));
        for (let s = pn === 'head' ? 9 : 0; s < 4; s++) { w[3].subVectors(pt, sp[s]); if (s < 2) w[3].y *= 0.5; const l = w[3].length(); if (l < rad[s] && l > 1e-4) pt.addScaledVector(w[3], (rad[s] - l) / l); }
        w[2].subVectors(pt, prev); const l = w[2].length() || 1e-4; pt.copy(prev).addScaledVector(w[2], len / l); if (pt.y < 0.03) pt.y = 0.03;
        // bone rotation: from the rest direction carried by the parent to the simulated one
        w[2].subVectors(pt, prev).normalize().applyQuaternion(_q.copy(gq).invert()); w[4].copy(ch.rest[i]).normalize().applyQuaternion(Q[pn]);
        const qi = cq[2].setFromUnitVectors(w[4], w[2]).multiply(Q[pn]);
        B[d.name + i].quaternion.copy(_q.copy(accQ).invert().multiply(qi)); accQ.copy(qi); prev.copy(pt);
      }
    }
  }
}
const Z = new THREE.Vector3(0, 0, 1);
const BODY = ['spine', 'chest', 'neck', 'head', 'armUR', 'armFR', 'handR', 'armUL', 'armFL', 'handL', 'legR', 'shinR', 'footR', 'legL', 'shinL', 'footL'];
export const shared = { t: 0 };

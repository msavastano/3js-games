// The cast: 22 enemies and 6 bosses, sculpted from shared parts plus what makes each one itself.
import { faceTexture } from './face.js';
import { makeModel } from './rig.js';
import { animeHead, headSpace } from './hero.js';
import { arms, boot, build, cape, cloth, dangles, eyes, gear, legs, lerp, mirrorK, mix, panel, plateChest, robe, spike, TAU, torso } from './parts.js';

const H = 'head', C = 'chest', noGrid = { gu: 0, gv: 0 };
const glow = (c, w, g = 1.1) => ({ color: c, w, glow: g, outline: false, gu: 0, gv: 0 });
/** Local head frame: origin at the head joint. */
const onHead = (s, k, fn, r = [0, 0, 0], sc = 1) => s.at(k.J.head, r, sc, () => fn(s));
const helmet = (s, c, prof, o = {}) => s.lathe(prof, { color: c, w: H, nu: 18, gu: 8, fill: 0.13, ...o });
const stack = (s, p, r, h, c, o = {}) => { s.at(p, o.rot ?? [0, 0, 0], 1, () => { s.lathe([[r * 0.8, 0], [r * 0.8, h * 0.8], [r * 1.25, h * 0.84], [r * 1.25, h], [r, h]], { color: c, w: C, hard: true, nu: 12, gu: 6 }); s.ring([0, h, 0], r * 0.9, r * 0.14, glow(o.fire ?? '#ff8a4a', C)); }); };

export const CAST = {
  // ================================================================ Bloomvale
  goblin: {
    weapon: ['cleaver'], p: build({ leg: 0.80, torso: 0.86, sh: 0.92, arm: 1.12, ankle: 1.1, headZ: 0.03 }),
    dangles: (k) => dangles(panel(k, { name: 'rag', len: 0.26, z: 0.125, w: 0.17 })),
    sculpt(s, k) {
      const G = '#6fdc5a', L = '#c98a4a';
      legs(s, k, { c: G, r: 0.86, boot: L, br: 1.05 }); arms(s, k, { c: G, r: 0.82, fr: 0.92, brace: L, hand: G, hr: 1.15 }); torso(s, k, { c: L, belly: 0.022, belt: '#ffcf6a', buckle: '#ffcf6a', neck: G });
      cloth(s, panel(k, { name: 'rag', len: 0.26, z: 0.125, w: 0.17 }), { color: '#b0603a' });
      onHead(s, k, () => {
        s.loft([[0, -0.03, 0.06, 0.02], [0, 0.0, 0.05, 0.075, 0.075, 0.08], [0, 0.07, 0.02, 0.125, 0.115, 0.12], [0, 0.16, 0, 0.145, 0.125, 0.14], [0, 0.25, -0.02, 0.115, 0.09, 0.12], [0, 0.30, -0.03, 0.03, 0.03, 0.04]], { color: G, w: H, nu: 20, gu: 8, gv: 1, sub: 3, fill: 0.16, line: 0.35 });
        s.mirror(() => { spike(s, [-0.11, 0.15, 0], [-1, 0.32, -0.28], 0.30, 0.062, [0, 0.10, -0.1], { color: G, w: H, flat: 0.3, front: [0, 0, 1], gu: 2 }); spike(s, [-0.13, 0.155, 0.006], [-1, 0.32, -0.28], 0.20, 0.035, [0, 0.10, -0.1], { color: '#e08a9a', w: H, flat: 0.3, front: [0, 0, 1], outline: false }); s.ring([-0.30, 0.18, -0.06], 0.022, 0.006, { ...glow('#ffcf6a', H, 0.4) }); });
        s.tube([[0, 0.13, 0.10], [0, 0.11, 0.19], [0, 0.085, 0.215]], [0.032, 0.026, 0.012], { color: G, w: H, gu: 4 }); eyes(s, { c: '#ffe85a', y: 0.165, z: 0.118, dx: 0.055, w: 0.034, h: 0.026, slant: 0.35 });
        s.tube([[-0.075, 0.045, 0.10], [0, 0.028, 0.135], [0.075, 0.045, 0.10]], 0.009, { color: '#5a2a2a', w: H, fill: 0.3 }); s.mirror(() => spike(s, [-0.045, 0.035, 0.125], [0, 1, 0.1], 0.045, 0.012, [0, 0, 0], { color: '#fff0c0', w: H, fill: 0.6 }));
        helmet(s, '#c98a4a', [[0.150, 0.20], [0.140, 0.25], [0.09, 0.31], [0, 0.335]], { c: [0, 0, -0.012], double: true }); spike(s, [0, 0.31, -0.01], [0, 1, -0.2], 0.11, 0.03, [0, 0, 0], { color: '#ffcf6a', w: H });
      });
    },
  },
  knight: {
    weapon: ['sword'], shield: 'kite', p: build({ sh: 1.18, torso: 1.02, bulk: 1.1 }),
    dangles: (k) => [...dangles(panel(k, { name: 'tab', len: 0.46, z: 0.135, w: 0.19 })), { name: 'plume', parent: H, pts: [[0, k.J.head[1] + 0.31, -0.02], [0, k.J.head[1] + 0.36, -0.12], [0, k.J.head[1] + 0.30, -0.24], [0, k.J.head[1] + 0.18, -0.31]], stiff: 14, damp: 5, grav: 4, wind: 0.5 }],
    sculpt(s, k) {
      const A = '#7fa8e8', D = '#5a78c0', R = '#ff5a6a', Y = '#ffcf6a', hy = k.J.head[1];
      legs(s, k, { c: D, r: 0.98, greave: A, thigh: A, knee: Y, boot: A, br: 1.05 }); arms(s, k, { c: D, r: 1, upper: A, brace: A, hand: A, hr: 1.15, pad: A, padR: 1.12, pad2: Y }); torso(s, k, { c: D, belt: Y, buckle: Y }); plateChest(s, k, { c: A });
      cloth(s, panel(k, { name: 'tab', len: 0.46, z: 0.135, w: 0.19 }), { color: R, hem: Y });
      onHead(s, k, () => {
        helmet(s, A, [[0.075, -0.05], [0.10, -0.02], [0.118, 0.06], [0.122, 0.16], [0.105, 0.25], [0.05, 0.305], [0, 0.315]], { gu: 6 });
        s.at([0, 0.09, 0], [0, 0, 0], 1, () => { s.lathe([[0.112, -0.10], [0.146, -0.02], [0.142, 0.055]], { color: A, w: H, arc: 0.42, u0: 0.04, nu: 14, gu: 6, double: true, fill: 0.16 }); s.lathe([[0.142, 0.085], [0.138, 0.15]], { color: A, w: H, arc: 0.42, u0: 0.04, nu: 14, gu: 6, double: true }); });
        s.at([0, 0.16, 0], [0, 0, 0], 1, () => s.ring([0, 0, 0], 0.128, 0.012, { ...glow('#ffb04a', H, 1.2), arc: 0.36, a0: 0.42 })); for (let i = -2; i <= 2; i++) s.wire([[i * 0.022, 0.02, 0.148 - i * i * 0.003], [i * 0.022, 0.07, 0.150 - i * i * 0.003]], 0.004, glow('#24407a', H, 0.2));
      });
      const q = k.d.plume.pts; s.loft(q.map((a, i) => [...a, [0.022, 0.042, 0.048, 0.012][i], [0.05, 0.062, 0.055, 0.012][i]]), { color: R, w: { chain: [[H, [0, hy + 0.2, 0]], ...q.slice(0, -1).map((a, i) => ['plume' + i, a])], k: 0.05 }, nu: 8, gu: 6, gv: 2, front: [0, 1, 0], fill: 0.2 });
    },
  },
  archer: {
    weapon: ['bow', 'L'], p: build({ sh: 0.95 }), dangles: (k) => dangles(cape(k, { len: 0.62, w: 0.95, cols: 3, segs: 3, scallop: 4 })),
    sculpt(s, k) {
      const G = '#49c98a', L = '#c08a55', D = '#5a9a78';
      legs(s, k, { c: D, r: 0.90, boot: L, br: 0.95, greave: L }); arms(s, k, { c: D, r: 0.86, brace: L, hand: '#d8a078' }); torso(s, k, { c: L, belt: '#ffcf6a' }); cloth(s, cape(k, { len: 0.62, w: 0.95, cols: 3, segs: 3, scallop: 4 }), { color: G });
      s.at([0.05, k.J.chest[1] + 0.09, -0.15], [0.15, 0, -0.5], 1, () => { s.lathe([[0.04, -0.2], [0.048, 0.14]], { color: L, w: C, nu: 10, gu: 6 }); for (const [x, z] of [[0, 0], [0.02, 0.015], [-0.02, 0.01], [0.005, -0.022]]) { s.wire([[x, 0.1, z], [x, 0.25, z]], 0.004, { color: '#e8c890', w: C }); s.plate([[x - 0.018, 0.20], [x, 0.18], [x + 0.018, 0.20], [x + 0.018, 0.26], [x, 0.24], [x - 0.018, 0.26]], 0.004, { color: '#ff7fb0', w: C, outline: false, glow: 0.3 }); } });
      onHead(s, k, () => { // hood with a shadowed face and lit eyes
        s.ball([0, 0.12, 0.01], [0.092, 0.115, 0.095], { color: '#3a6a5a', w: H, ...noGrid, outline: false, fill: 0.05 }); eyes(s, { c: '#c8ffd8', y: 0.125, z: 0.098, dx: 0.036, w: 0.022, h: 0.011, slant: 0.2 });
        s.sheet((u, v, o) => { const a = lerp(0.78, TAU - 0.78, u) + Math.PI / 2, t = v * Math.PI * 0.5, r = 0.128 + (1 - v) * 0.012; o.set(Math.cos(a) * r * Math.cos(t * 0.98), -0.055 + Math.sin(t) * 0.33, -0.012 + Math.sin(a) * r * 1.08 * Math.cos(t * 0.98) - Math.sin(t) * 0.05); }, { color: G, w: H, nu: 22, nv: 10, gu: 8, gv: 4, double: true });
        s.at([0, 0.02, 0.0], [0.1, 0, 0], 1, () => s.lathe([[0.10, -0.045], [0.108, 0], [0.098, 0.045]], { color: '#ff7fb0', w: H, arc: 0.5, u0: 0, nu: 14, gu: 6, double: true }));
      });
    },
  },
  thornking: {
    weapon: ['kingmaul'], p: build({ sh: 1.5, torso: 1.08, arm: 1.12, hip: 1.25, leg: 0.94, hand: 1.2, bulk: 1.5 }), outline: 1.9,
    dangles: (k) => [...dangles(cape(k, { len: 1.02, cols: 5, segs: 5, z: 0.16, scallop: 5 })), ...dangles(panel(k, { name: 'tab', len: 0.5, z: 0.17, w: 0.24 }))],
    sculpt(s, k) {
      const P = '#8a5ae0', G = '#4fe0a0', Y = '#ffcf6a', D = '#5a4a9a';
      legs(s, k, { c: D, r: 1.2, greave: P, thigh: P, knee: Y, boot: P, br: 1.3 }); arms(s, k, { c: D, r: 1.25, brace: P, upper: P, hand: D, hr: 1.4, pad: P, padR: 1.65, pad2: Y, padSpike: 0.17, spikeC: G }); torso(s, k, { c: D, w: 1.25, d: 1.3, belt: Y, buckle: G }); plateChest(s, k, { c: P, d: 1.3, gem: G });
      cloth(s, cape(k, { len: 1.02, cols: 5, segs: 5, z: 0.16, scallop: 5 }), { color: '#c8406a', hem: G }); cloth(s, panel(k, { name: 'tab', len: 0.5, z: 0.17, w: 0.24 }), { color: '#c8406a', hem: Y });
      for (const a of [0, 1.3, 2.6, 3.9]) s.tube(Array.from({ length: 7 }, (_, i) => { const t = a + i * 0.5, y = k.J.spine[1] + i * 0.045; return [Math.cos(t) * 0.225, y, Math.sin(t) * 0.19]; }), 0.012, { color: G, w: C, gu: 2 });
      onHead(s, k, () => {
        s.loft([[0, -0.02, 0.05, 0.05], [0, 0.03, 0.03, 0.085, 0.085, 0.09], [0, 0.12, 0, 0.108, 0.102, 0.11], [0, 0.20, 0, 0.105, 0.095, 0.11], [0, 0.26, 0, 0.07, 0.06, 0.07]], { color: '#c8a0ff', w: H, nu: 18, gu: 6, gv: 1, fill: 0.14 }); eyes(s, { c: '#ff5a5a', y: 0.135, z: 0.098, dx: 0.042, w: 0.030, h: 0.013, slant: 0.4 });
        s.tube([[0, 0.12, 0.09], [0, 0.085, 0.128]], [0.016, 0.022], { color: '#c8a0ff', w: H }); s.tube([[-0.075, 0.165, 0.085], [0, 0.145, 0.115], [0.075, 0.165, 0.085]], [0.010, 0.016, 0.010], { color: '#6a4ab0', w: H });
        for (let i = -4; i <= 4; i++) spike(s, [i * 0.022, 0.045 - Math.abs(i) * -0.006, 0.098 - Math.abs(i) * 0.008], [i * 0.10, -1, 0.35], 0.24 - Math.abs(i) * 0.022, 0.028, [0, 0, -0.35], { color: i % 2 ? '#e8d8ff' : '#c8b8f0', w: H, front: [0, 0, 1] });
        s.at([0, 0.20, 0], [0, 0, 0], 1, () => { s.lathe([[0.122, 0], [0.128, 0.055]], { color: Y, w: H, nu: 20, gu: 10, gv: 1, double: true, fill: 0.22 }); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + Math.PI / 2, x = Math.cos(a), z = Math.sin(a); spike(s, [x * 0.125, 0.04, z * 0.125], [x * 0.35, 1, z * 0.35], i % 2 ? 0.16 : 0.24, 0.026, [x * 0.2, 0, z * 0.2], { color: i % 2 ? G : Y, w: H, front: [x, 0, z] }); } });
        s.mirror(() => { s.tube([[-0.12, 0.20, -0.02], [-0.24, 0.28, -0.05], [-0.30, 0.42, -0.02], [-0.27, 0.54, 0.05]], [0.030, 0.024, 0.017, 0.003], { color: G, w: H, gu: 4, gv: 2 }); s.tube([[-0.25, 0.29, -0.05], [-0.36, 0.34, 0.0], [-0.40, 0.42, 0.05]], [0.018, 0.013, 0.002], { color: G, w: H, gu: 2 }); });
      });
    },
  },

  // ================================================================ Cogsmoke Yard
  clockwork: {
    weapon: ['sabre'], p: build({ sh: 1.02, torso: 1 }),
    sculpt(s, k) {
      const R = '#e05a48', B = '#e0a860', D = '#7a6a90', T = '#5fd8d0', cy = k.J.chest[1];
      legs(s, k, { c: D, r: 0.80, knee: B, boot: '#a07050', greave: '#a07050' }); arms(s, k, { c: R, r: 0.84, brace: B, hand: B, pad: B, padR: 0.86 }); torso(s, k, { c: R, belt: B, buckle: T, neck: B });
      s.mirror(() => { for (let i = 0; i < 4; i++) s.ball([-0.045, cy - 0.10 + i * 0.065, 0.118 + (i === 2 ? 0.006 : i === 3 ? -0.006 : -0.012)], 0.011, glow(B, C, 0.6)); s.wire([[-0.09, cy + 0.15, 0.09], [-0.05, cy + 0.06, 0.118], [-0.045, cy - 0.1, 0.106]], 0.005, glow(B, C, 0.4)); });
      gear(s, [0, cy + 0.05, 0.122], 0.040, 0.014, 8, { color: B, w: C }); // winding key
      s.tube([[0, cy + 0.03, -0.10], [0, cy + 0.03, -0.21]], 0.012, { color: B, w: C }); s.mirror(() => s.at([-0.055, cy + 0.03, -0.22], [Math.PI / 2, 0, 0], 1, () => s.ring([0, 0, 0], 0.042, 0.012, { color: B, w: C })));
      onHead(s, k, () => {
        s.lathe([[0.05, -0.02], [0.085, 0.0], [0.094, 0.06], [0.094, 0.15], [0.08, 0.19]], { color: '#e8c090', w: H, nu: 16, gu: 8, fill: 0.2 }); s.at([0, 0.105, 0.088], [Math.PI / 2, 0, 0], 1, () => s.mirror(() => { s.ring([-0.038, 0.006, 0], 0.026, 0.007, { color: B, w: H }); s.ball([-0.038, 0.004, 0], [0.02, 0.01, 0.02], glow(T, H, 1.3)); }));
        s.mirror(() => s.tube([[0, 0.052, 0.102], [-0.035, 0.048, 0.10], [-0.075, 0.068, 0.085]], [0.013, 0.013, 0.003], { color: '#7a4a3a', w: H, fill: 0.3 })); s.box([0, 0.018, 0.086], [0.05, 0.022, 0.012], { color: '#7a4a3a', w: H, g: [4, 1, 1] });
        s.lathe([[0.104, 0.165], [0.100, 0.18], [0.108, 0.34], [0.112, 0.36], [0, 0.365]], { color: R, w: H, hard: true, nu: 16, gu: 8, fill: 0.16 }); s.at([0, 0.175, 0.07], [0.35, 0, 0], 1, () => s.lathe([[0.02, 0], [0.105, 0]], { color: '#7a4a3a', w: H, arc: 0.5, nu: 12, gu: 6, double: true })); s.plate([[-0.03, 0.24], [0.03, 0.24], [0.038, 0.29], [0, 0.32], [-0.038, 0.29]], 0.24, { color: B, w: H, glow: 0.2 });
        s.tube([[0, 0.35, 0.03], [0, 0.45, 0.02], [0, 0.49, 0.0]], [0.018, 0.03, 0.004], { color: T, w: H, glow: 0.2, gu: 4, gv: 2 });
      });
    },
  },
  brute: {
    weapon: null, p: build({ sh: 1.55, torso: 0.98, arm: 1.22, leg: 0.74, hip: 1.35, hand: 1.6, ankle: 1.25, bulk: 1.6, headZ: 0.06 }),
    sculpt(s, k) {
      const B = '#d08a4a', I = '#8a7a98', F = '#ff8a3a', T = '#5fd8d0', { J } = k, cy = J.chest[1];
      legs(s, k, { c: I, r: 1.12, knee: B, boot: I, br: 1.35, greave: B }); arms(s, k, { c: I, r: 1.15, fr: 1.55, brace: B, hand: B, hr: 2.05, pad: B, padR: 1.45 });
      s.loft([[0, J.hips[1] - 0.03, 0, 0.15, 0.13], [0, J.hips[1] + 0.06, 0.01, 0.215, 0.20], [0, cy - 0.06, 0.012, 0.248, 0.225], [0, cy + 0.08, 0.008, 0.252, 0.222], [0, cy + 0.19, 0, 0.205, 0.18], [0, cy + 0.25, 0, 0.11, 0.10]], { color: B, w: { chain: [['hips', J.hips], ['spine', J.spine], [C, J.chest]], k: 0.08 }, nu: 24, gu: 12, gv: 1, sub: 3 });
      for (const y of [cy - 0.10, cy + 0.12]) s.ring([0, y, 0.01], y > cy ? 0.246 : 0.240, 0.014, { color: I, w: C, tall: 1.4 });
      s.at([0, cy - 0.01, 0.228], [Math.PI / 2, 0, 0], 1, () => { s.ring([0, 0, 0], 0.085, 0.018, { color: I, w: C }); s.ball([0, -0.01, 0], [0.08, 0.02, 0.08], glow(F, C, 0.7)); }); for (let i = -2; i <= 2; i++) s.wire([[i * 0.032, cy - 0.08 + Math.abs(i) * 0.02, 0.252], [i * 0.032, cy + 0.06 - Math.abs(i) * 0.02, 0.252]], 0.008, { color: I, w: C, glow: 0, fill: 0.2 });
      stack(s, [-0.11, cy + 0.14, -0.17], 0.048, 0.32, I, { rot: [-0.25, 0, 0.12] }); stack(s, [0.11, cy + 0.14, -0.17], 0.048, 0.25, I, { rot: [-0.25, 0, -0.12] }); s.mirror(() => s.tube([[-0.18, cy + 0.1, -0.12], [-0.27, cy + 0.04, -0.14], [-0.24, cy - 0.12, -0.08]], 0.018, { color: T, w: C, gu: 4 }));
      onHead(s, k, () => { s.lathe([[0.075, -0.06], [0.092, 0.0], [0.088, 0.09], [0.055, 0.14], [0, 0.15]], { color: B, w: H, nu: 16, gu: 8 }); s.at([0, 0.05, 0.02], [0, 0, 0], 1, () => s.ring([0, 0, 0], 0.092, 0.017, { ...glow(F, H, 1.2), arc: 0.3, a0: 0.62 })); s.at([0, 0.13, 0], [0, 0, 0], 1, () => s.lathe([[0.018, 0], [0.026, 0.05], [0.02, 0.055]], { color: T, w: H, nu: 8 })); s.box([0, -0.015, 0.085], [0.09, 0.035, 0.03], { color: I, w: H, g: [5, 1, 1] }); });
    },
  },
  gyro: {
    float: 1, p: build({}),
    sculpt(s, k) { // everything hangs on the chest bone
      const B = '#e0a860', T = '#5fd8d0', R = '#e05a48', c = k.J.chest;
      s.at(c, [0, 0, 0], 1, () => {
        s.ball([0, 0, 0], [0.20, 0.185, 0.20], { color: B, w: C, nu: 20, nv: 12, gu: 10, gv: 6 }); s.ring([0, 0, 0], 0.205, 0.018, { color: R, w: C }); s.at([0, 0.01, 0.18], [Math.PI / 2, 0, 0], 1, () => { s.lathe([[0.10, -0.03], [0.098, 0.03], [0.07, 0.035]], { color: R, w: C, hard: true, nu: 16, gu: 8 }); s.ball([0, 0.022, 0], [0.066, 0.022, 0.066], glow(T, C, 1.1)); });
        s.tube([[0, 0.17, 0], [0, 0.30, 0]], 0.016, { color: B, w: C }); s.ball([0, 0.31, 0], 0.028, { color: R, w: C, nu: 8, nv: 6 }); for (let i = 0; i < 3; i++) s.at([0, 0.30, 0], [0, i * TAU / 3, 0], 1, () => s.plate([[0.02, -0.022], [0.38, -0.032], [0.40, 0.0], [0.38, 0.03], [0.02, 0.022]], 0.010, { color: T, w: C, glow: 0.15 })); s.ring([0, 0.30, 0], 0.40, 0.005, glow(T, C, 0.5));
        s.mirror(() => { s.tube([[-0.17, -0.06, 0.02], [-0.25, -0.10, 0.03]], 0.018, { color: B, w: C }); s.at([-0.26, -0.11, 0.05], [Math.PI / 2, 0, 0], 1, () => { s.lathe([[0.035, -0.08], [0.038, 0.06], [0.022, 0.07], [0.022, 0.14], [0.012, 0.14]], { color: R, w: C, hard: true, nu: 10, gu: 5 }); s.ring([0, 0.14, 0], 0.02, 0.005, glow('#ffb04a', C)); }); s.plate([[-0.10, -0.02], [-0.22, 0.10], [-0.16, 0.14], [-0.08, 0.10]], 0.016, { color: R, w: C }); }); s.tube([[0, -0.17, 0], [0, -0.25, -0.03], [0, -0.30, -0.02]], [0.05, 0.03, 0.008], { color: B, w: C, gu: 4, gv: 2 });
      });
    },
  },
  colossus: {
    weapon: null, outline: 1.9, p: build({ sh: 1.7, torso: 1.05, arm: 1.28, leg: 0.80, hip: 1.45, hand: 1.7, ankle: 1.3, bulk: 1.7, headZ: 0.05 }),
    sculpt(s, k) {
      const B = '#e8a04a', I = '#8a78b0', F = '#ff7a3a', T = '#5fe8e0', { J } = k, cy = J.chest[1];
      legs(s, k, { c: I, r: 1.25, knee: B, boot: B, br: 1.5, greave: B, thigh: B }); arms(s, k, { c: I, r: 1.3, fr: 1.75, brace: B, hand: I, hr: 2.25, upper: B });
      torso(s, k, { c: I, w: 1.5, d: 1.45, belt: B, buckle: T });
      s.loft([[0, cy - 0.12, 0.01, 0.20, 0.18, 0.16, 3], [0, cy - 0.02, 0.015, 0.27, 0.235, 0.20, 3], [0, cy + 0.12, 0.01, 0.30, 0.24, 0.21, 3], [0, cy + 0.21, 0, 0.24, 0.18, 0.18, 2.6], [0, cy + 0.26, 0, 0.13, 0.11, 0.12]], { color: B, w: C, nu: 26, gu: 10, gv: 2, sub: 3 });
      s.sheet((u, v, o) => { const a = (u - 0.5) * 1.3, y = cy - 0.07 + v * 0.20; o.set(Math.sin(a) * 0.22, y, 0.055 + Math.cos(a) * 0.20); }, { ...glow(F, C, 0.55), nu: 10, nv: 3, flip: true }); for (let i = -3; i <= 3; i++) { const a = i * 0.19; s.wire([[Math.sin(a) * 0.23, cy - 0.08, 0.06 + Math.cos(a) * 0.21], [Math.sin(a) * 0.23, cy + 0.14, 0.06 + Math.cos(a) * 0.21]], 0.012, { color: I, w: C, glow: 0, fill: 0.2, outline: 0.6 }); }
      mirrorK(s, (K) => { const A = J.armUR; gear(s, [A[0] - 0.085, A[1] + 0.02, 0], 0.17, 0.06, 10, { color: B, w: [['armU' + K, 0.6], [C, 0.4]], rot: [0, -Math.PI / 2, 0] }); s.ball([A[0] - 0.02, A[1] + 0.02, 0], [0.11, 0.13, 0.13], { color: B, w: [['armU' + K, 0.6], [C, 0.4]], nu: 14, nv: 8 }); const E = J.armFR, W = J.handR; s.tube([mix(E, W, 0.05), mix(E, W, 0.9)].map(([x, y, z]) => [x - 0.03, y + 0.02, z - 0.10]), 0.022, { color: T, w: 'armF' + K }); });
      stack(s, [-0.15, cy + 0.17, -0.20], 0.062, 0.42, B, { rot: [-0.2, 0, 0.16] }); stack(s, [0.15, cy + 0.17, -0.20], 0.062, 0.42, B, { rot: [-0.2, 0, -0.16] }); stack(s, [0, cy + 0.20, -0.22], 0.05, 0.30, I, { rot: [-0.25, 0, 0] });
      onHead(s, k, () => {
        s.loft([[0, -0.07, 0.03, 0.09, 0.09, 0.08, 3], [0, 0.0, 0.03, 0.115, 0.115, 0.10, 3], [0, 0.09, 0.01, 0.112, 0.105, 0.11, 3], [0, 0.155, 0, 0.09, 0.08, 0.09, 2.6], [0, 0.18, 0, 0.03, 0.03]], { color: B, w: H, nu: 20, gu: 8, gv: 1 }); s.box([0, -0.035, 0.105], [0.17, 0.075, 0.09], { color: I, w: H, g: [6, 1, 1], taper: 0.9 }); eyes(s, { c: T, y: 0.075, z: 0.112, dx: 0.05, w: 0.032, h: 0.020, slant: 0.3 });
        s.tube([[-0.10, 0.115, 0.075], [0, 0.10, 0.125], [0.10, 0.115, 0.075]], [0.014, 0.020, 0.014], { color: I, w: H }); s.lathe([[0.155, 0.13], [0.150, 0.145], [0.11, 0.155], [0.105, 0.21], [0.06, 0.25], [0, 0.255]], { color: '#e05a48', w: H, nu: 18, gu: 8, double: true }); s.ball([0, 0.20, 0.105], 0.026, glow('#fff0b0', H, 1.2));
      });
    },
  },

  // ================================================================ Neon Spire
  android: {
    weapon: ['rifle'], p: build({ sh: 1.05 }),
    sculpt(s, k) {
      const A = '#6aa8e8', D = '#4a5aa8', N = '#38e0ff', P = '#ff4fb0';
      legs(s, k, { c: D, r: 0.86, greave: A, thigh: A, knee: N, boot: A }); arms(s, k, { c: D, r: 0.84, upper: A, brace: A, hand: D, pad: A, padR: 0.95 }); torso(s, k, { c: D, waist: 0.86, belt: P }); plateChest(s, k, { c: A, w: 0.97, d: 0.95, gem: N });
      onHead(s, k, () => { s.loft([[0, -0.03, 0.02, 0.05, 0.055], [0, 0.03, 0.015, 0.085, 0.092, 0.085], [0, 0.11, 0.005, 0.104, 0.112, 0.112], [0, 0.19, -0.01, 0.096, 0.095, 0.115], [0, 0.245, -0.025, 0.05, 0.05, 0.07], [0, 0.258, -0.03, 0.003]], { color: A, w: H, nu: 20, gu: 6, gv: 1, fill: 0.13 }); s.sheet((u, v, o) => { const a = (u - 0.5) * 2.2, y = 0.095 + v * 0.045 + Math.abs(a) * 0.012; o.set(Math.sin(a) * 0.108, y, 0.010 + Math.cos(a) * 0.112); }, { ...glow(N, H, 1), nu: 14, nv: 2, flip: true }); s.mirror(() => { s.at([-0.105, 0.10, -0.01], [0, 0, Math.PI / 2], 1, () => s.lathe([[0.034, -0.012], [0.034, 0.018], [0.018, 0.022]], { color: D, w: H, hard: true, nu: 10, gu: 5 })); spike(s, [-0.115, 0.11, -0.02], [-0.1, 1, -0.7], 0.16, 0.014, [0, 0, 0], { color: P, w: H, glow: 0.4 }); }); s.wire([[0, 0.24, 0.05], [0, 0.262, -0.02], [0, 0.22, -0.10]], 0.007, glow(P, H, 0.8)); });
    },
  },
  ninja: {
    weapon: ['ninjato'], p: build({ sh: 0.96, leg: 1.04 }), dangles: (k) => ['a', 'b'].map((n, i) => ({ name: 'sash' + n, parent: C, pts: Array.from({ length: 6 }, (_, j) => [0.03 - i * 0.05, k.J.neck[1] - 0.01 - j * 0.05, -0.08 - j * 0.09]), stiff: 5, damp: 2.2, grav: 3, wind: 1.2 })),
    sculpt(s, k) {
      const V = '#7a5ae8', P = '#ff4fb0', D = '#5a48b8';
      legs(s, k, { c: V, r: 0.90, boot: D, greave: P }); arms(s, k, { c: V, r: 0.80, brace: P, hand: D, pad: D, padR: 0.8 }); torso(s, k, { c: V, waist: 0.88, belt: P }); s.mirror(() => s.wire([[-0.12, k.J.armUR[1] + 0.02, 0.075], [-0.05, k.J.chest[1] + 0.06, 0.118], [0.09, k.J.spine[1], 0.095]], 0.006, glow(P, C, 0.7)));
      for (const n of ['sasha', 'sashb']) { const q = k.d[n].pts; s.loft(q.map((a, i) => [...a, 0.028 + i * 0.004, 0.006]), { color: P, w: { chain: [[C, [0, k.J.neck[1], 0]], ...q.slice(0, -1).map((a, i) => [n + i, a])], k: 0.05 }, front: [0, 1, 0], nu: 8, gu: 4, gv: 1, fill: 0.2 }); }
      s.ring([0, k.J.neck[1], 0], 0.075, 0.028, { color: P, w: C, gu: 3, gv: 10 });
      onHead(s, k, () => { s.loft([[0, -0.02, 0.045, 0.03], [0, 0.02, 0.03, 0.068, 0.07, 0.075], [0, 0.10, 0.004, 0.100, 0.100, 0.105], [0, 0.18, -0.002, 0.103, 0.095, 0.112], [0, 0.25, -0.012, 0.062, 0.055, 0.075], [0, 0.27, -0.014, 0.003]], { color: V, w: H, nu: 20, gu: 8, gv: 1, sub: 3 }); s.sheet((u, v, o) => { const a = (u - 0.5) * 1.9; o.set(Math.sin(a) * 0.107, 0.095 + v * 0.055, 0.008 + Math.cos(a) * 0.105); }, { color: '#1a1040', w: H, nu: 12, nv: 2, ...noGrid, flip: true, outline: false, fill: 0.6 }); eyes(s, { c: '#ff8ad0', y: 0.122, z: 0.116, dx: 0.042, w: 0.030, h: 0.010, slant: 0.35 }); s.at([0, 0.175, 0.095], [0.1, 0, 0], 1, () => s.plate([[-0.055, -0.022], [0.055, -0.022], [0.065, 0.02], [0, 0.045], [-0.065, 0.02]], 0.018, { color: '#38e0ff', w: H, glow: 0.3 })); s.mirror(() => spike(s, [-0.05, 0.20, 0.09], [-0.6, 1, 0.1], 0.14, 0.016, [0.15, 0, 0], { color: '#38e0ff', w: H, glow: 0.3 })); });
    },
  },
  mech: {
    weapon: ['stun'], shield: 'riot', p: build({ sh: 1.5, torso: 1.0, arm: 1.12, leg: 0.84, hip: 1.35, hand: 1.35, ankle: 1.3, bulk: 1.5 }),
    sculpt(s, k) {
      const A = '#8f7bff', D = '#5a5ab0', Y = '#b6ff4a', N = '#38e0ff', { J } = k, cy = J.chest[1];
      legs(s, k, { c: D, r: 1.15, greave: A, thigh: A, knee: Y, boot: A, br: 1.45 }); arms(s, k, { c: D, r: 1.12, fr: 1.35, upper: A, brace: A, hand: D, hr: 1.7 }); torso(s, k, { c: D, w: 1.2, d: 1.15, belt: Y });
      s.box([0, cy + 0.05, 0.01], [0.44, 0.27, 0.32], { color: A, w: C, g: [4, 3, 3], taper: 0.86 }); s.box([0, cy + 0.03, 0.17], [0.25, 0.12, 0.06], { color: D, w: C, g: [5, 1, 1] }); for (let i = -1; i <= 1; i++) s.box([i * 0.07, cy + 0.03, 0.205], [0.045, 0.07, 0.012], glow(Y, C, 0.5));
      mirrorK(s, (K) => { const a = J.armUR; s.box([a[0] - 0.05, a[1] + 0.05, 0], [0.20, 0.17, 0.25], { color: A, w: [['armU' + K, 0.55], [C, 0.45]], g: [2, 2, 3], taper: 0.75 }); s.box([a[0] - 0.05, a[1] + 0.145, 0], [0.10, 0.02, 0.15], glow(Y, [['armU' + K, 0.55], [C, 0.45]], 0.6)); }); s.box([0, cy + 0.06, -0.20], [0.26, 0.26, 0.12], { color: D, w: C, g: [3, 4, 1] });
      onHead(s, k, () => { s.box([0, 0.055, 0.02], [0.17, 0.15, 0.19], { color: A, w: H, g: [2, 2, 2], taper: 0.72 }); s.box([0, 0.055, 0.108], [0.145, 0.036, 0.02], glow(N, H, 1.1)); s.mirror(() => s.box([-0.095, 0.05, 0], [0.03, 0.10, 0.10], { color: Y, w: H, g: [1, 2, 2] })); });
    },
  },
  hover: {
    float: 1, p: build({}),
    sculpt(s, k) {
      const A = '#8f7bff', N = '#38e0ff', P = '#ff4fb0', c = k.J.chest;
      s.at(c, [0, 0, 0], 1, () => {
        s.lathe([[0, -0.09], [0.10, -0.085], [0.24, -0.02], [0.27, 0.0], [0.24, 0.03], [0.12, 0.10], [0, 0.115]], { color: A, w: C, nu: 28, gu: 14 }); s.ring([0, 0.002, 0], 0.274, 0.012, glow(P, C, 0.9)); s.at([0, 0.01, 0.0], [0, 0, 0], 1, () => { s.ball([0, 0, 0.20], [0.085, 0.07, 0.075], { color: '#5a5ab0', w: C, nu: 14, nv: 8 }); s.ball([0, 0, 0.255], [0.046, 0.046, 0.028], glow(N, C, 1.2)); });
        s.mirror(() => { s.plate([[-0.20, 0.03], [-0.42, 0.16], [-0.46, 0.12], [-0.36, -0.02], [-0.22, -0.04]], 0.02, { color: A, w: C }); s.wire([[-0.42, 0.155, 0], [-0.46, 0.12, 0], [-0.36, -0.02, 0]], 0.008, glow(P, C)); }); s.tube([[0, -0.08, 0.05], [0, -0.13, 0.08], [0, -0.14, 0.24]], [0.03, 0.024, 0.014], { color: '#5a5ab0', w: C, gu: 4 }); s.ring([0, -0.09, 0], 0.10, 0.010, glow(N, C, 0.9)); spike(s, [0, 0.10, -0.05], [0, 1, -0.4], 0.18, 0.018, [0, 0, 0], { color: P, w: C });
      });
    },
  },
  omega: {
    weapon: ['omegablade'], outline: 1.9, p: build({ sh: 1.2, torso: 1.05, leg: 1.10, arm: 1.10, bulk: 1.15 }),
    dangles: (k) => dangles(cape(k, { len: 1.05, cols: 4, segs: 5, w: 0.8, z: 0.12, flare: 0.9 })),
    sculpt(s, k) {
      const V = '#8f5aff', N = '#38e0ff', P = '#ff4fb0', D = '#5a48b8', { J } = k, cy = J.chest[1];
      legs(s, k, { c: D, r: 0.92, greave: V, thigh: V, knee: N, boot: V }); arms(s, k, { c: D, r: 0.92, brace: V, upper: V, hand: D, hr: 1.05 }); torso(s, k, { c: D, waist: 0.82, belt: P, neck: D }); plateChest(s, k, { c: V, w: 1, d: 1 });
      s.at([0, cy + 0.07, 0.138], [Math.PI / 2, 0, 0], 1, () => { s.ring([0, 0, 0], 0.052, 0.010, glow(P, C, 0.8)); s.ball([0, 0, 0], [0.036, 0.014, 0.036], glow(N, C, 1.3)); });
      cloth(s, cape(k, { len: 1.05, cols: 4, segs: 5, w: 0.8, z: 0.12, flare: 0.9 }), { color: P, hem: N, fill: 0.10 });
      mirrorK(s, (K) => { const a = J.armUR; for (let i = 0; i < 3; i++) s.at([a[0] - 0.02, a[1] + 0.03, 0], [0, 0, 0.25 + i * 0.42], 1, () => s.plate([[0, -0.05], [-0.10, -0.045], [-0.34 + i * 0.05, 0.05], [-0.12, 0.04], [0, 0.05]], 0.10 - i * 0.02, { color: i % 2 ? N : V, w: [['armU' + K, 0.35], [C, 0.65]], glow: i % 2 ? 0.15 : 0 })); });
      onHead(s, k, () => {
        s.loft([[0, -0.04, 0.05, 0.012], [0, 0.0, 0.04, 0.052, 0.058, 0.06], [0, 0.09, 0.012, 0.090, 0.098, 0.10], [0, 0.18, 0, 0.098, 0.095, 0.115], [0, 0.27, -0.03, 0.07, 0.06, 0.10], [0, 0.34, -0.08, 0.02, 0.02, 0.04]], { color: V, w: H, nu: 20, gu: 6, gv: 1, fill: 0.13 }); s.loft([[0, -0.01, 0.092, 0.003, 0.004], [0, 0.09, 0.113, 0.013, 0.006], [0, 0.18, 0.099, 0.004, 0.004]], { ...glow(P, H, 1.4), nu: 6 }); s.mirror(() => s.wire([[-0.02, 0.10, 0.112], [-0.06, 0.125, 0.092], [-0.09, 0.17, 0.045]], 0.007, glow(N, H, 1)));
        s.at([0, 0.20, -0.13], [Math.PI / 2 - 0.15, 0, 0], 1, () => { s.ring([0, 0, 0], 0.27, 0.012, glow(N, H, 0.8)); s.ring([0, 0, 0], 0.32, 0.006, glow(P, H, 0.8)); for (let i = 0; i < 9; i++) s.at([0, 0, 0], [0, i / 9 * TAU, 0], 1, () => s.plate([[0.33, -0.02], [0.33, 0.02], [i % 3 ? 0.40 : 0.48, 0]], 0.02, { color: N, w: H, glow: 0.5, outline: false })); });
      });
    },
  },

  // ================================================================ Glimmerwood
  sporeling: {
    weapon: null, p: build({ leg: 0.62, torso: 0.80, sh: 0.82, arm: 0.86, hip: 1.1, ankle: 1.1, hand: 1.1 }),
    sculpt(s, k) {
      const R = '#ff5f8a', W = '#ffe0c8', T = '#7affd0', { J } = k;
      legs(s, k, { c: W, r: 0.90, boot: '#c58aff', br: 1.15 }); arms(s, k, { c: W, r: 0.72, hand: '#c58aff', hr: 1.25 }); torso(s, k, { c: W, belly: 0.05, w: 1.18, d: 1.2, style: { fill: 0.16, line: 0.35 } });
      onHead(s, k, () => {
        s.lathe([[0.10, -0.06], [0.135, 0.0], [0.14, 0.10], [0.11, 0.17]], { color: W, w: H, nu: 18, gu: 0, gv: 0, fill: 0.34 }); s.mirror(() => { s.ball([-0.050, 0.070, 0.128], [0.024, 0.036, 0.016], { color: '#2a1440', w: H, fill: 0.8, ...noGrid, outline: false }); s.ball([-0.044, 0.084, 0.142], 0.009, glow('#ffffff', H, 0.8)); s.at([-0.052, 0.122, 0.126], [0, 0, -0.45], 1, () => s.box([0, 0, 0], [0.055, 0.011, 0.012], { color: '#7a2a50', w: H, fill: 0.6, outline: false })); s.ball([-0.088, 0.035, 0.105], [0.018, 0.010, 0.008], glow('#ff9ab0', H, 0.3)); }); s.tube([[-0.028, 0.018, 0.137], [0, 0.030, 0.142], [0.028, 0.018, 0.137]], 0.007, { color: '#7a2a50', w: H, fill: 0.5, outline: false });
        s.lathe([[0.11, 0.155], [0.25, 0.115], [0.295, 0.135], [0.285, 0.20], [0.21, 0.31], [0.10, 0.375], [0, 0.39]], { color: R, w: H, nu: 28, gu: 14, fill: 0.17, sub: 3 }); for (const [a, y, r, q] of [[0.4, 0.28, 0.235, 0.036], [1.5, 0.22, 0.272, 0.042], [2.7, 0.30, 0.215, 0.034], [3.9, 0.24, 0.262, 0.040], [5.1, 0.29, 0.226, 0.036], [1.9, 0.345, 0.150, 0.030]]) s.ball([Math.cos(a) * r, y, Math.sin(a) * r], [q, q * 0.8, q], glow('#fff0b8', H, 0.45)); s.ring([0, 0.127, 0], 0.27, 0.008, glow(T, H, 0.7));
      });
    },
  },
  pixie: {
    face: { iris: '#7affc8', iris2: '#2a7a8a', brow: '#c04a90', lash: '#4a1a50', size: 1.08, angry: 0.5 }, float: 1, weapon: null, p: build({ leg: 0.92, torso: 0.86, sh: 0.76, arm: 0.88, hip: 0.86 }),
    dangles: (k) => dangles(robe(k, { r0: 0.095, r1: 0.23, y1: k.J.hips[1] - 0.20, cols: 5, segs: 2, zig: 2.5, folds: 5 })),
    sculpt(s, k) {
      const P = '#ff7ab8', T = '#7affd0', SK = { fill: 0.44, line: 0, color: '#ffc8b0' }, { J } = k;
      legs(s, k, { c: '#ffc8b0', r: 0.72, legStyle: { fill: 0.40, line: 0 }, boot: T, br: 0.8 }); arms(s, k, { c: '#ffc8b0', r: 0.62, armStyle: { fill: 0.40, line: 0 }, hand: '#ffc8b0', hr: 0.85, handStyle: { fill: 0.4 } }); torso(s, k, { c: P, w: 0.84, d: 0.84, waist: 0.80, neck: '#ffc8b0', nr: 0.8, belt: T }); cloth(s, robe(k, { r0: 0.095, r1: 0.23, y1: J.hips[1] - 0.20, cols: 5, segs: 2, zig: 2.5, folds: 5 }), { color: P, hem: '#ffd97a' });
      headSpace(s, k, 1.42, (wy) => { animeHead(s, wy, 1.42, SK); const Hh = { color: '#c58aff', w: H, fill: 0.16, line: 0.7 }; s.sheet((u, v, o) => { const a = u * TAU, f = Math.max(0, Math.sin(a)), low = lerp(1.54, 1.665, Math.pow(f, 0.7)), yy = lerp(low, 1.783, Math.sin(v * Math.PI / 2)), r = Math.sqrt(Math.max(0, 1 - ((yy - 1.625) / 0.16) ** 2)); o.set(Math.cos(a) * 0.119 * r, yy, -0.008 + Math.sin(a) * 0.12 * r); }, { ...Hh, closed: true, nu: 24, nv: 8, gu: 10 }); for (let i = -2; i <= 2; i++) spike(s, [i * 0.036, 1.742 - Math.abs(i) * 0.012, 0.078 - Math.abs(i) * 0.012], [i * 0.25, -1, 0.35], 0.125, 0.034, [0, 0, -0.4], { ...Hh, front: [i * 0.2, 0, 1] }); s.mirror(() => { s.tube([[-0.09, 1.75, -0.03], [-0.20, 1.80, -0.05], [-0.25, 1.70, -0.06], [-0.24, 1.52, -0.05], [-0.28, 1.40, -0.02]], [0.028, 0.050, 0.052, 0.036, 0.003], { ...Hh, gu: 6, gv: 1 }); s.ball([-0.115, 1.775, -0.03], 0.026, glow('#ffd97a', H, 0.6)); s.tube([[-0.03, 1.77, 0.03], [-0.06, 1.87, 0.05], [-0.10, 1.93, 0.09]], [0.007, 0.005, 0.004], { color: T, w: H }); s.ball([-0.10, 1.935, 0.09], 0.016, glow(T, H, 1)); }); });
      s.mirror(() => { const y = J.chest[1] + 0.08; s.at([-0.03, y, -0.09], [0, 0.55, 0], 1, () => { for (const [P2, c] of [[[[0, 0], [-0.10, 0.16], [-0.30, 0.38], [-0.44, 0.40], [-0.46, 0.26], [-0.32, 0.08], [-0.10, -0.03]], T], [[[0, -0.02], [-0.16, -0.05], [-0.32, -0.14], [-0.33, -0.27], [-0.22, -0.30], [-0.07, -0.15]], '#c58aff']]) { s.plate(P2, 0.008, { color: c, w: C, fill: 0.10, glow: 0.05, inset: 0.012 }); for (const j of [2, 3, 4]) s.wire([[0, 0, 0], [P2[j][0] * 0.55, P2[j][1] * 0.5, 0], [P2[j][0] * 0.96, P2[j][1] * 0.96, 0]], 0.004, glow(c, C, 0.4)); } }); });
    },
  },
  witch: {
    weapon: ['witchstaff'], p: build({ sh: 0.92, leg: 0.98 }),
    dangles: (k) => [...dangles(robe(k, { r0: 0.13, r1: 0.31, y1: 0.05, cols: 6, segs: 3, zig: 4 })), { name: 'hat', parent: H, pts: [[0, k.J.head[1] + 0.36, -0.03], [0.02, k.J.head[1] + 0.47, -0.10], [0.05, k.J.head[1] + 0.50, -0.21]], stiff: 16, damp: 5, grav: 3 }],
    sculpt(s, k) {
      const V = '#a06aff', G = '#7affd0', D = '#7a58c8', { J } = k;
      legs(s, k, { c: D, r: 0.8, boot: '#6a8a5a' }); arms(s, k, { c: V, r: 0.80, fr: 0.95, hand: '#a8d890', hr: 1.05 }); torso(s, k, { c: V, belt: '#ffd97a', neck: '#a8d890' }); cloth(s, robe(k, { r0: 0.13, r1: 0.31, y1: 0.05, cols: 6, segs: 3, zig: 4 }), { color: V, hem: G });
      mirrorK(s, (K) => s.loft([[...mix(J.armFR, J.handR, 0.1), 0.055, 0.058], [...mix(J.armFR, J.handR, 0.6), 0.075, 0.085], [...mix(J.armFR, J.handR, 0.98), 0.095, 0.115]], { color: V, w: 'armF' + K, nu: 14, gu: 6, gv: 1, double: true })); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; s.tube([[Math.cos(a) * 0.16, J.armUR[1] + 0.06, Math.sin(a) * 0.13], [Math.cos(a + 0.5) * 0.22, J.armUR[1] + 0.09, Math.sin(a + 0.5) * 0.17], [Math.cos(a + 0.9) * 0.19, J.armUR[1] + 0.02, Math.sin(a + 0.9) * 0.17]], [0.016, 0.014, 0.003], { color: '#6fbf5a', w: C }); }
      onHead(s, k, () => {
        s.loft([[0, -0.05, 0.075, 0.006], [0, -0.01, 0.055, 0.040, 0.045, 0.05], [0, 0.07, 0.02, 0.082, 0.082, 0.085], [0, 0.15, 0, 0.098, 0.090, 0.10], [0, 0.22, 0, 0.088, 0.075, 0.09]], { color: '#a8d890', w: H, nu: 18, ...noGrid, fill: 0.24, sub: 3 }); s.tube([[0, 0.10, 0.085], [0, 0.06, 0.16], [0, 0.035, 0.175]], [0.020, 0.017, 0.005], { color: '#a8d890', w: H, fill: 0.24 }); eyes(s, { c: '#e0a0ff', y: 0.115, z: 0.088, dx: 0.038, w: 0.026, h: 0.014, slant: 0.35 }); s.tube([[-0.035, 0.015, 0.088], [0, 0.005, 0.102], [0.04, 0.026, 0.085]], 0.006, { color: '#5a2a5a', w: H, fill: 0.4 });
        s.lathe([[0.27, 0.155], [0.265, 0.165], [0.13, 0.19], [0.12, 0.23]], { color: V, w: H, nu: 24, gu: 12, double: true }); s.ring([0, 0.215, 0], 0.122, 0.014, glow('#ffd97a', H, 0.4)); s.mirror(() => { for (const z of [0.03, -0.03]) spike(s, [-0.09, 0.16, z], [-0.3, -1, z * 3], 0.32, 0.026, [0, 0, 0], { color: '#6fbf5a', w: H, front: [-1, 0, 0] }); });
        s.at([-0.10, 0.24, 0.06], [0.2, -0.6, 0.2], 1, () => { s.lathe([[0.05, 0.02], [0.055, 0.035], [0.03, 0.065], [0, 0.07]], { color: '#ff6fae', w: H, nu: 12, gu: 6 }); s.tube([[0, -0.02, 0], [0, 0.03, 0]], 0.013, { color: '#ffe0c8', w: H }); });
      });
      const q = k.d.hat.pts; s.loft([[0, J.head[1] + 0.20, 0, 0.125], [0, J.head[1] + 0.28, -0.01, 0.092], [...q[0], 0.060], [...q[1], 0.034], [...q[2], 0.003]], { color: V, w: { chain: [[H, J.head], ['hat0', q[0]], ['hat1', q[1]]], k: 0.05 }, nu: 16, gu: 8, gv: 2 });
    },
  },
  troll: {
    weapon: null, p: build({ sh: 1.62, torso: 1.08, arm: 1.34, leg: 0.76, hip: 1.35, hand: 1.7, ankle: 1.3, bulk: 1.6, headZ: 0.13 }),
    sculpt(s, k) {
      const B = '#b08458', M = '#5fd07a', { J } = k, cy = J.chest[1], bark = { gu: 8, gv: 2, line: 0.5 };
      legs(s, k, { c: B, r: 1.35, boot: B, br: 1.6, legStyle: bark }); arms(s, k, { c: B, r: 1.25, fr: 1.75, hand: B, hr: 2.2, armStyle: bark, pad: M, padR: 1.5 }); torso(s, k, { c: B, w: 1.5, d: 1.5, belly: 0.04, style: { ...bark, gu: 16 } });
      for (let i = 0; i < 11; i++) { const a = -0.3 - i / 10 * 2.6, r = 0.21; spike(s, [Math.cos(a) * r, cy + 0.16 + Math.sin(i * 1.7) * 0.03, Math.sin(a) * 0.17], [Math.cos(a) * 0.4, -1, Math.sin(a) * 0.4], 0.26 + (i % 3) * 0.05, 0.055, [0, 0, 0], { color: M, w: C, front: [Math.cos(a), 0, Math.sin(a)], flat: 0.3 }); }
      for (const [x, y, z, r, c] of [[-0.20, cy + 0.24, -0.08, 0.085, '#ff6fae'], [-0.10, cy + 0.27, -0.14, 0.06, '#c58aff'], [0.19, cy + 0.25, -0.10, 0.075, '#7affd0'], [0.10, cy + 0.10, -0.20, 0.06, '#ff6fae']]) s.at([x, y, z], [-0.4, 0, -x * 2], 1, () => { s.tube([[0, -0.06, 0], [0, 0.05, 0]], r * 0.28, { color: '#ffe0c8', w: C }); s.lathe([[r * 0.2, 0.03], [r, 0.02], [r * 0.95, 0.05], [r * 0.6, 0.05 + r * 0.5], [0, 0.05 + r * 0.65]], { color: c, w: C, nu: 14, gu: 8, glow: 0.12 }); });
      s.mirror(() => s.tube([[-0.22, cy + 0.18, -0.06], [-0.34, cy + 0.34, -0.10], [-0.32, cy + 0.50, -0.08]], [0.035, 0.022, 0.004], { color: B, w: C, gu: 4 }));
      onHead(s, k, () => { s.loft([[0, -0.10, 0.04, 0.07, 0.07], [0, -0.05, 0.05, 0.125, 0.115, 0.10], [0, 0.05, 0.03, 0.135, 0.11, 0.12], [0, 0.13, 0, 0.115, 0.09, 0.12], [0, 0.19, -0.02, 0.05, 0.04, 0.06]], { color: B, w: H, nu: 20, gu: 10, gv: 1 }); eyes(s, { c: '#ffd95a', y: 0.055, z: 0.128, dx: 0.052, w: 0.022, h: 0.016, slant: 0.3 }); s.tube([[-0.10, 0.092, 0.09], [0, 0.078, 0.135], [0.10, 0.092, 0.09]], [0.018, 0.026, 0.018], { color: M, w: H }); s.tube([[0, 0.05, 0.13], [0, 0.0, 0.20], [0, -0.03, 0.205]], [0.026, 0.036, 0.018], { color: B, w: H, gu: 4 }); s.mirror(() => { spike(s, [-0.06, -0.055, 0.125], [-0.15, 1, 0.2], 0.095, 0.020, [0, 0, 0], { color: '#fff0c0', w: H, fill: 0.5 }); spike(s, [-0.12, 0.05, -0.01], [-1, 0.3, -0.3], 0.16, 0.04, [0, 0, 0], { color: B, w: H }); s.tube([[-0.06, 0.15, -0.02], [-0.13, 0.27, -0.02], [-0.10, 0.38, 0.02]], [0.022, 0.015, 0.002], { color: B, w: H, gu: 4 }); }); for (let i = -3; i <= 3; i++) spike(s, [i * 0.03, -0.07, 0.10 - Math.abs(i) * 0.012], [i * 0.1, -1, 0.1], 0.17 - Math.abs(i) * 0.02, 0.03, [0, 0, 0], { color: M, w: H, front: [0, 0, 1] }); });
    },
  },
  mycelia: {
    weapon: ['queenstaff'], outline: 1.8, face: { iris: '#ffd97a', iris2: '#b0408a', brow: '#d05090', lash: '#4a1040', angry: 0.6, lip: '#e0407a' }, p: build({ sh: 0.96, torso: 0.98, leg: 1.14, arm: 1.04 }),
    dangles: (k) => [...dangles(robe(k, { r0: 0.115, r1: 0.52, y1: 0.03, cols: 8, segs: 4, folds: 8, pow: 1.5, phys: { stiff: 11 } })), ...dangles(cape(k, { name: 'veil', len: 1.1, cols: 4, segs: 5, w: 0.7, z: 0.09, flare: 1.2 }))],
    sculpt(s, k) {
      const P = '#ff5fa0', T = '#7affd0', V = '#b07aff', Y = '#ffd97a', SKN = '#ffc4d8', SK = { fill: 0.44, line: 0, color: SKN }, { J } = k;
      legs(s, k, { c: V, r: 0.8, boot: T }); arms(s, k, { c: SKN, r: 0.70, armStyle: { fill: 0.38, line: 0 }, brace: T, hand: SKN, hr: 0.92, handStyle: { fill: 0.4 } }); torso(s, k, { c: V, waist: 0.74, w: 0.94, belt: Y, neck: SKN, nr: 0.85 });
      cloth(s, robe(k, { r0: 0.115, r1: 0.52, y1: 0.03, cols: 8, segs: 4, folds: 8, pow: 1.5 }), { color: P, hem: Y }); cloth(s, cape(k, { name: 'veil', len: 1.1, cols: 4, segs: 5, w: 0.7, z: 0.09, flare: 1.2 }), { color: T, fill: 0.05 });
      mirrorK(s, (K) => { const a = J.armUR; s.at([a[0] - 0.01, a[1] + 0.03, 0], [0, 0, 0.5], 1, () => s.lathe([[0.035, -0.02], [0.105, -0.03], [0.115, 0.0], [0.07, 0.055], [0, 0.07]], { color: P, w: [['armU' + K, 0.5], [C, 0.5]], nu: 16, gu: 10 })); });
      for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i - 4.5) * 0.52; spike(s, [Math.cos(a) * 0.09, J.neck[1] - 0.03, Math.sin(a) * 0.075 - 0.01], [Math.cos(a), 0.75, Math.sin(a) - 0.3], 0.13, 0.035, [0, 0.1, 0], { color: Y, w: C, front: [0, 1, 0], flat: 0.25 }); }
      headSpace(s, k, 1.16, (wy) => {
        animeHead(s, wy, 1.16, SK); const L = { color: T, w: H, fill: 0.12, line: 0.8 }; s.sheet((u, v, o) => { const a = u * TAU, f = Math.max(0, Math.sin(a)), low = lerp(1.53, 1.675, Math.pow(f, 0.6)), yy = lerp(low, 1.78, Math.sin(v * Math.PI / 2)), r = Math.sqrt(Math.max(0, 1 - ((yy - 1.62) / 0.17) ** 2)); o.set(Math.cos(a) * 0.120 * r, yy, -0.008 + Math.sin(a) * 0.12 * r); }, { ...L, closed: true, nu: 24, nv: 8, gu: 12 });
        s.mirror(() => { for (const [x, z, l] of [[-0.098, 0.05, 0.42], [-0.115, 0.0, 0.55], [-0.095, -0.06, 0.62]]) s.tube([[x, 1.70, z], [x * 1.25, 1.58, z], [x * 1.15, 1.70 - l * 0.6, z - 0.03], [x * 1.5, 1.70 - l, z - 0.02]], [0.030, 0.034, 0.028, 0.002], { ...L, gu: 6, gv: 1, flat: 0.6 }); spike(s, [-0.02, 1.745, 0.085], [-0.75, -1, 0.2], 0.15, 0.036, [0, 0, -0.3], { ...L, front: [0, 0, 1] }); });
        s.at([0, 1.74, -0.02], [-0.10, 0, 0], 1, () => { s.lathe([[0.10, 0.0], [0.27, -0.035], [0.315, -0.01], [0.30, 0.06], [0.21, 0.17], [0.11, 0.27], [0.05, 0.36], [0, 0.40]], { color: P, w: H, nu: 30, gu: 16, sub: 3, fill: 0.15 }); s.ring([0, -0.024, 0], 0.285, 0.010, glow(Y, H, 0.8)); for (let i = 0; i < 11; i++) { const a = i * 2.4, y = 0.05 + (i % 4) * 0.055, r = 0.302 - (i % 4) * 0.046; s.ball([Math.cos(a) * r, y, Math.sin(a) * r], [0.03, 0.026, 0.03], glow('#fff4c8', H, 0.5)); } for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; s.wire([[Math.cos(a) * 0.27, -0.03, Math.sin(a) * 0.27], [Math.cos(a) * 0.272, -0.09 - (i % 3) * 0.035, Math.sin(a) * 0.272]], 0.004, glow(T, H, 0.7)); } });
      });
    },
  },

  // ================================================================ Aetherpolis
  sentry: {
    weapon: ['halberd'], p: build({ sh: 1.1, torso: 1.02 }),
    sculpt(s, k) {
      const A = '#8fa8f0', G = '#ffc45e', T = '#4fe0d8', D = '#5a6ab0', { J } = k, cy = J.chest[1];
      legs(s, k, { c: D, r: 0.72, greave: A, thigh: A, knee: G, boot: A, br: 1.1 }); arms(s, k, { c: D, r: 0.70, upper: A, brace: A, hand: G, hr: 1.05, pad: G, padR: 1.0 }); torso(s, k, { c: D, waist: 0.7 });
      s.lathe([[0.085, cy - 0.16], [0.125, cy - 0.10], [0.165, cy + 0.04], [0.175, cy + 0.12], [0.13, cy + 0.19], [0.06, cy + 0.215]], { color: A, w: C, nu: 20, gu: 10 }); for (let i = 0; i < 3; i++) s.mirror(() => s.tube([[0, cy + 0.08 - i * 0.045, 0.17 - i * 0.016], [-0.075, cy + 0.115 - i * 0.045, 0.145 - i * 0.014]], 0.009, glow(G, C, 0.5))); s.ring([0, J.hips[1] + 0.02, 0], 0.125, 0.026, { color: G, w: 'hips', gv: 12 });
      onHead(s, k, () => { s.lathe([[0.06, -0.05], [0.098, -0.04], [0.104, 0.07], [0.098, 0.13], [0.06, 0.19], [0, 0.205]], { color: A, w: H, nu: 18, gu: 9 }); s.at([0, 0.072, 0.088], [Math.PI / 2, 0, 0], 1, () => { s.ring([0, 0, 0], 0.058, 0.012, { color: G, w: H }); s.ball([0, 0, 0], [0.048, 0.018, 0.048], glow(T, H, 0.9)); s.ball([0, 0.016, 0], [0.016, 0.010, 0.016], glow('#ffffff', H, 1)); }); for (let i = 0; i < 3; i++) s.box([0, -0.012 - i * 0.012, 0.096], [0.075 - i * 0.014, 0.005, 0.012], glow(G, H, 0.5)); s.plate([[-0.012, 0.18], [0.012, 0.18], [0.006, 0.34], [-0.006, 0.34]], 0.16, { color: G, w: H }); s.ball([0, 0.36, 0], 0.024, glow('#ff7058', H, 1.1)); s.mirror(() => s.at([-0.105, 0.06, 0], [0, 0, Math.PI / 2], 1, () => { s.lathe([[0.042, 0], [0.036, 0.022], [0.014, 0.028], [0.010, 0.07]], { color: G, w: H, nu: 12, gu: 6 }); s.ring([0, 0.05, 0], 0.028, 0.005, glow(T, H, 0.6)); })); });
    },
  },
  gunner: {
    weapon: ['raygun'], p: build({ sh: 1.02 }), dangles: (k) => dangles(robe(k, { r0: 0.145, r1: 0.25, y1: 0.36, cols: 6, segs: 2, folds: 6 })),
    sculpt(s, k) {
      const B = '#d8965a', T = '#4fe0d8', D = '#7a6ab0', { J } = k, cy = J.chest[1];
      legs(s, k, { c: D, r: 0.9, boot: '#a06a4a', greave: '#a06a4a' }); arms(s, k, { c: B, r: 0.92, brace: '#a06a4a', hand: '#a06a4a' }); torso(s, k, { c: B, belt: '#ffc45e', buckle: T }); cloth(s, robe(k, { r0: 0.145, r1: 0.25, y1: 0.36, cols: 6, segs: 2, folds: 6 }), { color: B, hem: '#ffc45e' });
      s.mirror(() => s.plate([[-0.012, cy - 0.10], [-0.06, cy + 0.06], [-0.13, cy + 0.10], [-0.085, cy + 0.20], [-0.04, cy + 0.20]], 0.25, { color: '#ffb070', w: C })); s.lathe([[0.09, J.neck[1] - 0.035], [0.105, J.neck[1] + 0.045]], { color: B, w: C, nu: 18, gu: 8, double: true });
      onHead(s, k, () => { // fishbowl helmet with a lit visor band
        s.lathe([[0.085, -0.035], [0.105, -0.03], [0.105, -0.005], [0.09, 0.0]], { color: '#ffc45e', w: H, hard: true, nu: 18, gu: 9 }); s.ball([0, 0.115, 0], [0.128, 0.130, 0.128], { color: T, w: H, nu: 22, nv: 14, gu: 8, gv: 6, fill: 0.05, line: 0.55 }); eyes(s, { c: '#fff0b0', y: 0.12, z: 0.124, dx: 0.045, w: 0.028, h: 0.020, slant: 0.2 }); s.ring([0, 0.115, 0], 0.132, 0.010, { color: '#ffc45e', w: H }); s.at([0, 0.235, 0], [0, 0, 0], 1, () => { s.lathe([[0.04, 0], [0.03, 0.03], [0.012, 0.04], [0.010, 0.10]], { color: '#ffc45e', w: H, nu: 10, gu: 5 }); s.ball([0, 0.115, 0], 0.020, glow('#ff7058', H, 1.1)); }); s.mirror(() => s.tube([[-0.08, -0.02, -0.08], [-0.13, -0.08, -0.14], [-0.08, -0.18, -0.15]], 0.014, { color: '#ff7058', w: [[H, 0.4], [C, 0.6]], gu: 4 })); }); s.box([0, cy + 0.06, -0.15], [0.20, 0.24, 0.10], { color: D, w: C, g: [2, 3, 1] }); s.mirror(() => s.lathe([[0.03, cy - 0.06], [0.035, cy + 0.15], [0, cy + 0.19]], { color: '#ffc45e', w: C, c: [-0.06, 0, -0.21], nu: 10, gu: 5 }));
    },
  },
  bandit: {
    weapon: null, face: { iris: '#ffc45e', iris2: '#8a4a20', brow: '#7a4030', lash: '#3a1a18', angry: 0.8 }, p: build({ sh: 1.05, leg: 1.02 }),
    dangles: (k) => [{ name: 'sc', parent: C, pts: Array.from({ length: 6 }, (_, j) => [0.05, k.J.neck[1] - 0.02 - j * 0.035, -0.09 - j * 0.09]), stiff: 5, damp: 2.2, grav: 3, wind: 1.2 }],
    sculpt(s, k) {
      const L = '#c07048', R = '#ff6a50', T = '#4fe0d8', Y = '#ffc45e', { J } = k, cy = J.chest[1];
      legs(s, k, { c: '#8a86c8', r: 0.98, boot: L, greave: L, knee: Y }); arms(s, k, { c: L, r: 0.96, brace: Y, hand: '#8a5a4a', hr: 1.2 }); torso(s, k, { c: L, belt: Y, buckle: Y }); s.wire([[0, J.hips[1] + 0.08, 0.108], [0, cy, 0.122], [0, cy + 0.15, 0.104]], 0.006, glow(Y, C, 0.5)); s.mirror(() => s.tube([[-0.12, cy + 0.19, 0.05], [-0.10, cy + 0.05, 0.115], [-0.12, cy - 0.10, 0.06]], 0.013, { color: '#8a5a4a', w: C }));
      const q = k.d.sc.pts; s.ring([0, J.neck[1], 0], 0.074, 0.026, { color: R, w: C, gu: 3, gv: 10 }); s.loft(q.map((a, i) => [...a, 0.034 + i * 0.004, 0.007]), { color: R, w: { chain: [[C, [0, J.neck[1], 0]], ...q.slice(0, -1).map((a, i) => ['sc' + i, a])], k: 0.05 }, front: [0, 1, 0], nu: 8, gu: 4, gv: 1 });
      s.mirror(() => s.at([-0.075, cy + 0.04, -0.165], [0.08, 0, 0], 1, () => { s.lathe([[0.03, -0.22], [0.055, -0.17], [0.04, -0.13], [0.058, -0.08], [0.062, 0.08], [0.04, 0.17], [0, 0.23]], { color: T, w: C, nu: 14, gu: 7 }); s.ring([0, -0.22, 0], 0.036, 0.010, glow('#ff9a4a', C, 1.1)); s.plate([[-0.055, -0.08], [-0.16, -0.20], [-0.15, -0.08], [-0.055, 0.04]], 0.012, { color: Y, w: C }); })); s.box([0, cy + 0.05, -0.12], [0.10, 0.18, 0.06], { color: Y, w: C });
      headSpace(s, k, 1.14, (wy) => { animeHead(s, wy, 1.14, { fill: 0.42, line: 0, color: '#ffb890' }); s.sheet((u, v, o) => { const a = u * TAU, f = Math.max(0, Math.sin(a)), low = lerp(1.51, 1.668, Math.pow(f, 0.55)), yy = lerp(low, 1.79, Math.sin(v * Math.PI / 2)), r = Math.sqrt(Math.max(0, 1 - ((yy - 1.625) / 0.167) ** 2)); o.set(Math.cos(a) * 0.124 * r, yy, -0.006 + Math.sin(a) * 0.126 * r); }, { color: L, w: H, closed: true, nu: 26, nv: 8, gu: 10, gv: 3 }); s.at([0, 1.695, 0.098], [Math.PI / 2 - 0.35, 0, 0], 1, () => s.mirror(() => { s.ring([-0.045, 0, 0], 0.036, 0.011, { color: Y, w: H }); s.ball([-0.045, 0, 0], [0.032, 0.014, 0.032], glow(T, H, 0.6)); })); s.mirror(() => s.ball([-0.118, 1.585, -0.005], [0.022, 0.038, 0.034], { color: Y, w: H, nu: 10, nv: 6 })); s.plate([[-0.008, 1.77], [0.008, 1.77], [0.005, 1.87], [-0.005, 1.87]], 0.16, { color: R, w: H }); });
    },
  },
  golem: {
    weapon: null, p: build({ sh: 1.65, torso: 1.05, arm: 1.25, leg: 0.80, hip: 1.4, hand: 1.7, ankle: 1.35, bulk: 1.6, headZ: 0.03 }),
    sculpt(s, k) {
      const A = '#c8965a', D = '#7a86c0', T = '#4fe0d8', Y = '#ffd890', { J } = k, cy = J.chest[1], hy = J.hips[1];
      const lit = (x, y, z, w, h, W2) => s.box([x, y, z], [w, h, 0.012], glow(T, W2, 0.55));
      mirrorK(s, (K) => { const L = J.legR, N = J.shinR, F = J.footR; s.box([L[0], lerp(L[1], N[1], 0.45), 0], [0.16, 0.30, 0.18], { color: D, w: 'leg' + K, g: [2, 3, 2] }); s.box([N[0], lerp(N[1], F[1], 0.45), 0], [0.19, 0.30, 0.21], { color: A, w: 'shin' + K, g: [2, 4, 2], taper: 0.85 }); lit(N[0], lerp(N[1], F[1], 0.4), 0.108, 0.03, 0.18, 'shin' + K); s.box([F[0], 0.055, 0.04], [0.21, 0.11, 0.32], { color: D, w: 'foot' + K, g: [2, 1, 3], taper: 0.8 }); });
      s.box([0, hy + 0.03, 0], [0.32, 0.14, 0.24], { color: D, w: 'hips', g: [4, 1, 3] }); s.box([0, J.spine[1] + 0.05, 0], [0.26, 0.14, 0.20], { color: A, w: 'spine', g: [4, 2, 3] });
      s.box([0, cy + 0.04, 0], [0.50, 0.20, 0.33], { color: A, w: C, g: [8, 2, 5] }); s.box([0, cy + 0.17, 0], [0.42, 0.08, 0.28], { color: D, w: C, g: [8, 1, 5] }); s.box([0, cy + 0.23, 0], [0.30, 0.06, 0.22], { color: A, w: C, g: [6, 1, 4] }); for (let i = -3; i <= 3; i++) lit(i * 0.062, cy + 0.04, 0.167, 0.022, 0.15 - Math.abs(i) * 0.028, C); for (let i = -2; i <= 2; i++) s.plate([[i * 0.05 - 0.012, cy - 0.055], [i * 0.05 + 0.012, cy - 0.055], [i * 0.075 + 0.016, cy + 0.135], [i * 0.075 - 0.016, cy + 0.135]], 0.355, { color: Y, w: C, outline: false, line: 0 });
      arms(s, k, { c: D, r: 1.05, fr: 1.2 }); mirrorK(s, (K) => { const a = J.armUR, W2 = [['armU' + K, 0.6], [C, 0.4]]; for (const [y, w, h] of [[0.0, 0.24, 0.12], [0.085, 0.18, 0.06], [0.13, 0.12, 0.05]]) s.box([a[0] - 0.05, a[1] + y, 0], [w, h, w * 1.1], { color: y ? A : D, w: W2, g: [3, 1, 3] }); spike(s, [a[0] - 0.05, a[1] + 0.15, 0], [0, 1, 0], 0.20, 0.022, [0, 0, 0], { color: Y, w: W2 }); });
      s.mirror((sd) => { const K = sd < 0 ? 'R' : 'L', E = J.armFR, W = J.handR, m = mix(E, W, 0.6), an = 0.70; s.at(m, [0, 0, -an], 1, () => s.box([0, 0, 0], [0.19, 0.26, 0.20], { color: A, w: 'armF' + K, g: [3, 4, 3], taper: 0.8 })); s.at(mix(E, W, 1.42), [0, 0, -an], 1, () => { s.box([0, 0, 0], [0.18, 0.17, 0.22], { color: D, w: 'hand' + K, g: [1, 1, 4] }); }); });
      onHead(s, k, () => { s.box([0, 0.04, 0], [0.17, 0.13, 0.17], { color: A, w: H, g: [4, 2, 3] }); s.box([0, 0.125, 0], [0.13, 0.05, 0.13], { color: D, w: H, g: [3, 1, 3] }); s.box([0, 0.17, 0], [0.08, 0.045, 0.08], { color: A, w: H, g: [2, 1, 2] }); spike(s, [0, 0.18, 0], [0, 1, 0], 0.24, 0.02, [0, 0, 0], { color: Y, w: H, glow: 0.3 }); eyes(s, { c: T, y: 0.055, z: 0.090, dx: 0.042, w: 0.028, h: 0.014, slant: 0.2, turn: 0 }); for (let i = 0; i < 3; i++) lit(0, 0.02 - i * 0.014, 0.088, 0.07 - i * 0.015, 0.005, H); });
    },
  },
  mayor: {
    weapon: ['mayorcane'], outline: 1.9, p: build({ sh: 1.55, torso: 1.12, arm: 1.12, leg: 0.88, hip: 1.35, hand: 1.35, ankle: 1.15, bulk: 1.7, headZ: 0.03 }),
    dangles: (k) => dangles({ ...cape(k, { name: 'tails', len: 0.72, cols: 4, segs: 4, w: 0.72, z: 0.19, flare: 0.3 }), parent: 'hips', f: (u, v) => { const a = (u - 0.5) * 2; return [-a * 0.21 * (1 + v * 0.2), k.J.hips[1] + 0.12 - v * (0.62 + 0.12 * Math.abs(a)) + Math.max(0, 1 - Math.abs(a) * 5) * 0.22 * v, -0.19 - 0.02 * v]; } }),
    sculpt(s, k) {
      const S = '#7a6ae0', I = '#a8b4e8', Y = '#ffc45e', R = '#ff7058', T = '#4fe0d8', { J } = k, cy = J.chest[1], hy = J.hips[1], tails = { ...cape(k, { name: 'tails', cols: 4, segs: 4 }), parent: 'hips', f: (u, v) => { const a = (u - 0.5) * 2; return [-a * 0.21 * (1 + v * 0.2), hy + 0.12 - v * (0.62 + 0.12 * Math.abs(a)) + Math.max(0, 1 - Math.abs(a) * 5) * 0.22 * v, -0.19 - 0.02 * v]; } };
      legs(s, k, { c: '#6a78c0', r: 1.18, boot: I, br: 1.35, greave: I }); arms(s, k, { c: S, r: 1.22, fr: 1.3, brace: I, hand: I, hr: 1.6, pad: Y, padR: 1.35 }); torso(s, k, { c: S, w: 1.42, d: 1.55, belly: 0.075, belt: Y }); cloth(s, tails, { color: S, hem: Y });
      s.sheet((u, v, o) => { const y = lerp(hy + 0.10, cy + 0.17, v), hw = lerp(0.11, 0.05, v), t = Math.sin(clampPi(v)); const x = (0.5 - u) * 2 * hw; o.set(x, y, 0.21 + t * 0.075 - x * x * 1.6 - Math.max(0, v - 0.6) * 0.16); }, { color: R, w: { chain: [['hips', J.hips], ['spine', J.spine], [C, J.chest]], k: 0.07 }, nu: 10, nv: 10, gu: 2, gv: 5, fill: 0.14 }); for (let i = 0; i < 4; i++) { const v = 0.15 + i * 0.2; s.ball([0, lerp(hy + 0.10, cy + 0.17, v), 0.222 + Math.sin(clampPi(v)) * 0.075 - Math.max(0, v - 0.6) * 0.16], 0.016, glow(Y, i > 1 ? C : 'spine', 0.7)); }
      s.tube([[-0.13, cy + 0.02, 0.22], [-0.05, cy - 0.05, 0.29], [0.03, cy + 0.0, 0.285]], 0.007, glow(Y, C, 0.5)); s.wire([[0.17, cy + 0.21, 0.08], [0.02, cy + 0.02, 0.29], [-0.16, hy + 0.12, 0.20]], 0.02, { color: T, w: C, glow: 0.25, fill: 0.2 });
      onHead(s, k, () => {
        s.loft([[0, -0.08, 0.03, 0.09, 0.09, 0.08, 2.8], [0, -0.01, 0.03, 0.125, 0.118, 0.10, 2.8], [0, 0.08, 0.01, 0.112, 0.104, 0.105, 2.4], [0, 0.16, 0, 0.098, 0.088, 0.10], [0, 0.20, 0, 0.07, 0.06]], { color: I, w: H, nu: 22, gu: 8, gv: 1, fill: 0.15 }); s.box([0, -0.055, 0.10], [0.17, 0.075, 0.09], { color: I, w: H, g: [6, 2, 1], taper: 1.06 }); s.mirror(() => s.tube([[0, 0.030, 0.142], [-0.06, 0.026, 0.138], [-0.13, 0.056, 0.10], [-0.165, 0.10, 0.08]], [0.022, 0.026, 0.016, 0.003], { color: Y, w: H, gu: 6 }));
        eyes(s, { c: R, y: 0.095, z: 0.110, dx: 0.046, w: 0.022, h: 0.014, slant: 0.35 }); s.at([-0.048, 0.092, 0.118], [Math.PI / 2, 0, 0], 1, () => s.ring([0, 0, 0], 0.034, 0.008, glow(Y, H, 0.7))); s.wire([[-0.08, 0.08, 0.115], [-0.13, -0.02, 0.09], [-0.11, -0.10, 0.09]], 0.004, glow(Y, H, 0.5)); s.tube([[-0.09, 0.128, 0.08], [0, 0.118, 0.118], [0.09, 0.128, 0.08]], [0.011, 0.015, 0.011], { color: Y, w: H });
        s.at([0, 0.165, -0.01], [-0.08, 0, 0.07], 1, () => { s.lathe([[0.19, 0], [0.19, 0.016], [0.115, 0.018], [0.108, 0.12], [0.125, 0.27], [0, 0.275]], { color: S, w: H, hard: true, nu: 22, gu: 11 }); s.lathe([[0.118, 0.03], [0.116, 0.085]], { color: R, w: H, nu: 22, gu: 11, gv: 1, fill: 0.2 }); gear(s, [0.0, 0.06, 0.12], 0.038, 0.014, 8, { color: Y, w: H }); });
      });
    },
  },

  // ================================================================ Starfall Armada
  legion: {
    weapon: ['rifle'], p: build({ sh: 1.12 }), dangles: (k) => dangles(cape(k, { len: 0.55, cols: 3, segs: 3, w: 0.62, z: 0.12 })),
    sculpt(s, k) {
      const A = '#6a80e8', D = '#4a5298', R = '#ff5a4a', { J } = k;
      legs(s, k, { c: D, r: 0.92, greave: A, thigh: A, knee: R, boot: A }); arms(s, k, { c: D, r: 0.90, brace: A, upper: A, hand: D, pad: A, padR: 1.12, pad2: R }); torso(s, k, { c: D, waist: 0.9, belt: R }); plateChest(s, k, { c: A, gem: R }); cloth(s, cape(k, { len: 0.55, cols: 3, segs: 3, w: 0.62, z: 0.12 }), { color: '#b03a50' });
      onHead(s, k, () => { // beetle helm: tall crest, four slit eyes
        s.loft([[0, -0.05, 0.06, 0.03, 0.03], [0, 0.0, 0.04, 0.075, 0.075, 0.075], [0, 0.09, 0.012, 0.104, 0.100, 0.105], [0, 0.18, -0.01, 0.100, 0.085, 0.115], [0, 0.26, -0.04, 0.06, 0.05, 0.085], [0, 0.29, -0.06, 0.003]], { color: A, w: H, nu: 20, gu: 6, gv: 1 }); for (const [y, dx, w] of [[0.125, 0.045, 0.030], [0.088, 0.032, 0.020]]) eyes(s, { c: R, y, z: 0.112 - dx * 0.2, dx, w, h: 0.008, slant: 0.45 }); s.plate([[0.10, 0.14], [0.06, 0.30], [-0.08, 0.40], [-0.17, 0.30], [-0.08, 0.27], [-0.02, 0.22]].map(([a, b]) => [a, b]), 0.02, { color: R, w: H, glow: 0.1 }); s.mirror(() => { spike(s, [-0.09, 0.06, 0.05], [-0.5, -0.5, 1], 0.14, 0.028, [0.4, 0, 0], { color: D, w: H }); spike(s, [-0.10, 0.12, -0.02], [-0.8, 0.8, -0.8], 0.17, 0.03, [0, 0, 0], { color: A, w: H }); });
      });
    },
  },
  acolyte: {
    weapon: ['crescent'], p: build({ sh: 0.98, leg: 1.04 }), dangles: (k) => [...dangles(robe(k, { r0: 0.135, r1: 0.27, y1: 0.26, cols: 6, segs: 3, zig: 3 })), ...dangles(cape(k, { len: 0.7, cols: 3, segs: 3, w: 0.8, z: 0.10 }))],
    sculpt(s, k) {
      const R = '#e84a5a', D = '#8a5ac8', Y = '#ffc24a';
      legs(s, k, { c: D, r: 0.86, boot: '#6a5ab0', greave: Y }); arms(s, k, { c: D, r: 0.82, brace: Y, hand: '#6a5ab0', pad: R, padR: 0.95 }); torso(s, k, { c: R, belt: Y, waist: 0.92 }); cloth(s, robe(k, { r0: 0.135, r1: 0.27, y1: 0.26, cols: 6, segs: 3, zig: 3 }), { color: R, hem: Y }); cloth(s, cape(k, { len: 0.7, cols: 3, segs: 3, w: 0.8, z: 0.10 }), { color: D });
      onHead(s, k, () => { // smooth porcelain mask under a tall cowl
        s.loft([[0, -0.035, 0.065, 0.008], [0, 0.01, 0.055, 0.052, 0.052, 0.05], [0, 0.09, 0.03, 0.078, 0.078, 0.07], [0, 0.17, 0.015, 0.075, 0.070, 0.07], [0, 0.21, 0.01, 0.04, 0.04]], { color: '#ffd8a0', w: H, nu: 18, ...noGrid, fill: 0.26 }); eyes(s, { c: '#ff4a4a', y: 0.105, z: 0.106, dx: 0.034, w: 0.024, h: 0.007, slant: -0.25 }); s.wire([[0, 0.20, 0.08], [0, 0.13, 0.112], [0, 0.01, 0.110]], 0.005, glow(R, H, 0.6)); s.mirror(() => s.wire([[-0.034, 0.085, 0.108], [-0.036, 0.02, 0.09]], 0.004, glow(R, H, 0.6)));
        s.sheet((u, v, o) => { const a = lerp(0.72, TAU - 0.72, u) + Math.PI / 2, t = v * Math.PI * 0.5, r = 0.130; o.set(Math.cos(a) * r * Math.cos(t * 0.98), -0.06 + Math.sin(t) * 0.40, -0.014 + Math.sin(a) * r * 1.05 * Math.cos(t * 0.98) - Math.sin(t) * 0.02); }, { color: R, w: H, nu: 22, nv: 10, gu: 8, gv: 4, double: true }); s.at([0, 0.27, 0.05], [0, 0, 0], 1, () => { s.ring([0, 0, -0.03], 0.075, 0.009, glow(Y, H, 0.4)); s.ball([0, 0.0, 0.045], 0.018, glow(Y, H, 1)); });
      });
    },
  },
  siege: {
    weapon: null, p: build({ sh: 1.65, torso: 1.0, arm: 1.2, leg: 0.80, hip: 1.45, hand: 1.6, ankle: 1.4, bulk: 1.6, headZ: 0.05 }),
    sculpt(s, k) {
      const A = '#6a90e0', D = '#5058a0', R = '#ff5a4a', Y = '#ffc24a', { J } = k, cy = J.chest[1];
      legs(s, k, { c: D, r: 1.2, greave: A, thigh: A, knee: Y, boot: A, br: 1.6 }); arms(s, k, { c: D, r: 1.15, fr: 1.5, brace: A, upper: A, hand: D, hr: 1.95 }); torso(s, k, { c: D, w: 1.35, d: 1.25, belt: Y });
      s.loft([[0, cy - 0.10, 0.01, 0.18, 0.16, 0.15, 2.6], [0, cy, 0.015, 0.25, 0.21, 0.19, 2.8], [0, cy + 0.13, 0.01, 0.28, 0.21, 0.20, 2.8], [0, cy + 0.22, 0, 0.21, 0.15, 0.16, 2.5], [0, cy + 0.25, 0, 0.10, 0.08]], { color: A, w: C, nu: 24, gu: 8, gv: 1, sub: 3 }); s.at([0, cy + 0.05, 0.215], [Math.PI / 2, 0, 0], 1, () => { s.ring([0, 0, 0], 0.07, 0.014, { color: Y, w: C }); s.ball([0, 0, 0], [0.058, 0.02, 0.058], glow(R, C, 0.9)); });
      mirrorK(s, (K) => { const a = J.armUR, W2 = [['armU' + K, 0.35], [C, 0.65]]; s.ball([a[0] - 0.03, a[1] + 0.03, 0], [0.14, 0.13, 0.15], { color: A, w: W2, nu: 16, nv: 9 }); s.at([a[0] - 0.02, a[1] + 0.20, -0.03], [Math.PI / 2 - 0.1, 0, 0], 1, () => { for (const [x, z] of [[-0.045, -0.035], [0.045, -0.035], [-0.045, 0.035], [0.045, 0.035]]) { s.lathe([[0.038, -0.14], [0.038, 0.16], [0.028, 0.16], [0.026, 0.10]], { color: D, w: W2, c: [x, 0, z], hard: true, nu: 10, gu: 5 }); s.ball([x, 0.13, z], [0.025, 0.012, 0.025], glow(R, W2, 0.9)); } s.box([0, -0.05, 0], [0.20, 0.10, 0.17], { color: Y, w: W2, g: [2, 1, 2] }); }); });
      onHead(s, k, () => { s.loft([[0, -0.06, 0.02, 0.07, 0.07], [0, 0.0, 0.02, 0.105, 0.105, 0.09], [0, 0.07, 0, 0.10, 0.09, 0.10], [0, 0.12, -0.02, 0.05, 0.04, 0.05]], { color: A, w: H, nu: 18, gu: 8, gv: 1 }); for (let i = -1; i <= 1; i++) s.ball([i * 0.045, 0.035, 0.112 - Math.abs(i) * 0.014], [0.015, 0.015, 0.010], glow(R, H, 1.4)); s.plate([[-0.012, 0.09], [0.012, 0.09], [0, 0.24]], 0.10, { color: Y, w: H }); });
    },
  },
  probe: {
    float: 1, p: build({}),
    sculpt(s, k) {
      const A = '#6aa8ff', R = '#ff5a4a', Y = '#ffc24a', c = k.J.chest;
      s.at(c, [0, 0, 0], 1, () => {
        s.lathe([[0, -0.22], [0.10, -0.10], [0.17, 0.0], [0.10, 0.10], [0, 0.22]], { color: A, w: C, hard: true, nu: 8, gu: 8 }); s.at([0, 0, 0.12], [Math.PI / 2, 0, 0], 1, () => { s.lathe([[0.095, -0.02], [0.09, 0.04], [0.06, 0.05]], { color: Y, w: C, hard: true, nu: 14, gu: 7 }); s.ball([0, 0.04, 0], [0.056, 0.02, 0.056], glow(R, C, 1.3)); }); s.at([0, 0, 0], [0.35, 0, 0.2], 1, () => { s.ring([0, 0, 0], 0.30, 0.012, { color: Y, w: C, glow: 0.3 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; s.at([0, 0, 0], [0, a, 0], 1, () => s.plate([[0.29, -0.03], [0.29, 0.03], [0.42, 0]], 0.02, { color: A, w: C })); } });
        for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; s.tube([[Math.cos(a) * 0.05, -0.12, Math.sin(a) * 0.05], [Math.cos(a) * 0.16, -0.24, Math.sin(a) * 0.16], [Math.cos(a) * 0.12, -0.40, Math.sin(a) * 0.12]], [0.016, 0.013, 0.003], { color: A, w: C, gu: 3 }); }
      });
    },
  },
  vharos: {
    weapon: ['voidmaul'], outline: 1.9, p: build({ sh: 1.42, torso: 1.08, leg: 1.04, arm: 1.10, hip: 1.12, hand: 1.15, bulk: 1.35 }),
    dangles: (k) => [...dangles(cape(k, { len: 1.18, cols: 5, segs: 5, z: 0.15, flare: 0.75, scallop: 6 })), ...dangles(panel(k, { name: 'tab', len: 0.62, z: 0.155, w: 0.22 }))],
    sculpt(s, k) {
      const A = '#6a78e8', D = '#4a4a98', R = '#ff5a4a', Y = '#ffc24a', V = '#a04ae0', { J } = k;
      legs(s, k, { c: D, r: 1.06, greave: A, thigh: A, knee: Y, boot: A, br: 1.15 }); arms(s, k, { c: D, r: 1.1, brace: A, upper: A, hand: D, hr: 1.25, pad: A, padR: 1.5, pad2: Y }); torso(s, k, { c: D, w: 1.12, d: 1.15, belt: Y, buckle: R }); plateChest(s, k, { c: A, d: 1.18, gem: R });
      cloth(s, cape(k, { len: 1.18, cols: 5, segs: 5, z: 0.15, flare: 0.75, scallop: 6 }), { color: V, hem: R }); cloth(s, panel(k, { name: 'tab', len: 0.62, z: 0.155, w: 0.22 }), { color: V, hem: Y });
      mirrorK(s, (K) => { const a = J.armUR; for (let i = 0; i < 3; i++) spike(s, [a[0] - 0.07, a[1] + 0.06, -0.02], [-1, 0.5 + i * 0.65, -0.25], 0.30 - i * 0.04, 0.045, [0, 0.35, 0], { color: i % 2 ? Y : A, w: [['armU' + K, 0.5], [C, 0.5]], front: [0, 0, 1] }); }); s.mirror(() => s.wire([[-0.04, J.chest[1] - 0.02, 0.158], [-0.12, J.chest[1] + 0.10, 0.145], [-0.17, J.chest[1] + 0.16, 0.10]], 0.007, glow(R, C, 0.7)));
      onHead(s, k, () => {
        s.loft([[0, -0.05, 0.06, 0.012], [0, 0.0, 0.045, 0.058, 0.062, 0.065], [0, 0.09, 0.012, 0.098, 0.098, 0.10], [0, 0.19, 0, 0.100, 0.092, 0.11], [0, 0.26, -0.02, 0.06, 0.055, 0.075], [0, 0.28, -0.02, 0.003]], { color: A, w: H, nu: 20, gu: 6, gv: 1, fill: 0.12 }); eyes(s, { c: R, y: 0.115, z: 0.100, dx: 0.042, w: 0.034, h: 0.011, slant: 0.5 }); s.plate([[-0.008, -0.03], [0.008, -0.03], [0.018, 0.10], [0, 0.20], [-0.018, 0.10]], 0.235, { color: Y, w: H }); s.mirror(() => { s.tube([[-0.09, 0.19, 0.0], [-0.20, 0.27, 0.02], [-0.25, 0.40, 0.0], [-0.19, 0.56, -0.06]], [0.036, 0.032, 0.022, 0.002], { color: Y, w: H, gu: 4, gv: 2 }); spike(s, [-0.05, 0.23, 0.05], [-0.25, 1, 0.1], 0.24, 0.030, [0, 0, -0.2], { color: A, w: H }); spike(s, [-0.085, 0.03, 0.06], [-0.35, -1, 0.35], 0.13, 0.026, [0, 0, 0], { color: Y, w: H }); }); s.ball([0, 0.225, 0.082], [0.020, 0.028, 0.014], glow(R, H, 1.2)); spike(s, [0, 0.25, 0.03], [0, 1, 0], 0.34, 0.032, [0, 0, -0.25], { color: Y, w: H });
      });
    },
  },
};
function clampPi(v) { return Math.min(1, Math.max(0, v)) * Math.PI * 0.86; }

// shields sit on the left hand
const SHIELDS = {
  kite: (s) => { s.sheet((u, v, o) => { const y = lerp(-0.42, 0.30, v), w = v > 0.55 ? 0.23 * Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.55) / 0.62, 2) * 0.55)) : 0.23 * Math.sin((v / 0.55) * Math.PI / 2 * 0.98 + 0.03), x = (0.5 - u) * 2 * w; o.set(x, y, 0.05 - x * x * 1.3); }, { color: '#7fa8e8', nu: 12, nv: 12, gu: 4, gv: 5, double: true, fill: 0.16 }); s.plate([[-0.025, -0.26], [0.025, -0.26], [0.025, 0.02], [0.13, 0.02], [0.13, 0.07], [0.025, 0.07], [0.025, 0.22], [-0.025, 0.22], [-0.025, 0.07], [-0.13, 0.07], [-0.13, 0.02], [-0.025, 0.02]], 0.12, { color: '#ffcf6a', glow: 0.2 }); },
  riot: (s) => { s.sheet((u, v, o) => { const a = (u - 0.5) * 1.5; o.set(-Math.sin(a) * 0.36, lerp(-0.50, 0.46, v), Math.cos(a) * 0.36 - 0.28); }, { color: '#38e0ff', nu: 12, nv: 4, gu: 6, gv: 8, double: true, fill: 0.05, line: 0.5 }); s.box([0, 0.24, 0.095], [0.30, 0.05, 0.02], { color: '#b6ff4a', glow: 0.7, outline: false }); s.box([0, 0, 0.03], [0.05, 0.6, 0.05], { color: '#8f7bff' }); },
};
import { Sculpt } from './sculpt.js';
const models = {}, shields = {};
export function castModel(id) {
  if (!models[id]) { const c = CAST[id]; if (!c) throw new Error('no such character: ' + id); models[id] = makeModel({ ...c, face: c.face ? faceTexture(c.face) : null }); models[id].cast = c; }
  return models[id];
}
export function shieldGeo(id) { if (!shields[id]) { const s = new Sculpt(null); SHIELDS[id](s); shields[id] = s.geometry(); } return shields[id]; }

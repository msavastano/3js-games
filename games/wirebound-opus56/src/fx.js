// Effects: sparks, weapon trails, floor telegraphs, rings, shots, pickups and breakable props.
import * as THREE from 'three';
import { Sculpt, TAU } from './sculpt.js';
import { wireMaterial, shared } from './wire.js';
import { spike } from './hero.js';
import { weapon } from './weapons.js';

const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };
const END = '\n#include <colorspace_fragment>\n';
const _c = new THREE.Color(), _v = new THREE.Vector3();

// ---------------------------------------------------------------- sparks: glowing streaks along their velocity
class Sparks {
  constructor(scene, n = 520) {
    this.n = n; this.i = 0; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const A = (k, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.p = A('aP', 4); this.v = A('aV', 4); this.c = A('aC', 4); for (let i = 0; i < n; i++) this.p.array[i * 4 + 3] = -99; g.instanceCount = n;
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: { uT: shared.uTime, uRes: shared.uRes }, vertexShader: `attribute vec4 aP, aV, aC; uniform float uT; uniform vec2 uRes; varying vec3 vC; varying vec2 vQ; void main(){ float a = uT - aP.w, k = a / aV.w; vQ = vec2(position.x, position.y); if (k < 0.0 || k > 1.0) { gl_Position = vec4(2.0); return; } float dr = 1.0 / (1.0 + a * 2.2); vec3 p = aP.xyz + aV.xyz * a * dr; p.y -= 7.0 * a * a * aC.w; p.y = max(p.y, 0.02); vec3 q = p - (aV.xyz * dr - vec3(0.0, 14.0 * a * aC.w, 0.0)) * 0.035 * (1.0 - k * 0.5); vec4 s0 = projectionMatrix * viewMatrix * vec4(p, 1.0), s1 = projectionMatrix * viewMatrix * vec4(q, 1.0); vec2 d = (s0.xy / s0.w - s1.xy / s1.w) * vec2(uRes.x / uRes.y, 1.0); d = length(d) > 1e-5 ? normalize(d) : vec2(0.0, 1.0); vec4 s = mix(s1, s0, position.y); s.xy += vec2(-d.y, d.x) * position.x * 0.0042 * (1.0 - k) * s.w * vec2(uRes.y / uRes.x, 1.0) * (9.0 / s.w + 0.4); gl_Position = s; vC = aC.rgb * (1.0 - k * k); }`, fragmentShader: `varying vec3 vC; varying vec2 vQ; void main(){ vec2 q = clamp(vQ, vec2(-1.0, 0.0), vec2(1.0)); gl_FragColor = vec4(max(vC, 0.0) * (0.35 + 0.65 * q.y) * (1.0 - q.x * q.x * 0.6), 1.0); /* at multisampled edges varyings overshoot their range, so clamp them */${END}}` })); this.m.frustumCulled = false; scene.add(this.m);
  }
  add(x, y, z, vx, vy, vz, life, col, grav = 1, b = 1.4) { const i = this.i++ % this.n; this.p.array.set([x, y, z, shared.uTime.value], i * 4); this.v.array.set([vx, vy, vz, life], i * 4); _c.set(col); this.c.array.set([_c.r * b, _c.g * b, _c.b * b, grav], i * 4); this.dirty = true; }
  burst(x, y, z, n, col, o = {}) { const sp = o.speed ?? 6; for (let i = 0; i < n; i++) { const a = Math.random() * TAU, e = (Math.random() - 0.3) * 1.8, s = sp * (0.35 + Math.random() * 0.8); this.add(x, y, z, Math.cos(a) * Math.cos(e) * s + (o.dx ?? 0) * sp * (0.5 + Math.random()), Math.sin(e) * s + (o.up ?? 1.5), Math.sin(a) * Math.cos(e) * s * 0.6, (o.life ?? 0.45) * (0.5 + Math.random()), Array.isArray(col) ? col[i % col.length] : col, o.grav ?? 1); } }
  flush() { if (this.dirty) { this.p.needsUpdate = this.v.needsUpdate = this.c.needsUpdate = true; this.dirty = false; } }
}

// ---------------------------------------------------------------- weapon trails, all in one mesh
const TS = 44, TK = 14, TM = 14; // rows drawn, samples kept, trails
const spline = (a, b, c, d, u) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
class Trails {
  constructor(scene) {
    this.t = Array.from({ length: TM }, () => ({ n: 0, a: [], col: new THREE.Color(), owner: null })); const V = TM * TS * 2; this.pos = new Float32Array(V * 3); this.col = new Float32Array(V * 3); this.uv = new Float32Array(V * 2); const idx = []; for (let m = 0; m < TM; m++) for (let i = 0; i < TS - 1; i++) { const b = (m * TS + i) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('tint', new THREE.BufferAttribute(this.col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2)); g.setIndex(idx);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, vertexShader: 'attribute vec3 tint; varying vec3 vC; varying vec2 vU; void main(){ vC = tint; vU = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec3 vC; varying vec2 vU; void main(){ float e = clamp(vU.x, 0.0, 1.0); float edge = smoothstep(0.55, 1.0, e); float l = smoothstep(0.90, 0.97, e) + 0.5 * smoothstep(0.02, 0.0, abs(fract(e * 4.0) - 0.5) - 0.46); gl_FragColor = vec4(max(vC, 0.0) * vU.y * vU.y * (0.05 + 0.30 * edge * edge + 0.8 * l), 1.0);${END}}` })); this.m.frustumCulled = false; scene.add(this.m);
  }
  push(owner, base, tip, color) { let t = this.t.find((q) => q.owner === owner) ?? this.t.find((q) => !q.owner) ?? this.t[0]; if (t.owner !== owner) { t.owner = owner; t.a.length = 0; } t.col.set(color); t.a.unshift([base.x, base.y, base.z, tip.x, tip.y, tip.z, 1]); if (t.a.length > TK) t.a.pop(); }
  update(dt) {
    let k = 0, any = false; for (const t of this.t) { for (const p of t.a) p[6] -= dt * 6.5; while (t.a.length && t.a.at(-1)[6] <= 0) t.a.pop(); if (!t.a.length) t.owner = null; const n = t.a.length;
      for (let i = 0; i < TS; i++, k++) { // a smooth curve through the few places the blade was seen
        const o = k * 6; if (n < 2) { this.pos.fill(0, o, o + 6); this.uv.fill(0, k * 4, k * 4 + 4); continue; } any = true;
        const f = (i / (TS - 1)) * (n - 1), j = Math.min(n - 2, Math.floor(f)), u = f - j, A = t.a[Math.max(0, j - 1)], B = t.a[j], C = t.a[j + 1], D = t.a[Math.min(n - 1, j + 2)]; for (let q = 0; q < 6; q++) this.pos[o + q] = spline(A[q], B[q], C[q], D[q], u);
        const a = Math.max(0, B[6] + (C[6] - B[6]) * u) * (1 - i / (TS - 1)); this.col.set([t.col.r, t.col.g, t.col.b, t.col.r, t.col.g, t.col.b], o); this.uv.set([0, a, 1, a], k * 4);
      }
    }
    this.m.visible = any; if (any) for (const n of ['position', 'tint', 'uv']) this.g.attributes[n].needsUpdate = true;
  }
}

// ---------------------------------------------------------------- floor marks: telegraphs and rings
const markFrag = `uniform vec3 uCol; uniform float uK, uType, uA, uT, uPx; uniform vec2 uS; varying vec2 vU;
float ln(float d, float w){ float f = max(fwidth(d), 1e-4); return 1.0 - smoothstep(w - 0.6, w + 0.6, abs(d) / f); }
void main(){ vec2 p = vU * uS; float w = 1.1 * uPx, a = 0.0;
  if (uType < 0.5) { float r = length(p), R = uS.x * 0.94; if (r > R + 0.05) discard; float an = atan(p.y, p.x); a = ln(r - R, w * 1.3) + ln(r - R * uK, w) * 0.8 + step(r, R * uK) * 0.16 + 0.07; a += ln(fract(an / 6.2832 * 8.0 + uT * 0.4) - 0.5, w) * step(R * 0.80, r) * step(r, R) * 0.8; }
  else if (uType < 1.5) { float y = abs(vU.y); a = ln(y - 0.92, w * 1.3) + 0.07 + step(y, uK * 0.92) * 0.15; float ch = fract(p.x * 0.7 - uT * 2.5 - y * 0.6); a += ln(ch - 0.5, w) * step(y, 0.9) * 0.35; }
  else if (uType < 2.5) { float r = length(p), R = uS.x * 0.9; float d = r - R * uK; a = exp(-d * d * 16.0) * 0.7 + ln(d, w * 1.8) + ln(d + 0.16, w) * 0.5; if (r > R * uK + 0.6) discard; }
  else if (uType < 3.5) { float x = vU.x * 0.5 + 0.5, y = abs(vU.y); a = ln(y - 0.9, w) * 0.8 + 0.05 + step(x, uK) * 0.16; float ch = fract(p.x * 0.9 + y * 0.9 * uS.y - uT * 3.0); a += ln(ch - 0.5, w * 1.2) * step(y, 0.88) * 0.7; a *= smoothstep(0.0, 0.1, x); }
  else { float r = length(p), R = uS.x * 0.9; a = ln(r - R, w) * (0.7 + 0.3 * sin(uT * 4.0)) + exp(-r * r * 5.0) * 0.22 + ln(r - R * 0.72, w) * 0.35 * step(0.0, sin(atan(p.y, p.x) * 8.0 + uT * 2.0)); if (r > R + 0.08) discard; }
  gl_FragColor = vec4(uCol * max(a, 0.0) * uA, 1.0);${END}}`;
class Marks {
  constructor(scene, n = 30) { this.pool = Array.from({ length: n }, () => { const m = new THREE.Mesh(Marks.g ??= new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...ADD, uniforms: { uCol: { value: new THREE.Color() }, uK: { value: 0 }, uType: { value: 0 }, uA: { value: 1 }, uS: { value: new THREE.Vector2(1, 1) }, uT: shared.uTime, uPx: shared.uPx }, vertexShader: 'varying vec2 vU; void main(){ vU = vec2(position.x, position.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: markFrag })); m.visible = false; m.renderOrder = 2; scene.add(m); return m; }); this.n = 0; this.rings = []; }
  begin() { this.n = 0; }
  put(type, x, z, sx, sz, k, col, a = 1, rot = 0) { const m = this.pool[this.n++]; if (!m) return; const u = m.material.uniforms; m.visible = true; m.position.set(x, 0.025 + this.n * 0.0006, z); m.scale.set(sx, 1, sz); m.rotation.y = rot; u.uType.value = type; u.uK.value = k; u.uCol.value.set(col); u.uA.value = a; u.uS.value.set(sx, sz); }
  ring(x, z, r, col, life = 0.5, a = 1) { this.rings.push({ x, z, r, col, t: 0, life, a }); }
  end(dt) { for (const r of this.rings) { r.t += dt; const k = r.t / r.life; if (k < 1) this.put(2, r.x, r.z, r.r * 1.1, r.r * 1.1, 1 - Math.pow(1 - k, 2.4), r.col, (1 - k) * 1.3 * r.a); } this.rings = this.rings.filter((r) => r.t < r.life); for (let i = this.n; i < this.pool.length; i++) this.pool[i].visible = false; }
}

// ---------------------------------------------------------------- small models: shots, pickups, props
const glow = (c, g = 1.2) => ({ color: c, glow: g, outline: false, gu: 0, gv: 0, line: 0, fill: 0.3 });
const SHOT = {
  arrow: (s) => { s.wire([[-0.42, 0, 0], [0.32, 0, 0]], 0.012, { color: '#e8c890', glow: 0.7 }); spike(s, [0.28, 0, 0], [1, 0, 0], 0.17, 0.05, [0, 0, 0], { color: '#c8ffd8', glow: 0.7 }); for (const a of [0, 2.1, 4.2]) s.at([-0.36, 0, 0], [a, 0, 0], 1, () => s.plate([[-0.10, 0], [0.04, 0], [-0.02, 0.08], [-0.13, 0.08]], 0.008, { color: '#ff7fb0', glow: 0.5 })); },
  bolt: (s) => { s.ball([0, 0, 0], [0.16, 0.06, 0.06], glow('#ffc070', 1.4)); s.ring([0, 0, 0], 0.11, 0.014, glow('#ff7a3a')); },
  laser: (s) => s.loft([[-0.45, 0, 0, 0.004], [-0.2, 0, 0, 0.035], [0.2, 0, 0, 0.042], [0.34, 0, 0, 0.004]], { front: [0, 1, 0], ...glow('#ff5a78', 1.6), nu: 8 }),
  orb: (s) => { s.ball([0, 0, 0], 0.13, glow('#ff7a8a', 1.3)); for (const r of [0, 1.05, 2.1]) s.at([0, 0, 0], [r, r * 0.7, 0], 1, () => s.ring([0, 0, 0], 0.22, 0.012, glow('#ffd0a0'))); },
  petal: (s) => { for (let i = 0; i < 4; i++) s.at([0, 0, 0], [0, 0, i * TAU / 4], 1, () => s.plate([[0, 0.02], [0.09, 0.11], [0.05, 0.22], [-0.05, 0.22], [-0.09, 0.11]], 0.03, { color: '#ff8ac8', glow: 0.6 })); s.ball([0, 0, 0], 0.05, glow('#ffe08a', 1.4)); },
  hex: (s) => { s.lathe([[0, -0.2], [0.14, 0], [0, 0.2]], { color: '#c58aff', glow: 0.7, hard: true, nu: 6, gu: 6 }); s.ring([0, 0, 0], 0.24, 0.014, glow('#7affd0')); },
  ring: (s) => s.at([0, 0, 0], [0, 0, Math.PI / 2], 1, () => { s.ring([0, 0, 0], 0.17, 0.026, glow('#66fff0', 1.4)); s.ring([0, 0.10, 0], 0.11, 0.016, glow('#ffc45e', 1)); }),
  wave: (s, color) => { s.sheet((u, v, o) => { const a = (u - 0.5) * 2.5, r = 0.95 - (1 - v) * 0.30 * Math.cos(a * 1.2); o.set(Math.cos(a) * r - 0.75, Math.sin(a) * r, 0); }, { nu: 18, nv: 3, gu: 0, gv: 3, color, glow: 0.35, line: 1, fill: 0.1, double: true, outline: false }); },
};
const heartF = (u, v, o) => { const a = u * TAU, t = (v - 0.5) * Math.PI, r = Math.cos(t); const hx = 16 * Math.sin(a) ** 3, hy = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a); o.set(hx * 0.016 * Math.pow(r, 0.7), hy * 0.016 * Math.pow(r, 0.7) + 0.03, Math.sin(t) * 0.13); };
const PICK = {
  heart: (s) => s.sheet(heartF, { closed: true, nu: 28, nv: 10, gu: 8, gv: 4, color: '#ff5470', fill: 0.35, glow: 0.12, line: 0.8 }),
  feast: (s) => { s.lathe([[0.02, -0.17], [0.33, -0.15], [0.36, -0.11]], { color: '#8ab4ff', nu: 20, gu: 10, double: true }); s.ball([0, 0.0, 0], [0.22, 0.15, 0.16], { color: '#ffb14a', fill: 0.35, line: 0.6 }); s.mirror(() => { s.ball([-0.17, -0.02, 0.08], [0.10, 0.075, 0.07], { color: '#ffb14a', fill: 0.35 }); s.tube([[-0.24, 0.01, 0.10], [-0.35, 0.07, 0.12]], [0.022, 0.028], { color: '#fff0d8', fill: 0.5 }); }); },
  shield: (s) => { s.plate([[0, -0.32], [0.18, -0.16], [0.25, 0.06], [0.24, 0.24], [0.12, 0.23], [0, 0.29], [-0.12, 0.23], [-0.24, 0.24], [-0.25, 0.06], [-0.18, -0.16]], 0.10, { color: '#46b8ff', fill: 0.28, glow: 0.06, inset: 0.045 }); s.plate([[0, -0.16], [0.09, -0.05], [0.12, 0.10], [0, 0.14], [-0.12, 0.10], [-0.09, -0.05]], 0.14, { color: '#c0ecff', fill: 0.4, glow: 0.2 }); },
  fury: (s) => { for (const [x, l, w, c] of [[0, 0.62, 0.17, '#ff7a2f'], [-0.10, 0.42, 0.12, '#ff5a3a'], [0.10, 0.46, 0.12, '#ff5a3a'], [0, 0.38, 0.10, '#ffe06a']]) spike(s, [x, -0.24, c === '#ffe06a' ? 0.07 : 0], [x * 1.2, 1, 0], l, w, [-x * 1.4, 0, 0], { color: c, prof: [0.45, 1, 0.8, 0.4, 0], glow: 0.35, flat: 0.7, front: [0, 0, 1], nu: 10 }); },
  life: (s) => { const P = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + Math.PI / 2, r = i % 2 ? 0.14 : 0.32; P.push([Math.cos(a) * r, Math.sin(a) * r]); } s.plate(P, 0.12, { color: '#7dff8a', fill: 0.3, glow: 0.2, inset: 0.04 }); },
};
const PROP = {
  bloomvale: [(s) => { s.lathe([[0.30, 0], [0.38, 0.4], [0.30, 0.85], [0, 0.86]], { color: '#d09a5a', nu: 14, gu: 10, gv: 2 }); for (const y of [0.15, 0.70]) s.ring([0, y, 0], 0.345, 0.02, { color: '#8ab0f0' }); }, (s) => { s.box([0, 0.35, 0], [0.7, 0.7, 0.7], { color: '#d09a5a', g: [3, 3, 3] }); s.box([0, 0.35, 0.36], [0.74, 0.1, 0.04], { color: '#ffcf6a' }); }],
  cogsmoke: [(s) => { s.lathe([[0.32, 0], [0.32, 0.8], [0.2, 0.92], [0, 0.94]], { color: '#e0a050', nu: 14, gu: 8, gv: 2 }); s.ring([0, 0.4, 0], 0.33, 0.025, { color: '#5fd8d0' }); }, (s) => { s.box([0, 0.35, 0], [0.75, 0.7, 0.6], { color: '#b0765a', g: [4, 2, 3] }); s.tube([[-0.2, 0.7, 0], [-0.2, 0.95, 0], [0.2, 0.95, 0], [0.2, 0.7, 0]], 0.04, { color: '#e0a050' }); }],
  neonspire: [(s) => { s.box([0, 0.5, 0], [0.62, 1.0, 0.5], { color: '#8f7bff', g: [2, 4, 2] }); s.box([0, 0.62, 0.26], [0.44, 0.44, 0.03], glow('#38e0ff', 0.5)); s.box([0, 0.2, 0.26], [0.44, 0.08, 0.03], glow('#ff4fb0', 0.8)); }, (s) => { s.lathe([[0.32, 0], [0.32, 0.85]], { color: '#8f7bff', hard: true, nu: 6, gu: 6, gv: 3 }); s.lathe([[0.32, 0.85], [0, 0.86]], { color: '#8f7bff', hard: true, nu: 6 }); s.ring([0, 0.45, 0], 0.32, 0.03, glow('#b6ff4a', 0.8)); }],
  glimmerwood: [(s) => { s.lathe([[0.2, 0], [0.17, 0.4], [0.2, 0.5]], { color: '#ffe0c8', nu: 12, gu: 6 }); s.lathe([[0.18, 0.42], [0.42, 0.40], [0.44, 0.52], [0.28, 0.80], [0, 0.90]], { color: '#c58aff', nu: 18, gu: 10 }); }, (s) => { s.ball([0, 0.38, 0], [0.36, 0.38, 0.36], { color: '#7affd0', gu: 8, gv: 5 }); s.tube([[0, 0.74, 0], [0.08, 0.9, 0], [0.2, 0.92, 0]], 0.03, { color: '#4fc08a' }); }],
  aetherpolis: [(s) => { for (const [y, w] of [[0.15, 0.75], [0.42, 0.58], [0.66, 0.40]]) s.box([0, y, 0], [w, 0.28, w * 0.8], { color: '#ffc45e', g: [4, 1, 3] }); }, (s) => { s.lathe([[0.30, 0], [0.22, 0.2], [0.30, 0.75], [0.36, 0.85]], { color: '#4fe0d8', nu: 14, gu: 10, gv: 2 }); spike(s, [0, 0.8, 0], [0, 1, 0], 0.4, 0.12, [0, 0, 0], { color: '#ff7058' }); }],
  starfall: [(s) => { s.box([0, 0.38, 0], [0.8, 0.76, 0.65], { color: '#6aa8ff', g: [2, 2, 2], taper: 0.88 }); s.box([0, 0.4, 0.31], [0.4, 0.08, 0.05], glow('#ff5a4a', 0.9)); }, (s) => { s.lathe([[0.26, 0], [0.32, 0.1], [0.32, 0.8], [0.26, 0.9], [0, 0.92]], { color: '#ffc24a', nu: 12, gu: 8, gv: 1 }); s.ring([0, 0.45, 0], 0.325, 0.03, glow('#5affc0', 0.7)); }],
};
const cache = new Map(); const geo = (k, f) => { if (!cache.has(k)) { const s = new Sculpt(null); f(s); cache.set(k, s.geometry()); } return cache.get(k); };

export class FX {
  constructor(scene) {
    this.scene = scene; this.sparks = new Sparks(scene); this.trails = new Trails(scene); this.marks = new Marks(scene); this.mat = wireMaterial({ fog: 0 }); this.shots = new Map(); this.picks = new Map(); this.props = new Map(); this.debris = []; this.glow = new Map();
    this.beamG = new THREE.CylinderGeometry(0.34, 0.42, 2.6, 18, 1, true).translate(0, 1.3, 0); this.bolts = []; this.boltG = new THREE.BufferGeometry(); this.boltP = new Float32Array(6 * 10 * 6 * 3); this.boltG.setAttribute('position', new THREE.BufferAttribute(this.boltP, 3)); this.boltM = new THREE.LineSegments(this.boltG, new THREE.LineBasicMaterial({ color: '#9af0ff' })); this.boltM.frustumCulled = false; this.boltM.visible = false; scene.add(this.boltM);
    this.bubble = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), new THREE.ShaderMaterial({ ...ADD, side: THREE.FrontSide, uniforms: { uA: { value: 0 }, uT: shared.uTime, uPx: shared.uPx }, vertexShader: 'varying vec3 vN, vV, vP; void main(){ vP = position; vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-m.xyz); gl_Position = projectionMatrix * m; }', fragmentShader: `varying vec3 vN, vV, vP; uniform float uA, uT, uPx; float hx(vec2 p){ vec2 r = vec2(1.0, 1.7320508), h = r * 0.5; vec2 a = mod(p, r) - h, b = mod(p - h, r) - h; vec2 g = abs(dot(a, a) < dot(b, b) ? a : b); return 0.5 - max(dot(g, normalize(r)), g.x); } void main(){ float f = 1.0 - clamp(dot(vN, vV), 0.0, 1.0); vec2 p = vec2(atan(vP.x, vP.z) * 2.2, vP.y * 3.4); float d = hx(p), l = 1.0 - smoothstep(0.0, 1.6, d / max(fwidth(d), 1e-4)); float s = 0.5 + 0.5 * sin(vP.y * 5.0 - uT * 5.0); gl_FragColor = vec4(vec3(0.18, 0.62, 1.0) * uA * (f * f * f * 0.8 + l * (0.05 + 0.30 * f) * (0.5 + 0.5 * s)), 1.0);${END}}` })); this.bubble.visible = false; scene.add(this.bubble);
  }
  reset(era) { for (const M of [this.shots, this.picks, this.props]) { for (const o of M.values()) o.removeFromParent(); M.clear(); } this.era = era; this.marks.rings.length = 0; for (const d of this.debris) d.m.removeFromParent(); this.debris.length = 0; }
  _sync(map, list, make, upd) { const seen = new Set(); for (const q of list) { seen.add(q.id); let o = map.get(q.id); if (!o) { o = make(q); map.set(q.id, o); this.scene.add(o); } upd(o, q); } for (const [id, o] of map) if (!seen.has(id)) { o.removeFromParent(); o.traverse((c) => { if (c.material && c.material !== this.mat) c.material.dispose(); }); map.delete(id); } }
  update(dt, g) {
    const t = shared.uTime.value;
    this._sync(this.shots, g.shots, (q) => new THREE.Mesh(geo('s' + q.kind + (q.kind === 'wave' ? q.color : ''), (k) => SHOT[q.kind](k, q.color)), this.mat), (m, q) => { m.position.set(q.x, q.y, q.z); const spin = { petal: 9, hex: 5, orb: 3 }[q.kind]; m.rotation.set(0, -Math.atan2(q.vz, q.vx), spin ? t * spin : 0, 'YXZ'); if (Math.random() < 0.5) this.sparks.add(q.x, q.y, q.z, -q.vx * 0.1 + Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5, 0.3, { arrow: '#c8ffd8', bolt: '#ff9a4a', laser: '#ff5a78', orb: '#ff8a7a', petal: '#ff8ac8', hex: '#c58aff', ring: '#66fff0', wave: q.color }[q.kind], 0, 0.8); });
    this._sync(this.picks, g.pickups, (q) => { const h = new THREE.Group(), w = q.kind === 'weapon' ? g.era.weapons[q.weapon] : null, m = new THREE.Mesh(w ? weapon(w.id, w.len).geo : geo('p' + q.kind, PICK[q.kind]), this.mat); if (w) { m.position.y = -w.len * 0.4; h.userData.tilt = 0.35; } h.add(m); const col = w ? w.color : { heart: '#ff5470', feast: '#ffb14a', shield: '#46b8ff', fury: '#ff7a2f', life: '#7dff8a' }[q.kind]; const b = new THREE.Mesh(this.beamG, new THREE.ShaderMaterial({ ...ADD, uniforms: { uC: { value: new THREE.Color(col) }, uT: shared.uTime, uA: { value: w ? 0.55 : 0.30 } }, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec2 vU; uniform vec3 uC; uniform float uT, uA; void main(){ float l = step(0.86, fract(vU.x * 12.0 + uT * 0.15)); gl_FragColor = vec4(uC * uA * max(0.0, 1.0 - vU.y) * max(0.0, 1.0 - vU.y) * (0.35 + l * 0.8), 1.0);${END}}` })); const o = new THREE.Group(); o.add(h, b); o.userData = { h, col, spin: w ? 1.4 : 1.8 }; return o; }, (o, q) => { const u = o.userData, k = Math.min(1, q.t / 0.45); o.position.set(q.x, 0, q.z); u.h.position.y = 0.72 + Math.sin(t * 2.6 + q.id) * 0.07 + Math.sin(k * Math.PI) * 0.9; u.h.rotation.set(0, Math.sin(t * u.spin + q.id) * (q.kind === 'weapon' ? 3.1 : 0.7), u.h.userData.tilt ?? 0); u.h.scale.setScalar(0.4 + 0.6 * k); this.marks.put(4, q.x, q.z, 0.62, 0.62, 0, u.col, 0.9); });
    this._sync(this.props, g.props.filter((p) => p.hp > 0 && Math.abs(p.x - g.hero.x) < 22), (q) => new THREE.Mesh(geo('o' + g.era.id + q.kind, PROP[g.era.id][q.kind]), this.mat), (m, q) => { m.position.set(q.x, 0, q.z); m.rotation.y = q.id; });
    for (const d of this.debris) { d.t += dt; d.v.y -= 16 * dt; d.m.position.addScaledVector(d.v, dt); if (d.m.position.y < 0.05) { d.m.position.y = 0.05; d.v.y *= -0.35; d.v.x *= 0.7; d.v.z *= 0.7; } d.m.rotation.x += d.v.z * dt * 3; d.m.rotation.z -= d.v.x * dt * 3; d.m.scale.setScalar(d.s * Math.max(0.001, 1 - Math.max(0, d.t - 0.7) * 2)); if (d.t > 1.2) d.m.removeFromParent(); } this.debris = this.debris.filter((d) => d.t <= 1.2);
    for (const z of g.hazards) { // telegraphs fill up, then go off
      const k = Math.min(1, z.t / z.delay), hot = z.boss ? '#ff4a5a' : '#ff7a4a', pre = z.t < z.delay;
      if (z.type === 'circle') { if (pre) this.marks.put(0, z.x, z.z, z.r * 1.06, z.r * 1.06, k, hot, 0.75 + 0.25 * k); } else if (z.type === 'lane') { if (pre) this.marks.put(1, (z.x0 + z.x1) / 2, z.z, (z.x1 - z.x0) / 2, z.w * 1.08, k, hot, 0.8); else this.marks.put(1, (z.x0 + z.x1) / 2, z.z, (z.x1 - z.x0) / 2, z.w * 1.08, 1, '#ffd0a0', 2.4 * (1 - (z.t - z.delay) / z.life)); }
      else if (z.type === 'ring') { if (pre) this.marks.put(0, z.x, z.z, 0.9, 0.9, k, hot, 0.8); else { const R = 0.5 + (z.t - z.delay) * 8.5; this.marks.put(2, z.x, z.z, (R + 0.7) * 1.1, (R + 0.7) * 1.1, R / (R + 0.7) / 0.99, hot, 1.5); } } else if (z.type === 'dash') this.marks.put(3, z.x + z.dir * z.len / 2, z.z, z.len / 2, z.w, k, hot, 0.9, z.dir < 0 ? Math.PI : 0);
    }
    this.marks.end(dt); this.trails.update(dt); this.sparks.flush();
    if (this.bolts.length) { this.boltP.fill(0); let n = 0; for (const b of this.bolts) { b.t -= dt; if (b.t <= 0) continue; for (let r = 0; r < 2; r++) { let px = b.a[0], py = b.a[1], pz = b.a[2]; for (let i = 1; i <= 9; i++) { const k = i / 9, j = i < 9 ? 0.22 : 0, x = b.a[0] + (b.b[0] - b.a[0]) * k + (Math.random() - 0.5) * j, y = b.a[1] + (b.b[1] - b.a[1]) * k + (Math.random() - 0.5) * j * 2, z = b.a[2] + (b.b[2] - b.a[2]) * k; if (n * 3 + 6 <= this.boltP.length) { this.boltP.set([px, py, pz, x, y, z], n * 3); n += 2; } px = x; py = y; pz = z; } } } this.bolts = this.bolts.filter((b) => b.t > 0); this.boltG.setDrawRange(0, n); this.boltG.attributes.position.needsUpdate = true; this.boltM.visible = n > 0; } else this.boltM.visible = false;
  }
  begin() { this.marks.begin(); }
  bolt(a, b) { if (this.bolts.length < 6) this.bolts.push({ a, b, t: 0.22 }); }
  smash(p, era) { const c = era.pal.b; this.sparks.burst(p.x, 0.5, p.z, 22, [c, era.pal.a, '#ffffff'], { speed: 5, up: 2 }); for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(geo('bit', (s) => s.box([0, 0, 0], [0.24, 0.07, 0.16], { color: c })), this.mat); m.position.set(p.x, 0.5, p.z); this.scene.add(m); this.debris.push({ m, v: _v.set((Math.random() - 0.5) * 7, 3 + Math.random() * 3, (Math.random() - 0.5) * 4).clone(), t: 0, s: 0.7 + Math.random() * 0.7 }); } }
}

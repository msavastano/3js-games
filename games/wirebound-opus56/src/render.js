// Renderer: camera, sky, reflective floor, restrained bloom, adaptive resolution.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { shared } from './wire.js';

export const GLOW = { soft: [0.30, 0.55, 0.62], strong: [0.75, 0.7, 0.35], off: [0, 0.5, 1] };
const NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h22(vec2 p){ float n = h21(p); return vec2(n, h21(p + n)); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float ln(float d, float w){ float f = max(fwidth(d), 1e-4); return (1.0 - smoothstep(w - 0.6, w + 0.6, abs(d) / f)); }
float gl(float g, float w){ float f = max(fwidth(g), 1e-4); return (1.0 - smoothstep(w - 0.6, w + 0.6, abs(fract(g - 0.5) - 0.5) / f)) * clamp(1.5 - f * 2.5, 0.0, 1.0); }
`;
const FLOORS = { flags: 0, bricks: 1, hex: 2, moss: 3, deco: 4, deck: 5 };

const floorFrag = /* glsl */`
uniform sampler2D uRefl; uniform vec2 uRes; uniform vec3 uBase, uLine, uAccent, uFog; uniform float uTime, uPx, uReflAmt, uKind; uniform vec4 uBlobs[16]; uniform vec4 uRip[6]; uniform vec2 uFogRange, uBand;
varying vec3 vW; varying float vDepth;
${NOISE}
float pat(vec2 p, float w, out float cell) {
  cell = 0.0;
  if (uKind < 0.5) { vec2 q = p / vec2(1.7, 1.15); q.x += 0.5 * mod(floor(q.y), 2.0) + 0.13 * sin(floor(q.y) * 7.0); cell = h21(floor(q)); return max(gl(q.x, w), gl(q.y, w)); }
  if (uKind < 1.5) { vec2 q = p / vec2(1.0, 0.5); q.x += 0.5 * mod(floor(q.y), 2.0); cell = h21(floor(q)); return max(gl(q.x, w), gl(q.y, w)) * 0.8 + ln(abs(p.y + 0.4) - 1.1, w) + ln(abs(p.y + 0.4) - 1.25, w); }
  if (uKind < 2.5) { vec2 q = p * 0.95, r = vec2(1.0, 1.7320508), h = r * 0.5; vec2 a = mod(q, r) - h, b = mod(q - h, r) - h; vec2 g = dot(a,a) < dot(b,b) ? a : b; vec2 id = q - g; cell = h21(floor(id * 4.0 + 0.5)); g = abs(g); float d = max(dot(g, normalize(r)), g.x) - 0.5; float f = max(fwidth(q.x) , 1e-4); return 1.0 - smoothstep(w - 0.5, w + 0.8, abs(d) / f); }
  if (uKind < 3.5) { vec2 q = p * 0.8 + 0.3 * vec2(sin(p.y * 1.3), cos(p.x * 1.1)); vec2 i = floor(q), f = fract(q); float a = 9.0, b = 9.0; vec2 bi = i; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = h22(i + g) * 0.85; float d = length(g + o - f); if (d < a) { b = a; a = d; bi = i + g; } else if (d < b) b = d; } cell = h21(bi); return ln(b - a - 0.02, w); }
  if (uKind < 4.5) { vec2 q = p / vec2(2.4, 1.2); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = vec2(fract(q.x) - 0.5, fract(q.y)) * vec2(2.4, 1.2); float r = length(f); cell = h21(floor(q)); float fan = r < 1.2 ? max(gl(r / 0.3, w), gl(atan(f.x, f.y + 0.001) * 2.5464, w) * step(0.3, r)) : 0.0; return max(fan * 0.9, 0.0) + gl(p.y / 3.3 + 0.12, w); }
  vec2 q = p / vec2(3.0, 1.65); cell = h21(floor(q)); vec2 f = (fract(q) - 0.5) * vec2(3.0, 1.65), g = abs(f); float in_ = max(ln(g.x - 1.28, w) * step(g.y, 0.60), ln(g.y - 0.60, w) * step(g.x, 1.28)); return max(max(gl(q.x, w), gl(q.y, w)), in_ * 0.7);
}
void main() {
  vec2 p = vW.xz; if (uKind > 4.5 && p.y < -8.4) discard; // the hangar floor ends where space begins
  float w = 0.55 * uPx, cell; float l = min(1.0, pat(p, w, cell));
  float inBand = smoothstep(0.0, 0.5, p.y - uBand.x) * smoothstep(0.0, 0.5, uBand.y - p.y);
  vec3 c = uBase * (0.75 + 0.5 * cell) * mix(0.55, 1.0, inBand);
  float pool = 0.5 + 0.5 * vn(p * 0.35 + 3.0);
  c += uLine * l * mix(0.10, 0.26, inBand) * (0.55 + 0.45 * pool);
  if (uKind > 4.5) { float s = ln(abs(p.y + 0.4) - 2.9, 1.6 * uPx); c += uAccent * s * 0.35; c += uAccent * 0.5 * smoothstep(0.93, 1.0, sin(p.x * 0.8 - uTime * 3.0)) * s; }
  if (uKind > 1.5 && uKind < 2.5) c += uAccent * smoothstep(0.985, 1.0, cell) * 0.12 * (0.6 + 0.4 * sin(uTime * 2.0 + cell * 90.0)) * (1.0 - l);
  if (uKind > 2.5 && uKind < 3.5) c += uAccent * smoothstep(0.94, 1.0, cell) * 0.045 * (0.6 + 0.4 * sin(uTime + cell * 60.0));
  c += uAccent * (ln(p.y - uBand.x, w * 1.8) + ln(p.y - uBand.y, w * 1.8)) * 0.35;
  // reflection: a mirrored render, blurred a little more with distance from the contact point
  if (uReflAmt > 0.0) {
    vec2 s = gl_FragCoord.xy / uRes; s.y = 1.0 - s.y; vec2 o = (vec2(vn(p * 5.0), vn(p * 5.0 + 9.0)) - 0.5) * 0.006; float k = 1.6 / uRes.y;
    vec3 r = texture2D(uRefl, s + o).rgb * 0.36 + texture2D(uRefl, s + o + vec2(k, -2.5 * k)).rgb * 0.24 + texture2D(uRefl, s + o + vec2(-k, -5.0 * k)).rgb * 0.22 + texture2D(uRefl, s + o + vec2(0.0, -8.5 * k)).rgb * 0.18;
    c += min(r, vec3(1.2)) * uReflAmt * (0.6 + 0.4 * pool) * (1.0 - l * 0.4);
  }
  for (int i = 0; i < 16; i++) { vec4 b = uBlobs[i]; if (b.w <= 0.0) continue; vec2 d = (p - b.xy) / vec2(b.z, b.z * 0.62); float r = dot(d, d); c *= 1.0 - b.w * exp(-r * 1.9); }
  for (int i = 0; i < 6; i++) { vec4 r = uRip[i]; if (r.w <= 0.0) continue; float d = length(p - r.xy) - r.z; float a = exp(-d * d * 7.0) * r.w; c += (uLine * l * 2.2 + uAccent * 0.10) * a; }
  float fog = clamp((vDepth - uFogRange.x) / (uFogRange.y - uFogRange.x), 0.0, 1.0); c = mix(c, uFog, fog);
  if (!(c.r + c.g + c.b >= 0.0)) c = vec3(0.0);
  gl_FragColor = vec4(clamp(c, 0.0, 6.0), 1.0);
  #include <colorspace_fragment>
}`;

const SKIES = { bloomvale: 0, cogsmoke: 1, neonspire: 2, glimmerwood: 3, aetherpolis: 4, starfall: 5 };
const skyFrag = /* glsl */`
uniform vec3 uA, uB, uSun, uC; uniform float uTime, uKind, uAspect, uScroll, uPx; varying vec2 vUv;
${NOISE}
float stars(vec2 p, float n){ vec2 i = floor(p * n), f = fract(p * n) - 0.5; float h = h21(i); vec2 o = (h22(i) - 0.5) * 0.7; float d = length(f - o); return smoothstep(0.10, 0.0, d) * step(0.90, h) * (0.5 + 0.5 * sin(uTime * (1.0 + h * 3.0) + h * 90.0)); }
void main() {
  vec2 p = vec2((vUv.x - 0.5) * uAspect, vUv.y); float y = clamp((p.y - 0.42) / 0.58, 0.0, 1.0);
  vec3 c = mix(uB, uA, smoothstep(0.0, 0.75, y)); vec2 q = p + vec2(uScroll * 0.02, 0.0);
  c += uSun * stars(q + 7.0, 34.0) * 0.5 * smoothstep(0.05, 0.6, y) + uSun * stars(q, 17.0) * 0.6 * smoothstep(0.1, 0.7, y);
  float w = 0.6 * uPx;
  if (uKind < 0.5) { vec2 m = p - vec2(0.42 - uScroll * 0.002, 0.80); float r = length(m), R = 0.105; if (r < R) { vec2 s = m / R; float z = sqrt(max(0.0, 1.0 - dot(s, s))); vec2 g = vec2(atan(s.x, z), asin(clamp(s.y, -1.0, 1.0))) * 2.5; c = uSun * 0.10 + uSun * 0.35 * max(gl(g.x, w), gl(g.y, w)); } c += uSun * (ln(r - R, w * 1.6) * 0.8 + 0.10 * exp(-max(0.0, r - R) * 9.0)); }
  else if (uKind < 1.5) { float n = vn(q * vec2(3.0, 9.0) + vec2(uTime * 0.03, 0.0)) * 0.6 + vn(q * vec2(7.0, 20.0) - vec2(uTime * 0.05, 0.0)) * 0.4; c += uB * 0.8 * smoothstep(0.45, 0.8, n) * (1.0 - y); c += uB * gl(n * 7.0, w * 0.8) * 0.20 * (1.0 - y * 0.6); vec2 m = p - vec2(-0.35, 0.60); float r = length(m); c += uSun * (0.22 * exp(-r * 6.0) + ln(r - 0.13, w * 1.5) * 0.35); }
  else if (uKind < 2.5) { vec2 m = p - vec2(0.25 - uScroll * 0.002, 0.62); float r = length(m), R = 0.24; float band = step(0.0, sin((m.y - 0.02) * 95.0) + 0.2 + m.y * 7.0); if (r < R) c = mix(c, mix(uSun, vec3(1.0, 0.75, 0.35), smoothstep(-0.1, 0.2, m.y)) * 0.34, band); c += uSun * (0.10 * exp(-max(0.0, r - R) * 7.0) + ln(r - R, w * 1.4) * 0.6); }
  else if (uKind < 3.5) { for (int i = 0; i < 3; i++) { float fi = float(i); float cv = 0.72 + fi * 0.07 + 0.05 * sin(q.x * (3.0 + fi) + uTime * 0.25 + fi * 2.0) + 0.02 * sin(q.x * 9.0 - uTime * 0.4); float d = p.y - cv; c += mix(uC, uSun, fi * 0.4) * (0.13 * exp(-max(0.0, d) * 11.0) * step(0.0, d) + ln(d, w) * 0.28); } vec2 m = p - vec2(-0.45, 0.84); float r = length(m); c += uSun * 0.8 * smoothstep(0.072, 0.068, r) * smoothstep(0.060, 0.064, length(m - vec2(0.028, 0.012))); c += uSun * 0.12 * exp(-r * 9.0); }
  else if (uKind < 4.5) { vec2 m = p - vec2(0.05, 0.47); float a = atan(m.x, m.y), r = length(m); float ray = step(0.0, sin(a * 26.0)); c += uSun * ray * 0.055 * smoothstep(0.9, 0.1, r); c += uSun * gl(a * 26.0 / 3.14159, w) * 0.20 * smoothstep(1.0, 0.15, r); for (int i = 0; i < 3; i++) c += uSun * ln(r - 0.18 - float(i) * 0.018, w) * 0.5; }
  else { float n = vn(q * 3.0) * 0.6 + vn(q * 7.0 + 4.0) * 0.4; c += uC * 0.30 * smoothstep(0.45, 0.95, n); vec2 m = p - vec2(-0.32 - uScroll * 0.002, 0.74); float r = length(m), R = 0.19; if (r < R) { vec2 s = m / R; float z = sqrt(max(0.0, 1.0 - dot(s, s))); float lat = asin(clamp(s.y * 0.94 + z * 0.34, -1.0, 1.0)); float lit = clamp(dot(vec3(s, z), normalize(vec3(-0.6, 0.5, 0.5))), 0.0, 1.0); c = uSun * (0.03 + 0.20 * lit) * (0.7 + 0.3 * vn(vec2(lat * 9.0, 1.0))) + uSun * gl(lat * 5.0, w) * (0.10 + 0.4 * lit) + uSun * gl((atan(s.x, z) + uTime * 0.01) * 4.0, w) * (0.05 + 0.25 * lit); } c += uSun * ln(r - R, w * 1.5) * 0.5; vec2 e = vec2(m.x * 0.94 + m.y * 0.34, (m.y * 0.94 - m.x * 0.34) * 4.2); float er = length(e); if (!(r < R && e.y > 0.0)) c += uC * (ln(er - 0.29, w * 1.5) + ln(er - 0.32, w) + ln(er - 0.36, w * 1.4)) * 0.6; }
  gl_FragColor = vec4(clamp(c, 0.0, 6.0), 1.0);
  #include <colorspace_fragment>
}`;

export class Stage {
  constructor(canvasHost) {
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    canvasHost.prepend(r.domElement); r.setClearColor('#04050c');
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(34, 1, 0.5, 160);
    this.mirror = new THREE.PerspectiveCamera(34, 1, 0.5, 160); this.reflT = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 0 });
    this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 4 }));
    this.composer.addPass(new RenderPass(this.scene, this.camera)); this.bloom = new UnrealBloomPass(new THREE.Vector2(8, 8), 0.3, 0.5, 0.6); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    this.look = { x: 0, y: 1.95, dist: 1, lead: 0 }; this.shake = 0; this.shakeAmt = 1; this.kick = 0; this.zoom = 1; this.reflections = true; this.scale = 1; this.maxDpr = 2; this.ft = []; this.adaptive = true;
    this.blobs = Array.from({ length: 16 }, () => new THREE.Vector4()); this.rips = Array.from({ length: 6 }, () => new THREE.Vector4()); this.ripV = this.rips.map(() => 0); this.ripN = 0;
    const fu = { uRefl: { value: this.reflT.texture }, uBase: { value: new THREE.Color() }, uLine: { value: new THREE.Color() }, uAccent: { value: new THREE.Color() }, uReflAmt: { value: 0.4 }, uKind: { value: 0 }, uBlobs: { value: this.blobs }, uRip: { value: this.rips }, uBand: { value: new THREE.Vector2(-4.35, 3.6) } };
    const vtx = 'varying vec3 vW; varying float vDepth; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 m = viewMatrix * w; vDepth = -m.z; gl_Position = projectionMatrix * m; }';
    this.floorMat = new THREE.ShaderMaterial({ vertexShader: vtx, fragmentShader: floorFrag, uniforms: fu }); Object.assign(this.floorMat.uniforms, { uRes: shared.uRes, uPx: shared.uPx, uTime: shared.uTime, uFog: shared.uFog, uFogRange: shared.uFogRange });
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(160, 46).rotateX(-Math.PI / 2).translate(0, 0, -14), this.floorMat); this.floor.frustumCulled = false; this.scene.add(this.floor);
    this.skyMat = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.99999, 1.0); }', fragmentShader: skyFrag, depthWrite: false, uniforms: { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uC: { value: new THREE.Color() }, uTime: shared.uTime, uKind: { value: 0 }, uAspect: { value: 1.7 }, uScroll: { value: 0 }, uPx: shared.uPx } });
    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.skyMat); this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.scene.add(this.sky);
    this.setGlow('soft'); this.resize(); addEventListener('resize', () => this.resize());
  }
  setGlow(k) { const [s, r, t] = GLOW[k] ?? GLOW.soft; this.glow = k; this.bloom.enabled = s > 0; this.bloom.strength = s; this.bloom.radius = r; this.bloom.threshold = t; }
  setEra(era) {
    const p = era.pal, f = this.floorMat.uniforms, s = this.skyMat.uniforms; f.uBase.value.set(p.floor); f.uLine.value.set(p.line); f.uAccent.value.set(p.a); f.uKind.value = FLOORS[era.floor]; f.uReflAmt.value = { flags: 0.30, bricks: 0.38, hex: 0.55, moss: 0.26, deco: 0.55, deck: 0.60 }[era.floor];
    s.uA.value.set(p.sky0); s.uB.value.set(p.sky1); s.uSun.value.set(p.sun); s.uC.value.set(p.a); s.uKind.value = SKIES[era.id]; shared.uFog.value.set(p.fog); shared.uFogRange.value.set(16, 74); shared.uRimCol.value.set(p.a);
  }
  resize() {
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, this.maxDpr) * this.scale; this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h); this.composer.setPixelRatio(dpr); this.composer.setSize(w, h);
    const W = Math.max(1, Math.floor(w * dpr)), H = Math.max(1, Math.floor(h * dpr)); shared.uRes.value.set(W, H); shared.uPx.value = Math.max(0.75, Math.max(dpr * 0.9, H / 900)); this.reflT.setSize(Math.ceil(W / 2), Math.ceil(H / 2));
    this.aspect = w / h; this.camera.aspect = this.mirror.aspect = this.aspect; this.camera.updateProjectionMatrix(); this.mirror.updateProjectionMatrix(); this.skyMat.uniforms.uAspect.value = this.aspect;
  }
  ripple(x, z, power = 1) { const i = this.ripN++ % 6; this.rips[i].set(x, z, 0.2, power); this.ripV[i] = 9; }
  bump(a) { this.shake = Math.min(1, this.shake + a); }
  /** x: focus along the street. dist: 1 = normal, larger = further away. */
  follow(x, dt, { dist = 1, y = 1.95, snap = false } = {}) {
    const L = this.look, k = snap ? 1 : 1 - Math.exp(-dt * 5.5), narrow = this.aspect < 1.45 ? Math.min(1.7, 1.45 / this.aspect) : 1; L.x += (x - L.x) * k; L.dist += (dist * narrow - L.dist) * (snap ? 1 : 1 - Math.exp(-dt * 2.2)); L.y += (y - L.y) * k;
    this.shake = Math.max(0, this.shake - dt * 2.6); const s = this.shake * this.shake * 0.42 * this.shakeAmt, t = shared.uTime.value, D = 13.0 * L.dist, pitch = 0.195;
    const c = this.camera; c.position.set(L.x + Math.sin(t * 71) * s, L.y + Math.sin(pitch) * D + Math.sin(t * 83 + 1) * s, -0.35 + Math.cos(pitch) * D); c.rotation.set(-pitch, 0, Math.sin(t * 57) * s * 0.03); c.updateMatrixWorld(); // labels are projected before the frame is drawn
    this.floor.position.x = Math.round(L.x); this.skyMat.uniforms.uScroll.value = L.x;
    for (let i = 0; i < 6; i++) if (this.rips[i].w > 0) { this.rips[i].z += this.ripV[i] * dt; this.rips[i].w = Math.max(0, this.rips[i].w - dt * 1.7); }
  }
  render(rawDt) {
    const r = this.renderer; r.info.autoReset = false; r.info.reset();
    if (this.reflections) {
      const c = this.camera, m = this.mirror; m.position.set(c.position.x, -c.position.y, c.position.z); m.rotation.set(-c.rotation.x, 0, -c.rotation.z); m.updateMatrixWorld(); this.floor.visible = false; this.sky.visible = false; const w = shared.uRes.value.x, h = shared.uRes.value.y, px = shared.uPx.value; shared.uRes.value.set(w / 2, h / 2); shared.uPx.value = px / 2;
      for (const o of this.noReflect ?? []) { o._v = o.visible; o.visible = false; } r.setRenderTarget(this.reflT); r.setClearColor('#000000', 1); r.clear(); r.render(this.scene, m); r.setRenderTarget(null); for (const o of this.noReflect ?? []) o.visible = o._v; shared.uRes.value.set(w, h); shared.uPx.value = px; this.floor.visible = this.sky.visible = true;
    }
    this.floorMat.uniforms.uReflAmt.value = Math.abs(this.floorMat.uniforms.uReflAmt.value) * (this.reflections ? 1 : -1);
    this.composer.render(); this.stats = { calls: r.info.render.calls, tris: r.info.render.triangles };
    if (this.adaptive && rawDt > 0 && rawDt < 0.2) { // drop resolution when frames run long, raise it again when there is room
      this.ft.push(rawDt); if (this.ft.length >= 50) { const a = this.ft.reduce((x, y) => x + y) / this.ft.length; this.ft.length = 0; const next = a > 0.022 ? this.scale * 0.85 : a < 0.0125 ? this.scale * 1.08 : this.scale, v = Math.min(1, Math.max(0.5, next)); if (Math.abs(v - this.scale) > 0.02) { this.scale = v; this.resize(); } }
    }
  }
}

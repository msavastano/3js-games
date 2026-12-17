// Three.js view of a Sim: reads sim state every frame and draws it. Holds no game rules.
// World mapping: polar (r, theta) in the orbital plane -> (r cos theta, 0, -r sin theta),
// so increasing theta runs counter-clockwise seen from above.
import * as THREE from 'three';
import { CFG, COLORS } from './config.js';
import { TAU, plateRange } from './sim.js';
import { Particles, Shake } from './fx.js';

export function polarToWorld(out, r, theta, y = 0) {
  return out.set(r * Math.cos(theta), y, -r * Math.sin(theta));
}

const _v = new THREE.Vector3();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _c = new THREE.Color();
const _ndc = new THREE.Vector2();
const UP = new THREE.Vector3(0, 1, 0);
const damp = (k, dt) => 1 - Math.exp(-k * dt);

const C = {
  hot: new THREE.Color(COLORS.hot),
  shaded: new THREE.Color(COLORS.shaded),
  white: new THREE.Color(0xffffff),
  stray: new THREE.Color(0xffa040),
  good: new THREE.Color(COLORS.good),
  warn: new THREE.Color(COLORS.warn),
  bad: new THREE.Color(COLORS.bad),
};

// ------------------------------------------------------------------ shaders
const STAR_VERT = /* glsl */ `
varying vec3 vObj;
varying vec3 vNormalW;
varying vec3 vViewDir;
void main() {
  vObj = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const STAR_FRAG = /* glsl */ `
uniform float uTime;
uniform float uFlare;
varying vec3 vObj;
varying vec3 vNormalW;
varying vec3 vViewDir;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
void main() {
  vec3 n = normalize(vObj);
  float g = fbm(n * 4.0 + vec3(0.0, uTime * 0.12, uTime * 0.05));
  float g2 = fbm(n * 10.0 - vec3(uTime * 0.08));
  // active region: around local longitude 0 (+x), near the equator
  float lon = atan(-n.z, n.x);
  float lat = asin(clamp(n.y, -1.0, 1.0));
  float reg = exp(-(lon * lon) / 0.18 - (lat * lat) / 0.9);
  float spots = smoothstep(0.46, 0.62, fbm(n * 11.0 + 3.0)) * reg;
  vec3 col = mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.86, 0.55), clamp(g * 0.95 + g2 * 0.35 - 0.15, 0.0, 1.0));
  col += reg * vec3(1.0, 0.25, 0.05) * 0.3;
  col = mix(col, vec3(0.18, 0.03, 0.01), spots * 0.92);
  float mu = clamp(dot(normalize(vNormalW), vViewDir), 0.0, 1.0);
  col *= 0.45 + 0.55 * pow(mu, 0.5);
  col *= 1.12 + uFlare * 0.7;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const FLARE_VERT = /* glsl */ `
varying vec2 vP;
void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// The flare's wedge (warning) and wavefront, drawn on a disc in the orbital plane.
// The wave is cut where the player's shield arc covers it.
const FLARE_FRAG = /* glsl */ `
uniform float uCenter, uHalf, uWarn, uFront, uMode, uTime, uFade;
uniform float uShieldAngle, uShieldLo, uShieldHi, uShieldOn;
uniform float uStarR, uMaxR, uShieldR;
uniform vec3 uColor, uShieldColor;
varying vec2 vP;
const float PI = 3.14159265;
const float TAU = 6.2831853;
const float STEP = TAU / ${CFG.shield.sockets}.0;
float angDiff(float a, float b) { return mod(a - b + PI, TAU) - PI; }
void main() {
  float r = length(vP);
  float th = atan(vP.y, vP.x);
  float d = abs(angDiff(th, uCenter));
  float inS = 1.0 - smoothstep(uHalf - 0.02, uHalf + 0.02, d);
  float idx = floor(angDiff(th, uShieldAngle) / STEP + 0.5);
  float shielded = uShieldOn * step(uShieldLo - 0.5, idx) * step(idx, uShieldHi + 0.5) * step(uShieldR, r);
  vec3 col = uColor;
  float a = 0.0;
  if (uMode < 0.5) {
    float pulse = 0.5 + 0.5 * sin(uTime * 14.0);
    float radial = smoothstep(uStarR, uStarR + 0.4, r) * (1.0 - smoothstep(uMaxR - 0.2, uMaxR + 0.4, r));
    float edge = 1.0 - smoothstep(0.0, 0.03, abs(d - uHalf));
    float prog = uStarR + (uMaxR - uStarR) * uWarn;
    float sweep = (1.0 - smoothstep(0.0, 0.08, abs(r - prog))) * inS;
    a = (inS * (0.06 + 0.12 * uWarn * pulse) + edge * (0.3 + 0.35 * pulse) + sweep * 0.45) * radial;
    col = mix(col, uShieldColor, shielded * 0.8);
  } else {
    float band = exp(-pow((r - uFront) / 0.3, 2.0));
    float trail = r < uFront ? exp(-(uFront - r) / 1.3) * 0.32 : 0.0;
    a = inS * (band * 1.2 + trail) * smoothstep(uStarR - 0.1, uStarR + 0.3, r) * (1.0 - shielded);
  }
  gl_FragColor = vec4(col, a * uFade);
}`;

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.18, 'rgba(255,255,255,0.75)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.18)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Heat zones and range guides painted on the orbital plane. */
function zoneTexture(outer) {
  const size = 1024, half = size / 2, px = half / outer;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const O = CFG.orbit;
  // melt zone: inside minR
  g.fillStyle = 'rgba(255,70,40,0.16)';
  g.beginPath(); g.arc(half, half, O.minR * px, 0, TAU); g.fill();
  // hot gradient fading out to where flares stop burning panels
  const hot = g.createRadialGradient(half, half, O.minR * px, half, half, 4.9 * px);
  hot.addColorStop(0, 'rgba(255,120,40,0.24)');
  hot.addColorStop(0.5, 'rgba(255,150,50,0.09)');
  hot.addColorStop(1, 'rgba(255,170,60,0)');
  g.fillStyle = hot;
  g.beginPath(); g.arc(half, half, 4.9 * px, 0, TAU); g.arc(half, half, O.minR * px, 0, TAU, true); g.fill();
  // guide circles
  g.lineWidth = 1.5;
  for (let r = 3; r <= O.maxR; r++) {
    g.strokeStyle = 'rgba(130,170,255,0.09)';
    g.beginPath(); g.arc(half, half, r * px, 0, TAU); g.stroke();
  }
  g.setLineDash([10, 8]);
  g.lineWidth = 2.5;
  g.strokeStyle = 'rgba(255,110,70,0.55)';
  g.beginPath(); g.arc(half, half, O.minR * px, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(130,170,255,0.3)';
  g.beginPath(); g.arc(half, half, O.maxR * px, 0, TAU); g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function unitCircleGeometry(segments = 192) {
  const pts = new Float32Array(segments * 3);
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * TAU;
    pts[i * 3] = Math.cos(a);
    pts[i * 3 + 2] = -Math.sin(a);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  return geo;
}

export class View {
  constructor() {
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.domElement.tabIndex = 0;
    document.body.prepend(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(COLORS.bg);
    this.scene = scene;
    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 400);
    this.cam = { yaw: 0.5, pitch: 0.98, zoom: 1, tYaw: 0.5, tPitch: 0.98, tZoom: 1 };
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(UP, 0);

    scene.add(new THREE.HemisphereLight(0x9fb4ff, 0x20122e, 0.9));
    const starLight = new THREE.PointLight(0xffd6a8, 55, 0, 1.25);
    scene.add(starLight);

    this.shake = new Shake(0.35);
    this.particles = new Particles(scene, 700);
    this.time = 0;

    this._buildStars();
    this._buildSun();
    this._buildPlane();
    this._buildRings();
    this._buildPanels();
    this._buildShield();
    this._buildFlares();
    this._buildDebris();
    this._buildPreview();

    window.addEventListener('resize', () => this.resize());
  }

  // ---------------------------------------------------------------- scene parts
  _buildStars() {
    const n = 1800, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * TAU, r = Math.sqrt(1 - u * u);
      pos.set([r * Math.cos(a) * 160, u * 160, r * Math.sin(a) * 160], i * 3);
      _c.setHSL(0.55 + Math.random() * 0.2, 0.5, 0.55 + Math.random() * 0.4);
      col.set([_c.r, _c.g, _c.b], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, toneMapped: false })));
  }

  _buildSun() {
    this.sunMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uFlare: { value: 0 } },
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
    });
    this.sun = new THREE.Mesh(new THREE.SphereGeometry(CFG.star.radius, 64, 32), this.sunMat);
    this.scene.add(this.sun);
    const tex = glowTexture();
    this.glowTex = tex;
    const glow = (scale, color, opacity) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      s.scale.set(scale, scale, 1);
      this.scene.add(s);
      return s;
    };
    this.glowInner = glow(7.5, 0xffb460, 0.9);
    this.glowOuter = glow(22, 0xff6a2a, 0.28);
    // Marker on the plane where the active region (most flares) faces right now.
    const spread = CFG.flare.regionSpread * 1.6;
    const arc = new THREE.Mesh(
      new THREE.RingGeometry(CFG.star.radius + 0.25, CFG.star.radius + 0.42, 48, 1, -spread, spread * 2),
      new THREE.MeshBasicMaterial({ color: 0xff3d2e, transparent: true, opacity: 0.7, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    );
    arc.rotation.x = -Math.PI / 2;
    this.regionMarker = new THREE.Group();
    this.regionMarker.add(arc);
    this.regionMarker.position.y = 0.02;
    this.scene.add(this.regionMarker);
  }

  _buildPlane() {
    const outer = CFG.orbit.maxR + 0.8;
    const plane = new THREE.Mesh(
      new THREE.RingGeometry(CFG.star.radius + 0.05, outer, 160, 1),
      new THREE.MeshBasicMaterial({ map: zoneTexture(outer), transparent: true, depthWrite: false, toneMapped: false }),
    );
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = -0.02;
    plane.renderOrder = -1;
    this.scene.add(plane);
  }

  _buildRings() {
    this.circleGeo = unitCircleGeometry();
    this.ringLines = [];
    for (let i = 0; i < 48; i++) {
      const line = new THREE.LineLoop(this.circleGeo, new THREE.LineBasicMaterial({ color: COLORS.ring, transparent: true, opacity: 0.35, toneMapped: false }));
      line.visible = false;
      this.scene.add(line);
      this.ringLines.push(line);
    }
  }

  _buildPanels() {
    const geo = new THREE.BoxGeometry(1, 0.72, 0.05);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0.3, emissive: 0x071226 });
    // Instance colours also glow a little, so panels read on their dark (outer) side too.
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n#ifdef USE_COLOR\n  totalEmissiveRadiance += vColor.rgb * 0.42;\n#endif',
      );
    };
    this.panelMesh = new THREE.InstancedMesh(geo, mat, CFG.panel.max);
    this.panelMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.panelMesh.frustumCulled = false;
    this.panelMesh.count = 0;
    this.panelMesh.setColorAt(0, _c.set(0xffffff)); // creates instanceColor
    this.scene.add(this.panelMesh);
  }

  _buildShield() {
    const S = CFG.shield, step = TAU / S.sockets, len = step * 0.9;
    this.shieldGroup = new THREE.Group();
    this.shieldMat = new THREE.MeshBasicMaterial({ color: 0x22d8ff, transparent: true, opacity: 0.5, side: THREE.DoubleSide,
      depthWrite: false, toneMapped: false });
    this.shieldEdgeMat = new THREE.LineBasicMaterial({ color: 0x9ff8ff, transparent: true, opacity: 0.9, toneMapped: false });
    this.shieldPlates = new Map();
    for (let k = -3; k <= 4; k++) {
      // CylinderGeometry measures theta from +z toward +x; our polar angle p maps to p + PI/2
      const geo = new THREE.CylinderGeometry(S.r, S.r, 1.05, 10, 1, true, k * step + Math.PI / 2 - len / 2, len);
      const plate = new THREE.Mesh(geo, this.shieldMat);
      plate.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), this.shieldEdgeMat));
      plate.visible = false;
      this.shieldGroup.add(plate);
      this.shieldPlates.set(k, plate);
    }
    // arrow showing where the arc points
    this.shieldArrow = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 3), new THREE.MeshBasicMaterial({ color: COLORS.shield, toneMapped: false }));
    this.shieldArrow.rotation.z = -Math.PI / 2; // tip along +x (outward at polar angle 0)
    this.shieldArrowPivot = new THREE.Group();
    this.shieldArrow.position.set(S.r + 0.55, 0, 0);
    this.shieldArrowPivot.add(this.shieldArrow);
    this.shieldGroup.add(this.shieldArrowPivot);
    this.scene.add(this.shieldGroup);
  }

  _buildFlares() {
    this.flareSlots = [];
    const geo = new THREE.CircleGeometry(CFG.orbit.maxR + 1.2, 160);
    for (let i = 0; i < 5; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uCenter: { value: 0 }, uHalf: { value: 0.5 }, uWarn: { value: 0 }, uFront: { value: 0 }, uMode: { value: 0 },
          uTime: { value: 0 }, uFade: { value: 1 },
          uShieldAngle: { value: 0 }, uShieldLo: { value: 0 }, uShieldHi: { value: -1 }, uShieldOn: { value: 0 },
          uStarR: { value: CFG.star.radius }, uMaxR: { value: CFG.orbit.maxR }, uShieldR: { value: CFG.shield.r },
          uColor: { value: new THREE.Color(COLORS.flare) }, uShieldColor: { value: new THREE.Color(COLORS.shield) },
        },
        vertexShader: FLARE_VERT,
        fragmentShader: FLARE_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const disc = new THREE.Mesh(geo, mat);
      disc.rotation.x = -Math.PI / 2; // local +y becomes world -z, matching polar theta
      disc.position.y = 0.01;
      disc.renderOrder = 2;
      disc.visible = false;
      const spot = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xff5a3a, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false }));
      spot.visible = false;
      spot.renderOrder = 6;
      this.scene.add(disc, spot);
      this.flareSlots.push({ disc, spot, mat });
    }
  }

  _buildDebris() {
    this.debrisMesh = new THREE.InstancedMesh(
      new THREE.TetrahedronGeometry(0.13),
      new THREE.MeshStandardMaterial({ color: COLORS.debris, emissive: 0x3a1a08, roughness: 0.8, flatShading: true }),
      CFG.debris.max,
    );
    this.debrisMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.debrisMesh.frustumCulled = false;
    this.debrisMesh.count = 0;
    this.scene.add(this.debrisMesh);
  }

  _buildPreview() {
    this.previewLine = new THREE.LineLoop(this.circleGeo, new THREE.LineBasicMaterial({ color: COLORS.good, transparent: true, opacity: 0.8, toneMapped: false }));
    this.conflictLine = new THREE.LineLoop(this.circleGeo, new THREE.LineBasicMaterial({ color: COLORS.bad, transparent: true, opacity: 0.9, toneMapped: false }));
    this.ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 0.72, 0.05), new THREE.MeshBasicMaterial({ color: COLORS.good, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }));
    this.pickMarker = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.38, 32), new THREE.MeshBasicMaterial({ color: COLORS.warn, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    this.pickMarker.rotation.x = -Math.PI / 2;
    this.aimGhost = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 3), new THREE.MeshBasicMaterial({ color: COLORS.shield, transparent: true, opacity: 0.5, toneMapped: false }));
    for (const o of [this.previewLine, this.conflictLine, this.ghost, this.pickMarker, this.aimGhost]) { o.visible = false; o.renderOrder = 4; this.scene.add(o); }
  }

  // ---------------------------------------------------------------- input helpers
  /** Screen point -> {r, theta} on the orbital plane, or null when the ray misses it. */
  pick(clientX, clientY, out) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(_ndc, this.camera);
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, _v)) return null;
    out.r = Math.hypot(_v.x, _v.z);
    out.theta = Math.atan2(-_v.z, _v.x);
    return out;
  }

  orbitCamera(dYaw, dPitch, zoomFactor) {
    const c = this.cam;
    c.tYaw += dYaw;
    c.tPitch = Math.min(1.45, Math.max(0.35, c.tPitch + dPitch));
    c.tZoom = Math.min(1.7, Math.max(0.4, c.tZoom * zoomFactor));
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  // ---------------------------------------------------------------- preview (hover)
  /** pv: sim.previewPanel result, or {kind:'aim', theta}, or {kind:'pick', r, theta}, or null. */
  setPreview(pv) {
    this.previewLine.visible = this.conflictLine.visible = this.ghost.visible = this.pickMarker.visible = this.aimGhost.visible = false;
    if (!pv) return;
    if (pv.kind === 'pick') {
      polarToWorld(this.pickMarker.position, pv.r, pv.theta, 0.02);
      this.pickMarker.visible = true;
      return;
    }
    if (pv.kind === 'aim') {
      polarToWorld(this.aimGhost.position, CFG.shield.r + 0.55, pv.theta, 0);
      this.aimGhost.rotation.set(0, pv.theta, -Math.PI / 2);
      this.aimGhost.visible = true;
      return;
    }
    const col = pv.ok ? (pv.tight || pv.zone === 'scorching' ? C.warn : C.good) : pv.valid ? C.warn : C.bad;
    if (pv.r >= CFG.orbit.minR * 0.6 && pv.r <= CFG.orbit.maxR + 1) {
      this.previewLine.scale.setScalar(pv.r);
      this.previewLine.material.color.copy(col);
      this.previewLine.visible = true;
    }
    if (pv.conflictRing) {
      this.conflictLine.scale.setScalar(pv.conflictRing.r);
      this.conflictLine.visible = true;
    }
    if (pv.valid) {
      const w = pv.ring ? pv.ring.slotAngle * pv.ring.r : CFG.panel.width;
      polarToWorld(this.ghost.position, pv.r, pv.theta, 0);
      this.ghost.rotation.set(0, pv.theta + Math.PI / 2, 0);
      this.ghost.scale.set(w * 0.92, 1, 1);
      this.ghost.material.color.copy(col);
      this.ghost.visible = true;
    }
  }

  // ---------------------------------------------------------------- events -> effects
  handleEvents(events, sim) {
    for (const e of events) {
      switch (e.type) {
        case 'place': this.particles.burst(polarToWorld(_v, e.panel.r, e.panel.theta), 0x9fe3ff, 10, 2.2, 0.45); break;
        case 'burn':
          this.particles.burst(polarToWorld(_v, e.r, e.theta), 0xff8a2a, 26, 4, 0.8);
          this.particles.burst(_v, 0xfff1b0, 8, 2, 0.5);
          if (e.builder?.human) this.shake.add(0.12);
          break;
        case 'collide':
          this.particles.burst(polarToWorld(_v, e.r, e.theta), 0xffffff, 18, 5, 0.6);
          this.particles.burst(_v, 0xffb070, 14, 3, 0.9);
          this.shake.add(0.18);
          break;
        case 'block': this.particles.burst(polarToWorld(_v, CFG.shield.r + 0.1, e.theta), COLORS.shield, 5, 2.5, 0.4); break;
        case 'zap': this.particles.burst(polarToWorld(_v, e.r, e.theta), 0xfff27a, 14, 3, 0.4); break;
        case 'reboost': this.particles.burst(polarToWorld(_v, e.panel.r, e.panel.theta), 0x9fe3ff, 8, 1.5, 0.4); break;
        case 'debrisBurn': this.particles.burst(polarToWorld(_v, CFG.star.radius + 0.1, e.theta), 0xffd080, 6, 1.5, 0.4); break;
        case 'flareErupt':
          this.particles.burst(polarToWorld(_v, CFG.star.radius + 0.1, e.flare.center), 0xff6a4a, 30, 5, 0.7, 0.2);
          this.shake.add(0.1 + e.flare.strength * 0.15);
          break;
        default: break;
      }
    }
  }

  // ---------------------------------------------------------------- per-frame sync
  sync(sim, dt, t, { menu = false } = {}) {
    this.time = t;
    const human = sim.player;
    let warnGlow = 0;
    for (const f of sim.flares) if (f.phase === 'warn') warnGlow = Math.max(warnGlow, f.t / f.warnTime);

    // star
    this.sunMat.uniforms.uTime.value = t;
    this.sunMat.uniforms.uFlare.value = warnGlow;
    this.sun.rotation.y = sim.star.angle;
    this.regionMarker.rotation.y = sim.star.angle;
    this.regionMarker.children[0].material.opacity = 0.35 + 0.25 * Math.sin(t * 3) + sim.star.storm * 0.3;
    const pulse = 1 + Math.sin(t * 1.3) * 0.03 + warnGlow * 0.12;
    this.glowInner.scale.set(7.5 * pulse, 7.5 * pulse, 1);

    // orbits
    for (let i = 0; i < this.ringLines.length; i++) {
      const line = this.ringLines[i], ring = sim.rings[i];
      line.visible = !!ring;
      if (!ring) continue;
      line.scale.setScalar(ring.r);
      const full = ring.panels.length / ring.slots;
      line.material.opacity = 0.18 + full * 0.25;
    }

    // panels
    const mesh = this.panelMesh;
    let n = 0;
    for (const p of sim.panels) {
      if (n >= CFG.panel.max) break;
      const grow = Math.min(1, p.age * 5);
      const s = grow < 1 ? grow * (1.25 - 0.25 * grow) : 1;
      const w = p.ring.slotAngle * p.ring.r * 0.92 * (p.r / p.ring.r);
      polarToWorld(_p, p.r, p.theta, 0);
      _q.setFromAxisAngle(UP, p.theta + Math.PI / 2);
      _s.set(w * s, s, s);
      mesh.setMatrixAt(n, _m.compose(_p, _q, _s));
      // colour: owner tint -> heat -> shade -> hit flash / stray pulse
      _c.set(p.owner.human ? COLORS.player : COLORS.rival);
      _c.lerp(C.hot, Math.min(1, Math.max(0, (p.heat - 0.4) / 0.55)));
      _c.lerp(C.shaded, (1 - p.lit) * 0.75);
      if (p.stray) _c.lerp(C.stray, 0.5 + 0.5 * Math.sin(t * 12));
      if (p.hitFlash > 0) _c.lerp(C.white, p.hitFlash);
      mesh.setColorAt(n, _c);
      n++;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    // shield collar (human builder; a rival would get its own collar here)
    const sh = human.shield;
    this.shieldGroup.visible = sh.plates > 0;
    if (sh.plates > 0) {
      const { lo, hi } = plateRange(sh.plates);
      for (const [k, plate] of this.shieldPlates) plate.visible = k >= lo && k <= hi;
      this.shieldGroup.rotation.y = sh.angle;
      this.shieldArrowPivot.rotation.y = sim.shieldCenterOffset(human);
      this.shieldMat.opacity = 0.42 + sh.flash * 0.5 + (sh.target !== null ? 0.08 : 0);
    }

    // flares
    const { lo, hi } = plateRange(Math.max(1, sh.plates));
    for (let i = 0; i < this.flareSlots.length; i++) {
      const slot = this.flareSlots[i], f = sim.flares[i];
      slot.disc.visible = slot.spot.visible = !!f && !menu;
      if (!f || menu) continue;
      const u = slot.mat.uniforms;
      u.uCenter.value = f.center;
      u.uHalf.value = f.half;
      u.uTime.value = t;
      u.uMode.value = f.phase === 'warn' ? 0 : 1;
      u.uWarn.value = f.phase === 'warn' ? Math.min(1, f.t / f.warnTime) : 1;
      u.uFront.value = f.front;
      u.uFade.value = f.phase === 'wave' ? Math.min(1, (CFG.orbit.maxR + 1.5 - f.front) / 1.5) : 1;
      // The wave is cut where the human's collar covers it. Rival: add a second set of shield uniforms.
      u.uShieldOn.value = sh.plates > 0 ? 1 : 0;
      u.uShieldAngle.value = sh.angle;
      u.uShieldLo.value = lo;
      u.uShieldHi.value = hi;
      const warn = f.phase === 'warn' ? f.t / f.warnTime : Math.max(0, 1 - f.t * 2);
      polarToWorld(slot.spot.position, CFG.star.radius * 0.98, f.center, 0);
      const ss = 0.6 + warn * 1.6 + Math.sin(t * 20) * 0.08;
      slot.spot.scale.set(ss, ss, 1);
      slot.spot.material.opacity = 0.35 + warn * 0.65;
    }

    // debris
    const dm = this.debrisMesh;
    let dn = 0;
    for (const d of sim.debris) {
      if (dn >= CFG.debris.max) break;
      polarToWorld(_p, d.r, d.theta, Math.sin(d.spin) * 0.05);
      _q.setFromAxisAngle(_v.set(0.3, 1, 0.5).normalize(), d.spin);
      _s.setScalar(Math.min(1, d.life / 3));
      dm.setMatrixAt(dn++, _m.compose(_p, _q, _s));
    }
    dm.count = dn;
    dm.instanceMatrix.needsUpdate = true;

    this.particles.update(dt);
    this.shake.update(dt, t);
    this._updateCamera(dt, t, menu);
  }

  _updateCamera(dt, t, menu) {
    const c = this.cam, k = damp(6, dt);
    if (menu) c.tYaw += dt * 0.05;
    c.yaw += (c.tYaw - c.yaw) * k;
    c.pitch += (c.tPitch - c.pitch) * k;
    c.zoom += (c.tZoom - c.zoom) * k;
    // fit the swarm in view on any aspect ratio, then apply the player's zoom
    const vHalf = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const hHalf = Math.atan(Math.tan(vHalf) * this.camera.aspect);
    const R = 9.2;
    const needV = (R * Math.sin(c.pitch) + 0.8) / Math.tan(vHalf) + R * Math.cos(c.pitch);
    const needH = R / Math.tan(hHalf) + R * 0.3;
    const dist = Math.max(needV, needH) * c.zoom;
    this.camera.position.set(
      Math.cos(c.pitch) * Math.sin(c.yaw) * dist,
      Math.sin(c.pitch) * dist,
      Math.cos(c.pitch) * Math.cos(c.yaw) * dist,
    ).add(this.shake.offset);
    this.camera.lookAt(0, 0, 0);
  }

  render() { this.renderer.render(this.scene, this.camera); }

  reset() {
    this.particles.clear();
    this.setPreview(null);
  }
}

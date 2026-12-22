// Draws the arenas from the same geometry the rules use (arenas.js), plus sky, light and scenery.
// Each builder returns { group, sky, env settings, update(dt, t, ctx) }.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './arenas.js';

const { Vector3, Quaternion, Matrix4, Color, Euler } = THREE;
const Y = new Vector3(0, 1, 0);
const m4 = new Matrix4(), q = new Quaternion(), v = new Vector3(), v2 = new Vector3(), col = new Color();

// ---------------------------------------------------------------- shared GLSL
export const NOISE = `
float hash(vec3 p){ p = fract(p * 0.3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a = 0.5, s = 0.0; for(int i=0;i<4;i++){ s += a*vnoise(p); p = p*2.03 + 7.1; a *= 0.5; } return s; }
`;

// round stars: one candidate per cell of a direction grid
export const STARS = `float star(vec3 d, float n, float rare){ vec3 g = d*n, i = floor(g), f = fract(g)-0.5; float h = hash(i+0.5); if (h < rare) return 0.0; vec3 o = (vec3(hash(i+3.1),hash(i+7.7),hash(i+9.3))-0.5)*0.5; return smoothstep(0.22,0.0,length(f-o))*(0.35+0.65*hash(i+1.7)); }
`;

// Skies are functions of direction, so water and glass can sample the same sky they sit in.
const SKIES = {
  hothouse: `${NOISE}${STARS}
    const vec3 SUN = vec3(-0.62, 0.42, -0.66);
    vec3 sky(vec3 d){
      vec3 c = mix(vec3(0.008,0.05,0.12), vec3(0.03,0.065,0.17), smoothstep(-0.6,0.7,d.y));
      float neb = fbm(d*2.6+3.0); c += vec3(0.42,0.24,0.14)*pow(neb,3.0)*0.9;
      float s = max(dot(d,normalize(SUN)),0.0);
      c += vec3(1.0,0.66,0.32)*(pow(s,7.0)*0.20+pow(s,60.0)*0.6) + vec3(1.0,0.9,0.7)*smoothstep(0.9985,0.9992,s)*7.0;
      c += vec3(0.9,0.95,1.0)*star(d,95.0,0.985)*1.3*(1.0-pow(s,2.0));
      // a ringed gas giant
      vec3 P = normalize(vec3(0.72,-0.24,0.66)); float R = 0.44; vec3 N = normalize(vec3(0.28,0.93,-0.18));
      float b = dot(d,P); float disc = b*b-(1.0-R*R);
      float tp = 1e9;
      vec3 pc = vec3(0.0); bool hit=false;
      if(b>0.0 && disc>0.0){ tp=b-sqrt(disc); vec3 n=(d*tp-P)/R; float la=dot(n,N);
        float band = sin(la*17.0+fbm(n*3.0)*2.2)*0.5+0.5;
        pc = mix(vec3(0.80,0.60,0.38),vec3(0.95,0.85,0.66),band); pc = mix(pc,vec3(0.62,0.42,0.30),smoothstep(0.55,0.8,sin(la*7.0+1.0)*0.5+0.5)*0.4);
        float l = max(dot(n,normalize(SUN))*1.15+0.12,0.0); pc *= l*1.25+0.03; hit=true; c=pc; }
      float tr = dot(P,N)/dot(d,N);
      if(tr>0.0 && tr<tp){ vec3 h=d*tr-P; float r=length(h); if(r>0.56&&r<1.02){ float g=0.55+0.45*sin(r*95.0)*sin(r*37.0); g*=smoothstep(0.56,0.6,r)*smoothstep(1.02,0.97,r)*(1.0-0.85*smoothstep(0.012,0.0,abs(r-0.83)));
        c = mix(c, vec3(0.95,0.82,0.62)*0.95, g*0.72); } }
      return c; }`,
  longorgan: `${NOISE}${STARS}
    vec3 sky(vec3 d){
      vec3 c = mix(vec3(0.03,0.02,0.09), vec3(0.08,0.05,0.20), smoothstep(-1.0,1.0,d.y));
      float a = fbm(vec3(d.xy*2.0,d.z*0.8)+1.0); c += vec3(0.35,0.16,0.75)*pow(a,2.4)*0.9 + vec3(0.05,0.42,0.55)*pow(fbm(d*1.8+9.0),3.0)*1.3;
      c += vec3(0.9,0.8,1.0)*star(d,90.0,0.985)*1.1;
      c += vec3(1.0,0.6,0.95)*pow(max(abs(d.z),0.0),14.0)*0.55;
      return c; }`,
  slagcrown: `${NOISE}${STARS}
    vec3 sky(vec3 d){
      vec3 c = vec3(0.022,0.014,0.024);
      float n = fbm(d*2.2+5.0); c += vec3(0.50,0.11,0.05)*pow(n,2.6)*1.5; c += vec3(0.08,0.13,0.26)*pow(fbm(d*3.1+20.0),3.0)*1.5;
      c += vec3(1.0,0.88,0.76)*star(d,95.0,0.978)*1.4;
      return c; }`,
};

function skyDome(id) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vD; ${SKIES[id]} void main(){ gl_FragColor = vec4(sky(normalize(vD)),1.0); }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(480, 48, 32), mat);
  m.renderOrder = -10; m.frustumCulled = false;
  return m;
}

// ---------------------------------------------------------------- geometry helpers
/** Bakes a colour into a geometry and drops everything a merge does not need. */
function tint(g, color, jitter = 0, R = Math.random) {
  g = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const n = g.attributes.position.count, a = new Float32Array(n * 3), c = new Color(color);
  for (let i = 0; i < n; i += 3) { const j = 1 + (R() - 0.5) * jitter; for (let k = 0; k < 3; k++) a.set([c.r * j, c.g * j, c.b * j], (i + k) * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const xf = (g, p = [0, 0, 0], r = [0, 0, 0], s = 1) => g.applyMatrix4(m4.compose(v.set(...p), q.setFromEuler(new Euler(...r)), Array.isArray(s) ? v2.set(...s) : v2.set(s, s, s)));
/** Pushes vertices around with a position hash, so shared corners stay together. */
function rough(g, amt, freq = 1) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 3.1 * freq + v.y * 1.7) + Math.sin(v.y * 2.7 * freq + v.z * 2.1 + 1) + Math.sin(v.z * 3.3 * freq + v.x * 1.3 + 2);
    v.multiplyScalar(1 + (n / 3) * amt); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
function instanced(geo, mat, n, fn, shadow = false) {
  const m = new THREE.InstancedMesh(geo, mat, n);
  for (let i = 0; i < n; i++) { m4.identity(); col.set(0xffffff); fn(i, m4, col); m.setMatrixAt(i, m4); m.setColorAt(i, col); }
  m.castShadow = m.receiveShadow = shadow; m.computeBoundingSphere();
  return m;
}
/** Matrix that stands something on a surface: +Y of the model points along n. */
const stand = (out, p, n, spin, s) => out.compose(p, q.setFromUnitVectors(Y, n).multiply(new Quaternion().setFromAxisAngle(Y, spin)), Array.isArray(s) ? new Vector3(...s) : new Vector3(s, s, s));
const std = (o) => new THREE.MeshStandardMaterial(o);

/** Fresnel glow used by glass, crystals and shock waves. */
function glowMat({ color, inner = 0x000000, power = 2.5, gain = 1, side = THREE.FrontSide, extra = '', uniforms = {}, body = '' }) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side,
    uniforms: { uT: { value: 0 }, uC: { value: new Color(color) }, uI: { value: new Color(inner) }, uG: { value: gain }, ...uniforms },
    vertexShader: 'varying vec3 vN, vV, vP; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position,1.0); vV = -mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `varying vec3 vN, vV, vP; uniform float uT, uG; uniform vec3 uC, uI; ${NOISE} ${extra}
      void main(){ float f = pow(max(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0), ${power.toFixed(2)}); vec3 c = uC * f + uI * (1.0 - f); float a = uG; ${body} gl_FragColor = vec4(c * a, 1.0); }`,
  });
}

function treeGeo(R, kind = 0) {
  const parts = [], leaf = [0x5f9c3f, 0x3f8a4a, 0x86b34a, 0xd98a4e][kind % 4];
  parts.push(tint(xf(new THREE.CylinderGeometry(0.09, 0.2, 1.9, 7), [0, 0.95, 0], [0, 0, 0.05]), 0x6b4a30, 0.2, R));
  for (let i = 0; i < 3; i++) { const a = i * 2.1; parts.push(tint(xf(new THREE.CylinderGeometry(0.04, 0.08, 0.9, 5), [Math.cos(a) * 0.3, 1.75, Math.sin(a) * 0.3], [Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7]), 0x6b4a30, 0.2, R)); }
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4, r = i ? 0.62 : 0, h = 2.35 + (i % 3) * 0.33;
    parts.push(tint(xf(rough(new THREE.IcosahedronGeometry(0.66 - (i % 3) * 0.1, 1), 0.2, 1.6), [Math.cos(a) * r, h, Math.sin(a) * r], [i, i * 2, 0], [1, 0.82, 1]), leaf, 0.42, R));
  }
  return mergeGeometries(parts);
}
function bushGeo(R, c) {
  const parts = [];
  for (let i = 0; i < 4; i++) parts.push(tint(xf(rough(new THREE.IcosahedronGeometry(0.5, 1), 0.2, 2), [Math.cos(i * 1.7) * 0.4, 0.2, Math.sin(i * 1.7) * 0.4]), c, 0.4, R));
  return mergeGeometries(parts);
}
function flowerGeo(R) {
  const parts = [tint(xf(new THREE.CylinderGeometry(0.02, 0.03, 0.6, 4), [0, 0.3, 0]), 0x4f8a3a, 0, R)];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; parts.push(tint(xf(new THREE.OctahedronGeometry(0.12), [Math.cos(a) * 0.15, 0.64, Math.sin(a) * 0.15], [0, 0, 0], [1, 0.4, 1]), 0xffffff, 0.1, R)); }
  parts.push(tint(xf(new THREE.IcosahedronGeometry(0.09, 0), [0, 0.68, 0]), 0xffc94a, 0, R));
  return mergeGeometries(parts);
}
const randDir = (R, out = new Vector3()) => { const z = R() * 2 - 1, a = R() * 6.283, r = Math.sqrt(1 - z * z); return out.set(Math.cos(a) * r, z, Math.sin(a) * r); };

/** A lamp-lit hoop to swing on: a tube, clamps and glowing beads. */
function hoop(group, s, tubeMat, beadColor, beads, clampMat) {
  const g = new THREE.Group();
  const t = new THREE.Mesh(new THREE.TorusGeometry(s.R, s.r * 0.72, 12, 120), tubeMat);
  t.castShadow = t.receiveShadow = true;
  g.add(t);
  g.add(instanced(new THREE.TorusGeometry(s.r * 0.95, 0.16, 6, 16), clampMat, beads, (i, m) => {
    const a = (i / beads) * 6.283; m.makeRotationZ(a).multiply(new Matrix4().makeRotationX(Math.PI / 2)).setPosition(Math.cos(a) * s.R, Math.sin(a) * s.R, 0);
  }));
  const beadMat = new THREE.MeshBasicMaterial({ color: new Color(beadColor).multiplyScalar(2.2) });
  g.add(instanced(new THREE.SphereGeometry(0.3, 10, 8), beadMat, beads, (i, m) => {
    const a = ((i + 0.5) / beads) * 6.283, k = i % 2 ? 1 : -1; m.makeTranslation(Math.cos(a) * s.R, Math.sin(a) * s.R, k * s.r * 0.78);
  }));
  g.position.copy(s.c); g.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), s.n);
  group.add(g);
  return g;
}

// ---------------------------------------------------------------- 1. Hothouse Nine
function buildHothouse(A) {
  const G = new THREE.Group(), R = rng(77), ticks = [];
  const leafMat = std({ vertexColors: true, roughness: 0.82, flatShading: true });
  const iron = std({ color: 0xd9e3dc, roughness: 0.4, metalness: 0.6 });
  const brass = std({ color: 0xc79a55, roughness: 0.3, metalness: 0.9 });

  // the glass: a geodesic frame just outside the playable sphere
  const shellR = A.radius + 0.6;
  const ico = new THREE.IcosahedronGeometry(shellR, 6), edges = new THREE.EdgesGeometry(ico, 0.5).attributes.position;
  const nE = edges.count / 2, a = new Vector3(), b = new Vector3();
  G.add(instanced(new THREE.BoxGeometry(0.34, 1, 0.75), iron, nE, (i, m) => {
    a.fromBufferAttribute(edges, i * 2); b.fromBufferAttribute(edges, i * 2 + 1);
    const mid = a.clone().add(b).multiplyScalar(0.5), len = a.distanceTo(b), y = b.clone().sub(a).normalize(), z = mid.clone().normalize(), x = new Vector3().crossVectors(y, z).normalize();
    m.makeBasis(x, y, z.crossVectors(x, y)).scale(new Vector3(1, len, 1)).setPosition(mid);
  }));
  const pv = ico.attributes.position, seen = new Map();
  for (let i = 0; i < pv.count; i++) { a.fromBufferAttribute(pv, i); seen.set(`${a.x.toFixed(1)},${a.y.toFixed(1)},${a.z.toFixed(1)}`, a.clone()); }
  const joints = [...seen.values()];
  G.add(instanced(new THREE.IcosahedronGeometry(0.78, 1), brass, joints.length, (i, m) => m.makeTranslation(joints[i].x, joints[i].y, joints[i].z)));
  const glass = glowMat({ color: 0x6fb6c8, power: 3.2, gain: 0.13, side: THREE.BackSide, extra: 'const vec3 S = vec3(-0.62,0.42,-0.66);', body: 'float g = pow(max(dot(normalize(vP), normalize(S)),0.0), 5.0); c += vec3(1.0,0.72,0.4)*g*0.12; c *= 0.8+0.4*vnoise(vP*0.3);' });
  G.add(new THREE.Mesh(new THREE.SphereGeometry(shellR + 0.4, 48, 32), glass));

  // hanging garden terraces: two bands of soil on the glass, planted toward the middle
  const bandN = [new Vector3(0.35, 1, 0.1).normalize(), new Vector3(1, -0.1, 0.35).normalize()];
  const soil = std({ color: 0x5b4632, roughness: 1 }), boxMat = std({ color: 0x8a5a42, roughness: 0.8 });
  const spots = [];
  for (const n of bandN) {
    const u = new Vector3().crossVectors(n, Math.abs(n.y) > 0.9 ? new Vector3(1, 0, 0) : Y).normalize(), w = new Vector3().crossVectors(n, u);
    const at = (t, lift = 0) => new Vector3().addScaledVector(u, Math.cos(t)).addScaledVector(w, Math.sin(t)).addScaledVector(n, lift).normalize();
    const planters = 30;
    const put = (geo, mat, off) => G.add(instanced(geo, mat, planters, (i, m) => { const d = at((i / planters) * 6.283); const x = new Vector3().crossVectors(d, n).normalize(); m.makeBasis(x, d.clone().negate(), n.clone()).setPosition(d.multiplyScalar(A.radius - off)); }, true));
    put(new THREE.BoxGeometry(11.2, 1.0, 7.4), boxMat, 0.1); put(new THREE.BoxGeometry(10.6, 0.5, 6.8), soil, 0.75);
    for (let i = 0; i < 560; i++) { const d = at(R() * 6.283, (R() - 0.5) * 0.105); spots.push(d); }
  }
  const up = (d) => d.clone().negate();
  const pick = (from, n) => spots.slice(from, from + n).concat(spots.slice(560 + from, 560 + from + n));
  const trees = pick(0, 74), bushes = pick(80, 240), flowers = pick(325, 230);
  [0, 1, 2, 3].forEach((k) => {
    const mine = trees.filter((_, i) => i % 4 === k);
    G.add(instanced(treeGeo(R, k), leafMat, mine.length, (i, m, c) => { stand(m, mine[i].clone().multiplyScalar(A.radius - 0.9), up(mine[i]), R() * 6, 1.1 + R() * 0.9); c.setHSL(0, 0, 0.82 + R() * 0.18); }, true));
  });
  G.add(instanced(bushGeo(R, 0x4d8f45), leafMat, bushes.length, (i, m, c) => { stand(m, bushes[i].clone().multiplyScalar(A.radius - 0.9), up(bushes[i]), R() * 6, 0.8 + R() * 1.2); c.setHSL(0.22 + R() * 0.12, 0.3, 0.75); }));
  const petals = [0xff8fa3, 0xffd36e, 0xfff3e0, 0xb58cff, 0xff6f59];
  G.add(instanced(flowerGeo(R), leafMat, flowers.length, (i, m, c) => { stand(m, flowers[i].clone().multiplyScalar(A.radius - 0.9), up(flowers[i]), R() * 6, 1.1 + R() * 1.1); c.set(petals[i % 5]); }));

  // the garden planetoid, with trees growing outward on every side and a little glasshouse
  const core = rough(new THREE.IcosahedronGeometry(A.garden.r, 14), 0.035, 0.35);
  const cp = core.attributes.position, cc = new Float32Array(cp.count * 3);
  for (let i = 0; i < cp.count; i++) { v.fromBufferAttribute(cp, i); const h = Math.sin(v.x * 1.7 + Math.sin(v.y * 1.3) * 2) + Math.sin(v.y * 1.9 + v.z * 0.7) + Math.sin(v.z * 1.6 + v.x), pathW = Math.abs(v.y - 5.6 - Math.sin(Math.atan2(v.z, v.x) * 3) * 0.5); col.set(0x67934a).lerp(new Color(0xb39a5c), Math.max(0, h * 0.2)).lerp(new Color(0x3f6e4a), Math.max(0, -h * 0.25)); if (pathW < 0.42) col.set(0xd9c39a); col.offsetHSL(0, 0, (R() - 0.5) * 0.025); cc.set([col.r, col.g, col.b], i * 3); }
  core.setAttribute('color', new THREE.BufferAttribute(cc, 3));
  const coreM = new THREE.Mesh(core, std({ vertexColors: true, roughness: 0.95 })); coreM.receiveShadow = coreM.castShadow = true; G.add(coreM);
  const dirs = Array.from({ length: 58 }, () => randDir(R)).filter((d) => d.y < 0.84);
  [0, 1, 3].forEach((k, j) => { const mine = dirs.filter((_, i) => i % 3 === j); G.add(instanced(treeGeo(R, k), leafMat, mine.length, (i, m, c) => { stand(m, mine[i].clone().multiplyScalar(A.garden.r * 0.98), mine[i], R() * 6, 0.9 + R() * 0.55); c.setScalar(0.85 + R() * 0.15); }, true)); });
  G.add(instanced(flowerGeo(R), leafMat, 170, (i, m, c) => { const d = randDir(R); stand(m, d.clone().multiplyScalar(A.garden.r * 0.99), d, R() * 6, 0.8 + R() * 0.7); c.set(petals[(R() * 5) | 0]); }));
  const pav = new THREE.Group(); pav.position.y = A.garden.r - 0.1;
  const ribs = []; for (let i = 0; i < 8; i++) ribs.push(xf(new THREE.TorusGeometry(2.1, 0.07, 5, 20, Math.PI), [0, 0, 0], [0, (i / 8) * Math.PI, 0]));
  ribs.push(xf(new THREE.TorusGeometry(2.1, 0.12, 6, 30), [0, 0, 0], [Math.PI / 2, 0, 0]), xf(new THREE.TorusGeometry(1.5, 0.07, 6, 30), [0, 1.47, 0], [Math.PI / 2, 0, 0]));
  pav.add(new THREE.Mesh(mergeGeometries(ribs), brass), new THREE.Mesh(new THREE.SphereGeometry(2.05, 24, 12, 0, 6.283, 0, Math.PI / 2), glowMat({ color: 0xffd9a0, inner: 0x5a3514, power: 1.6, gain: 0.75 })));
  G.add(pav);

  // planter islands: mossy globes in a brass cradle
  for (const s of A.islands) {
    const g = new THREE.Group(); g.position.copy(s.c);
    const moss = rough(new THREE.IcosahedronGeometry(s.r, 7), 0.06, 0.7);
    const mm = new THREE.Mesh(tint(moss, 0x6b9a4c, 0.25, R), leafMat); mm.castShadow = mm.receiveShadow = true;
    g.add(mm, new THREE.Mesh(new THREE.TorusGeometry(s.r * 1.04, 0.2, 8, 48), brass));
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(s.r * 1.04, 0.14, 8, 48), brass); r2.rotation.x = Math.PI / 2; g.add(r2);
    g.add(instanced(treeGeo(R, (R() * 4) | 0), leafMat, 6, (i, m) => { const d = randDir(R); stand(m, d.clone().multiplyScalar(s.r * 0.95), d, R() * 6, 0.75 + R() * 0.4); }, true));
    G.add(g);
  }

  // trellis hoops, wound with vines
  for (const s of A.hoops) {
    const g = hoop(G, s, iron, 0xffcf7a, 36, brass);
    const pts = []; const turns = 30, N = 700;
    for (let i = 0; i <= N; i++) { const t = (i / N) * 6.283, w = t * turns; const rr = s.R + Math.cos(w) * s.r * 0.95; pts.push(new Vector3(Math.cos(t) * rr, Math.sin(t) * rr, Math.sin(w) * s.r * 0.95)); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 900, 0.11, 5), std({ color: 0x4d7a35, roughness: 0.9 })));
    const leaf = tint(xf(new THREE.SphereGeometry(0.5, 6, 4), [0, 0.35, 0], [0, 0, 0], [0.7, 1, 0.14]), 0x6fae4a, 0.2, R);
    g.add(instanced(leaf, leafMat, 620, (i, m, c) => { const p = pts[(R() * N) | 0]; const d = randDir(R); stand(m, p, d, R() * 6, 0.6 + R() * 0.7); if (R() < 0.12) c.set(petals[(R() * 5) | 0]); else c.setHSL(0.25, 0.25, 0.7 + R() * 0.2); }));
  }

  // water globes: wobbling lenses that bend the sky behind them
  const waterGeo = new THREE.IcosahedronGeometry(1, 14);
  for (const w of A.globes) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, uniforms: { uT: { value: 0 }, uR: { value: 0 }, uP: { value: w.phase } },
      vertexShader: `uniform float uT, uR, uP; varying vec3 vN, vW; ${NOISE}
        float wob(vec3 p){ return 1.0 + 0.045*sin(p.x*3.0+uT*1.6+uP)+0.04*sin(p.y*3.6-uT*1.3)+0.035*sin(p.z*4.1+uT*1.9) + uR*0.09*sin(dot(p,vec3(9.0,7.0,8.0))+uT*22.0); }
        void main(){ vec3 p = position*wob(position); vec3 t = normalize(cross(position, vec3(0.31,0.9,0.2))), b = cross(position,t); float e=0.06;
          vec3 a = normalize(position+t*e), c = normalize(position+b*e); vec3 n = normalize(cross(a*wob(a)-p, c*wob(c)-p)); if(dot(n,position)<0.0) n=-n;
          vN = normalize(mat3(modelMatrix)*n); vec4 w = modelMatrix*vec4(p,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `varying vec3 vN, vW; uniform float uT, uR; ${SKIES.hothouse}
        void main(){ vec3 V = normalize(vW-cameraPosition), N = normalize(vN); float f = pow(1.0-max(dot(-V,N),0.0),3.0);
          vec3 r = refract(V,N,0.75), l = reflect(V,N); vec3 c = sky(r)*vec3(0.55,0.95,1.0)*1.1 + vec3(0.015,0.11,0.14);
          c = mix(c, sky(l)*1.2+vec3(0.10,0.16,0.18), 0.12+0.8*f); float s = max(dot(l,normalize(SUN)),0.0); c += vec3(1.0,0.9,0.7)*pow(s,90.0)*2.4; c += vec3(0.4,0.9,1.0)*(f*0.35 + uR*0.35);
          gl_FragColor = vec4(c, 0.62+0.38*f); }`,
    });
    const m = new THREE.Mesh(waterGeo, mat); m.scale.setScalar(w.r); G.add(m);
    ticks.push((dt, t) => { m.position.copy(w.c); mat.uniforms.uT.value = t; mat.uniforms.uR.value = w.ripple; });
  }

  // shafts of sunlight through the panes
  const sunDir = new Vector3(-0.62, 0.42, -0.66).normalize();
  const shaft = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec2 vU; varying vec3 vN, vV; void main(){ vU = uv; vec4 mv = modelViewMatrix*vec4(position,1.0); vV=-mv.xyz; vN=normalMatrix*normal; gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'varying vec2 vU; varying vec3 vN, vV; uniform float uT; void main(){ float e = abs(dot(normalize(vN),normalize(vV))); float a = pow(e,2.0)*smoothstep(0.0,0.25,vU.y)*smoothstep(1.0,0.5,vU.y)*(0.8+0.2*sin(uT*0.4+vU.y*3.0)); gl_FragColor = vec4(vec3(1.0,0.78,0.48)*a*0.042,1.0); }' });
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(3 + R() * 3, 6 + R() * 4, 105, 20, 1, true), shaft);
    m.quaternion.setFromUnitVectors(Y, sunDir); m.position.set((R() - 0.5) * 60, (R() - 0.5) * 50, (R() - 0.5) * 60); G.add(m);
  }
  ticks.push((dt, t) => { shaft.uniforms.uT.value = t; });

  return { group: G, sky: skyDome('hothouse'), ticks, fog: [0x1c2c38, 0.0042], dust: [0xffe2a8, 0.75], envGain: 0.75, exposure: 1.05, bloom: 0.26,
    hemi: [0xcfe6ff, 0x5a7a48, 1.0], sun: { color: 0xffdcaa, k: 3.3, dir: sunDir, shadow: true }, rim: { color: 0x7fb8ff, k: 0.7, dir: new Vector3(0.6, -0.3, 0.7) } };
}

// ---------------------------------------------------------------- 2. The Long Organ
function buildLongOrgan(A) {
  const G = new THREE.Group(), R = rng(31), ticks = [];
  const L = A.half, len = 2 * L;

  // ice walls: a capsule seen from inside, with glowing veins that pulse along the tunnel
  const profile = [];
  for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI / 2; profile.push(new THREE.Vector2(Math.sin(a) * (A.radius + 1), -L - Math.cos(a) * (A.radius + 1))); }
  for (let i = 1; i < 60; i++) profile.push(new THREE.Vector2(A.radius + 1, -L + (i / 60) * len));
  for (let i = 14; i >= 0; i--) { const a = (i / 14) * Math.PI / 2; profile.push(new THREE.Vector2(Math.sin(a) * (A.radius + 1), L + Math.cos(a) * (A.radius + 1))); }
  const wallGeo = new THREE.LatheGeometry(profile, 110); wallGeo.rotateX(Math.PI / 2);
  const ice = std({ color: 0x4a4380, roughness: 0.3, metalness: 0.15, side: THREE.DoubleSide, envMapIntensity: 0.9 });
  const iceU = { uT: { value: 0 } };
  ice.onBeforeCompile = (sh) => {
    sh.uniforms.uT = iceU.uT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vP; ${NOISE}`)
      .replace('#include <begin_vertex>', 'vP = position; float dsp = fbm(position*0.16)*3.0 + fbm(position*0.5)*0.8; vec3 inw = vec3(-position.xy/max(length(position.xy),0.01),0.0); vec3 transformed = position - inw*(dsp*0.9);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP; uniform float uT; ${NOISE}`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nvec3 fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); if (dot(fn, normalize(vViewPosition)) < 0.0) fn = -fn; normal = normalize(mix(normal, fn, 0.75));')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat ff = fbm(vP*vec3(0.22,0.22,0.1)); diffuseColor.rgb = mix(vec3(0.022,0.02,0.075), vec3(0.11,0.15,0.36), smoothstep(0.25,0.75,ff));')
      .replace('#include <emissivemap_fragment>', `float ve = abs(vnoise(vP*vec3(0.16,0.16,0.07)+3.0)-0.5); ve = smoothstep(0.05,0.0,ve)*smoothstep(0.35,0.6,fbm(vP*0.09+11.0));
        float pulse = 0.35+0.65*pow(0.5+0.5*sin(vP.z*0.09-uT*2.2),4.0);
        totalEmissiveRadiance += mix(vec3(0.12,0.65,0.95),vec3(0.85,0.25,1.0),vnoise(vP*0.05+2.0))*ve*pulse*0.8 + vec3(0.008,0.006,0.03)*ff;`);
  };
  G.add(new THREE.Mesh(wallGeo, ice));
  ticks.push((dt, t) => { iceU.uT.value = t; });

  // the pipes: rows of polished tubes along the wall, lit in a travelling wave like a keyboard
  const pipeMat = std({ color: 0xcdbfe8, roughness: 0.22, metalness: 0.95 });
  const pipes = [];
  for (let s = 0; s < 6; s++) for (let i = 0; i < 30; i++) {
    const a = (s / 6) * 6.283 + 0.35 + ((i % 5) - 2) * 0.062, z = -L + 6 + (Math.floor(i / 5) + 0.5) * ((len - 12) / 6), h = 8 + 7 * Math.abs(Math.sin(i * 0.9 + s));
    pipes.push({ a, z: z + ((i % 5) - 2) * 1.1, h, s, i });
  }
  const pipeG = new THREE.LatheGeometry([[0.5, -0.5], [0.72, -0.48], [0.72, 0.36], [0.6, 0.38], [0.6, 0.42], [0.95, 0.5], [0.85, 0.5], [0.5, 0.4]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
  G.add(instanced(pipeG, pipeMat, pipes.length, (i, m) => { const p = pipes[i], r = A.radius - 0.9; m.makeRotationX(Math.PI / 2 * (p.s % 2 ? 1 : -1)).scale(new Vector3(1, p.h, 1)).setPosition(Math.cos(p.a) * r, Math.sin(p.a) * r, p.z); }));
  const mouthMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const mouths = instanced(new THREE.SphereGeometry(0.55, 10, 6), mouthMat, pipes.length, (i, m) => { const p = pipes[i], r = A.radius - 0.9, k = p.s % 2 ? 1 : -1; m.makeTranslation(Math.cos(p.a) * r, Math.sin(p.a) * r, p.z + k * p.h * 0.49); });
  G.add(mouths);
  ticks.push((dt, t) => {
    for (let i = 0; i < pipes.length; i++) { const p = pipes[i], w = Math.pow(0.5 + 0.5 * Math.sin(p.z * 0.08 - t * 2.4 + p.s), 6); col.setHSL(0.78 - 0.24 * ((p.s % 3) / 2), 0.9, 0.12 + w * 0.6); col.multiplyScalar(0.5 + w * 2); mouths.setColorAt(i, col); }
    mouths.instanceColor.needsUpdate = true;
  });

  // crystals: tapered hexagonal spires with light inside
  const crysU = { uT: { value: 0 } };
  const crysMat = std({ color: 0x6a62c8, roughness: 0.08, metalness: 0.25, flatShading: true, envMapIntensity: 1.5 });
  crysMat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = crysU.uT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH; varying vec3 vC2;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = uv.y; vC2 = instanceColor;');
    sh.vertexShader = sh.vertexShader.replace('varying float vH;', 'varying float vH; ');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH; varying vec3 vC2; uniform float uT;')
      .replace('#include <emissivemap_fragment>', 'float fr = pow(max(1.0-abs(dot(normal,normalize(vViewPosition))),0.0),2.0); totalEmissiveRadiance += vC2*(pow(max(vH,0.0),2.2)*0.75 + fr*0.7 + 0.08 + 0.35*pow(0.5+0.5*sin(vH*7.0-uT*2.0),8.0));');
  };
  crysMat.defines = { USE_UV: '' };
  const spire = new THREE.CylinderGeometry(0.34, 1, 1, 6, 1); // tip at +Y, capped with a point
  const tipG = xf(new THREE.ConeGeometry(0.34, 0.14, 6), [0, 0.57, 0]); { const u = tipG.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 1); }
  const crysG = mergeGeometries([spire.toNonIndexed(), tipG.toNonIndexed()]);
  const shards = [];
  for (const c of A.crystals) {
    shards.push({ a: c.a, b: c.b, r: c.ra * 1.05, h: c.hue });
    for (let k = 0; k < 5; k++) { // smaller shards around each root
      const d = randDir(R).multiplyScalar(0.55), dir = c.b.clone().sub(c.a).normalize().add(d).normalize(), base = c.a.clone().add(randDir(R).multiplyScalar(3.4));
      shards.push({ a: base, b: base.clone().addScaledVector(dir, 5 + R() * 5), r: 0.7 + R() * 0.7, h: (c.hue + R() * 0.2) % 1 });
    }
  }
  G.add(instanced(crysG, crysMat, shards.length, (i, m, c) => {
    const s = shards[i], d = s.b.clone().sub(s.a), l = d.length(); d.normalize();
    stand(m, s.a.clone().addScaledVector(d, l / 2), d, R() * 6, [s.r, l, s.r]); c.setHSL(0.5 + s.h * 0.36, 0.9, 0.5);
  }));
  ticks.push((dt, t) => { crysU.uT.value = t; });

  // choir hoops
  const silver = std({ color: 0xe6dcff, roughness: 0.18, metalness: 1 });
  A.hoops.forEach((s, i) => hoop(G, s, silver, i === 1 ? 0xffa6f2 : 0x7fe3ff, 28, silver));

  // aurora curtains streaming down the tunnel
  const aur = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec2 vU; uniform float uT; void main(){ vU = uv; vec3 p = position; p.x += sin(p.z*0.05+uT*0.35)*4.0 + sin(p.z*0.13-uT*0.6)*1.6; p.y += cos(p.z*0.04+uT*0.3)*2.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.0); }',
    fragmentShader: `varying vec2 vU; uniform float uT; ${NOISE} void main(){ float n = vnoise(vec3(vU.x*60.0-uT*0.9, vU.y*1.5, uT*0.15)); float n2 = vnoise(vec3(vU.x*150.0-uT*2.0, 0.0, 3.0));
      float a = smoothstep(0.0,0.2,vU.y)*pow(max(1.0-vU.y,0.0),1.6)*smoothstep(0.3,0.8,n)*(0.5+0.5*n2)*smoothstep(0.0,0.06,vU.x)*smoothstep(1.0,0.94,vU.x);
      vec3 c = mix(vec3(0.15,0.95,0.75), vec3(0.8,0.25,1.0), vU.y*1.2); gl_FragColor = vec4(c*a*0.17,1.0); }` });
  for (let i = 0; i < 4; i++) {
    const g = new THREE.PlaneGeometry(len + 30, 15, 150, 1); g.rotateY(Math.PI / 2);
    const holder = new THREE.Group(), m = new THREE.Mesh(g, aur); m.position.y = 20; m.frustumCulled = false; holder.add(m); holder.rotation.z = i * 1.57 + 0.5; G.add(holder);
  }
  ticks.push((dt, t) => { aur.uniforms.uT.value = t; });

  // the gale itself: long threads racing down the core and back along the walls
  const N = 420, wind = new THREE.InstancedBufferGeometry(); wind.index = new THREE.PlaneGeometry(1, 1).index; wind.setAttribute('position', new THREE.PlaneGeometry(1, 1).attributes.position);
  const seed = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) { const core = i < N * 0.42; const r = core ? Math.sqrt(R()) * (A.windCore - 1) : 27 + R() * 5.5; seed.set([r, R() * 6.283, R(), core ? -1 : 1], i * 4); }
  wind.setAttribute('aS', new THREE.InstancedBufferAttribute(seed, 4)); wind.instanceCount = N;
  const windMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: { value: 0 } },
    vertexShader: `attribute vec4 aS; uniform float uT; varying float vA; varying float vX; varying float vD;
      void main(){ float L = ${(L + 14).toFixed(1)}; float sp = 0.16+0.10*fract(aS.z*7.3); float k = fract(aS.z + uT*sp); float z = (k*2.0-1.0)*L*aS.w;
        float an = aS.y + z*0.018; vec3 c = vec3(cos(an)*aS.x, sin(an)*aS.x, z); vec3 dir = vec3(0.0,0.0,aS.w); vec3 tc = normalize(cross(dir, cameraPosition-c));
        float len = 6.0+7.0*fract(aS.z*13.0); vec3 p = c + dir*position.x*len + tc*position.y*0.10; vX = position.x+0.5; vD = aS.w; vA = smoothstep(0.0,0.08,k)*smoothstep(1.0,0.92,k);
        gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }`,
    fragmentShader: 'varying float vA, vX, vD; void main(){ vec3 c = vD < 0.0 ? vec3(0.62,0.95,1.0) : vec3(0.85,0.6,1.0); gl_FragColor = vec4(c*vA*vX*vX*0.55,1.0); }' });
  const wm = new THREE.Mesh(wind, windMat); wm.frustumCulled = false; G.add(wm);
  ticks.push((dt, t) => { windMat.uniforms.uT.value = t; });

  // rose windows at both ends
  for (const [z, c1, c2] of [[1, '1.0,0.62,0.22', '0.1,0.75,0.75'], [-1, '0.85,0.35,1.0', '1.0,0.5,0.85']]) {
    const w = new THREE.Mesh(new THREE.CircleGeometry(19, 72), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uT: { value: 0 } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy/19.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec2 vP; uniform float uT; void main(){ float r = length(vP), a = atan(vP.y,vP.x); float n = r<0.34?8.0:16.0; float s = a*n/6.28318+(r>0.68?0.5:0.0); float f = fract(s)-0.5, id = floor(s);
        float pet = abs(f)*6.28318*r/n; float R0 = r<0.34?0.2:r<0.68?0.51:0.84; float d = length(vec2(pet,(r-R0)*0.72)); float lead = smoothstep(0.105,0.09,d); if(r<0.1){ lead=1.0; }
        float tw = 0.75+0.25*sin(id*2.4+uT*0.8+r*9.0); vec3 c = mix(vec3(${c1}),vec3(${c2}),fract(id*0.5+floor(r*3.0)*0.5)); vec3 o = c*lead*tw*(1.15-0.4*r) + vec3(0.05,0.04,0.1); o *= smoothstep(1.0,0.985,r); gl_FragColor = vec4(o*1.05,1.0); }` }));
    w.position.z = z * (L + A.radius * 0.82); if (z > 0) w.rotation.y = Math.PI; G.add(w);
    const f = new THREE.Mesh(new THREE.TorusGeometry(19.3, 0.9, 12, 90), silver); f.position.copy(w.position); G.add(f);
    ticks.push((dt, t) => { w.material.uniforms.uT.value = t; });
  }
  return { group: G, sky: skyDome('longorgan'), ticks, fog: [0x0d0c26, 0.008], dust: [0xbfd8ff, 0.7], envGain: 0.9, exposure: 1.12, bloom: 0.34,
    hemi: [0xbfb8ff, 0x2a3f78, 1.05], sun: { color: 0xffc9f2, k: 2.3, dir: new Vector3(0.3, 0.7, 0.75), shadow: false }, rim: { color: 0x58d8ff, k: 1.6, dir: new Vector3(-0.5, -0.4, -0.8) } };
}

// ---------------------------------------------------------------- 3. The Slag Crown
function buildSlagCrown(A) {
  const G = new THREE.Group(), R = rng(12), ticks = [], S = A.star;
  const iron = std({ color: 0x454c56, roughness: 0.55, metalness: 0.75 }), dark = std({ color: 0x23282f, roughness: 0.7, metalness: 0.6 }), brass = std({ color: 0xb98a4c, roughness: 0.32, metalness: 0.95 });

  // the captive star
  const starU = { uT: { value: 0 }, uH: { value: 0 } };
  const star = new THREE.Mesh(new THREE.IcosahedronGeometry(S.r, 24), new THREE.ShaderMaterial({ uniforms: starU,
    vertexShader: `varying vec3 vP, vN, vV; uniform float uT, uH; ${NOISE} void main(){ vec3 n = normalize(position); vP = n; float d = fbm(n*2.6+uT*0.25); vec3 p = position*(1.0+(d-0.45)*0.13*(1.0+uH)); vec4 mv = modelViewMatrix*vec4(p,1.0); vN = normalMatrix*n; vV = -mv.xyz; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vP, vN, vV; uniform float uT, uH; ${NOISE} void main(){ float a = fbm(vP*4.0+vec3(0.0,uT*0.22,uT*0.1)), b = fbm(vP*9.0-uT*0.3+a*2.0); float k = smoothstep(0.25,0.75,a*0.6+b*0.5);
      vec3 c = mix(vec3(0.75,0.10,0.02),vec3(1.7,0.72,0.16),k); c = mix(c,vec3(2.6,2.0,1.1),smoothstep(0.62,0.9,k)); float f = pow(1.0-max(dot(normalize(vN),normalize(vV)),0.0),2.0); c += vec3(1.5,0.55,0.15)*f; gl_FragColor = vec4(c*(1.0+uH*0.9),1.0); }` }));
  G.add(star);
  const corona = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: starU,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv*2.0-1.0; vec4 mv = modelViewMatrix*vec4(0.0,0.0,0.0,1.0); mv.xy += position.xy*78.0; gl_Position = projectionMatrix*mv; }',
    fragmentShader: `varying vec2 vU; uniform float uT, uH; ${NOISE} void main(){ float r = length(vU)*39.0, a = atan(vU.y,vU.x); float ray = 0.6+0.8*vnoise(vec3(cos(a)*3.5,sin(a)*3.5,uT*0.4)); float g = pow(max(1.0-r/39.0,0.0),3.4)*ray*0.8 + exp(-max(r-8.0,0.0)*0.5)*0.5; gl_FragColor = vec4(vec3(1.0,0.42,0.12)*g*(0.5+uH*0.9),1.0); }` }));
  corona.frustumCulled = false; G.add(corona);
  const wave = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 12), glowMat({ color: 0xff9a3c, inner: 0x3a0c02, power: 1.5, gain: 1, side: THREE.DoubleSide, uniforms: { uK: { value: 1 } }, extra: 'uniform float uK;', body: 'a *= uK*(0.55+0.9*fbm(vP*7.0+uT*2.0));' }));
  G.add(wave);
  const light = new THREE.PointLight(0xff8a3c, 950, 0, 1.7); G.add(light);
  ticks.push((dt, t) => {
    const warn = S.flareT < S.warn ? 1 - S.flareT / S.warn : 0, heat = Math.max(warn * (0.75 + 0.25 * Math.sin(t * 22)), S.wave >= 0 ? 1 - S.wave / S.waveMax : 0);
    starU.uT.value = t; starU.uH.value += (heat - starU.uH.value) * Math.min(1, dt * 8); light.intensity = 950 * (1 + starU.uH.value * 0.9 + Math.sin(t * 7) * 0.03);
    wave.visible = S.wave >= 0; if (wave.visible) { wave.scale.setScalar(S.wave); wave.material.uniforms.uK.value = Math.pow(1 - S.wave / S.waveMax, 0.7) * 1.25; wave.material.uniforms.uT.value = t; }
  });

  // drum wall: riveted plates with channels of running slag between them
  const H = A.halfH, rr = A.round, prof = [];
  for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + (i / 12) * Math.PI / 2; prof.push(new THREE.Vector2(A.radius - rr + Math.cos(a) * (rr + 0.8), -H + rr + Math.sin(a) * (rr + 0.8))); }
  for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI / 2; prof.push(new THREE.Vector2(A.radius - rr + Math.cos(a) * (rr + 0.8), H - rr + Math.sin(a) * (rr + 0.8))); }
  const wallU = { uT: { value: 0 }, uH: starU.uH };
  const wall = std({ color: 0xffffff, roughness: 0.62, metalness: 0.65, side: THREE.DoubleSide });
  wall.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, wallU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP; uniform float uT, uH; ${NOISE}
      vec4 plates(vec3 p){ float a = atan(p.z,p.x)/6.28318*48.0, y = p.y/5.6; a += mod(floor(y),2.0)*0.5; vec2 f = fract(vec2(a,y)), id = floor(vec2(a,y)); vec2 e = min(f,1.0-f)*vec2(7.8,5.6); return vec4(min(e.x,e.y), hash(vec3(id,1.0)), min(length(e-0.55),9.0), id.x); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec4 pl = plates(vP); float gr = fbm(vP*0.7); diffuseColor.rgb = mix(vec3(0.055,0.07,0.09),vec3(0.12,0.145,0.175),pl.y)*(0.6+0.7*gr); diffuseColor.rgb *= smoothstep(0.03,0.16,pl.x); diffuseColor.rgb += vec3(0.16,0.14,0.11)*smoothstep(0.2,0.12,pl.z);`)
      .replace('#include <emissivemap_fragment>', `float ch = abs(fract(atan(vP.z,vP.x)/6.28318*8.0+0.5)-0.5); float flow = fbm(vec3(vP.x*0.4,vP.y*0.25-uT*0.9,vP.z*0.4)); float ln = smoothstep(0.020,0.009,ch+0.006*vnoise(vP*0.8));
        totalEmissiveRadiance += mix(vec3(0.7,0.08,0.01),vec3(1.7,0.62,0.12),flow*flow*1.6)*ln*(0.9+uH); totalEmissiveRadiance += vec3(1.0,0.24,0.05)*step(0.965,pl.y)*smoothstep(0.5,0.7,pl.x)*step(0.45,fract(vP.y*1.6))*(0.4+0.3*sin(uT*2.0+pl.w));`);
  };
  G.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 128), wall));
  ticks.push((dt, t) => { wallU.uT.value = t; });

  // open roof and floor: spoked girders with space showing through
  const spokes = 24, capR = A.radius - rr;
  for (const s of [-1, 1]) {
    const y = s * (H + 0.7);
    G.add(instanced(new THREE.BoxGeometry(capR + 1, 0.9, 1.1), dark, spokes, (i, m) => { const a = (i / spokes) * 6.283; m.makeRotationY(-a).setPosition(Math.cos(a) * capR / 2, y, Math.sin(a) * capR / 2); }));
    for (const [r, w] of [[10, 0.8], [22, 0.6], [34, 0.6], [46, 0.9]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, w, 8, 80), r === 10 || r === 46 ? brass : iron); t.rotation.x = Math.PI / 2; t.position.y = y; G.add(t); }
    G.add(instanced(new THREE.SphereGeometry(0.42, 8, 6), new THREE.MeshBasicMaterial({ color: new Color(1.7, 0.5, 0.12) }), spokes * 2, (i, m) => { const a = ((i >> 1) / spokes) * 6.283, r = i % 2 ? 34 : 22; m.makeTranslation(Math.cos(a) * r, y - s * 0.9, Math.sin(a) * r); }));
    const pane = new THREE.Mesh(new THREE.CircleGeometry(capR + 1, 64), glowMat({ color: 0xff7a3a, inner: 0x040205, power: 2.4, gain: 0.16, side: THREE.DoubleSide })); pane.rotation.x = Math.PI / 2; pane.position.y = y; G.add(pane);
  }

  // spectator boxes: a glittering belt around the drum, rippling when the crowd stirs
  const boxesN = 40;
  G.add(instanced(new THREE.BoxGeometry(7.2, 3.6, 2.4), dark, boxesN, (i, m) => { const a = ((i + 0.5) / boxesN) * 6.283, r = A.radius + 0.1; m.makeRotationY(Math.PI / 2 - a).setPosition(Math.cos(a) * r, 0, Math.sin(a) * r); }));
  const crowdN = 1500, crowdP = new Float32Array(crowdN * 3), crowdC = new Float32Array(crowdN * 4);
  for (let i = 0; i < crowdN; i++) { const a = ((Math.floor(R() * boxesN) + 0.5 + (R() - 0.5) * 0.66) / boxesN) * 6.283, r = A.radius - 1.3; crowdP.set([Math.cos(a) * r, (Math.floor(R() * 3) - 1) * 0.95 + R() * 0.2, Math.sin(a) * r], i * 3); const w = R() < 0.4; crowdC.set(w ? [1, 0.62, 0.25, R()] : [1, 0.25, 0.15, R()], i * 4); }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(crowdP, 3)); cg.setAttribute('aC', new THREE.BufferAttribute(crowdC, 4));
  const cm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uE: { value: 0 } },
    vertexShader: 'attribute vec4 aC; varying vec3 vC; uniform float uT, uE; void main(){ vec3 p = position; p.y += abs(sin(uT*(5.0+aC.w*3.0)+aC.w*40.0))*0.5*uE; vC = aC.rgb*(0.5+0.5*sin(uT*(1.0+aC.w*2.0)+aC.w*50.0)+uE); vec4 mv = modelViewMatrix*vec4(p,1.0); gl_PointSize = min(360.0/-mv.z,16.0); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord-0.5); gl_FragColor = vec4(vC*smoothstep(0.5,0.05,d),1.0); }' });
  G.add(new THREE.Points(cg, cm));
  ticks.push((dt, t, x) => { cm.uniforms.uT.value = t; cm.uniforms.uE.value = x.cheer; });

  // pylons: ladle towers that pour molten beads toward the star
  const cap = [];
  for (const p of A.pylons) {
    const d = p.b.clone().sub(p.a), l = d.length(); d.normalize();
    const g = new THREE.Group(); g.position.copy(p.a); g.quaternion.setFromUnitVectors(Y, d);
    const parts = [[new THREE.CylinderGeometry(p.rb * 0.8, p.ra * 0.9, l, 10), [0, l / 2, 0]]];
    for (let i = 0; i < 6; i++) parts.push([new THREE.CylinderGeometry(p.ra * 1.12 - i * 0.12, p.ra * 1.12 - i * 0.12, 0.7, 10), [0, 3 + i * (l / 6.4), 0]]);
    const body = new THREE.Mesh(mergeGeometries(parts.map(([ge, pos]) => xf(ge, pos))), iron); body.castShadow = true; g.add(body);
    const ladle = new THREE.Mesh(new THREE.LatheGeometry([[0, -1.6], [1.6, -1.4], [2.5, -0.2], [2.6, 1.1], [2.9, 1.3], [2.8, 1.6], [2.3, 1.3], [2.2, 0.2], [0, -0.2]].map(([x, y]) => new THREE.Vector2(x, y)), 26), brass); ladle.position.y = l; g.add(ladle);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.3, 26), new THREE.MeshBasicMaterial({ color: new Color(2.0, 0.66, 0.14) })); pool.rotation.x = -Math.PI / 2; pool.position.y = l + 0.9; g.add(pool);
    const beads = []; for (let i = 0; i < 4; i++) beads.push(xf(new THREE.BoxGeometry(0.22, l * 0.8, 0.22), [Math.cos(i * 1.57 + 0.78) * p.ra * 0.86, l * 0.44, Math.sin(i * 1.57 + 0.78) * p.ra * 0.86]));
    g.add(new THREE.Mesh(mergeGeometries(beads), new THREE.MeshBasicMaterial({ color: new Color(1.25, 0.26, 0.05) })));
    G.add(g); cap.push(p.b.clone().addScaledVector(d, 1.2));
  }
  const dropsN = 260, drops = instanced(new THREE.IcosahedronGeometry(0.34, 1), new THREE.MeshBasicMaterial({ color: new Color(1.9, 0.6, 0.12) }), dropsN, () => {});
  drops.frustumCulled = false; const ds = Array.from({ length: dropsN }, () => [R(), R(), R()]);
  G.add(drops);
  ticks.push((dt, t) => {
    for (let i = 0; i < dropsN; i++) {
      const [s, o, w] = ds[i], from = cap[i % cap.length], k = (s + t * 0.13) % 1, fall = k * k * (1.4 - 0.4 * k);
      v.copy(from).multiplyScalar(1 - fall * 0.8); const bow = Math.sin(k * Math.PI) * 5; v.x += (o - 0.5) * 2.2 * (1 - k) - (from.z / 40) * bow; v.z += (w - 0.5) * 2.2 * (1 - k) + (from.x / 40) * bow; v.y += Math.sin(k * 3.14) * from.y * 0.35;
      drops.setMatrixAt(i, m4.makeScale(1, 1, 1).scale(v2.setScalar(0.45 + 0.75 * Math.sin(k * 3.1)))); m4.setPosition(v); drops.setMatrixAt(i, m4);
    }
    drops.instanceMatrix.needsUpdate = true;
  });

  // the crown hoop and the slag chunks
  hoop(G, A.hoops[0], brass, 0xff7a2a, 32, iron);
  const rock = std({ color: 0x3b2f30, roughness: 0.85, metalness: 0.3, flatShading: true });
  rock.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP; ${NOISE}`).replace('#include <emissivemap_fragment>', 'float cr = abs(vnoise(vP*2.3)-0.5); totalEmissiveRadiance += vec3(1.5,0.36,0.05)*smoothstep(0.045,0.0,cr);');
  };
  for (const s of A.chunks) {
    const m = new THREE.Mesh(rough(new THREE.IcosahedronGeometry(1, 3), 0.17, 1.1 + R()), rock); m.scale.setScalar(s.r); G.add(m);
    const ax = randDir(R); ticks.push((dt) => { m.position.copy(s.c); m.rotateOnAxis(ax, dt * 0.35); });
  }
  return { group: G, sky: skyDome('slagcrown'), ticks, fog: [0x140c12, 0.005], dust: [0xffa860, 0.95], envGain: 1.2, exposure: 1.05, bloom: 0.32,
    hemi: [0x9fb6d8, 0x5a4038, 1.15], sun: { color: 0x9fc0ff, k: 1.25, dir: new Vector3(0.4, 0.85, 0.3), shadow: false }, rim: { color: 0xff7a3a, k: 0.9, dir: new Vector3(-0.3, -0.9, 0.2) } };
}

const BUILD = { hothouse: buildHothouse, longorgan: buildLongOrgan, slagcrown: buildSlagCrown };

/** Builds an arena into the scene and sets up its light, fog and reflections. */
export class World {
  constructor(scene, renderer, arena) {
    this.scene = scene; this.arena = arena; this.time = 0;
    const W = this.def = BUILD[arena.id](arena);
    this.root = new THREE.Group(); scene.add(this.root);
    this.root.add(W.sky, W.group);
    // reflections come from the sky itself, with a few soft lamps so metal has something to catch
    const env = new THREE.Scene(); const dome = skyDome(arena.id); env.add(dome);
    for (const [d, k, s] of [[W.sun.dir, W.sun.k * 2.2, 60], [W.rim.dir, W.rim.k * 2, 70]]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(s, 16, 12), new THREE.MeshBasicMaterial({ color: new Color(d === W.sun.dir ? W.sun.color : W.rim.color).multiplyScalar(k) })); lamp.position.copy(d).normalize().multiplyScalar(300); env.add(lamp);
    }
    const pm = new THREE.PMREMGenerator(renderer);
    this.envRT = pm.fromScene(env, 0.02, 1, 1000); pm.dispose();
    env.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    scene.environment = this.envRT.texture; scene.environmentIntensity = W.envGain;
    scene.fog = new THREE.FogExp2(W.fog[0], W.fog[1]);
    this.hemi = new THREE.HemisphereLight(...W.hemi);
    this.sun = new THREE.DirectionalLight(W.sun.color, W.sun.k); this.rim = new THREE.DirectionalLight(W.rim.color, W.rim.k); this.rim.position.copy(W.rim.dir).multiplyScalar(100);
    this.sunDir = W.sun.dir.clone().normalize(); this.sun.position.copy(this.sunDir).multiplyScalar(90);
    if (W.sun.shadow) {
      this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.06;
      const c = this.sun.shadow.camera; c.left = c.bottom = -34; c.right = c.top = 34; c.near = 1; c.far = 190; c.updateProjectionMatrix();
    }
    this.root.add(this.hemi, this.sun, this.sun.target, this.rim);
    this.ctx = { cheer: 0 };
  }
  update(dt, focus) {
    this.time += dt; this.ctx.cheer = Math.max(0, this.ctx.cheer - dt * 0.5);
    for (const f of this.def.ticks) f(dt, this.time, this.ctx);
    if (this.sun.castShadow && focus) { this.sun.target.position.copy(focus); this.sun.position.copy(focus).addScaledVector(this.sunDir, 95); }
  }
  dispose() {
    this.scene.remove(this.root);
    this.root.traverse((o) => { o.geometry?.dispose(); if (o.material) o.material.dispose(); if (o.isInstancedMesh) o.dispose(); o.shadow?.map?.dispose(); });
    this.envRT.dispose(); this.scene.environment = null;
  }
}

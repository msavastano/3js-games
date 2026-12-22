// Everything that moves fast and glows: particles, wake trails, bolts, tethers, ram prows,
// shock rings, debris, cinders, and the dust field that makes speed visible.

import * as THREE from 'three';
import { CFG, CREWS } from './config.js';

const { Vector3, Matrix4, Quaternion, Color } = THREE;
const v = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), q = new Quaternion(), m4 = new Matrix4(), c1 = new Color();
const Z = new Vector3(0, 0, 1), Y = new Vector3(0, 1, 0);
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;

// ---------------------------------------------------------------- particles
class Particles {
  constructor(max) {
    this.max = max; this.i = 0;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max); this.life = new Float32Array(max); this.span = new Float32Array(max); this.drag = new Float32Array(max); this.base = new Float32Array(max);
    const g = this.geo = new THREE.BufferGeometry();
    for (const [k, a, n] of [['position', this.pos, 3], ['aC', this.col, 4], ['aS', this.size, 1]]) { const b = new THREE.BufferAttribute(a, n); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); }
    this.mat = new THREE.ShaderMaterial({ ...ADD, uniforms: { uH: { value: 700 } },
      vertexShader: 'attribute vec4 aC; attribute float aS; varying vec4 vC; uniform float uH; void main(){ vC = aC; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = aC.a <= 0.0 ? 0.0 : clamp(aS*uH/-mv.z, 1.0, 54.0); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'varying vec4 vC; void main(){ float d = length(gl_PointCoord-0.5)*2.0; float a = smoothstep(1.0,0.0,d); gl_FragColor = vec4(vC.rgb*(a*a+smoothstep(0.35,0.0,d)*0.8)*vC.a,1.0); }' });
    this.mesh = new THREE.Points(g, this.mat); this.mesh.frustumCulled = false;
  }
  add(p, vel, color, size, life, drag = 1.5) {
    const i = this.i; this.i = (i + 1) % this.max;
    this.pos.set([p.x, p.y, p.z], i * 3); this.vel.set([vel.x, vel.y, vel.z], i * 3); this.col.set([color.r, color.g, color.b, 1], i * 4);
    this.base[i] = this.size[i] = size; this.life[i] = this.span[i] = life; this.drag[i] = drag;
  }
  update(dt) {
    const { pos, vel, life, span, col, size, base, drag } = this;
    for (let i = 0; i < this.max; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt; const k = Math.max(0, life[i] / span[i]), d = Math.exp(-drag[i] * dt), j = i * 3;
      pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt; vel[j] *= d; vel[j + 1] *= d; vel[j + 2] *= d;
      col[i * 4 + 3] = k * k; size[i] = base[i] * (0.4 + 0.6 * k);
    }
    for (const k of ['position', 'aC', 'aS']) this.geo.attributes[k].needsUpdate = true;
  }
}

// ---------------------------------------------------------------- wake trails: camera-facing ribbons in one buffer
class Trails {
  constructor(count, points = 30) {
    this.count = count; this.n = points;
    this.p = Array.from({ length: count }, () => Array.from({ length: points }, () => new Vector3()));
    this.w = Array.from({ length: count }, () => new Float32Array(points)); this.colors = Array.from({ length: count }, () => new Color());
    this.fresh = new Array(count).fill(true); this.acc = 0;
    const N = count * points * 2; this.pos = new Float32Array(N * 3); this.col = new Float32Array(N * 3); const idx = [];
    for (let t = 0; t < count; t++) for (let i = 0; i < points - 1; i++) { const k = (t * points + i) * 2; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
    const g = this.geo = new THREE.BufferGeometry(); g.setIndex(idx);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ ...ADD, vertexColors: true, side: THREE.DoubleSide, fog: false })); this.mesh.frustumCulled = false;
  }
  /** Feeds the head of trail t. width 0 lets it die away. */
  head(t, p, width) {
    const P = this.p[t], W = this.w[t];
    if (this.fresh[t] || P[0].distanceToSquared(p) > 400) { for (const o of P) o.copy(p); W.fill(0); this.fresh[t] = false; }
    P[0].copy(p); W[0] = width;
  }
  shift(dt) { // a new sample every 1/50 s, so trail length means time, not frames
    this.acc += dt; const step = 0.02;
    while (this.acc >= step) { this.acc -= step; for (let t = 0; t < this.count; t++) { const P = this.p[t], W = this.w[t], last = P.pop(); last.copy(P[0]); P.unshift(last); W.copyWithin(1, 0, this.n - 1); } }
  }
  update(cam) {
    const { n, pos, col } = this;
    for (let t = 0; t < this.count; t++) {
      const P = this.p[t], W = this.w[t], C = this.colors[t];
      for (let i = 0; i < n; i++) {
        const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], k = 1 - i / (n - 1), w = W[i] * (0.25 + 0.75 * k), o = (t * n + i) * 6;
        v.subVectors(a, b); v2.subVectors(cam, P[i]); v3.crossVectors(v, v2); const l = v3.length(); if (l > 1e-5) v3.multiplyScalar(w / l); else v3.set(0, 0, 0);
        pos[o] = P[i].x + v3.x; pos[o + 1] = P[i].y + v3.y; pos[o + 2] = P[i].z + v3.z; pos[o + 3] = P[i].x - v3.x; pos[o + 4] = P[i].y - v3.y; pos[o + 5] = P[i].z - v3.z;
        const f = k * k * Math.min(1, W[i] * 14) * Math.min(1, v2.length() / 7); col[o] = col[o + 3] = C.r * f; col[o + 1] = col[o + 4] = C.g * f; col[o + 2] = col[o + 5] = C.b * f;
      }
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.color.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- dust: motes wrapped around the camera, smeared by speed
class Dust {
  constructor(color, gain, n = 900) {
    const g = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(1, 1); g.index = pl.index; g.setAttribute('position', pl.attributes.position);
    const s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random();
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
    this.mat = new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: { uV: { value: new Vector3() }, uK: { value: 0 }, uC: { value: new Color(color) }, uG: { value: gain }, uT: { value: 0 } },
      vertexShader: `attribute vec4 aS; uniform vec3 uV; uniform float uK, uT; varying vec2 vU; varying float vA;
        void main(){ const float B = 56.0; vec3 w = aS.xyz*B + vec3(sin(uT*0.3+aS.w*30.0), cos(uT*0.23+aS.w*50.0), sin(uT*0.19+aS.w*70.0))*0.6; vec3 rel = mod(w - cameraPosition, B) - 0.5*B; vec3 c = cameraPosition + rel;
          float sp = length(uV); vec3 dir = sp > 0.5 ? uV/sp : vec3(0.0,1.0,0.0); float len = 0.05 + sp*0.028*uK; float d = length(rel);
          vec3 side = normalize(cross(dir, rel)+1e-5); float wd = (0.022+0.03*aS.w)*(1.0+d*0.018); vec3 p = c + dir*position.x*max(len,wd*1.6) + side*position.y*wd;
          vU = position.xy*2.0; vA = smoothstep(0.5*B,0.3*B,d)*smoothstep(0.9,3.5,d)*(0.35+0.65*aS.w)*mix(0.7,1.0,uK); gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }`,
      fragmentShader: 'varying vec2 vU; varying float vA; uniform vec3 uC; uniform float uG; void main(){ float a = (1.0-abs(vU.x))*(1.0-vU.y*vU.y); gl_FragColor = vec4(uC*a*vA*uG,1.0); }' });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false;
  }
}

const MAX_BOLTS = 220, MAX_CINDERS = 24, MAX_RINGS = 24, MAX_DEBRIS = 160;

export class Fx {
  constructor(scene, match, world) {
    this.scene = scene; this.match = match; this.root = new THREE.Group(); scene.add(this.root);
    const n = match.flyers.length; this.t = 0;
    this.glow = match.crews.map((c) => new Color(CREWS[c].glow));
    this.parts = new Particles(3200); this.dust = new Dust(world.def.dust[0], world.def.dust[1]);
    this.trails = new Trails(n * 2);
    match.flyers.forEach((f, i) => { for (const k of [0, 1]) this.trails.colors[i * 2 + k].copy(this.glow[f.team]).multiplyScalar(f.isPlayer ? 1.1 : 0.9); });

    // bolts: a hot core and a coloured sheath, both instanced
    const long = new THREE.IcosahedronGeometry(1, 2);
    this.boltCore = new THREE.InstancedMesh(long, new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), MAX_BOLTS);
    this.boltHalo = new THREE.InstancedMesh(long, new THREE.MeshBasicMaterial({ ...ADD, fog: false, opacity: 0.55 }), MAX_BOLTS);
    this.boltHalo.setColorAt(0, c1.set(0xffffff));

    // tethers: twisted light with pulses running to the hand
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 6, 40, true); cyl.rotateX(Math.PI / 2);
    this.tetherMat = new THREE.ShaderMaterial({ ...ADD, uniforms: { uT: { value: 0 } }, side: THREE.DoubleSide,
      vertexShader: 'varying float vZ; varying vec3 vC; uniform float uT; void main(){ vZ = position.z+0.5; vC = instanceColor; vec3 p = position; float e = sin(vZ*3.1416); p.xy *= 0.6+0.4*sin(vZ*50.0-uT*40.0); p.x += sin(vZ*26.0-uT*31.0)*1.6*e; p.y += cos(vZ*21.0-uT*27.0)*1.6*e; gl_Position = projectionMatrix*viewMatrix*instanceMatrix*vec4(p,1.0); }',
      fragmentShader: 'varying float vZ; varying vec3 vC; uniform float uT; void main(){ float p = pow(0.5+0.5*sin(vZ*34.0+uT*36.0),5.0); gl_FragColor = vec4(vC*(0.75+p*2.2),1.0); }' });
    this.tethers = new THREE.InstancedMesh(cyl, this.tetherMat, n * 2); this.tethers.setColorAt(0, c1);

    // prow: the bow wave in front of anyone fast enough to ram
    const prof = []; for (let i = 0; i <= 14; i++) { const k = i / 14; prof.push(new THREE.Vector2(Math.sqrt(k) * 1.75, -k * 3.6)); }
    const pg = new THREE.LatheGeometry(prof, 26); pg.rotateX(-Math.PI / 2); // tip at the origin, opening toward +Z
    this.prowK = new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage); pg.setAttribute('aK', this.prowK);
    this.prowMat = new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: { uT: { value: 0 } },
      vertexShader: 'attribute float aK; varying float vK, vZ, vA; varying vec3 vC, vN, vV; void main(){ vK = aK; vC = instanceColor; vZ = position.z/3.6; vA = atan(position.y,position.x); vec4 mv = viewMatrix*instanceMatrix*vec4(position,1.0); vN = mat3(viewMatrix)*mat3(instanceMatrix)*normal; vV = -mv.xyz; gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'varying float vK, vZ, vA; varying vec3 vC, vN, vV; uniform float uT; void main(){ float z = clamp(1.0-vZ,0.0,1.0), f = pow(max(1.0-abs(dot(normalize(vN),normalize(vV))),0.0),1.6); float s = 0.55+0.45*sin(vA*9.0+vZ*7.0-uT*30.0); float a = vK*pow(z,1.5)*(0.18+f)*(0.6+0.6*s); gl_FragColor = vec4(mix(vC,vec3(1.0,0.95,0.85),pow(z,3.0)*0.6)*a*0.7,1.0); }' });
    this.prows = new THREE.InstancedMesh(pg, this.prowMat, n); this.prows.setColorAt(0, c1);

    // shock rings
    this.ringMesh = new THREE.InstancedMesh(new THREE.RingGeometry(0.94, 1, 64), new THREE.MeshBasicMaterial({ ...ADD, side: THREE.DoubleSide, fog: false }), MAX_RINGS); this.ringMesh.setColorAt(0, c1);
    this.rings = Array.from({ length: MAX_RINGS }, () => ({ life: 0, span: 1, p: new Vector3(), q: new Quaternion(), r: 1, c: new Color() })); this.ri = 0;

    // debris: scraps of vane and shell
    this.debrisMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.24, 0), new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.5, flatShading: true }), MAX_DEBRIS); this.debrisMesh.setColorAt(0, c1);
    this.debris = Array.from({ length: MAX_DEBRIS }, () => ({ life: 0, p: new Vector3(), v: new Vector3(), q: new Quaternion(), w: new Vector3(), c: new Color(), s: 1 })); this.di = 0;

    // cinders: a faceted ember in a cage of light
    this.cinderCore = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.55, 0), new THREE.MeshBasicMaterial({ fog: false }), MAX_CINDERS);
    this.cinderShell = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.05, 0), new THREE.MeshBasicMaterial({ ...ADD, wireframe: true, fog: false }), MAX_CINDERS);
    this.cinderHalo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ ...ADD, uniforms: { uT: { value: 0 } },
      vertexShader: 'varying vec2 vU; varying vec3 vC; void main(){ vU = uv*2.0-1.0; vC = instanceColor; vec4 mv = viewMatrix*instanceMatrix*vec4(0.0,0.0,0.0,1.0); mv.xy += position.xy*length(instanceMatrix[0].xyz); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'varying vec2 vU; varying vec3 vC; uniform float uT; void main(){ float r = length(vU), a = atan(vU.y,vU.x); float g = pow(max(1.0-r,0.0),2.6); float s = pow(abs(cos(a*2.0+uT*0.7)),40.0)*max(1.0-r,0.0)*0.7; gl_FragColor = vec4(vC*(g+s),1.0); }' }), MAX_CINDERS);
    for (const m of [this.cinderCore, this.cinderShell, this.cinderHalo]) m.setColorAt(0, c1);

    // the light column that announces a Heart Cinder
    this.beacon = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 90, 24, 1, true), new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uK: { value: 0 } },
      vertexShader: 'varying vec2 vU; varying vec3 vN, vV; void main(){ vU = uv; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalMatrix*normal; vV = -mv.xyz; gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'varying vec2 vU; varying vec3 vN, vV; uniform float uT, uK; void main(){ float e = abs(dot(normalize(vN),normalize(vV))); float y = abs(vU.y-0.5)*2.0; gl_FragColor = vec4(vec3(1.0,0.45,0.5)*e*e*(1.0-y)*(0.7+0.3*sin(vU.y*90.0-uT*9.0))*uK*0.8,1.0); }' }));
    this.beacon.position.copy(match.arena.heartAt); this.beacon.visible = false;

    for (const m of [this.boltCore, this.boltHalo, this.tethers, this.prows, this.ringMesh, this.debrisMesh, this.cinderCore, this.cinderShell, this.cinderHalo]) { m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.root.add(m); }
    this.root.add(this.parts.mesh, this.trails.mesh, this.dust.mesh, this.beacon);
  }

  // ---------------------------------------------------------------- one-shot effects
  burst(p, color, n, speed, size, life, base = null, drag = 2.2) {
    for (let i = 0; i < n; i++) { v.set(rnd(), rnd(), rnd()).normalize().multiplyScalar(speed * (0.25 + Math.random() * 0.9)); if (base) v.add(base); this.parts.add(p, v, color, size * (0.5 + Math.random()), life * (0.5 + Math.random() * 0.7), drag); }
  }
  ring(p, normal, color, r, span) {
    const o = this.rings[this.ri = (this.ri + 1) % MAX_RINGS]; o.life = o.span = span; o.p.copy(p); o.q.setFromUnitVectors(Z, v.copy(normal).normalize()); o.r = r; o.c.copy(color);
  }
  scraps(p, base, colors, n, speed) {
    for (let i = 0; i < n; i++) { const d = this.debris[this.di = (this.di + 1) % MAX_DEBRIS]; d.life = 2 + Math.random() * 1.6; d.p.copy(p); d.v.set(rnd(), rnd(), rnd()).normalize().multiplyScalar(speed * (0.3 + Math.random())).addScaledVector(base, 0.6); d.w.set(rnd(9), rnd(9), rnd(9)); d.c.set(colors[i % colors.length]); d.s = 0.5 + Math.random() * 1.1; }
  }

  /** Turns match events into effects. */
  event(e) {
    const G = this.glow, hot = c1.set(0xfff0d0).clone();
    switch (e.type) {
      case 'fire': this.burst(e.pos, G[e.f.team], 3, 7, 0.45, 0.12, e.f.vel, 6); break;
      case 'spark': this.burst(e.pos, G[e.team], 7, 11, 0.3, 0.35); break;
      case 'soak': case 'splash': this.burst(e.pos, c1.set(0x9fe8ff).clone(), e.type === 'splash' ? 42 : 12, 9, 0.4, 0.9, null, 1.2); break;
      case 'deflect': this.burst(e.pos, c1.set(0x9fdcff).clone(), 9, 10, 0.35, 0.3); this.ring(e.pos, v2.subVectors(e.pos, e.f.pos), c1.set(0x9fdcff).clone(), 2, 0.25); break;
      case 'hit': if (e.how === 'bolt') { this.burst(e.pos, hot, 6, 14, 0.4, 0.25, e.f.vel); this.burst(e.pos, G[1 - e.f.team], 8, 9, 0.45, 0.45, e.f.vel); } break;
      case 'ram': this.burst(e.pos, hot, 50, 34, 0.6, 0.6); this.ring(e.pos, e.a.vel, G[e.a.team], 11, 0.5); this.ring(e.pos, e.a.vel, hot, 6, 0.3); this.scraps(e.pos, e.a.vel, [CREWS[e.b.crew].main, CREWS[e.b.crew].trim], 10, 14); break;
      case 'clash': this.burst(e.pos, hot, 70, 30, 0.6, 0.6); this.ring(e.pos, v2.subVectors(e.a.pos, e.b.pos), hot, 9, 0.45); break;
      case 'ko': { const C = CREWS[e.f.crew]; this.burst(e.pos, G[e.f.team], 90, 26, 0.75, 1.1, v3.copy(e.f.vel).multiplyScalar(0.5)); this.burst(e.pos, hot, 30, 42, 0.45, 0.5); this.ring(e.pos, v2.set(rnd(), rnd(), rnd()), G[e.f.team], 9, 0.6); this.scraps(e.pos, e.f.vel, [C.main, C.second, C.trim], 22, 16); break; }
      case 'kick': this.ring(e.pos, e.n, G[e.f.team], 5, 0.35); this.burst(e.pos, G[e.f.team], 18, 12, 0.4, 0.4, v3.copy(e.n).multiplyScalar(6)); break;
      case 'bump': this.burst(e.pos, hot, Math.min(20, e.force | 0), 8, 0.3, 0.4); break;
      case 'dodge': this.ring(e.pos, e.f.vel, G[e.f.team], 3.2, 0.3); break;
      case 'sling': this.ring(e.f.pos, e.f.vel, G[e.f.team], 5.5, 0.45); this.burst(e.f.pos, G[e.f.team], 16, 8, 0.45, 0.45, e.f.vel); break;
      case 'tether': this.burst(e.point, G[e.f.team], 14, 9, 0.45, 0.35); break;
      case 'respawn': this.ring(e.pos, e.f.fwd, G[e.f.team], 7, 0.7); this.burst(e.pos, G[e.f.team], 40, 13, 0.55, 0.7); break;
      case 'grab': { const c = e.heart ? c1.set(0xff7f92).clone() : G[e.saved ? e.team : 1 - e.team]; this.burst(e.pos, c, e.heart ? 90 : 40, 15, 0.6, 0.8, e.f.vel); this.ring(e.pos, e.f.fwd, c, e.heart ? 10 : 4.5, 0.5); break; }
      case 'heart': this.ring(e.pos, Y, c1.set(0xff7f92).clone(), 14, 1); this.burst(e.pos, c1.set(0xffa0a8).clone(), 70, 18, 0.7, 1.2); break;
    }
  }

  // ---------------------------------------------------------------- per frame
  update(dt, views, camera, camVel) {
    this.t += dt; const t = this.t, M = this.match, G = this.glow;
    this.tetherMat.uniforms.uT.value = this.prowMat.uniforms.uT.value = this.cinderHalo.material.uniforms.uT.value = t;
    // jets, trails, prows, tethers per flyer
    this.trails.shift(dt); let prow = 0, rope = 0;
    M.flyers.forEach((f, i) => {
      const view = views[i], on = f.alive && !f.hidden, w = on ? Math.min(1, Math.max(0, f.speed - 9) / 30) : 0;
      view.at('vaneRU', 0.62, 0, 0, v); this.trails.head(i * 2, v, 0.018 + w * 0.05); if (!w) this.trails.w[i * 2][0] = 0;
      view.at('vaneLU', -0.62, 0, 0, v); this.trails.head(i * 2 + 1, v, 0.018 + w * 0.05); if (!w) this.trails.w[i * 2 + 1][0] = 0;
      if (on && f.input.move.lengthSq() > 0.1 && Math.random() < dt * (f.boosting ? 130 : 26)) { view.at(Math.random() < 0.5 ? 'footR' : 'footL', 0, -0.12, 0, v); v2.copy(f.vel).multiplyScalar(0.55).add(v3.set(rnd(1.5), rnd(1.5), rnd(1.5))); this.parts.add(v, v2, G[f.team], f.boosting ? 0.75 : 0.4, f.boosting ? 0.45 : 0.28, 2); }
      if (!f.alive && f.outT < 2 && Math.random() < dt * 40) { v2.copy(f.vel).multiplyScalar(0.3).add(v3.set(rnd(3), rnd(3), rnd(3))); this.parts.add(f.pos, v2, G[f.team], 0.6, 0.7, 1.5); }
      const k = on ? Math.max(0, (f.rush - CFG.rush.ramAt * 0.75) / (1 - CFG.rush.ramAt * 0.75)) : 0;
      if (k > 0.02) { v.copy(f.vel).normalize(); q.setFromUnitVectors(Z, v3.copy(v).negate()); v2.copy(f.pos).addScaledVector(v, 2.5 + k * 0.5); this.prows.setMatrixAt(prow, m4.compose(v2, q, v3.setScalar(0.85 + k * 0.4))); this.prows.setColorAt(prow, G[f.team]); this.prowK.setX(prow, k); prow++; }
      if (on && f.tether.on) { view.at('foreL', -0.02, -0.3, 0.08, v); v2.subVectors(f.tether.point, v); const l = v2.length(); q.setFromUnitVectors(Z, v2.divideScalar(l)); v3.copy(v).addScaledVector(v2, l / 2); for (const r of [0.028, 0.075]) { this.tethers.setMatrixAt(rope, m4.compose(v3, q, v.set(r, r, l))); this.tethers.setColorAt(rope, c1.copy(G[f.team]).multiplyScalar(r < 0.05 ? 1 : 0.2)); rope++; } if (Math.random() < dt * 30) this.burst(f.tether.point, G[f.team], 1, 5, 0.4, 0.3); }
    });
    this.flush(this.prows, prow); this.prowK.needsUpdate = true; this.flush(this.tethers, rope);
    // bolts
    const n = Math.min(M.bolts.length, MAX_BOLTS);
    for (let i = 0; i < n; i++) { const b = M.bolts[i], big = 1 + b.rush * 0.9; q.setFromUnitVectors(Z, v.copy(b.vel).normalize()); this.boltCore.setMatrixAt(i, m4.compose(b.pos, q, v2.set(0.07 * big, 0.07 * big, 1.25))); this.boltHalo.setMatrixAt(i, m4.compose(b.pos, q, v2.set(0.2 * big, 0.2 * big, 1.9 + b.rush))); this.boltHalo.setColorAt(i, G[b.team]); }
    this.flush(this.boltCore, n); this.flush(this.boltHalo, n);
    // rings
    let r = 0; for (const o of this.rings) { if (o.life <= 0) continue; o.life -= dt; const k = 1 - Math.max(0, o.life) / o.span, e = 1 - Math.pow(1 - k, 3); this.ringMesh.setMatrixAt(r, m4.compose(o.p, o.q, v.setScalar(0.3 + o.r * e))); this.ringMesh.setColorAt(r, c1.copy(o.c).multiplyScalar((1 - k) * 1.2 * Math.min(1, o.p.distanceTo(camera.position) / 9))); r++; }
    this.flush(this.ringMesh, r);
    // debris
    let d = 0; for (const o of this.debris) { if (o.life <= 0) continue; o.life -= dt; if (o.p.distanceToSquared(camera.position) < 12) o.life = 0; o.p.addScaledVector(o.v, dt); o.v.multiplyScalar(Math.exp(-0.35 * dt)); const wl = o.w.length(); o.q.multiply(q.setFromAxisAngle(v.copy(o.w).divideScalar(wl), wl * dt)); this.debrisMesh.setMatrixAt(d, m4.compose(o.p, o.q, v.setScalar(o.s * Math.min(1, o.life * 1.5)))); this.debrisMesh.setColorAt(d, o.c); d++; }
    this.flush(this.debrisMesh, d);
    // cinders
    const cn = Math.min(M.cinders.length, MAX_CINDERS);
    for (let i = 0; i < cn; i++) {
      const c = M.cinders[i], s = (c.heart ? 2.1 : 1) * Math.min(1, c.age * 3) * (1 + Math.sin(t * 6 + c.id) * 0.08), blink = c.life < 4 && Math.sin(t * 16) < -0.2 ? 0.25 : 1;
      if (c.heart) c1.set(0xff6f86); else c1.copy(G[c.team]);
      q.setFromAxisAngle(v.set(0.4, 1, 0.2).normalize(), t * 1.8 + c.id); this.cinderCore.setMatrixAt(i, m4.compose(c.pos, q, v2.set(s, s * 1.5, s))); this.cinderCore.setColorAt(i, v3 && c1.clone().lerp(new Color(1, 1, 1), 0.45).multiplyScalar(1.3 * blink));
      q.setFromAxisAngle(v.set(1, 0.3, 0.5).normalize(), -t * 1.2); this.cinderShell.setMatrixAt(i, m4.compose(c.pos, q, v2.setScalar(s * 1.15))); this.cinderShell.setColorAt(i, c1.clone().multiplyScalar(0.7 * blink));
      this.cinderHalo.setMatrixAt(i, m4.compose(c.pos, q.identity(), v2.setScalar(s * 7.5))); this.cinderHalo.setColorAt(i, c1.multiplyScalar(0.8 * blink));
      if (Math.random() < dt * 14) this.burst(c.pos, G[c.team] ?? c1.set(0xff8f9a), 1, 1.5, 0.35, 0.8, null, 0.8);
    }
    this.flush(this.cinderCore, cn); this.flush(this.cinderShell, cn); this.flush(this.cinderHalo, cn);
    const want = M.heartWarned || M.cinders.some((c) => c.heart) ? 1 : 0, B = this.beacon.material.uniforms; B.uK.value += (want - B.uK.value) * Math.min(1, dt * 3); B.uT.value = t; this.beacon.visible = B.uK.value > 0.01;
    this.parts.update(dt); this.trails.update(camera.position);
    const D = this.dust.mat.uniforms; D.uV.value.copy(camVel); D.uK.value = Math.min(1, camVel.length() / 45); D.uT.value = t;
  }
  flush(m, n) { m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  resize(h, fov) { this.parts.mat.uniforms.uH.value = h / (2 * Math.tan((fov * Math.PI) / 360)); }
  dispose() { this.scene.remove(this.root); this.root.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); if (o.isInstancedMesh) o.dispose(); }); }
}

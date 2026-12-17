// "Juice": camera shake and a pooled particle system drawn in one draw call.
// Adapted from the starter template for space: no floor, optional gravity, drag instead.
import * as THREE from 'three';

/** Trauma-based screen shake: add(0..1) on impacts, read `offset` each frame. */
export class Shake {
  constructor(maxOffset = 0.5) {
    this.trauma = 0;
    this.maxOffset = maxOffset;
    this.offset = new THREE.Vector3();
  }
  add(amount) { this.trauma = Math.min(1, this.trauma + amount); }
  update(dt, time) {
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    const s = this.trauma * this.trauma * this.maxOffset;
    this.offset.set(Math.sin(time * 47.3) * s, Math.sin(time * 39.1 + 1.7) * s, Math.sin(time * 53.9 + 3.1) * s);
  }
}

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _c = new THREE.Color();

/** Fixed-size particle pool on a single InstancedMesh. burst() reuses the oldest slots. */
export class Particles {
  constructor(scene, capacity = 600, { gravity = 0, drag = 1.8, size = 0.09 } = {}) {
    this.capacity = capacity;
    this.gravity = gravity;
    this.drag = drag;
    this.mesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(size, 0),
      new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      capacity,
    );
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.renderOrder = 5;
    this.pos = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.next = 0;
    const black = new THREE.Color(0);
    for (let i = 0; i < capacity; i++) {
      this.mesh.setColorAt(i, black);
      this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
    }
    scene.add(this.mesh);
  }

  /** Spray `count` particles from `position`. `flat` keeps them near the orbital plane. */
  burst(position, color, count = 24, speed = 4, life = 0.7, flat = 0.35) {
    _c.set(color);
    for (let n = 0; n < count; n++) {
      const i = this.next;
      this.next = (this.next + 1) % this.capacity;
      const a = Math.random() * Math.PI * 2;
      const u = (Math.random() * 2 - 1) * flat;
      const r = Math.sqrt(1 - u * u);
      const v = speed * (0.35 + Math.random() * 0.65);
      this.pos[i * 3] = position.x;
      this.pos[i * 3 + 1] = position.y;
      this.pos[i * 3 + 2] = position.z;
      this.vel[i * 3] = r * Math.cos(a) * v;
      this.vel[i * 3 + 1] = u * v;
      this.vel[i * 3 + 2] = r * Math.sin(a) * v;
      this.life[i] = this.maxLife[i] = life * (0.6 + Math.random() * 0.4);
      this.mesh.setColorAt(i, _c);
    }
    this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt) {
    const k = Math.exp(-this.drag * dt);
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const f = Math.max(0, this.life[i] / this.maxLife[i]);
      this.vel[i * 3] *= k;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * k - this.gravity * dt;
      this.vel[i * 3 + 2] *= k;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      _e.set(f * 9, f * 7, 0);
      _q.setFromEuler(_e);
      _s.setScalar(f);
      _p.set(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
      this.mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    this.life.fill(0);
    for (let i = 0; i < this.capacity; i++) this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

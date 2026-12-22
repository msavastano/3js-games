// Cameras. Four play views you can switch between, plus short automatic cuts ("action cams") for
// slings, rams and knockouts, an arena fly-in, a finish shot, and a director for the menu.
// The rig also owns time: action cams slow the match down so a cut never costs you control.

import * as THREE from 'three';
import { CFG } from './config.js';

const { Vector3, Quaternion, MathUtils } = THREE;
const v = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), up = new Vector3(), q = new Quaternion(), hit = new Vector3();
const UP = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const damp = (k, dt) => 1 - Math.exp(-k * dt);
export const VIEWS = ['Chase', 'Shoulder', 'Helmet', 'Wide'];

export class CameraRig {
  constructor(camera) {
    this.cam = camera; this.view = 0; this.shot = null; this.trauma = 0; this.timeScale = 1; this.action = 2; // 0 off, 1 knockouts only, 2 all
    this.lag = new Vector3(); this.roll = 0; this.fov = CFG.camera.fov; this.vel = new Vector3(); this.prev = new Vector3(); this.cool = 0; this.bars = 0; this.kick = 0; this.reduce = false;
    this.pos = new Vector3(); this.quat = new Quaternion(); this.dirT = 0; this.snap = true;
  }
  reset() { this.shot = null; this.trauma = 0; this.timeScale = 1; this.lag.set(0, 0, 0); this.roll = 0; this.cool = 6; this.snap = true; this.dirT = 0; this.kick = 0; }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  punch(a) { this.kick = Math.min(24, this.kick + a); }

  /** Asks for an action cam. Returns true if the cut happens. */
  cut(type, data = {}) {
    const S = { ko: [1.15, 0.28, 2], ram: [1.0, 0.24, 2], sling: [0.85, 0.5, 1], out: [2.6, 1, 3], intro: [4.6, 1, 4], end: [99, 0.35, 5] }[type];
    if (S[2] < 4 && this.action === 0 && type !== 'out') return false;
    if (type === 'sling' && (this.action < 2 || this.cool > 0)) return false;
    if (this.shot && this.shot.rank >= S[2]) return false;
    this.shot = { type, t: 0, dur: S[0], slow: S[1], rank: S[2], seed: Math.random(), side: Math.random() < 0.5 ? 1 : -1, at: new Vector3(), look: new Vector3(), ...data };
    if (type === 'sling') this.cool = 13; else this.cool = Math.max(this.cool, 5);
    if (type === 'sling') { // plant a camera ahead of the flyer and let them rip past it
      const f = data.f; v.copy(f.vel).normalize(); v2.crossVectors(v, f.fwd); if (v2.lengthSq() < 0.02) v2.crossVectors(v, UP); v2.normalize();
      this.shot.at.copy(f.pos).addScaledVector(f.vel, 0.2).addScaledVector(v2, 3.6 * this.shot.side).addScaledVector(v3.crossVectors(v2, v), 1.2);
    }
    if (type === 'sling' && !data.arena.clear(this.shot.at, data.f.pos)) { this.shot = null; this.cool = 2; return false; }
    if (data.pos) this.shot.look.copy(data.pos);
    if (type === 'ko' || type === 'ram') { v.copy(data.f.vel).normalize(); v2.crossVectors(v, UP).normalize(); if (v2.lengthSq() < 0.1) v2.set(1, 0, 0); this.shot.axis = v.clone(); this.shot.sideV = v2.clone(); }
    return true;
  }

  /** Real-time dt. Fills the camera and sets timeScale for the sim. */
  update(dt, match, views, opts = {}) {
    const cam = this.cam, f = match.player, A = match.arena; this.cool -= dt;
    let shot = this.shot;
    if (shot) { shot.t += dt; if (shot.t > shot.dur || (shot.type === 'out' && f.alive)) { this.shot = shot = null; this.snap = true; } }
    let wantFov = CFG.camera.fov, hide = false, slow = 1, bars = 0, hard = false;

    if (opts.director) this.direct(dt, match);
    else if (shot && this[`_${shot.type}`]) {
      const r = this[`_${shot.type}`](shot, dt, match, views); wantFov = r?.fov ?? 58; hard = true;
      if (r?.look) this.unblock(A, r.look);
      slow = shot.slow; bars = shot.rank >= 4 ? 0.09 : 0.055;
    } else { hide = this.play(dt, f, A, views); wantFov = this.wantFov; }
    f.hidden = hide;

    // slow motion eases back instead of snapping
    const target = opts.director ? 1 : slow; this.timeScale += (target - this.timeScale) * (target < this.timeScale ? 1 : damp(7, dt)); if (target < 1) this.timeScale = target;
    this.bars += (bars - this.bars) * damp(12, dt);

    // keep the lens out of the scenery
    if (!hide) { const d = A.dist(this.pos); if (d < 0.7) { A.normal(this.pos, v); this.pos.addScaledVector(v, 0.7 - d); } }
    cam.position.copy(this.pos); cam.quaternion.copy(this.quat);

    this.trauma = Math.max(0, this.trauma - dt * 1.5); this.kick *= Math.exp(-6 * dt);
    const T = performance.now() / 1000, rumble = opts.director || shot ? 0 : Math.max(0, f.rush - 0.35) * 0.09, s = (this.trauma ** 2 + rumble) * CFG.camera.shake * (this.reduce ? 0.25 : 1);
    if (s > 0.0005) {
      cam.quaternion.multiply(q.setFromEuler(new THREE.Euler(Math.sin(T * 47) * 0.045 * s, Math.sin(T * 53 + 2) * 0.045 * s, Math.sin(T * 41 + 4) * 0.06 * s)));
      cam.position.addScaledVector(v.set(Math.sin(T * 61), Math.sin(T * 57 + 1), 0).applyQuaternion(cam.quaternion), 0.28 * s);
    }
    this.fov = hard || this.snap ? wantFov : this.fov + (wantFov - this.fov) * damp(5.5, dt);
    const fov = Math.min(118, this.fov + (this.reduce ? this.kick * 0.3 : this.kick)); // portrait screens keep a usable width
    const asp = cam.aspect, fit = asp < 1 ? 2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.min(1.35, 1 / asp ** 0.5)) * (180 / Math.PI) : fov;
    if (Math.abs(cam.fov - fit) > 0.01) { cam.fov = fit; cam.updateProjectionMatrix(); }
    if (this.snap) this.prev.copy(cam.position);
    v.subVectors(cam.position, this.prev).divideScalar(Math.max(dt, 1e-3)); if (v.length() > 90) v.copy(f.vel); this.vel.lerp(v, damp(12, dt)); this.prev.copy(cam.position);
    this.snap = false; cam.updateMatrixWorld();
  }

  /** The view you actually fly with. Returns true when the player's own body should be hidden. */
  play(dt, f, A, views) {
    const C = CFG.camera, name = VIEWS[this.view], rush = f.rush, K = this.reduce ? 0.35 : 1;
    // the camera is on a spring: acceleration drags it back, turns roll it
    v.copy(f.accel).multiplyScalar(-0.021 * K).clampLength(0, 2.6);
    this.lag.lerp(v, damp(5.5, dt));
    const turn = views[0].bank ?? 0; this.roll += ((turn * C.rollFromTurn * 2.1 * K) - this.roll) * damp(6, dt);
    this.wantFov = C.fov + rush * C.fovRush * K + (f.boosting ? 6 : 0);
    if (name === 'Helmet') {
      views[0].at('head', 0, 0.16, -0.05, this.pos); this.pos.addScaledVector(this.lag, 0.03);
      this.quat.copy(f.quat).multiply(q.setFromAxisAngle(Z, this.roll * 1.2)); this.wantFov += 8; return true;
    }
    const o = name === 'Shoulder' ? C.shoulder : name === 'Wide' ? { back: 16, up: 5.5, side: 0 } : C.chase;
    v.set(o.side, o.up, o.back * (1 + rush * 0.12)).applyQuaternion(f.quat);
    v2.copy(f.pos).add(v).add(this.lag);
    // pull in when a wall is behind you
    v.subVectors(v2, f.pos); const len = v.length(); v.divideScalar(len);
    const t = A.raycast(f.pos, v, len + 0.8, hit, 0.4); if (t >= 0) v2.copy(f.pos).addScaledVector(v, Math.max(1.2, t - 0.8));
    this.pos.copy(v2);
    this.quat.copy(f.quat).multiply(q.setFromAxisAngle(Z, this.roll));
    if (name === 'Wide') this.quat.multiply(q.setFromAxisAngle(v.set(1, 0, 0), -0.14));
    return false;
  }

  aim(from, to, roll = 0, u = UP) { this.pos.copy(from); const m = CameraRig.m ??= new THREE.Matrix4(); m.lookAt(from, to, u); this.quat.setFromRotationMatrix(m); if (roll) this.quat.multiply(q.setFromAxisAngle(Z, roll)); }

  /** Moves the shot in front of anything standing between it and its subject. */
  unblock(A, look) {
    v.subVectors(this.pos, look); const d = v.length(); if (d < 1.5) return; v.divideScalar(d);
    v3.copy(look).addScaledVector(v, 1.2); const t = A.raycast(v3, v, d - 1.2, hit, 0.35); if (t >= 0) this.pos.copy(v3).addScaledVector(v, Math.max(0.8, t - 0.6));
  }

  // ---------------------------------------------------------------- action cams
  _sling(s, dt) { // fly-by: planted camera, whip pan
    const f = s.f, d = s.at.distanceTo(f.pos); up.set(0, 1, 0).applyQuaternion(f.quat); this.aim(v3.copy(s.at), v.copy(f.pos), 0.16 * s.side, up);
    return { fov: MathUtils.clamp(74 - d * 1.1, 30, 74) };
  }
  _ram(s) { return this._ko(s); }
  _ko(s) { // swing around the impact while the pieces fly
    const k = s.t / s.dur, a = (-0.7 + k * 1.5) * s.side; s.look.lerp(s.victim.pos, 0.08);
    v.copy(s.sideV).multiplyScalar(Math.cos(a)).addScaledVector(s.axis, Math.sin(a) * 0.9); v.y += 0.35; v.normalize();
    this.aim(v3.copy(s.look).addScaledVector(v, 6.4 + k * 2.6), s.look, 0.14 * s.side * (1 - k)); return { fov: 62 - k * 8, look: s.look };
  }
  _out(s, dt, match) { // you are out: drift off your own body, then watch who did it
    const f = match.player, by = f.killer;
    if (s.t < 1.15 || !by?.alive) { const a = s.seed * 6 + s.t * 0.6; v.set(Math.cos(a), 0.35, Math.sin(a)).normalize(); this.aim(v3.copy(f.pos).addScaledVector(v, 5.5 + s.t * 1.6), f.pos, 0.2 * s.side); return { fov: 60, look: f.pos }; }
    v.copy(by.vel).normalize().multiplyScalar(5.5); v2.set(1.2 * s.side, 0.7, 0).applyQuaternion(by.quat).multiplyScalar(2); this.aim(v3.copy(by.pos).add(v).add(v2), by.pos, 0.1 * s.side); return { fov: 62, look: by.pos };
  }
  _intro(s, dt, match, views) { // sweep the arena, whip past the rivals, then settle behind you
    const k = s.t / s.dur, A = match.arena, P = match.player;
    if (k < 0.5) { const j = k / 0.5, a = -0.9 + j * 1.5, r = A.bounds * (0.86 - j * 0.12); v3.set(Math.cos(a) * r * (A.id === 'longorgan' ? 0.3 : 0.8), r * 0.22 * Math.cos(j * 2.6), Math.sin(a) * r * 0.75); this.aim(v3, v.set(0, 0, 0), 0.25 * Math.cos(j * 3)); return { fov: 82 - j * 14 }; }
    const team = k < 0.74 ? 1 : 0, j = team ? (k - 0.5) / 0.24 : (k - 0.74) / 0.26, cap = match.flyers.find((x) => x.team === team);
    v.copy(cap.fwd); v2.crossVectors(v, UP).normalize();
    if (team) this.aim(v3.copy(cap.pos).addScaledVector(v, 6.2 - j * 1.2).addScaledVector(v2, -4.5 + j * 6).addScaledVector(UP, -0.7 + j), v.copy(cap.pos).addScaledVector(UP, 0.15), 0.12);
    else { const e = 1 - Math.pow(1 - j, 3), a = Math.PI * (1 - e) * 0.92; v3.copy(cap.pos).addScaledVector(cap.fwd, Math.cos(a) * -8.2 + (1 - e) * 1.5).addScaledVector(v2, Math.sin(a) * 6).addScaledVector(UP, 2.5 * e + 0.4); this.aim(v3, v.copy(cap.pos).addScaledVector(cap.fwd, 14 * e).addScaledVector(UP, 2.5 * e), (1 - e) * -0.15); }
    return { fov: 56 + (team ? 0 : j * 14) };
  }
  _end(s, dt, match) { // slow orbit around the winning captain
    const cap = match.flyers.filter((x) => x.team === match.winner && x.alive).sort((a, b) => b.cinders + b.kos - a.cinders - a.kos)[0] ?? match.player; const a = s.seed * 6 + s.t * 0.35;
    if (s.t < 1.1) return this._ko({ ...s, t: s.t, dur: 1.1, look: s.look, sideV: s.sideV ?? new Vector3(1, 0, 0), axis: s.axis ?? new Vector3(0, 0, 1), victim: cap });
    s.slow = 1; q.copy(cap.quat); v.set(Math.sin(a) * 2.6, 0.2 + Math.sin(a * 0.7) * 0.6, -4.1).applyQuaternion(q); this.aim(v3.copy(cap.pos).add(v), v2.copy(cap.pos).addScaledVector(up.set(0, 1, 0).applyQuaternion(q), 0.35), 0.06, up); return { fov: 48, look: cap.pos };
  }

  /** Menu director: cuts between flyers from changing angles every few seconds. */
  direct(dt, match) {
    this.dirT -= dt;
    if (this.dirT <= 0 || !this.dir?.f.alive) {
      const pool = match.flyers.filter((x) => x.alive); if (!pool.length) return;
      const f = pool.sort((a, b) => b.speed + (b.isPlayer ? 12 : 0) * Math.random() - a.speed)[(Math.random() * Math.min(3, pool.length)) | 0];
      this.dir = { f, kind: (Math.random() * 4) | 0, side: Math.random() < 0.5 ? 1 : -1, t: 0, at: new Vector3() }; this.dirT = 2.6 + Math.random() * 2.2; this.snap = true;
      v.set(4.5 * this.dir.side, 1.5, 0).applyQuaternion(f.quat); this.dir.at.copy(f.pos).addScaledVector(f.vel, 0.8).add(v);
    }
    const d = this.dir, f = d.f; d.t += dt; v.copy(f.vel); if (v.lengthSq() < 1) v.copy(f.fwd); v.normalize(); v2.crossVectors(v, UP).normalize();
    if (d.kind === 0) this.aim(v3.copy(f.pos).addScaledVector(v, 5).addScaledVector(v2, 2.2 * d.side).addScaledVector(UP, -0.8), f.pos, 0.15 * d.side);
    else if (d.kind === 1) this.aim(v3.copy(f.pos).addScaledVector(v, -6.5).addScaledVector(v2, 1.5 * d.side).addScaledVector(UP, 1.9), v.multiplyScalar(6).add(f.pos), -0.1 * d.side);
    else if (d.kind === 2) this.aim(v3.copy(f.pos).addScaledVector(v2, 5.2 * d.side).addScaledVector(UP, 0.7).addScaledVector(v, 1), f.pos, 0.1);
    else this.aim(v3.copy(d.at), f.pos, 0.12 * d.side);
    this.fov = d.kind === 3 ? MathUtils.clamp(70 - f.pos.distanceTo(d.at) * 1.2, 26, 70) : 62; this.snap = true;
  }
}

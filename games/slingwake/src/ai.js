// How the computer flies. A brain fills in the same `input` a human would, so rivals and
// crewmates obey the same physics, boost, heat and tether rules as the player.

import { Vector3, Quaternion } from 'three';
import { CFG } from './config.js';

const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3(), probe = new Vector3();
const inv = new Quaternion();
const rand = (lo, hi) => lo + Math.random() * (hi - lo);

export class Brain {
  constructor(flyer, match, skill) {
    this.f = flyer; this.m = match; this.skill = skill;
    this.think = rand(0, 0.5);
    this.mode = 'hunt'; this.target = null; this.cinder = null;
    this.burst = 0; this.rest = rand(0.5, 1.5); this.shot = 0;
    this.orbit = Math.random() < 0.5 ? 1 : -1; this.weave = rand(0, 6);
    this.slingT = rand(2, 6); this.look = new Vector3(0, 0, -1); this.move = new Vector3();
    this.ramT = 0; this.tetherDir = new Vector3(); this.stuck = 0;
  }

  decide() {
    const { f, m } = this;
    let best = null, bs = 0;
    // points on the table first
    for (const ci of m.cinders) {
      const d = f.pos.distanceTo(ci.pos);
      let s = (ci.team === f.team ? 0.7 : 1) * ci.value * 34 / (d + 9);
      // leave it to a crewmate who is closer
      for (const o of m.flyers) if (o !== f && o.alive && o.team === f.team && o.pos.distanceTo(ci.pos) < d * 0.8) s *= 0.45;
      if (s > bs) { bs = s; best = ci; }
    }
    this.cinder = bs > 0.75 ? best : null;
    // then somebody to fight; spread out so the player is never mobbed by everyone
    let t = null, ts = -1;
    for (const e of m.flyers) {
      if (!e.alive || e.team === f.team) continue;
      const d = f.pos.distanceTo(e.pos);
      let s = 60 / (d + 14) + (1 - e.guard / e.maxGuard) * 1.1 + (e === this.target ? 0.5 : 0);
      let on = 0;
      for (const o of m.flyers) if (o !== f && o.team === f.team && o.brain?.target === e && !(o.isPlayer && !m.botPlayer)) on++;
      s -= on * (e.isPlayer ? 1.3 : 0.7);
      if (e.shield > 0) s -= 1.5;
      if (s > ts || !t) { ts = s; t = e; }
    }
    this.target = t;
    if (f.guard < f.maxGuard * 0.28 && f.hurtT < 3) this.mode = 'flee';
    else if (this.cinder) this.mode = 'grab';
    else if (m.heartWarned && f.slot % 2 === 0) this.mode = 'heart';
    else {
      const d = t ? f.pos.distanceTo(t.pos) : 99;
      if (this.mode === 'ram' && this.ramT > 0) return;
      if (t && d > 16 && d < 60 && f.boost > 45 && Math.random() < this.skill.ram * 0.4 && m.arena.clear(f.pos, t.pos)) { this.mode = 'ram'; this.ramT = 2.4; }
      else this.mode = 'hunt';
    }
  }

  update(dt) {
    const { f, m, skill } = this, I = f.input, A = m.arena;
    this.think -= dt; this.ramT -= dt; this.weave += dt;
    if (this.think <= 0) { this.think = skill.react * rand(0.7, 1.4); this.decide(); }
    if (this.target && !this.target.alive) this.target = null;
    if (this.cinder && !m.cinders.includes(this.cinder)) { this.cinder = null; this.think = Math.min(this.think, 0.15); if (this.mode === 'grab') this.mode = 'hunt'; }
    const t = this.target, mv = this.move;
    let boost = false, urgent = false;

    if (this.mode === 'grab' && this.cinder) {
      const d = f.pos.distanceTo(this.cinder.pos);
      mv.copy(this.cinder.pos).addScaledVector(this.cinder.vel, Math.min(1, d / 30)).sub(f.pos).addScaledVector(f.vel, -0.25).normalize();
      boost = d > 14; urgent = true;
    } else if (this.mode === 'heart') {
      mv.subVectors(A.heartAt, f.pos); const d = mv.length(); mv.normalize();
      if (d < 9) mv.multiplyScalar(0.2); boost = d > 28;
    } else if (this.mode === 'flee' && t) {
      mv.subVectors(f.pos, t.pos).normalize();
      b.copy(m.arena.spawns[f.team]).sub(f.pos).normalize(); mv.add(b).normalize(); boost = f.boost > 20;
    } else if (this.mode === 'ram' && t) {
      const d = f.pos.distanceTo(t.pos), lead = Math.min(1.2, d / Math.max(20, f.speed));
      mv.copy(t.pos).addScaledVector(t.vel, lead * 0.85).sub(f.pos).normalize();
      boost = true; urgent = true;
      if (this.ramT <= 0 || d > 75) this.mode = 'hunt';
    } else if (t) {
      a.subVectors(t.pos, f.pos); const d = a.length(); a.divideScalar(d || 1);
      // circle at mid range, weaving, so the fight keeps moving
      b.crossVectors(a, A.up); if (b.lengthSq() < 0.01) b.set(1, 0, 0); b.normalize();
      c.crossVectors(b, a);
      const close = d > 34 ? 1 : d < 17 ? -0.6 : 0.15;
      mv.copy(a).multiplyScalar(close).addScaledVector(b, this.orbit * 0.85).addScaledVector(c, Math.sin(this.weave * 1.3) * 0.6).normalize();
      boost = d > 45 && f.boost > 35;
      if (Math.random() < dt * 0.12) this.orbit *= -1;
    } else {
      mv.copy(A.heartAt).sub(f.pos); if (mv.length() < 14) mv.set(Math.sin(this.weave), Math.cos(this.weave * 0.7), Math.sin(this.weave * 0.4)); mv.normalize();
    }

    // look ahead and bend away from whatever is in the way
    const ahead = Math.min(16, 5 + f.speed * 0.45);
    probe.copy(f.vel); if (probe.lengthSq() < 4) probe.copy(mv); probe.normalize().multiplyScalar(ahead).add(f.pos);
    const near = Math.min(A.dist(f.pos), A.dist(probe));
    if (near < 6) {
      A.normal(A.dist(probe) < A.dist(f.pos) && A.dist(probe) > -3 ? probe : f.pos, n);
      mv.addScaledVector(n, (6 - near) * 0.32).normalize();
    }
    if (A.star) { // stay out of the furnace, and further out when it is about to flare
      const r = f.pos.length(), keep = A.star.flareT < A.star.warn || A.star.wave > 0 ? 38 : 19;
      if (r < keep) mv.addScaledVector(a.copy(f.pos).divideScalar(r || 1), ((keep - r) / keep) * 3.2).normalize();
    }

    // eyes: on the target when shooting, otherwise along the path
    let lookDir = mv, fire = false;
    this.shot -= dt; this.rest -= dt;
    if (t && this.mode !== 'ram') {
      const d = f.pos.distanceTo(t.pos);
      if (d < 78) {
        m.leadPoint(f, t, a).sub(f.pos).normalize();
        if (!urgent || d < 40) {
          lookDir = a;
          const on = f.fwd.dot(a) > 0.985;
          if (on && this.rest <= 0 && this.burst <= 0 && A.clear(f.pos, t.pos)) this.burst = skill.burst * rand(0.7, 1.4) * CFG.bolt.cooldown;
          if (this.burst > 0) { this.burst -= dt; fire = on; if (this.burst <= 0) this.rest = skill.rest * rand(0.7, 1.5); }
        }
      }
    }
    this.look.lerp(lookDir, 1 - Math.exp(-9 * dt)); if (this.look.lengthSq() < 0.01) this.look.copy(mv); this.look.normalize();
    I.look = this.look; I.turn = 3.4 + skill.sling * 2;
    I.fire = fire; I.boost = boost;
    if (f.hurtT < 0.1 && f.dodgeCd <= 0 && Math.random() < dt * 5 * (1 - skill.react)) I.dodge = true;
    // kick off a wall when it helps
    if (f.kickT <= 0 && A.dist(f.pos) < 2.4 && mv.dot(A.normal(f.pos, n)) > 0.3 && f.speed < 24 && Math.random() < dt * 5) { I.look = mv; I.dodge = true; }

    // slings: grab something ahead and to the side, let go once pointed the right way
    this.slingT -= dt;
    if (f.tether.on) {
      const lined = f.speed > 4 && f.vel.dot(mv) > f.speed * 0.9 && f.tether.t > 0.55;
      if (lined || f.tether.t > 2.1) { I.tether = false; this.slingT = rand(2.2, 6) / (0.4 + skill.sling); }
    } else if (this.slingT <= 0 && !f.tether.held) {
      b.crossVectors(mv, A.up).normalize().multiplyScalar(this.orbit * rand(0.25, 0.7));
      this.tetherDir.copy(mv).add(b); this.tetherDir.y += rand(-0.3, 0.3); this.tetherDir.normalize();
      I.tetherDir = this.tetherDir; I.tether = true;
    } else if (f.tether.held) { I.tether = false; this.slingT = 0.8; }

    I.move.copy(mv).applyQuaternion(inv.copy(f.quat).invert());
  }
}

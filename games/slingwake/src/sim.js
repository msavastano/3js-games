// The match rules: flight, tethers, bolts, rams, cinders and scoring. No rendering or DOM, so a
// match can be fast-forwarded for tests. Things worth seeing or hearing are pushed to `events`.

import { Vector3, Quaternion } from 'three';
import { CFG, BUILDS, CREWS, rushOf } from './config.js';
import { makeArena, lookQuat } from './arenas.js';
import { Brain } from './ai.js';

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), n1 = new Vector3();
const q1 = new Quaternion();
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export class Flyer {
  constructor(id, team, crewId, slot) {
    const [name, build] = CREWS[crewId].flyers[slot];
    this.id = id; this.team = team; this.crew = crewId; this.slot = slot;
    this.name = name; this.build = build; this.stats = BUILDS[build];
    this.pos = new Vector3(); this.vel = new Vector3(); this.prevVel = new Vector3();
    this.accel = new Vector3();           // smoothed, drives limb sway and camera lag
    this.quat = new Quaternion();         // where the flyer looks
    this.fwd = new Vector3(0, 0, -1);
    this.input = { move: new Vector3(), yaw: 0, pitch: 0, roll: 0, fire: false, boost: false, tether: false, dodge: false, look: null };
    this.tether = { on: false, point: new Vector3(), off: new Vector3(), solid: null, len: 0, t: 0, held: false };
    this.maxGuard = CFG.guard.max * this.stats.guard;
    this.isPlayer = false; this.brain = null;
    this.kos = 0; this.outs = 0; this.cinders = 0; this.saves = 0; this.rams = 0; this.topSpeed = 0; this.shots = 0; this.hits = 0;
    this.reset();
  }
  reset() {
    this.state = 'fly'; this.guard = this.maxGuard; this.boost = CFG.boost.max; this.boostWait = 0;
    this.heat = 0; this.overheat = 0; this.cool = 0; this.hurtT = 99; this.shield = CFG.spawnShield;
    this.dodgeCd = 0; this.dodgeT = 0; this.dodgeDir = 1; this.kickT = 0; this.ramCd = 0; this.rush = 0; this.speed = 0;
    this.outT = 0; this.streak = 0; this.boosting = false; this.fireT = 9; this.lock = null; this.wind = 0; this.hitFlash = 0;
    this.tether.on = false; this.tether.held = false; this.killer = null; this.bumpT = 9; this.tumble = 0; this.ramT = 9;
  }
  get alive() { return this.state === 'fly'; }
}

export class Match {
  /** opts: { bot: true } lets the AI fly the player's captain (menu backdrop and tests). */
  constructor(level, opts = {}) {
    this.level = level; this.opts = opts;
    this.arena = makeArena(level.id);
    this.time = 0; this.clock = level.time; this.phase = 'ready'; this.readyT = opts.ready ?? 3;
    this.score = [0, 0]; this.target = level.target; this.overtime = false; this.winner = -1;
    this.events = [];
    this.flyers = []; this.bolts = []; this.cinders = [];
    this.freeBolts = [];
    this.heartT = CFG.heart.first; this.heartWarned = false;
    this._flares = this.arena.flares ?? 0;
    const crews = ['lanternjacks', level.rival];
    this.crews = crews;
    let id = 0;
    for (const team of [0, 1]) for (let i = 0; i < level.size; i++) {
      const f = new Flyer(id++, team, crews[team], i);
      f.brain = new Brain(f, this, team === 1 ? level.ai : level.crew);
      this.flyers.push(f);
      this.place(f, i);
      if (this.readyT > 0.5) f.shield = 0; // shields come up at the start signal
    }
    this.player = this.flyers[0];
    this.player.isPlayer = true;
    if (opts.bot) this.player.brain.skill = opts.botSkill ?? PLAYER_BOT;
    this.botPlayer = !!opts.bot;
  }

  emit(type, data = {}) { data.type = type; this.events.push(data); }

  place(f, i) {
    const s = this.arena.spawns[f.team];
    const n = this.level.size, a = (i / n) * Math.PI * 2 + 0.6, r = n > 1 ? 5.2 : 0;
    const side = Math.sign(s.z) || 1;
    if (i === 0) f.pos.copy(s); else f.pos.set(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, s.z + side * 1.5);
    f.fwd.copy(s).negate().normalize(); f.fwd.y = 0; f.fwd.normalize();
    lookQuat(f.fwd, Y, f.quat);
    f.vel.set(0, 0, 0); f.prevVel.set(0, 0, 0); f.accel.set(0, 0, 0);
  }

  // ---------------------------------------------------------------- main step
  step(dt) {
    if (this.phase === 'over') { this.overT = (this.overT ?? 0) + dt; }
    this.time += dt;
    this.arena.update(dt);
    if (this.phase === 'ready') {
      const before = Math.ceil(this.readyT);
      this.readyT -= dt;
      const now = Math.ceil(this.readyT);
      if (now !== before && now > 0) this.emit('count', { n: now });
      if (this.readyT <= 0) {
        this.phase = 'play'; this.emit('go');
        for (const f of this.flyers) f.vel.addScaledVector(f.fwd, 18);
      }
      for (const f of this.flyers) { this.steer(f, dt); f.shield = this.phase === 'play' ? CFG.spawnShield : 0; }
      return;
    }
    if (this.phase === 'play') {
      this.clock -= dt;
      if (this.clock <= 0) {
        this.clock = 0;
        if (this.score[0] !== this.score[1]) this.finish(this.score[0] > this.score[1] ? 0 : 1);
        else if (!this.overtime) { this.overtime = true; this.emit('overtime'); }
      }
      this.stepHeart(dt);
    }
    for (const f of this.flyers) this.stepFlyer(f, dt);
    this.stepRams();
    this.stepBolts(dt);
    this.stepCinders(dt);
    this.stepFlare();
  }

  finish(team) {
    if (this.phase === 'over') return;
    this.phase = 'over'; this.winner = team; this.overT = 0;
    this.emit('over', { winner: team });
  }

  // ---------------------------------------------------------------- flyers
  /** Turns the view: directly for the player, at a limited rate for the AI. */
  steer(f, dt) {
    const I = f.input;
    if (I.look) {
      lookQuat(I.look, this.arena.up, q1);
      f.quat.rotateTowards(q1, (I.turn ?? 4) * dt);
    } else {
      if (I.yaw) f.quat.multiply(q1.setFromAxisAngle(Y, I.yaw));
      if (I.pitch) f.quat.multiply(q1.setFromAxisAngle(X, I.pitch));
      if (I.roll) f.quat.multiply(q1.setFromAxisAngle(Z, I.roll * dt));
      else {
        // ease the horizon level again, unless looking nearly straight up or down
        v1.copy(Z).negate().applyQuaternion(f.quat);
        const flat = 1 - Math.abs(v1.dot(this.arena.up));
        if (flat > 0.12) { lookQuat(v1, this.arena.up, q1); f.quat.slerp(q1, 1 - Math.exp(-0.9 * Math.min(1, flat * 2) * dt)); }
      }
      I.yaw = I.pitch = 0;
    }
    f.quat.normalize();
    f.fwd.copy(Z).negate().applyQuaternion(f.quat);
  }

  stepFlyer(f, dt) {
    f.fireT += dt; f.hurtT += dt; f.bumpT += dt; f.ramT += dt; f.hitFlash = Math.max(0, f.hitFlash - dt * 5);
    if (f.state === 'out') {
      f.outT += dt; f.tumble += dt;
      f.vel.multiplyScalar(Math.exp(-0.5 * dt));
      this.move(f, dt);
      if (f.outT >= CFG.respawn && this.phase !== 'over') this.respawn(f);
      return;
    }
    const C = CFG.flight, I = f.input, stats = f.stats;
    if (f.brain && (!f.isPlayer || this.botPlayer)) f.brain.update(dt);
    this.steer(f, dt);
    f.shield = Math.max(0, f.shield - dt); f.dodgeCd -= dt; f.dodgeT = Math.max(0, f.dodgeT - dt); f.kickT = Math.max(0, f.kickT - dt); f.ramCd -= dt;
    if (f.hurtT > CFG.guard.regenDelay) f.guard = Math.min(f.maxGuard, f.guard + CFG.guard.regen * dt);

    // jets
    const pace = f.isPlayer || !f.brain ? 1 : f.brain.skill.speed;
    const want = v1.copy(I.move);
    if (want.lengthSq() > 1) want.normalize();
    want.applyQuaternion(f.quat);
    f.boosting = I.boost && f.boost > 1 && !(f.boostWait > 0 && f.boost < 12);
    if (f.boosting) {
      f.boost = Math.max(0, f.boost - CFG.boost.drain * dt); f.boostWait = CFG.boost.regenDelay;
      if (want.lengthSq() < 0.05) want.copy(f.fwd);
    } else {
      f.boostWait -= dt;
      if (f.boostWait <= 0) f.boost = Math.min(CFG.boost.max, f.boost + CFG.boost.regen * dt);
    }
    const power = want.length();
    const cap = (f.boosting ? C.boostSpeed : C.cruise) * pace * stats.thrust;
    if (power > 0.02) {
      const dir = v2.copy(want).divideScalar(power);
      const along = f.vel.dot(dir);
      const add = Math.min((f.boosting ? C.boostThrust : C.thrust) * stats.thrust * power * dt, Math.max(0, cap - along));
      f.vel.addScaledVector(dir, add);
      if (!f.tether.on) {
        // steer: sideways drift bends into the thrust direction and keeps most of its speed
        const s0 = f.vel.length();
        const k = 1 - Math.exp(-C.grip * power * dt);
        v3.copy(dir).multiplyScalar(f.vel.dot(dir)).sub(f.vel);
        f.vel.addScaledVector(v3, k);
        const s1 = f.vel.length();
        if (s1 > 0.1 && f.vel.dot(dir) > 0) f.vel.multiplyScalar(1 + (s0 / s1 - 1) * 0.6);
      }
    }
    if (this.phase === 'over' && f.cheer) f.vel.multiplyScalar(Math.exp(-2.5 * dt));
    let sp = f.vel.length();
    const over = Math.max(0, sp - cap);
    const drag = C.coastDrag + (sp > 0.01 && !f.tether.on ? (C.overDrag * over) / sp : 0);
    f.vel.multiplyScalar(Math.exp(-drag * dt));

    if (I.dodge) { I.dodge = false; this.dodge(f, want); }
    this.stepTether(f, dt);
    f.wind = this.arena.force(f.pos, f.vel, dt);

    sp = f.vel.length();
    if (sp > C.maxSpeed) f.vel.multiplyScalar(C.maxSpeed / sp);
    this.move(f, dt);

    f.speed = f.vel.length();
    f.topSpeed = Math.max(f.topSpeed, f.speed);
    f.rush += (rushOf(f.speed) - f.rush) * (1 - Math.exp(-7 * dt));
    v2.subVectors(f.vel, f.prevVel).divideScalar(Math.max(dt, 1e-4));
    if (v2.length() > 160) v2.setLength(160);
    f.accel.lerp(v2, 1 - Math.exp(-9 * dt));
    f.prevVel.copy(f.vel);

    // water globes refill the boost
    for (const g of this.arena.globes) {
      const inside = f.pos.distanceTo(g.c) < g.r;
      if (inside) {
        f.boost = Math.min(CFG.boost.max, f.boost + 90 * dt);
        if (g.ripple < 0.3) { g.ripple = 1; this.emit('splash', { pos: f.pos.clone(), f }); }
      }
    }
    if (this.arena.star && f.pos.length() < this.arena.star.r + 1.8) this.hurt(f, 45 * dt, null, 'star');

    // weapon
    f.cool -= dt; f.overheat = Math.max(0, f.overheat - dt);
    if (f.fireT > 0.25) f.heat = Math.max(0, f.heat - CFG.bolt.heatCool * dt);
    f.lock = this.findLock(f, f.isPlayer && !this.botPlayer ? CFG.assist.cone : 0.985);
    if (I.fire && this.phase === 'play' && f.cool <= 0 && f.overheat <= 0) this.fire(f);
  }

  move(f, dt) {
    f.pos.addScaledVector(f.vel, dt);
    const d = this.arena.dist(f.pos), r = CFG.flight.radius;
    if (d < r) {
      const hot = this.arena.lastSolid?.tag === 'star';
      this.arena.normal(f.pos, n1);
      f.pos.addScaledVector(n1, r - d);
      const into = f.vel.dot(n1);
      if (into < 0) {
        f.vel.addScaledVector(n1, -(1 + CFG.flight.bounce) * into);
        if (hot) f.vel.addScaledVector(n1, 14);
        if (into < -9 && f.bumpT > 0.2) { f.bumpT = 0; this.emit('bump', { f, pos: f.pos.clone(), n: n1.clone(), force: -into }); }
      }
    }
  }

  /** Near a surface this is a hard kick off the wall; in open space it is a quick side burst. */
  dodge(f, want) {
    const C = CFG.flight;
    const d = this.arena.dist(f.pos);
    if (d < C.kickRange && this.arena.lastSolid?.tag !== 'star') {
      if (f.kickT > 0) return;
      this.arena.normal(f.pos, n1);
      v3.copy(f.fwd).addScaledVector(n1, 0.35);
      if (v3.dot(n1) < 0.15) v3.addScaledVector(n1, 0.3 - v3.dot(n1)); // never kick into the wall
      v3.normalize();
      const s = Math.max(C.kickSpeed * f.stats.thrust, f.vel.length() * 1.08 + 5);
      f.vel.copy(v3).multiplyScalar(Math.min(s, C.maxSpeed));
      f.kickT = 0.45; f.dodgeCd = 0.3;
      if (f.tether.on) this.release(f, false);
      this.emit('kick', { f, pos: f.pos.clone(), n: n1.clone() });
      return;
    }
    if (f.dodgeCd > 0) return;
    if (want.lengthSq() < 0.05) v3.set(1, 0, 0).applyQuaternion(f.quat); else v3.copy(want).normalize();
    f.vel.addScaledVector(v3, C.dodgeSpeed);
    f.dodgeCd = C.dodgeCooldown; f.dodgeT = 0.42;
    v4.set(1, 0, 0).applyQuaternion(f.quat);
    f.dodgeDir = v3.dot(v4) >= 0 ? 1 : -1;
    this.emit('dodge', { f, pos: f.pos.clone() });
  }

  // ---------------------------------------------------------------- tether
  /** Where a tether shot along the view would stick. A small fan of rays makes thin things easy to hit. */
  tetherAim(f, out, dir = f.fwd) {
    const T = CFG.tether;
    let best = -1, bestScore = 1e9;
    for (let i = 0; i < 7; i++) {
      v2.copy(dir);
      if (i) {
        const a = (i / 6) * Math.PI * 2;
        v3.set(Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0).applyQuaternion(f.quat);
        v2.add(v3).normalize();
      }
      const t = this.arena.raycast(f.pos, v2, T.range, v4);
      if (t < 4) continue;
      const solid = this.arena.lastSolid;
      if (solid?.tag === 'star') continue;
      const score = t * (solid ? 0.62 : 1) + (i ? 7 : 0); // prefer objects over the far wall
      if (score < bestScore) { bestScore = score; best = t; out.copy(v4); this._aimSolid = solid; }
    }
    return best;
  }

  attach(f, dir) {
    const t = this.tetherAim(f, v1, dir);
    if (t < 0) return false;
    const T = f.tether;
    T.on = true; T.t = 0; T.point.copy(v1); T.solid = this._aimSolid?.orbit ? this._aimSolid : null;
    if (T.solid) T.off.subVectors(v1, T.solid.c);
    T.len = f.pos.distanceTo(T.point);
    this.emit('tether', { f, point: T.point.clone() });
    return true;
  }

  release(f, sling = true) {
    const T = f.tether;
    if (!T.on) return;
    T.on = false;
    if (sling && T.t > 0.25) {
      const s = f.vel.length();
      const fast = Math.min(CFG.flight.maxSpeed, Math.max(CFG.tether.releaseMin, s * CFG.tether.releaseGain));
      if (s > 0.1) f.vel.multiplyScalar(fast / s);
      f.boost = Math.min(CFG.boost.max, f.boost + CFG.boost.slingRefund);
      this.emit('sling', { f, speed: fast });
    }
  }

  stepTether(f, dt) {
    const T = f.tether, I = f.input, K = CFG.tether;
    if (I.tether && !T.on && !T.held) { T.held = true; if (!this.attach(f, I.tetherDir ?? f.fwd)) { T.held = !f.isPlayer; this.emit('miss', { f }); T.held = true; } }
    if (!I.tether) { T.held = false; if (T.on) this.release(f); return; }
    if (!T.on) return;
    T.t += dt;
    if (T.solid) T.point.addVectors(T.solid.c, T.off);
    v3.subVectors(f.pos, T.point);
    const dist = v3.length();
    if (dist < K.minLen || T.t > K.maxTime) { this.release(f); return; }
    v3.divideScalar(dist);
    const radial = f.vel.dot(v3);
    // the rope winds in: outward motion is cut, and a shorter rope swings faster
    f.vel.addScaledVector(v3, -K.pull * dt);
    T.len = Math.min(T.len, dist);
    const len = Math.max(K.minLen, T.len - K.reel * dt);
    if (radial > -K.reel) f.vel.addScaledVector(v3, -(radial + K.reel) * Math.min(1, 9 * dt));
    v4.copy(f.vel).addScaledVector(v3, -f.vel.dot(v3));
    const spin = v4.length();
    if (spin > 0.5) f.vel.addScaledVector(v4, Math.min(0.03, T.len / len - 1));
    T.len = len;
  }

  // ---------------------------------------------------------------- shooting
  findLock(f, cone) {
    let best = null, bestDot = cone;
    for (const e of this.flyers) {
      if (e.team === f.team || !e.alive || e.shield > 0) continue;
      v2.subVectors(e.pos, f.pos);
      const d = v2.length();
      if (d > CFG.assist.lockRange) continue;
      // close targets fill more of the view, so the cone opens up
      const dot = v2.dot(f.fwd) / d + Math.min(0.03, 0.35 / d);
      if (dot > bestDot && this.arena.clear(f.pos, e.pos)) { bestDot = dot; best = e; }
    }
    return best;
  }

  /** Point to aim at so a bolt meets a moving target. */
  leadPoint(f, e, out) {
    const t = Math.min(1, f.pos.distanceTo(e.pos) / CFG.bolt.speed);
    return out.copy(e.vel).sub(f.vel).multiplyScalar(t).add(e.pos);
  }

  fire(f) {
    const B = CFG.bolt;
    f.cool = B.cooldown; f.fireT = 0; f.heat += B.heatPer; f.shots++;
    if (f.heat >= 100) { f.heat = 100; f.overheat = B.overheat; this.emit('overheat', { f }); }
    const b = this.freeBolts.pop() ?? { pos: new Vector3(), prev: new Vector3(), vel: new Vector3() };
    v1.set(0.62, -0.12, -1.3).applyQuaternion(f.quat).add(f.pos);
    if (f.lock) this.leadPoint(f, f.lock, v2).sub(v1).normalize();
    else v2.copy(f.fwd).multiplyScalar(70).add(f.pos).sub(v1).normalize();
    const err = f.isPlayer && !this.botPlayer ? B.spread : f.brain.skill.aim;
    v2.x += (Math.random() + Math.random() - 1) * err; v2.y += (Math.random() + Math.random() - 1) * err; v2.z += (Math.random() + Math.random() - 1) * err;
    v2.normalize();
    b.pos.copy(v1); b.prev.copy(v1); b.vel.copy(v2).multiplyScalar(B.speed).add(f.vel);
    b.team = f.team; b.owner = f; b.life = B.life; b.rush = f.rush;
    b.damage = B.damage * f.stats.damage * (1 + B.rushBonus * f.rush);
    b.target = f.isPlayer && !this.botPlayer ? f.lock : null;
    this.bolts.push(b);
    this.emit('fire', { f, pos: v1.clone() });
  }

  stepBolts(dt) {
    const B = CFG.bolt;
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      let dead = (b.life -= dt) <= 0;
      if (!dead) {
        if (b.target?.alive) {
          const s = b.vel.length();
          v1.subVectors(b.target.pos, b.pos).normalize();
          if (v1.dot(b.vel) > 0) b.vel.addScaledVector(v1, s * B.homing * dt).setLength(s);
        }
        b.prev.copy(b.pos); b.pos.addScaledVector(b.vel, dt);
        for (const e of this.flyers) {
          if (e.team === b.team || !e.alive) continue;
          if (segDist(b.prev, b.pos, e.pos) < B.radius * e.stats.scale) {
            dead = true;
            if (e.shield > 0 || e.dodgeT > 0.12) { this.emit('deflect', { f: e, pos: b.pos.clone() }); break; }
            b.owner.hits++;
            this.hurt(e, b.damage, b.owner, 'bolt', b.pos);
            break;
          }
        }
        if (!dead) for (const g of this.arena.globes) if (b.pos.distanceTo(g.c) < g.r) { dead = true; g.ripple = Math.max(g.ripple, 0.6); this.emit('soak', { pos: b.pos.clone() }); break; }
        if (!dead && this.arena.dist(b.pos) < 0.15) { dead = true; this.emit('spark', { pos: b.pos.clone(), team: b.team }); }
      }
      if (dead) { this.bolts[i] = this.bolts[this.bolts.length - 1]; this.bolts.pop(); b.target = null; this.freeBolts.push(b); }
    }
  }

  // ---------------------------------------------------------------- ramming
  canRam(a, b) {
    if (a.rush < CFG.rush.ramAt || a.ramCd > 0) return false;
    v1.subVectors(b.pos, a.pos).normalize();
    return a.vel.dot(v1) > a.speed * 0.45;
  }

  stepRams() {
    const F = this.flyers, R = CFG.ram;
    for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) {
      const a = F[i], b = F[j];
      if (!a.alive || !b.alive) continue;
      const d2 = a.pos.distanceToSquared(b.pos);
      if (d2 > R.radius * R.radius) continue;
      if (a.team === b.team) { // crewmates just slide past each other
        if (d2 < 4 && d2 > 0.001) { v1.subVectors(a.pos, b.pos).normalize(); a.vel.addScaledVector(v1, 0.6); b.vel.addScaledVector(v1, -0.6); }
        continue;
      }
      const ra = this.canRam(a, b), rb = this.canRam(b, a);
      if (ra && rb) {
        const push = v2.subVectors(a.pos, b.pos).normalize();
        a.vel.addScaledVector(push, 40); b.vel.addScaledVector(push, -40);
        a.ramCd = b.ramCd = R.cooldown; a.ramT = b.ramT = 0;
        this.emit('clash', { a, b, pos: v3.addVectors(a.pos, b.pos).multiplyScalar(0.5).clone() });
        this.hurt(a, 18, b, 'ram', b.pos); this.hurt(b, 18, a, 'ram', a.pos);
      } else if (ra) this.ram(a, b);
      else if (rb) this.ram(b, a);
    }
  }

  ram(a, b) {
    a.ramCd = CFG.ram.cooldown;
    if (b.shield > 0 || b.dodgeT > 0.05) { this.emit('deflect', { f: b, pos: b.pos.clone() }); return; }
    const R = CFG.ram, dmg = (R.damage + (R.rushBonus * (a.rush - CFG.rush.ramAt)) / (1 - CFG.rush.ramAt)) * a.stats.ram;
    b.vel.addScaledVector(a.vel, 0.85);
    a.rams++; a.ramT = 0;
    this.emit('ram', { a, b, pos: v3.addVectors(a.pos, b.pos).multiplyScalar(0.5).clone(), rush: a.rush });
    a.vel.multiplyScalar(R.selfKeep);
    this.hurt(b, dmg, a, 'ram', a.pos);
  }

  // ---------------------------------------------------------------- damage
  hurt(f, dmg, by, how, from) {
    if (!f.alive || f.shield > 0 || this.phase === 'over') return;
    // rivals hit the human player a little softer on the early levels
    if (f.isPlayer && by && !this.botPlayer) dmg *= this.level.ai.damage;
    // computer against computer trades slower, so the human decides most points
    else if (by && !f.isPlayer && !by.isPlayer) dmg *= 0.5;
    f.guard -= dmg; f.hurtT = 0; f.hitFlash = 1;
    if (by) f.lastBy = by;
    this.emit('hit', { f, by, dmg, how, pos: (from ?? f.pos).clone() });
    if (f.guard <= 0) this.knockOut(f, by ?? (f.lastBy && f.lastBy.team !== f.team ? f.lastBy : null), how);
  }

  knockOut(f, by, how) {
    f.state = 'out'; f.outT = 0; f.tumble = 0; f.guard = 0; f.outs++; f.killer = by; f.streak = 0; f.boosting = false; f.rush = 0;
    f.tether.on = false;
    if (by) { by.kos++; by.streak++; by.boost = Math.min(CFG.boost.max, by.boost + 35); }
    f.vel.multiplyScalar(0.7);
    this.dropCinder(f.pos, f.vel, f.team, 1);
    this.emit('ko', { f, by, how, pos: f.pos.clone() });
    f.lastBy = null;
  }

  respawn(f) {
    f.reset();
    this.place(f, f.slot);
    f.vel.copy(f.fwd).multiplyScalar(20); f.prevVel.copy(f.vel);
    this.emit('respawn', { f, pos: f.pos.clone() });
  }

  // ---------------------------------------------------------------- cinders: the points
  dropCinder(pos, vel, team, value) {
    const c = { pos: pos.clone(), vel: vel.clone().multiplyScalar(0.4), team, value, heart: value > 1, life: value > 1 ? CFG.heart.life : CFG.cinder.life, age: 0, id: (this._cid = (this._cid ?? 0) + 1) };
    this.cinders.push(c);
    return c;
  }

  stepHeart(dt) {
    this.heartT -= dt;
    if (!this.heartWarned && this.heartT <= CFG.heart.warn) { this.heartWarned = true; this.emit('heartWarn', { pos: this.arena.heartAt.clone() }); }
    if (this.heartT <= 0) {
      this.heartT = CFG.heart.every; this.heartWarned = false;
      if (!this.cinders.some((c) => c.heart)) { this.dropCinder(this.arena.heartAt, v1.set(0, 0, 0), -1, CFG.heart.value); this.emit('heart', { pos: this.arena.heartAt.clone() }); }
    }
  }

  stepCinders(dt) {
    const C = CFG.cinder;
    for (let i = this.cinders.length - 1; i >= 0; i--) {
      const c = this.cinders[i];
      c.age += dt; c.life -= dt;
      let best = null, bd = C.magnet;
      if (c.age > 0.5) for (const f of this.flyers) {
        if (!f.alive) continue;
        const d = f.pos.distanceTo(c.pos);
        if (d < bd) { bd = d; best = f; }
      }
      if (best) { v1.subVectors(best.pos, c.pos).normalize(); c.vel.lerp(v2.copy(best.vel).addScaledVector(v1, C.pull), 1 - Math.exp(-6 * dt)); }
      else c.vel.multiplyScalar(Math.exp(-C.drag * dt));
      c.pos.addScaledVector(c.vel, dt);
      const d = this.arena.dist(c.pos);
      if (d < 0.8) { this.arena.normal(c.pos, n1); c.pos.addScaledVector(n1, 0.8 - d); const into = c.vel.dot(n1); if (into < 0) c.vel.addScaledVector(n1, -1.6 * into); }
      if (best && bd < C.grab) { this.cinders.splice(i, 1); this.grab(best, c); }
      else if (c.life <= 0) { this.cinders.splice(i, 1); this.emit('fade', { pos: c.pos.clone() }); }
    }
  }

  grab(f, c) {
    if (this.phase === 'over') return;
    const saved = c.team === f.team;
    if (saved) { f.saves++; f.guard = Math.min(f.maxGuard, f.guard + 30); }
    else { this.score[f.team] += c.value; f.cinders += c.value; }
    this.emit('grab', { f, value: saved ? 0 : c.value, saved, heart: c.heart, pos: c.pos.clone(), team: f.team });
    if (!saved && (this.score[f.team] >= this.target || this.overtime)) this.finish(f.team);
  }

  // ---------------------------------------------------------------- the star's flare (Slag Crown)
  stepFlare() {
    const S = this.arena.star;
    if (!S) return;
    if (!this._warned && S.flareT < S.warn) { this._warned = true; this.emit('flareWarn'); }
    if (this.arena.flares !== this._flares) { this._flares = this.arena.flares; this._warned = false; for (const f of this.flyers) f.flareHit = false; this.emit('flare'); }
    if (S.wave < 0) return;
    for (const f of this.flyers) {
      const r = f.pos.length();
      if (!f.alive || f.flareHit || r > S.wave || r < S.wave - 6) continue;
      f.flareHit = true;
      f.vel.addScaledVector(v1.copy(f.pos).divideScalar(r), 30);
      if (f.tether.on) this.release(f, false);
      this.hurt(f, 24, null, 'flare', this.arena.star.c);
    }
  }
}

function segDist(a, b, p) {
  v3.subVectors(b, a);
  const l = v3.lengthSq();
  const t = l > 0 ? clamp(v4.subVectors(p, a).dot(v3) / l, 0, 1) : 0;
  return v4.copy(a).addScaledVector(v3, t).distanceTo(p);
}

export const PLAYER_BOT = { aim: 0.035, react: 0.3, burst: 6, rest: 0.45, ram: 0.7, sling: 0.7, speed: 1 };

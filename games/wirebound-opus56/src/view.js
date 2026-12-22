// View: turns the state of the rules into moving characters and effects.
import * as THREE from 'three';
import { Actor } from './rig.js';
import { Animator, shared as mshared, strideOf } from './motion.js';
import { kaiModel } from './hero.js';
import { castModel, shieldGeo } from './cast.js';
import { weapon } from './weapons.js';
import { CLASSES } from './moves.js';
import { EXPR } from './face.js';
import { shared } from './wire.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), SIDE = 1.17; // resting body yaw: three-quarter view
const angle = (d) => Math.atan2(Math.sin(d), Math.cos(d));

class Unit {
  constructor(scene, model, stance, scale) { this.actor = new Actor(model); this.anim = new Animator(this.actor, stance); this.anim.scale = scale; this.actor.group.scale.setScalar(scale); this.g = this.actor.group; this.scale = scale; scene.add(this.g); this.yaw = SIDE; this.phase = 0; this.flash = 0; this.time = Math.random() * 9; this.len = 0.3; this.u = this.actor.mat.uniforms; this.h = (model.p.headY + 0.45) * scale; this.n = 0; }
  play(key, info, fade, dt) { info.time = this.time; info.phase = this.phase; this.anim.play(key, info, fade, dt); }
  turn(to, dt, k = 16) { this.yaw += angle(to - this.yaw) * (1 - Math.exp(-k * dt)); this.g.rotation.y = this.yaw; }
  tip(out, d) { const an = this.anim, bl = an._bl; return out.copy(an.grip.R).addScaledVector(bl, d).multiplyScalar(this.scale).applyQuaternion(this.g.quaternion).add(this.g.position); }
}

export class View {
  constructor(stage, fx) { this.stage = stage; this.fx = fx; this.units = new Map(); this.hero = null; }
  start(game) { for (const u of this.units.values()) u.actor.dispose(); this.units.clear(); this.hero?.actor.dispose(); this.game = game; const h = this.hero = new Unit(this.stage.scene, kaiModel(), 'blade', 1); h.u.uTintCol.value.set('#ff7a2f'); this.arm(); this.last = game.time; this.expr = 0; this.exprT = 0; this.blink = 2; this.atkN = 0; }
  arm() { const g = this.game, w = g.weapon, q = weapon(w.id, w.len); this.hero.actor.setWeapon(q.geo); this.hero.anim.stance = CLASSES[w.cls].stance; this.hero.anim.gripLen = q.grip; this.hero.len = w.len; this.wid = w.id; this.hero.anim.key = ''; }
  face(e, t = 0.4) { this.expr = EXPR[e]; this.exprT = t; }

  update(dt) { // dt: game time that passed (0 while a hit freezes the picture)
    const g = this.game, H = g.hero, V = this.hero, u = V.u, real = Math.max(dt, 0); V.time += real; mshared.t += real;
    if (this.wid !== g.weapon.id) this.arm();
    // --- hero
    const moving = H.moving > 0.5 && H.state === 'free', leg = V.anim.LL; let key, info = {}, fade = 0.12, yaw = H.face * SIDE;
    if (moving) V.phase += (H.moving * dt) / strideOf('run', leg);
    switch (H.state) {
      case 'free': if (moving) { key = 'move'; info = { clip: 'move', gait: 'run' }; fade = 0.11; yaw = Math.atan2(H.vx + H.face * 0.8, H.vz * 0.9 + 0.9); } else if (H.landT > 0) { key = 'land'; info = { clip: 'land', t: 0.16 - H.landT }; fade = 0.04; } else { key = 'idle'; info = { clip: 'idle' }; fade = 0.16; } break;
      case 'attack': key = 'atk' + this.atkN; info = { clip: 'attack', mv: H.mv, t: H.t }; fade = 0.05; break;
      case 'airAttack': key = 'air' + H.airHits; info = { clip: 'air', mv: H.mv, t: H.t }; fade = 0.05; break;
      case 'air': key = 'jump'; info = { clip: 'jump', vy: H.vy, t: H.t }; fade = 0.08; break; case 'dive': key = 'dive'; info = { clip: 'dive', t: H.t }; fade = 0.07; break;
      case 'dash': key = 'dash'; info = { clip: 'dash', t: H.t }; fade = 0.05; yaw = Math.atan2(H.dx || H.face * 0.2, H.dz * 0.8 + 0.25); if (Math.sign(H.dx) !== H.face && Math.abs(H.dx) > 0.3) yaw = H.face * SIDE; break;
      case 'special': key = 'special'; info = { clip: 'cheer', t: H.t }; fade = 0.1; break; case 'hurt': key = 'hurt' + !!H.alt; info = { clip: 'hurt', t: H.t, alt: H.alt }; fade = 0.04; break;
      case 'knock': key = 'knock'; info = { clip: 'knock', t: H.t }; fade = 0.08; break; case 'down': case 'dead': key = 'down'; info = { clip: 'down', t: H.t }; fade = 0.08; break; case 'getup': key = 'getup'; info = { clip: 'getup', t: H.t, dur: 0.38 }; fade = 0.04; break;
      case 'win': key = 'win'; info = { clip: 'cheer', t: H.t }; fade = 0.25; yaw = 0.35 * H.face; break;
    }
    info.t ??= H.t; V.play(key, info, fade, dt); V.turn(yaw, dt, 18); V.g.position.set(H.x, H.y, H.z); V.anim.apply(dt, H.state === 'free' ? angle(H.face * 0.95 - V.yaw) * 0.25 : 0, -H.vx * 0.12);
    this._trail(V, 'hero', H.state === 'attack' || H.state === 'airAttack' ? H.mv : H.state === 'dive' ? { wind: 0, hit: 9 } : null, H.t, H.fury > 0 ? '#ff8a3a' : g.weapon.color, dt);
    V.flash = Math.max(0, V.flash - dt * 6); u.uFlash.value = V.flash * 0.9; u.uTintAmt.value = H.fury > 0 ? 0.30 + 0.08 * Math.sin(V.time * 12) : 0; u.uFade.value = H.inv > 0 && H.state !== 'dash' && H.state !== 'special' && H.state !== 'win' ? 0.72 + 0.28 * Math.sin(V.time * 34) : 1; u.uReveal.value = H.state === 'dead' && H.lives <= 0 ? 2 - H.t * 1.6 : 99;
    if (H.fury > 0 && dt > 0 && Math.random() < 0.6) this.fx.sparks.add(H.x + (Math.random() - 0.5) * 0.5, H.y + 0.2 + Math.random() * 1.2, H.z, (Math.random() - 0.5), 1.5 + Math.random() * 2, 0, 0.5, '#ff8a3a', -0.1); if (H.state === 'dash' && dt > 0) this.fx.sparks.add(H.x - H.dx * 0.3, H.y + 0.3 + Math.random() * 1.1, H.z, -H.dx * 6, 0, -H.dz * 4, 0.28, '#6fd8ff', 0, 1);
    this.blink -= dt; if (this.blink < 0) { if (this.blink < -0.11) this.blink = 1.6 + Math.random() * 3; } this.exprT -= dt;
    const e = H.state === 'attack' || H.state === 'airAttack' || H.state === 'dive' ? (H.kind === 'light' && H.idx < 3 ? EXPR.focus : EXPR.shout) : H.state === 'hurt' || H.state === 'knock' ? EXPR.hurt : H.state === 'down' ? EXPR.hurt : H.state === 'dead' ? EXPR.out : H.state === 'win' ? EXPR.smile : H.state === 'special' ? EXPR.shout : this.exprT > 0 ? this.expr : this.blink < 0 ? EXPR.blink : g.lock ? EXPR.focus : EXPR.calm; u.uExpr.value = e; this.exprNow = e;
    const B = this.fx.bubble, bu = B.material.uniforms.uA; bu.value += ((H.shield > 0 && H.state !== 'win' ? 0.32 + H.shield / 150 : 0) - bu.value) * Math.min(1, dt * 8); B.visible = bu.value > 0.02; B.position.set(H.x, H.y + 0.92, H.z); B.scale.set(0.82, 1.12, 0.82);
    // --- everyone else
    const seen = new Set(); let bl = 0; this.stage.blobs[bl++].set(H.x, H.z, 0.62, 0.62 / (1 + H.y));
    for (const q of g.enemies) {
      seen.add(q.id); let U = this.units.get(q.id); if (!U) U = this._make(q); this._enemy(U, q, dt); if (bl < 16) this.stage.blobs[bl++].set(q.x, q.z, 0.62 * U.scale * (q.boss ? 1.3 : 1), q.state === 'dead' ? Math.max(0, 0.55 - q.t) : 0.55 / (1 + q.y * 0.7));
    }
    while (bl < 16) this.stage.blobs[bl++].w = 0; for (const [id, U] of this.units) if (!seen.has(id)) { U.actor.dispose(); this.units.delete(id); }
  }
  _make(q) { const id = q.type, m = castModel(id), c = m.cast, U = new Unit(this.stage.scene, m, q.d.stance, q.d.scale ?? 1); U.yaw = q.face * SIDE; if (c.weapon) { const w = weapon(c.weapon[0]); U.actor.setWeapon(w.geo, c.weapon[1] ?? 'R'); U.anim.gripLen = w.grip; U.len = w.len; U.weapon = c.weapon[1] !== 'L' && !/rifle|raygun/.test(c.weapon[0]); } if (c.shield) U.actor.setShield(shieldGeo(c.shield)); U.float = !!c.float; U.col = { goblin: '#8fe06a' }[id] ?? this.game.era.pal.c; U.u.uReveal.value = -1; U.u.uTintCol.value.set('#ff5040'); this.units.set(q.id, U); return U; }
  _enemy(U, q, dt) {
    const d = q.d, bossy = q.boss, u = U.u; U.time += dt; let key, info = { t: q.t }, fade = 0.12, yaw = q.face * SIDE; const gait = d.gait ?? 'walk', mv = q.mv;
    if (q.state === 'move' && !d.fly) { const L = strideOf(gait, U.anim.LL * U.scale); U.phase += ((q.dist ?? 0) - (U.d0 ?? q.dist ?? 0)) / L; } U.d0 = q.dist ?? 0; if (q.state !== U.st) { U.st = q.state; U.n++; }
    switch (q.state) {
      case 'spawn': key = 'idle'; info.clip = bossy ? 'cheer' : 'idle'; if (bossy) key = 'taunt'; break;
      case 'move': case 'evade': if (d.fly || d.glide) { key = 'fly'; info.clip = d.fly ? 'fly' : 'idle'; info.speed = q.moving / 4; if (d.glide && q.moving > 0.4) { key = 'glide'; info.clip = 'move'; info.gait = gait; } } else if (q.guard > 0) { key = 'block'; info.clip = 'block'; } else if (q.moving > 0.45 || q.state === 'evade') { key = 'move'; info.clip = 'move'; info.gait = gait; const back = Math.sign(q.vx) !== q.face && Math.abs(q.vx) > 0.5; if (!back) yaw = Math.atan2(q.vx * 1.2 + q.face * 1.6, q.vz * 0.8 + 0.7); } else { key = 'idle'; info.clip = 'idle'; fade = 0.18; } break;
      case 'attack': if (U.mv !== mv || U.lastT > q.t) { U.mv = mv; U.an = (U.an ?? 0) + 1; } U.lastT = q.t; key = 'atk' + U.an; info.clip = mv.tele ? 'tele' : 'attack'; info.mv = mv; info.float = !!d.fly; fade = 0.09; break;
      case 'hurt': key = 'hurt' + U.n; info.clip = 'hurt'; info.alt = q.hurtAlt; fade = 0.04; break; case 'stun': key = 'stun'; info.clip = bossy ? 'kneel' : 'stun'; fade = 0.14; break;
      case 'air': key = 'air'; info.clip = 'juggle'; fade = 0.09; break; case 'down': key = 'down'; info.clip = 'down'; fade = 0.09; break; case 'getup': key = 'getup'; info.clip = 'getup'; info.dur = 0.45; fade = 0.05; break;
      case 'dead': key = 'dead'; info.clip = bossy ? 'die' : q.y > 0.05 || q.t < 0.35 ? 'knock' : 'down'; if (info.clip === 'down') { key = 'dead2'; info.t = q.t - 0.35; } fade = 0.1; break;
    }
    U.play(key, info, fade, dt); U.turn(yaw, dt, q.state === 'attack' ? 14 : 9); const sh = q.flinch > 0 || q.state === 'hurt' ? Math.sin(U.time * 90) * 0.03 * (q.state === 'hurt' ? Math.max(0, 1 - q.t * 6) : 1) : 0;
    const base = U.float ? q.y - 1.05 * U.scale : q.y; U.g.position.set(q.x + sh, d.stance === 'float' && !U.float ? q.y - 0.4 : base, q.z); if (U.float) { U.g.rotation.z = -q.vx * 0.05; if (q.state === 'stun' || q.state === 'air') U.g.rotation.z += Math.sin(U.time * 9) * 0.4; }
    U.anim.apply(dt, 0, -q.vx * 0.1); if (q.state === 'attack' && !mv.shots && U.weapon !== undefined ? U.weapon : !d.ranged) this._trail(U, q.id, q.state === 'attack' && mv.dmg ? mv : null, q.t, bossy ? '#ff6a5a' : U.col, dt);
    U.flash = Math.max(0, U.flash - dt * 9); let tint = 0; if (q.state === 'attack' && q.t < mv.wind) { const k = q.t / mv.wind; tint = k > 0.45 ? 0.32 * (0.5 + 0.5 * Math.sin(U.time * 38)) : 0; } u.uTintAmt.value = Math.max(tint, bossy && q.phase ? 0.07 : 0); u.uFlash.value = U.flash * (bossy ? 0.4 : 0.9);
    if (q.state === 'spawn') u.uReveal.value = Math.max(-0.1, q.t / q.dur) * (U.h + 0.4); else if (q.state === 'dead') { const T = bossy ? 1.5 : 0.55; u.uReveal.value = q.t < T ? 99 : (bossy ? U.h * 0.75 : 1.0) * (1 - (q.t - T) / (bossy ? 1.4 : 0.9)); if (dt > 0 && q.t > T * 0.7 && Math.random() < (bossy ? 1 : 0.5)) this.fx.sparks.add(q.x + (Math.random() - 0.5) * U.scale, 0.1 + Math.random() * 0.8 * U.scale, q.z, (Math.random() - 0.5), 1.5 + Math.random() * 2.5, 0, 0.7, U.col, -0.05); } else u.uReveal.value = 99;
    if (d.poise > 6 && !bossy && q.state === 'attack' && Math.random() < 0.1 && dt > 0) this.fx.sparks.add(q.x, U.h * 0.8, q.z, Math.random() - 0.5, 2, 0, 0.5, U.col, -0.1);
  }
  _trail(U, id, mv, t, col, dt) { if (!mv || dt <= 0 || t < mv.wind - 0.02 || t > mv.wind + mv.hit + 0.05) return; U.tip(_a, U.len * 0.30); U.tip(_b, U.len * 1.02); this.fx.trails.push(id, _a, _b, col); }
  unit(e) { return this.units.get(e.id); }
}

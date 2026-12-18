// Procedural animation: every humanoid shares one skeleton, so one set of poses animates the
// hero, all humanoid enemies and the bosses. The game logic only sets e.anim (a pose name) and
// e.animP (0..1 progress); this file turns that into joint angles.
//
// Angle conventions (bone local x-rotation): arms/legs hang down, so a NEGATIVE angle swings
// them forward; spine/hips POSITIVE leans forward; elbows NEGATIVE bend; knees POSITIVE bend.
import { resetPose } from './rig.js';

const PI = Math.PI;
export const TURN = 0.4; // how far every character turns toward the camera (3/4 view)

const KEYS = ['lean', 'twist', 'side', 'bob', 'crouch', 'yaw', 'flipX', 'lie', 'headX', 'headY',
  'aR', 'aRo', 'fR', 'hR', 'aL', 'aLo', 'fL', 'lR', 'kR', 'lL', 'kL',
  // pelvis yaw/roll, head tilt, toe roll, and the face (mouth open, brows -1 angry..1 worried, squint)
  'hipYaw', 'hipRoll', 'headZ', 'toeR', 'toeL', 'mouth', 'brow', 'squint'];
const NK = KEYS.length;
const WRAP = new Set(['yaw', 'flipX']);
const P = {}, A = {}, B = {};
for (const k of KEYS) { P[k] = 0; A[k] = 0; B[k] = 0; }

const IDLE = { lean: 0.06, crouch: 0.04, lR: -0.28, kR: 0.32, lL: 0.22, kL: 0.26, aR: -0.45, aRo: 0.12, fR: -0.85, hR: 0.35,
  aL: 0.12, aLo: 0.18, fL: -0.45 };

// Attack poses: W = wind-up, K = the strike. The swing happens around the logic's hit moment.
const ATTACKS = {
  slashDown: {
    W: { aR: -2.7, fR: -0.4, hR: 0.2, twist: -0.35, lean: -0.05, aL: 0.4, aLo: 0.3, lR: -0.35, kR: 0.4 },
    K: { aR: -0.35, fR: -0.15, hR: 0.5, twist: 0.4, lean: 0.3, aL: 0.5, aLo: 0.3, crouch: 0.08, lR: -0.6, kR: 0.6, lL: 0.35, kL: 0.2 },
  },
  slashUp: {
    W: { aR: 0.6, fR: -0.3, hR: 0.6, twist: 0.35, lean: 0.25, crouch: 0.1, aL: -0.3, lR: -0.5, kR: 0.6 },
    K: { aR: -2.55, fR: -0.3, hR: -0.2, twist: -0.3, lean: -0.1, aL: 0.4, aLo: 0.4, lR: -0.3, kR: 0.3 },
  },
  spin: {
    W: { aR: -1.4, aRo: 0.45, fR: -0.2, hR: 1.0, twist: -0.6, crouch: 0.1, aL: -0.4, aLo: 0.6 },
    K: { aR: -1.5, aRo: 0.55, fR: -0.1, hR: 1.25, yaw: PI * 2, crouch: 0.14, aL: -0.2, aLo: 0.9, lR: -0.5, kR: 0.5 },
  },
  smash: {
    W: { aR: -3.0, fR: -0.3, aL: -2.9, fL: -0.4, hR: 0.1, lean: -0.3, lR: -0.2, kR: 0.2, lL: 0.1 },
    K: { aR: -0.1, fR: -0.2, aL: -0.25, fL: -0.3, hR: 0.3, lean: 0.55, crouch: 0.28, lR: -0.8, kR: 1.0, lL: 0.5, kL: 0.4 },
  },
  airSpin: {
    W: { aR: -1.6, aRo: 0.3, fR: -0.2, hR: 1.2, lR: -0.9, kR: 1.4, lL: -0.7, kL: 1.3, aL: -0.5, aLo: 0.6 },
    K: { flipX: PI * 2, aR: -1.6, aRo: 0.3, fR: -0.2, hR: 1.2, lR: -0.9, kR: 1.4, lL: -0.7, kL: 1.3, aL: -0.5, aLo: 0.6 },
  },
  thrust: { // bayonets, lances, punches
    W: { aR: 0.3, fR: -1.6, hR: 1.2, twist: 0.4, lean: -0.05, aL: -0.6, fL: -1.2, lR: -0.3, kR: 0.3 },
    K: { aR: -1.45, fR: 0, hR: 1.45, twist: -0.3, lean: 0.35, aL: 0.3, crouch: 0.1, lR: -0.8, kR: 0.5, lL: 0.4 },
  },
};

const POSES = {
  hurt: { lean: -0.35, headX: -0.3, aR: 0.4, aRo: 0.5, aL: 0.5, aLo: 0.5, crouch: 0.05, twist: 0.2, fR: -0.4, fL: -0.4, lR: -0.2, kR: 0.4 },
  dash: { lean: 0.6, aR: 0.7, aRo: 0.2, fR: -0.3, aL: 0.8, aLo: 0.2, lR: -0.9, kR: 0.4, lL: 0.6, kL: 0.9, crouch: 0.14, headX: -0.3 },
  jumpUp: { lean: 0.12, lR: -1.0, kR: 1.5, lL: -0.3, kL: 0.9, aR: -1.0, fR: -0.8, aL: -0.7, aLo: 0.5, fL: -0.6 },
  jumpDown: { lean: 0.05, lR: -0.45, kR: 0.5, lL: 0.2, kL: 0.4, aR: -1.2, aRo: 0.3, fR: -0.6, aL: -0.4, aLo: 0.8, fL: -0.3 },
  aimBow: { aL: -1.55, aLo: 0.05, fL: 0, aR: -1.45, aRo: 0.0, fR: -2.0, hR: 0.6, lean: -0.05, lR: -0.4, kR: 0.3, lL: 0.3 },
  aimGun: { aR: -1.5, fR: 0, hR: 1.5, aL: -1.35, aLo: -0.15, fL: -0.7, lean: 0.02, lR: -0.4, kR: 0.3, lL: 0.3, headX: 0.1 },
  cast: { aR: -1.55, fR: 0, hR: 1.0, aL: -1.55, fL: 0, lean: 0.12, crouch: 0.08, lR: -0.5, kR: 0.5, lL: 0.4 },
  raise: { aR: -2.9, aRo: 0.3, fR: -0.2, aL: -2.9, aLo: 0.3, fL: -0.2, lean: -0.25, headX: -0.35, lR: -0.2, kR: 0.2 },
  crouch: { crouch: 0.32, lean: 0.45, lR: -1.0, kR: 1.4, lL: 0.2, kL: 1.0, aR: 0.4, fR: -1.0, hR: 0.6, aL: -0.4, fL: -0.8 },
  victory: { aR: -2.95, aRo: 0.25, fR: -0.15, hR: -0.1, aL: 0.25, aLo: 0.4, fL: -1.4, headX: -0.25, lR: -0.15, kR: 0.1, lL: 0.15 },
};

function load(dst, src, base = IDLE) {
  for (const k of KEYS) dst[k] = src[k] ?? base[k] ?? 0;
}
function mix(t) { for (const k of KEYS) P[k] = A[k] + (B[k] - A[k]) * t; }
const easeOut = (t) => 1 - (1 - t) ** 3;
const easeOutBack = (t) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; };
const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);

/** Attack: idle → wind-up → swing → hold → ease back toward idle. hit = logic hit moment (0..1). */
function attackPose(name, p, hit) {
  const def = ATTACKS[name] ?? ATTACKS.slashDown;
  const swingStart = hit * 0.72, swingEnd = hit + (1 - hit) * 0.18;
  if (p < swingStart) { load(A, IDLE); load(B, def.W); mix(easeOut(clamp01(p / swingStart))); }
  else if (p < swingEnd) { load(A, def.W); load(B, def.K); mix(easeOutBack((p - swingStart) / (swingEnd - swingStart))); }
  else {
    load(A, def.K); load(B, IDLE);
    mix(smooth(clamp01((p - swingEnd) / (1 - swingEnd))) * 0.7);
    P.yaw = def.K.yaw ?? 0; P.flipX = def.K.flipX ?? 0; // full turns finish where they started
  }
  // the hips lead the shoulders into the swing; the face shouts through it
  P.hipYaw = P.twist * 0.45;
  P.brow = -1; P.squint = 0.25;
  P.mouth = p > swingStart && p < swingEnd + 0.15 ? 0.7 : 0.15;
}

function runPose(phase, speed01, armed) {
  const s = Math.sin(phase), c = Math.cos(phase);
  load(P, IDLE);
  const k = 0.35 + 0.65 * speed01;
  P.lean = 0.12 + 0.1 * k;
  P.bob = Math.abs(c) * 0.06 * k;
  P.twist = s * 0.14 * k;
  // the swinging thigh lifts higher in front than the planted one reaches behind
  P.lR = -s * 0.8 * k - Math.max(0, Math.cos(phase + 0.2)) * 0.55 * k;
  P.lL = s * 0.8 * k - Math.max(0, Math.cos(phase + PI + 0.2)) * 0.55 * k;
  // a leg is forward when sin(phase) > 0 and swinging forward when cos(phase) > 0: the knee folds
  // during that forward swing (foot off the ground) and stays nearly straight while the foot is
  // planted and pushing back, so the body visibly travels forward over the planted foot
  P.kR = 0.12 + Math.max(0, Math.cos(phase + 0.2)) * 1.4 * k + Math.max(0, -Math.cos(phase)) * 0.12 * k;
  P.kL = 0.12 + Math.max(0, Math.cos(phase + PI + 0.2)) * 1.4 * k + Math.max(0, Math.cos(phase)) * 0.12 * k;
  P.aL = -s * 0.7 * k; P.fL = -0.55 - Math.max(0, s) * 0.6 * k;
  if (armed) { P.aR = -0.4 + s * 0.3 * k; P.fR = -0.9; P.hR = 0.35; } else { P.aR = s * 0.7 * k; P.fR = -0.55 - Math.max(0, -s) * 0.6 * k; }
  // pelvis turns with the forward leg while the chest turns against it; the pelvis drops on the
  // swing side; the back foot pushes off with its toes; the head stays level
  P.hipYaw = -s * 0.16 * k; P.twist = s * 0.26 * k;
  P.hipRoll = c * 0.07 * k; P.side = -c * 0.04 * k;
  P.toeR = Math.max(0, -s) * 0.7 * k; P.toeL = Math.max(0, s) * 0.7 * k;
  P.headX = -P.lean * 0.55; P.headY = -P.twist * 0.6;
  P.brow = -0.35;
}

/**
 * Pose a humanoid rig from an entity: e.x/y/z, e.facing (±1), e.scale, e.anim, e.animP, e.hitFrac,
 * e.runPhase, e.moveAmt (0..1), e.vy, e.style ('bow' | 'gun' | ...).
 */
export function poseHumanoid(rig, e, time) {
  resetPose(rig);
  const dt = e._pt === undefined ? 0 : Math.min(0.1, Math.max(0, time - e._pt));
  e._pt = time;
  const name = e.anim;
  const p = e.animP ?? 0;
  if (ATTACKS[name]) attackPose(name, p, e.hitFrac ?? 0.4);
  else switch (name) {
    case 'run': runPose(e.runPhase ?? 0, e.moveAmt ?? 1, true); break;
    case 'jump': { load(A, POSES.jumpDown); load(B, POSES.jumpUp); mix(smooth(clamp01((e.vy + 5) / 10))); P.mouth = 0.2; break; }
    case 'windup': {
      // hold the attack's wind-up pose, trembling
      const def = ATTACKS[e.atkPose ?? 'slashDown'];
      load(A, IDLE); load(B, def.W); mix(easeOut(clamp01(p * 2.2)));
      P.twist += Math.sin(time * 40) * 0.03;
      break;
    }
    case 'aim': {
      load(A, IDLE); load(B, e.style === 'bow' ? POSES.aimBow : POSES.aimGun); mix(easeOut(clamp01(p * 3)));
      if (e.style === 'bow') P.fR = -2.0 - p * 0.5;
      break;
    }
    case 'shoot': load(P, e.style === 'bow' ? POSES.aimBow : POSES.aimGun); if (e.style === 'bow') { P.fR = -0.6; P.aR = -1.2; } else P.lean -= 0.15 * (1 - p); break;
    case 'hurt': { load(A, IDLE); load(B, POSES.hurt); mix(Math.sin(clamp01(p) * PI) * 0.6 + 0.4 * (1 - p)); P.brow = 1; P.squint = 0.85; P.mouth = 0.8; break; }
    case 'stagger': { load(P, POSES.hurt); P.crouch = 0.2; P.headX = 0.5; P.lean = 0.3 + Math.sin(time * 9) * 0.08; P.brow = 1; P.squint = 0.7; P.mouth = 0.5; break; }
    case 'air': {
      load(P, POSES.hurt);
      P.flipX = -1.4 * clamp01(p * 1.4);
      P.aR = -2.4; P.aL = -2.2; P.lR = -0.6; P.kR = 0.8;
      P.brow = 1; P.squint = 0.9; P.mouth = 1;
      break;
    }
    case 'down': case 'dead': load(P, POSES.hurt); P.lie = 1; P.flipX = -1.5; P.aR = -2.6; P.aL = -2.4; P.lR = -0.2; P.kR = 0.3; P.lL = 0.1; break;
    case 'getup': {
      load(A, POSES.crouch); A.lie = 1; A.flipX = -1.5;
      load(B, IDLE);
      if (p < 0.5) { const t = p / 0.5; load(P, A); P.lie = 1 - smooth(t); P.flipX = -1.5 * (1 - smooth(t)); P.crouch = 0.32 * smooth(t); }
      else { load(A, POSES.crouch); mix(smooth((p - 0.5) / 0.5)); }
      break;
    }
    case 'dash': load(P, POSES.dash); P.brow = -0.8; P.squint = 0.4; P.hipYaw = 0.2; break;
    case 'crouch': load(P, POSES.crouch); break;
    case 'cast': { load(A, IDLE); load(B, POSES.cast); mix(easeOut(clamp01(p * 3))); P.twist = Math.sin(time * 30) * 0.02; break; }
    case 'raise': { load(A, IDLE); load(B, POSES.raise); mix(easeOut(clamp01(p * 2.5))); break; }
    case 'victory': { load(A, IDLE); load(B, POSES.victory); mix(easeOut(clamp01(p * 2))); P.mouth = 0.45; P.brow = 0.2; break; }
    default: { // idle: breathing, a slow shift of weight from foot to foot, the head looking around
      load(P, IDLE);
      const sd = e.seed ?? 0;
      const br = Math.sin(time * 2.2 + sd);
      const sway = Math.sin(time * 0.85 + sd * 3);
      P.bob = br * 0.012; P.headX = br * 0.03; P.aR += br * 0.03; P.aL -= br * 0.025; P.lean += br * 0.012;
      P.hipRoll = sway * 0.05; P.side = -sway * 0.035; P.lR += sway * 0.04; P.lL -= sway * 0.04; P.kR += Math.max(0, sway) * 0.08; P.kL += Math.max(0, -sway) * 0.08;
      P.headY = Math.sin(time * 0.37 + sd) * 0.14; P.headZ = Math.sin(time * 0.53 + sd * 2) * 0.05;
      if (e.style === 'hunch') { P.lean += 0.35; P.headX -= 0.35; P.crouch += 0.08; }
    }
  }
  if (e.style === 'hunch' && name === 'run') { P.lean += 0.3; P.headX -= 0.3; }
  landing(e, name, dt);
  crossfade(e, name, dt);
  apply(rig, e, time, dt);
}

/** Touching down after a jump: knees soak up the fall for a moment. */
function landing(e, name, dt) {
  const air = (e.y ?? 0) > 0.08 && !e.hover;
  if (air) { e._air = true; return; }
  if (e._air) { e._air = false; if (name !== 'down' && name !== 'dead') e._land = 0.2; }
  if (e._land > 0) {
    const k = e._land / 0.2;
    P.crouch += 0.24 * k; P.lean += 0.14 * k; P.headX -= 0.1 * k;
    P.lR -= 0.25 * k; P.kR += 0.5 * k; P.lL -= 0.1 * k; P.kL += 0.45 * k;
    P.aR += 0.15 * k; P.aL += 0.25 * k;
    e._land -= dt;
  }
}

/** When the pose changes (run → attack → idle...), blend from the last pose instead of snapping. */
function crossfade(e, name, dt) {
  if (!e._ap) { e._ap = new Float32Array(NK); e._fs = new Float32Array(NK); e._fade = 0; e._an = name; }
  if (name !== e._an) {
    const dur = ATTACKS[name] ? 0.06 : name === 'dead' || name === 'air' ? 0.05 : 0.13;
    for (let i = 0; i < NK; i++) {
      let v = e._ap[i];
      if (WRAP.has(KEYS[i])) { v %= PI * 2; if (v > PI) v -= PI * 2; if (v < -PI) v += PI * 2; }
      e._fs[i] = v;
    }
    e._fade = dur; e._fd = dur; e._an = name;
  }
  if (e._fade > 0) {
    const u = smooth(1 - e._fade / e._fd);
    for (let i = 0; i < NK; i++) { const k = KEYS[i]; P[k] = e._fs[i] + (P[k] - e._fs[i]) * u; }
    e._fade -= dt;
  }
  for (let i = 0; i < NK; i++) e._ap[i] = P[KEYS[i]];
}

/** A damped spring (follow-through for hair and coat tails). Returns the new value. */
function spring(e, key, target, dt, k = 140, c = 11) {
  const v = e[key + 'v'] ?? 0, x = e[key] ?? target;
  const nv = v + ((target - x) * k - v * c) * dt;
  e[key + 'v'] = nv; e[key] = x + nv * dt;
  return e[key];
}

function apply(rig, e, time = 0, dt = 0) {
  const b = rig.b;
  const s = e.scale ?? 1;
  b.flip.position.set(e.x, e.y + (e.hover ?? 0), e.z);
  b.flip.scale.set(e.facing * s, s, s);
  b.root.rotation.y = PI / 2 - TURN + P.yaw;
  const restY = b.hips.position.y;
  const lie = P.lie;
  b.hips.position.y = (restY - P.crouch * restY * 0.45 + P.bob) * (1 - lie) + 0.18 * lie;
  b.hips.rotation.set(P.flipX, P.hipYaw, P.hipRoll);
  b.spine.rotation.set(P.lean, P.twist, P.side);
  b.head.rotation.set(P.headX, P.headY, P.headZ);
  b.armR.rotation.set(P.aR, 0, -P.aRo);
  b.foreR.rotation.x = P.fR;
  b.hand.rotation.x = P.hR;
  b.armL.rotation.set(P.aL, 0, P.aLo);
  b.foreL.rotation.x = P.fL;
  b.legR.rotation.x = P.lR; b.shinR.rotation.x = P.kR;
  b.legL.rotation.x = P.lL; b.shinL.rotation.x = P.kL;
  // feet stay flat on the ground (counter the leg angles), loosely so in the air
  const grounded = (e.y ?? 0) < 0.08 && lie < 0.5 && Math.abs(P.flipX) < 0.3;
  const fk = grounded ? 1 : 0.35;
  if (b.footR) { b.footR.rotation.x = -(P.lR + P.kR) * fk + P.toeR; b.footL.rotation.x = -(P.lL + P.kL) * fk + P.toeL; }
  // plant the lower foot: when the legs swing out (a stride, a lunge) the pelvis drops so that foot
  // stays on the floor instead of hovering. This also gives the run its natural up-and-down.
  if (grounded && b.footR && b.shinR) {
    const th = -b.shinR.position.y, sh = -b.footR.position.y;
    const reach = Math.max(th * Math.cos(P.lR) + sh * Math.cos(P.lR + P.kR), th * Math.cos(P.lL) + sh * Math.cos(P.lL + P.kL));
    const lift = (b.hips.position.y - reach) - (restY - th - sh);
    if (lift > 0) b.hips.position.y -= Math.min(lift, 0.3);
  }
  secondary(b, e, time, dt);
  if (b.key) b.key.rotation.z = (e.seed ?? 0) + performance.now() * 0.004;
}

/** Hair and coat tails lag behind the body; the face blinks, frowns and shouts. */
function secondary(b, e, time, dt) {
  if (!b.hair && !b.tailR && !b.mouth) return;
  const fwd = Math.min(1, Math.abs(e.vx ?? 0) / 7 + (e.anim === 'dash' ? 0.8 : 0));
  const vy = e.vy ?? 0;
  if (dt > 0) {
    if (b.hair) {
      const target = -0.22 * fwd - P.lean * 0.35 + Math.max(-0.25, Math.min(0.25, -vy * 0.025));
      b.hair.rotation.x = spring(e, '_hx', target, dt, 160, 10);
      b.hair.rotation.z = spring(e, '_hz', -P.twist * 0.25 - P.side * 0.8, dt, 120, 9);
    }
    if (b.tailR) {
      const base = 0.15 + 1.0 * fwd + Math.max(0, -vy) * 0.05 + P.lean * 0.5;
      b.tailR.rotation.x = spring(e, '_tr', base - P.lR * 0.35, dt, 90, 8);
      b.tailL.rotation.x = spring(e, '_tl', base - P.lL * 0.35, dt, 90, 8);
      b.tailR.rotation.z = -0.08; b.tailL.rotation.z = 0.08;
    }
  }
  if (b.mouth) {
    b.mouth.scale.set(1 - P.mouth * 0.25, 0.5 + P.mouth * 3.2, 1);
    const angry = Math.max(0, -P.brow), worried = Math.max(0, P.brow);
    b.browR.rotation.z = -0.32 * angry + 0.28 * worried; b.browL.rotation.z = 0.32 * angry - 0.28 * worried;
    b.browR.position.y += (worried - angry) * 0.012; b.browL.position.y += (worried - angry) * 0.012;
    const blink = ((time + (e.seed ?? 0) * 7) % 3.7) < 0.11;
    const ey = blink ? 0.08 : 1 - P.squint * 0.55;
    b.eyeR.scale.y = ey; b.eyeL.scale.y = ey;
  }
}

/** Drones: bob, tilt toward motion, spin the rotor. */
export function poseDrone(rig, e, time) {
  resetPose(rig);
  const b = rig.b;
  const s = e.scale ?? 1;
  b.flip.position.set(e.x, e.y + Math.sin(time * 3 + (e.seed ?? 0)) * 0.08, e.z);
  b.flip.scale.set(e.facing * s, s, s);
  b.root.rotation.y = PI / 2 - TURN;
  let tilt = (e.moveAmt ?? 0) * 0.3;
  if (e.anim === 'windup') tilt = -0.45 + Math.sin(time * 40) * 0.05;
  else if (e.anim === 'dive') tilt = 0.9;
  else if (e.anim === 'hurt' || e.anim === 'air') tilt = -0.6;
  b.body.rotation.x = tilt;
  if (e.anim === 'dead' || e.anim === 'down') b.body.rotation.z = time * 9;
  b.rotor.rotation.y = time * 28;
  if (b.wingL) { const f = Math.sin(time * 26 + (e.seed ?? 0)) * 0.6; b.wingR.rotation.y = f; b.wingL.rotation.y = -f; b.rotor.rotation.y = time * 4; }
}

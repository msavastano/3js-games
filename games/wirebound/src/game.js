// The rules of the game: hero, enemies, bosses, combat, encounters, pickups.
// No three.js and no DOM here: main.js draws this state, and tests can run it faster than
// real time (see __game.debug.simulate). Everything the view or sound needs to know about is
// announced through events (onEvent).
import { CFG, WEAPONS, ENEMIES, BOSSES, SCORE } from './config.js';
import { LEVELS } from './levels.js';

// ------------------------------------------------------------------ seeded random (repeatable tests)
let seed = 1;
export function setSeed(s) { seed = s >>> 0 || 1; }
export function rand() {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rr = (a, b) => a + rand() * (b - a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sign = (v) => (v < 0 ? -1 : 1);
const approach = (v, target, step) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));

// ------------------------------------------------------------------ events
const listeners = [];
export function onEvent(fn) { listeners.push(fn); }
function emit(type, data = {}) { for (const fn of listeners) fn(type, data); }

// ------------------------------------------------------------------ state
export const G = {
  levelIndex: 0, level: null, time: 0, phase: 'play', phaseT: 0,
  hero: null, enemies: [], projectiles: [], hazards: [], pickups: [], crates: [],
  zoneIdx: 0, lock: null, waves: null, waveIdx: 0, spawnQ: [], boss: null, shard: null,
  score: 0, levelScore: 0, combo: 0, comboT: 0, maxCombo: 0, kills: 0, damageTaken: 0, deaths: 0,
  tokens: 0, nextId: 1, results: null,
};

function makeHero(weapon, lives, x = 4) {
  return {
    kind: 'hero', id: 0, x, y: 0, z: -0.8, vx: 0, vy: 0, vz: 0, facing: 1, scale: 1, radius: CFG.hero.radius, h: 1.8,
    hp: CFG.hero.hp, maxHp: CFG.hero.hp, shield: 0, lives, weapon,
    state: 'idle', t: 0, atk: null, comboStep: 0, chainT: 0, queued: null, invuln: 1.0, furyT: 0, dashCd: 0,
    airAtkUsed: false, dashDir: 1, dashDz: 0,
    anim: 'idle', animP: 0, hitFrac: 0.4, runPhase: 0, moveAmt: 0, flash: 0, seed: 0.3,
  };
}

/** Load level i. keep = { score, lives } to carry over from the previous level. */
export function loadLevel(i, keep = {}) {
  const L = LEVELS[i];
  G.levelIndex = i; G.level = L; G.time = 0; G.phase = 'play'; G.phaseT = 0;
  G.hero = makeHero(L.startWeapon, keep.lives ?? CFG.hero.lives);
  G.enemies = []; G.projectiles = []; G.hazards = []; G.pickups = []; G.crates = [];
  G.zoneIdx = 0; G.lock = null; G.waves = null; G.waveIdx = 0; G.spawnQ = []; G.boss = null; G.shard = null;
  G.score = keep.score ?? 0; G.levelScore = 0; G.combo = 0; G.comboT = 0; G.maxCombo = 0;
  G.kills = 0; G.damageTaken = 0; G.deaths = 0; G.tokens = 0; G.results = null;
  for (const w of L.weapons) {
    if (w.chest) G.crates.push({ id: G.nextId++, model: 'chest', x: w.x, z: w.z, hp: 3, drop: `weapon:${w.id}`, shake: 0, hitBy: -1 });
    else G.pickups.push(makePickup('weapon', w.x, w.z, 0, w.id));
  }
  for (const c of L.crates) {
    G.crates.push({ id: G.nextId++, model: c.drop === 'life' ? L.crateAlt : L.crate, x: c.x, z: c.z, hp: 2, drop: c.drop, shake: 0, hitBy: -1 });
  }
  emit('levelStart', { index: i, level: L });
}

function makePickup(kind, x, z, vy = 0, weaponId = null) {
  return { id: G.nextId++, kind, x, y: vy > 0 ? 0.6 : 0, z, vy, t: rand() * 6, weaponId, taken: false, warned: 0 };
}

// ------------------------------------------------------------------ main step
/** Advance the game by dt seconds. intent = { mx, mz, attack, heavy, jump, dash } (presses are booleans). */
export function step(dt, I) {
  if (!G.level || G.phase === 'clear' || G.phase === 'over') return;
  G.time += dt;
  G.phaseT += dt;
  G.comboT = Math.max(0, G.comboT - dt);
  if (G.comboT === 0) G.combo = 0;

  updateHero(dt, I);
  updateZones(dt);
  for (const e of G.enemies) updateEnemy(e, dt);
  separateEnemies(dt);
  G.enemies = G.enemies.filter((e) => !e.remove);
  updateProjectiles(dt);
  updateHazards(dt);
  updatePickups(dt);
  for (const c of G.crates) c.shake = Math.max(0, c.shake - dt);
  updatePhase(dt);
}

// ------------------------------------------------------------------ hero
const A = CFG.attacks;

function startAttack(h, kind) {
  const w = WEAPONS[h.weapon];
  let def;
  if (kind === 'light') { def = A.light[h.comboStep]; h.comboStep = (h.comboStep + 1) % A.light.length; }
  else if (kind === 'heavy') { def = A.heavy; h.comboStep = 0; }
  else { def = A.air; h.airAtkUsed = true; }
  const dur = def.dur * w.speed;
  h.atk = { kind, def, dur, hitAt: def.hitAt * w.speed, hit: false, id: G.nextId++ };
  h.state = 'attack'; h.t = 0; h.queued = null;
  h.anim = def.pose; h.hitFrac = h.atk.hitAt / dur;
  emit('swing', { kind, weapon: h.weapon, heavy: kind === 'heavy' });
}

function updateHero(dt, I) {
  const h = G.hero, H = CFG.hero;
  h.t += dt;
  h.invuln = Math.max(0, h.invuln - dt);
  h.furyT = Math.max(0, h.furyT - dt);
  h.dashCd = Math.max(0, h.dashCd - dt);
  h.chainT = Math.max(0, h.chainT - dt);
  h.flash = Math.max(0, h.flash - dt);
  const canAct = G.phase === 'play' || G.phase === 'bossIntro' || G.phase === 'bossDown';
  const air = h.y > 0.001 || h.vy > 0;

  switch (h.state) {
    case 'dead':
      h.anim = 'dead'; h.animP = h.t;
      physics(h, dt, 6);
      if (h.t > 1.5 && !h.gone) {
        h.lives -= 1;
        if (h.lives > 0) respawnHero();
        else { h.gone = true; G.phase = 'over'; emit('gameOver', {}); }
      }
      break;
    case 'hurt':
      h.anim = 'hurt'; h.animP = h.t / H.hurtTime;
      physics(h, dt, 10);
      if (h.t >= H.hurtTime) toIdle(h);
      break;
    case 'air':
      h.anim = 'air'; h.animP = h.t;
      physics(h, dt, 1);
      if (h.y <= 0 && h.vy <= 0 && h.t > 0.1) { h.state = 'down'; h.t = 0; emit('land', { x: h.x, z: h.z, heavy: true }); }
      break;
    case 'down':
      h.anim = 'down'; physics(h, dt, 12);
      if (h.t >= H.downTime) { h.state = 'getup'; h.t = 0; }
      break;
    case 'getup':
      h.anim = 'getup'; h.animP = h.t / 0.4;
      if (h.t >= 0.4) { toIdle(h); h.invuln = Math.max(h.invuln, H.getupInvuln); }
      break;
    case 'dash': {
      h.anim = 'dash';
      h.vx = h.dashDir * H.dashSpeed; h.vz = h.dashDz * H.dashSpeed * 0.6;
      moveHero(h, dt);
      physics(h, dt, 0);
      if (h.t >= H.dashTime) { h.state = 'idle'; h.t = 0; h.vx *= 0.3; h.vz *= 0.3; }
      break;
    }
    case 'attack': {
      const a = h.atk;
      h.animP = Math.min(1, h.t / a.dur);
      if (I.attack && !h.queued) h.queued = 'light';
      if (I.heavy && !h.queued) h.queued = 'heavy';
      // the lunge: a small step forward into the swing
      if (h.t < a.hitAt + 0.05 && a.def.lunge && !air) { h.vx = h.facing * a.def.lunge * 6; } else if (!air) h.vx = approach(h.vx, 0, 40 * dt);
      if (!air) h.vz = approach(h.vz, 0, 30 * dt);
      if (air) { h.vx = approach(h.vx, I.mx * H.speedX * 0.7, 20 * dt); }
      moveHero(h, dt);
      physics(h, dt, 0);
      if (!a.hit && h.t >= a.hitAt) { a.hit = true; heroStrike(h, a); }
      // dash cancels the recovery after the hit lands
      if (a.hit && I.dash && h.dashCd === 0 && canAct) { startDash(h, I); break; }
      const landed = a.kind === 'air' && h.y <= 0 && h.vy <= 0 && h.t > 0.12;
      if (h.t >= a.dur || landed) {
        const q = h.queued;
        h.atk = null;
        if (a.kind === 'light') h.chainT = A.chainWindow; else h.comboStep = 0;
        if (q && canAct && h.y <= 0.01) startAttack(h, q);
        else toIdle(h);
      }
      break;
    }
    case 'victory':
      h.anim = 'victory'; h.animP = h.t;
      h.vx = approach(h.vx, 0, 30 * dt); h.vz = approach(h.vz, 0, 30 * dt);
      physics(h, dt, 0);
      break;
    default: { // idle / run / jump: free movement
      const tx = I.mx * H.speedX * (h.furyT > 0 ? 1.1 : 1);
      const tz = I.mz * H.speedZ;
      const acc = H.speedX * H.accel * dt * (air ? 0.55 : 1);
      h.vx = approach(h.vx, tx, acc);
      h.vz = approach(h.vz, tz, acc * 0.8);
      if (Math.abs(I.mx) > 0.2) h.facing = sign(I.mx);
      moveHero(h, dt);
      const wasAir = air;
      physics(h, dt, 0);
      if (wasAir && h.y <= 0 && h.vy <= 0) { h.airAtkUsed = false; emit('land', { x: h.x, z: h.z }); }
      const speed = Math.hypot(h.vx, h.vz);
      h.moveAmt = clamp(speed / H.speedX, 0, 1);
      h.runPhase += dt * (6 + speed * 1.6) * (speed > 0.3 ? 1 : 0);
      h.anim = h.y > 0.01 ? 'jump' : speed > 0.5 ? 'run' : 'idle';
      if (!canAct) break;
      if (I.jump && h.y <= 0.001 && h.vy <= 0) { h.vy = H.jumpV; emit('jump', {}); }
      if (I.dash && h.dashCd === 0) { startDash(h, I); break; }
      if (I.attack) {
        if (h.y > 0.2 && !h.airAtkUsed) startAttack(h, 'air');
        else if (h.y <= 0.2) { if (h.chainT <= 0) h.comboStep = 0; startAttack(h, 'light'); }
      } else if (I.heavy && h.y <= 0.2) startAttack(h, 'heavy');
    }
  }
}

function toIdle(h) { h.state = 'idle'; h.t = 0; h.atk = null; h.anim = 'idle'; }

function startDash(h, I) {
  h.state = 'dash'; h.t = 0; h.atk = null; h.queued = null;
  h.dashDir = Math.abs(I.mx) > 0.2 ? sign(I.mx) : h.facing;
  h.dashDz = Math.abs(I.mz) > 0.3 ? sign(I.mz) : 0;
  if (Math.abs(I.mx) <= 0.2 && h.dashDz !== 0) h.dashDir = 0;
  if (h.dashDir) h.facing = h.dashDir;
  h.dashCd = CFG.hero.dashCooldown;
  h.invuln = Math.max(h.invuln, CFG.hero.dashTime + 0.05);
  emit('dash', { x: h.x, y: h.y, z: h.z });
}

/** Gravity + friction. friction = how fast horizontal speed dies on the ground. */
function physics(e, dt, friction) {
  if (e.y > 0 || e.vy > 0) {
    e.vy -= CFG.gravity * dt;
    e.y += e.vy * dt;
    if (e.y <= 0) { e.y = 0; e.vy = 0; }
  }
  if (friction > 0 && e.y <= 0) { e.vx = approach(e.vx, 0, friction * dt * 6); e.vz = approach(e.vz, 0, friction * dt * 6); }
  if (e !== G.hero) { e.x += e.vx * dt; e.z += e.vz * dt; clampBody(e); }
  else if (friction > 0 || e.state === 'dead' || e.state === 'air') { e.x += e.vx * dt; e.z += e.vz * dt; clampHero(e); }
}

function moveHero(h, dt) { h.x += h.vx * dt; h.z += h.vz * dt; clampHero(h); }

function clampHero(h) {
  const L = G.level;
  let l = 1.5, r = L.length - 1.5;
  if (G.lock) { l = G.lock.l + 0.6; r = G.lock.r - 0.6; }
  h.x = clamp(h.x, l, r);
  h.z = clamp(h.z, CFG.band.zMin, CFG.band.zMax);
}

function clampBody(e) {
  e.z = clamp(e.z, CFG.band.zMin, CFG.band.zMax);
  if (G.lock && e.entered) e.x = clamp(e.x, G.lock.l + 0.5, G.lock.r - 0.5);
}

function respawnHero() {
  const h = G.hero;
  Object.assign(h, { hp: h.maxHp, state: 'idle', t: 0, y: 0, vy: 0, vx: 0, vz: 0, invuln: CFG.hero.respawnInvuln, atk: null, anim: 'idle' });
  // push nearby enemies away so the hero gets a breather
  for (const e of G.enemies) {
    if (e.state === 'dead' || e.isBoss) continue;
    const dx = e.x - h.x;
    if (Math.abs(dx) < 5) { e.state = 'air'; e.t = 0; e.vy = 6; e.vx = sign(dx) * 7; releaseToken(e); }
  }
  emit('respawn', { x: h.x, z: h.z });
}

// ------------------------------------------------------------------ hero hits things
function heroStrike(h, a) {
  const w = WEAPONS[h.weapon];
  const fury = h.furyT > 0 ? CFG.pickups.fury.mult : 1;
  const dmg = w.dmg * a.def.dmg * fury;
  const reach = w.reach + 0.35;
  const air = a.kind === 'air';
  const y0 = h.y + (air ? -0.9 : 0.05), y1 = h.y + (air ? 1.9 : 2.4);
  let hits = 0;
  for (const e of G.enemies) {
    if (e.state === 'dead' || !e.entered) continue;
    const dx = (e.x - h.x) * h.facing;
    if (dx < -0.5 - e.radius * 0.5 || dx > reach + e.radius) continue;
    if (Math.abs(e.z - h.z) > CFG.depthTolerance + e.radius * 0.35) continue;
    const ey = e.y, eh = e.h;
    if (ey + eh < y0 || ey > y1) continue;
    const launch = a.def.launch && w.heavy === 'launch' ? a.def.launch : a.kind === 'heavy' ? 4 : 0;
    if (damageEnemy(e, dmg, a.def.kb * w.kb * h.facing, launch, !!a.def.knockdown || a.kind === 'heavy')) hits++;
  }
  for (const c of G.crates) {
    if (c.hp <= 0) continue;
    const dx = (c.x - h.x) * h.facing;
    if (dx < -0.4 || dx > reach + 0.5 || Math.abs(c.z - h.z) > CFG.depthTolerance + 0.3) continue;
    hitCrate(c, a.id);
    hits++;
  }
  if (a.kind === 'heavy') heavySpecial(h, w, dmg);
  emit('strike', { hits, heavy: a.kind === 'heavy', x: h.x + h.facing * reach * 0.7, y: h.y + 1.1, z: h.z });
}

function heavySpecial(h, w, dmg) {
  if (w.heavy === 'slam') {
    const cx = h.x + h.facing * w.reach * 0.85, cz = h.z, R = 2.7;
    for (const e of G.enemies) {
      if (e.state === 'dead' || !e.entered || e.y > 1.2) continue;
      const d = Math.hypot(e.x - cx, (e.z - cz) * 1.3);
      if (d < R + e.radius) damageEnemy(e, dmg * 0.6, sign(e.x - cx) * 6, 6, true);
    }
    emit('slam', { x: cx, z: cz, r: R, color: w.color });
  } else if (w.heavy === 'wave') {
    G.projectiles.push({
      owner: 'hero', kind: h.weapon === 'photonBlade' ? 'photon' : 'rune', x: h.x + h.facing * 0.9, y: 1.05, z: h.z,
      vx: h.facing * 15, vz: 0, vy: 0, dmg: dmg * 0.55, life: 0.8, hitSet: new Set(), facing: h.facing, radius: 0.9,
    });
    emit('shoot', { kind: 'wave', x: h.x, z: h.z });
  } else if (w.heavy === 'arc') {
    const pts = [[h.x + h.facing * 1.6, 1.3, h.z]];
    let from = { x: h.x, z: h.z };
    const used = new Set();
    for (let n = 0; n < 4; n++) {
      let best = null, bd = n === 0 ? 7 : 4.5;
      for (const e of G.enemies) {
        if (e.state === 'dead' || !e.entered || used.has(e)) continue;
        if (n === 0 && (e.x - h.x) * h.facing < -0.5) continue;
        const d = Math.hypot(e.x - from.x, e.z - from.z);
        if (d < bd) { bd = d; best = e; }
      }
      if (!best) break;
      used.add(best);
      damageEnemy(best, dmg * 0.7, h.facing * 2, 0, false);
      pts.push([best.x, best.y + best.h * 0.55, best.z]);
      from = best;
    }
    emit('arc', { pts });
  }
}

function hitCrate(c, attackId) {
  if (c.hitBy === attackId) return;
  c.hitBy = attackId;
  c.hp -= 1; c.shake = 0.25;
  emit('crateHit', { x: c.x, z: c.z });
  if (c.hp <= 0) {
    emit('crateBreak', { x: c.x, z: c.z, model: c.model });
    if (c.drop.startsWith('weapon:')) G.pickups.push(makePickup('weapon', c.x, c.z, 6, c.drop.slice(7)));
    else G.pickups.push(makePickup(c.drop, c.x, c.z, 6));
    G.score += 25; G.levelScore += 25;
  }
}

// ------------------------------------------------------------------ enemies
function spawnEnemy(type, side) {
  const def = ENEMIES[type];
  const lock = G.lock;
  const flyer = def.kind === 'flyer';
  const x = side < 0 ? lock.l - 1.6 : lock.r + 1.6;
  const e = {
    kind: 'enemy', type, def, id: G.nextId++, x, y: flyer ? 5.5 : 0, z: rr(CFG.band.zMin + 0.3, CFG.band.zMax - 0.3),
    vx: 0, vy: 0, vz: 0, facing: -side, scale: 1, radius: 0.45 * Math.sqrt(def.mass), h: def.h,
    hp: def.hp, maxHp: def.hp, state: 'enter', t: 0, cd: rr(0.4, 1.4), entered: false, token: false,
    side, strafeZ: rr(CFG.band.zMin, CFG.band.zMax), strafeT: 0, flash: 0, hpShow: 0, hitDone: false, invuln: 0,
    targetX: side < 0 ? lock.l + rr(1.2, 3.2) : lock.r - rr(1.2, 3.2),
    anim: 'run', animP: 0, runPhase: rand() * 6, moveAmt: 1, seed: rand() * 6, hitFrac: 0.6,
    style: type === 'goblin' ? 'hunch' : def.proj?.kind === 'arrow' ? 'bow' : def.kind === 'ranged' ? 'gun' : null,
    atkPose: type === 'clockSoldier' || type === 'steamBrute' || type === 'riotMech' ? 'thrust' : 'slashDown',
    burstLeft: 0,
  };
  if (flyer) e.radius = 0.55;
  G.enemies.push(e);
  emit('spawn', { type, x: e.x, z: e.z });
  return e;
}

function takeToken(e) {
  if (e.token) return true;
  if (G.tokens >= CFG.maxMeleeAttackers + (G.levelIndex >= 2 ? 1 : 0)) return false;
  e.token = true; G.tokens++;
  return true;
}
function releaseToken(e) { if (e.token) { e.token = false; G.tokens = Math.max(0, G.tokens - 1); } }

function damageEnemy(e, rawDmg, kb, launch, knockdown) {
  if (e.state === 'dead' || e.invuln > 0) return false;
  if (e.isBoss && (e.state === 'intro' || G.phase === 'bossIntro')) return false;
  const dmg = Math.max(1, Math.round(rawDmg * (0.9 + rand() * 0.2)));
  e.hp -= dmg; e.flash = 0.13; e.hpShow = 2.5;
  G.combo++; G.comboT = CFG.comboWindow; G.maxCombo = Math.max(G.maxCombo, G.combo);
  emit('hit', { x: e.x, y: e.y + e.h * 0.62, z: e.z, dmg, big: launch > 0 || knockdown, color: e.def.color, boss: !!e.isBoss });
  if (e.hp <= 0) { killEnemy(e, kb); return true; }
  if (e.isBoss) {
    e.poiseDmg += dmg;
    if (e.poiseDmg >= e.def.poise && e.state !== 'stagger' && e.state !== 'leapAir') {
      e.poiseDmg = 0; e.state = 'stagger'; e.t = 0; e.anim = 'stagger';
      emit('stagger', { x: e.x, z: e.z });
    }
    return true;
  }
  const busy = e.state === 'windup' || e.state === 'attack' || e.state === 'dash';
  if (e.def.armor && busy && launch === 0 && !knockdown) { e.x += sign(kb) * 0.05; return true; }
  const m = Math.sqrt(e.def.mass);
  releaseToken(e);
  if (e.def.kind === 'flyer') {
    e.state = 'hurt'; e.t = 0; e.vx = (kb * 1.4) / m; e.vy = 0; e.anim = 'hurt';
    return true;
  }
  if (launch > 0 || knockdown) {
    e.state = 'air'; e.t = 0; e.vy = (launch > 0 ? launch : 5.5) / m; e.vx = kb / m; e.anim = 'air';
  } else {
    e.state = 'hurt'; e.t = 0; e.vx = kb / m; e.anim = 'hurt';
  }
  return true;
}

function killEnemy(e, kb) {
  releaseToken(e);
  e.state = 'dead'; e.t = 0; e.anim = 'dead';
  e.vy = e.def.kind === 'flyer' ? 2 : 7 / Math.sqrt(e.def.mass); e.vx = (kb || 3) * 0.8;
  const mult = 1 + Math.min(2, Math.floor(G.combo / 10) * 0.25);
  const pts = Math.round((e.def.score ?? 1000) * mult);
  G.score += pts; G.levelScore += pts; G.kills++;
  emit('kill', { x: e.x, y: e.y + e.h * 0.5, z: e.z, type: e.type, boss: !!e.isBoss, pts, color: e.def.color });
  if (!e.isBoss && rand() < CFG.dropChance) G.pickups.push(makePickup('health', e.x, clamp(e.z, CFG.band.zMin, CFG.band.zMax), 5));
  if (e.isBoss) { G.phase = 'bossDown'; G.phaseT = 0; emit('bossDown', { x: e.x, z: e.z }); }
}

function damageHero(dmg, fromX, { knockdown = false, kb = 4 } = {}) {
  const h = G.hero;
  if (h.invuln > 0 || h.state === 'dash' || h.state === 'dead' || h.state === 'down' || h.state === 'air' || h.state === 'victory') return false;
  if (G.phase !== 'play' && G.phase !== 'bossIntro') return false;
  let d = Math.round(dmg);
  if (h.shield > 0) {
    const absorbed = Math.min(h.shield, d);
    h.shield -= absorbed; d -= absorbed;
    emit('shieldHit', { x: h.x, y: h.y + 1, z: h.z, absorbed, broke: h.shield <= 0 });
  }
  h.hp -= d; G.damageTaken += d;
  h.flash = 0.15; h.atk = null; h.queued = null;
  G.combo = 0; G.comboT = 0;
  const dir = sign(h.x - fromX);
  h.facing = -dir;
  if (h.hp <= 0) {
    h.hp = 0; h.state = 'dead'; h.t = 0; h.vy = 7; h.vx = dir * 4; G.deaths++;
    emit('heroDie', { x: h.x, z: h.z });
    return true;
  }
  if (knockdown || d >= 16) { h.state = 'air'; h.t = 0; h.vy = 6.5; h.vx = dir * kb * 1.4; }
  else { h.state = 'hurt'; h.t = 0; h.vx = dir * kb; }
  h.invuln = CFG.hero.invulnAfterHit;
  emit('heroHit', { x: h.x, y: h.y + 1.1, z: h.z, dmg: d, knockdown });
  return true;
}

/** Is the hero inside a melee swing from attacker a? */
function heroInSwing(a, reach, depth = CFG.depthTolerance, yTop = 2.2) {
  const h = G.hero;
  const dx = (h.x - a.x) * a.facing;
  return dx > -0.3 && dx < reach + h.radius && Math.abs(h.z - a.z) < depth && h.y < yTop;
}

function updateEnemy(e, dt) {
  e.t += dt;
  e.flash = Math.max(0, e.flash - dt);
  e.hpShow = Math.max(0, e.hpShow - dt);
  e.invuln = Math.max(0, e.invuln - dt);
  e.cd -= dt;
  if (e.isBoss) { updateBoss(e, dt); return; }
  const d = e.def, h = G.hero;
  const flyer = d.kind === 'flyer';
  e.animP = e.t;

  switch (e.state) {
    case 'enter': {
      const dir = sign(e.targetX - e.x);
      e.vx = dir * d.speed * 1.1; e.vz = 0;
      e.facing = dir;
      if (flyer) e.y = approach(e.y, d.hover, 3 * dt);
      e.x += e.vx * dt;
      e.anim = flyer ? 'idle' : 'run'; e.moveAmt = 1; e.runPhase += dt * 10;
      if ((dir > 0 && e.x >= e.targetX) || (dir < 0 && e.x <= e.targetX)) { e.entered = true; e.state = 'approach'; e.t = 0; }
      return;
    }
    case 'hurt':
      e.anim = 'hurt'; e.animP = e.t / 0.35;
      if (flyer) { e.vx = approach(e.vx, 0, 12 * dt); e.x += e.vx * dt; clampBody(e); }
      else physics(e, dt, 8);
      if (e.t >= (flyer ? 0.4 : 0.35)) { e.state = 'approach'; e.t = 0; e.cd = Math.max(e.cd, 0.3); }
      return;
    case 'air':
      e.anim = 'air'; e.animP = e.t;
      physics(e, dt, 0);
      if (e.y <= 0 && e.vy <= 0 && e.t > 0.08) { e.state = 'down'; e.t = 0; e.vx *= 0.3; emit('land', { x: e.x, z: e.z, heavy: true }); }
      return;
    case 'down':
      e.anim = 'down'; physics(e, dt, 10);
      if (e.t >= 0.85) { e.state = 'getup'; e.t = 0; }
      return;
    case 'getup':
      e.anim = 'getup'; e.animP = e.t / 0.45;
      if (e.t >= 0.45) { e.state = 'approach'; e.t = 0; e.invuln = 0.2; e.cd = Math.max(e.cd, 0.4); }
      return;
    case 'dead':
      e.anim = 'dead';
      if (flyer) { e.vy -= CFG.gravity * 0.6 * dt; e.y = Math.max(0, e.y + e.vy * dt); e.x += e.vx * dt; e.vx *= 0.97; }
      else physics(e, dt, 4);
      if (e.t > 1.3) e.remove = true;
      return;
  }

  const dxh = h.x - e.x;
  if (e.state === 'approach' || e.state === 'recover') e.facing = sign(dxh);
  if (d.kind === 'melee') meleeAI(e, dt, dxh);
  else if (d.kind === 'ranged') rangedAI(e, dt, dxh);
  else if (d.kind === 'flyer') flyerAI(e, dt, dxh);
  else if (d.kind === 'dasher') dasherAI(e, dt, dxh);
}

function walkTo(e, tx, tz, speed, dt) {
  const dx = tx - e.x, dz = tz - e.z;
  const dist = Math.hypot(dx, dz * 1.4);
  if (dist < 0.12) { e.vx = approach(e.vx, 0, 30 * dt); e.vz = approach(e.vz, 0, 30 * dt); }
  else { e.vx = approach(e.vx, (dx / dist) * speed, 30 * dt); e.vz = approach(e.vz, (dz / dist) * speed * 0.75, 30 * dt); }
  e.x += e.vx * dt; e.z += e.vz * dt;
  clampBody(e);
  const sp = Math.hypot(e.vx, e.vz);
  e.moveAmt = clamp(sp / Math.max(1, speed), 0, 1);
  e.runPhase += dt * (5 + sp * 1.8);
  e.anim = sp > 0.35 ? 'run' : 'idle';
}

function meleeAI(e, dt, dxh) {
  const d = e.def, h = G.hero;
  const heroBusy = h.state === 'dead' || h.state === 'victory';
  if (e.state === 'approach' || e.state === 'recover') {
    if (e.state === 'recover' && e.t > 0.35) e.state = 'approach';
    const side = dxh > 0 ? -1 : 1; // which side of the hero we stand on
    const inRange = Math.abs(dxh) <= d.reach + h.radius + 0.15 && Math.abs(h.z - e.z) < 0.32;
    const wantAttack = e.cd <= 0 && !heroBusy;
    if (e.token) { e.tokenT = (e.tokenT ?? 0) + dt; if (e.tokenT > 3.5) { releaseToken(e); e.tokenT = 0; e.cd = 1.2; } } else e.tokenT = 0;
    if (wantAttack && takeToken(e)) {
      if (inRange) { e.state = 'windup'; e.t = 0; e.anim = 'windup'; e.vx = e.vz = 0; emit('telegraph', { id: e.id }); return; }
      walkTo(e, h.x + side * (d.reach * 0.85 + h.radius), h.z, d.speed, dt);
    } else {
      // wait our turn at a distance, drifting in depth
      e.strafeT -= dt;
      if (e.strafeT <= 0) { e.strafeT = rr(1.2, 2.5); e.strafeZ = clamp(h.z + rr(-2, 2), CFG.band.zMin, CFG.band.zMax); e.waitDist = rr(2.8, 3.6); }
      walkTo(e, h.x + side * (e.waitDist ?? 3.2), e.strafeZ, d.speed * 0.6, dt);
    }
    e.facing = sign(dxh);
  } else if (e.state === 'windup') {
    e.anim = 'windup'; e.animP = e.t / d.windup;
    if (e.t >= d.windup) { e.state = 'attack'; e.t = 0; e.hitDone = false; if (d.lunge) e.vx = e.facing * d.lunge * 5; emit('enemySwing', { type: e.type }); }
  } else if (e.state === 'attack') {
    e.anim = e.atkPose; e.hitFrac = 0.25; e.animP = 0.25 + (e.t / d.atkDur) * 0.75;
    if (e.vx) { e.x += e.vx * dt; e.vx = approach(e.vx, 0, 25 * dt); clampBody(e); }
    if (!e.hitDone && e.t >= 0.06) {
      e.hitDone = true;
      if (heroInSwing(e, d.reach)) damageHero(d.dmg, e.x, { knockdown: !!d.slam, kb: d.slam ? 5 : 3.5 });
      if (d.slam) {
        const cx = e.x + e.facing * d.reach * 0.8;
        G.hazards.push({ kind: 'ring', x: cx, z: e.z, r: 0.4, maxR: 3.2, speed: 7, dmg: Math.round(d.dmg * 0.6), hit: false, color: d.color, t: 0 });
        emit('enemySlam', { x: cx, z: e.z });
      }
    }
    if (e.t >= d.atkDur) { e.state = 'recover'; e.t = 0; e.cd = d.cooldown * rr(0.8, 1.25); releaseToken(e); }
  }
}

function rangedAI(e, dt, dxh) {
  const d = e.def, h = G.hero;
  if (e.state === 'approach' || e.state === 'recover') {
    if (e.state === 'recover' && e.t > 0.4) e.state = 'approach';
    const side = dxh > 0 ? -1 : 1;
    const dist = Math.abs(dxh);
    let tx = h.x + side * (d.range[0] + d.range[1]) / 2;
    if (G.lock) tx = clamp(tx, G.lock.l + 1, G.lock.r - 1);
    const tz = h.z;
    if (dist < 2.6) tx = e.x + side * 3; // too close: back off
    walkTo(e, tx, tz, d.speed, dt);
    e.facing = sign(dxh);
    const aligned = Math.abs(h.z - e.z) < 0.35 && dist >= d.range[0] * 0.6 && dist <= d.range[1] + 1.5;
    if (aligned && e.cd <= 0 && h.state !== 'dead') { e.state = 'aim'; e.t = 0; e.anim = 'aim'; e.vx = e.vz = 0; e.burstLeft = d.proj.burst ?? 1; emit('telegraph', { id: e.id, aim: true }); }
  } else if (e.state === 'aim') {
    e.anim = 'aim'; e.animP = e.t / d.windup;
    if (e.t >= d.windup) fireShot(e);
  } else if (e.state === 'shoot') {
    e.anim = 'shoot'; e.animP = e.t / 0.3;
    if (e.burstLeft > 0 && e.t >= 0.16) fireShot(e);
    else if (e.burstLeft === 0 && e.t >= 0.35) { e.state = 'recover'; e.t = 0; e.cd = d.cooldown * rr(0.85, 1.25); }
  }
}

function fireShot(e) {
  const p = e.def.proj;
  G.projectiles.push({ owner: 'enemy', kind: p.kind, x: e.x + e.facing * 0.7, y: p.y, z: e.z, vx: e.facing * p.speed, vz: 0, vy: 0,
    dmg: e.def.dmg, life: 2.2, facing: e.facing, radius: 0.35, color: e.def.color });
  e.burstLeft--; e.state = 'shoot'; e.t = 0;
  emit('shoot', { kind: p.kind, x: e.x, z: e.z });
}

function flyerAI(e, dt, dxh) {
  const d = e.def, h = G.hero;
  if (e.state === 'approach' || e.state === 'recover') {
    const side = dxh > 0 ? -1 : 1;
    const tx = h.x + side * 3.2, tz = clamp(h.z - 0.6, CFG.band.zMin, CFG.band.zMax);
    const dx = tx - e.x, dz = tz - e.z;
    e.vx = approach(e.vx, clamp(dx * 2, -d.speed, d.speed), 10 * dt);
    e.vz = approach(e.vz, clamp(dz * 2, -d.speed, d.speed), 10 * dt);
    e.x += e.vx * dt; e.z += e.vz * dt;
    e.y = approach(e.y, d.hover, 3 * dt);
    clampBody(e);
    e.facing = sign(dxh);
    e.moveAmt = clamp(Math.abs(e.vx) / d.speed, 0, 1);
    e.anim = 'idle';
    if (e.cd <= 0 && Math.abs(dxh) < 4.6 && h.state !== 'dead') { e.state = 'windup'; e.t = 0; emit('telegraph', { id: e.id }); }
  } else if (e.state === 'windup') {
    e.anim = 'windup';
    e.vx = approach(e.vx, 0, 10 * dt); e.x += e.vx * dt;
    if (e.t >= d.windup) {
      e.state = 'dive'; e.t = 0; e.hitDone = false;
      const tx = h.x, tz = h.z, ty = 0.6;
      const dx = tx - e.x, dy = ty - e.y, dz = tz - e.z;
      const len = Math.hypot(dx, dy, dz) || 1;
      e.vx = (dx / len) * 12; e.vy = (dy / len) * 12; e.vz = (dz / len) * 12;
      e.facing = sign(dx);
      emit('enemySwing', { type: e.type });
    }
  } else if (e.state === 'dive') {
    e.anim = 'dive';
    e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
    clampBody(e);
    if (!e.hitDone) {
      const hdx = h.x - e.x, hdz = h.z - e.z, hy = h.y + 0.9;
      if (Math.abs(hdx) < 0.85 && Math.abs(hdz) < 0.6 && Math.abs(hy - e.y) < 1.1) { e.hitDone = true; damageHero(d.dmg, e.x); }
    }
    if (e.y <= 0.45 || e.t > 0.7) { e.y = Math.max(e.y, 0.45); e.state = 'recover'; e.t = 0; e.vx *= 0.3; e.vz *= 0.3; e.vy = 0; e.cd = d.cooldown * rr(0.8, 1.3); }
  }
}

function dasherAI(e, dt, dxh) {
  const d = e.def, h = G.hero;
  if (e.state === 'approach') {
    const side = dxh > 0 ? -1 : 1;
    walkTo(e, h.x + side * 4.6, h.z, d.speed, dt);
    e.facing = sign(dxh);
    const ok = Math.abs(h.z - e.z) < 0.4 && Math.abs(dxh) > 2.5 && Math.abs(dxh) < 6.5;
    if (ok && e.cd <= 0 && h.state !== 'dead' && takeToken(e)) { e.state = 'windup'; e.t = 0; e.vx = e.vz = 0; e.atkPose = 'thrust'; emit('telegraph', { id: e.id }); }
  } else if (e.state === 'windup') {
    e.anim = 'crouch';
    if (e.t >= d.windup) { e.state = 'dash'; e.t = 0; e.hitDone = false; e.vx = e.facing * d.dashSpeed; emit('enemyDash', { x: e.x, z: e.z }); }
  } else if (e.state === 'dash') {
    e.anim = 'dash';
    e.x += e.vx * dt;
    if (G.lock) e.x = clamp(e.x, G.lock.l + 0.5, G.lock.r - 0.5);
    if (!e.hitDone && Math.abs(h.x - e.x) < 0.9 && Math.abs(h.z - e.z) < CFG.depthTolerance && h.y < 1.6) { e.hitDone = true; damageHero(d.dmg, e.x - e.facing); }
    if (e.t >= d.dashDist / d.dashSpeed) { e.state = 'recover'; e.t = 0; e.vx = 0; releaseToken(e); e.cd = d.cooldown * rr(0.8, 1.2); }
  } else if (e.state === 'recover') {
    e.anim = 'idle';
    if (e.t > 0.65) { e.state = 'approach'; e.t = 0; }
  }
}

function separateEnemies(dt) {
  const list = G.enemies;
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (a.state === 'dead' || !a.entered) continue;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      if (b.state === 'dead' || !b.entered) continue;
      const dx = b.x - a.x, dz = (b.z - a.z) * 1.6;
      const d = Math.hypot(dx, dz), min = a.radius + b.radius + 0.25;
      if (d > 0.001 && d < min) {
        const push = ((min - d) / d) * 0.5 * Math.min(1, dt * 12);
        const ma = a.isBoss ? 0.1 : 1, mb = b.isBoss ? 0.1 : 1;
        a.x -= dx * push * ma; a.z -= (dz / 1.6) * push * ma;
        b.x += dx * push * mb; b.z += (dz / 1.6) * push * mb;
      }
    }
  }
}

// ------------------------------------------------------------------ bosses
function spawnBoss(id) {
  const def = BOSSES[id];
  const lock = G.lock;
  const b = {
    kind: 'enemy', isBoss: true, type: id, def, id: G.nextId++, x: lock.r - 3, y: 9, z: -1.0, vx: 0, vy: 0, vz: 0,
    facing: -1, scale: def.h / 1.9, radius: 1.05, h: def.h, hp: def.hp, maxHp: def.hp, state: 'intro', t: 0, cd: 1.2,
    entered: true, token: false, flash: 0, hpShow: 0, invuln: 0, poiseDmg: 0, phase2: false,
    move: null, combo: 0, lastMove: null, summonCd: 6, targets: null, beamZ: 0,
    anim: 'jump', animP: 0, runPhase: 0, moveAmt: 0, seed: 1.7, hitFrac: 0.5, atkPose: 'slashDown',
  };
  G.boss = b;
  G.enemies.push(b);
  G.phase = 'bossIntro'; G.phaseT = 0;
  emit('bossIntro', { id, name: def.name, title: def.title });
}

function pickMove(b) {
  const def = b.def;
  const minions = G.enemies.filter((e) => !e.isBoss && e.state !== 'dead').length;
  const options = def.moves.filter(([m]) => m !== b.lastMove && !(m === 'summon' && (minions >= 2 || b.summonCd > 0)));
  let total = 0;
  for (const [, w] of options) total += w;
  let r = rand() * total;
  for (const [m, w] of options) { r -= w; if (r <= 0) return m; }
  return options[0][0];
}

function updateBoss(b, dt) {
  const def = b.def, h = G.hero;
  const speedUp = b.phase2 ? 0.78 : 1; // shorter wind-ups in phase 2
  b.summonCd -= dt;
  b.animP = b.t;
  const dxh = h.x - b.x;
  if (!b.phase2 && b.hp < def.hp * 0.5) { b.phase2 = true; emit('bossPhase2', { name: def.name }); }

  switch (b.state) {
    case 'intro':
      b.anim = 'jump';
      b.vy -= CFG.gravity * 0.6 * dt; b.y = Math.max(0, b.y + b.vy * dt);
      if (b.y <= 0 && b.t > 0.2) {
        if (!b.landed) { b.landed = true; emit('bossLand', { x: b.x, z: b.z }); }
        b.anim = 'raise';
        if (b.t > 2.4) { b.state = 'idle'; b.t = 0; b.cd = 0.6; G.phase = 'play'; emit('bossFight', {}); }
      }
      return;
    case 'dead':
      b.anim = 'dead';
      physics(b, dt, 6);
      return;
    case 'stagger':
      b.anim = 'stagger';
      if (b.y > 0 || b.vy > 0) physics(b, dt, 0);
      if (b.t >= 1.7) { b.state = 'idle'; b.t = 0; b.cd = 0.3; }
      return;
    case 'idle': {
      b.facing = sign(dxh);
      // drift toward a comfortable distance
      const want = 4.2;
      const tx = h.x - sign(dxh) * want;
      walkTo(b, tx, h.z, def.speed * 0.7, dt);
      if (b.cd <= 0 && h.state !== 'dead') {
        b.move = pickMove(b); b.lastMove = b.move; b.state = b.move; b.t = 0; b.combo = 0; b.hitDone = false;
        if (b.move === 'combo') b.state = 'comboApproach';
      }
      return;
    }
    case 'comboApproach': {
      b.facing = sign(dxh);
      walkTo(b, h.x - sign(dxh) * (def.reach * 0.75), h.z, def.speed * 1.2, dt);
      if ((Math.abs(dxh) < def.reach * 0.95 && Math.abs(h.z - b.z) < 0.5) || b.t > 2.6) { b.state = 'comboWind'; b.t = 0; emit('telegraph', { id: b.id, boss: true }); }
      return;
    }
    case 'comboWind': {
      b.atkPose = ['slashDown', 'slashUp', 'spin'][b.combo % 3];
      b.anim = 'windup'; b.animP = b.t / (0.55 * speedUp);
      if (b.combo === 0) b.facing = sign(dxh);
      if (b.t >= 0.55 * speedUp) { b.state = 'comboHit'; b.t = 0; b.hitDone = false; b.vx = b.facing * 6; emit('enemySwing', { type: b.type, boss: true }); }
      return;
    }
    case 'comboHit': {
      b.anim = b.atkPose; b.hitFrac = 0.2; b.animP = 0.2 + b.t / 0.45 * 0.8;
      b.x += b.vx * dt; b.vx = approach(b.vx, 0, 30 * dt); clampBody(b);
      if (!b.hitDone && b.t >= 0.05) {
        b.hitDone = true;
        if (heroInSwing(b, def.reach, 0.85, 3.2)) damageHero(def.dmg, b.x, { knockdown: b.combo === 2, kb: 6 });
      }
      if (b.t >= 0.45) {
        b.combo++;
        if (b.combo < 3) { b.state = 'comboWind'; b.t = 0.55 * speedUp * 0.45; }
        else endMove(b, 1.0);
      }
      return;
    }
    case 'leap': {
      // crouch, jump at the hero, land with a shockwave you have to jump over
      b.anim = 'crouch';
      if (b.t >= 0.6 * speedUp) {
        b.state = 'leapAir'; b.t = 0;
        const tx = clamp(h.x, G.lock.l + 1.5, G.lock.r - 1.5), tz = h.z;
        b.vy = 14; const air = (2 * b.vy) / CFG.gravity;
        b.vx = (tx - b.x) / air; b.vz = (tz - b.z) / air; b.leapTo = [tx, tz];
        b.facing = sign(tx - b.x) || b.facing;
        emit('bossLeap', { x: tx, z: tz });
      }
      return;
    }
    case 'leapAir': {
      b.anim = 'jump';
      b.vy -= CFG.gravity * dt; b.y += b.vy * dt; b.x += b.vx * dt; b.z += b.vz * dt;
      clampBody(b);
      if (b.y <= 0 && b.vy < 0) {
        b.y = 0; b.vy = 0; b.vx = 0; b.vz = 0;
        G.hazards.push({ kind: 'ring', x: b.x, z: b.z, r: 0.6, maxR: 8.5, speed: 8.5, dmg: Math.round(def.dmg * 0.85), hit: false, color: def.color, t: 0 });
        if (Math.hypot(h.x - b.x, (h.z - b.z) * 1.4) < 1.8 && h.y < 1) damageHero(def.dmg * 1.2, b.x, { knockdown: true, kb: 7 });
        emit('bossSlam', { x: b.x, z: b.z });
        b.state = 'leapLand'; b.t = 0;
      }
      return;
    }
    case 'leapLand':
      b.anim = 'smash'; b.hitFrac = 0.1; b.animP = 0.5 + b.t;
      if (b.t > 0.5) endMove(b, 1.1);
      return;
    case 'charge': {
      if (!b.chargeDir) {
        b.anim = 'crouch'; b.facing = sign(dxh);
        b.z = approach(b.z, h.z, 2.5 * dt);
        if (b.t >= 0.7 * speedUp) { b.chargeDir = b.facing; b.t = 0; b.hitDone = false; emit('enemyDash', { x: b.x, z: b.z, boss: true }); }
        return;
      }
      b.anim = 'dash';
      b.x += b.chargeDir * 15 * dt;
      clampBody(b);
      if (!b.hitDone && Math.abs(h.x - b.x) < 1.3 && Math.abs(h.z - b.z) < 0.85 && h.y < 2.5) { b.hitDone = true; damageHero(def.dmg, b.x - b.chargeDir, { knockdown: true, kb: 7 }); }
      const atEdge = b.x <= G.lock.l + 0.6 || b.x >= G.lock.r - 0.6;
      if (atEdge || b.t > 1.6) { b.chargeDir = 0; emit('bossSlam', { x: b.x, z: b.z, small: true }); endMove(b, 1.0); }
      return;
    }
    case 'beam': {
      // telegraphed lane attack: a line across the arena, then the beam fires along it
      b.anim = 'cast'; b.facing = sign(dxh);
      if (!b.hitDone) {
        b.hitDone = true;
        const lanes = [clamp(h.z, CFG.band.zMin + 0.2, CFG.band.zMax - 0.2)];
        if (b.phase2) lanes.push(clamp(lanes[0] + (lanes[0] > -1 ? -2.2 : 2.2), CFG.band.zMin + 0.2, CFG.band.zMax - 0.2));
        for (const z of lanes) G.hazards.push({ kind: 'beam', z, x0: G.lock.l, x1: G.lock.r, warn: 1.05 * speedUp, fire: 0.5, t: 0, dmg: def.dmg, hit: false, color: def.color, y: 1.2 });
        emit('beamCharge', { boss: b.type });
      }
      if (b.t > 1.05 * speedUp + 0.6) endMove(b, 0.8);
      return;
    }
    case 'volley': {
      b.anim = 'cast'; b.facing = sign(dxh);
      const shots = b.phase2 ? 7 : 5;
      if (b.t >= 0.65 * speedUp && !b.hitDone) {
        b.hitDone = true;
        const kind = b.type === 'brassColossus' ? 'rivet' : b.type === 'omega' ? 'plasma' : 'arrow';
        for (let i = 0; i < shots; i++) {
          const z = clamp(b.z + (i - (shots - 1) / 2) * 0.95, CFG.band.zMin, CFG.band.zMax);
          G.projectiles.push({ owner: 'enemy', kind, x: b.x + b.facing * 1.4, y: 1.2, z, vx: b.facing * (8 + (i % 2) * 1.2), vz: 0, vy: 0,
            dmg: Math.round(def.dmg * 0.7), life: 3, facing: b.facing, radius: 0.4, color: def.color });
        }
        emit('shoot', { kind, x: b.x, z: b.z, boss: true });
      }
      if (b.t > 1.2) endMove(b, 0.9);
      return;
    }
    case 'rain': {
      b.anim = 'raise';
      if (!b.hitDone) {
        b.hitDone = true;
        const n = b.phase2 ? 7 : 5;
        for (let i = 0; i < n; i++) {
          const x = i === 0 ? h.x : clamp(h.x + rr(-4, 4), G.lock.l + 1, G.lock.r - 1);
          const z = i === 0 ? h.z : clamp(h.z + rr(-2.2, 2.2), CFG.band.zMin, CFG.band.zMax);
          G.hazards.push({ kind: 'marker', x, z, r: 1.15, warn: 1.1 + i * 0.12, t: 0, dmg: Math.round(def.dmg * 0.8), done: false, color: def.color });
        }
        emit('beamCharge', { boss: b.type, rain: true });
      }
      if (b.t > 1.6) endMove(b, 0.8);
      return;
    }
    case 'summon': {
      b.anim = 'raise';
      if (b.t >= 0.6 && !b.hitDone) {
        b.hitDone = true;
        const list = b.phase2 ? def.summon2 : def.summon;
        let side = -1;
        for (const [type, n] of list) for (let i = 0; i < n; i++) { spawnEnemy(type, side); side = -side; }
        b.summonCd = 14;
        emit('summon', {});
      }
      if (b.t > 1.1) endMove(b, 1.0);
      return;
    }
    default:
      endMove(b, 0.5);
  }
}

function endMove(b, rest) {
  b.state = 'idle'; b.t = 0; b.cd = rest * (b.phase2 ? 0.7 : 1) * rr(0.8, 1.2); b.move = null; b.chargeDir = 0;
  b.anim = 'idle';
}

// ------------------------------------------------------------------ projectiles and hazards
function updateProjectiles(dt) {
  const h = G.hero;
  for (const p of G.projectiles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.owner === 'enemy') {
      if (Math.abs(p.x - h.x) < 0.5 && Math.abs(p.z - h.z) < 0.45 && p.y > h.y + 0.05 && p.y < h.y + 1.9) {
        if (damageHero(p.dmg, p.x - p.vx)) p.life = 0;
        else if (h.state !== 'dash' && h.invuln <= 0) p.life = 0;
      }
    } else {
      for (const e of G.enemies) {
        if (e.state === 'dead' || !e.entered || p.hitSet.has(e.id)) continue;
        if (Math.abs(e.x - p.x) < p.radius + e.radius && Math.abs(e.z - p.z) < 0.9 && e.y < p.y + 1 && e.y + e.h > p.y - 1) {
          p.hitSet.add(e.id);
          damageEnemy(e, p.dmg, p.facing * 4, 3, false);
        }
      }
      for (const c of G.crates) if (c.hp > 0 && Math.abs(c.x - p.x) < 0.8 && Math.abs(c.z - p.z) < 0.9) hitCrate(c, p.hitSet);
    }
    if (G.lock && (p.x < G.lock.l - 3 || p.x > G.lock.r + 3)) p.life = 0;
  }
  G.projectiles = G.projectiles.filter((p) => p.life > 0);
}

function updateHazards(dt) {
  const h = G.hero;
  for (const z of G.hazards) {
    z.t += dt;
    if (z.kind === 'ring') {
      z.r += z.speed * dt;
      const d = Math.hypot(h.x - z.x, (h.z - z.z) * 1.25);
      if (!z.hit && Math.abs(d - z.r) < 0.5 && h.y < 0.55) { z.hit = true; damageHero(z.dmg, z.x, { kb: 5 }); }
      if (z.r >= z.maxR) z.done = true;
    } else if (z.kind === 'beam') {
      if (z.t >= z.warn && z.t < z.warn + z.fire) {
        if (!z.firedEmit) { z.firedEmit = true; emit('beamFire', { z: z.z }); }
        if (!z.hit && Math.abs(h.z - z.z) < 0.55 && h.y < 2.4 && h.x > z.x0 && h.x < z.x1) { z.hit = true; damageHero(z.dmg, h.x - h.facing, { kb: 4 }); }
      }
      if (z.t >= z.warn + z.fire) z.done = true;
    } else if (z.kind === 'marker') {
      if (!z.exploded && z.t >= z.warn) {
        z.exploded = true;
        if (Math.hypot(h.x - z.x, (h.z - z.z) * 1.3) < z.r + h.radius * 0.5 && h.y < 1.5) damageHero(z.dmg, z.x, { kb: 5 });
        emit('explode', { x: z.x, z: z.z, color: z.color });
      }
      if (z.t >= z.warn + 0.35) z.done = true;
    }
  }
  G.hazards = G.hazards.filter((z) => !z.done);
}

function updatePickups(dt) {
  const h = G.hero;
  for (const p of G.pickups) {
    p.t += dt;
    p.warned = Math.max(0, p.warned - dt);
    if (p.vy !== 0 || p.y > 0) {
      p.vy -= CFG.gravity * 0.7 * dt; p.y += p.vy * dt;
      if (p.y <= 0) { p.y = 0; p.vy = 0; }
    }
    if (p.taken || h.state === 'dead') continue;
    const near = Math.abs(p.x - h.x) < 1.1 && Math.abs(p.z - h.z) < 1.0 && h.y < 1.4 && p.vy <= 0.5;
    if (!near) continue;
    if (p.kind === 'weapon') {
      const cur = WEAPONS[h.weapon], next = WEAPONS[p.weaponId];
      if (next.tier < cur.tier) { if (p.warned === 0) emit('weaponWorse', { id: p.weaponId }); p.warned = 3; continue; }
      h.weapon = p.weaponId; p.taken = true;
      G.score += SCORE.weapon; G.levelScore += SCORE.weapon;
      emit('weapon', { id: p.weaponId, x: p.x, z: p.z });
      continue;
    }
    const P = CFG.pickups[p.kind];
    if ((p.kind === 'health' || p.kind === 'feast') && h.hp >= h.maxHp) { // leave it for later
      if (p.warned === 0) emit('healthFull', { kind: p.kind });
      p.warned = 3;
      continue;
    }
    p.taken = true;
    if (P.heal) h.hp = Math.min(h.maxHp, h.hp + P.heal);
    if (P.shield) h.shield = Math.min(CFG.hero.maxShield, h.shield + P.shield);
    if (P.time) h.furyT = P.time;
    if (P.lives) h.lives += P.lives;
    G.score += SCORE.pickup; G.levelScore += SCORE.pickup;
    emit('pickup', { kind: p.kind, label: P.label, x: p.x, z: p.z, color: P.color });
  }
  G.pickups = G.pickups.filter((p) => !p.taken);
  if (G.shard && !G.shard.taken) {
    G.shard.t += dt;
    if (Math.abs(G.shard.x - h.x) < 1.1 && Math.abs(G.shard.z - h.z) < 1.0 && h.state !== 'dead') {
      G.shard.taken = true;
      finishLevel();
    }
  }
}

// ------------------------------------------------------------------ encounters
function updateZones(dt) {
  const L = G.level, h = G.hero;
  if (!G.lock && G.zoneIdx < L.zones.length && G.phase === 'play') {
    const z = L.zones[G.zoneIdx];
    if (h.x >= z.x - 4.5) {
      const W = z.boss ? CFG.bossLockHalfWidth : CFG.lockHalfWidth;
      G.lock = { l: z.x - W, r: z.x + W, boss: !!z.boss };
      G.waveIdx = 0; G.spawnQ = [];
      if (z.boss) spawnBoss(z.boss);
      else { queueWave(z.waves[0]); emit('zoneStart', { index: G.zoneIdx }); }
    }
  }
  if (!G.lock) return;
  // spawn queued enemies one by one
  if (G.spawnQ.length) {
    G.spawnQ[0].delay -= dt;
    if (G.spawnQ[0].delay <= 0) { const s = G.spawnQ.shift(); spawnEnemy(s.type, s.side); }
  }
  const z = L.zones[G.zoneIdx];
  if (z.boss) return;
  const alive = G.enemies.filter((e) => e.state !== 'dead').length;
  if (G.spawnQ.length === 0) {
    const last = G.waveIdx >= z.waves.length - 1;
    if (!last && alive <= 1) { G.waveIdx++; queueWave(z.waves[G.waveIdx]); }
    else if (last && alive === 0) {
      G.lock = null; G.zoneIdx++;
      emit('zoneClear', { index: G.zoneIdx - 1, last: G.zoneIdx >= L.zones.length });
    }
  }
}

function queueWave(types) {
  let side = rand() < 0.5 ? -1 : 1;
  types.forEach((type, i) => { G.spawnQ.push({ type, side, delay: i === 0 ? 0.3 : rr(0.35, 0.8) }); side = -side; });
}

function updatePhase(dt) {
  if (G.phase === 'bossDown') {
    // slow motion is handled by main.js (reads G.phase); after a beat the shard appears
    if (G.phaseT > 1.6 && !G.shard) {
      const b = G.boss;
      G.shard = { x: clamp(b.x, G.lock.l + 2, G.lock.r - 2), y: 1.3, z: clamp(b.z, CFG.band.zMin + 0.5, CFG.band.zMax - 0.5), t: 0, taken: false };
      for (const e of G.enemies) if (!e.isBoss && e.state !== 'dead') killEnemy(e, 3);
      G.hazards = []; G.projectiles = G.projectiles.filter((p) => p.owner === 'hero');
      emit('shard', { x: G.shard.x, z: G.shard.z });
    }
  }
}

function finishLevel() {
  const h = G.hero;
  h.state = 'victory'; h.t = 0;
  const timeBonus = Math.max(0, Math.round((SCORE.timePar - G.time) * SCORE.perSecondUnderPar));
  const noDeath = G.deaths === 0 ? 1000 : 0;
  const bonus = SCORE.levelBase + timeBonus + noDeath;
  G.score += bonus; G.levelScore += bonus;
  const grade = G.deaths === 0 && G.damageTaken < 60 ? 'S' : G.deaths === 0 ? 'A' : G.deaths === 1 ? 'B' : 'C';
  G.results = { time: G.time, kills: G.kills, maxCombo: G.maxCombo, damageTaken: G.damageTaken, deaths: G.deaths, bonus, timeBonus, noDeath, grade, levelScore: G.levelScore, score: G.score };
  G.phase = 'clear'; G.phaseT = 0;
  emit('levelClear', G.results);
}

// ------------------------------------------------------------------ debug helpers for tests
export const debug = {
  /** Teleport the hero just before zone n (clearing earlier zones). */
  warpToZone(n) {
    const L = G.level;
    for (const e of G.enemies) if (!e.isBoss) e.remove = true;
    G.enemies = G.enemies.filter((e) => !e.remove);
    G.lock = null; G.spawnQ = []; G.tokens = 0;
    G.zoneIdx = Math.min(n, L.zones.length - 1);
    G.hero.x = L.zones[G.zoneIdx].x - 7;
  },
  killAll() { for (const e of G.enemies) if (e.state !== 'dead') { e.hp = 1; damageEnemy(e, 999, 3, 0, false); } },
  setWeapon(id) { G.hero.weapon = id; },
  heal() { G.hero.hp = G.hero.maxHp; },
};

// Rules: hero, enemies, waves, pickups, hazards. No three.js and no DOM in here, so node can play
// whole levels for balance tests. Everything the screen needs to react to is pushed to `events`.
import { CLASSES, DIVE } from './moves.js';
import { ERAS, PICKUPS } from './eras.js';

export const CFG = {
  zMin: -3.7, zMax: 2.9, half: 9, bossHalf: 9.5,
  hero: { hp: 100, shieldMax: 60, speed: 6.0, speedZ: 4.5, accel: 52, jump: 9.2, gravity: 25, dashSpeed: 14, dashTime: 0.27, dashIFrames: 0.23, dashCool: 0.32, buffer: 0.22, hurtIFrames: 0.55, riseIFrames: 1.1, lives: 3, critMul: 1.5 },
  fury: { time: 12, mul: 1.6 }, heart: 30, shield: 50, special: { cost: 100, perHit: 3.4, radius: 5.2, dmg: 5 }, combo: 2.6,
  first: 17, gap: 25, bossGap: 28,
  diff: { story: { hurt: 0.6, hp: 0.9, melee: 1, cd: 1.3 }, normal: { hurt: 1.15, hp: 1.3, melee: 2, cd: 0.8 }, hard: { hurt: 1.6, hp: 1.5, melee: 3, cd: 0.55 } },
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), sgn = (v) => (v < 0 ? -1 : 1), hyp = Math.hypot;
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let UID = 1;

export class Game {
  constructor(eraIdx = 0, o = {}) {
    this.eraIdx = eraIdx; this.era = ERAS[eraIdx]; this.diffId = o.difficulty ?? 'normal'; this.diff = CFG.diff[this.diffId]; this.rnd = rng(o.seed ?? 7);
    this.time = 0; this.freeze = 0; this.slow = 0; this.events = []; this.enemies = []; this.shots = []; this.hazards = []; this.pickups = []; this.props = [];
    this.state = 'play'; this.lock = null; this.boss = null; this.wave = 0; this.waveWait = 0; this.stateT = 0;
    this.enc = this.era.waves.map((w, i) => ({ x: CFG.first + i * CFG.gap, waves: w })); const lx = this.enc.at(-1).x;
    this.bossX = lx + CFG.bossGap; this.length = this.bossX + 14; this.next = o.from ?? 0;
    this.stats = { kills: 0, taken: 0, best: 0, perfect: 0, deaths: o.deaths ?? 0, time: o.time ?? 0 }; this.score = o.score ?? 0;
    const x = this.next === 0 ? 0 : (this.next < this.enc.length ? this.enc[this.next].x : this.bossX) - 13, H = CFG.hero;
    const owned = o.weapons ?? [0, ...(this.next > 0 ? [1] : []), ...(this.next > 2 ? [2] : []), ...(this.next > 4 ? [3] : [])];
    this.hero = { x, y: 0, z: 0, vx: 0, vy: 0, vz: 0, face: 1, hp: H.hp, maxHp: H.hp, shield: o.from ? 25 : 0, fury: 0, lives: o.lives ?? H.lives, weapons: [...owned], cur: owned.at(-1), state: 'free', t: 0, mv: null, idx: 0, chainT: 0, inv: 0, dashCd: 0, special: o.special ?? 0, crit: 0, combo: 0, comboT: 0, airHits: 0, moving: 0, hitIds: new Set() };
    this.buf = { light: 0, heavy: 0, jump: 0, dash: 0, special: 0 };
    this._props();
  }
  get weapon() { return this.era.weapons[this.hero.cur]; }
  get cls() { return CLASSES[this.weapon.cls]; }
  get alive() { return this.enemies.filter((e) => e.state !== 'dead'); }
  get bounds() { return this.lock ?? [Math.max(-4, (this.next === 0 ? 0 : (this.enc[this.next - 1]?.x ?? this.bossX) - 10) - 4), this.length]; }
  emit(type, o = {}) { this.events.push({ type, ...o }); }
  power() { return this.weapon.power * (this.hero.fury > 0 ? CFG.fury.mul : 1); }

  _props() {
    const loot = ['heart', 'shield', 'heart', 'fury', 'feast', 'shield'];
    this.enc.forEach((e, i) => {
      if (i < this.next) return;
      const px = e.x + 11.5; this.props.push({ id: UID++, x: px, z: -2.7 + this.rnd() * 1.2, hp: 1, kind: i % 2, loot: loot[i % loot.length], hit: 0 });
      this.props.push({ id: UID++, x: px + 1.6 + this.rnd(), z: 0.8 + this.rnd() * 1.4, hp: 1, kind: (i + 1) % 2, loot: i === 4 ? 'fury' : i === 2 ? 'life' : null, hit: 0 });
    });
    if (this.next === 0) this.props.push({ id: UID++, x: 6.5, z: 1.4, hp: 1, kind: 0, loot: null, hit: 0 });
  }

  // ------------------------------------------------------------------ main step
  /** input: { mx, mz, light, heavy, jump, dash, special, swap } with presses as booleans for this frame. */
  update(dt, input) {
    this.stateT += dt;
    for (const k in this.buf) { if (input[k]) this.buf[k] = CFG.hero.buffer; else this.buf[k] = Math.max(0, this.buf[k] - (this.freeze > 0 ? 0 : dt)); }
    if (this.freeze > 0) { this.freeze -= dt; return; }
    const n = Math.max(1, Math.ceil(dt * 60)); for (let i = 0; i < n; i++) this._step(dt / n, input, i === 0);
  }
  _step(dt, input, first) {
    this.time += dt; if (this.state === 'play') this.stats.time += dt;
    const h = this.hero; if (this.slow > 0) this.slow -= dt;
    const edt = this.slow > 0 ? dt * 0.25 : dt;
    if (first && input.swap && h.weapons.length > 1 && (h.state === 'free' || h.state === 'air')) { const i = h.weapons.indexOf(h.cur); h.cur = h.weapons[(i + 1) % h.weapons.length]; this.emit('swap', { weapon: h.cur }); }
    this._hero(dt, input);
    for (const e of this.enemies) this._enemy(e, edt);
    this._separate(dt);
    this.enemies = this.enemies.filter((e) => !(e.state === 'dead' && e.t > (e.boss ? 3 : 1.5)));
    this._shots(edt); this._hazards(edt); this._pickups(dt); this._flow(dt);
    if (h.comboT > 0 && (h.comboT -= dt) <= 0) h.combo = 0;
  }

  // ------------------------------------------------------------------ level flow
  _flow(dt) {
    const h = this.hero; if (this.state !== 'play') return;
    if (!this.lock) {
      if (this.next < this.enc.length) { const e = this.enc[this.next]; if (h.x > e.x - 5.5) { this.lock = [e.x - CFG.half, e.x + CFG.half]; this.wave = 0; this.emit('lock', { n: this.next }); this._wave(e.waves[0]); } }
      else if (!this.boss && h.x > this.bossX - 6) { this.lock = [this.bossX - CFG.bossHalf, this.bossX + CFG.bossHalf]; this.boss = this._spawn(this.era.boss.id, this.bossX + 4.5, 0, true); this.emit('boss', { boss: this.boss }); }
      return;
    }
    const alive = this.alive.length;
    if (this.boss) { if (this.boss.state === 'dead' && this.boss.t > 2.2) { this.state = 'won'; this.stateT = 0; h.state = 'win'; h.t = 0; h.vx = h.vz = 0; h.fury = 0; for (const e of this.alive) this._kill(e, 1); this.emit('won'); } return; }
    const e = this.enc[this.next];
    if (this.wave < e.waves.length - 1 && alive <= (this.next > 1 ? 1 : 0)) { this.waveWait += dt; if (this.waveWait > 0.7) { this.waveWait = 0; this._wave(e.waves[++this.wave]); this.emit('wave', { n: this.wave }); } return; }
    if (alive === 0) {
      const w = { 0: 1, 2: 2, 4: 3 }[this.next], mid = (this.lock[0] + this.lock[1]) / 2, px = clamp(h.x + 2.4 * h.face, mid - 7, mid + 7);
      if (w !== undefined && !h.weapons.includes(w)) this._drop('weapon', px, clamp(h.z, -2.6, 1.8), w);
      if (h.hp < 60) this._drop('heart', px - 1.6 * h.face, clamp(h.z + 1.2, CFG.zMin + 0.6, CFG.zMax - 0.6)); else if (this.next % 2) this._drop('shield', px - 1.6 * h.face, clamp(h.z + 1.2, CFG.zMin + 0.6, CFG.zMax - 0.6));
      this.lock = null; this.next++; this.emit('clear', { n: this.next, boss: this.next === this.enc.length });
    }
  }
  _wave(str) {
    const h = this.hero, L = str.split(' ');
    L.forEach((t, i) => { const s = (i % 2 ? -1 : 1), d = 4.6 + this.rnd() * 1.6 + Math.floor(i / 2) * 1.2; let x = h.x + s * d; if (x > this.lock[1] - 0.6 || x < this.lock[0] + 0.6) x = h.x - s * d; this._spawn(t, clamp(x, this.lock[0] + 0.6, this.lock[1] - 0.6), clamp(h.z + (this.rnd() * 4.4 - 2.2), CFG.zMin + 0.4, CFG.zMax - 0.4), false, i * 0.16); });
  }
  _spawn(type, x, z, boss = false, delay = 0) {
    const d = boss ? this.era.boss : this.era.enemies[type], hp = d.hp * (boss ? Math.min(1.15, this.diff.hp) : this.diff.hp);
    const e = { id: UID++, type, d, boss, x, z, y: d.fly ?? 0, vx: 0, vy: 0, vz: 0, face: x > this.hero.x ? -1 : 1, hp, maxHp: hp, poise: d.poise ?? 0, state: 'spawn', t: -delay, dur: boss ? 1.6 : 0.75, cd: 0.5 + this.rnd() * 1.3 + delay, mv: null, token: false, slot: this.rnd() * 6.28, phase: 0, used: new Set(), q: [], guard: 0, moving: 0, evadeCd: 1, hurtAlt: 0, side: this.rnd() < 0.5 ? -1 : 1, r: 0.42 * (d.scale ?? 1) };
    this.enemies.push(e); this.emit('spawn', { e }); return e;
  }

  // ------------------------------------------------------------------ hero
  _hero(dt, input) {
    const h = this.hero, H = CFG.hero, B = this.buf; h.t += dt;
    h.inv = Math.max(0, h.inv - dt); h.dashCd = Math.max(0, h.dashCd - dt); h.chainT = Math.max(0, h.chainT - dt); h.crit = Math.max(0, h.crit - dt);
    if (h.fury > 0 && (h.fury -= dt) <= 0) { h.fury = 0; this.emit('furyEnd'); }
    let mx = clamp(input.mx ?? 0, -1, 1), mz = clamp(input.mz ?? 0, -1, 1); const l = hyp(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    const take = (k) => { if (B[k] > 0) { B[k] = 0; return true; } return false; };
    const go = (s, o) => { h.state = s; h.t = 0; Object.assign(h, o); };
    let tx = 0, tz = 0, ac = H.accel;
    switch (h.state) {
      case 'free':
        tx = mx * H.speed; tz = mz * H.speedZ; if (Math.abs(mx) > 0.15) h.face = sgn(mx);
        if (h.special >= CFG.special.cost && take('special')) { this._special(); break; }
        if (h.dashCd <= 0 && take('dash')) { this._dash(mx, mz); break; }
        if (take('jump')) { go('air', { vy: H.jump, airHits: 0 }); this.emit('jump'); break; }
        if (take('heavy')) { this._attack(h.idx >= 2 && h.chainT > 0 ? 'ender' : 'heavy', mx); break; }
        if (take('light')) { this._attack('light', mx); break; }
        break;
      case 'attack': {
        const mv = h.mv, T = mv.wind + mv.hit, tot = T + mv.rec;
        if (h.t < T) { const near = h.aim; let s = mv.step; if (near) { const gap = Math.abs(near.x - h.x) - near.r - 0.55; s = clamp(gap / Math.max(0.06, T - h.t), 0, mv.step + 3); tz = clamp((near.z - h.z) * 9, -5.5, 5.5); } tx = h.face * s; ac = 140; }
        if (mv.dmg && h.t >= mv.wind && h.t < T + 0.02) this._heroHits(mv);
        if (h.t >= mv.wind && !h.fx) { h.fx = 1; this.emit('swing', { mv, kind: h.kind }); this._perk(mv); if (mv.quake) this._quake(mv); }
        if (h.dashCd <= 0 && (h.t < mv.wind || h.t > T) && B.dash > 0) { B.dash = 0; this._dash(mx, mz); break; }
        if (h.t > T + mv.chain * 0.4) {
          if (h.special >= CFG.special.cost && take('special')) { this._special(); break; }
          if (mv.launch && h.landed && take('jump')) { go('air', { vy: 9.6, airHits: 0 }); this.emit('jump'); break; }
        }
        if (h.t > T + mv.chain) {
          if (h.kind === 'light' && h.idx >= 2 && take('heavy')) { this._attack('ender', mx); break; }
          if (h.kind === 'light' && take('heavy')) { this._attack('heavy', mx); break; }
          if (take('light')) { this._attack('light', mx); break; }
          if (h.t > T + mv.chain + 0.05 && take('jump')) { go('air', { vy: H.jump, airHits: 0 }); this.emit('jump'); break; }
        }
        if (h.t > T + mv.rec * 0.55 && (Math.abs(mx) + Math.abs(mz) > 0.3)) go('free', {}); else if (h.t >= tot) go('free', {});
        break;
      }
      case 'air': case 'airAttack':
        tx = mx * H.speed * 0.95; tz = mz * H.speedZ * 0.9; ac = 30; h.vy -= H.gravity * dt * (h.state === 'airAttack' && h.t < 0.24 ? 0.25 : 1); h.y += h.vy * dt; if (Math.abs(mx) > 0.15 && h.state === 'air') h.face = sgn(mx);
        if (h.state === 'airAttack') { const mv = h.mv; if (h.t >= mv.wind && h.t < mv.wind + mv.hit) this._heroHits(mv, 1); if (h.t >= mv.wind && !h.fx) { h.fx = 1; this.emit('swing', { mv, kind: 'air' }); } if (h.t > mv.wind + mv.hit + mv.rec) h.state = 'air'; }
        else if (h.y > 0.5 && take('heavy')) { go('dive', { vy: -6 }); this.emit('dive'); break; }
        else if (h.airHits < 3 && take('light')) { const mv = this.cls.air; h.airHits++; h.mv = mv; h.hitIds.clear(); h.fx = 0; h.vy = Math.max(h.vy, 1.6); this._aim(mv, mx); go('airAttack', { landed: 0 }); break; }
        else if (h.dashCd <= 0 && take('dash')) { this._dash(mx, mz); h.vy = 0; break; }
        if (h.y <= 0 && h.vy <= 0) { h.y = 0; h.vy = 0; go('free', { landT: 0.16 }); this.emit('land', { x: h.x, z: h.z }); }
        break;
      case 'dive':
        h.vy = Math.max(-22, h.vy - 120 * dt); if (h.t > 0.12) h.y += h.vy * dt; tx = h.face * 3;
        if (h.y <= 0) { h.y = 0; h.vy = 0; h.mv = { wind: 0, hit: 0.05, rec: 0.3, chain: 0.1, step: 0, anim: 'slam' }; h.kind = 'dive'; h.aim = null; h.fx = 1; h.hitIds.clear(); go('attack', {}); this.emit('quake', { x: h.x, z: h.z, r: DIVE.radius }); for (const e of this.alive) if (hyp(e.x - h.x, e.z - h.z) < DIVE.radius + e.r && e.y < 1.6) this.hitEnemy(e, { dmg: DIVE.dmg * this.power(), push: 5, dir: sgn(e.x - h.x), knock: 1, poise: DIVE.poise, heavy: 1, stun: 0.5 }); this._breakProps(h.x, h.z, DIVE.radius, DIVE.radius); }
        break;
      case 'dash': { const k = h.t / H.dashTime; tx = h.dx * H.dashSpeed * (1 - k * 0.45); tz = h.dz * H.dashSpeed * 0.72 * (1 - k * 0.45); ac = 400; if (h.y > 0) h.y = Math.max(0, h.y - 5 * dt); if (h.t > H.dashTime * 0.55 && B.light > 0) { B.light = 0; this._attack('light', mx); h.mv = { ...h.mv, step: h.mv.step + 5 }; break; } if (k >= 1) { if (h.y > 0) go('air', { vy: 0 }); else go('free', {}); } break; }
      case 'special': ac = 90; if (h.t >= 0.42 && !h.fx) { h.fx = 1; this.emit('burst', { x: h.x, z: h.z, r: CFG.special.radius }); this.freeze = 0.12; for (const e of this.alive) if (hyp(e.x - h.x, e.z - h.z) < CFG.special.radius + e.r) this.hitEnemy(e, { dmg: CFG.special.dmg * this.power(), push: 8, dir: sgn(e.x - h.x), launch: 8.5, poise: 14, heavy: 1, stun: 0.8, noSpecial: 1 }); this.shots = this.shots.filter((s) => s.team === 'hero'); } if (h.t > 0.95) go('free', {}); break;
      case 'hurt': if (h.t > 0.32) go('free', {}); ac = 26; if (h.t > 0.16 && h.dashCd <= 0 && take('dash')) this._dash(mx, mz); break;
      case 'knock': h.vy -= H.gravity * dt; h.y += h.vy * dt; ac = 2; tx = h.vx; if (h.y <= 0 && h.vy < 0) { h.y = 0; if (h.hp <= 0) { this._die(); break; } go('down', {}); this.emit('thud', { x: h.x, z: h.z }); } break;
      case 'down': ac = 30; if (h.t > 0.42 || (h.t > 0.15 && B.dash + B.jump > 0)) { go('getup', { inv: H.riseIFrames }); } break;
      case 'getup': if (h.t > 0.38) go('free', {}); break;
      case 'dead':
        ac = 30; if (h.t > 1.7) {
          if (h.lives > 0) { h.hp = h.maxHp; h.shield = 25; h.inv = 2.2; go('free', {}); this.emit('revive', { x: h.x, z: h.z }); for (const e of this.alive) if (hyp(e.x - h.x, e.z - h.z) < 4.5) this.hitEnemy(e, { dmg: 5, push: 9, dir: sgn(e.x - h.x), knock: 1, poise: 6, stun: 0.6, noSpecial: 1 }); this.hazards = []; this.shots = []; }
          else if (this.state === 'play') { this.state = 'lost'; this.stateT = 0; this.emit('lost'); }
        } break;
      case 'win': ac = 40; break;
    }
    const kx = clamp(tx - h.vx, -ac * dt, ac * dt), kz = clamp(tz - h.vz, -ac * dt, ac * dt); h.vx += kx; h.vz += kz;
    const [x0, x1] = this.bounds, ox = h.x; h.x = clamp(h.x + h.vx * dt, x0 + 0.5, x1 - 0.5); h.z = clamp(h.z + h.vz * dt, CFG.zMin, CFG.zMax);
    h.moving = hyp(h.vx, h.vz); if (h.landT > 0) h.landT -= dt; h.dist = (h.dist ?? 0) + hyp(h.x - ox, h.vz * dt);
  }
  _dash(mx, mz) { const h = this.hero, l = hyp(mx, mz); if (l < 0.2) { h.dx = -h.face; h.dz = 0; } else { h.dx = mx / l; h.dz = mz / l; if (Math.abs(mx) > 0.2) h.face = sgn(mx); } h.state = 'dash'; h.t = 0; h.inv = Math.max(h.inv, CFG.hero.dashIFrames); h.dashing = 1; h.dashCd = CFG.hero.dashTime + CFG.hero.dashCool; h.perfect = 0; h.idx = 0; this.emit('dash', { back: l < 0.2 }); }
  _aim(mv, mx) {
    const h = this.hero; if (Math.abs(mx) > 0.2) h.face = sgn(mx); let best = null, bs = 1e9; const R = this.weapon.len + 2.6 + mv.step * 0.12;
    for (const e of this.alive) { if (e.state === 'spawn' && e.t < 0.3) continue; const dx = (e.x - h.x) * h.face, dz = Math.abs(e.z - h.z); if (dx < -0.9 || dx > R || dz > 1.9) continue; const s = Math.abs(dx) + dz * 1.3 + (e.state === 'down' ? 3 : 0); if (s < bs) { bs = s; best = e; } }
    if (!best && Math.abs(mx) < 0.2) { for (const e of this.alive) { const d = hyp(e.x - h.x, e.z - h.z); if (d < 2.4 && d < bs) { bs = d; best = e; } } if (best) h.face = sgn(best.x - h.x); }
    h.aim = best;
  }
  _attack(kind, mx) {
    const h = this.hero, c = this.cls; let mv;
    if (kind === 'light') { if (h.chainT <= 0 || h.idx >= c.light.length) h.idx = 0; mv = c.light[h.idx++]; } else { mv = c[kind]; h.idx = 0; }
    h.kind = kind; h.mv = mv; h.state = 'attack'; h.t = 0; h.fx = 0; h.landed = 0; h.hitIds.clear(); h.chainT = mv.wind + mv.hit + mv.rec + 0.3; this._aim(mv, mx); this.emit('attack', { mv, kind });
    for (const e of this.alive) if (e.d.evade && e.state === 'move' && e.evadeCd <= 0 && Math.abs(e.x - h.x) < 3 && Math.abs(e.z - h.z) < 1.2 && this.rnd() < e.d.evade) { e.state = 'evade'; e.t = 0; e.evadeCd = 2.6; e.vz = (this.rnd() < 0.5 ? -1 : 1) * 5.5; e.vx = sgn(e.x - h.x) * 5; this.emit('evade', { e }); }
  }
  _heroHits(mv, air = 0) {
    const h = this.hero, reach = this.weapon.len + 0.75 + (mv.extra ?? 0), dep = mv.depth;
    for (const e of this.alive) {
      if (h.hitIds.has(e.id) || (e.state === 'spawn' && !e.boss)) continue; const dx = (e.x - h.x) * h.face, dz = Math.abs(e.z - h.z);
      const inX = mv.around ? Math.abs(dx) < reach + e.r : dx > -0.45 && dx < reach + e.r, dy = e.y - h.y; if (!inX || dz > dep + e.r * 0.4 || dy > 2.1 || dy < -1.6) continue; if (e.state === 'down' && !mv.quake && !mv.heavy && dx > 1.4) continue;
      h.hitIds.add(e.id); h.landed = 1; this.hitEnemy(e, { ...mv, dmg: mv.dmg * this.power(), dir: mv.around ? sgn(e.x - h.x) : h.face, air });
    }
    for (const s of this.shots) if (s.team !== 'hero' && (s.x - h.x) * h.face > -0.4 && (s.x - h.x) * h.face < reach + 0.4 && Math.abs(s.z - h.z) < dep + 0.2) { s.team = 'hero'; s.vx = h.face * Math.abs(hyp(s.vx, s.vz)) * 1.5; s.vz = 0; s.home = 2; s.dmg *= 2.2; s.life = 2; h.special = Math.min(100, h.special + 5); this.emit('deflect', { x: s.x, y: s.y, z: s.z }); }
    this._breakProps(h.x + h.face * reach * 0.5, h.z, reach * 0.6 + 0.3, dep + 0.2);
  }
  _breakProps(x, z, rx, rz) { for (const p of this.props) if (p.hp > 0 && Math.abs(p.x - x) < rx + 0.35 && Math.abs(p.z - z) < rz + 0.3) { p.hp = 0; this.emit('break', { p }); this.score += 50; if (p.loot) this._drop(p.loot, p.x, p.z); } }
  _quake(mv) { const h = this.hero, x = h.x + h.face * (this.weapon.len * 0.8); this.emit('quake', { x, z: h.z, r: mv.quake }); for (const e of this.alive) if (!h.hitIds.has(e.id) && e.y < 0.6 && hyp(e.x - x, e.z - h.z) < mv.quake + e.r) { h.hitIds.add(e.id); h.landed = 1; this.hitEnemy(e, { dmg: mv.dmg * 0.6 * this.power(), push: 5, dir: sgn(e.x - h.x), knock: 1, poise: 3, stun: 0.5, heavy: 1 }); } }
  _perk(mv) { const h = this.hero, w = this.weapon; if (!mv.finisher || w.perk !== 'wave') return; this.shots.push({ id: UID++, team: 'hero', kind: 'wave', x: h.x + h.face, y: 0.9, z: h.z, vx: h.face * 15, vz: 0, dmg: this.power() * 0.9, r: 0.95, life: 0.65, pierce: new Set(), color: w.color }); this.emit('wave2', { x: h.x, z: h.z }); }
  _special() { const h = this.hero; h.special = 0; h.state = 'special'; h.t = 0; h.fx = 0; h.inv = 1.3; h.dashing = 0; this.buf.special = 0; this.emit('special'); }

  hurtHero(dmg, o = {}) {
    const h = this.hero; if (this.state !== 'play' || h.state === 'dead' || h.state === 'win') return false;
    if (h.inv > 0) { if (h.state === 'dash' && !h.perfect && o.dodge !== false) { h.perfect = 1; h.crit = 1.6; h.special = Math.min(100, h.special + 14); this.slow = 0.55; this.stats.perfect++; this.emit('perfect', { x: h.x, z: h.z }); } return false; }
    if (this.god) return false;
    let d = Math.max(1, Math.round(dmg * this.diff.hurt)); const full = d; const ab = Math.min(h.shield, d); h.shield -= ab; d -= ab; h.hp = Math.max(0, h.hp - d); this.stats.taken += full; h.combo = 0; h.comboT = 0; h.idx = 0; h.special = Math.min(100, h.special + full * 0.35);
    const dir = o.dir ?? -h.face, kn = o.knock || h.hp <= 0 || h.y > 0.2; this.emit('hurt', { dmg: full, blocked: ab, broke: ab > 0 && h.shield <= 0, x: h.x, z: h.z, knock: kn }); this.freeze = Math.max(this.freeze, kn ? 0.09 : 0.06);
    h.face = -dir; h.t = 0; if (kn) { h.state = 'knock'; h.vx = dir * 6.5; h.vz = 0; h.vy = 5.2; h.inv = 0.9; } else { h.state = 'hurt'; h.vx = dir * (o.push ?? 4); h.inv = CFG.hero.hurtIFrames; h.alt = !h.alt; }
    return true;
  }
  _die() { const h = this.hero; h.state = 'dead'; h.t = 0; h.vx = 0; h.lives--; h.fury = 0; this.stats.deaths++; this.emit('dead', { lives: h.lives }); }

  // ------------------------------------------------------------------ enemies
  hitEnemy(e, a) {
    if (e.state === 'dead') return; const h = this.hero; let dmg = a.dmg * (0.94 + this.rnd() * 0.12), crit = false;
    if (h.crit > 0 && !a.proj) { dmg *= CFG.hero.critMul; crit = true; } if (e.state === 'stun') dmg *= 1.25;
    const front = (h.x - e.x) * e.face > 0, wasAir = e.y > (e.d.fly ?? 0) + 0.15 || e.state === 'air';
    if (e.guard > 0 && front && e.state === 'move' && !a.noSpecial) { // raised shield
      e.guard -= a.heavy || a.finisher ? 9 : 1; if (e.guard <= 0) { e.state = 'stun'; e.t = 0; e.dur = 1.5; e.guard = 0; this.emit('guardBreak', { e }); this.freeze = 0.1; } else { this.emit('block', { e, x: e.x, y: 1.1, z: e.z }); e.vx = a.dir * 2; this.freeze = 0.03; dmg *= 0.12; e.hp = Math.max(1, e.hp - dmg); return; }
    }
    e.hp -= dmg; h.combo++; h.comboT = CFG.combo; this.stats.best = Math.max(this.stats.best, h.combo); if (!a.noSpecial) h.special = Math.min(100, h.special + CFG.special.perHit * (a.heavy ? 1.6 : 1));
    if (this.weapon.perk === 'leech' && !a.proj) h.hp = Math.min(h.maxHp, h.hp + 0.8);
    this.emit('hit', { e, dmg: Math.round(dmg), crit, heavy: !!(a.heavy || a.finisher), x: e.x, y: e.y + (e.boss ? 1.6 : 0.95), z: e.z, dir: a.dir, combo: h.combo });
    this.freeze = Math.max(this.freeze, e.hp <= 0 ? 0.10 : a.heavy || a.finisher ? 0.085 : 0.042);
    if (this.weapon.perk === 'chain' && a.finisher && !a.proj) { let n = 0; for (const o of this.alive) if (o !== e && n < 3 && hyp(o.x - e.x, o.z - e.z) < 4.2) { n++; this.emit('chain', { a: e, b: o }); this.hitEnemy(o, { dmg: this.power() * 0.7, push: 2, dir: sgn(o.x - e.x), poise: 2, stun: 0.5, proj: 1 }); } }
    if (e.hp <= 0) return this._kill(e, a.dir, a);
    e.poise -= a.poise ?? 1; const max = e.d.poise ?? 0;
    if (e.boss) { if (e.poise <= 0) { this._cancel(e); e.poise = max; e.state = 'stun'; e.t = 0; e.dur = 2.5; this.emit('stagger', { e }); } else e.flinch = 0.12; if (!e.phase && e.hp < e.maxHp * 0.5) { e.phase = 1; e.cd = 0.4; this.emit('phase', { e }); } return; }
    if (e.state === 'stun' && !a.launch && !a.knock) { e.vx = a.dir * 1.5; e.flinch = 0.12; return; }
    if (max && e.poise > 0 && !wasAir && !a.launch) { e.flinch = 0.12; return; } if (e.poise <= 0) e.poise = max;
    if (max > 6 && a.launch && e.state !== 'stun') { e.flinch = 0.12; return; }
    this._cancel(e); e.t = 0; e.hurtAlt = !e.hurtAlt;
    if (a.launch || wasAir) { e.state = 'air'; e.juggles = (e.juggles ?? 0) + 1; e.vy = a.launch ? a.launch : a.knock ? 4.5 : Math.max(2.2, 5 - e.juggles * 0.35); e.vx = a.dir * (a.knock ? a.push : 0.8 + (a.air ? h.vx * h.face * 0.3 : 0)); e.vz = 0; if (a.air) h.vy = Math.max(h.vy, 3); }
    else if (a.knock) { e.state = 'air'; e.juggles = 0; e.vy = 5; e.vx = a.dir * a.push; e.vz = 0; }
    else { e.state = 'hurt'; e.dur = a.stun ?? 0.34; e.vx = a.dir * (a.push ?? 3); e.vz = 0; }
  }
  _cancel(e) { e.token = false; e.mv = null; e.q.length = 0; this.hazards = this.hazards.filter((z) => !(z.follow === e && z.t < z.delay)); }
  _kill(e, dir, a = {}) {
    this._cancel(e); e.hp = 0; e.state = 'dead'; e.t = 0; e.vx = dir * (e.boss ? 0 : 5.5); e.vy = e.boss ? 0 : 4.6; this.stats.kills++; const pts = Math.round((e.boss ? 5000 : e.d.score) * (1 + Math.min(40, this.hero.combo) * 0.05)); this.score += pts; this.emit('kill', { e, pts }); if (e.boss) { this.slow = 1.6; this.hazards = []; this.shots = []; }
    else if (this.rnd() < (this.hero.hp < 45 ? 0.20 : 0.06)) this._drop('heart', e.x, e.z);
  }
  _enemy(e, dt) {
    const d = e.d, h = this.hero, P = e.phase ? 1 : 0, spd = d.speed * (P ? 1.18 : 1), hover = d.fly ?? 0; e.t += dt; e.cd -= dt; e.evadeCd -= dt; if (e.flinch > 0) e.flinch -= dt;
    let tx = 0, tz = 0, ac = 22; const dx = h.x - e.x, dz = h.z - e.z, ad = Math.abs(dx), dead = h.state === 'dead' || this.state !== 'play';
    if (e.q.length) for (let i = e.q.length - 1; i >= 0; i--) if (e.state === 'attack' && e.t >= e.q[i].at) { const q = e.q.splice(i, 1)[0]; q.fn(); }
    switch (e.state) {
      case 'spawn': if (e.t > e.dur) { e.state = 'move'; e.t = 0; } break;
      case 'move': {
        e.face = sgn(dx) || e.face; if (e.y !== hover) e.y += (hover - e.y) * Math.min(1, dt * 5);
        if (dead) { tx = -sgn(dx) * (ad < 3 ? 1 : 0); break; }
        if (d.guard && e.guard <= 0 && ad < 3.2 && e.evadeCd <= 0) { e.guard = 3; e.evadeCd = 5; } if (e.guard > 0 && e.evadeCd < 2.2) e.guard = 0;
        if (!e.token && e.cd <= 0) { const max = d.ranged ? 1 + (this.diff.melee > 2 ? 1 : 0) : this.diff.melee; let n = 0; for (const o of this.enemies) if (o !== e && o.token && !!o.d.ranged === !!d.ranged) n++; if (n < max || e.boss) { e.token = true; e.tokenT = 0; e.want = this._pick(e, ad); } }
        if (e.token) {
          e.tokenT += dt; const mv = e.want, rng = mv.shots || mv.zone || mv.summon || mv.tele; let want = rng ? (d.ranged ?? 4.5) : mv.lane ? 4.2 : mv.reach * 0.82 + e.r * 0.3;
          if (mv.zone?.at === 'self' && !mv.lane) want = Math.min(want, 2.2);
          const far = ad - want, sx = sgn(dx); tx = Math.abs(far) > 0.25 ? sx * sgn(far) * spd * (far < 0 ? 0.7 : 1) : 0; tz = clamp(dz * 4, -1, 1) * spd * 0.8;
          const ok = rng ? (Math.abs(dz) < 0.9 || mv.zone || mv.summon || mv.tele) && ad < want + 3 : mv.lane ? ad > 2.2 && ad < 6.5 && Math.abs(dz) < 0.7 : ad < mv.reach + 0.2 && Math.abs(dz) < mv.depth * 0.7;
          if (ok && (h.state !== 'knock' && h.state !== 'down' && h.inv < 0.5 || rng)) this._start(e, mv); else if (e.tokenT > 2.6) { e.want = this._pick(e, ad); e.tokenT = 0; if (!e.boss) { e.token = false; e.cd = 0.4 + this.rnd(); } }
        } else { // wait your turn: hold a loose ring around the hero
          e.slot += dt * 0.35 * e.side; const R = d.ranged ?? 3.6 + (e.id % 3) * 0.7, gx = h.x + (Math.cos(e.slot) > 0 ? 1 : -1) * R * (0.75 + 0.25 * Math.abs(Math.cos(e.slot))), gz = clamp(h.z + Math.sin(e.slot) * 2.6, CFG.zMin + 0.3, CFG.zMax - 0.3), ex = gx - e.x, ez = gz - e.z, l = hyp(ex, ez);
          if (l > 0.35) { const s = spd * (l > 2.5 ? 0.9 : 0.5); tx = ex / l * s; tz = ez / l * s; }
        }
        break;
      }
      case 'attack': {
        const mv = e.mv, T = mv.wind; if (e.t < T * 0.65 && !mv.lane) { e.face = sgn(dx) || e.face; tz = clamp(dz * 2, -1, 1) * 1.1; } if (mv.lane && e.t < T * 0.6) { e.face = sgn(dx) || e.face; tz = clamp(dz * 4, -1, 1) * 2.2; }
        if (e.t >= T && e.t < T + mv.hit) { tx = e.face * (mv.step ?? 0); ac = 260; if (mv.dmg && !e.did && this._reaches(e, mv)) { e.did = 1; this.hurtHero(mv.dmg, { dir: e.face, knock: mv.knock, push: mv.push }); } if (!e.swung) { e.swung = 1; this.emit('eswing', { e, mv }); if (mv.tele) this._tele(e); } }
        else ac = 60;
        if (e.t > T + mv.hit + mv.rec) { e.state = 'move'; e.t = 0; e.mv = null; e.token = false; const c = this.diff.cd; e.cd = (e.boss ? (P ? 0.25 : 0.6) + this.rnd() * 0.5 : 1.0 + this.rnd() * 1.5) * c; if (mv.next !== undefined) { const nx = mv.next === 1 ? d.moves[d.moves.indexOf(e.src) + 1] : null; if (nx) { this._start(e, nx); } else { e.cd = 0.05; } } }
        break;
      }
      case 'evade': tx = e.vx; tz = e.vz; ac = 0; if (e.t > 0.26) { e.state = 'move'; e.t = 0; e.vx = e.vz = 0; e.cd = Math.min(e.cd, 0.25); } break;
      case 'hurt': ac = 16; if (e.t > e.dur) { e.state = 'move'; e.t = 0; e.cd = Math.max(e.cd, 0.35); } break;
      case 'stun': ac = 14; if (hover) e.y = Math.max(0.35, e.y - dt * 3); if (e.t > e.dur) { e.state = 'move'; e.t = 0; e.poise = d.poise ?? 0; e.cd = 0.3; } break;
      case 'air': ac = 0; e.vy -= 21 * dt; e.y += e.vy * dt; if (e.y <= 0 && e.vy < 0) { e.y = 0; e.vy = 0; e.vx *= 0.3; e.juggles = 0; if (hover) { e.state = 'stun'; e.dur = 0.8; e.t = 0; } else { e.state = 'down'; e.t = 0; } this.emit('thud', { x: e.x, z: e.z }); } break;
      case 'down': ac = 24; if (e.t > 0.55) { e.state = 'getup'; e.t = 0; } break;
      case 'getup': if (e.t > 0.45) { e.state = 'move'; e.t = 0; e.cd = Math.max(e.cd, 0.4); } break;
      case 'dead': ac = e.y > 0 ? 0 : 18; if (!e.boss) { e.vy -= 21 * dt; e.y = Math.max(0, e.y + e.vy * dt); } break;
    }
    if (ac) { e.vx += clamp(tx - e.vx, -ac * dt, ac * dt); e.vz += clamp(tz - e.vz, -ac * dt, ac * dt); }
    const L = this.lock ?? [e.x - 9, e.x + 9], ox = e.x, oz = e.z; e.x = clamp(e.x + e.vx * dt, L[0] + 0.4, L[1] - 0.4); e.z = clamp(e.z + e.vz * dt, CFG.zMin, CFG.zMax); e.moving = hyp(e.x - ox, e.z - oz) / Math.max(1e-4, dt); e.dist = (e.dist ?? 0) + hyp(e.x - ox, e.z - oz) * (Math.sign(e.x - ox) === e.face || Math.abs(e.x - ox) < 0.001 ? 1 : -1);
  }
  _pick(e, ad) {
    const L = e.d.moves.filter((m) => !m.only && (!m.phase || e.phase) && !(m.once && e.used.has(m)) && !(m.min && ad < m.min) && !(m.max && ad > m.max) && !(m === e.last && this.rnd() < 0.7)); const once = L.find((m) => m.once); const mv = once ?? L[Math.floor(this.rnd() * L.length)] ?? e.d.moves[0]; return mv;
  }
  _start(e, src) {
    const mv = e.phase ? { ...src, wind: src.wind * 0.86, rec: src.rec * 0.8 } : src; e.src = src; e.last = src; e.used.add(src); e.state = 'attack'; e.t = 0; e.mv = mv; e.did = 0; e.swung = 0; e.guard = 0; e.token = true; e.q.length = 0; e.face = sgn(this.hero.x - e.x); this.emit('windup', { e, mv });
    if (mv.shots) { const s = mv.shots, seq = s.gap ? s.n : 1, fan = s.gap ? 1 : s.n; for (let i = 0; i < seq; i++) e.q.push({ at: mv.wind + i * (s.gap ?? 0), fn: () => this._shoot(e, s, fan) }); }
    if (mv.summon) e.q.push({ at: mv.wind, fn: () => { for (let i = 0; i < mv.summon.n; i++) this._spawn(mv.summon.type, clamp(e.x + (i % 2 ? 2.4 : -2.4), this.lock[0] + 1, this.lock[1] - 1), clamp(e.z + (i - 1) * 1.4, CFG.zMin, CFG.zMax)); } });
    if (mv.lane) this.hazards.push({ id: UID++, type: 'dash', x: e.x, z: e.z, dir: e.face, len: mv.step * mv.hit + mv.reach, w: 0.55, delay: mv.wind, t: 0, dmg: 0, follow: e, life: 0.05 });
    const z = mv.zone; if (z) { const tied = Math.abs(z.delay - src.wind) < 0.06, n = z.n ?? 1, off = this.rnd(); for (let i = 0; i < n; i++) e.q.push({ at: tied ? i * (z.gap ?? 0) : mv.wind * 0.55 + i * (z.gap ?? 0), fn: () => this._zone(e, z, i, n, tied && i === 0 ? mv.wind : z.delay * (e.phase ? 0.9 : 1), off, tied && i === 0) }); }
  }
  _zone(e, z, i, n, delay, off, tied) {
    const h = this.hero, L = this.lock ?? [h.x - 9, h.x + 9]; let x = e.x, zz = e.z; const sc = i === 0 ? 0 : z.scatter ?? 0;
    if (z.at === 'hero') { x = h.x + h.vx * 0.25 + (this.rnd() * 2 - 1) * sc; zz = h.z + (this.rnd() * 2 - 1) * sc; } else if (z.at === 'front') x = e.x + e.face * 1.9 * (e.d.scale / 1.6); else if (z.at === 'grid') zz = CFG.zMin + ((i + off) / n) * (CFG.zMax - CFG.zMin);
    this.hazards.push({ id: UID++, type: z.type, x: clamp(x, L[0], L[1]), z: clamp(zz, CFG.zMin, CFG.zMax), r: z.r ?? 0, w: z.w ?? 0, x0: L[0] - 1, x1: L[1] + 1, delay, t: 0, dmg: z.dmg, fx: z.fx ?? 'shock', follow: tied ? e : null, front: z.at === 'front' ? 1.9 * (e.d.scale / 1.6) : 0, life: z.type === 'ring' ? z.r / 8.5 : 0.35, boss: e.boss });
  }
  _shoot(e, s, fan) {
    const h = this.hero, x = e.x + e.face * 0.7, y = e.d.fly ? e.y - 0.1 : 1.05 * (e.d.scale ?? 1), base = Math.atan2(clamp(h.z - e.z, -2.2, 2.2), Math.max(1.6, Math.abs(h.x - x)));
    for (let i = 0; i < fan; i++) { const a = base * 0.8 + (fan > 1 ? (i / (fan - 1) - 0.5) * s.spread * 2 : 0); this.shots.push({ id: UID++, team: 'foe', kind: s.kind, x, y, z: e.z, vx: Math.cos(a) * s.speed * e.face, vz: Math.sin(a) * s.speed, dmg: s.dmg, r: 0.36, life: 2.6, home: s.home ?? 0 }); }
    this.emit('shoot', { e, kind: s.kind, x, y, z: e.z });
  }
  _tele(e) { const h = this.hero, s = this.rnd() < 0.7 ? -h.face : h.face; this.emit('tele', { x: e.x, z: e.z, e }); e.x = clamp(h.x + s * 2.6, this.lock[0] + 1, this.lock[1] - 1); e.z = h.z; e.face = sgn(h.x - e.x); this.emit('tele', { x: e.x, z: e.z, e }); }
  _reaches(e, mv) { const h = this.hero, dx = (h.x - e.x) * e.face; return (mv.around ? Math.abs(dx) < mv.reach + 0.3 : dx > -0.5 && dx < mv.reach + 0.3) && Math.abs(h.z - e.z) < mv.depth && h.y < 1.25 + (e.boss ? 0.6 : 0); }
  _separate(dt) {
    const A = this.enemies; for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) { const a = A[i], b = A[j]; if (a.state === 'dead' || b.state === 'dead' || a.state === 'air' || b.state === 'air') continue; const dx = b.x - a.x, dz = b.z - a.z, r = a.r + b.r + 0.12, d = hyp(dx, dz); if (d < r) { const k = ((r - d) / (d || 1)) * Math.min(1, dt * 10) * 0.5, ux = d ? dx : 0.1, uz = d ? dz : 0.1; if (!a.boss) { a.x -= ux * k; a.z -= uz * k; } if (!b.boss) { b.x += ux * k; b.z += uz * k; } } }
    const h = this.hero; if (h.state === 'free' || h.state === 'attack') for (const e of A) { if (e.state === 'dead' || e.state === 'down' || e.y > 0.8) continue; const dx = h.x - e.x, dz = h.z - e.z, r = e.r + 0.28, d = hyp(dx, dz); if (d < r && d > 0) { const k = (r - d) / d * Math.min(1, dt * 14); h.x += dx * k; h.z = clamp(h.z + dz * k, CFG.zMin, CFG.zMax); } }
  }

  // ------------------------------------------------------------------ shots, hazards, pickups
  _shots(dt) {
    const h = this.hero, [x0, x1] = this.bounds;
    for (const s of this.shots) {
      s.life -= dt; const foe = s.team !== 'hero';
      if (s.home) { let t = foe ? h : null; if (!foe) { let b = 9; for (const e of this.alive) { const d = hyp(e.x - s.x, e.z - s.z); if (d < b && (e.x - s.x) * s.vx > 0) { b = d; t = e; } } } if (t) { const sp = hyp(s.vx, s.vz), dx = t.x - s.x, dz = t.z - s.z, l = hyp(dx, dz) || 1, k = Math.min(1, s.home * dt); s.vx += (dx / l * sp - s.vx) * k; s.vz += (dz / l * sp - s.vz) * k; } }
      s.x += s.vx * dt; s.z += s.vz * dt;
      if (foe) { if (Math.abs(s.x - h.x) < s.r + 0.22 && Math.abs(s.z - h.z) < s.r + 0.18 && h.y < s.y + 0.1 && h.state !== 'dead') { const was = h.inv > 0; if (this.hurtHero(s.dmg, { dir: sgn(s.vx), push: 3 })) { s.life = 0; this.emit('shotHit', { s }); } else if (!was) s.life = 0; } }
      else for (const e of this.alive) if (Math.abs(s.x - e.x) < s.r + e.r && Math.abs(s.z - e.z) < s.r + e.r * 0.8 && !s.pierce?.has(e.id)) { this.hitEnemy(e, { dmg: s.dmg, push: 5, dir: sgn(s.vx), knock: s.kind === 'wave', poise: 2, stun: 0.45, proj: 1 }); if (s.pierce) s.pierce.add(e.id); else { s.life = 0; this.emit('shotHit', { s }); break; } }
      if (s.x < x0 - 3 || s.x > x1 + 3) s.life = 0;
    }
    this.shots = this.shots.filter((s) => s.life > 0);
  }
  _hazards(dt) {
    const h = this.hero;
    for (const z of this.hazards) {
      const was = z.t < z.delay; z.t += dt; if (z.follow && was) { z.x = z.follow.x + (z.front ? z.follow.face * z.front : 0); z.z = z.follow.z; z.dir = z.follow.face; }
      if (z.t < z.delay) continue; if (was) { z.on = 1; if (z.type !== 'dash') this.emit('zone', { z }); } if (!z.dmg || z.hit) continue;
      const u = z.t - z.delay, dx = h.x - z.x, dz = h.z - z.z, d = hyp(dx, dz); let in_ = false;
      if (z.type === 'circle') in_ = u < 0.16 && d < z.r + 0.1 && h.y < 1.5; else if (z.type === 'lane') in_ = u < 0.25 && Math.abs(dz) < z.w && h.y < 1.4; else if (z.type === 'ring') { const R = 0.5 + u * 8.5; in_ = R < z.r + 0.4 && Math.abs(d - R) < 0.42 && h.y < 0.45; }
      if (in_ && this.hurtHero(z.dmg, { dir: sgn(dx || 1), push: 4 })) z.hit = 1; else if (in_ && h.inv > 0) z.hit = 1;
    }
    this.hazards = this.hazards.filter((z) => z.t < z.delay + z.life);
  }
  _drop(kind, x, z, weapon) { const p = { id: UID++, kind, x, y: 0.9, z: clamp(z, CFG.zMin + 0.2, CFG.zMax - 0.2), t: 0, weapon }; this.pickups.push(p); this.emit('drop', { p }); return p; }
  _pickups(dt) {
    const h = this.hero; if (h.state === 'dead') return;
    for (const p of this.pickups) {
      p.t += dt; const dx = h.x - p.x, dz = h.z - p.z, d = hyp(dx, dz); if (p.t < 0.45) continue; if (d < 1.9 && d > 0.05) { p.x += dx / d * dt * 4; p.z += dz / d * dt * 4; }
      if (d > 0.85) continue; p.got = 1; let note = PICKUPS[p.kind]?.text, H = CFG.hero;
      const extra = (n) => { if (h.shield < H.shieldMax) { h.shield = Math.min(H.shieldMax, h.shield + n); return `Health already full: +${n} shield instead`; } this.score += 500; return 'Health and shield full: +500 points'; };
      if (p.kind === 'heart') { if (h.hp >= h.maxHp - 0.5) note = extra(15); else { h.hp = Math.min(h.maxHp, h.hp + CFG.heart); } }
      else if (p.kind === 'feast') { if (h.hp >= h.maxHp - 0.5) note = extra(40); else h.hp = h.maxHp; }
      else if (p.kind === 'shield') h.shield = Math.min(H.shieldMax, h.shield + CFG.shield); else if (p.kind === 'fury') h.fury = CFG.fury.time; else if (p.kind === 'life') h.lives++;
      else if (p.kind === 'weapon') { const w = this.era.weapons[p.weapon]; if (!h.weapons.includes(p.weapon)) h.weapons.push(p.weapon); h.weapons.sort((a, b) => a - b); if (this.era.weapons[h.cur].power < w.power) h.cur = p.weapon; note = `${CLASSES[w.cls].name}, power ${w.power}`; }
      this.emit('pickup', { p, note, name: p.kind === 'weapon' ? this.era.weapons[p.weapon].name : PICKUPS[p.kind].name });
    }
    this.pickups = this.pickups.filter((p) => !p.got);
  }

  /** S to C, from damage taken, longest combo, deaths and time. */
  grade() {
    const s = this.stats, par = 190 + this.eraIdx * 10; const p = clamp(1 - s.taken / 480, 0, 1) * 45 + clamp(s.best / 40, 0, 1) * 25 + clamp(1.6 - s.time / par, 0, 1) * 30 - s.deaths * 14;
    return { points: Math.round(p), letter: p >= 80 ? 'S' : p >= 62 ? 'A' : p >= 42 ? 'B' : 'C' };
  }
  checkpoint() { return { from: this.next, weapons: [...this.hero.weapons], score: Math.floor(this.score * 0.5), time: this.stats.time, deaths: this.stats.deaths, difficulty: this.diffId, seed: Math.floor(this.rnd() * 1e9) }; }
}

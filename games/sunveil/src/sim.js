// Sunveil simulation: the game rules, with no three.js and no DOM, so the same code runs in the
// browser and in Node (tests/balance.mjs). view.js only reads this state and the events it emits.
//
// The world is the star's orbital plane, in polar coordinates (r, theta).
// - Panels ride on orbits (rings) divided into equal slots. Every panel on a ring moves at the
//   ring's speed, so ring-mates never collide. Placement refuses orbits that overlap another one.
// - Light: the star's output is split into CFG.bins directions. In each direction the innermost
//   panel catches the light, whoever owns it, and converts it at an efficiency that falls as the
//   panel heats up. Sphere power % = energy collected / the star's output: the win condition.
// - Heat: closer orbits run hotter. Flares add heat (burnout at 1) and knock panels outward;
//   a knocked panel drifts back home and can hit another orbit's panels on the way (debris).
// - Shields: each builder has a collar of plates near the star that blocks flare plasma (not light).
//
// Rival-ready: everything a player owns hangs off a Builder. Controllers (the human input in
// main.js, the AI in ai.js) only call the public actions below: placePanel, buyShield,
// aimShield, rotateShield, zap, reboost. Add a second builder to `builders` and drive it with
// createBuilderAI to get a rival; light, flares, shields and collisions already handle owners.
import { CFG } from './config.js';

export const TAU = Math.PI * 2;
export const wrapAngle = (a) => ((a % TAU) + TAU) % TAU;
/** Signed shortest difference a - b, in (-PI, PI]. */
export function angDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  else if (d <= -Math.PI) d += TAU;
  return d;
}
export const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.min(1, Math.max(0, x));

export const omegaAt = (r) => CFG.orbit.k / Math.pow(r, 1.5);
/** Resting heat of a panel at radius r (1 = burnout). */
export const heatEq = (r) => CFG.heat.eqScale * (CFG.heat.hotR / r) ** 2;
/** Each orbit has equal slots one panel wide, so a full orbit catches all of the light. */
export const slotsFor = (r) => Math.max(6, Math.floor((TAU * r) / CFG.panel.width));
/** Hot panels convert light less well: 100% up to heat 0.45, falling to 40% at burnout. */
export const efficiency = (heat) => 1 - 0.6 * Math.min(1, Math.max(0, (heat - CFG.heat.effStart) / (1 - CFG.heat.effStart)));
/** E/s a panel at radius r collects at its resting heat when nothing shades it. */
export const panelYield = (r) => (CFG.star.luminosity / slotsFor(r)) * efficiency(heatEq(r));
export function heatZone(r) {
  const h = heatEq(r);
  return h >= 0.7 ? 'scorching' : h >= 0.36 ? 'hot' : 'cool';
}

/** Small seeded RNG, so a seed replays the same star (tests, balance runs). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SHIELD_STEP = TAU / CFG.shield.sockets;
/** Socket indexes covered by n plates, relative to the collar angle: 0, +1, -1, +2, -2, ... */
export function plateRange(n) {
  const lo = -Math.floor((n - 1) / 2);
  return { lo, hi: lo + n - 1 };
}

export class Sim {
  /**
   * @param {object} o
   * @param {number} [o.seed]
   * @param {Array<{id?:string,name?:string,human?:boolean,shieldAngle?:number}>} [o.builders]
   */
  constructor({ seed = 1, builders = [{ id: 'player', name: 'You', human: true }] } = {}) {
    this.seed = seed;
    this.rand = mulberry32(seed);
    this.t = 0;
    this.nextId = 1;
    this.rings = [];
    this.panels = [];
    this.debris = [];
    this.flares = [];
    this.events = []; // drained by the caller each frame: { type, ... }
    this.result = null; // { winner, loser, reason } once the run ends
    this.star = { angle: this.rand() * TAU, storm: 0, mood: 'Calm' };
    this.nextFlareIn = CFG.flare.firstAt;
    this.capture = 0;
    this.power = 0;
    this.binR = new Float32Array(CFG.bins);
    this.binPanel = new Array(CFG.bins).fill(null);
    this.builders = builders.map((b, i) => this._makeBuilder(b, i));
    this.stats = { flares: 0, flaresDeflected: 0 };
  }

  _makeBuilder(o, index) {
    return {
      id: o.id ?? `b${index}`,
      name: o.name ?? `Builder ${index + 1}`,
      human: !!o.human,
      index,
      bank: CFG.economy.startBank,
      output: 0,
      demand: 0,
      upkeep: 0,
      net: 0,
      blackout: 0,
      bins: 0,
      capture: 0, // share of the starlight this builder catches (0..1)
      share: 0, // sphere power: output / star luminosity (0..1), the goal
      panelCount: 0,
      winHold: 0,
      shield: { angle: o.shieldAngle ?? 0, target: null, plates: 0, flash: 0 },
      stats: { built: 0, burned: 0, collided: 0, harvested: 0, blocked: 0, zapped: 0, hits: 0 },
    };
  }

  get player() { return this.builders.find((b) => b.human) ?? this.builders[0]; }

  // ---------------------------------------------------------------- costs and previews
  /** Launch cost: grows with the panels you own, deeper orbits cost more, crowded orbits cost more. */
  panelCost(builder, r, ring = this.ringNear(r, CFG.orbit.snap)) {
    const P = CFG.panel;
    const fill = ring ? ring.panels.length / ring.slots : 0;
    return Math.ceil(P.baseCost * Math.pow(P.costGrowth, builder.panelCount) * Math.sqrt(P.launchRef / r) * (1 + P.crowding * fill * fill));
  }
  shieldCost(builder) {
    return Math.ceil(CFG.shield.cost * Math.pow(CFG.shield.costGrowth, builder.shield.plates));
  }

  ringNear(r, maxDist) {
    let best = null, bd = maxDist;
    for (const ring of this.rings) {
      const d = Math.abs(ring.r - r);
      if (d <= bd) { bd = d; best = ring; }
    }
    return best;
  }

  /**
   * What would happen if `builder` launched a panel at (r, theta)?
   * valid: the spot is allowed; ok: valid and affordable.
   */
  previewPanel(builder, r, theta) {
    const O = CFG.orbit;
    const res = { ok: false, valid: false, r, theta, slot: 0, ring: null, conflictRing: null, cost: 0,
      reason: '', zone: heatZone(Math.max(r, 0.1)), tight: false, yield: 0 };
    if (r < O.minR) { res.reason = 'Too close to the star: panels would melt'; res.zone = 'melt'; return res; }
    if (r > O.maxR) { res.reason = 'Out of range'; return res; }
    if (this.panels.length >= CFG.panel.max) { res.reason = 'Swarm limit reached'; return res; }

    const snapRing = this.ringNear(r, O.snap);
    if (snapRing) {
      res.ring = snapRing;
      res.r = snapRing.r;
      const slot = this._findFreeSlot(snapRing, theta);
      if (slot === null) { res.reason = snapRing.panels.length >= snapRing.slots ? 'This orbit is full' : 'No room on this orbit here'; return res; }
      res.slot = slot;
      res.theta = wrapAngle(snapRing.phase + slot * snapRing.slotAngle);
    } else {
      const near = this.ringNear(r, O.minSpacing);
      if (near) {
        res.conflictRing = near;
        res.reason = `Overlaps the orbit at ${near.r.toFixed(1)}: panels would collide`;
        return res;
      }
      res.slot = 0;
    }
    for (const ring of this.rings) {
      if (ring !== res.ring && Math.abs(ring.r - res.r) < O.safeSpacing) { res.tight = true; break; }
    }
    res.zone = heatZone(res.r);
    res.cost = this.panelCost(builder, res.r, res.ring);
    res.yield = panelYield(res.r);
    res.valid = true;
    if (builder.bank < res.cost) { res.reason = `Need ${res.cost} E`; return res; }
    res.ok = true;
    return res;
  }

  /** Free slot on `ring` nearest to direction `theta` (searching two slots each way), or null. */
  _findFreeSlot(ring, theta) {
    const n = ring.slots;
    const want = Math.round(wrapAngle(theta - ring.phase) / ring.slotAngle) % n;
    for (let k = 0; k <= 2; k++) {
      for (const s of k ? [k, -k] : [0]) {
        const i = (((want + s) % n) + n) % n;
        if (!ring.occupied[i]) return i;
      }
    }
    return null;
  }

  _makeRing(r, theta) {
    const slots = slotsFor(r);
    const ring = { id: this.nextId++, r, omega: omegaAt(r), phase: wrapAngle(theta), slots,
      slotAngle: TAU / slots, occupied: new Array(slots).fill(null), panels: [] };
    this.rings.push(ring);
    this.events.push({ type: 'ring', ring });
    return ring;
  }

  // ---------------------------------------------------------------- actions (controllers call these)
  placePanel(builder, r, theta) {
    const pv = this.previewPanel(builder, r, theta);
    if (!pv.ok) return pv;
    const ring = pv.ring ?? this._makeRing(pv.r, theta);
    const slot = pv.ring ? pv.slot : 0;
    const off = slot * ring.slotAngle;
    const panel = {
      id: this.nextId++, owner: builder, ring, slot, off, r: ring.r, theta: wrapAngle(ring.phase + off),
      heat: heatEq(ring.r) * 0.6, stray: false, alive: true, lit: 1, span: 0, binsOwned: 0,
      hitFlash: 0, age: 0, lastFlare: 0,
    };
    ring.occupied[slot] = panel;
    ring.panels.push(panel);
    this.panels.push(panel);
    builder.panelCount++;
    builder.bank -= pv.cost;
    builder.stats.built++;
    this.events.push({ type: 'place', panel, builder });
    return pv;
  }

  buyShield(builder) {
    const S = CFG.shield, sh = builder.shield;
    if (sh.plates >= S.maxPlates) return { ok: false, reason: 'Shield collar is full' };
    const cost = this.shieldCost(builder);
    if (builder.bank < cost) return { ok: false, reason: `Need ${cost} E for a shield plate` };
    builder.bank -= cost;
    // keep the arc centred where it was (and where it was heading)
    const oldOffset = this.shieldCenterOffset(builder);
    sh.plates++;
    const shift = this.shieldCenterOffset(builder) - oldOffset;
    sh.angle = wrapAngle(sh.angle - shift);
    if (sh.target !== null) sh.target = wrapAngle(sh.target - shift);
    this.events.push({ type: 'shieldBuy', builder });
    return { ok: true, cost };
  }

  /** Angle of the middle of the plate arc, relative to the collar angle. */
  shieldCenterOffset(builder) {
    const n = builder.shield.plates;
    if (n === 0) return 0;
    const { lo, hi } = plateRange(n);
    return ((lo + hi) / 2) * SHIELD_STEP;
  }
  shieldCenter(builder) { return wrapAngle(builder.shield.angle + this.shieldCenterOffset(builder)); }
  /** Half-width of the shield arc, radians. */
  shieldHalfWidth(builder) { return (builder.shield.plates * SHIELD_STEP) / 2; }

  /** Turn the collar so the arc's middle points at `theta` (it turns at turnSpeed). */
  aimShield(builder, theta) {
    builder.shield.target = wrapAngle(theta - this.shieldCenterOffset(builder));
  }
  rotateShield(builder, dir, dt) {
    const sh = builder.shield;
    sh.target = null;
    sh.angle = wrapAngle(sh.angle + dir * CFG.shield.turnSpeed * dt);
  }

  /** Builder whose collar covers direction theta, or null. */
  shieldAt(theta) {
    for (const b of this.builders) {
      const n = b.shield.plates;
      if (!n) continue;
      const idx = Math.round(angDiff(theta, b.shield.angle) / SHIELD_STEP);
      const { lo, hi } = plateRange(n);
      if (idx >= lo && idx <= hi) return b;
    }
    return null;
  }

  zap(builder, d) {
    if (!d?.alive) return { ok: false, reason: 'Nothing there' };
    if (builder.bank < CFG.debris.zapCost) return { ok: false, reason: `Need ${CFG.debris.zapCost} E to clear debris` };
    builder.bank -= CFG.debris.zapCost;
    d.alive = false;
    builder.stats.zapped++;
    this.events.push({ type: 'zap', r: d.r, theta: d.theta, builder });
    return { ok: true };
  }

  reboost(builder, p) {
    if (!p?.alive || !p.stray || p.owner !== builder) return { ok: false, reason: 'Nothing to reboost' };
    if (builder.bank < CFG.stray.reboostCost) return { ok: false, reason: `Need ${CFG.stray.reboostCost} E to reboost` };
    builder.bank -= CFG.stray.reboostCost;
    p.r = p.ring.r;
    p.stray = false;
    this.events.push({ type: 'reboost', panel: p, builder });
    return { ok: true };
  }

  /** Nearest debris fragment or stray panel to (r, theta), within maxDist world units. */
  pickAt(r, theta, maxDist = CFG.debris.pickRadius) {
    const x = r * Math.cos(theta), y = r * Math.sin(theta);
    let best = null, bd = maxDist * maxDist;
    const test = (kind, obj, or, ot) => {
      const dx = or * Math.cos(ot) - x, dy = or * Math.sin(ot) - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = { kind, obj }; }
    };
    for (const d of this.debris) if (d.alive) test('debris', d, d.r, d.theta);
    for (const p of this.panels) if (p.alive && p.stray) test('stray', p, p.r, p.theta);
    return best;
  }

  // ---------------------------------------------------------------- simulation step
  step(dt) {
    if (this.result || dt <= 0) return;
    this.t += dt;
    this._updateStar(dt);
    for (const b of this.builders) this._updateShield(b, dt);
    for (const ring of this.rings) ring.phase = wrapAngle(ring.phase + ring.omega * dt);
    this._updatePanels(dt);
    this._updateDebris(dt);
    this._strayCollisions();
    this._updateFlares(dt);
    this._compact();
    this._computeLight();
    this._updateEconomy(dt);
    this._checkEnd(dt);
  }

  _updateStar(dt) {
    const F = CFG.flare, st = this.star;
    st.angle = wrapAngle(st.angle + CFG.star.spin * dt);
    const base = clamp01(this.t / F.rampTime);
    const wave = Math.sin((TAU * this.t) / F.moodPeriod - Math.PI / 2); // starts at -1 (calm)
    st.storm = clamp01(0.1 + 0.7 * base + 0.22 * wave * (0.4 + base));
    st.mood = st.storm < 0.33 ? 'Calm' : st.storm < 0.62 ? 'Restless' : 'Stormy';
  }

  _updateShield(b, dt) {
    const sh = b.shield;
    sh.flash = Math.max(0, sh.flash - dt * 3);
    if (sh.target === null) return;
    const d = angDiff(sh.target, sh.angle);
    const stepA = CFG.shield.turnSpeed * dt;
    if (Math.abs(d) <= stepA) { sh.angle = sh.target; sh.target = null; }
    else sh.angle = wrapAngle(sh.angle + Math.sign(d) * stepA);
  }

  _updatePanels(dt) {
    const H = CFG.heat, k = 1 - Math.exp(-H.rate * dt);
    for (const p of this.panels) {
      if (!p.alive) continue;
      p.age += dt;
      p.theta = wrapAngle(p.ring.phase + p.off);
      p.hitFlash = Math.max(0, p.hitFlash - dt * 2.5);
      p.heat += (heatEq(p.r) - p.heat) * k;
      if (p.stray) {
        const d = p.ring.r - p.r;
        const s = CFG.stray.returnSpeed * dt;
        if (Math.abs(d) <= s) { p.r = p.ring.r; p.stray = false; this.events.push({ type: 'docked', panel: p }); }
        else p.r += Math.sign(d) * s;
      }
      if (p.heat >= 1) this._destroyPanel(p, 'burn');
    }
  }

  _destroyPanel(p, cause) {
    if (!p.alive) return;
    p.alive = false;
    const st = p.owner.stats;
    if (cause === 'burn') st.burned++;
    else st.collided++;
    this.events.push({ type: cause, r: p.r, theta: p.theta, panel: p, builder: p.owner });
  }

  _spawnDebris(r, theta, count) {
    const D = CFG.debris;
    for (let i = 0; i < count && this.debris.length < D.max; i++) {
      const dr = (this.rand() - 0.5) * 2 * D.spread;
      const rr = Math.max(CFG.star.radius + 0.6, r + dr);
      this.debris.push({
        id: this.nextId++, r: rr, theta: wrapAngle(theta + (this.rand() - 0.5) * 0.25),
        ecc: 0.82 + this.rand() * 0.36, // debris orbits are messy: a bit faster or slower than panels
        life: D.life * (0.7 + this.rand() * 0.3), alive: true, spin: this.rand() * TAU,
      });
    }
  }

  _updateDebris(dt) {
    const D = CFG.debris;
    for (const d of this.debris) {
      if (!d.alive) continue;
      d.life -= dt;
      d.r -= D.drift * dt;
      d.theta = wrapAngle(d.theta + omegaAt(d.r) * d.ecc * dt);
      d.spin += dt * 2;
      if (d.r < CFG.star.radius + 0.25) { d.alive = false; this.events.push({ type: 'debrisBurn', r: d.r, theta: d.theta }); continue; }
      if (d.life <= 0) { d.alive = false; continue; }
      for (const ring of this.rings) {
        if (Math.abs(ring.r - d.r) > D.hitBand) continue;
        for (const p of ring.panels) {
          if (!p.alive || p.stray) continue;
          if (Math.abs(angDiff(p.theta, d.theta)) * ring.r > D.hitDist) continue;
          d.alive = false;
          this._destroyPanel(p, 'collide');
          if (this.rand() < D.respawnChance) this._spawnDebris(p.r, p.theta, 1);
          break;
        }
        if (!d.alive) break;
      }
    }
  }

  _strayCollisions() {
    const w = CFG.panel.width * 0.9;
    for (const s of this.panels) {
      if (!s.alive || !s.stray) continue;
      for (const ring of this.rings) {
        if (ring === s.ring || Math.abs(ring.r - s.r) > CFG.stray.hitBand) continue;
        for (const p of ring.panels) {
          if (!p.alive || p.stray) continue;
          if (Math.abs(angDiff(p.theta, s.theta)) * ring.r > w) continue;
          const r = (p.r + s.r) / 2, th = s.theta;
          this._destroyPanel(s, 'collide');
          this._destroyPanel(p, 'collide');
          this._spawnDebris(r, th, CFG.debris.perCollision);
          break;
        }
        if (!s.alive) break;
      }
    }
  }

  _spawnFlare() {
    const F = CFG.flare, s = this.star.storm, R = this.rand;
    const gauss = (R() + R() + R() - 1.5) * 2; // roughly normal, sigma ~1
    const center = R() < F.regionBias ? wrapAngle(this.star.angle + gauss * F.regionSpread) : R() * TAU;
    const flare = {
      id: this.nextId++,
      center,
      half: lerp(F.widthMin, F.widthMax, s * (0.6 + 0.4 * R())) / 2,
      strength: lerp(F.strengthMin, F.strengthMax, s) * (0.9 + 0.2 * R()),
      warnTime: lerp(F.warnCalm, F.warnStorm, s),
      t: 0, phase: 'warn', front: CFG.star.radius, hits: 0, blocked: 0,
    };
    this.flares.push(flare);
    this.stats.flares++;
    this.events.push({ type: 'flareWarn', flare });
  }

  _updateFlares(dt) {
    const F = CFG.flare;
    this.nextFlareIn -= dt;
    if (this.nextFlareIn <= 0) {
      this._spawnFlare();
      this.nextFlareIn = lerp(F.intervalCalm, F.intervalStorm, this.star.storm) * (0.8 + 0.4 * this.rand());
    }
    for (const f of this.flares) {
      f.t += dt;
      if (f.phase === 'warn') {
        if (f.t >= f.warnTime) { f.phase = 'wave'; f.t = 0; this.events.push({ type: 'flareErupt', flare: f }); }
        continue;
      }
      if (f.phase !== 'wave') continue;
      const prev = f.front;
      f.front += F.speed * dt;
      for (const p of this.panels) {
        if (!p.alive || p.lastFlare === f.id || p.r <= prev || p.r > f.front) continue;
        if (Math.abs(angDiff(p.theta, f.center)) > f.half) continue;
        p.lastFlare = f.id;
        const guard = this.shieldAt(p.theta);
        if (guard) {
          f.blocked++;
          guard.stats.blocked++;
          guard.shield.flash = 1;
          this.events.push({ type: 'block', theta: p.theta, builder: guard, flare: f });
          continue;
        }
        f.hits++;
        p.owner.stats.hits++;
        p.hitFlash = 1;
        p.heat += f.strength * (CFG.heat.flareRef / p.r);
        if (p.heat >= 1) { this._destroyPanel(p, 'burn'); continue; }
        p.r += F.knock * f.strength;
        p.stray = true;
        this.events.push({ type: 'knock', panel: p });
      }
      if (f.front > CFG.orbit.maxR + 1.5) {
        f.phase = 'done';
        if (f.hits === 0 && f.blocked > 0) this.stats.flaresDeflected++;
        this.events.push({ type: 'flareEnd', flare: f });
      }
    }
  }

  _compact() {
    let dirty = false;
    for (const p of this.panels) if (!p.alive) { dirty = true; break; }
    if (dirty) {
      for (const p of this.panels) if (!p.alive && p.ring.occupied[p.slot] === p) p.ring.occupied[p.slot] = null;
      this.panels = this.panels.filter((p) => p.alive);
      for (const ring of this.rings) ring.panels = ring.panels.filter((p) => p.alive);
      for (const b of this.builders) b.panelCount = 0;
      for (const p of this.panels) p.owner.panelCount++;
    }
    if (this.rings.some((r) => r.panels.length === 0)) {
      for (const ring of this.rings) if (!ring.panels.length) this.events.push({ type: 'ringGone', ring });
      this.rings = this.rings.filter((r) => r.panels.length > 0);
    }
    if (this.debris.some((d) => !d.alive)) this.debris = this.debris.filter((d) => d.alive);
    if (this.flares.some((f) => f.phase === 'done')) this.flares = this.flares.filter((f) => f.phase !== 'done');
  }

  _computeLight() {
    const NB = CFG.bins, binR = this.binR, binP = this.binPanel;
    binR.fill(Infinity);
    binP.fill(null);
    for (const p of this.panels) {
      const hw = (p.ring.slotAngle * p.ring.r) / p.r / 2;
      // bins whose centres fall inside the panel's angular span
      const b0 = Math.ceil(((p.theta - hw) / TAU) * NB - 0.5);
      const b1 = Math.floor(((p.theta + hw) / TAU) * NB - 0.5);
      p.span = 0;
      p.binsOwned = 0;
      for (let b = b0; b <= b1; b++) {
        const i = ((b % NB) + NB) % NB;
        p.span++;
        if (p.r < binR[i]) { binR[i] = p.r; binP[i] = p; }
      }
    }
    for (const b of this.builders) { b.bins = 0; b.output = 0; }
    let covered = 0;
    const perBin = CFG.star.luminosity / NB;
    for (let i = 0; i < NB; i++) {
      const p = binP[i];
      if (!p) continue;
      covered++;
      p.binsOwned++;
      p.owner.bins++;
      p.owner.output += perBin * efficiency(p.heat);
    }
    this.capture = covered / NB;
    let power = 0;
    for (const p of this.panels) p.lit = p.span ? p.binsOwned / p.span : 0;
    for (const b of this.builders) {
      b.capture = b.bins / NB; // share of the light this builder catches
      b.share = b.output / CFG.star.luminosity; // sphere power: what the goal measures
      power += b.output;
    }
    this.power = power / CFG.star.luminosity;
  }

  demandAt(t) {
    const E = CFG.economy;
    return Math.min(E.demandMax, E.demandStart + E.demandGrowth * Math.max(0, t - E.grace));
  }

  _updateEconomy(dt) {
    const E = CFG.economy;
    const demand = this.demandAt(this.t);
    for (const b of this.builders) {
      b.demand = demand;
      b.upkeep = b.shield.plates * CFG.shield.upkeep;
      b.net = b.output - b.demand - b.upkeep;
      b.bank += b.net * dt;
      b.stats.harvested += b.output * dt;
      if (b.bank <= 0) b.bank = 0;
      if (b.bank <= 0 && b.net < 0) b.blackout = Math.min(1, b.blackout + dt / E.blackoutTime);
      else b.blackout = Math.max(0, b.blackout - dt / E.blackoutRecover);
    }
  }

  _checkEnd(dt) {
    const G = CFG.goal;
    for (const b of this.builders) {
      if (b.share >= G.capture) b.winHold += dt;
      else b.winHold = Math.max(0, b.winHold - dt * 2);
      if (b.winHold >= G.hold) {
        this.result = { winner: b, loser: null, reason: 'sphere', t: this.t };
        this.events.push({ type: 'end', result: this.result });
        return;
      }
      if (b.blackout >= 1) {
        this.result = { winner: null, loser: b, reason: 'blackout', t: this.t };
        this.events.push({ type: 'end', result: this.result });
        return;
      }
    }
  }
}

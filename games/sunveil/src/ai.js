// A builder AI that plays Sunveil through the same actions as the human (sim.placePanel,
// buyShield, aimShield, zap). Today it runs the attract-mode demo behind the menu and the
// balance tests; the next step is to drive a rival builder with it:
//
//   const sim = new Sim({ builders: [{ id: 'player', human: true }, { id: 'rival', name: 'Rival', shieldAngle: Math.PI }] });
//   const rivalAI = createBuilderAI(sim, sim.builders[1], { orbits: [3.8, 5.2, 6.6, 8.0] });
//   // every frame, before sim.step(dt): rivalAI.update(dt);
//
// Light goes to the innermost panel in each direction, so the AI already values directions
// another builder holds ("steal its light by shading it").
import { CFG } from './config.js';
import { TAU, angDiff, heatEq, panelYield, mulberry32 } from './sim.js';

export function createBuilderAI(sim, builder, opts = {}) {
  const o = {
    orbits: [3.9, 4.9, 5.9, 6.9, 7.9], // planned orbit radii, spaced wider than flare knockback
    think: 0.35, // seconds between decisions
    reserve: 0, // energy kept back
    maxPlates: 4,
    aimError: 0, // radians of random aim error (a weaker rival)
    reactionDelay: 0, // seconds before reacting to a new flare
    zap: true,
    samples: 28,
    ...opts,
  };
  let cooldown = 0;
  const rand = mulberry32((sim.seed * 7919 + builder.index * 104729) >>> 0); // own RNG: replays stay deterministic
  const seen = new Map(); // flare id -> time first seen

  function threatScore(f) {
    let count = 0, rSum = 0;
    for (const p of sim.panels) {
      if (p.owner !== builder || p.r < f.front) continue;
      if (Math.abs(angDiff(p.theta, f.center)) > f.half + 0.15) continue;
      count++;
      rSum += p.r;
    }
    if (!count) return 0;
    const warnLeft = f.phase === 'warn' ? f.warnTime - f.t : 0;
    const eta = warnLeft + Math.max(0, rSum / count - f.front) / CFG.flare.speed;
    return count / (1 + eta);
  }

  function aim() {
    if (!builder.shield.plates) return;
    let best = null, bestScore = 0;
    for (const f of sim.flares) {
      if (f.phase === 'done') continue;
      if (!seen.has(f.id)) seen.set(f.id, sim.t);
      if (sim.t - seen.get(f.id) < o.reactionDelay) continue;
      const s = threatScore(f);
      if (s > bestScore) { bestScore = s; best = f; }
    }
    const err = o.aimError ? (Math.sin(sim.t * 1.7 + builder.index) * o.aimError) : 0;
    if (best) sim.aimShield(builder, best.center + err);
    else sim.aimShield(builder, sim.star.angle); // rest facing the active region
  }

  /** Share of the starlight in a panel's span at (r, theta) that this builder does not catch yet. */
  function gainAt(r, theta) {
    const NB = CFG.bins, hw = CFG.panel.width / 2 / r;
    const b0 = Math.ceil(((theta - hw) / TAU) * NB - 0.5);
    const b1 = Math.floor(((theta + hw) / TAU) * NB - 0.5);
    let gain = 0, n = 0;
    for (let b = b0; b <= b1; b++) {
      const p = sim.binPanel[((b % NB) + NB) % NB];
      n++;
      if (!p || (p.owner !== builder && r < p.r)) gain++;
    }
    return n ? gain / n : 0;
  }

  /** Fill of the orbit at radius R (0..1), or 0 if there is none yet. */
  function fillAt(ring) { return ring ? ring.panels.length / ring.slots : 0; }

  /** Orbits worth considering: the plan (where it fits), plus orbits this builder already uses. */
  function candidateOrbits() {
    const list = [];
    for (const R of o.orbits) {
      const ring = sim.ringNear(R, CFG.orbit.snap);
      if (ring) { if (!list.includes(ring.r)) list.push(ring.r); continue; }
      if (!sim.ringNear(R, CFG.orbit.minSpacing)) list.push(R); // free space for a new orbit
    }
    for (const ring of sim.rings) {
      if (!list.includes(ring.r) && ring.panels.some((p) => p.owner === builder)) list.push(ring.r);
    }
    return list;
  }

  function placePanels() {
    for (let tries = 0; tries < 3; tries++) {
      // Long-run value of a panel on orbit R: the orbits inside it turn at other speeds, so on
      // average it is shaded by their fill. Prefer completing inner orbits, unless they are too hot.
      let bestR = null, bestValue = 0, bestRing = null;
      for (const R of candidateOrbits()) {
        const ring = sim.ringNear(R, 0.01);
        if (ring && ring.panels.length >= ring.slots) continue;
        if (heatEq(R) >= 0.95) continue;
        const cost = sim.panelCost(builder, R, ring);
        let open = 1;
        for (const other of sim.rings) if (other.r < R - 0.01) open *= 1 - fillAt(other);
        const risky = heatEq(R) >= 0.62 && builder.shield.plates < 2 && sim.star.storm > 0.3;
        const value = open * (panelYield(R) / cost) * (risky ? 0.4 : 1);
        if (value > bestValue) { bestValue = value; bestR = R; bestRing = ring; }
      }
      if (bestR === null || bestValue < 0.002) return;
      if (builder.bank - sim.panelCost(builder, bestR, bestRing) < o.reserve) return; // save up for the best orbit
      // pick the free slot that catches the most light right now
      let best = null, bestGain = -1;
      const n = bestRing ? bestRing.slots : o.samples;
      const start = rand() * TAU;
      for (let i = 0; i < n; i++) {
        if (bestRing && bestRing.occupied[i]) continue;
        const th = bestRing ? bestRing.phase + i * bestRing.slotAngle : start + (i / n) * TAU;
        const g = gainAt(bestR, th);
        if (g > bestGain) { bestGain = g; best = th; }
      }
      if (best === null) return;
      const pv = sim.placePanel(builder, bestR, best);
      if (!pv.ok) return;
    }
  }

  function buyShields() {
    if (builder.panelCount < 6 || sim.t < CFG.flare.firstAt - 12) return;
    const s = sim.star.storm;
    const want = Math.min(o.maxPlates, s < 0.33 ? 1 : s < 0.62 ? 2 : 3 + (s > 0.85 ? 1 : 0));
    if (builder.shield.plates >= want) return;
    if (builder.net < CFG.shield.upkeep) return;
    if (builder.bank >= sim.shieldCost(builder) + 10) sim.buyShield(builder);
  }

  function zapThreats() {
    let zaps = 0;
    for (const d of sim.debris) {
      if (zaps >= 2 || builder.bank < CFG.debris.zapCost + 15) return;
      if (!d.alive) continue;
      const near = sim.rings.some((ring) => Math.abs(ring.r - d.r) < 0.45 && ring.panels.some((p) => p.owner === builder));
      if (near) { sim.zap(builder, d); zaps++; }
    }
  }

  return {
    builder,
    options: o,
    update(dt) {
      aim();
      cooldown -= dt;
      if (cooldown > 0) return;
      cooldown = o.think;
      if (o.zap) zapThreats();
      buyShields();
      placePanels();
      if (seen.size > 64) seen.clear();
    },
  };
}

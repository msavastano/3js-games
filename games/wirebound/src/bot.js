// A simple autoplayer, used by the tests to play whole levels (and by "Watch the demo").
// It reads the same game state the screen shows and answers with the same intent a player
// produces: move, attack, heavy, jump, dash. It is not clever, just steady: line up in depth,
// hit, step out of telegraphed attacks, jump shockwaves, grab health when hurt.
import { WEAPONS, CFG } from './config.js';

const S = { t: 0, atkT: 0, heavyN: 0, dodgeZ: 0, dodgeT: 0 };

export function resetBot() { Object.assign(S, { t: 0, atkT: 0, heavyN: 0, dodgeZ: 0, dodgeT: 0 }); }

export function botIntent(G, out, dt) {
  out.mx = 0; out.mz = 0; out.attack = false; out.heavy = false; out.jump = false; out.dash = false;
  const h = G.hero;
  if (!h || h.state === 'dead' || h.state === 'victory' || G.phase === 'clear' || G.phase === 'over') return out;
  S.t += dt; S.atkT -= dt; S.dodgeT -= dt;
  const reach = WEAPONS[h.weapon].reach;

  // 1. threats: beams on our lane, shockwaves to jump, markers to leave
  let threatZ = null;
  for (const z of G.hazards) {
    if (z.kind === 'beam' && z.t < z.warn + z.fire && Math.abs(h.z - z.z) < 1.0) threatZ = z.z;
    if (z.kind === 'ring') {
      const d = Math.hypot(h.x - z.x, (h.z - z.z) * 1.25);
      if (d - z.r > 0 && d - z.r < 1.1 && h.y <= 0) out.jump = true;
    }
    if (z.kind === 'marker' && !z.exploded && Math.hypot(h.x - z.x, h.z - z.z) < z.r + 0.8) {
      out.mx = Math.sign(h.x - z.x) || 1; out.mz = Math.sign(h.z - z.z) || 1;
      return out;
    }
  }
  if (threatZ !== null) {
    out.mz = h.z > threatZ ? 1 : -1;
    if (h.z > CFG.band.zMax - 0.6) out.mz = -1;
    if (h.z < CFG.band.zMin + 0.6) out.mz = 1;
    return out;
  }
  for (const p of G.projectiles) {
    if (p.owner !== 'enemy') continue;
    const coming = Math.sign(h.x - p.x) === Math.sign(p.vx) && Math.abs(h.x - p.x) < 4;
    if (coming && Math.abs(p.z - h.z) < 0.6) { out.mz = h.z > -0.9 ? -1 : 1; break; }
  }

  // 2. a step out of the lane of an enemy about to hit us
  if (S.dodgeT > 0) { out.mz = S.dodgeZ; }
  else {
    for (const e of G.enemies) {
      if (e.state === 'dead') continue;
      const winding = e.state === 'windup' || e.state === 'aim' || e.state === 'comboWind' || (e.state === 'charge' && !e.chargeDir);
      if (!winding) continue;
      const reachE = e.isBoss ? e.def.reach + 1 : (e.def.reach ?? 7) + 0.8;
      if (Math.abs(e.x - h.x) < reachE && Math.abs(e.z - h.z) < 0.9 && e.t > 0.15) {
        S.dodgeZ = h.z > -0.9 ? -1 : 1; S.dodgeT = 0.38;
        out.mz = S.dodgeZ;
        break;
      }
    }
  }

  // 3. pick a target
  let tx = null, tz = null, fight = null;
  if (G.shard && !G.shard.taken) { tx = G.shard.x; tz = G.shard.z; }
  if (tx === null && h.hp < h.maxHp * 0.55) {
    for (const p of G.pickups) if ((p.kind === 'health' || p.kind === 'feast') && Math.abs(p.x - h.x) < 14) { tx = p.x; tz = p.z; break; }
  }
  if (tx === null) {
    let best = 1e9;
    for (const e of G.enemies) {
      if (e.state === 'dead' || !e.entered) continue;
      const d = Math.abs(e.x - h.x) + Math.abs(e.z - h.z) * 2 + (e.isBoss ? 0 : 0);
      if (d < best) { best = d; fight = e; }
    }
    if (fight) {
      const side = h.x < fight.x ? -1 : 1;
      const r = reach * 0.75 + fight.radius;
      tx = fight.x + side * r; tz = fight.z;
    }
  }
  if (tx === null) {
    for (const p of G.pickups) {
      if (p.kind === 'weapon' && WEAPONS[p.weaponId].tier > WEAPONS[h.weapon].tier && Math.abs(p.x - h.x) < 30) { tx = p.x; tz = p.z; break; }
      if (p.kind !== 'weapon' && p.kind !== 'health' && p.kind !== 'feast' && Math.abs(p.x - h.x) < 10) { tx = p.x; tz = p.z; break; }
    }
  }
  let crate = null;
  if (tx === null) {
    for (const c of G.crates) if (c.hp > 0 && c.x > h.x - 3 && c.x - h.x < 14) { crate = c; tx = c.x - reach * 0.7; tz = c.z; break; }
  }
  if (tx === null) { tx = h.x + 6; tz = (CFG.band.zMin + CFG.band.zMax) / 2; }

  const dx = tx - h.x, dz = tz - h.z;
  if (S.dodgeT <= 0 && out.mz === 0) out.mz = Math.abs(dz) > 0.12 ? Math.sign(dz) * Math.min(1, Math.abs(dz) * 2) : 0;
  out.mx = Math.abs(dx) > 0.2 ? Math.sign(dx) * Math.min(1, Math.abs(dx)) : 0;

  // 4. attack when lined up
  const target = fight ?? crate;
  if (target) {
    const ddx = target.x - h.x, ddz = Math.abs(target.z - h.z);
    const inReach = Math.abs(ddx) < reach + (target.radius ?? 0.5) + 0.2 && ddz < 0.45;
    if (inReach) {
      if (Math.sign(ddx) !== h.facing && Math.abs(ddx) > 0.2) out.mx = Math.sign(ddx);
      else if (S.atkT <= 0) {
        S.heavyN++;
        if (S.heavyN % 5 === 0) out.heavy = true; else out.attack = true;
        S.atkT = 0.09;
      }
    }
    // flyers: jump attack when they hover over us
    if (fight && fight.def.kind === 'flyer' && Math.abs(ddx) < reach + 0.4 && ddz < 0.6 && fight.y > 1.6 && h.y <= 0 && S.atkT <= 0) {
      out.jump = true; S.atkT = 0.3;
    }
    if (h.y > 0.6 && fight && Math.abs(ddx) < reach + 0.6) out.attack = true;
  }
  return out;
}

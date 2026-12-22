// A simple player: used for balance tests in node and for the fight behind the title screen.
export class Bot {
  constructor(skill = 0.6, seed = 1) { this.skill = skill; this.s = seed; this.wait = 0; this.think = 0; this.dodge = 0; this.plan = null; }
  rnd() { this.s = (this.s * 16807) % 2147483647; return this.s / 2147483647; }
  input(g, dt) {
    const i = { mx: 0, mz: 0, light: false, heavy: false, jump: false, dash: false, special: false, swap: false }, h = g.hero; this.wait -= dt; this.dodge -= dt;
    if (h.state === 'dead' || g.state !== 'play') return i;
    // danger: about to be hit?
    let danger = null; const danT = 0.17;
    for (const z of g.hazards) { if (!z.dmg) continue; const left = z.delay - z.t, d = Math.hypot(h.x - z.x, h.z - z.z); if (z.type === 'ring') { if (left < 0.04 && d < z.r + 0.4 && Math.abs(0.5 + Math.max(0, -left) * 8.5 - d) < 1.5) danger = { jump: 1 }; } else if (left > -0.05 && left < 0.32 && (z.type === 'circle' ? d < z.r + 0.2 : Math.abs(h.z - z.z) < z.w + 0.2)) danger = { x: z.type === 'circle' ? h.x - z.x : 0, z: z.type === 'lane' ? (h.z > z.z ? 1 : -1) : h.z - z.z }; }
    for (const e of g.enemies) if (e.state === 'attack' && e.mv.dmg && e.mv.wind - e.t < danT && e.t < e.mv.wind + e.mv.hit && !e.did) { const dx = (h.x - e.x) * e.face; if (dx > -0.6 && dx < e.mv.reach + (e.mv.step ?? 0) * e.mv.hit + 0.5 && Math.abs(h.z - e.z) < e.mv.depth + 0.2) danger = { x: -e.face * 0.6, z: h.z > e.z ? 1 : -1 }; }
    for (const s of g.shots) if (s.team !== 'hero' && (h.x - s.x) * s.vx > 0 && Math.abs(h.x - s.x) < 1.9 && Math.abs(h.z - s.z) < 0.7) danger = { x: 0, z: h.z > s.z ? 1 : -1 };
    if (danger && this.dodge <= 0) { this.dodge = 0.35; if (this.rnd() < this.skill) { if (danger.jump) { i.jump = true; return i; } i.mx = danger.x; i.mz = danger.z * (h.z > 2.2 ? -1 : h.z < -3 ? -1 : 1) || 1; i.dash = true; return i; } }
    // pickups
    let goal = null, best = 1e9; for (const p of g.pickups) { const d = Math.hypot(p.x - h.x, p.z - h.z); const need = p.kind !== 'heart' || h.hp < 75; if (need && d < best && (!g.alive.length || h.hp < 45 || d < 2.5)) { best = d; goal = p; } }
    for (const p of g.props) if (!goal && p.hp > 0 && !g.alive.length && Math.abs(p.x - h.x) < 5 && p.x > g.bounds[0]) { goal = { x: p.x - 0.8, z: p.z, hit: 1 }; best = Math.hypot(goal.x - h.x, p.z - h.z); }
    if (goal && !(goal.hit && best < 0.7)) { i.mx = goal.x - h.x; i.mz = goal.z - h.z; const l = Math.hypot(i.mx, i.mz) || 1; i.mx /= l; i.mz /= l; return i; }
    if (goal?.hit) { h.face = 1; i.mx = 0.3; i.light = this.wait <= 0; if (i.light) this.wait = 0.3; return i; }
    const A = g.alive.filter((e) => e.state !== 'spawn' || e.t > 0.4); if (!A.length) { if (!g.lock) i.mx = 1; return i; }
    let t = null, bs = 1e9; for (const e of A) { const s = Math.abs(e.x - h.x) + Math.abs(e.z - h.z) * 1.4 + (e.state === 'down' ? 3 : 0) + (e.guard > 0 ? 1.5 : 0) - (e.d.ranged ? 0.8 : 0); if (s < bs) { bs = s; t = e; } }
    const dx = t.x - h.x, dz = t.z - h.z, reach = g.weapon.len + 0.75 + t.r;
    const near = A.filter((e) => Math.hypot(e.x - h.x, e.z - h.z) < 4.5).length; if (h.special >= 100 && (near >= 3 || t.boss || h.hp < 35)) { i.special = true; return i; }
    if (Math.abs(dx) > reach * 0.95) i.mx = Math.sign(dx); else if (Math.abs(dx) < 0.5) i.mx = -Math.sign(dx) * 0.4; else i.mx = Math.sign(dx) * 0.16; if (Math.abs(dz) > 0.35) i.mz = Math.sign(dz) * Math.min(1, Math.abs(dz) * 2);
    if (Math.abs(dx) < reach + 0.5 && Math.abs(dz) < 0.9 && this.wait <= 0) { i.mx = Math.sign(dx) * 0.3; this.wait = 0.10 + (1 - this.skill) * 0.28 * this.rnd(); if (t.guard > 0 || (h.idx >= 2 && this.rnd() < 0.5) || (this.rnd() < 0.08 && !t.boss)) i.heavy = true; else i.light = true; if (t.y > 1 && h.state === 'attack' && h.mv?.launch) i.jump = true; }
    return i;
  }
}

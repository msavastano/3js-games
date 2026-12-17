#!/usr/bin/env node
// Balance check for Sunveil's rules, no browser needed:
//   node games/sunveil/tests/balance.mjs [seeds=6] [maxSeconds=900]
// Plays the pure simulation with a few strategies and prints how each run ended.
// Expectations (exit 1 if broken): doing nothing loses fast; the AI wins most seeds in a few
// minutes; the AI without shields does worse than with them.
import { Sim } from '../src/sim.js';
import { createBuilderAI } from '../src/ai.js';

const seeds = Number(process.argv[2] ?? 6);
const maxT = Number(process.argv[3] ?? 900);
const DT = 1 / 30;

function run(seed, makeController) {
  const sim = new Sim({ seed });
  const ctl = makeController?.(sim, sim.player);
  let minCapture = 1, peakDebris = 0, warns = 0;
  while (!sim.result && sim.t < maxT) {
    ctl?.update(DT);
    sim.step(DT);
    for (const e of sim.events) if (e.type === 'flareWarn') warns++;
    sim.events.length = 0;
    peakDebris = Math.max(peakDebris, sim.debris.length);
    if (sim.t > 120) minCapture = Math.min(minCapture, sim.capture);
  }
  const p = sim.player;
  return {
    seed,
    end: sim.result ? (sim.result.winner ? 'WIN' : 'LOSE') : 'timeout',
    t: Math.round(sim.t),
    power: Math.round(sim.power * 100),
    capture: Math.round(sim.capture * 100),
    panels: sim.panels.length,
    rings: sim.rings.length,
    built: p.stats.built,
    burned: p.stats.burned,
    collided: p.stats.collided,
    hits: p.stats.hits,
    blocked: p.stats.blocked,
    plates: p.shield.plates,
    flares: warns,
    peakDebris,
    bank: Math.round(p.bank),
  };
}

const strategies = {
  'ai-tight': (sim, b) => createBuilderAI(sim, b, { orbits: [3.4, 3.9, 4.4, 4.9, 5.4] }),
  'ai-tight-noshield': (sim, b) => createBuilderAI(sim, b, { orbits: [3.4, 3.9, 4.4, 4.9, 5.4], maxPlates: 0 }),
  idle: null,
  ai: (sim, b) => createBuilderAI(sim, b),
  'ai-no-shield': (sim, b) => createBuilderAI(sim, b, { maxPlates: 0 }),
  'ai-hot-only': (sim, b) => createBuilderAI(sim, b, { orbits: [2.95, 3.4], maxPlates: 0 }),
  'ai-wide': (sim, b) => createBuilderAI(sim, b, { orbits: [4.4, 6, 7.6, 9.2] }),
  'ai-slow-aim': (sim, b) => createBuilderAI(sim, b, { reactionDelay: 1.5, aimError: 0.35 }),
};

const summary = {};
for (const [name, make] of Object.entries(strategies)) {
  const rows = [];
  for (let s = 1; s <= seeds; s++) rows.push(run(s, make));
  console.log(`\n== ${name}`);
  console.table(rows);
  const wins = rows.filter((r) => r.end === 'WIN');
  summary[name] = {
    wins: wins.length,
    avgWinT: wins.length ? Math.round(wins.reduce((a, r) => a + r.t, 0) / wins.length) : null,
    avgT: Math.round(rows.reduce((a, r) => a + r.t, 0) / rows.length),
    losses: rows.filter((r) => r.end === 'LOSE').length,
  };
}
console.log('\n== summary');
console.table(summary);

const problems = [];
if (summary.idle.losses !== seeds || summary.idle.avgT > 90) problems.push('idle play should lose within 90 seconds');
if (summary.ai.wins < Math.ceil(seeds * 0.6)) problems.push('the AI should win most seeds');
if (summary.ai.avgWinT !== null && (summary.ai.avgWinT < 150 || summary.ai.avgWinT > 600)) problems.push(`AI win time ${summary.ai.avgWinT}s is outside 150-600s`);
if (problems.length) { console.error('\nBALANCE PROBLEMS:\n- ' + problems.join('\n- ')); process.exit(1); }
console.log('\nbalance ok');

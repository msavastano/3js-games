// The bot plays every era in node, without a browser. Usage: node tests/balance.mjs [runs] [skill] [difficulty]
import { Game } from '../src/game.js';
import { Bot } from '../src/bot.js';
import { ERAS } from '../src/eras.js';

const runs = +(process.argv[2] ?? 8), skill = +(process.argv[3] ?? 0.6), difficulty = process.argv[4] ?? 'normal';
let bad = 0;
for (let e = 0; e < ERAS.length; e++) {
  const R = [];
  for (let r = 0; r < runs; r++) {
    let g = new Game(e, { seed: 11 + r * 97, difficulty }), retries = 0, bossT = 0, t = 0; const bot = new Bot(skill, 5 + r * 13);
    while (g.state !== 'won' && t < 1500 && retries < 8) { g.update(1 / 60, bot.input(g, 1 / 60)); t += 1 / 60; if (g.boss) bossT += 1 / 60; for (const v of [g.hero.x, g.hero.z, g.hero.hp, ...g.enemies.flatMap((q) => [q.x, q.z, q.hp])]) if (!Number.isFinite(v)) throw new Error('not a number in ' + ERAS[e].id); g.events.length = 0; if (g.state === 'lost') { retries++; bossT = 0; g = new Game(e, { ...g.checkpoint() }); } }
    R.push({ won: g.state === 'won', t: g.stats.time, bossT, deaths: g.stats.deaths, retries, taken: g.stats.taken, best: g.stats.best, grade: g.grade().letter, at: g.next });
  }
  const av = (k) => (R.reduce((s, x) => s + x[k], 0) / R.length).toFixed(1), won = R.filter((x) => x.won).length; if (won < runs) bad++;
  console.log(`${ERAS[e].name.padEnd(17)} won ${won}/${runs}  time ${av('t')}s  boss ${av('bossT')}s  deaths ${av('deaths')}  game overs ${av('retries')}  damage ${av('taken')}  best combo ${av('best')}  grades ${R.map((x) => x.grade).join('')}`);
}
process.exit(bad ? 1 : 0);

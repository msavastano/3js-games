#!/usr/bin/env node
// Balance check: the autoplayer plays every era several times with different seeds, faster than
// real time (rules only, no drawing). Prints win rate, time, deaths and damage per era.
//   node games/wirebound/tests/balance.mjs [--runs N]
// Targets: the bot clears every era most of the time, needs 2-6 minutes, and does take damage.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, normalize, sep, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const runsArg = process.argv.indexOf('--runs');
const RUNS = runsArg > 0 ? Number(process.argv[runsArg + 1]) : 4;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  try {
    let file = normalize(join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403).end(); return; }
    if ((await stat(file).catch(() => null))?.isDirectory()) file = join(file, 'index.html');
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' }).end(await readFile(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(url);
await page.waitForFunction(() => window.__game, null, { timeout: 30000 });

let failed = false;
const NLEVELS = await page.evaluate(() => window.__game.levelCount);
const FROM = process.argv.includes("--from") ? Number(process.argv[process.argv.indexOf("--from") + 1]) : 0;
for (let level = FROM; level < NLEVELS; level++) {
  const rows = [];
  for (let run = 0; run < RUNS; run++) {
    const r = await page.evaluate(({ level, run }) => {
      const g = window.__game;
      g.start(level);
      g.G.hero.lives = 3;
      const res = g.debug.simulate(900);
      const G = g.G;
      return { ...res, deaths: G.deaths, dmg: G.damageTaken, kills: G.kills, combo: G.maxCombo, score: G.score, bossHp: G.boss ? Math.max(0, G.boss.hp) : null };
    }, { level, run });
    rows.push(r);
  }
  const wins = rows.filter((r) => r.phase === 'clear').length;
  const avg = (k) => (rows.reduce((s, r) => s + (r[k] ?? 0), 0) / rows.length).toFixed(1);
  console.log(`Era ${level + 1}: cleared ${wins}/${RUNS} · avg time ${avg('t')}s · deaths ${avg('deaths')} · damage ${avg('dmg')} · kills ${avg('kills')} · best combo ${avg('combo')}`);
  for (const r of rows) console.log(`   ${r.phase.padEnd(5)} t=${r.t.toFixed(0)}s zone=${r.zone} x=${r.x.toFixed(0)} weapon=${r.weapon} deaths=${r.deaths} dmg=${r.dmg} bossHp=${r.bossHp}`);
  if (wins === 0) failed = true;
}
if (errors.length) { console.log('ERRORS:', errors.slice(0, 5)); failed = true; }
await browser.close();
server.close();
process.exit(failed ? 1 : 0);

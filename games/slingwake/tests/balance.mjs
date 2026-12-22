#!/usr/bin/env node
// Fast-forwards whole matches in a headless browser to check difficulty (needs Playwright):
//   node games/slingwake/tests/balance.mjs [matches per level, default 10]
// "bot" has a good autopilot flying your captain; "idle" leaves the captain drifting.
// Wanted: the bot wins most early matches and roughly half the final; idling always loses.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), N = Number(process.argv[2]) || 10;
const server = createServer(async (q, r) => { const f = join(root, new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html')); try { if (!f.startsWith(root + sep)) throw 0; const b = await readFile(f); r.writeHead(200, { 'Content-Type': extname(f) === '.js' ? 'text/javascript' : 'text/html' }).end(b); } catch { r.writeHead(404).end(); } });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: 320, height: 200 } });
await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__game?.state === 'menu', null, { timeout: 45000 }); await page.evaluate(() => __game.debug.halt());
const rows = [];
for (const level of [0, 1, 2]) for (const mode of ['bot', 'idle']) rows.push(await page.evaluate(({ level, mode, N }) => {
  const { Match, LEVELS } = __game.debug, n = mode === 'idle' ? Math.min(N, 4) : N; let wins = 0, a = 0, b = 0, t = 0, kos = 0, outs = 0;
  for (let i = 0; i < n; i++) { const m = new Match(LEVELS[level], { bot: mode === 'bot' }); if (mode === 'idle') m.player.brain = null; while (m.phase !== 'over' && m.time < 500) { m.step(1 / 60); m.events.length = 0; } wins += m.winner === 0; a += m.score[0]; b += m.score[1]; t += m.time; kos += m.player.kos; outs += m.player.outs; }
  const f = (x) => +(x / n).toFixed(1); return { level: LEVELS[level].arena, mode, wins: `${wins}/${n}`, score: `${f(a)} to ${f(b)}`, seconds: f(t), playerKOs: f(kos), playerOuts: f(outs), w: wins / n };
}, { level, mode, N }));
console.table(rows.map(({ w, ...r }) => r)); await browser.close(); server.close();
const ok = rows.every((r) => (r.mode === 'idle' ? r.w <= 0.25 : r.w >= 0.3)); console.log(ok ? 'BALANCE OK' : 'BALANCE OFF'); process.exit(ok ? 0 : 1);

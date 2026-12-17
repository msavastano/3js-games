#!/usr/bin/env node
// Scripted browser playtest for Sunveil (needs Playwright):
//   node games/sunveil/tests/playtest.mjs [--out DIR]
// Plays through real clicks and keys, then uses the test hook to fast-forward, and saves
// screenshots of: first panels, the placement tooltip, a flare warning, a grown swarm,
// the blackout screen, the win screen and a phone layout. Fails on any page error.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, stat, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, resolve, normalize, sep, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outArg = process.argv.indexOf('--out');
const out = resolve(outArg > 0 ? process.argv[outArg + 1] : 'playtest-out');
await mkdir(out, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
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
const errors = [];
const results = {};
const check = (name, ok, detail = '') => { results[name] = { ok: !!ok, detail }; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`); };

async function openPage(contextOpts) {
  const ctx = await browser.newContext(contextOpts);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  await page.goto(url);
  await page.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  return { ctx, page };
}
const shot = (page, name) => page.screenshot({ path: join(out, `${name}.png`) });
const g = (page, expr, arg) => page.evaluate(expr, arg);

// ---------------------------------------------------------------- desktop: real clicks
{
  const { ctx, page } = await openPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await shot(page, '01-menu');
  await page.click('button[data-action="start"]');
  await page.waitForTimeout(400);
  check('start by click', (await g(page, () => __game.state)) === 'playing');

  // click six spots on an orbit at r = 4.3
  for (let i = 0; i < 6; i++) {
    const p = await g(page, (i) => __game.screenOf(4.3, 0.3 + i * 0.25), i);
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(120);
  }
  const placed = await g(page, () => ({ panels: __game.panels, rings: __game.rings }));
  check('clicks place panels on one orbit', placed.panels >= 4 && placed.rings === 1, JSON.stringify(placed));

  // an overlapping orbit is refused
  const before = await g(page, () => __game.panels);
  const bad = await g(page, () => __game.screenOf(4.65, 2.5));
  await page.mouse.click(bad.x, bad.y);
  await page.waitForTimeout(150);
  check('overlapping orbit refused', (await g(page, () => __game.panels)) === before);

  // hover tooltip
  const hov = await g(page, () => __game.screenOf(6.2, -1.2));
  await page.mouse.move(hov.x, hov.y);
  await page.waitForTimeout(300);
  check('tooltip shows on hover', await page.isVisible('#tooltip.show'));
  await shot(page, '02-first-panels-tooltip');

  // shield: earn enough, buy with B, turn with D
  await g(page, () => __game.fastForward(12));
  await page.keyboard.press('KeyB');
  await page.waitForTimeout(150);
  const a0 = await g(page, () => __game.shieldAngle);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyD');
  const a1 = await g(page, () => __game.shieldAngle);
  check('B buys a shield plate', (await g(page, () => __game.plates)) === 1);
  check('D turns the shield', Math.abs(a1 - a0) > 0.2, `${a0.toFixed(2)} -> ${a1.toFixed(2)}`);

  // pause / resume
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(150);
  const tPaused = await g(page, () => __game.time);
  await page.waitForTimeout(500);
  check('P pauses', (await g(page, () => __game.state)) === 'paused' && Math.abs((await g(page, () => __game.time)) - tPaused) < 0.01);
  await page.keyboard.press('KeyP');

  // let the AI grow the swarm, then wait for a flare warning
  await g(page, () => { __game.autoplay(true); __game.fastForward(110); });
  for (let i = 0; i < 80; i++) {
    const warn = await g(page, () => __game.getSim().flares.some((f) => f.phase === 'warn' && f.t > f.warnTime * 0.4));
    if (warn) break;
    await g(page, () => __game.fastForward(0.25));
  }
  await page.waitForTimeout(200);
  await page.mouse.move(5, 400);
  await shot(page, '03-flare-warning');
  check('flare warning shown', await page.isVisible('#flarewarn.show'));
  // and the wave
  await page.waitForTimeout(1600);
  await shot(page, '04-flare-wave');

  await g(page, () => __game.fastForward(70));
  await page.waitForTimeout(300);
  await shot(page, '05-grown-swarm');
  const mid = await g(page, () => ({ power: __game.power, panels: __game.panels, rings: __game.rings, drawCalls: __game.drawCalls, triangles: __game.triangles, state: __game.state }));
  check('swarm grows', mid.panels > 25, JSON.stringify(mid));
  check('draw calls under budget', mid.drawCalls < 80, `${mid.drawCalls}`);

  // win
  await g(page, () => __game.fastForward(700));
  await page.waitForTimeout(500);
  const won = await g(page, () => ({ state: __game.state, power: __game.power }));
  check('autoplay reaches the win screen', won.state === 'over' && (await page.textContent('#over-title')).includes('complete'), JSON.stringify(won));
  await shot(page, '06-win');

  // lose: restart with Enter, do nothing
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  check('restart resets', (await g(page, () => ({ s: __game.state, p: __game.panels }))).p === 0);
  await g(page, () => __game.fastForward(120));
  await page.waitForTimeout(400);
  check('idle play blacks out', (await g(page, () => __game.state)) === 'over' && (await page.textContent('#over-title')).includes('Blackout'));
  await shot(page, '07-blackout');
  await page.click('button[data-action="restart"]');
  await page.waitForTimeout(200);
  check('play again by click', (await g(page, () => __game.state)) === 'playing');
  await ctx.close();
}

// ---------------------------------------------------------------- phone: taps
{
  const { ctx, page } = await openPage({ ...devices['iPhone 13'] });
  await shot(page, '08-phone-menu');
  await page.tap('button[data-action="start"]');
  await page.waitForTimeout(300);
  for (let i = 0; i < 4; i++) {
    const p = await g(page, (i) => __game.screenOf(5, 1 + i * 0.2), i);
    await page.touchscreen.tap(p.x, p.y);
    await page.waitForTimeout(150);
  }
  check('taps place panels', (await g(page, () => __game.panels)) >= 3, `${await g(page, () => __game.panels)}`);
  await g(page, () => __game.fastForward(15));
  await page.tap('#buy-shield');
  await page.waitForTimeout(150);
  const near = await g(page, () => __game.screenOf(2.0, Math.PI));
  await page.touchscreen.tap(near.x, near.y);
  await page.waitForTimeout(2600);
  const ang = await g(page, () => __game.getSim().shieldCenter(__game.getSim().player));
  check('tap near star aims the shield', Math.abs(Math.atan2(Math.sin(ang - Math.PI), Math.cos(ang - Math.PI))) < 0.2, ang.toFixed(2));
  await g(page, () => { __game.autoplay(true); __game.fastForward(150); });
  await page.waitForTimeout(400);
  await shot(page, '09-phone-playing');
  await ctx.close();
}

await browser.close();
server.close();
const ok = errors.length === 0 && Object.values(results).every((r) => r.ok);
await writeFile(join(out, 'playtest.json'), JSON.stringify({ ok, results, errors }, null, 2));
if (errors.length) console.log('ERRORS:\n' + errors.join('\n'));
console.log(ok ? 'playtest ok' : 'playtest FAILED');
process.exit(ok ? 0 : 1);

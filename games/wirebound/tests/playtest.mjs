#!/usr/bin/env node
// Scripted browser playtest for Wirebound (needs Playwright):
//   node games/wirebound/tests/playtest.mjs [--out DIR]
// Plays with real key presses and clicks, then uses the test hook to fast-forward, and saves
// screenshots of: the menu, the era card, a fight in each era, a weapon pickup, each boss, the
// clear screen, game over + retry, pause, and a phone in landscape and portrait.
// Fails on any page error or failed check.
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
  await page.waitForTimeout(1500);
  return { ctx, page };
}
const shot = (page, name) => page.screenshot({ path: join(out, `${name}.png`) });
const g = (page, expr, arg) => page.evaluate(expr, arg);
async function hold(page, key, ms) { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); }
async function tap(page, key, times = 1, gap = 90) { for (let i = 0; i < times; i++) { await page.keyboard.press(key); await page.waitForTimeout(gap); } }

// ---------------------------------------------------------------- desktop: real input
{
  const { ctx, page } = await openPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await shot(page, '01-menu');
  check('menu shows', (await g(page, () => __game.state)) === 'menu');
  await page.click('button[data-action="play"]');
  await page.waitForTimeout(500);
  check('play opens the era card', (await g(page, () => __game.state)) === 'story');
  await shot(page, '02-era-card');
  await page.keyboard.press('Space');
  await page.waitForTimeout(400);
  check('space starts the fight', (await g(page, () => __game.state)) === 'playing');

  // walk right into the first encounter
  const x0 = await g(page, () => __game.x);
  await hold(page, 'KeyD', 2600);
  const x1 = await g(page, () => __game.x);
  check('walk right', x1 > x0 + 4, `${x0.toFixed(1)} → ${x1.toFixed(1)}`);
  await hold(page, 'KeyW', 300);
  const z1 = await g(page, () => __game.z);
  check('move in depth', z1 < -0.9, `z=${z1.toFixed(2)}`);
  await tap(page, 'Space');
  await page.waitForTimeout(150);
  // fight: attack toward the nearest enemy for a few seconds
  let hits = 0;
  for (let i = 0; i < 40 && hits < 3; i++) {
    const s = await g(page, () => {
      const G = __game.G, h = G.hero;
      const e = G.enemies.filter((e) => e.state !== 'dead' && e.entered).sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))[0];
      return e ? { dx: e.x - h.x, dz: e.z - h.z } : null;
    });
    if (s) {
      if (Math.abs(s.dz) > 0.3) await hold(page, s.dz < 0 ? 'KeyW' : 'KeyS', Math.min(250, Math.abs(s.dz) * 220));
      if (Math.abs(s.dx) > 1.6) await hold(page, s.dx > 0 ? 'KeyD' : 'KeyA', Math.min(300, (Math.abs(s.dx) - 1.2) * 150));
      else { if ((s.dx > 0) !== ((await g(page, () => __game.G.hero.facing)) > 0)) await tap(page, s.dx > 0 ? 'KeyD' : 'KeyA', 1, 30); await tap(page, 'KeyJ', 3, 110); }
    } else await hold(page, 'KeyD', 300);
    hits = await g(page, () => __game.G.maxCombo);
    if (i === 8) await shot(page, '03-first-fight');
  }
  check('attacks land', hits >= 2, `best combo ${hits}`);
  await tap(page, 'KeyK');
  await page.waitForTimeout(300);
  await tap(page, 'ShiftLeft');
  await page.waitForTimeout(200);

  // pause and resume
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(250);
  check('pause', (await g(page, () => __game.state)) === 'paused');
  await shot(page, '04-paused');
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(200);
  check('resume', (await g(page, () => __game.state)) === 'playing');

  // fast-forward to the first weapon pedestal and walk onto it
  await g(page, () => { __game.debug.simulate(60, { stopOn: (G) => G.zoneIdx >= 1 && !G.lock }); });
  await g(page, () => { const G = __game.G; const p = G.pickups.find((p) => p.kind === 'weapon'); G.hero.x = p.x - 2.2; G.hero.z = p.z; G.hero.invuln = 2; });
  await page.waitForTimeout(400);
  await shot(page, '05-weapon-pedestal');
  // software rendering is slow, so hold the key until the pickup happens (game time runs slower than real time)
  await page.keyboard.down('KeyD');
  await page.waitForFunction(() => __game.weapon === 'ironSword', null, { timeout: 8000 }).catch(() => {});
  await page.keyboard.up('KeyD');
  await page.waitForTimeout(300);
  const w = await g(page, () => __game.weapon);
  check('pick up a better weapon', w === 'ironSword', w);
  await shot(page, '06-weapon-get');

  // era 1 mid-fight with the bot driving (real time), then the boss
  await g(page, () => { __game.debug.simulate(120, { stopOn: (G) => G.zoneIdx >= 3 && G.lock && G.enemies.filter((e) => e.state !== 'dead' && e.entered).length >= 3 }); __game.debug.bot(true); });
  await page.waitForTimeout(1800);
  await shot(page, '07-era1-fight');
  await g(page, () => __game.debug.simulate(400, { stopOn: (G) => G.boss && G.phase === 'play' && G.time > 0 && G.boss.state !== 'intro' }));
  await page.waitForTimeout(2200);
  await shot(page, '08-era1-boss');
  check('era 1 boss fight', (await g(page, () => __game.G.boss?.type)) === 'thornKing');
  const r1 = await g(page, () => __game.debug.simulate(400));
  await page.waitForFunction(() => __game.state === 'clear', null, { timeout: 8000 }).catch(() => {});
  check('era 1 cleared', (await g(page, () => __game.state)) === 'clear', JSON.stringify(r1));
  await shot(page, '09-era1-clear');
  await page.click('#nextBtn');
  await page.waitForTimeout(400);
  check('next era card', (await g(page, () => __game.state === 'story' && __game.level === 1)));
  await page.click('button[data-action="fight"]');
  await g(page, () => __game.debug.bot(true));
  await page.waitForTimeout(1000);

  // eras 2-6: a fight and the boss each
  const names = { 1: ['10', '11'], 2: ['12', '13'], 3: ['20', '21'], 4: ['22', '23'], 5: ['24', '25'] };
  for (const [lvl, boss] of [[1, 'brassColossus'], [2, 'omega'], [3, 'mycelia'], [4, 'ironMayor'], [5, 'vharos']]) {
    if (lvl >= 2) await g(page, (l) => __game.start(l), lvl);
    await g(page, () => { __game.debug.bot(true); __game.debug.simulate(200, { stopOn: (G) => G.zoneIdx >= 2 && G.lock && G.enemies.filter((e) => e.state !== 'dead' && e.entered).length >= 3 }); });
    await page.waitForTimeout(2000);
    await shot(page, `${names[lvl][0]}-era${lvl + 1}-fight`);
    await g(page, () => __game.debug.simulate(500, { stopOn: (G) => G.boss && G.boss.state !== 'intro' && G.phase === 'play' && (G.boss.state === 'beam' || G.boss.state === 'volley' || G.boss.state === 'comboWind') }));
    await page.waitForTimeout(700);
    await shot(page, `${names[lvl][1]}-era${lvl + 1}-boss`);
    check(`era ${lvl + 1} boss fight`, (await g(page, () => __game.G.boss?.type)) === boss);
  }
  await g(page, () => __game.debug.bot(false));

  // game over and retry
  await g(page, () => { const h = __game.G.hero; h.lives = 1; h.hp = 1; h.invuln = 0; h.shield = 0; });
  await page.waitForFunction(() => __game.state === 'over', null, { timeout: 30000 }).catch(() => {});
  check('game over', (await g(page, () => __game.state)) === 'over');
  await shot(page, '14-game-over');
  await page.click('#over button[data-action="retry"]');
  await page.waitForTimeout(300);
  const st = await g(page, () => ({ s: __game.state, l: __game.level, lives: __game.lives, hp: __game.hp, w: __game.weapon }));
  check('retry restarts the era with the starting weapon', st.s === 'story' && st.l === 5 && st.lives === 3 && st.hp === 100 && st.w === 'pulseBaton', JSON.stringify(st));
  const perf = await g(page, () => ({ calls: __game.drawCalls, tris: __game.triangles, segs: __game.segs, scene: __game.sceneSegs }));
  check('draw calls in budget', perf.calls < 60, JSON.stringify(perf));
  await ctx.close();
}

// ---------------------------------------------------------------- phone: touch buttons, landscape and portrait
for (const [name, dev] of [['15-phone-landscape', devices['iPhone 13 landscape']], ['16-phone-portrait', devices['iPhone 13']]]) {
  const { ctx, page } = await openPage({ ...dev });
  await page.tap('button[data-action="play"]');
  await page.waitForTimeout(300);
  await page.tap('button[data-action="fight"]');
  await page.waitForTimeout(400);
  check(`${name}: touch buttons visible`, await page.isVisible('#touch'));
  await g(page, () => __game.debug.simulate(40, { stopOn: (G) => G.lock && G.enemies.filter((e) => e.entered).length >= 2 }));
  await g(page, () => { __game.G.hero.invuln = 3; }); // a stray hit would turn the attack into a flinch
  await page.waitForFunction(() => ['idle', 'run'].includes(__game.G.hero.state), null, { timeout: 3000 }).catch(() => {});
  const before = await g(page, () => __game.G.hero.state);
  await page.tap('[data-btn=BtnAttack]');
  await page.waitForTimeout(60);
  const after = await g(page, () => __game.G.hero.state);
  check(`${name}: attack button`, after === 'attack' || before === 'attack', `${before} → ${after}`);
  await page.waitForTimeout(900);
  await shot(page, name);
  await ctx.close();
}

await writeFile(join(out, 'results.json'), JSON.stringify({ results, errors }, null, 2));
if (errors.length) console.log('ERRORS:\n' + errors.slice(0, 10).join('\n'));
const failed = Object.values(results).some((r) => !r.ok) || errors.length > 0;
console.log(failed ? 'PLAYTEST FAILED' : 'PLAYTEST PASSED');
await browser.close();
server.close();
process.exit(failed ? 1 : 0);

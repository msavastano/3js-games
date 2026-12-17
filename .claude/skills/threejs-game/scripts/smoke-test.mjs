#!/usr/bin/env node
// Headless smoke test for a browser game: does it load, render, take input, and stay error-free?
//
//   node smoke-test.mjs <dir-or-url> [options]
//
//   <dir-or-url>     A folder with index.html (served on a local port) or an http(s) URL.
//   --out DIR        Where screenshots and summary.json go (default: ./smoke-out)
//   --wait MS        Settle time after load and after starting (default: 1500)
//   --click SEL      Selector to click to start the game (default: first visible button, else the canvas)
//   --keys SEQ       Keys to hold in order, as code:ms pairs, e.g. "KeyW:800,Space:100,KeyD:600"
//   --monkey SEC     After --keys, mash random keys for SEC seconds; clicks the first visible button
//                    whenever the game shows one (e.g. "Play again"), so game over → restart gets exercised
//   --monkey-keys L  Comma list of key codes for --monkey (default: arrows, WASD, Space)
//   --expect JS      Expression that must be truthy at the end, e.g. "__game.state === 'playing'"
//   --mobile         Emulate a portrait phone with touch
//   --headed         Show the browser window
//
// Exit code 0 = pass, 1 = fail. Look at the screenshots too: a pass only proves "not broken".
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, stat, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, resolve, normalize, sep } from 'node:path';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const name of ['playwright', '@playwright/test', 'playwright-core']) {
    try { return require(name); } catch { /* try next */ }
  }
  console.error('Playwright not found. Install it with:\n  npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

// ---------------------------------------------------------------- args
const args = process.argv.slice(2);
const opt = { out: 'smoke-out', wait: 1500, click: null, keys: '', expect: null, mobile: false, headed: false,
  monkey: 0, monkeyKeys: 'ArrowLeft,ArrowRight,ArrowUp,ArrowDown,KeyW,KeyA,KeyS,KeyD,Space' };
let target = null;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--out') opt.out = args[++i];
  else if (a === '--wait') opt.wait = Number(args[++i]);
  else if (a === '--click') opt.click = args[++i];
  else if (a === '--keys') opt.keys = args[++i];
  else if (a === '--expect') opt.expect = args[++i];
  else if (a === '--monkey') opt.monkey = Number(args[++i]);
  else if (a === '--monkey-keys') opt.monkeyKeys = args[++i];
  else if (a === '--mobile') opt.mobile = true;
  else if (a === '--headed') opt.headed = true;
  else if (!a.startsWith('--')) target = a;
  else { console.error(`Unknown option ${a}`); process.exit(2); }
}
if (!target) { console.error('Usage: node smoke-test.mjs <dir-or-url> [--keys KeyW:800,...] [--expect JS] [--mobile]'); process.exit(2); }

// ---------------------------------------------------------------- static server for a folder
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm', '.ktx2': 'image/ktx2', '.hdr': 'application/octet-stream',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.woff2': 'font/woff2',
};
async function serveFolder(root) {
  root = resolve(root);
  const server = createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      let file = normalize(join(root, p));
      if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403).end(); return; }
      if ((await stat(file).catch(() => null))?.isDirectory()) file = join(file, 'index.html');
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { server, url: `http://127.0.0.1:${server.address().port}/` };
}

// ---------------------------------------------------------------- run
const { chromium, devices } = loadPlaywright();
const isUrl = /^https?:\/\//.test(target);
const served = isUrl ? null : await serveFolder(target);
const url = isUrl ? target : served.url;
await mkdir(opt.out, { recursive: true });

const browser = await chromium.launch({
  headless: !opt.headed,
  // No GPU (CI, containers): let Chromium fall back to SwiftShader so WebGL still works.
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const context = await browser.newContext(opt.mobile
  ? { ...devices['Pixel 7'] }
  : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const page = await context.newPage();

const errors = [], warnings = [], failedRequests = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
  else if (m.type() === 'warning') warnings.push(m.text());
});
page.on('requestfailed', (r) => failedRequests.push(`${r.failure()?.errorText ?? 'failed'} ${r.url()}`));
page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) failedRequests.push(`${r.status()} ${r.url()}`); });

const result = { url, mobile: opt.mobile, checks: {}, screenshots: [] };
const shot = async (name) => {
  const path = join(opt.out, `${name}.png`);
  await page.screenshot({ path });
  result.screenshots.push(path);
};

async function canvasStats() {
  // Screenshot the canvas and measure it in a blank page: works without preserveDrawingBuffer.
  const canvas = page.locator('canvas').first();
  const png = (await canvas.screenshot()).toString('base64');
  const probe = await context.newPage();
  const stats = await probe.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 160; c.height = Math.max(1, Math.round((img.height / img.width) * 160));
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const colors = new Set();
    let sum = 0, sum2 = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) {
      colors.add(((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3));
      const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      sum += l; sum2 += l * l; n++;
    }
    const mean = sum / n;
    return { distinctColors: colors.size, lumaMean: +mean.toFixed(1), lumaStdDev: +Math.sqrt(Math.max(0, sum2 / n - mean * mean)).toFixed(1) };
  }, png);
  await probe.close();
  return stats;
}

let failed = false;
const fail = (msg) => { failed = true; (result.failures ??= []).push(msg); };

try {
  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  const hasCanvas = await page.waitForSelector('canvas', { timeout: 15000 }).then(() => true, () => false);
  result.checks.canvas = hasCanvas;
  if (!hasCanvas) fail('no <canvas> appeared within 15 s');
  await page.waitForTimeout(opt.wait);

  if (hasCanvas) {
    result.checks.webgl = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl'); // returns the context three.js already made
      if (!gl) return null;
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return { width: gl.drawingBufferWidth, height: gl.drawingBufferHeight,
        renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown' };
    });
    if (!result.checks.webgl) fail('canvas has no WebGL context (WebGPU-only games: check visually)');
  }
  await shot('01-loaded');

  // Start the game: explicit selector, else first visible button, else click the canvas.
  const startSel = opt.click ?? (await page.locator('button:visible').count() ? 'button:visible' : 'canvas');
  await page.locator(startSel).first().click({ timeout: 5000 }).catch((e) => fail(`could not click ${startSel}: ${e.message.split('\n')[0]}`));
  await page.waitForTimeout(400);

  for (const step of opt.keys.split(',').map((s) => s.trim()).filter(Boolean)) {
    const [code, ms = '300'] = step.split(':');
    await page.keyboard.down(code);
    await page.waitForTimeout(Number(ms));
    await page.keyboard.up(code);
  }
  await page.waitForTimeout(opt.wait);
  await shot('02-after-input');

  if (opt.monkey > 0) {
    // Random play: catches crashes in rarely-hit paths (game over, restart, level change).
    const keys = opt.monkeyKeys.split(',').map((s) => s.trim()).filter(Boolean);
    const seen = new Set(), end = Date.now() + opt.monkey * 1000;
    let restarts = 0, overShot = false;
    while (Date.now() < end) {
      const state = await page.evaluate(() => window.__game?.state ?? null);
      if (state) seen.add(state);
      if (state === 'over' && !overShot) { await shot('03-game-over'); overShot = true; }
      const btn = page.locator('button:visible').first();
      if (await btn.count()) { await btn.click({ timeout: 2000 }).catch(() => {}); restarts++; continue; }
      const code = keys[Math.floor(Math.random() * keys.length)];
      await page.keyboard.down(code);
      await page.waitForTimeout(80 + Math.random() * 400);
      await page.keyboard.up(code);
    }
    result.checks.monkey = { seconds: opt.monkey, statesSeen: [...seen], buttonClicks: restarts };
    await shot('04-after-monkey');
  }

  if (hasCanvas) {
    result.checks.canvasPixels = await canvasStats();
    const s = result.checks.canvasPixels;
    if (s.distinctColors < 4 || s.lumaStdDev < 2) fail(`canvas looks blank (${s.distinctColors} colors, luma stddev ${s.lumaStdDev})`);
  }

  result.checks.fps = await page.evaluate(() => new Promise((done) => {
    let frames = 0; const t0 = performance.now();
    const tick = () => { frames++; if (performance.now() - t0 < 1000) requestAnimationFrame(tick); else done(frames); };
    requestAnimationFrame(tick);
  }));

  // Optional test hook: games can expose window.__game with getters (state, score, ...).
  result.checks.gameHook = await page.evaluate(() => (window.__game ? JSON.parse(JSON.stringify(window.__game)) : null));

  if (opt.expect) {
    const ok = await page.evaluate((expr) => { try { return !!(0, eval)(expr); } catch (e) { return `threw: ${e.message}`; } }, opt.expect);
    result.checks.expect = { expr: opt.expect, ok };
    if (ok !== true) fail(`expectation failed: ${opt.expect} -> ${ok}`);
  }
} catch (e) {
  fail(`run error: ${e.message.split('\n')[0]}`);
}

result.errors = errors;
result.warnings = warnings.slice(0, 30);
result.threeWarnings = warnings.filter((w) => /THREE\./.test(w)); // deprecations show up here
result.failedRequests = failedRequests;
if (errors.length) fail(`${errors.length} page/console error(s)`);
if (failedRequests.length) fail(`${failedRequests.length} failed request(s)`);
result.pass = !failed;

await writeFile(join(opt.out, 'summary.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
await browser.close();
served?.server.close();
process.exit(failed ? 1 : 0);

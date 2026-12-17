#!/usr/bin/env node
// Records the narrated demo game to an MP4 (needs Playwright and ffmpeg):
//   node games/sunveil/tests/record-demo.mjs [--out demo.mp4] [--fps 30] [--speed 2] [--seed 1]
// Frames are stepped by hand at a fixed time step, so the video plays smoothly however slow
// the renderer is (software WebGL included), and the same seed always gives the same game.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, normalize, sep, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const out = resolve(arg('out', 'sunveil-demo.mp4'));
const fps = Number(arg('fps', 30));
const speed = Number(arg('speed', 2));
const seed = Number(arg('seed', 1));
const tail = 5; // seconds of the end screen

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

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.__game, null, { timeout: 30000 });
await page.waitForTimeout(1000);

const ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out],
{ stdio: ['pipe', 'inherit', 'inherit'] });
const ffDone = new Promise((r) => ffmpeg.on('close', r));
const write = (buf) => new Promise((r) => (ffmpeg.stdin.write(buf) ? r() : ffmpeg.stdin.once('drain', r)));

await page.evaluate(({ seed, speed }) => { __game.manual(true); __game.demo(seed); __game.setSpeed(speed); }, { seed, speed });
let frames = 0, overFrames = 0;
const started = Date.now();
while (overFrames < tail * fps && frames < fps * 900) {
  const state = await page.evaluate((dt) => { __game.frame(dt); return __game.state; }, 1 / fps);
  await write(await page.screenshot({ type: 'jpeg', quality: 88 }));
  frames++;
  if (state === 'over') overFrames++;
  if (frames % (fps * 10) === 0) process.stdout.write(`\r${(frames / fps).toFixed(0)}s of video (${((Date.now() - started) / 1000).toFixed(0)}s)`);
}
ffmpeg.stdin.end();
await ffDone;
const summary = await page.evaluate(() => ({ title: document.querySelector('#over-title').textContent, text: document.querySelector('#over-text').textContent }));
await browser.close();
server.close();
console.log(`\n${out}: ${frames} frames, ${(frames / fps).toFixed(1)} s. ${summary.title}. ${summary.text}`);
if (errors.length) { console.log('page errors:\n' + errors.join('\n')); process.exit(1); }

#!/usr/bin/env node
// Browser playtest for Slingwake (needs Playwright):
//   node games/slingwake/tests/playtest.mjs [desktop|levels|phone] [--out DIR]
// Uses real clicks, keys, mouse and touch. The draw loop is stopped and frames are stepped by
// hand, so results do not depend on how fast the machine renders. With no part named, runs all.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, resolve, normalize, sep, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const o = process.argv.indexOf('--out'), out = resolve(o > 0 ? process.argv[o + 1] : 'playtest-out');
const part = ['desktop', 'levels', 'phone'].find((p) => process.argv.includes(p));
await mkdir(out, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const server = createServer(async (req, res) => {
  let file = normalize(join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname))); if (file === root || file === root + sep) file = join(root, 'index.html');
  if (!file.startsWith(root + sep)) { res.writeHead(403).end(); return; }
  try { const body = await readFile(file); res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' }).end(body); } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = []; let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`); };

async function open(opts) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' || /THREE\..*(deprecat|error)/i.test(m.text())) errors.push(m.text().slice(0, 400)); });
  await page.goto(url); await page.waitForFunction(() => window.__game && __game.state === 'menu', null, { timeout: 45000 });
  await page.evaluate(() => { __game.debug.halt(); __game.debug.setLevel(1); });
  const g = (fn, a) => page.evaluate(fn, a), adv = (n) => g((k) => __game.debug.advance(k), n), shot = (n) => page.screenshot({ path: join(out, `${n}.png`) });
  return { ctx, page, g, adv, shot };
}

/** One NaN pixel in the scene must never reach the bloom, which would turn the whole screen black. */
async function badPixel(g) {
  return g(() => {
    const { THREE, scene, renderer, post } = __game.debug, gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
    const mean = () => { post.render(0); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); let s = 0; for (let i = 0; i < px.length; i += 4) s += px[i] + px[i + 1] + px[i + 2]; return s / (w * h * 3); };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'void main(){ gl_Position = vec4(position.xy * 0.02 + 0.1, 0.0, 1.0); }', fragmentShader: 'void main(){ gl_FragColor = vec4(vec3(uintBitsToFloat(0x7fc00000u)), 1.0); }' }));
    m.frustumCulled = false; m.renderOrder = 1e6; const clean = mean(); scene.add(m); const bad = mean(); scene.remove(m); m.geometry.dispose(); m.material.dispose(); return { clean, bad };
  });
}

async function desktop() {
  const { ctx, page, g, adv, shot } = await open({ viewport: { width: 1280, height: 720 } });
  await adv(100); await shot('01-menu');
  const nan = await badPixel(g); check('a broken pixel cannot black out the screen', nan.clean > 5 && Math.abs(nan.bad - nan.clean) < 1, `${nan.clean.toFixed(1)} to ${nan.bad.toFixed(1)}`);
  await page.click('[data-do=help]'); check('controls open', await page.isVisible('#helpTitle')); await shot('02-controls'); await page.click('#backBtn');
  await page.click('[data-level="0"]'); check('level starts with the fly-in', (await g(() => __game.state)) === 'intro'); await adv(75); await shot('03-fly-in');
  await page.keyboard.press('Space'); await adv(1); check('space skips the fly-in', (await g(() => __game.state)) === 'playing');
  await adv(200); // countdown
  check('match is live', (await g(() => __game.match.phase)) === 'play');
  // hold rivals still in the far corner so the controls can be checked alone
  await g(() => { for (const f of __game.match.flyers) if (!f.isPlayer) { f.brain = null; f.input.fire = f.input.boost = f.input.tether = false; f.input.move.set(0, 0, 0); f.input.look = null; f.vel.set(0, 0, 0); } const p = __game.player; p.pos.set(0, 28, 30); p.vel.set(0, 0, 0); });
  await page.keyboard.down('KeyW'); await adv(60); const s1 = await g(() => __game.player.speed); check('W flies forward', s1 > 14, s1.toFixed(1));
  await page.keyboard.down('ShiftLeft'); await adv(50); const s2 = await g(() => __game.player.speed); check('shift boosts', s2 > s1 + 8, s2.toFixed(1)); await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyW');
  await g(() => { __game.player.pos.set(0, 30, 10); __game.player.vel.set(0, 0, -20); }); await adv(30); check('momentum carries with no keys', (await g(() => __game.player.speed)) > 17);
  const y0 = await g(() => __game.player.fwd.toArray()); 
  // headless Chromium re-centres a captured pointer after every synthetic move, so send the movement itself
  await g(() => dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', movementX: 240, movementY: 0 }))); await adv(1); const y1 = await g(() => __game.player.fwd.toArray()); const turn = Math.acos(Math.min(1, y0.reduce((a, v, i) => a + v * y1[i], 0))); check('mouse turns the view', turn > 0.2, turn.toFixed(2));
  // Find: one tap turns to the nearest rival
  await g(() => { const p = __game.player, n = __game.debug.nearestRival(); p.pos.set(0, 28, 30); p.vel.set(0, 0, 0); window.off = () => { const q = __game.debug.nearestRival(); return p.fwd.angleTo(q.pos.clone().sub(p.pos)); }; p.quat.setFromUnitVectors(new __game.debug.THREE.Vector3(0, 0, -1), p.pos.clone().sub(n.pos).normalize()); }); await adv(1);
  const a0 = await g(() => off()); await page.keyboard.press('KeyC'); await adv(50); const a1 = await g(() => off()); check('C turns to the nearest rival', a0 > 2 && a1 < 0.15, `${a0.toFixed(2)} to ${a1.toFixed(2)}`);
  // tether to the glass, swing, release
  await g(() => { const p = __game.player; p.pos.set(0, 34, 0); p.vel.set(18, 0, 0); }); await page.mouse.down({ button: 'right' }); await adv(35); const t = await g(() => ({ on: __game.player.tether.on, s: __game.player.speed })); check('right click tethers', t.on); await shot('04-tether');
  await page.mouse.up({ button: 'right' }); await adv(2); const s3 = await g(() => __game.player.speed); check('letting go slings', !(await g(() => __game.player.tether.on)) && s3 >= t.s, `${t.s.toFixed(1)} to ${s3.toFixed(1)}`);
  // wall kick
  await g(() => { const p = __game.player; __game.rig.shot = null; p.vel.set(0, 0, 0); p.pos.copy(p.fwd).multiplyScalar(-59); }); await page.keyboard.press('Space'); await adv(3); const k = await g(() => __game.player.speed); check('space kicks off a wall', k > 30, k.toFixed(1));
  // shoot a rival
  await g(() => { const m = __game.match, p = m.player, r = m.flyers[3]; __game.rig.action = 0; p.pos.set(0, 30, 10); p.vel.set(0, 0, 0); r.shield = 0; r.vel.set(0, 0, 0); r.pos.copy(p.pos).addScaledVector(p.fwd, 14); window.r0 = r; }); await page.mouse.down(); await adv(80); await page.mouse.up(); const hit = await g(() => ({ hits: __game.player.hits, guard: r0.guard, max: r0.maxGuard })); check('bolts hit', hit.hits >= 2 && hit.guard < hit.max, JSON.stringify(hit)); await shot('05-coilbow');
  // ram for a knockout, watch the action cam, take the cinder
  await g(() => { const m = __game.match, p = m.player; __game.rig.action = 2; __game.rig.shot = null; if (!r0.alive) m.respawn(r0); r0.shield = 0; r0.vel.set(0, 0, 0); p.pos.set(0, 30, 10); r0.pos.copy(p.pos).addScaledVector(p.fwd, 10); p.vel.copy(p.fwd).multiplyScalar(52); p.rush = 1; p.ramCd = 0; });
  let cam = false; for (let i = 0; i < 12 && !cam; i++) { await adv(3); cam = await g(() => ['ko', 'ram'].includes(__game.rig.shot?.type)); } check('a ram knocks out and cuts to the action cam', cam && (await g(() => !r0.alive && __game.rig.timeScale < 0.5))); await adv(14); await shot('06-ram-action-cam'); await adv(90);
  const sc = await g(() => __game.score); await g(() => { const c = __game.match.cinders[0], p = __game.player; if (c) { p.pos.copy(c.pos); p.pos.y += 2; } }); await adv(45); check('a cinder scores', (await g(() => __game.score)) > sc, `${sc} to ${await g(() => __game.score)}`);
  // cameras
  const seen = new Set(); for (let i = 0; i < 4; i++) { await page.keyboard.press('KeyV'); await adv(4); const n = await g(() => __game.view); seen.add(n); await shot(`07-view-${n.toLowerCase()}`); } check('four camera views', seen.size === 4, [...seen].join(', '));
  // pause, out, respawn, end
  await page.keyboard.press('KeyP'); await adv(1); check('pause', (await g(() => __game.state)) === 'paused'); await page.click('#backBtn'); await adv(1); check('resume', (await g(() => __game.state)) === 'playing');
  await g(() => { const m = __game.match; m.player.shield = 0; m.knockOut(m.player, m.flyers[4], 'bolt'); }); await adv(40); check('being out shows the killer cam', (await g(() => __game.rig.shot?.type)) === 'out'); await shot('08-out'); await adv(230); check('you come back', await g(() => __game.player.alive));
  await g(() => __game.match.finish(1)); await adv(200); check('results', (await g(() => __game.state)) === 'results'); await shot('09-results'); await page.click('#results [data-do=restart]'); await adv(1); check('play again resets', await g(() => __game.score === 0 && __game.rivalScore === 0 && __game.state === 'intro'));
  await ctx.close();
}

async function levels() {
  const { ctx, page, g, adv, shot } = await open({ viewport: { width: 1280, height: 720 } });
  for (const i of [0, 1, 2]) {
    await g((l) => { __game.start(l); __game.launch(); __game.debug.bot(true); __game.rig.action = 0; __game.debug.simulate(12); }, i);
    let ready = false; for (let k = 0; k < 10 && !ready; k++) { await adv(45); ready = await g(() => __game.player.alive && __game.player.outT === 0 && !__game.rig.shot && __game.player.speed > 18); } await shot(`1${i}-level${i + 1}`);
    const r = await g(() => ({ calls: __game.drawCalls, tris: __game.triangles, n: __game.match.flyers.length })); check(`level ${i + 1} draws in budget`, r.calls < 160 && r.tris < 1300000, JSON.stringify(r));
    const e = await g(() => { const x = __game.debug.simulate(500); return { ...x, over: __game.match.phase }; }); check(`level ${i + 1} plays to a finish`, e.over === 'over', JSON.stringify(e));
  }
  await ctx.close();
}

async function phone() {
  for (const [name, dev] of [['landscape', 'iPhone 13 landscape'], ['portrait', 'iPhone 13']]) {
    const { ctx, page, g, adv, shot } = await open({ ...devices[dev] });
    await shot(`20-${name}-menu`); await page.tap('[data-level="0"]'); await adv(2); await g(() => __game.launch()); await adv(190); check(`${name}: touch buttons show`, await page.isVisible('#touch'));
    const overlap = await page.evaluate(() => { const a = document.querySelector('#topBtns').getBoundingClientRect(), b = document.querySelector('#side0').getBoundingClientRect(); return !(a.right < b.left || a.top > b.bottom); }); check(`${name}: buttons clear the score`, !overlap);
    const { width, height } = page.viewportSize(), cdp = await ctx.newCDPSession(page), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    await g(() => { const p = __game.player; p.pos.set(0, 28, 30); p.vel.set(0, 0, 0); }); await touch('touchStart', [{ x: width * 0.2, y: height * 0.6, id: 1 }]); await touch('touchMove', [{ x: width * 0.2, y: height * 0.6 - 60, id: 1 }]); await adv(45); const s = await g(() => __game.player.speed); check(`${name}: thumb stick flies`, s > 10, s.toFixed(1)); await shot(`21-${name}`); await touch('touchEnd', []);
    const b = await page.locator('[data-btn=BtnTether]').boundingBox(); await touch('touchStart', [{ x: b.x + b.width / 2, y: b.y + b.height / 2, id: 2 }]); await adv(6); check(`${name}: tether button`, await g(() => __game.player.tether.on || __game.player.tether.held)); await touch('touchEnd', []); await ctx.close();
  }
}

const parts = { desktop, levels, phone };
for (const [n, f] of Object.entries(parts)) if (!part || part === n) { try { await f(); } catch (e) { check(`${n} finished`, false, e.message.slice(0, 300)); } }
if (errors.length) { failed++; console.log('ERRORS\n' + [...new Set(errors)].slice(0, 8).join('\n')); }
console.log(failed ? 'PLAYTEST FAILED' : 'PLAYTEST PASSED');
await browser.close(); server.close(); process.exit(failed ? 1 : 0);

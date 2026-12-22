// Ties it together: renderer, app states (menu, intro, playing, paused, results), the frame loop,
// settings, flight-school tips and the test hook.

import * as THREE from 'three';
import { CFG, CREWS, LEVELS } from './config.js';
import { Match } from './sim.js';
import { FlyerView } from './flyers.js';
import { World } from './world.js';
import { Fx } from './fx.js';
import { Post } from './post.js';
import { CameraRig, VIEWS } from './camera.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { Sfx } from './sfx.js';

const $ = (id) => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 1, 0.08, 1100);
const post = new Post(renderer, scene, camera), rig = new CameraRig(camera), hud = new Hud(), sfx = new Sfx();
const input = new Input(renderer.domElement, $('stick')); input.bindButtons($('touch'));

// ---------------------------------------------------------------- settings and progress
const save = Object.assign({ sens: 1, invert: false, cuts: 2, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, quality: 'auto', music: 0.6, view: 0, wins: {}, school: 0, marks: 1 }, (() => { try { return JSON.parse(localStorage.getItem('slingwake') ?? '{}'); } catch { return {}; } })());
const store = () => { try { localStorage.setItem('slingwake', JSON.stringify(save)); } catch { /* private mode */ } };
if (save.school >= 5 && !save.found) { save.school = 1; save.found = 'tip'; } // finished flight school before the Find tip existed: show just that one
function applySettings() {
  hud.bold = !!+save.marks; $('sMark').value = save.marks;
  input.sens = save.sens; input.invert = save.invert; rig.action = save.cuts; rig.reduce = save.calm; rig.view = save.view; sfx.musicVol = save.music; if (sfx.music) sfx.music.gain.value = save.music * 0.4;
  $('sSens').value = save.sens; $('sInvert').checked = save.invert; $('sCuts').value = save.cuts; $('sCalm').checked = save.calm; $('sQual').value = save.quality; $('sMusic').value = save.music; quality(save.quality);
}
let ratio = 1, autoLevel = 0;
function quality(q) {
  const phone = matchMedia('(pointer: coarse)').matches; autoLevel = q === 'low' ? 3 : q === 'high' ? 0 : phone ? 1 : 0; setLevel(autoLevel);
}
/** 0 best .. 4 cheapest. Auto quality walks up this list when frames run long. */
function setLevel(l) {
  autoLevel = l; ratio = [Math.min(devicePixelRatio, 2), Math.min(devicePixelRatio, 1.5), Math.min(devicePixelRatio, 1.15), 0.85, 0.65][l];
  post.setSamples(l < 2 ? 4 : 0); post.bloom.enabled = l < 4; renderer.shadowMap.enabled = l < 3; if (world) world.sun.castShadow = !!world.def.sun.shadow && l < 3; resize();
}
function resize() {
  const w = innerWidth, h = innerHeight; camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setPixelRatio(ratio); renderer.setSize(w, h); post.resize(w, h, ratio); hud.resize();
}

// ---------------------------------------------------------------- match lifetime
let match = null, world = null, views = [], fx = null, state = 'load', level = 0, attract = true, crowd = 0, back = 'menu', school = null;
function build(i, bot) {
  if (fx) { fx.dispose(); world.dispose(); for (const x of views) { scene.remove(x.root); if (x.scarf) scene.remove(x.scarf.mesh); x.dispose(); } }
  level = i; attract = bot; match = new Match(LEVELS[i], { bot, ready: bot ? 0.05 : 3 }); world = new World(scene, renderer, match.arena);
  views = match.flyers.map((f) => { const x = new FlyerView(f.crew, f.build); scene.add(x.root); if (x.scarf) scene.add(x.scarf.mesh); return x; });
  fx = new Fx(scene, match, world); renderer.toneMappingExposure = world.def.exposure; post.bloom.strength = world.def.bloom; world.sun.castShadow = !!world.def.sun.shadow && autoLevel < 3;
  rig.reset(); hud.begin(match); crowd = 0; settle();
}
/** Runs the poses for a moment so nobody starts in a T-pose. */
function settle() { for (let k = 0; k < 12; k++) match.flyers.forEach((f, i) => views[i].update(f, 1 / 30, k / 30)); }

function show(name) { for (const s of ['menu', 'brief', 'help', 'results']) $(s).classList.toggle('show', s === name); }
function go(s) {
  state = s; const live = s === 'playing'; input.active = live; input.clear(); if (!live) input.unlock();
  $('hud').classList.toggle('show', live); $('touch').classList.toggle('show', live && touchy()); $('topBtns').classList.toggle('show', live && touchy()); show({ menu: 'menu', intro: 'brief', paused: 'help', help: 'help', results: 'results' }[s]);
}
const touchy = () => input.touch || matchMedia('(pointer: coarse)').matches;
function menu() { sfx.stop(); build(Math.floor(Math.random() * 3), true); renderLevels(); go('menu'); }
function start(i) {
  held = false;
  sfx.unlock(); sfx.ui(); build(i, false); const L = LEVELS[i], C = CREWS[L.rival]; $('bPlace').textContent = `${L.place}. Against ${C.name}`; $('bName').textContent = L.arena; $('bText').textContent = L.brief; $('bTwist').textContent = L.twist;
  school = i === 0 && save.school < TIPS.length ? { i: save.school, t: 0 } : null; go('intro'); rig.cut('intro'); sfx.play(L.id); if (matchMedia('(pointer: fine)').matches) input.lock();
}
function launch() { if (state !== 'intro') return; rig.shot = null; rig.snap = true; go('playing'); input.lock(); }
function pause() { if (state !== 'playing') return; back = 'playing'; $('helpTitle').textContent = 'Paused'; $('restartBtn').style.display = $('quitBtn').style.display = ''; $('backBtn').textContent = 'Resume'; go('paused'); }
function help() { back = 'menu'; $('helpTitle').textContent = 'Controls'; $('restartBtn').style.display = $('quitBtn').style.display = 'none'; $('backBtn').textContent = 'Done'; go('help'); }
function results() {
  const win = match.winner === 0, last = level === LEVELS.length - 1; if (win) { save.wins[LEVELS[level].id] = Math.max(save.wins[LEVELS[level].id] ?? 0, match.score[0] - match.score[1]); store(); }
  $('rTitle').textContent = win ? (last ? 'Champions' : 'You win') : 'Beaten'; $('rSub').textContent = `${match.score[0]} to ${match.score[1]} at ${LEVELS[level].arena}${win && last ? '. The Lanternjacks take the season.' : ''}`;
  const rows = [...match.flyers].sort((a, b) => a.team - b.team || b.cinders + b.kos - a.cinders - a.kos);
  $('rTable').innerHTML = '<tr><th>Flyer</th><th>Points</th><th>Knockouts</th><th>Rams</th><th>Outs</th><th>Top km/h</th></tr>' + rows.map((f) => `<tr class="${f.isPlayer ? 'me' : ''}"><td><i style="--c:${CREWS[f.crew].css}">${f.name}${f.isPlayer ? ' (you)' : ''}</i></td><td>${f.cinders}</td><td>${f.kos}</td><td>${f.rams}</td><td>${f.outs}</td><td>${Math.round(f.topSpeed * 3.6)}</td></tr>`).join('');
  $('nextBtn').textContent = win && !last ? `Next: ${LEVELS[level + 1].arena}` : win ? 'Back to the start' : 'Try again'; go('results');
}
function renderLevels() {
  $('levels').innerHTML = LEVELS.map((L, i) => `<button class="level" data-level="${i}" style="--c:${CREWS[L.rival].css}"><small>${i + 1}. ${CREWS[L.rival].name}, ${L.size} a side${save.wins[L.id] ? ' · won' : ''}</small><b>${L.arena}</b><span>${L.twist}</span></button>`).join('');
}
const DO = { help, pause, menu: () => { sfx.ui(false); menu(); }, back: () => { sfx.ui(); if (back === 'playing') { go('playing'); input.lock(); } else go('menu'); }, restart: () => start(level), next: () => start(match.winner === 0 ? (level + 1) % LEVELS.length : level), view: () => nextView() };
document.addEventListener('click', (e) => { sfx.unlock(); const b = e.target.closest?.('button'); if (b?.dataset.level) start(+b.dataset.level); else if (b?.dataset.do) DO[b.dataset.do](); });
$('sSens').oninput = (e) => { save.sens = +e.target.value; applySettings(); store(); }; $('sInvert').onchange = (e) => { save.invert = e.target.checked; applySettings(); store(); }; $('sCuts').onchange = (e) => { save.cuts = +e.target.value; applySettings(); store(); };
$('sCalm').onchange = (e) => { save.calm = e.target.checked; applySettings(); store(); }; $('sMark').onchange = (e) => { save.marks = +e.target.value; applySettings(); store(); }; $('sQual').onchange = (e) => { save.quality = e.target.value; applySettings(); store(); }; $('sMusic').oninput = (e) => { save.music = +e.target.value; applySettings(); store(); };
function nextView() { rig.view = save.view = (rig.view + 1) % VIEWS.length; rig.snap = true; store(); const n = $('viewName'); n.textContent = `Camera: ${VIEWS[rig.view]}`; n.classList.add('show'); clearTimeout(nextView.t); nextView.t = setTimeout(() => n.classList.remove('show'), 1400); }

// ---------------------------------------------------------------- flight school: one tip at a time, cleared by doing it
const TIPS = [
  { text: () => (input.touch ? 'Drag on the left to fly, on the right to look' : 'Look with the mouse and hold <kbd>W</kbd> to fly'), done: (f, s) => (s.n += f.speed > 14 && f.input.move.lengthSq() > 0.2 ? 1 : 0) > 50 },
  { text: () => (input.touch ? 'Lost your rivals? Tap <kbd>Find</kbd> to turn to the nearest' : 'Lost your rivals? Press <kbd>C</kbd> to turn to the nearest'), done: () => !!seek.f },
  { text: () => (input.touch ? 'Hold <kbd>Tether</kbd> while looking at a hoop, then let go to sling' : 'Look at a hoop and hold <kbd>right click</kbd> to tether. Let go to sling'), on: 'sling' },
  { text: () => (input.touch ? 'Aim at a rival: the coilbow fires by itself on a lock' : 'Aim at a rival and hold <kbd>left click</kbd>. Faster flight means harder hits'), done: (f) => f.hits > 2 },
  { text: () => 'Knock a rival out, then fly through the cinder they drop to score', on: 'grab' },
  { text: () => `Fill the ring around your sight, then fly straight into a rival to <kbd>ram</kbd> them`, on: 'ram', max: 16 },
];
// Find: a tap swings the view to the nearest rival, holding keeps it there. Steering by hand cancels a tap.
const seek = { f: null, t: 0 }, seekV = new THREE.Vector3(), seekQ = new THREE.Quaternion();
/** The rival to show first: nearest, but one behind scenery counts as twice as far. */
function nearestRival() {
  let best = null, bd = Infinity; const me = match.player;
  for (const f of match.flyers) { if (!f.team || !f.alive) continue; const d = f.pos.distanceTo(me.pos) * (match.arena.clear(me.pos, f.pos) ? 1 : 2); if (d < bd) { bd = d; best = f; } }
  return best;
}
function find(me, dt) {
  const I = me.input, by = Math.abs(I.yaw) + Math.abs(I.pitch); if (!me.alive) { seek.f = null; return; }
  if (I.find && !seek.held) { seek.f = nearestRival(); seek.t = 0; } seek.held = I.find;
  if (!seek.f) return; seek.t += dt; if (!seek.f.alive) seek.f = I.find ? nearestRival() : null;
  if (!seek.f || (!I.find && (seek.t > 0.9 || (seek.t > 0.15 && by > 0.02)))) { seek.f = null; return; }
  seekV.subVectors(seek.f.pos, me.pos).normalize().applyQuaternion(seekQ.copy(me.quat).invert()); const k = 1 - Math.exp(-9 * dt), flat = Math.hypot(seekV.x, seekV.z);
  I.yaw += Math.atan2(-seekV.x, -seekV.z) * k * Math.min(1, flat * 3); I.pitch += Math.atan2(seekV.y, flat) * k; if (!I.find && seekV.z < -0.9985) seek.f = null;
}
function teach(dt, events) {
  if (!school) { hud.tipText(''); return; } const T = TIPS[school.i]; if (!T) { school = null; return; }
  school.t += dt; school.n ??= 0; const me = match.player, ok = T.on ? events.some((e) => e.type === T.on && (e.f ?? e.a) === me) : T.done(me, school);
  if (ok || school.t > (T.max ?? 40)) { school = { i: save.found === 'tip' ? TIPS.length : school.i + 1, t: -0.8, n: 0 }; save.found = 'yes'; save.school = school.i; store(); hud.tipText(''); } else hud.tipText(school.t > 0 && me.alive && !rig.shot ? T.text() : '');
}

// ---------------------------------------------------------------- events: one list feeds camera, effects, sound and HUD
function handle(e) {
  const me = match.player; fx.event(e); if (attract) return; sfx.event(e, camera, me); hud.event(e, me);
  switch (e.type) {
    case 'ko': crowd = Math.min(1, crowd + 0.5); world.ctx.cheer = 1; if (e.by === me && e.f !== me) { rig.shake(0.35); rig.cut('ko', { f: me, victim: e.f, pos: e.pos }); } if (e.f === me) { rig.shake(0.9); rig.cut('out'); } break;
    case 'ram': if (e.a === me || e.b === me) { rig.shake(0.85); rig.punch(12); } crowd = Math.min(1, crowd + 0.3); break;
    case 'clash': if (e.a === me || e.b === me) rig.shake(0.9); break;
    case 'sling': if (e.f === me) { rig.punch(9); if (e.speed > 43 && me.lock === null) rig.cut('sling', { f: me, arena: match.arena }); } break;
    case 'kick': case 'dodge': if (e.f === me) { rig.punch(e.type === 'kick' ? 8 : 4); rig.shake(0.18); } break;
    case 'bump': if (e.f === me) rig.shake(Math.min(0.6, e.force * 0.018)); break;
    case 'hit': if (e.f === me) rig.shake(0.14 + e.dmg * 0.004); break;
    case 'flare': rig.shake(0.55); break;
    case 'grab': if (!e.saved) { crowd = Math.min(1, crowd + (e.heart ? 0.8 : 0.35)); world.ctx.cheer = 1; } break;
    case 'over': world.ctx.cheer = 1.5; crowd = 1; for (const f of match.flyers) f.cheer = f.team === e.winner; rig.shot = null; rig.cut('end', { pos: match.player.pos, seed: Math.random() }); go('ending'); $('hud').classList.add('show'); break;
  }
}

// ---------------------------------------------------------------- frame
const timer = new THREE.Timer(); timer.connect(document);
let held = false; // the pointer was captured during play, so losing it means the player pressed Esc
let slowT = 0, slowN = 0, elapsed = 0; const camVel = new THREE.Vector3(), centre = new THREE.Vector3(), aim = new THREE.Vector3(), events = [];
function stepMatch(dt) { // fixed-size slices keep fast flyers honest
  const n = Math.max(1, Math.ceil(dt * 60 - 0.01)); for (let i = 0; i < n; i++) { match.step(dt / n); if (match.events.length) { events.push(...match.events); match.events.length = 0; } }
}
/** Rivals glow in their crew colour, more the further away they are, so they read against the arena. */
function glowRivals(me) { match.flyers.forEach((f, i) => { views[i].u.uFind.value = f.team && f.alive && !attract && save.marks ? THREE.MathUtils.clamp((f.pos.distanceTo(me.pos) - 8) / 45, 0, 1) * 1.1 : 0; }); }
function frame(dt) {
  input.poll(); elapsed += dt; events.length = 0; const me = match.player;
  if (state === 'playing') {
    held ||= input.locked;
    if (input.hit('KeyP', 'Escape', 'Pad9')) pause(); if (input.hit('KeyV', 'Pad3')) nextView(); input.fly(me.input, dt, !!me.lock); find(me, dt);
  } else if (state === 'intro') { if (input.hit('Enter', 'Space', 'Pad0', 'Mouse0') || !rig.shot) launch(); }
  else if (state === 'paused' && input.hit('KeyP', 'Pad9')) DO.back();
  else if (state === 'ending') { me.input.move.set(0, 0, 0); me.input.fire = me.input.boost = false; me.input.tether = false; if (match.overT > 1.6 || rig.shot?.t > 5) results(); }
  if (input.hit('KeyM')) sfx.setMuted(!sfx.muted);
  const halted = state === 'paused' || state === 'intro';
  const sdt = halted ? 0 : dt * rig.timeScale;
  if (sdt > 0) stepMatch(sdt);
  if (attract && match.phase === 'over' && match.overT > 2) { build((level + 1) % 3, true); return frame(0.001); }
  for (const e of events) handle(e);
  if (state === 'playing') teach(dt, events);
  if (state !== 'paused') {
    const vdt = state === 'intro' ? dt : sdt; world.update(vdt, me.pos); match.flyers.forEach((f, i) => views[i].update(f, vdt, world.time)); glowRivals(me);
    rig.update(dt, match, views, { director: attract }); views[0].mesh.visible &&= !me.hidden; if (views[0].scarf) views[0].scarf.mesh.visible &&= !me.hidden;
    camVel.copy(rig.vel); fx.update(vdt, views, camera, attract ? camVel : me.alive && !rig.shot ? me.vel : camVel);
  }
  fx.resize(innerHeight * ratio, camera.fov); crowd = Math.max(0, crowd - dt * 0.35); sfx.loop(attract ? null : me, crowd, state !== 'playing' && state !== 'ending');
  // speed on the lens
  const u = post.u, fast = !rig.shot && !attract && state === 'playing' ? me.rush : 0, calm = save.calm ? 0.25 : 1; u.uBlur.value += ((fast * 0.09 + rig.kick * 0.007) * calm - u.uBlur.value) * Math.min(1, dt * 9); u.uSplit.value = (0.0005 + fast * 0.0022 + rig.trauma * 0.005) * calm;
  u.uHurt.value += ((state === 'playing' && me.alive ? Math.max(me.hurtT < 0.25 ? 0.45 : 0, me.guard < me.maxGuard * 0.3 ? 0.35 + 0.15 * Math.sin(elapsed * 7) : 0) : 0) - u.uHurt.value) * Math.min(1, dt * 10); u.uBars.value = attract ? 0 : rig.bars;
  centre.copy(me.pos).addScaledVector(me.vel, 1).project(camera); const seen = fast > 0 && centre.z < 1; u.uC.value.set(seen ? 0.5 + THREE.MathUtils.clamp(centre.x, -0.7, 0.7) * 0.5 : 0.5, seen ? 0.5 + THREE.MathUtils.clamp(centre.y, -0.7, 0.7) * 0.5 : 0.5);
  if (state === 'ending') hud.update(dt, camera, rig, false);
  if (state === 'playing') { hud.touch = touchy(); hud.aimPoint = me.alive && !me.tether.on && match.tetherAim(me, aim) > 0 ? aim : null; hud.update(dt, camera, rig, true); $('helmet').classList.toggle('show', !!me.hidden); }
  input.end();
}
function draw(dt) { renderer.info.reset(); post.render(dt); }
function loop(ts) {
  timer.update(ts); const raw = timer.getDelta(), dt = Math.min(raw, 1 / 20); frame(dt); draw(dt);
  // auto quality: step down after two seconds of slow frames
  if (save.quality === 'auto' && !document.hidden && raw < 0.5) { slowT += raw; if (++slowN >= 90) { if (slowT / slowN > 1 / 42 && autoLevel < 4) setLevel(autoLevel + 1); slowT = slowN = 0; } }
}
addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }); addEventListener('blur', pause);
document.addEventListener('pointerlockchange', () => { if (input.locked) held = state === 'playing'; else if (held && state === 'playing') pause(); });

applySettings(); menu(); renderer.setAnimationLoop(loop); $('load').classList.add('gone');

window.__game = {
  get state() { return state; }, get score() { return match.score[0]; }, get rivalScore() { return match.score[1]; }, get level() { return level; }, get match() { return match; }, get player() { return match.player; }, get rig() { return rig; }, get view() { return VIEWS[rig.view]; }, get quality() { return autoLevel; },
  get drawCalls() { return renderer.info.render.calls; }, get triangles() { return renderer.info.render.triangles; }, start, launch, menu,
  /** Plain values only: match, player and rig point at each other, so they can't be turned into JSON. */
  toJSON() { return { state, level, score: match.score[0], rivalScore: match.score[1], view: VIEWS[rig.view], drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; },
  debug: {
    /** Fast-forwards the rules without drawing. */
    simulate(sec, stop) { let t = 0; while (t < sec && match.phase !== 'over' && !(stop && stop(match))) { match.step(1 / 60); match.events.length = 0; t += 1 / 60; } return { t, score: [...match.score] }; },
    bot(on) { match.botPlayer = on; }, halt() { renderer.setAnimationLoop(null); }, resume() { renderer.setAnimationLoop(loop); }, setLevel(l) { save.quality = 'manual'; setLevel(l); },
    /** Steps n frames of dt and draws only the last one. */
    advance(n, dt = 1 / 60) { for (let i = 0; i < n; i++) frame(dt); draw(dt); }, Match, LEVELS, CFG, THREE, scene, renderer, post, nearestRival,
  },
};

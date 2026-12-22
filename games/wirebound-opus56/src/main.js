// Wirebound, rebuilt. This file owns the loop, the screens, the camera and the saved settings.
import * as THREE from 'three';
import { Stage } from './render.js';
import { Scenery } from './scenery.js';
import { FX } from './fx.js';
import { View } from './view.js';
import { Hud } from './hud.js';
import { Feel } from './feel.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { Game } from './game.js';
import { Bot } from './bot.js';
import { ERAS, PICKUPS } from './eras.js';
import { castModel, CAST } from './cast.js';
import { weapon } from './weapons.js';
import { villain, finish } from './icons.js';
import { shared } from './wire.js';
import { strideOf } from './motion.js';

const $ = (s) => document.querySelector(s), body = document.body, KEY = 'wirebound-opus56';
const save = { glow: 'soft', reflections: true, shake: 1, music: 0.6, sfx: 0.8, difficulty: 'normal', best: {}, tips: {} };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* storage is blocked: play without saving */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* same */ } };
const frame = (n = 1) => new Promise((ok) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok()); f(); });

const stage = new Stage(body), input = new Input($('#hud')), audio = new Audio();
let hud, fx, view, feel, scenery, game, state = 'load', page = 'load', back = 'title', eraPick = 0, sceneEra = -1, bot = null, stepAt = 0, endT = 0, titleT = 0;
const shell = {
  bossT: 0, tipT: 0,
  won() { endT = 0; state = 'won'; const id = game.era.id, r = game.grade(), b = save.best[id]; if (!b || game.score > b.score) save.best[id] = { score: game.score, grade: !b || 'SABC'.indexOf(r.letter) < 'SABC'.indexOf(b.grade) ? r.letter : b.grade }; else if ('SABC'.indexOf(r.letter) < 'SABC'.indexOf(b.grade)) b.grade = r.letter; store(); },
  lost() { endT = 0; state = 'over'; },
  did(k) { if (tipAt < TIPS.length && TIPS[tipAt][0] === k) tipDone = true; },
};

// ---------------------------------------------------------------- screens
function show(p) { page = p; body.dataset.page = p; if (p) setTimeout(() => { if (page === p && input.device !== 'touch') ($(`#p-${p} .big`) ?? $(`#p-${p} button`))?.focus({ preventScroll: true }); }, 30); }
function setState(s) { state = s; body.dataset.state = s; }
async function setScene(i) {
  if (sceneEra === i) return; sceneEra = i; const era = ERAS[i]; scenery?.dispose(); stage.setEra(era); fx.reset(era); scenery = new Scenery(stage.scene, era, new Game(i).length); stage.noReflect = [fx.sparks.m, fx.trails.m, fx.boltM, ...fx.marks.pool, scenery.motes]; audio.setEra(era);
  document.documentElement.style.setProperty('--a', era.pal.a); document.documentElement.style.setProperty('--c', { starfall: '#ffc24a', neonspire: '#b6ff4a' }[era.id] ?? '#ffcf6a');
}
/** Kai stands in the chosen era behind the title and the era list. */
async function pose(i) { await setScene(i); game = new Game(i, { weapons: [0, 1, 2, 3] }); game.props.length = 0; game.hero.x = 3; view.start(game); titleT = 0; cam(0, true); }
async function toTitle(p = 'title') { setState('title'); audio.setHeat(0); audio.setDuck(1); hud.clear(); show(p); await pose(eraPick); fillEras(); }
async function play(i, o = {}) {
  audio.unlock(); eraPick = i; show('load'); $('#loadT').textContent = `Drawing ${ERAS[i].name}`; setState('load'); await frame(2); await setScene(i); const era = ERAS[i];
  for (const id of [...Object.keys(era.enemies), era.boss.id]) { const m = castModel(id); if (m.cast.weapon) weapon(m.cast.weapon[0]); await frame(); }
  game = new Game(i, { difficulty: save.difficulty, seed: Math.floor(Math.random() * 1e9), ...o }); fx.reset(era); view.start(game); hud.start(game); input.clear(); shell.bossT = 0; audio.setHeat(0); audio.setDuck(1); feel.full = false; cam(0, true); setState('play'); show('');
  if (!o.from) hud.banner(era.when, era.name, era.blurb, 2.6); else hud.banner(era.name, o.from >= game.enc.length ? 'The boss is ahead' : `Fight ${o.from + 1} of ${game.enc.length}`, '', 1.8); tipAt = save.tips.done ? TIPS.length : 0; tipDone = false; shell.tipT = 0;
}
function pause() { if (state !== 'play') return; setState('pause'); back = 'pause'; audio.setDuck(0.35); show('pause'); input.clear(); }
function resume() { setState('play'); audio.setDuck(1); show(''); input.clear(); }
const again = () => (state === 'pause' || state === 'play' || state === 'over' || state === 'won' ? game.eraIdx : eraPick);
const GO = {
  play: () => play(ERAS.findIndex((e) => !save.best[e.id]) < 0 ? eraPick : ERAS.findIndex((e) => !save.best[e.id])), select: () => { back = 'title'; show('select'); fillEras(); pick(eraPick); }, start: () => play(eraPick), how: () => { fillHow(); show('how'); }, settings: () => { fillSets(); show('settings'); },
  back: () => (state === 'pause' ? show('pause') : show('title')), resume, restart: () => play(again()), quit: () => toTitle(), continue: () => play(game.eraIdx, game.checkpoint()), next: () => (game.eraIdx + 1 < ERAS.length ? play(game.eraIdx + 1) : toTitle('select')),
};
body.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); audio.unlock(); if (!b) return; audio.play('ok'); GO[b.dataset.go](); });
function fillEras() {
  $('#eras').replaceChildren(...ERAS.map((e, i) => { const b = document.createElement('button'), r = save.best[e.id]; b.className = 'era' + (i === eraPick ? ' on' : ''); b.style.setProperty('--k1', e.pal.a); b.style.setProperty('--k2', e.pal.a); b.innerHTML = `<b>${e.name}</b><small>${e.when}</small>${r ? `<em>${r.grade}</em>` : ''}`; b.onclick = () => { audio.play('tick'); pick(i); }; b.ondblclick = () => GO.start(); return b; }));
}
let picking = 0;
function pick(i) {
  eraPick = i; const e = ERAS[i], r = save.best[e.id]; [...$('#eras').children].forEach((b, j) => b.classList.toggle('on', i === j)); $('#eraInfo h3').textContent = e.name; $('#eraInfo .when').textContent = e.when + (r ? `, best score ${r.score.toLocaleString('en-US')}` : ''); $('#eraInfo .blurb').textContent = e.blurb; $('.vs b').textContent = e.boss.name; $('.vs span').textContent = e.boss.title; $('.vs img').src = villain(e.boss.id); finish(); fillDiff(); const n = ++picking; setTimeout(() => { if (n === picking && state === 'title') pose(i); }, 60);
}
function fillDiff() { for (const b of $('#diff').children) { b.classList.toggle('on', b.dataset.d === save.difficulty); b.onclick = () => { save.difficulty = b.dataset.d; store(); audio.play('tick'); fillDiff(); }; } }
function fillHow() {
  const L = (a) => input.label(a); $('#keys').innerHTML = [['Move, in depth too', input.device === 'keys' ? 'WASD or arrows' : L('move')], ['Light attack', L('light')], ['Heavy attack', L('heavy')], ['Jump', L('jump')], ['Dash', input.device === 'keys' ? 'L or Shift' : L('dash')], ['Burst, when the bar is full', L('special')], ['Change weapon', L('swap')], ['Pause', L('pause')]].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
  const T = { heart: '+30 health. At full health it adds shield instead.', feast: 'Fills health completely.', shield: 'A bubble that takes the next 50 damage for you.', fury: 'All your hits do 60% more damage for 12 seconds.', life: 'One more life.' }; $('#pick').innerHTML = Object.keys(T).map((k) => `<li style="--k:${PICKUPS[k].color}"><b>${PICKUPS[k].name}.</b> ${T[k]}</li>`).join('') + '<li style="--k:#ffcf6a"><b>Weapons.</b> You start each era with the worst one. Better ones drop after fights 1, 3 and 5.</li>';
}
function seg(label, key, opts, fn) { const l = document.createElement('span'), s = document.createElement('div'); l.textContent = label; s.className = 'seg'; for (const [t, v] of opts) { const b = document.createElement('button'); b.textContent = t; b.dataset.set = key + ':' + v; b.className = save[key] === v ? 'on' : ''; b.onclick = () => { save[key] = v; store(); fn(v); audio.play('tick'); for (const o of s.children) o.classList.toggle('on', o === b); }; s.append(b); } return [l, s]; }
function fillSets() {
  const vol = (label, key) => { const l = document.createElement('label'), r = document.createElement('input'); l.textContent = label; l.htmlFor = r.id = 'v-' + key; r.type = 'range'; r.min = 0; r.max = 1; r.step = 0.05; r.value = save[key]; r.oninput = () => { save[key] = +r.value; store(); audio.volumes(save.music, save.sfx); if (key === 'sfx') audio.play('tick'); }; return [l, r]; };
  $('#sets').replaceChildren(...seg('Glow', 'glow', [['Soft', 'soft'], ['Strong', 'strong'], ['Off', 'off']], (v) => stage.setGlow(v)), ...seg('Floor reflections', 'reflections', [['On', true], ['Off', false]], (v) => (stage.reflections = v)), ...seg('Screen shake', 'shake', [['Full', 1], ['Low', 0.35], ['Off', 0]], (v) => (stage.shakeAmt = v)), ...vol('Music', 'music'), ...vol('Effects', 'sfx'));
}
function results() {
  const r = game.grade(), s = game.stats, t = Math.round(s.time); $('#wonT').textContent = `${game.era.name} is free`; $('#grade').textContent = r.letter; $('#res').innerHTML = [['Score', game.score.toLocaleString('en-US')], ['Time', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`], ['Longest combo', s.best], ['Perfect dodges', s.perfect], ['Damage taken', Math.round(s.taken)], ['Deaths', s.deaths]].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join(''); $('#p-won [data-go=next]').textContent = game.eraIdx + 1 < ERAS.length ? `Next: ${ERAS[game.eraIdx + 1].name}` : 'All eras'; show('won');
}

// ---------------------------------------------------------------- first-time tips: one thing at a time
const k = (a) => `<kbd>${input.label(a)}</kbd>`;
const TIPS = [['move', () => `Move with ${k('move')}. You can walk towards and away from the screen too.`], ['light', () => `Attack with ${k('light')}. Try it on the crate.`], ['jump', () => `Jump with ${k('jump')}`], ['dash', () => `Dash with ${k('dash')}. You can't be hurt while dashing.`], ['heavy', () => `Heavy attack with ${k('heavy')}. It launches enemies and breaks shields.`], ['special', () => `Your bar is full. Press ${k('special')} for a burst.`]];
let tipAt = 0, tipDone = false;
function tips(dt) {
  if (tipAt >= TIPS.length) return; const id = TIPS[tipAt][0], h = game.hero; if (id === 'move' && h.dist > 2.5) tipDone = true; if (tipDone) { tipDone = false; tipAt++; shell.tipT = -0.5; hud.tip(''); if (tipAt >= TIPS.length) { save.tips.done = true; store(); } return; }
  shell.tipT += dt; const ok = shell.tipT > 0.4 && !(id === 'special' && h.special < 100) && !game.boss && !(hud.bannerT > 0); hud.tip(ok ? TIPS[tipAt][1]() : '');
}

// ---------------------------------------------------------------- camera
function cam(dt, snap = false) {
  const h = game.hero; if (state === 'title' || state === 'load') { const wide = innerWidth / innerHeight > 1; stage.follow(h.x - (wide ? 1.05 : 0), dt, { dist: wide ? 0.40 : 0.62, y: wide ? 0.95 : 0.55, snap }); return; }
  let x = h.x + (game.lock ? 0 : 1.6 * h.face), dist = 1, y = 1.95; const half = 7.95 * stage.aspect / 2;
  if (game.lock) { const [a, b] = game.lock, m = (a + b) / 2, r = Math.max(0, (b - a) / 2 - half + 1.2); let ex = 0, n = 0; for (const e of game.alive) { ex += e.x; n++; } if (n) x = x * 0.72 + (ex / n) * 0.28; x = Math.max(m - r, Math.min(m + r, x)); }
  if (game.boss) { dist = 1.1; y = 2.15; if (shell.bossT > 0) { shell.bossT -= dt; x = game.boss.x - 0.6; dist = 0.68; y = 1.8; } else if (game.boss.state === 'dead') { x = (h.x + game.boss.x) / 2; dist = 0.85; } }
  if (state === 'won') { x = h.x - (innerWidth > innerHeight ? 1.2 : 0); dist = 0.5; y = 0.98; } else if (h.state === 'dead') dist = 0.8; stage.follow(x, dt, { dist, y, snap });
}

// ---------------------------------------------------------------- loop
const NONE = { mx: 0, mz: 0 }; const timer = new THREE.Timer(); timer.connect(document);
function menuInput(m) {
  if (m.pause) { if (state === 'play') return pause(); if (state === 'pause') return page === 'pause' ? resume() : show('pause'); if (state === 'title' && page !== 'title') return show('title'); }
  if (!page || page === 'load') return; const L = [...document.querySelectorAll(`#p-${page} button, #p-${page} input`)].filter((b) => b.offsetParent); let i = L.indexOf(document.activeElement); const nav = input.nav; if (nav && L.length) { const f = L[i]; if (f?.type === 'range' && nav[0]) { f.value = +f.value + nav[0] * 0.1; f.oninput(); } else { i = (Math.max(0, i) + (nav[0] || nav[1]) + L.length) % L.length; L[i].focus(); audio.play('tick'); if (L[i].classList.contains('era')) L[i].click(); } } if (m.ok && i >= 0) L[i].click(); if (m.back && $(`#p-${page} [data-go=back]`)) $(`#p-${page} [data-go=back]`).click();
}
addEventListener('keydown', (e) => { if (!page || page === 'load' || !/^Arrow/.test(e.code) || document.activeElement?.type === 'range') return; const L = [...document.querySelectorAll(`#p-${page} button, #p-${page} input`)].filter((b) => b.offsetParent), i = L.indexOf(document.activeElement); if (!L.length) return; const cols = page === 'select' && i < 6 && i >= 0 ? getComputedStyle($('#eras')).gridTemplateColumns.split(' ').length : 1; L[(Math.max(0, i) + { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.code] + L.length) % L.length].focus(); e.preventDefault(); });

function step(dt) { // dt: real seconds since the last frame
  const I = input.read(); menuInput(I.menu); if (state === 'load' || !game) return false; audio.update(); if (state === 'pause') return false;
  shared.uTime.value += dt; let gdt = dt; const T0 = game.time;
  if (state === 'title') { game.hero.t += dt; titleT += dt; game.time += dt; } else { game.update(dt, state === 'play' ? (bot ? bot.input(game, dt) : I.play) : NONE); gdt = game.time - T0; if (shell.fast) game.events.length = 0; else feel.run(game); }
  fx.begin(); view.update(gdt); cam(dt); scenery.update(stage.look.x); fx.update(gdt, game);
  if (state === 'play') { hud.update(dt, view.exprNow); tips(dt); const h = game.hero; if (h.state === 'free' && h.moving > 1.5) { const s = Math.floor(view.hero.phase * 2 + 0.25); if (s !== stepAt) { stepAt = s; audio.play('step'); } } }
  else if (state === 'won' || state === 'over') { if (page === '') hud.draw(dt); endT += dt; if (page === '' && endT > (state === 'won' ? 2.2 : 0.6)) { hud.clear(); if (state === 'won') results(); else { $('#overT').textContent = game.boss ? `${game.boss.d.name} had ${Math.ceil(game.boss.hp / game.boss.maxHp * 100)}% health left.` : `You reached fight ${game.next + 1} of ${game.enc.length}.`; show('over'); } body.dataset.state = state; } }
  return true;
}
function loop(ts) { timer.update(ts); const raw = timer.getDelta(); if (step(Math.min(raw, 1 / 20))) stage.render(raw); }

input.active = () => state === 'play'; input.onKey = () => audio.unlock(); input.onDevice = (d) => (body.dataset.dev = d); body.dataset.dev = input.device; input.menu = {};
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); audio.ctx?.suspend(); } else audio.ctx?.resume(); }); addEventListener('blur', pause);
stage.renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); pause(); });

(async function boot() {
  show('load'); await frame(2); stage.setGlow(save.glow); stage.reflections = save.reflections; stage.shakeAmt = save.shake; audio.volumes(save.music, save.sfx); fx = new FX(stage.scene); view = new View(stage, fx); hud = new Hud(stage); hud.lab = (a) => input.label(a); finish(); feel = new Feel({ stage, view, fx, hud, audio, shell }); const n = ERAS.findIndex((e) => !save.best[e.id]); eraPick = Math.max(0, n); await toTitle(); stage.renderer.setAnimationLoop(loop);
})();

// For tests and for tinkering in the console.
window.__game = {
  get state() { return state; }, get page() { return page; }, get g() { return game; }, get score() { return game?.score; }, get lives() { return game?.hero.lives; }, get drawCalls() { return stage.stats?.calls; }, get triangles() { return stage.stats?.tris; }, get view() { return view; }, get fx() { return fx; }, get hud() { return hud; }, stage, save, ERAS, CAST, audio, input, strideOf,
  start: (i = 0, o) => play(i, o), pose, auto(on = true, skill = 0.7) { bot = on ? new Bot(skill, 3) : null; }, god(v = true) { game.god = v; },
  /** Plays ahead with the bot and without drawing. until(game) may stop it early. */
  skip(sec, until = () => false) { const b = new Bot(0.8, 9); let t = 0; while (t < sec && game.state === 'play' && !until(game)) { game.update(1 / 60, b.input(game, 1 / 60)); if (until(game)) break; game.events.length = 0; t += 1 / 60; } hud.shown = game.score; cam(0, true); return t; },
  frame(dt = 1 / 60, n = 1, draw = true) { for (let i = 0; i < n; i++) { hud.quiet = !draw || i < n - 1; step(dt); } hud.quiet = false; if (draw) stage.render(0); }, stop() { stage.renderer.setAnimationLoop(null); }, run() { stage.renderer.setAnimationLoop(loop); },
};

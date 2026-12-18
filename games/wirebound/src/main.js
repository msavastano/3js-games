// Wirebound: boot, render loop, camera, drawing the game state, HUD, menus and the test hook.
// Rules live in game.js; this file only draws them and turns input into intent.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CFG, WEAPONS, HERO_COLORS } from './config.js';
import { LEVELS } from './levels.js';
import { G, loadLevel, step, onEvent, debug as gameDebug, setSeed } from './game.js';
import { DynBatch, instantiate, rgb, resetPose } from './rig.js';
import { model, prebuildAll } from './models.js';
import { poseHumanoid, poseDrone } from './anim.js';
import { buildWorld } from './world.js';
import { Input, BINDINGS } from './input.js';
import { Sfx } from './sfx.js';
import { botIntent, resetBot } from './bot.js';

const PI = Math.PI;
const isTouch = matchMedia('(pointer: coarse)').matches;
const storage = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};

// ------------------------------------------------------------------ renderer, scene, post
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const DPR = Math.min(window.devicePixelRatio, isTouch ? 1.5 : 2);
renderer.setPixelRatio(DPR);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.NoToneMapping; // neon colors are authored directly
renderer.info.autoReset = false;
renderer.domElement.tabIndex = 0;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CFG.camera.fov, window.innerWidth / window.innerHeight, 0.1, 400);

const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: isTouch ? 2 : 4 });
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(DPR);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), ...CFG.fx.glow.soft);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const GLOW_LEVELS = ['soft', 'strong', 'off'];
let glowLevel = storage.get('wirebound.glowLevel', storage.get('wirebound.glow', true) ? 'soft' : 'off');
if (!GLOW_LEVELS.includes(glowLevel)) glowLevel = 'soft';
let glowOn = glowLevel !== 'off';
function applyGlow() {
  glowOn = glowLevel !== 'off';
  if (glowOn) [bloom.strength, bloom.radius, bloom.threshold] = CFG.fx.glow[glowLevel];
}
function cycleGlow() {
  glowLevel = GLOW_LEVELS[(GLOW_LEVELS.indexOf(glowLevel) + 1) % GLOW_LEVELS.length];
  storage.set('wirebound.glowLevel', glowLevel);
  applyGlow(); updateToggles();
}
applyGlow();

// thick lines for fighters and effects, thin lines for animated scenery
const dyn = new DynBatch(scene, { maxSegs: 36000, maxTris: 36000, fat: true, linewidth: CFG.fx.heroLine });
const amb = new DynBatch(scene, { maxSegs: 16000, maxTris: 8000, fat: false });

// ------------------------------------------------------------------ systems
const $ = (s) => document.querySelector(s);
const input = new Input(renderer.domElement, $('#stick'));
input.bindButtons($('#touch'));
const sfx = new Sfx();
prebuildAll();

const shake = { trauma: 0, x: 0, y: 0, add(a) { this.trauma = Math.min(1, this.trauma + a); } };
let hitStop = 0, slowT = 0, slowK = 1, quiet = false, botOn = false;
let world = null, worldLevel = -1;

const app = { state: 'menu', runScoreAtLevelStart: 0, unlocked: storage.get('wirebound.unlocked', 0), best: storage.get('wirebound.best', 0), attract: true };

// ------------------------------------------------------------------ particles: neon streaks drawn into the dyn batch
const PN = 900;
const PA = { x: new Float32Array(PN), y: new Float32Array(PN), z: new Float32Array(PN), vx: new Float32Array(PN), vy: new Float32Array(PN), vz: new Float32Array(PN),
  life: new Float32Array(PN), max: new Float32Array(PN), r: new Float32Array(PN), g: new Float32Array(PN), b: new Float32Array(PN), grav: new Float32Array(PN), next: 0 };
function burst(x, y, z, color, count = 14, speed = 6, life = 0.45, grav = 14) {
  if (quiet) return;
  const c = rgb(color);
  for (let n = 0; n < count; n++) {
    const i = PA.next; PA.next = (PA.next + 1) % PN;
    const a = Math.random() * PI * 2, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u), v = speed * (0.35 + Math.random() * 0.65);
    PA.x[i] = x; PA.y[i] = y; PA.z[i] = z;
    PA.vx[i] = Math.cos(a) * s * v; PA.vy[i] = Math.abs(u) * v * 0.8 + speed * 0.25; PA.vz[i] = Math.sin(a) * s * v * 0.6;
    PA.life[i] = PA.max[i] = life * (0.6 + Math.random() * 0.4);
    PA.r[i] = c[0]; PA.g[i] = c[1]; PA.b[i] = c[2]; PA.grav[i] = grav;
  }
}
function updateParticles(dt) {
  for (let i = 0; i < PN; i++) {
    if (PA.life[i] <= 0) continue;
    PA.life[i] -= dt;
    PA.vy[i] -= PA.grav[i] * dt;
    PA.x[i] += PA.vx[i] * dt; PA.y[i] += PA.vy[i] * dt; PA.z[i] += PA.vz[i] * dt;
    if (PA.y[i] < 0.02) { PA.y[i] = 0.02; PA.vy[i] *= -0.35; PA.vx[i] *= 0.7; }
  }
}
function drawParticles() {
  for (let i = 0; i < PN; i++) {
    if (PA.life[i] <= 0) continue;
    const k = PA.life[i] / PA.max[i];
    const L = 0.03;
    dyn.seg(PA.x[i], PA.y[i], PA.z[i], PA.x[i] - PA.vx[i] * L, PA.y[i] - PA.vy[i] * L, PA.z[i] - PA.vz[i] * L,
      PA.r[i] * k + 0.6 * k * k, PA.g[i] * k + 0.6 * k * k, PA.b[i] * k + 0.6 * k * k, PA.r[i] * k * 0.3, PA.g[i] * k * 0.3, PA.b[i] * k * 0.3);
  }
}

// one-shot effects: expanding rings, lightning
const fxRings = [], fxArcs = [];
function ringFx(x, z, maxR, color, dur = 0.45) { if (!quiet) fxRings.push({ x, z, r: 0.2, maxR, c: rgb(color), t: 0, dur }); }

// ------------------------------------------------------------------ floating text (damage numbers)
const floaters = [];
for (let i = 0; i < 28; i++) {
  const el = document.createElement('span');
  $('#floaters').appendChild(el);
  floaters.push({ el, t: 0, life: 0, x: 0, y: 0, z: 0 });
}
let floaterNext = 0;
function floatText(text, x, y, z, color, size = 18) {
  if (quiet) return;
  const f = floaters[floaterNext]; floaterNext = (floaterNext + 1) % floaters.length;
  f.el.textContent = text; f.el.style.color = color; f.el.style.fontSize = `${size}px`;
  f.el.style.textShadow = `0 0 6px ${color}, 0 0 2px #000`;
  f.el.style.display = 'block';
  f.t = 0; f.life = 0.8; f.x = x + (Math.random() - 0.5) * 0.4; f.y = y; f.z = z;
}
const _proj = new THREE.Vector3();
// names floating over shield, Fury and 1UP pickups on the ground, so you know what they are
const tagPool = [];
function updateTags() {
  let n = 0;
  if (G.level && !quiet && (app.state === 'playing' || app.state === 'paused')) {
    const w = window.innerWidth, h = window.innerHeight;
    for (const p of G.pickups) {
      const P = CFG.pickups[p.kind];
      if (!P?.tag) continue;
      _proj.set(p.x, p.y + 1.3, p.z).project(camera);
      if (_proj.z > 1 || Math.abs(_proj.x) > 1.1) continue;
      let el = tagPool[n];
      if (!el) { el = document.createElement('span'); $('#tags').appendChild(el); tagPool.push(el); }
      if (el._t !== P.tag) { el._t = P.tag; el.textContent = P.tag; el.style.color = P.color; el.style.textShadow = `0 0 6px ${P.color}, 0 0 2px #000`; }
      el.style.display = 'block';
      el.style.transform = `translate(${(_proj.x * 0.5 + 0.5) * w}px, ${(-_proj.y * 0.5 + 0.5) * h}px) translate(-50%, -50%)`;
      n++;
    }
  }
  for (let i = n; i < tagPool.length; i++) if (tagPool[i].style.display !== 'none') tagPool[i].style.display = 'none';
}
function updateFloaters(dt) {
  const w = window.innerWidth, h = window.innerHeight;
  for (const f of floaters) {
    if (f.life <= 0) continue;
    f.t += dt;
    if (f.t >= f.life) { f.life = 0; f.el.style.display = 'none'; continue; }
    _proj.set(f.x, f.y + f.t * 1.6, f.z).project(camera);
    const k = f.t / f.life;
    f.el.style.transform = `translate(${(_proj.x * 0.5 + 0.5) * w}px, ${(-_proj.y * 0.5 + 0.5) * h}px) translate(-50%, -50%) scale(${1 + (1 - k) * 0.35})`;
    f.el.style.opacity = `${1 - k * k}`;
  }
}

// ------------------------------------------------------------------ HUD
const ui = {
  heroPanel: $('#heroPanel'), scorePanel: $('#scorePanel'), hpFill: $('#hpFill'), hpLag: $('#hpLag'), shFill: $('#shFill'),
  lives: $('#lives'), shBar: $('#shBar'), weaponName: $('#weaponName'), weaponTier: $('#weaponTier'), fury: $('#fury'), score: $('#score'),
  levelName: $('#levelName'), combo: $('#combo'), comboN: $('#comboN'), bossPanel: $('#bossPanel'), bossName: $('#bossName'),
  bossFill: $('#bossFill'), go: $('#go'), toast: $('#toast'), bossCard: $('#bossCard'), flash: $('#flash'), hint: $('#hint'),
  touch: $('#touch'), pauseBtn: $('#pauseBtn'),
  screens: { menu: $('#menu'), story: $('#story'), paused: $('#paused'), clear: $('#clear'), over: $('#over'), won: $('#won') },
};
let hudKey = '', toastT = 0, goT = 0;
function toast(t1, t2 = '', color = '#ffe95a', dur = 2.2) {
  if (quiet) return;
  ui.toast.querySelector('.t1').textContent = t1;
  ui.toast.querySelector('.t2').textContent = t2;
  ui.toast.style.color = color;
  ui.toast.classList.add('show');
  toastT = dur;
}
function flashScreen(color = '#ff2040', a = 0.35) {
  if (quiet) return;
  ui.flash.style.transition = 'none'; ui.flash.style.background = color; ui.flash.style.opacity = `${a}`;
  requestAnimationFrame(() => { ui.flash.style.transition = 'opacity 0.35s'; ui.flash.style.opacity = '0'; });
}
function updateHud(dt) {
  toastT -= dt; if (toastT <= 0) ui.toast.classList.remove('show');
  goT -= dt; ui.go.classList.toggle('show', goT > 0 && app.state === 'playing');
  const h = G.hero;
  const playing = app.state !== 'menu' && !!h;
  if ((ui.heroPanel.style.display === 'flex') !== playing) portraitRect = null;
  ui.heroPanel.style.display = playing ? 'flex' : 'none';
  ui.scorePanel.style.display = playing ? 'block' : 'none';
  if (!h) return;
  const w = WEAPONS[h.weapon];
  const boss = G.boss && G.boss.state !== 'dead' && G.boss.state !== 'intro' ? G.boss : null;
  const key = `${Math.round(h.hp)}|${Math.round(h.shield)}|${h.lives}|${h.weapon}|${Math.ceil(h.furyT)}|${G.score}|${G.combo}|${boss ? Math.ceil(boss.hp) : -1}|${app.state}`;
  if (key === hudKey) return;
  hudKey = key;
  ui.hpFill.style.width = `${(h.hp / h.maxHp) * 100}%`;
  ui.hpLag.style.width = `${(h.hp / h.maxHp) * 100}%`;
  ui.shFill.style.width = `${(h.shield / CFG.hero.maxShield) * 100}%`;
  ui.shBar.style.visibility = h.shield > 0 ? 'visible' : 'hidden';
  ui.lives.textContent = '◆'.repeat(Math.max(0, h.lives));
  ui.weaponName.textContent = w.name;
  ui.weaponName.style.color = w.color;
  ui.weaponTier.textContent = '★'.repeat(w.tier) + '☆'.repeat(4 - w.tier);
  ui.fury.textContent = h.furyT > 0 ? `FURY: +${Math.round((CFG.pickups.fury.mult - 1) * 100)}% damage · ${Math.ceil(h.furyT)}s` : '';
  ui.score.textContent = G.score.toLocaleString('en-US');
  ui.levelName.textContent = G.level ? `${G.level.name.toUpperCase()} · ${G.level.year}` : '';
  ui.combo.style.opacity = G.combo >= 3 ? '1' : '0';
  ui.comboN.textContent = G.combo;
  ui.bossPanel.classList.toggle('show', !!boss && app.state === 'playing');
  if (boss) { ui.bossName.textContent = boss.def.name.toUpperCase(); ui.bossFill.style.width = `${Math.max(0, boss.hp / boss.maxHp) * 100}%`; }
}

// ------------------------------------------------------------------ events from the rules → sound, particles, shake
const WHITE = '#ffffff';
onEvent((type, d) => {
  if (type === 'levelStart') return;
  // screens change even during fast-forward (tests); showClear/showOver ignore the attract mode
  if (type === 'levelClear') { if (!quiet) sfx.fanfare(); setTimeout(() => showClear(d), quiet ? 50 : 1400); return; }
  if (type === 'gameOver') { if (!quiet) sfx.gameOver(); sfx.stopMusic(); setTimeout(() => showOver(), quiet ? 50 : 900); return; }
  if (quiet) return;
  const h = G.hero;
  switch (type) {
    case 'swing': sfx.swing(d.heavy); break;
    case 'strike': if (d.hits) hitStop = Math.max(hitStop, d.heavy ? 0.085 : 0.045); break;
    case 'hit':
      sfx.hit(d.dmg, d.big);
      burst(d.x, d.y, d.z, d.color, d.big ? 18 : 10, d.big ? 9 : 6, 0.4);
      burst(d.x, d.y, d.z, WHITE, 5, 5, 0.25);
      floatText(String(d.dmg), d.x, d.y + 0.4, d.z, d.big ? '#ffe95a' : '#ffffff', d.big ? 24 : 18);
      shake.add(d.big ? 0.22 : 0.08);
      break;
    case 'kill':
      sfx.kill(d.boss);
      burst(d.x, d.y, d.z, d.color, d.boss ? 120 : 34, d.boss ? 14 : 9, d.boss ? 1.3 : 0.7);
      floatText(`+${d.pts}`, d.x, d.y + 1.2, d.z, '#ff4fd8', 16);
      ringFx(d.x, d.z, d.boss ? 6 : 1.8, d.color, 0.4);
      break;
    case 'heroHit': sfx.heroHit(); shake.add(0.45); flashScreen('#ff2040', 0.28); hitStop = Math.max(hitStop, 0.06); burst(d.x, d.y, d.z, '#ff3d6e', 14, 7, 0.4); break;
    case 'shieldHit': sfx.shield(); burst(d.x, d.y, d.z, '#4fc3ff', 16, 6, 0.4); if (d.broke) toast('SHIELD DOWN', '', '#4fc3ff', 1.2); break;
    case 'heroDie': shake.add(0.8); flashScreen('#ff2040', 0.5); slowT = 0.9; slowK = 0.35; sfx.heroHit(); break;
    case 'respawn': sfx.respawn(); flashScreen('#3fd4ff', 0.4); burst(d.x, 1, d.z, HERO_COLORS.body, 40, 10, 0.7); ringFx(d.x, d.z, 5, HERO_COLORS.body, 0.5);
      toast('TIME REWIND', `${h.lives} ${h.lives === 1 ? 'try' : 'tries'} left`, HERO_COLORS.body); break;
    case 'jump': sfx.jump(); break;
    case 'dash': sfx.dash(); burst(d.x, d.y + 0.8, d.z, HERO_COLORS.body, 10, 3, 0.3, 0); break;
    case 'land': if (d.heavy) { sfx.land(); burst(d.x, 0.1, d.z, '#ffffff', 6, 3, 0.3); } break;
    case 'pickup': sfx.pickup(); toast(d.label, d.desc, d.color, d.kind === 'fury' ? 3 : 1.8); burst(d.x, 0.8, d.z, d.color, 22, 6, 0.6); break;
    case 'weapon': {
      const w = WEAPONS[d.id];
      sfx.weapon(); flashScreen(w.color, 0.25);
      toast(`${w.name.toUpperCase()}  ${'★'.repeat(w.tier)}`, `DMG ${w.dmg} · REACH ${w.reach} · ${w.blurb}`, w.color, 3.2);
      burst(d.x, 1, d.z, w.color, 40, 8, 0.8); ringFx(d.x, d.z, 3, w.color);
      break;
    }
    case 'healthFull': toast('HEALTH FULL', 'Hearts wait here until you need them', '#ff7aa2', 1.8); break;
    case 'weaponWorse': sfx.denied(); toast('You carry a better weapon', WEAPONS[d.id].name, '#aaaaaa', 1.4); break;
    case 'crateHit': sfx.crate(); burst(d.x, 0.6, d.z, '#ffd36e', 5, 4, 0.3); break;
    case 'crateBreak': burst(d.x, 0.6, d.z, '#ffd36e', 26, 7, 0.6); ringFx(d.x, d.z, 1.4, '#ffd36e', 0.3); break;
    case 'zoneClear': if (!d.last) { sfx.go(); goT = 3.2; } break;
    case 'bossIntro':
      ui.bossCard.querySelector('.n').textContent = d.name.toUpperCase();
      ui.bossCard.querySelector('.t').textContent = d.title.toUpperCase();
      ui.bossCard.classList.add('show');
      sfx.roar(); sfx.playMusic(G.level.theme, true);
      break;
    case 'bossLand': shake.add(0.8); sfx.slam(); burst(d.x, 0.2, d.z, '#ffffff', 40, 10, 0.7); ringFx(d.x, d.z, 7, G.boss.def.color, 0.6); break;
    case 'bossFight': ui.bossCard.classList.remove('show'); break;
    case 'bossPhase2': sfx.roar(); toast(`${d.name.toUpperCase()} IS ENRAGED`, 'Faster attacks, new tricks', '#ff3d6e', 2); break;
    case 'bossDown': slowT = 1.6; slowK = 0.3; shake.add(1); flashScreen('#ffffff', 0.6); sfx.stopMusic(); break;
    case 'shard': sfx.shard(); toast('TIME SHARD', 'Grab it to finish the era', '#7df9ff', 3); break;
    case 'telegraph': sfx.telegraph(); break;
    case 'shoot': sfx.shoot(d.kind); break;
    case 'slam': sfx.slam(); shake.add(0.35); ringFx(d.x, d.z, d.r, d.color, 0.35); burst(d.x, 0.2, d.z, d.color, 24, 8, 0.5); break;
    case 'enemySlam': sfx.slam(); shake.add(0.2); break;
    case 'bossSlam': sfx.slam(); shake.add(d.small ? 0.4 : 0.7); burst(d.x, 0.2, d.z, '#ffffff', 30, 10, 0.6); break;
    case 'arc': sfx.zap(); fxArcs.push({ pts: d.pts, t: 0 }); for (const p of d.pts) burst(p[0], p[1], p[2], '#7df9ff', 10, 6, 0.35); break;
    case 'beamCharge': sfx.beamCharge(); break;
    case 'beamFire': sfx.beamFire(); shake.add(0.3); break;
    case 'explode': sfx.slam(); shake.add(0.2); burst(d.x, 0.3, d.z, d.color, 22, 9, 0.5); ringFx(d.x, d.z, 1.5, d.color, 0.3); break;
    case 'stagger': toast('STAGGERED!', 'Free hits', '#ffe95a', 1.2); sfx.weapon(); break;
    case 'summon': sfx.roar(); break;
    case 'enemySwing': sfx.swing(!!d.boss); break;
    case 'enemyDash': case 'bossLeap': sfx.dash(); break;
    default: break;
  }
});

// ------------------------------------------------------------------ level setup and app states
function setWorldFor(i) {
  if (worldLevel === i) return;
  world?.dispose();
  world = buildWorld(scene, LEVELS[i]);
  worldLevel = i;
}

function setState(next) {
  app.state = next;
  for (const [name, el] of Object.entries(ui.screens)) el.classList.toggle('show', name === next);
  ui.touch.classList.toggle('show', isTouch && next === 'playing');
  ui.pauseBtn.classList.toggle('show', isTouch && next === 'playing');
  if (next === 'playing') renderer.domElement.focus();
  if (next !== 'playing' && next !== 'paused') { toastT = 0; ui.toast.classList.remove('show'); }
  hudKey = '';
}

function startAttract() {
  const i = Math.min(app.unlocked, LEVELS.length - 1);
  quiet = true;
  setSeed(7);
  loadLevel(i, { lives: 9 });
  setWorldFor(i);
  resetBot();
  app.attract = true;
  renderLevelSelect();
  setState('menu');
}

function beginLevel(i, keep = {}) {
  quiet = false;
  app.attract = false;
  setSeed(1000 + i * 17 + Math.floor(Math.random() * 1000));
  loadLevel(i, keep);
  app.runScoreAtLevelStart = G.score;
  app.livesAtLevelStart = G.hero.lives;
  setWorldFor(i);
  clearFx();
  snapCamera();
  const L = LEVELS[i];
  $('#storyEra').textContent = `ERA ${i + 1} OF ${LEVELS.length} · ${L.era.toUpperCase()}`;
  $('#storyName').textContent = L.name.toUpperCase();
  $('#storyYear').textContent = L.year;
  $('#storyText').textContent = L.story;
  $('#storyTip').textContent = [
    'Tip: up and down move you in depth. Step off an enemy\'s lane to dodge it, then step back in to hit.',
    'Tip: steam brutes can\'t be interrupted by light hits. Use heavy attacks or dash away when they glow.',
    'Tip: troopers fire along their lane. Watch for the aim line and step out of it.',
  ][i];
  ui.bossCard.classList.remove('show');
  setState('story');
}

function clearFx() {
  PA.life.fill(0); fxRings.length = 0; fxArcs.length = 0;
  for (const f of floaters) { f.life = 0; f.el.style.display = 'none'; }
  heroWeaponTrail.length = 0;
}

function showClear(r) {
  if (app.state !== 'playing') return;
  const i = G.levelIndex;
  app.unlocked = Math.max(app.unlocked, Math.min(i + 1, LEVELS.length - 1));
  storage.set('wirebound.unlocked', app.unlocked);
  app.best = Math.max(app.best, G.score);
  storage.set('wirebound.best', app.best);
  $('#clearName').textContent = G.level.name.toUpperCase();
  $('#clearGrade').textContent = r.grade;
  const mm = Math.floor(r.time / 60), ss = String(Math.floor(r.time % 60)).padStart(2, '0');
  $('#clearResults').innerHTML = [
    ['Time', `${mm}:${ss}`], ['Foes defeated', r.kills], ['Best combo', `${r.maxCombo} hits`], ['Damage taken', r.damageTaken],
    ['Era bonus', `+${r.bonus.toLocaleString('en-US')}`], ['Score', r.score.toLocaleString('en-US')],
  ].map(([a, b]) => `<span>${a}</span><span>${b}</span>`).join('');
  const last = i >= LEVELS.length - 1;
  $('#nextBtn').textContent = last ? 'Finish' : 'Next era';
  setState('clear');
}

function showOver() {
  if (app.state !== 'playing') return;
  $('#overText').textContent = `${G.level.name} claimed you. Score ${G.score.toLocaleString('en-US')}. Retry the era with fresh tries.`;
  setState('over');
}

function showWon() {
  app.best = Math.max(app.best, G.score);
  storage.set('wirebound.best', app.best);
  $('#wonText').textContent = `All six Time Shards recovered. Final score ${G.score.toLocaleString('en-US')} · best ${app.best.toLocaleString('en-US')}.`;
  sfx.fanfare();
  setState('won');
}

function renderLevelSelect() {
  const el = $('#levelSelect');
  el.innerHTML = '';
  LEVELS.forEach((L, i) => {
    const b = document.createElement('button');
    b.className = 'small alt';
    b.dataset.action = 'level';
    b.dataset.level = i;
    b.textContent = `${i + 1}. ${L.name}`;
    b.disabled = false; // every era is open; Play continues from the furthest one reached
    el.appendChild(b);
  });
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  sfx.unlock();
  const a = btn.dataset.action;
  if (a === 'play') beginLevel(0);
  else if (a === 'level') beginLevel(Number(btn.dataset.level));
  else if (a === 'fight') fight();
  else if (a === 'resume') setState('playing');
  else if (a === 'pause' && app.state === 'playing') setState('paused');
  else if (a === 'retry') beginLevel(G.levelIndex, { score: app.runScoreAtLevelStart, lives: CFG.hero.lives });
  else if (a === 'next') nextLevel();
  else if (a === 'menu') { sfx.stopMusic(); startAttract(); }
  else if (a === 'glow') cycleGlow();
  else if (a === 'mute') { sfx.setMuted(!sfx.muted); updateToggles(); }
});
function updateToggles() {
  $('#glowBtn').textContent = `Glow: ${glowLevel}`;
  $('#muteBtn').textContent = `Sound: ${sfx.muted ? 'off' : 'on'}`;
}
function fight() {
  sfx.unlock();
  sfx.playMusic(G.level.theme);
  setState('playing');
  toast(G.level.name.toUpperCase(), `${G.level.era} · start weapon: ${WEAPONS[G.hero.weapon].name}`, '#3fd4ff', 2.5);
}
function nextLevel() {
  const i = G.levelIndex;
  if (i >= LEVELS.length - 1) { showWon(); return; }
  beginLevel(i + 1, { score: G.score, lives: Math.max(CFG.hero.lives, G.hero.lives) });
}
for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => sfx.unlock());
document.addEventListener('visibilitychange', () => { if (document.hidden && app.state === 'playing') setState('paused'); });
window.addEventListener('blur', () => { if (app.state === 'playing') setState('paused'); });
window.addEventListener('contextmenu', (e) => e.preventDefault());

// ------------------------------------------------------------------ camera
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let camX = 6;
const TAN = Math.tan(THREE.MathUtils.degToRad(CFG.camera.fov / 2));
// Landscape: pull back until the whole arena is on screen even at the near edge of the band, so nobody
// fights from off camera. Portrait: frame a fixed width around the hero instead.
let camDist = CFG.camera.dist;
function camWantDist() {
  const aspect = camera.aspect;
  if (aspect < 1) return Math.max(CFG.camera.dist, 5.4 / (TAN * aspect));
  const w = (G.lock ? (G.lock.r - G.lock.l) / 2 : CFG.lockHalfWidth) + 0.25;
  return Math.max(CFG.camera.dist, w / (TAN * aspect) + (CFG.band.zMax - CFG.camera.lookZ));
}
function camFrame() {
  return { dist: camDist, half: TAN * camDist * camera.aspect };
}
function camTargetX() {
  const h = G.hero;
  const { half } = camFrame();
  let x = h ? h.x + h.facing * CFG.camera.lead : 6;
  if (G.lock) {
    const l = G.lock.l + half, r = G.lock.r - half;
    x = l <= r ? Math.min(r, Math.max(l, x)) : (G.lock.l + G.lock.r) / 2;
  }
  if (G.level) x = Math.min(G.level.length - half + 1, Math.max(half - 1, x));
  return x;
}
function snapCamera() { camDist = camWantDist(); camX = camTargetX(); }
function updateCamera(dt, t) {
  camDist += (camWantDist() - camDist) * (1 - Math.exp(-3 * dt));
  camX += (camTargetX() - camX) * (1 - Math.exp(-5 * dt));
  const { dist } = camFrame();
  const k = dist / CFG.camera.dist;
  shake.trauma = Math.max(0, shake.trauma - dt * 1.7);
  const s = shake.trauma * shake.trauma * 0.55;
  const sx = Math.sin(t * 47.3) * s, sy = Math.sin(t * 39.1 + 1.7) * s;
  camPos.set(camX + sx, CFG.camera.height * k + sy, CFG.camera.lookZ + dist);
  camLook.set(camX + sx * 0.5, CFG.camera.lookY, CFG.camera.lookZ);
  camera.position.copy(camPos);
  camera.lookAt(camLook);
}

// ------------------------------------------------------------------ drawing the game state
const heroRig = instantiate(model('hero'));
const weaponRigs = {};
function heroWeaponRig(id) {
  let r = weaponRigs[id];
  if (!r) { r = instantiate(model(`w:${id}`)); r.root.matrixAutoUpdate = false; weaponRigs[id] = r; }
  return r;
}
const heroWeaponTrail = [];
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const C = {
  shadow: [0.004, 0.003, 0.01], hero: rgb(HERO_COLORS.body), scarf: rgb(HERO_COLORS.scarf), white: [1, 1, 1],
  hpBg: [0.02, 0.02, 0.03], hpFg: rgb('#ff3d6e'), shield: rgb('#4fc3ff'), warn: rgb('#ff3d3d'), gold: rgb('#ffe95a'),
};

function shadow(x, z, r) { dyn.disc(x, 0.03, z, r * 1.15, r * 0.55, 10, C.shadow[0], C.shadow[1], C.shadow[2]); }

function blinkFlash(e, t) {
  if (e.flash > 0) return e.isBoss ? 0.35 : 0.6;
  const tele = e.state === 'windup' || e.state === 'aim' || e.state === 'comboWind' || (e.state === 'charge' && !e.chargeDir) || (e.state === 'leap');
  if (tele) return Math.sin(t * 38) > 0 ? (e.isBoss ? 0.4 : 0.55) : 0.05;
  return 0;
}

// Scarf cloth: each tail is a chain of points pinned at the back of the neck. Gravity pulls it
// down, the air the hero runs through pushes it back, and a little flutter keeps it alive.
const SCARF_N = 9, SCARF_LEN = 0.075;
const scarf = { tails: [[], []], prev: [[], []], ready: false };
function updateScarf(h, neck, dt, t) {
  const ax = neck.x - h.facing * 0.07, ay = neck.y - 0.02, az = neck.z - 0.03;
  if (!scarf.ready || Math.hypot(scarf.tails[0][0][0] - ax, scarf.tails[0][0][1] - ay) > 2) {
    for (let k = 0; k < 2; k++) {
      scarf.tails[k] = []; scarf.prev[k] = [];
      for (let i = 0; i < SCARF_N; i++) { const q = [ax - h.facing * i * SCARF_LEN, ay - i * 0.02, az + k * 0.05]; scarf.tails[k].push(q); scarf.prev[k].push([...q]); }
    }
    scarf.ready = true;
  }
  if (dt <= 0) return;
  const step = Math.min(dt, 1 / 30);
  const wind = -(h.vx ?? 0) * 0.9, windZ = -(h.vz ?? 0) * 0.5;
  for (let k = 0; k < 2; k++) {
    const ch = scarf.tails[k], pv = scarf.prev[k];
    for (let i = 1; i < SCARF_N; i++) {
      const q = ch[i], o = pv[i];
      const flutter = Math.sin(t * 11 + i * 0.8 + k * 2) * (1.5 + Math.abs(wind) * 0.4);
      const vx = (q[0] - o[0]) * 0.94, vy = (q[1] - o[1]) * 0.94, vz = (q[2] - o[2]) * 0.94;
      o[0] = q[0]; o[1] = q[1]; o[2] = q[2];
      q[0] += vx + (wind - h.facing * 0.8) * step * step * 6;
      q[1] += vy + (-9 + flutter) * step * step;
      q[2] += vz + (windZ + Math.cos(t * 7 + i + k) * 0.6) * step * step;
      if (q[1] < 0.03) q[1] = 0.03;
    }
    ch[0][0] = ax; ch[0][1] = ay - k * 0.03; ch[0][2] = az + k * 0.05;
    for (let it = 0; it < 4; it++) {
      for (let i = 1; i < SCARF_N; i++) {
        const a = ch[i - 1], b = ch[i];
        const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
        const len = Math.hypot(dx, dy, dz) || 1e-6;
        const f = (len - SCARF_LEN) / len;
        if (i === 1) { b[0] -= dx * f; b[1] -= dy * f; b[2] -= dz * f; }
        else { a[0] += dx * f * 0.5; a[1] += dy * f * 0.5; a[2] += dz * f * 0.5; b[0] -= dx * f * 0.5; b[1] -= dy * f * 0.5; b[2] -= dz * f * 0.5; }
      }
    }
  }
}

// ------------------------------------------------------------------ Kai's portrait in the HUD
// A second, close-up render of the same hero model into the box next to the health bar. The
// face mirrors what the hero is doing (shouting on swings, wincing when hit, blinking).
const pScene = new THREE.Scene();
const pDyn = new DynBatch(pScene, { maxSegs: 5000, maxTris: 7000, fat: true, linewidth: 1.5 });
const pCam = new THREE.PerspectiveCamera(22, 1, 0.05, 20);
const pRig = instantiate(model('hero'));
const pEnt = { x: 0, y: 0, z: 0, facing: 1, scale: 1, anim: 'idle', animP: 0, seed: 1.7, vx: 0, vy: 0, hitFrac: 0.4 };
const portraitEl = document.getElementById('portrait');
let portraitRect = null;
function renderPortrait(t) {
  const h = G.hero;
  if (!h || !(app.state === 'playing' || app.state === 'paused') || !portraitEl.offsetWidth) return;
  if (!portraitRect) portraitRect = portraitEl.getBoundingClientRect();
  const r = portraitRect;
  pDyn.setResolution(r.width, r.height);
  pEnt.anim = h.anim; pEnt.animP = h.animP; pEnt.hitFrac = h.hitFrac; pEnt.vx = h.vx * 0.5; pEnt.vy = 0;
  pEnt.runPhase = h.runPhase; pEnt.moveAmt = h.moveAmt; pEnt.atkPose = h.atkPose;
  poseHumanoid(pRig, pEnt, t);
  // keep the bust calm and facing the viewer; only the face, head and hair act
  const b = pRig.b;
  b.flip.position.set(0, 0, 0); b.flip.scale.set(1, 1, 1);
  b.root.rotation.set(0, 0.36, 0);
  b.hips.rotation.set(0, 0, 0); b.hips.position.y = pRig.tpl.bones[pRig.tpl.index.get('hips')].pos[1];
  b.spine.rotation.set(0.04, 0, 0);
  b.head.rotation.x *= 0.4; b.head.rotation.y = b.head.rotation.y * 0.4 - 0.12; b.head.rotation.z *= 0.5;
  b.armR.rotation.set(0.05, 0, -0.12); b.armL.rotation.set(0.05, 0, 0.12);
  const hurt = h.state === 'hurt' || h.state === 'air' || h.state === 'down' || h.flash > 0;
  portraitEl.classList.toggle('hurt', hurt);
  pDyn.begin();
  pDyn.rig(pRig, h.flash > 0 ? 0.35 : 0, 1, null);
  pDyn.end();
  const hy = pRig.tpl.meta.headY;
  pCam.position.set(0.0, hy + 0.04, 2.2);
  pCam.lookAt(0.0, hy - 0.02, 0);
  const y = window.innerHeight - r.bottom;
  renderer.setScissorTest(true);
  renderer.setScissor(r.left + 2, y + 2, r.width - 4, r.height - 4);
  renderer.setViewport(r.left + 2, y + 2, r.width - 4, r.height - 4);
  renderer.setClearColor(0x070512, 1);
  renderer.clear(true, true, false);
  renderer.render(pScene, pCam);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
}

function drawHero(t, realDt) {
  const h = G.hero;
  if (!h) return;
  shadow(h.x, h.z, 0.5);
  const hc = h.furyT > 0 ? rgb('#ff9a2f') : C.hero;
  dyn.ring(h.x, 0.04, h.z, 0.62, 18, hc[0] * 0.8, hc[1] * 0.8, hc[2] * 0.8);
  const blink = h.invuln > 0 && h.state !== 'dash' && Math.floor(h.invuln * 14) % 2 === 0;
  const dim = h.state === 'dead' ? Math.max(0.15, 1 - h.t * 0.6) : blink ? 0.35 : 1;
  poseHumanoid(heroRig, h, t);
  dyn.rig(heroRig, h.flash > 0 ? 0.8 : 0, dim);
  // weapon follows the hand bone
  const wr = heroWeaponRig(h.weapon);
  wr.root.matrix.copy(heroRig.b.hand.matrixWorld);
  dyn.rig(wr, h.flash > 0 ? 0.8 : 0, dim);
  // swing trail: the blade's path over the last frames
  const swinging = h.state === 'attack' && h.atk && h.animP > h.hitFrac * 0.6 && h.animP < Math.min(1, h.hitFrac + 0.45);
  if (swinging) {
    const tip = wr.tpl.meta.tip, base = wr.tpl.meta.base;
    _v.fromArray(tip).applyMatrix4(wr.root.matrix);
    _v2.fromArray([base[0], base[1], (base[2] + tip[2]) * 0.45]).applyMatrix4(wr.root.matrix);
    heroWeaponTrail.unshift([_v.x, _v.y, _v.z, _v2.x, _v2.y, _v2.z]);
    if (heroWeaponTrail.length > 9) heroWeaponTrail.pop();
  } else if (heroWeaponTrail.length) heroWeaponTrail.pop();
  const wc = rgb(WEAPONS[h.weapon].color);
  for (let i = 0; i < heroWeaponTrail.length - 1; i++) {
    const a = heroWeaponTrail[i], b = heroWeaponTrail[i + 1];
    const k = 1 - i / heroWeaponTrail.length, k2 = 1 - (i + 1) / heroWeaponTrail.length;
    dyn.seg(a[0], a[1], a[2], b[0], b[1], b[2], 0.5 + wc[0] * k, 0.5 + wc[1] * k, 0.5 + wc[2] * k, wc[0] * k2, wc[1] * k2, wc[2] * k2);
    dyn.seg(a[3], a[4], a[5], b[3], b[4], b[5], wc[0] * k * 0.6, wc[1] * k * 0.6, wc[2] * k * 0.6);
    if (i % 2 === 0) dyn.seg(a[0], a[1], a[2], a[3], a[4], a[5], wc[0] * k * 0.5, wc[1] * k * 0.5, wc[2] * k * 0.5);
  }
  // anime scarf: two cloth tails simulated as verlet chains, drawn as ribbons
  heroRig.b.head.getWorldPosition(_v);
  updateScarf(h, _v, realDt, t);
  for (let tail = 0; tail < 2; tail++) {
    const ch = scarf.tails[tail];
    for (let i = 0; i < ch.length - 1; i++) {
      const a = ch[i], b = ch[i + 1];
      const w = 0.055 * (1 - i / ch.length) + 0.012;
      const k = (1 - i * 0.07) * dim;
      const cr = C.scarf[0] * k, cg = C.scarf[1] * k, cb = C.scarf[2] * k;
      dyn.seg(a[0], a[1] + w, a[2], b[0], b[1] + w * 0.85, b[2], cr, cg, cb);
      dyn.seg(a[0], a[1] - w, a[2], b[0], b[1] - w * 0.85, b[2], cr, cg, cb);
      if (i % 2 === 1) dyn.seg(a[0], a[1] + w, a[2], a[0], a[1] - w, a[2], cr * 0.6, cg * 0.6, cb * 0.6);
      dyn.tri(a[0], a[1] + w, a[2], b[0], b[1] + w * 0.85, b[2], b[0], b[1] - w * 0.85, b[2], cr * 0.18, cg * 0.18, cb * 0.18);
      dyn.tri(a[0], a[1] + w, a[2], b[0], b[1] - w * 0.85, b[2], a[0], a[1] - w, a[2], cr * 0.18, cg * 0.18, cb * 0.18);
    }
    const e = ch[ch.length - 1];
    dyn.seg(e[0], e[1] + 0.02, e[2], e[0], e[1] - 0.02, e[2], C.scarf[0] * dim, C.scarf[1] * dim, C.scarf[2] * dim);
  }
  // shield bubble
  if (h.shield > 0) {
    const s = 0.4 + 0.6 * (h.shield / CFG.hero.maxShield);
    for (let i = 0; i < 3; i++) {
      const a = t * 1.5 + (i * PI) / 3;
      dyn.ring(h.x, h.y + 0.95, h.z, 1.05, 14, C.shield[0] * s * 0.7, C.shield[1] * s * 0.7, C.shield[2] * s * 0.7, true, a, a + PI * 0.9);
    }
  }
}

function drawEnemy(e, t) {
  const tpl = model(e.type);
  const rig = e._rig ?? (e._rig = instantiate(tpl));
  if (tpl.meta.kind === 'drone') {
    poseDrone(rig, e, t);
    shadow(e.x, e.z, 0.35 + Math.max(0, 0.3 - e.y * 0.05));
  } else {
    poseHumanoid(rig, e, t);
    shadow(e.x, e.z, e.isBoss ? 1.3 : 0.45 * Math.sqrt(e.def.mass));
  }
  let dim = 1;
  if (e.state === 'dead') dim = Math.max(0, 1 - e.t / (e.isBoss ? 3 : 1.2)) * (Math.sin(t * 50) > -0.3 ? 1 : 0.3);
  if (e.state === 'enter' && !e.isBoss) dim = 0.8;
  dyn.rig(rig, blinkFlash(e, t), dim);
  // telegraph: aim line along the lane for shooters
  if (e.state === 'aim' && e.def.proj) {
    const k = Math.min(1, e.t / e.def.windup);
    const c = rgb(e.def.color, 0.25 + 0.5 * k);
    const y = e.def.proj.y, x0 = e.x + e.facing * 0.8;
    dyn.seg(x0, y, e.z, x0 + e.facing * 9 * k, y, e.z, c[0], c[1], c[2], 0, 0, 0);
  }
  // HP bar (regular enemies, shown briefly after a hit)
  if (!e.isBoss && e.hpShow > 0 && e.state !== 'dead') {
    const w = 0.9 + e.def.hp / 160, y = e.y + e.h + (e.def.kind === 'flyer' ? 0.1 : 0.35), x0 = e.x - w / 2, z = e.z;
    const f = Math.max(0, e.hp / e.maxHp);
    const a = Math.min(1, e.hpShow * 2);
    dyn.tri(x0, y, z, x0 + w, y, z, x0 + w, y + 0.11, z, C.hpBg[0], C.hpBg[1], C.hpBg[2]);
    dyn.tri(x0, y, z, x0 + w, y + 0.11, z, x0, y + 0.11, z, C.hpBg[0], C.hpBg[1], C.hpBg[2]);
    dyn.seg(x0, y + 0.055, z + 0.01, x0 + w * f, y + 0.055, z + 0.01, C.hpFg[0] * a, C.hpFg[1] * a, C.hpFg[2] * a);
    dyn.seg(x0, y + 0.11, z, x0 + w, y + 0.11, z, 0.25 * a, 0.25 * a, 0.25 * a);
  }
  // boss leap target marker
  if (e.isBoss && e.state === 'leapAir' && e.leapTo) {
    const pulse = 0.6 + 0.4 * Math.sin(t * 25);
    dyn.ring(e.leapTo[0], 0.05, e.leapTo[1], 1.8, 24, C.warn[0] * pulse, C.warn[1] * pulse, C.warn[2] * pulse);
  }
}

const projRot = { arrow: 0, rivet: 0, bolt: 0, plasma: 0, rune: 0, photon: 0 };
const WAVES = new Set(['rune', 'photon', 'petal', 'nova']); // the hero's heavy-attack crescents
function drawProjectile(p, t) {
  const rig = p._rig ?? (p._rig = instantiate(model(p.kind)));
  resetPose(rig);
  rig.root.position.set(p.x, p.y, p.z);
  rig.root.rotation.y = p.facing > 0 ? PI / 2 : -PI / 2;
  if (p.kind === 'plasma' || p.kind === 'spore') rig.root.rotation.x = t * 8;
  if (p.kind === 'disc') rig.root.rotation.y += t * 14;
  if (p.kind === 'ray') rig.root.scale.setScalar(1 + Math.sin(t * 30) * 0.12);
  const wave = WAVES.has(p.kind);
  if (wave) rig.root.scale.setScalar(1 + (0.8 - p.life) * 0.6);
  dyn.rig(rig, 0, wave ? Math.min(1, p.life * 3) : 1);
}

function drawPickup(p, t) {
  if (p.kind === 'weapon') {
    const rig = p._rig ?? (p._rig = instantiate(model(`w:${p.weaponId}`)));
    resetPose(rig);
    const y = 0.75 + Math.sin(t * 2.4 + p.t) * 0.12 + p.y;
    rig.root.position.set(p.x, y, p.z);
    rig.root.rotation.set(-PI / 2, t * 1.6, 0, 'YXZ');
    dyn.rig(rig, 0, 1);
    const c = rgb(WEAPONS[p.weaponId].color);
    const pulse = 0.5 + 0.3 * Math.sin(t * 4);
    dyn.ring(p.x, 0.04, p.z, 0.7, 16, c[0] * pulse, c[1] * pulse, c[2] * pulse);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * PI * 2 + t;
      dyn.seg(p.x + Math.cos(a) * 0.55, 0.05, p.z + Math.sin(a) * 0.35, p.x + Math.cos(a) * 0.15, 2.4, p.z + Math.sin(a) * 0.1, c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, 0, 0, 0);
    }
    return;
  }
  const rig = p._rig ?? (p._rig = instantiate(model(p.kind)));
  resetPose(rig);
  rig.root.position.set(p.x, p.y + 0.55 + Math.sin(t * 3 + p.t) * 0.1, p.z);
  rig.root.rotation.y = t * 2 + p.t;
  // Hearts are dimmed while health is full: they wait on the ground until they can heal.
  const full = (p.kind === 'health' || p.kind === 'feast') && G.hero && G.hero.hp >= G.hero.maxHp;
  dyn.rig(rig, 0, full ? 0.4 : 1);
  shadow(p.x, p.z, 0.3);
}

function drawCrate(c, t) {
  if (c.hp <= 0) return;
  const rig = c._rig ?? (c._rig = instantiate(model(c.model)));
  resetPose(rig);
  const s = c.shake > 0 ? Math.sin(t * 60) * c.shake * 0.4 : 0;
  rig.root.position.set(c.x + s, 0, c.z);
  rig.root.rotation.z = s * 0.5;
  rig.root.rotation.y = 0.35;
  dyn.rig(rig, c.shake > 0.15 ? 0.6 : 0, 1);
  shadow(c.x, c.z, 0.55);
  if (c.model === 'chest') { // a glint so the chest reads as special
    const k = 0.5 + 0.5 * Math.sin(t * 5);
    dyn.seg(c.x, 1.0, c.z, c.x, 1.5 + k * 0.3, c.z, C.gold[0] * k, C.gold[1] * k, C.gold[2] * k, 0, 0, 0);
  }
}

function drawHazards(t) {
  for (const z of G.hazards) {
    const c = rgb(z.color);
    if (z.kind === 'ring') {
      const k = 1 - z.r / z.maxR;
      for (const [rr, b] of [[z.r, 1], [z.r - 0.25, 0.5]]) {
        if (rr <= 0) continue;
        const n = 40;
        for (let i = 0; i < n; i++) {
          const a0 = (i / n) * PI * 2, a1 = ((i + 1) / n) * PI * 2;
          dyn.seg(z.x + Math.cos(a0) * rr, 0.08, z.z + (Math.sin(a0) * rr) / 1.25, z.x + Math.cos(a1) * rr, 0.08, z.z + (Math.sin(a1) * rr) / 1.25,
            (c[0] + 0.3) * k * b, (c[1] + 0.3) * k * b, (c[2] + 0.3) * k * b);
        }
      }
    } else if (z.kind === 'beam') {
      if (z.t < z.warn) {
        const blink = Math.sin(t * (12 + z.t * 20)) > 0 ? 0.8 : 0.25;
        for (const dz of [-0.55, 0.55]) dyn.seg(z.x0, 0.05, z.z + dz, z.x1, 0.05, z.z + dz, c[0] * blink, c[1] * blink, c[2] * blink);
        for (let x = z.x0; x < z.x1; x += 1.2) dyn.seg(x, 0.05, z.z, x + 0.6, 0.05, z.z, c[0] * 0.6, c[1] * 0.6, c[2] * 0.6);
      } else {
        const k = 1 - (z.t - z.warn) / z.fire;
        for (let i = 0; i < 7; i++) {
          const y = 0.4 + i * 0.25, dz = Math.sin(i * 2.1 + t * 30) * 0.18;
          dyn.seg(z.x0, y, z.z + dz, z.x1, y, z.z + dz, (c[0] + 0.5) * k, (c[1] + 0.5) * k, (c[2] + 0.5) * k);
        }
        dyn.seg(z.x0, 1.2, z.z, z.x1, 1.2, z.z, 2 * k, 2 * k, 2 * k);
      }
    } else if (z.kind === 'marker') {
      if (z.exploded) continue;
      const k = Math.min(1, z.t / z.warn);
      const blink = Math.sin(t * (10 + k * 30)) > 0 ? 1 : 0.4;
      dyn.ring(z.x, 0.06, z.z, z.r, 20, c[0] * blink, c[1] * blink, c[2] * blink);
      dyn.ring(z.x, 0.06, z.z, z.r * (1 - k) + 0.05, 14, 1, 1, 1);
      const top = 8 * (1 - k);
      dyn.seg(z.x, 0.1 + top, z.z, z.x, 0.6 + top, z.z, c[0], c[1], c[2]);
    }
  }
}

function drawFx(dt, t) {
  for (const f of fxRings) {
    f.t += dt;
    const k = Math.min(1, f.t / f.dur);
    f.r = 0.2 + (f.maxR - 0.2) * (1 - (1 - k) ** 3);
    const a = 1 - k;
    dyn.ring(f.x, 0.07, f.z, f.r, 28, f.c[0] * a + 0.3 * a, f.c[1] * a + 0.3 * a, f.c[2] * a + 0.3 * a);
  }
  for (let i = fxRings.length - 1; i >= 0; i--) if (fxRings[i].t >= fxRings[i].dur) fxRings.splice(i, 1);
  for (const f of fxArcs) {
    f.t += dt;
    const a = 1 - f.t / 0.3;
    for (let i = 0; i < f.pts.length - 1; i++) {
      const p = f.pts[i], q = f.pts[i + 1];
      let px = p[0], py = p[1], pz = p[2];
      for (let s = 1; s <= 6; s++) {
        const u = s / 6;
        const nx = p[0] + (q[0] - p[0]) * u + (s < 6 ? (Math.random() - 0.5) * 0.5 : 0);
        const ny = p[1] + (q[1] - p[1]) * u + (s < 6 ? (Math.random() - 0.5) * 0.5 : 0);
        const nz = p[2] + (q[2] - p[2]) * u;
        dyn.seg(px, py, pz, nx, ny, nz, 0.6 * a + 0.4, a + 0.3, a + 0.3);
        px = nx; py = ny; pz = nz;
      }
    }
  }
  for (let i = fxArcs.length - 1; i >= 0; i--) if (fxArcs[i].t >= 0.3) fxArcs.splice(i, 1);
  // the Time Shard
  if (G.shard && !G.shard.taken) {
    const s = G.shard;
    const rig = s._rig ?? (s._rig = instantiate(model('shard')));
    resetPose(rig);
    rig.root.position.set(s.x, 1.4 + Math.sin(t * 2) * 0.2, s.z);
    rig.root.rotation.y = t * 1.5;
    dyn.rig(rig, 0.2 + 0.2 * Math.sin(t * 6), 1);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2 + t * 0.7;
      dyn.seg(s.x + Math.cos(a) * 0.4, 0, s.z + Math.sin(a) * 0.25, s.x + Math.cos(a) * 0.1, 6, s.z, 0.4, 0.9, 1, 0, 0, 0);
    }
  }
}

function drawAmbient(t) {
  if (!world) return;
  for (const a of world.ambient) {
    if (!a.wide && Math.abs(a.x - camX) > 60) continue;
    a.update(t);
    amb.rig(a.rig, 0, 1);
  }
}

function draw(t, dt) {
  dyn.begin();
  amb.begin();
  if (G.level) {
    for (const c of G.crates) drawCrate(c, t);
    for (const p of G.pickups) drawPickup(p, t);
    for (const e of G.enemies) drawEnemy(e, t);
    drawHero(t, dt);
    for (const p of G.projectiles) drawProjectile(p, t);
    drawHazards(t);
  }
  drawFx(dt, t);
  drawParticles();
  drawAmbient(t);
  dyn.end();
  amb.end();
}

// ------------------------------------------------------------------ input → intent
const intent = { mx: 0, mz: 0, attack: false, heavy: false, jump: false, dash: false };
const _axis = { x: 0, y: 0 };
function readIntent() {
  input.axis(_axis);
  intent.mx = _axis.x; intent.mz = _axis.y;
  intent.attack = input.action('attack');
  intent.heavy = input.action('heavy');
  intent.jump = input.action('jump');
  intent.dash = input.action('dash');
  return intent;
}

// ------------------------------------------------------------------ main loop
function update(realDt, t) {
  input.pollPad();
  if (input.wasPressed('KeyM')) { sfx.setMuted(!sfx.muted); updateToggles(); }
  if (input.wasPressed('KeyG') && app.state !== 'playing') cycleGlow();
  if (app.state === 'playing' && input.action('pause')) setState('paused');
  else if (app.state === 'paused' && input.action('pause')) setState('playing');
  else if (app.state === 'menu' && input.wasPressed('Enter')) beginLevel(0);
  else if (app.state === 'story' && input.action('confirm')) { fight(); input.endFrame(); }
  else if (app.state === 'clear' && input.wasPressed('Enter')) nextLevel();
  else if ((app.state === 'over') && input.wasPressed('Enter')) beginLevel(G.levelIndex, { score: app.runScoreAtLevelStart, lives: CFG.hero.lives });
  else if (app.state === 'won' && input.wasPressed('Enter')) startAttract();

  // slow motion for big moments, hit-stop for impacts
  let dt = realDt;
  if (slowT > 0) { slowT -= realDt; dt *= slowK; }
  if (hitStop > 0) { hitStop -= realDt; dt = 0; }

  const simulate = app.state === 'playing' || (app.state === 'menu' && app.attract);
  if (simulate && dt > 0) {
    const I = app.state === 'menu' || botOn ? botIntent(G, intent, dt) : readIntent();
    step(dt, I);
    if (app.state === 'menu' && (G.phase === 'over' || G.phase === 'clear' || G.time > 200)) { setSeed(Math.floor(Math.random() * 1e6)); loadLevel(G.levelIndex, { lives: 9 }); resetBot(); }
    if (app.state === 'menu' && G.phase === 'bossDown') { /* keep going */ }
  }
  if (app.state !== 'paused') updateParticles(dt);
  updateCamera(realDt, t);
  updateFloaters(app.state === 'paused' ? 0 : realDt);
  updateTags();
  updateHud(realDt);
}

function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloom.resolution.set(w, h);
  dyn.setResolution(w, h);
  portraitRect = null;
}
window.addEventListener('resize', onResize);
onResize();

const timer = new THREE.Timer();
timer.connect(document);
renderer.setAnimationLoop((timestamp) => {
  timer.update(timestamp);
  const realDt = Math.min(timer.getDelta(), 1 / 20);
  const t = timer.getElapsed();
  update(realDt, t);
  draw(t, app.state === 'paused' ? 0 : realDt);
  renderer.info.reset(); // autoReset is off so the counts cover every pass of the frame, not just the last
  if (glowOn) composer.render(); else renderer.render(scene, camera);
  renderPortrait(t);
  input.endFrame();
});

updateToggles();
startAttract();
snapCamera();

// ------------------------------------------------------------------ test hook
window.__game = {
  get state() { return app.state; },
  get phase() { return G.phase; },
  get level() { return G.levelIndex; },
  get levelCount() { return LEVELS.length; },
  get hp() { return G.hero?.hp; },
  get lives() { return G.hero?.lives; },
  get score() { return G.score; },
  get weapon() { return G.hero?.weapon; },
  get heroState() { return G.hero?.state; },
  get x() { return G.hero?.x; },
  get z() { return G.hero?.z; },
  get zone() { return G.zoneIdx; },
  get locked() { return !!G.lock; },
  get enemies() { return G.enemies.filter((e) => e.state !== 'dead').length; },
  get bossHp() { return G.boss ? G.boss.hp : null; },
  get combo() { return G.combo; },
  get drawCalls() { return renderer.info.render.calls; },
  get triangles() { return renderer.info.render.triangles; },
  get segs() { return dyn.nSeg; },
  get sceneSegs() { return world?.stats.segs; },
  G,
  start(level = 0) { beginLevel(level); fight(); },
  debug: {
    /** Run the rules for `sec` seconds of game time without drawing (bot plays by default). */
    simulate(sec, { bot = true, stopOn = null } = {}) {
      const was = quiet; quiet = true;
      const I = { mx: 0, mz: 0, attack: false, heavy: false, jump: false, dash: false };
      const n = Math.round(sec * 60);
      let i = 0;
      for (; i < n; i++) {
        step(1 / 60, bot ? botIntent(G, I, 1 / 60) : I);
        if (G.phase === 'over' || G.phase === 'clear') break;
        if (stopOn && stopOn(G)) break;
      }
      quiet = was;
      toastT = Math.min(toastT, 0); ui.toast.classList.remove('show');
      snapCamera();
      return { t: G.time, phase: G.phase, hp: G.hero.hp, lives: G.hero.lives, zone: G.zoneIdx, x: G.hero.x, weapon: G.hero.weapon, steps: i };
    },
    bot(on = true) { botOn = on; resetBot(); },
    warpToZone(n) { gameDebug.warpToZone(n); snapCamera(); },
    killAll: gameDebug.killAll,
    setWeapon: gameDebug.setWeapon,
    heal: gameDebug.heal,
    drop: gameDebug.drop,
    glow(on) { glowLevel = on === true ? 'soft' : on === false ? 'off' : on; applyGlow(); updateToggles(); },
    bloom(strength, radius, threshold) { bloom.strength = strength; bloom.radius = radius; bloom.threshold = threshold; },
    screenOf(x, y, z) { _v3.set(x, y, z).project(camera); return { x: (_v3.x * 0.5 + 0.5) * innerWidth, y: (-_v3.y * 0.5 + 0.5) * innerHeight }; },
  },
};

// Sunveil: build a Dyson swarm around a moody star.
// main.js wires things together: game states, the human controller (input -> sim actions),
// sound, HUD and the loop. Rules live in sim.js, drawing in view.js, the AI in ai.js.
import * as THREE from 'three';
import { CFG } from './config.js';
import { Sim, panelYield, efficiency, heatEq } from './sim.js';
import { createBuilderAI } from './ai.js';
import { createCoach, LESSONS } from './coach.js';
import { View } from './view.js';
import { Input } from './input.js';
import { Sfx } from './sfx.js';

const view = new View();
const input = new Input(view.renderer.domElement);
const sfx = new Sfx();

// ------------------------------------------------------------------ helpers
const $ = (sel) => document.querySelector(sel);
const storage = { // localStorage throws in some sandboxed iframes
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fmtE = (x) => (Math.abs(x) >= 1000 ? `${(x / 1000).toFixed(1)}k` : `${Math.floor(x)}`);
const pct = (x) => `${Math.round(x * 100)}%`;
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ui = {
  bank: $('#bank'), net: $('#net'), flow: $('#flow'), blackout: $('#blackout'),
  power: $('#power'), powerbar: $('#powerbar'), goaldetail: $('#goaldetail'),
  mood: $('#mood'), stardetail: $('#stardetail'), flarewarn: $('#flarewarn'),
  hint: $('#hint'), toolbar: $('#toolbar'), buyShield: $('#buy-shield'), mute: $('#mute'),
  tooltip: $('#tooltip'), toast: $('#toast'),
  overTitle: $('#over-title'), overText: $('#over-text'), overStats: $('#over-stats'),
  overLessons: $('#over-lessons'), restartBtn: $('#restart-btn'),
  coachTitle: $('#coach-title'), coachText: $('#coach-text'),
  screens: { menu: $('#menu'), paused: $('#paused'), over: $('#over') },
};

// ------------------------------------------------------------------ game state
const game = {
  state: 'menu', // 'menu' | 'playing' | 'paused' | 'over'
  sim: null,
  demo: null, // { sim, ai } running behind the menu
  autoplay: null, // AI driving the human builder (demo mode, test hook)
  mode: 'play', // 'play' | 'demo' (the AI plays and the coach explains)
  coach: null,
  speed: 1,
  endDelay: 0,
  coachVersion: -1,
  best: storage.get('sunveil.best', { winTime: null, power: 0 }),
  peakPower: 0,
  rot: 0, // on-screen rotate buttons: -1, 0, 1
  toastT: 0,
  hintT: 0,
  sfxT: {}, // throttles
  alarmT: 0,
  muted: storage.get('sunveil.muted', false),
};
sfx.setMuted(game.muted);

function newSeed() { return (Math.random() * 2 ** 31) >>> 0; }

function makeDemo() {
  const sim = new Sim({ seed: newSeed() });
  const ai = createBuilderAI(sim, sim.player);
  for (let i = 0; i < 95 * 20; i++) { ai.update(0.05); sim.step(0.05); sim.events.length = 0; } // a swarm already underway
  return { sim, ai };
}

function setState(next) {
  game.state = next;
  document.body.dataset.state = next;
  for (const [name, el] of Object.entries(ui.screens)) el.classList.toggle('show', name === next);
  if (next === 'playing') view.renderer.domElement.focus();
  if (next !== 'playing') hideTooltip();
}

const DEMO_SEED = 1; // a typical game: ~3.5 minutes, a few flares get through, one panel burns

function resetRun(sim) {
  game.sim = sim;
  game.demo = null;
  game.peakPower = 0;
  game.rot = 0;
  game.endDelay = 0;
  game.coachVersion = -1;
  view.reset();
  hudCache.clear();
}

function startGame() {
  resetRun(new Sim({ seed: newSeed() }));
  game.mode = 'play';
  game.autoplay = game.coach = null;
  game.speed = 1;
  document.body.classList.remove('demo');
  ui.restartBtn.textContent = 'Play again';
  setState('playing');
}

/** Demo: the AI plays a whole game while the coach explains the orbit strategy. */
function startDemo(seed = DEMO_SEED) {
  resetRun(new Sim({ seed }));
  game.mode = 'demo';
  game.autoplay = createBuilderAI(game.sim, game.sim.player);
  game.coach = createCoach(game.sim, game.sim.player);
  setSpeed(2);
  document.body.classList.add('demo');
  ui.restartBtn.textContent = 'Play it yourself';
  setState('playing');
}

function setSpeed(x) {
  game.speed = x;
  for (const b of document.querySelectorAll('#democtl .speed')) b.classList.toggle('on', Number(b.dataset.speed) === x);
}

function takeOver() {
  if (game.mode !== 'demo') return;
  game.mode = 'play';
  game.autoplay = game.coach = null;
  game.speed = 1;
  document.body.classList.remove('demo');
  ui.restartBtn.textContent = 'Play again';
  toast('Your swarm now. Good luck!');
}

function exitToMenu() {
  game.mode = 'play';
  game.autoplay = game.coach = null;
  document.body.classList.remove('demo');
  setState('menu');
}

function endGame(result) {
  const sim = game.sim, me = sim.player, st = me.stats;
  const won = result.winner === me;
  const demo = game.mode === 'demo';
  ui.overLessons.innerHTML = demo ? LESSONS.map((l) => `<li>${escapeHtml(l)}</li>`).join('') : '';
  if (demo) {
    ui.overTitle.textContent = won ? 'Demo complete' : 'Demo over';
    const orbits = sim.rings.filter((r) => r.panels.some((p) => p.owner === me)).length;
    ui.overText.textContent = won
      ? `The AI completed the sphere in ${fmtTime(result.t)}: ${st.built} panels launched onto ${orbits === 1 ? 'a single orbit' : `${orbits} orbits`}, `
        + `${st.burned} lost to heat, and ${st.blocked} flare hits caught by the shield.`
      : 'The AI ran out of power this time.';
    sfx.win();
  } else if (won) {
    game.best.winTime = game.best.winTime === null ? result.t : Math.min(game.best.winTime, result.t);
    ui.overTitle.textContent = 'Sphere complete!';
    ui.overText.textContent = `Your swarm turns 90% of the star's light into power. Kardashev Type II in ${fmtTime(result.t)}.`;
    sfx.win();
  } else {
    ui.overTitle.textContent = 'Blackout';
    ui.overText.textContent = `Output fell below demand and the bank ran dry at ${fmtTime(result.t)}. Sphere power peaked at ${pct(game.peakPower)}.`;
    sfx.gameOver();
  }
  if (!demo) {
    game.best.power = Math.max(game.best.power ?? 0, game.peakPower);
    storage.set('sunveil.best', game.best);
  }
  const rows = [
    ['Panels launched', st.built],
    ['Lost to heat', st.burned],
    ['Lost to collisions', st.collided],
    ['Flare hits blocked', st.blocked],
    ['Debris cleared', st.zapped],
    ['Energy harvested', fmtE(st.harvested)],
    ['Best win', game.best.winTime === null ? 'none yet' : fmtTime(game.best.winTime)],
  ];
  ui.overStats.innerHTML = rows.map(([k, v]) => `<span>${escapeHtml(k)}</span><b>${escapeHtml(v)}</b>`).join('');
  setState('over');
}

// ------------------------------------------------------------------ buttons
document.addEventListener('click', (e) => {
  const action = e.target.closest('[data-action]')?.dataset.action;
  if (action === 'start' || action === 'restart') startGame();
  else if (action === 'demo') startDemo();
  else if (action === 'speed') setSpeed(Number(e.target.closest('[data-action]').dataset.speed));
  else if (action === 'takeover') takeOver();
  else if (action === 'exit') exitToMenu();
  else if (action === 'resume') setState('playing');
  else if (action === 'shield') buyShield();
  else if (action === 'mute') toggleMute();
});
for (const [id, dir] of [['#rot-left', 1], ['#rot-right', -1]]) {
  const el = $(id);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); game.rot = dir; });
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(type, () => { if (game.rot === dir) game.rot = 0; });
}
for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => sfx.unlock());
document.addEventListener('visibilitychange', () => { if (document.hidden && game.state === 'playing') setState('paused'); });
window.addEventListener('blur', () => { if (game.state === 'playing') setState('paused'); });

function toggleMute() {
  game.muted = !game.muted;
  sfx.setMuted(game.muted);
  storage.set('sunveil.muted', game.muted);
  ui.mute.textContent = game.muted ? 'Sound off' : 'Sound on';
}
ui.mute.textContent = game.muted ? 'Sound off' : 'Sound on';

function toast(msg) {
  ui.toast.textContent = msg;
  ui.toast.classList.add('show');
  game.toastT = 1.8;
}

// ------------------------------------------------------------------ human controller
// Everything the player does goes through the same Sim actions the AI uses.
const _hit = { r: 0, theta: 0 };

function buyShield() {
  if (game.state !== 'playing') return;
  const res = game.sim.buyShield(game.sim.player);
  if (!res.ok) { toast(res.reason); sfx.denied(); }
}

function act(tap) {
  const sim = game.sim, me = sim.player;
  if (!view.pick(tap.x, tap.y, _hit)) return;
  if (_hit.r < CFG.orbit.minR - 0.15) { // near the star: aim the shield
    if (!me.shield.plates) { toast('Buy a shield plate first (B)'); sfx.denied(); return; }
    sim.aimShield(me, _hit.theta);
    sfx.block();
    return;
  }
  const picked = sim.pickAt(_hit.r, _hit.theta, tap.touch ? 0.9 : CFG.debris.pickRadius);
  let res;
  if (picked?.kind === 'debris') res = sim.zap(me, picked.obj);
  else if (picked?.kind === 'stray' && picked.obj.owner === me) res = sim.reboost(me, picked.obj);
  else {
    res = sim.placePanel(me, _hit.r, _hit.theta);
    if (res.ok) sfx.place(Math.min(1, panelYield(res.r) / 2.5));
  }
  if (!res.ok) { toast(res.reason); sfx.denied(); }
}

function controlHuman(dt) {
  const sim = game.sim, me = sim.player;
  let dir = game.rot;
  if (input.isDown('KeyA', 'ArrowLeft', 'KeyQ')) dir += 1;
  if (input.isDown('KeyD', 'ArrowRight', 'KeyE')) dir -= 1;
  if (dir && me.shield.plates) sim.rotateShield(me, Math.sign(dir), dt);
  if (input.wasPressed('KeyB', 'Digit1')) buyShield();
  for (const tap of input.taps) if (tap.button === 0) act(tap);
}

// ------------------------------------------------------------------ hover preview + tooltip
function hideTooltip() { ui.tooltip.classList.remove('show'); view.setPreview(null); }

function zoneLine(zone) {
  if (zone === 'scorching') return '<span class="bad">Scorching: any flare burns it, low efficiency</span>';
  if (zone === 'hot') return '<span class="warn">Hot: strong flares burn it</span>';
  return '<span class="good">Cool: safe from single flares</span>';
}

function updateHover() {
  const h = input.hover;
  if (game.state !== 'playing' || game.mode === 'demo' || !h.active || !h.mouse || input.dragging || !view.pick(h.x, h.y, _hit) || _hit.r > CFG.orbit.maxR + 1.2) { hideTooltip(); return; }
  const sim = game.sim, me = sim.player;
  let html;
  if (_hit.r < CFG.orbit.minR - 0.15) {
    view.setPreview({ kind: 'aim', theta: _hit.theta });
    html = me.shield.plates ? 'Click to turn your shield here' : '<span class="warn">Buy a shield plate (B) to block flares</span>';
  } else {
    const picked = sim.pickAt(_hit.r, _hit.theta);
    if (picked?.kind === 'debris') {
      view.setPreview({ kind: 'pick', r: picked.obj.r, theta: picked.obj.theta });
      html = `Debris: click to clear (${CFG.debris.zapCost} E)`;
    } else if (picked?.kind === 'stray' && picked.obj.owner === me) {
      view.setPreview({ kind: 'pick', r: picked.obj.r, theta: picked.obj.theta });
      html = `Knocked panel: click to reboost home (${CFG.stray.reboostCost} E)`;
    } else {
      const pv = sim.previewPanel(me, _hit.r, _hit.theta);
      view.setPreview(pv);
      if (!pv.valid) html = `<span class="bad">${escapeHtml(pv.reason)}</span>`;
      else {
        const orbit = pv.ring ? `Orbit ${pv.r.toFixed(1)} · ${pv.ring.panels.length}/${pv.ring.slots} panels` : `New orbit at ${pv.r.toFixed(1)} · ${Math.floor((Math.PI * 2 * pv.r) / CFG.panel.width)} slots`;
        const eff = efficiency(heatEq(pv.r));
        html = `${orbit}<br>+${pv.yield.toFixed(1)} E/s at ${pct(eff)} efficiency<br>${zoneLine(pv.zone)}`;
        if (pv.tight) html += '<br><span class="warn">Close to another orbit: knocked panels may collide</span>';
        html += `<br>${pv.ok ? 'Cost' : '<span class="bad">Need</span>'} ${pv.cost} E`;
      }
    }
  }
  ui.tooltip.innerHTML = html;
  ui.tooltip.style.left = `${h.x}px`;
  ui.tooltip.style.top = `${h.y}px`;
  ui.tooltip.classList.add('show');
}

// ------------------------------------------------------------------ events -> sound
function playEvents(events, me) {
  const now = performance.now() / 1000;
  const throttled = (key, gap, fn) => { if ((game.sfxT[key] ?? 0) <= now) { game.sfxT[key] = now + gap; fn(); } };
  for (const e of events) {
    switch (e.type) {
      case 'burn': if (e.builder === me) throttled('burn', 0.12, () => sfx.burn()); break;
      case 'collide': throttled('collide', 0.15, () => sfx.collide()); break;
      case 'flareWarn': sfx.warn(); break;
      case 'flareErupt': sfx.erupt(e.flare.strength); break;
      case 'block': throttled('block', 0.1, () => sfx.block()); break;
      case 'zap': sfx.zap(); break;
      case 'reboost': sfx.reboost(); break;
      case 'shieldBuy': sfx.buy(); break;
      case 'place': if (game.autoplay && e.builder === me) throttled('place', 0.08, () => sfx.place(0.5)); break;
      default: break;
    }
  }
}

// ------------------------------------------------------------------ HUD
const hudCache = new Map();
function setText(el, key, text) { if (hudCache.get(key) !== text) { hudCache.set(key, text); el.textContent = text; } }
function setHtml(el, key, html) { if (hudCache.get(key) !== html) { hudCache.set(key, html); el.innerHTML = html; } }

function pickHint(sim, me) {
  const warn = sim.flares.find((f) => f.phase === 'warn');
  if (warn) return me.shield.plates ? 'Flare incoming! Turn your shield onto the red wedge: A / D, the arrow buttons, or click near the star.' : 'Flare incoming! Buy a shield plate (B) to block flares.';
  if (me.blackout > 0) return 'Blackout! Output is below demand and the bank is empty. Launch cheap panels on cool orbits.';
  if (me.net < 0 && me.bank < 60) return 'Output is below demand. Launch more panels before the bank runs dry.';
  if (sim.debris.length) return 'Debris! Click fragments to clear them before they smash into your panels.';
  if (sim.panels.some((p) => p.stray && p.owner === me)) return 'A flare knocked panels out of orbit. Click one to reboost it before it hits another orbit.';
  if (me.panelCount === 0) return 'Click anywhere around the star to launch your first collector panel.';
  if (me.panelCount < 6) return 'Keep filling that orbit: ring-mates never collide, and a full orbit catches all of the light.';
  if (!me.shield.plates && sim.t > CFG.flare.firstAt - 12) return 'Flares are coming. Buy a shield plate (B) and keep it pointed at the sunspots.';
  if (sim.t < 90) return 'Shaded panels go dark: light is caught by the innermost panel in each direction.';
  return '';
}

function updateHud(dt) {
  game.toastT -= dt;
  if (game.toastT <= 0) ui.toast.classList.remove('show');
  const sim = game.state === 'menu' ? game.demo?.sim : game.sim;
  const showHud = game.state !== 'menu' && !!sim;
  ui.toolbar.style.visibility = showHud ? 'visible' : 'hidden';
  for (const id of ['#top', '#hint']) $(id).style.visibility = showHud ? 'visible' : 'hidden';
  if (!showHud) return;
  const me = sim.player;
  setText(ui.bank, 'bank', `⚡ ${fmtE(me.bank)}`);
  setText(ui.net, 'net', `${me.net >= 0 ? '+' : ''}${me.net.toFixed(1)}/s`);
  ui.net.style.color = me.net >= 0 ? 'var(--good)' : 'var(--bad)';
  setText(ui.flow, 'flow', `Output ${me.output.toFixed(1)} · Demand ${me.demand.toFixed(1)}${me.upkeep ? ` · Shields ${me.upkeep.toFixed(1)}` : ''}`);
  const bo = me.blackout > 0 ? `BLACKOUT in ${Math.ceil((1 - me.blackout) * CFG.economy.blackoutTime)}s` : '';
  setText(ui.blackout, 'blackout', bo);
  ui.blackout.classList.toggle('show', !!bo);

  setText(ui.power, 'power', pct(me.share));
  ui.powerbar.style.width = `${Math.min(100, me.share * 100).toFixed(1)}%`;
  const hold = me.winHold > 0 ? ` · holding ${Math.ceil(CFG.goal.hold - me.winHold)}s` : '';
  setText(ui.goaldetail, 'goal', `Light caught ${pct(me.capture)} · ${me.panelCount} panels · ${fmtTime(sim.t)}${hold}`);

  const mood = sim.star.mood;
  if (hudCache.get('mood') !== mood) { hudCache.set('mood', mood); ui.mood.textContent = mood; ui.mood.className = mood; }
  const warn = sim.flares.some((f) => f.phase === 'warn');
  ui.flarewarn.classList.toggle('show', warn);
  setText(ui.stardetail, 'star', `Flares blocked ${me.stats.blocked} · panels lost ${me.stats.burned + me.stats.collided}`);

  const cost = sim.shieldCost(me);
  const full = me.shield.plates >= CFG.shield.maxPlates;
  setHtml(ui.buyShield, 'shieldbtn', full ? 'Shield full' : `Shield plate · ${cost} <kbd>B</kbd>`);
  ui.buyShield.disabled = full || me.bank < cost;
  ui.toolbar.classList.toggle('has-shield', me.shield.plates > 0);

  game.hintT -= dt;
  if (game.hintT <= 0) { game.hintT = 0.25; setText(ui.hint, 'hint', game.mode === 'demo' ? '' : pickHint(sim, me)); }
  if (game.coach && game.coach.version !== game.coachVersion) {
    game.coachVersion = game.coach.version;
    const cap = game.coach.caption;
    ui.coachTitle.textContent = cap?.title ?? '';
    ui.coachText.textContent = cap?.text ?? '';
  }
}

// ------------------------------------------------------------------ update + loop
function update(dt, t) {
  const cd = input.cameraDelta;
  view.orbitCamera(cd.yaw, cd.pitch, cd.zoom);
  if (input.wasPressed('KeyM')) toggleMute();

  if (game.state === 'playing' && input.wasPressed('KeyP', 'Escape')) setState('paused');
  else if (game.state === 'paused' && input.wasPressed('KeyP', 'Escape', 'Enter')) setState('playing');
  else if ((game.state === 'menu' || game.state === 'over') && input.wasPressed('Enter', 'Space')) startGame();

  if (game.state === 'menu') {
    if (!game.demo || game.demo.sim.result) game.demo = makeDemo();
    game.demo.ai.update(dt);
    game.demo.sim.step(dt);
    view.handleEvents(game.demo.sim.events, game.demo.sim);
    game.demo.sim.events.length = 0;
  } else if (game.state === 'playing') {
    const sim = game.sim;
    if (game.mode === 'play') controlHuman(dt);
    // demo speed-up runs the sim in small steps, so it plays out exactly as at 1x
    let remaining = game.mode === 'demo' ? dt * game.speed : dt;
    while (remaining > 1e-6 && !sim.result) {
      const step = Math.min(0.05, remaining);
      remaining -= step;
      game.autoplay?.update(step);
      sim.step(step);
      game.peakPower = Math.max(game.peakPower, sim.player.share);
      game.coach?.handleEvents(sim.events);
      playEvents(sim.events, sim.player);
      view.handleEvents(sim.events, sim);
      sim.events.length = 0;
    }
    game.coach?.update(dt);
    if (sim.player.blackout > 0) {
      game.alarmT -= dt;
      if (game.alarmT <= 0) { game.alarmT = 1; sfx.alarm(); }
    }
    if (sim.result) {
      game.endDelay += dt; // in the demo, leave the last caption up for a moment
      if (game.mode !== 'demo' || game.endDelay > 3) endGame(sim.result);
    }
  }

  const shown = game.state === 'menu' ? game.demo.sim : game.sim;
  view.sync(shown, game.state === 'paused' ? 0 : dt, t, { menu: game.state === 'menu' });
  updateHud(dt);
  updateHover();
}

const timer = new THREE.Timer();
timer.connect(document);
let manual = false, manualT = 0; // test hook: step frames by hand (video capture)
view.renderer.setAnimationLoop((timestamp) => {
  if (manual) return;
  timer.update(timestamp);
  const dt = Math.min(timer.getDelta(), 1 / 20);
  update(dt, timer.getElapsed());
  input.endFrame();
  view.render();
});
setState('menu');

// ------------------------------------------------------------------ test hook (used by smoke tests)
window.__game = {
  get state() { return game.state; },
  getSim: () => game.sim,
  get time() { return game.sim?.t ?? 0; },
  get bank() { return game.sim?.player.bank ?? 0; },
  get output() { return game.sim?.player.output ?? 0; },
  get demand() { return game.sim?.player.demand ?? 0; },
  get power() { return game.sim?.player.share ?? 0; },
  get capture() { return game.sim?.player.capture ?? 0; },
  get panels() { return game.sim?.panels.length ?? 0; },
  get rings() { return game.sim?.rings.length ?? 0; },
  get debris() { return game.sim?.debris.length ?? 0; },
  get flares() { return game.sim?.flares.length ?? 0; },
  get plates() { return game.sim?.player.shield.plates ?? 0; },
  get shieldAngle() { return game.sim?.player.shield.angle ?? 0; },
  get mood() { return game.sim?.star.mood ?? ''; },
  get mode() { return game.mode; },
  get speed() { return game.speed; },
  get caption() { return game.coach?.caption ?? null; },
  get drawCalls() { return view.renderer.info.render.calls; },
  get triangles() { return view.renderer.info.render.triangles; },
  start: startGame,
  demo: startDemo,
  takeOver,
  setSpeed,
  /** Stop the real-time loop and advance frames by hand with frame(dt) (for recording video). */
  manual(on = true) { manual = on; },
  frame(dt = 1 / 30) {
    manualT += dt;
    update(dt, manualT);
    input.endFrame();
    view.render();
  },
  place: (r, theta) => game.sim.placePanel(game.sim.player, r, theta),
  buyShield: () => game.sim.buyShield(game.sim.player),
  aim: (theta) => game.sim.aimShield(game.sim.player, theta),
  /** Let the AI play the human builder (for testing and screenshots). */
  autoplay(on = true) { game.autoplay = on ? createBuilderAI(game.sim, game.sim.player) : null; },
  /** Run the simulation forward quickly (with autoplay if it is on). */
  fastForward(seconds) {
    const sim = game.sim;
    for (let t = 0; t < seconds && !sim.result; t += 0.05) {
      game.autoplay?.update(0.05);
      sim.step(0.05);
      game.peakPower = Math.max(game.peakPower, sim.player.share);
      game.coach?.handleEvents(sim.events);
      sim.events.length = 0;
    }
    if (sim.result) endGame(sim.result);
  },
  /** Screen position of a polar point on the orbital plane (for click tests). */
  screenOf(r, theta) {
    const v = new THREE.Vector3(r * Math.cos(theta), 0, -r * Math.sin(theta)).project(view.camera);
    const rect = view.renderer.domElement.getBoundingClientRect();
    return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
  },
};

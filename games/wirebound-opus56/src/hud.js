// HUD: bars and messages are HTML, everything pinned to the world (damage numbers, labels, small
// health bars, edge arrows) is drawn on one 2D canvas.
import * as THREE from 'three';
import { PICKUPS } from './eras.js';
import { CFG } from './game.js';
import { face, arm } from './icons.js';

const $ = (s) => document.querySelector(s), v = new THREE.Vector3();
const FONT = '"Bahnschrift","Avenir Next Condensed","Roboto Condensed","Arial Narrow",system-ui,sans-serif';

export class Hud {
  constructor(stage) {
    this.stage = stage; this.ov = $('#ov'); this.c = this.ov.getContext('2d'); this.nums = []; this.el = {}; for (const e of document.querySelectorAll('#hud [id], #hud, #edge')) this.el[e.id] = e; this.was = {}; this.edge = 0; this.bannerT = 0; this.goT = 0; this.shown = 0; this.pulse = 0;
    const fit = () => { this.d = Math.min(devicePixelRatio || 1, 2); this.w = innerWidth; this.h = innerHeight; this.ov.width = this.w * this.d; this.ov.height = this.h * this.d; }; fit(); addEventListener('resize', fit);
    this.faces = Object.fromEntries(['calm', 'focus', 'shout', 'hurt', 'smile', 'out'].map((e) => [e, face(e)]));
  }
  start(game) {
    this.g = game; this.was = {}; this.nums.length = 0; this.shown = game.score; this.el.toasts.replaceChildren(); this.el.banner.classList.remove('on'); this.bannerT = 0; this.go(false); this.el.boss.classList.remove('on'); this.tip('');
    this.el.arms.replaceChildren(...game.era.weapons.map((w) => { const d = document.createElement('div'), im = new Image(), b = document.createElement('b'); d.className = 'arm no'; im.src = arm(w); im.alt = w.name; b.textContent = w.power; d.append(im, b); return d; }));
  }
  /** Runs fn only when the value changed, so the page is not touched every frame. */
  on(k, val, fn) { if (this.was[k] !== val) { this.was[k] = val; fn(val); } }
  banner(small, big, sub, t = 2) { const b = this.el.banner; b.children[0].textContent = small; b.children[1].textContent = big; b.children[2].textContent = sub ?? ''; b.classList.add('on'); this.bannerT = t; }
  toast(title, text, color, t = 3200) { const d = document.createElement('div'), b = document.createElement('b'); d.className = 'toast'; d.style.setProperty('--k', color); b.textContent = title; d.append(b, text); const T = this.el.toasts; while (T.children.length > 2) T.firstChild.remove(); T.append(d); setTimeout(() => { d.style.opacity = 0; setTimeout(() => d.remove(), 320); }, t); }
  tip(html) { this.on('tip', html, (s) => { if (s) this.el.tip.innerHTML = s; this.el.tip.classList.toggle('on', !!s); }); }
  go(on) { this.el.go.classList.toggle('on', on); }
  flash(col, a) { this.edge = Math.max(this.edge, a); this.el.edge.style.setProperty('--e', col); }
  num(x, y, z, text, o = {}) { if (this.nums.length > 40) this.nums.shift(); this.nums.push({ x, y, z, text, t: 0, dx: (Math.random() - 0.5) * 34, size: 22, col: '#fff', life: 0.8, ...o }); }
  at(x, y, z) { v.set(x, y, z).project(this.stage.camera); return [(v.x * 0.5 + 0.5) * this.w, (0.5 - v.y * 0.5) * this.h, v.z]; }

  update(dt, expr) {
    const g = this.g, h = g.hero, E = this.el, on = this.on.bind(this); const sx = (e, k) => (e.style.transform = `scaleX(${Math.max(0, Math.min(1, k))})`);
    on('hp', Math.ceil(h.hp), (n) => { sx(E.hpFill, n / h.maxHp); sx(E.hpGhost, n / h.maxHp); E.hpT.textContent = `${n}`; E.me.classList.toggle('low', n <= 30 && n > 0); }); on('sh', Math.round(h.shield), (n) => sx(E.shFill, n / CFG.hero.shieldMax));
    on('sp', Math.floor(h.special), (n) => { sx(E.spFill, n / 100); const r = n >= 100; E.spT.parentElement.classList.toggle('ready', r); document.querySelector('.t5').classList.toggle('ready', r); }); on('spk', (h.special >= 100) + this.lab('special'), () => { E.spT.textContent = h.special >= 100 ? `Burst ready: ${this.lab('special')}` : 'Burst'; });
    on('lives', h.lives, (n) => (E.lives.textContent = `\u00d7${Math.max(0, n)}`)); on('arms', h.weapons.join() + '|' + h.cur, () => [...E.arms.children].forEach((d, i) => { d.classList.toggle('no', !h.weapons.includes(i)); d.classList.toggle('on', h.cur === i); }));
    on('fury', h.fury > 0, (f) => E.fury.classList.toggle('on', f)); if (h.fury > 0) { on('furyT', Math.ceil(h.fury), (n) => (E.furyT.textContent = n + ' s')); sx(E.furyFill, h.fury / CFG.fury.time); }
    on('face', { 1: this.was.face0, 2: 'shout', 3: 'hurt', 4: 'smile', 5: 'focus', 6: 'calm', 7: 'out', 0: 'calm' }[expr] ?? 'calm', (k) => { this.was.face0 = k; E.faceImg.src = this.faces[k]; E.face.classList.toggle('hit', k === 'hurt'); });
    this.shown += (g.score - this.shown) * Math.min(1, dt * 9); if (g.score - this.shown < 1) this.shown = g.score; on('pts', Math.round(this.shown), (n) => (E.pts.textContent = n.toLocaleString('en-US')));
    on('combo', h.combo, (n) => { E.combo.classList.toggle('on', n > 1); if (n > 1) { E.comboN.textContent = n; this.pulse = 1; } }); if (h.combo > 1) { sx(E.comboFill, h.comboT / CFG.combo); this.pulse = Math.max(0, this.pulse - dt * 7); E.comboN.style.transform = `scale(${1 + this.pulse * 0.35})`; }
    const B = g.boss; on('boss', !!B && g.state === 'play', (b) => { E.boss.classList.toggle('on', b); if (b) { E.bossN.textContent = B.d.name; } }); if (B) { on('bhp', Math.ceil(B.hp), (n) => { sx(E.bossFill, n / B.maxHp); sx(E.bossGhost, n / B.maxHp); }); on('bst', B.state === 'stun', (s) => (E.bossS.textContent = s ? 'Staggered: hit now!' : 'Guard')); on('bp', B.state === 'stun' ? 0 : Math.round(B.poise * 2), (n) => sx(E.bossP, n / 2 / B.d.poise)); }
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) E.banner.classList.remove('on'); this.edge = Math.max(0, this.edge - dt * 1.8); on('edge', Math.round(Math.max(this.edge, h.hp <= 30 && h.hp > 0 ? 0.22 : 0) * 50), (n) => (E.edge.style.opacity = n / 50));
    this.draw(dt);
  }
  text(s, x, y, size, col, a = 1, weight = 700) { const c = this.c; c.globalAlpha = a; c.font = `${weight} ${size}px ${FONT}`; c.lineWidth = Math.max(3, size * 0.2); c.strokeStyle = 'rgba(3,5,16,.92)'; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); }
  clear() { this.c.setTransform(1, 0, 0, 1, 0, 0); this.c.clearRect(0, 0, this.ov.width, this.ov.height); }
  draw(dt) {
    const g = this.g, h = g.hero, c = this.c, k = Math.max(0.66, Math.min(1.15, this.h / 760, this.w / 900)); if (this.quiet) { for (const n of this.nums) n.t += dt; return; } this.clear(); c.setTransform(this.d, 0, 0, this.d, 0, 0); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (const p of g.pickups) { // what it is and what it does, before you take it
      const [x, y] = this.at(p.x, 1.62, p.z); if (x < -80 || x > this.w + 80) continue; let T, S, col; const full = h.hp >= h.maxHp - 0.5;
      if (p.kind === 'weapon') { const w = g.era.weapons[p.weapon]; T = w.name; S = `Power ${w.power} (yours: ${g.weapon.power})`; col = w.color; } else { T = PICKUPS[p.kind].name; col = PICKUPS[p.kind].color; S = p.kind === 'heart' && full ? 'Health full: gives shield' : p.kind === 'feast' && full ? 'Health full: gives shield' : p.kind === 'fury' ? '+60% damage, 12 seconds' : PICKUPS[p.kind].text; }
      this.text(T, x, y - 20 * k, 20 * k, col); this.text(S, x, y, 14 * k, '#dfe8ff', 1, 600);
    }
    for (const e of g.enemies) {
      if (e.state === 'dead') continue; const top = e.d.fly ? e.y + 0.75 : e.y + 1.95 * (e.d.scale ?? 1); const [x, y] = this.at(e.x, top, e.z);
      if (!e.boss && e.hp < e.maxHp && x > 0 && x < this.w) { const W = 46 * k * Math.min(1.5, Math.sqrt(e.maxHp / 70)), H = 5 * k; c.globalAlpha = 1; c.fillStyle = 'rgba(3,5,16,.85)'; c.fillRect(x - W / 2 - 1.5, y - 1.5, W + 3, H + 3); c.fillStyle = e.hp < e.maxHp * 0.3 ? '#ff5470' : '#ffb45a'; c.fillRect(x - W / 2, y, W * Math.max(0, e.hp / e.maxHp), H); }
      if (e.state === 'stun' && !e.boss) this.text('Stunned', x, y - 11, 14 * k, '#ffe08a');
      if (g.lock && (x < 14 || x > this.w - 14) && e.state !== 'spawn') { const s = x < 14 ? 1 : -1, X = x < 14 ? 26 : this.w - 26, Y = Math.max(this.h * 0.3, Math.min(this.h * 0.8, y + 60)), hot = e.state === 'attack'; c.globalAlpha = hot ? 1 : 0.8; c.fillStyle = hot ? '#ff4a5a' : '#ffb45a'; c.strokeStyle = '#03050f'; c.lineWidth = 3; c.beginPath(); c.moveTo(X - 14 * s, Y); c.lineTo(X + 8 * s, Y - 13); c.lineTo(X + 8 * s, Y + 13); c.closePath(); c.stroke(); c.fill(); }
    }
    for (const n of this.nums) { n.t += dt; const q = n.t / n.life, [x, y] = this.at(n.x, n.y, n.z), e = 1 - (1 - Math.min(1, q * 1.6)) ** 3; this.text(n.text, x + n.dx * e, y - 46 * e * k, n.size * k * (1 + 0.55 * Math.max(0, 1 - n.t * 9)), n.col, q > 0.65 ? (1 - q) / 0.35 : 1, 800); } this.nums = this.nums.filter((n) => n.t < n.life); c.globalAlpha = 1;
  }
  lab() { return ''; }
}

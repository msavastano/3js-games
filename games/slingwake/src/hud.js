// The heads-up display. Score, feed and banners are HTML; the reticle, gauges, markers and hit
// arcs are drawn on one 2D canvas because they move every frame.

import { Vector3, Quaternion } from 'three';
import { CFG, CREWS } from './config.js';

const v = new Vector3(), v2 = new Vector3(), q = new Quaternion();
const $ = (id) => document.getElementById(id);
const esc = (s) => s.replace(/[<>&]/g, '');
const FONT = '"Bahnschrift","DIN Alternate","Avenir Next Condensed","Roboto Condensed","Arial Narrow",sans-serif';

export class Hud {
  constructor() {
    this.c = $('hudCanvas'); this.g = this.c.getContext('2d'); this.marks = []; this.hits = []; this.hitT = 9; this.koT = 9; this.disp = {}; this.bannerT = 0; this.boost = 1; this.guard = 1; this.tip = '';
    this.resize();
  }
  resize() { const r = this.r = Math.min(devicePixelRatio, 2); this.w = innerWidth; this.h = innerHeight; this.c.width = this.w * r; this.c.height = this.h * r; }
  set(id, val) { if (this.disp[id] !== val) { this.disp[id] = val; $(id).textContent = val; } }

  begin(match) {
    this.match = match; this.hits.length = 0; this.disp = {}; $('feed').innerHTML = ''; this.banner(''); this.tipText('');
    [0, 1].forEach((t) => { const C = CREWS[match.crews[t]]; $(`team${t}`).textContent = C.name.replace('The ', ''); $(`side${t}`).style.setProperty('--c', C.css); });
    document.documentElement.style.setProperty('--rival', CREWS[match.crews[1]].css); $('target').textContent = `first to ${match.target}`;
  }
  banner(main, sub = '', color = '#fff3dc', time = 1.6) { const b = $('banner'); if (!main) { b.classList.remove('show'); return; } b.innerHTML = `<b style="color:${color}">${esc(main)}</b><span>${esc(sub)}</span>`; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); this.bannerT = time; }
  tipText(t) { if (t !== this.tip) { this.tip = t; const e = $('tip'); e.innerHTML = t; e.classList.toggle('show', !!t); } }
  feed(html) { const d = document.createElement('div'); d.innerHTML = html; const f = $('feed'); f.append(d); while (f.children.length > 4) f.firstChild.remove(); setTimeout(() => d.remove(), 5200); }
  name(f) { return `<i style="color:${CREWS[f.crew].css}">${f.isPlayer ? 'You' : esc(f.name)}</i>`; }

  event(e, me) {
    const jack = '#ffb04a', rival = CREWS[this.match.crews[1]].css;
    switch (e.type) {
      case 'count': this.banner(String(e.n), '', '#fff3dc', 0.9); break;
      case 'go': this.banner('Fly', 'Speed is your weapon', jack, 1.4); break;
      case 'hit': if (e.by === me) this.hitT = 0; if (e.f === me && (e.by || e.how !== 'star')) this.hits.push({ p: (e.by?.pos ?? e.pos).clone(), t: 0 }); break;
      case 'ko':
        if (e.by === me) { this.koT = 0; this.banner(e.how === 'ram' ? 'Rammed' : 'Knocked out', `${e.f.name}. Grab the cinder`, jack, 1.5); }
        else if (e.f === me) this.banner('You are out', e.by ? `${e.by.name}, ${e.how === 'ram' ? 'at full tilt' : 'with the coilbow'}` : e.how === 'flare' ? 'Caught by the flare' : 'Too close to the star', rival, 2.2);
        this.feed(e.by ? `${this.name(e.by)} ${e.how === 'ram' ? 'rammed' : 'dropped'} ${this.name(e.f)}` : `${this.name(e.f)} burned out`); break;
      case 'grab': if (e.saved) { if (e.f === me) this.banner('Cinder saved', 'No point for them', '#bfe9ff', 1.2); this.feed(`${this.name(e.f)} saved a cinder`); } else { if (e.f === me || e.heart) this.banner(e.heart ? 'Heart Cinder' : 'Cinder claimed', e.heart ? `${e.f.isPlayer ? 'You' : e.f.name} scored 3` : 'One point', e.team ? rival : jack, 1.3); this.feed(`${this.name(e.f)} claimed ${e.heart ? 'the Heart Cinder +3' : 'a cinder +1'}`); const s = $(`score${e.team}`); s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop'); } break;
      case 'over': this.banner(e.winner ? 'Beaten' : 'You win', '', e.winner ? rival : jack, 2.5); this.tipText(''); break;
      case 'heartWarn': this.banner('Heart Cinder incoming', 'Worth 3. Follow the light', '#ff9aa6', 2.2); break;
      case 'flareWarn': this.banner('Flare building', 'Get away from the star', '#ff8a4a', 2.2); break;
      case 'overtime': this.banner('Overtime', 'Next point wins', '#fff3dc', 2.2); break;
    }
  }

  project(p, cam) { v.copy(p).project(cam); v2.copy(p).applyMatrix4(cam.matrixWorldInverse); return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, front: v2.z < 0, vx: v2.x, vy: v2.y, d: v2.length() }; }

  update(dt, cam, rig, live) {
    const M = this.match, me = M.player, g = this.g, W = this.w, H = this.h, small = Math.min(W, H) < 520;
    this.set('score0', M.score[0]); this.set('score1', M.score[1]); const s = Math.ceil(M.clock); this.set('clock', M.overtime ? 'OT' : `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`); $('clock').classList.toggle('low', s <= 20);
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) $('banner').classList.remove('show');
    g.setTransform(this.r, 0, 0, this.r, 0, 0); g.clearRect(0, 0, W, H); this.hitT += dt; this.koT += dt; if (!live) return;
    const jack = '#ffb04a', rival = CREWS[M.crews[1]].css, cut = rig.shot; g.lineCap = 'round'; g.textAlign = 'center';

    // ---- markers: rivals, crew, cinders
    const mark = (p, color, kind, label, big = 1) => {
      const a = this.project(p, cam), m = small ? 26 : 44; let { x, y } = a; const on = a.front && x > m && x < W - m && y > m && y < H - m;
      if (on) {
        if (kind === 'cinder') { const r = (9 + 2 * Math.sin(M.time * 6)) * big; g.strokeStyle = color; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - r - 5); g.lineTo(x + r + 5, y); g.lineTo(x, y + r + 5); g.lineTo(x - r - 5, y); g.closePath(); g.stroke(); if (label) { g.fillStyle = color; g.font = `600 12px ${FONT}`; g.fillText(label, x, y - r - 11); } }
        return a;
      }
      if (kind === 'crew') return a;
      const ang = Math.atan2(-a.vy, a.vx), rx = W / 2 - m, ry = H / 2 - m, k = Math.min(rx / Math.abs(Math.cos(ang) || 1e-3), ry / Math.abs(Math.sin(ang) || 1e-3)) * 0.92; x = W / 2 + Math.cos(ang) * k; y = H / 2 + Math.sin(ang) * k;
      g.save(); g.translate(x, y); g.rotate(ang); g.fillStyle = color; g.globalAlpha = kind === 'cinder' ? 0.95 : Math.max(0.25, 1 - a.d / 90); const z = (kind === 'cinder' ? 9 : 7) * big; g.beginPath(); g.moveTo(z, 0); g.lineTo(-z * 0.7, z * 0.75); g.lineTo(-z * 0.25, 0); g.lineTo(-z * 0.7, -z * 0.75); g.closePath(); g.fill(); g.restore(); return a;
    };
    if (this.bold) this.rivals(g, cam, W, H, small, rival);
    for (const f of M.flyers) {
      if (this.bold && f.team) continue;
      if (f === me || !f.alive) continue; const color = f.team ? rival : jack; v.copy(f.pos); v.y += 2.1; const a = mark(v.clone(), color, f.team ? 'rival' : 'crew');
      if (a.front && a.d < 95) {
        const alpha = Math.min(1, 1.25 - a.d / 95), bw = f.team ? 40 : 26; g.globalAlpha = alpha; g.fillStyle = '#0009'; g.fillRect(a.x - bw / 2 - 1, a.y - 1, bw + 2, 5); g.fillStyle = color; g.fillRect(a.x - bw / 2, a.y, (bw * f.guard) / f.maxGuard, 3); if (a.d < 42 || f === me.lock) { g.font = `600 11px ${FONT}`; g.fillText(f.name, a.x, a.y - 6); }
        if (f.team && f.rush > CFG.rush.ramAt && a.d < 60) { v2.subVectors(me.pos, f.pos).normalize(); if (f.vel.dot(v2) > f.speed * 0.6) { g.fillStyle = '#ff3b2a'; g.font = `700 15px ${FONT}`; g.fillText('RAM!', a.x, a.y - 20); } } g.globalAlpha = 1;
      }
    }
    for (const c of M.cinders) mark(c.pos, c.heart ? '#ff8f9e' : c.team === 1 ? jack : '#bfe9ff', 'cinder', c.heart ? '+3' : c.team === 1 ? '+1' : 'save', c.heart ? 1.5 : 1);
    if (cut || !me.alive) { if (!me.alive) this.status(g, me, W, H, small, dt); return; }

    // ---- reticle: where the coilbow points, and the ring that fills with rush
    const p = this.project(v.copy(me.pos).addScaledVector(me.fwd, 70).clone(), cam), x = p.x, y = p.y, lk = me.lock, col = lk ? rival : '#fff3dc', R = small ? 17 : 21;
    g.lineWidth = 2; g.strokeStyle = col; g.fillStyle = col; const gap = 0.35 + (1 - me.heat / 100) * 0.2; for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + (i * Math.PI * 2) / 3; g.beginPath(); g.arc(x, y, R - 6, a - gap, a + gap); g.stroke(); } g.beginPath(); g.arc(x, y, 1.8, 0, 7); g.fill();
    g.strokeStyle = '#0006'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, R + 3, Math.PI * 0.75, Math.PI * 2.25); g.stroke(); if (me.rush > 0.01) { g.strokeStyle = me.rush >= CFG.rush.ramAt ? '#ff7a2a' : jack; g.beginPath(); g.arc(x, y, R + 3, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * me.rush)); g.stroke(); }
    if (me.rush >= CFG.rush.ramAt) { g.fillStyle = '#ffb27a'; g.font = `700 12px ${FONT}`; g.fillText('RAM READY', x, y + R + 22); }
    if (me.heat > 25) { g.strokeStyle = me.overheat > 0 ? '#ff4a3a' : '#ffe2a8'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, R + 9, Math.PI * 0.3, Math.PI * (0.3 - (0.6 * me.heat) / 100), true); g.stroke(); if (me.overheat > 0) { g.fillStyle = '#ff6a5a'; g.font = `700 12px ${FONT}`; g.fillText('OVERHEATED', x, y - R - 14); } }
    if (this.hitT < 0.16 || this.koT < 0.5) { const ko = this.koT < 0.5, s0 = R + 3 + (ko ? this.koT * 46 : this.hitT * 30), s1 = s0 + (ko ? 15 : 8); g.strokeStyle = ko ? '#ff7a2a' : '#ffffff'; g.lineWidth = ko ? 4 : 2.5; for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; g.beginPath(); g.moveTo(x + Math.cos(a) * s0, y + Math.sin(a) * s0); g.lineTo(x + Math.cos(a) * s1, y + Math.sin(a) * s1); g.stroke(); } }
    if (lk) { const a = this.project(lk.pos, cam); if (a.front) { const z = Math.max(16, Math.min(70, 900 / a.d)); g.strokeStyle = rival; g.lineWidth = 2; for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { g.beginPath(); g.moveTo(a.x + sx * z, a.y + sy * z * 0.55); g.lineTo(a.x + sx * z, a.y + sy * z); g.lineTo(a.x + sx * z * 0.55, a.y + sy * z); g.stroke(); } } }
    // tether point
    const T = me.tether, tp = T.on ? T.point : this.aimPoint; if (tp) { const a = this.project(tp, cam); if (a.front) { g.strokeStyle = T.on ? '#8ff5e6' : '#8ff5e688'; g.lineWidth = T.on ? 2.5 : 1.5; g.beginPath(); g.arc(a.x, a.y, T.on ? 9 : 7, 0, 7); g.stroke(); g.beginPath(); g.moveTo(a.x - 3, a.y); g.lineTo(a.x + 3, a.y); g.moveTo(a.x, a.y - 3); g.lineTo(a.x, a.y + 3); g.stroke(); } }
    // where hits came from
    for (let i = this.hits.length - 1; i >= 0; i--) { const h = this.hits[i]; if ((h.t += dt) > 1) { this.hits.splice(i, 1); continue; } v.subVectors(h.p, me.pos).applyQuaternion(q.copy(cam.quaternion).invert()); const a = Math.atan2(-v.y, v.x) + (v.z > 0 && Math.hypot(v.x, v.y) < Math.abs(v.z) * 0.3 ? Math.PI / 2 - Math.atan2(-v.y, v.x) : 0); g.strokeStyle = `rgba(255,70,50,${(1 - h.t) * 0.9})`; g.lineWidth = 6; g.beginPath(); g.arc(W / 2, H / 2, Math.min(W, H) * 0.27, a - 0.28, a + 0.28); g.stroke(); }
    this.status(g, me, W, H, small, dt);
  }

  /** Bold rival markers: always on screen, with a distance. Filled = in sight, hollow = behind something.
   *  The nearest one is larger. Off-screen rivals become arrows on an oval around the centre.
   *  A cream edge keeps them readable in arenas that share the crew's colour. */
  rivals(g, cam, W, H, small, color) {
    const M = this.match, me = M.player, list = M.flyers.filter((f) => f.team && f.alive).map((f) => ({ f, d: f.pos.distanceTo(me.pos) })).sort((a, b) => a.d - b.d);
    const m = small ? 30 : 52, k = small ? 0.8 : 1, cream = '#fff3dc', ink = '#0a151ae6', labels = [];
    const text = (s, x, y, size, c = cream) => { // nearest first, and a label that would cover another is dropped
      if (labels.some((l) => Math.abs(l.x - x) < 74 && Math.abs(l.y - y) < 15)) return; labels.push({ x, y });
      g.font = `700 ${size}px ${FONT}`; g.lineWidth = 3.5; g.strokeStyle = ink; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y);
    };
    const shape = (pts, fill) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = ink; g.stroke(); g.lineWidth = 3; g.strokeStyle = cream; g.stroke(); g.fillStyle = fill; g.fill(); };
    list.forEach(({ f, d }, i) => {
      const top = i === 0, a = this.project(v.copy(f.pos).clone(), cam);
      if (a.front && a.x > m && a.x < W - m && a.y > m && a.y < H - m) {
        const y = a.y - Math.min(60, Math.max(16, (1500 / Math.max(a.d, 1)) * (H / 720))) * 0.9 - 10, z = (top ? 9 : 6.5) * k, bw = top ? 46 : 34;
        shape([[a.x - z, y - z], [a.x + z, y - z], [a.x, y + z * 0.7]], M.arena.clear(me.pos, f.pos) ? color : ink);
        g.fillStyle = ink; g.fillRect(a.x - bw / 2 - 1, y - z - 11, bw + 2, 5); g.fillStyle = color; g.fillRect(a.x - bw / 2, y - z - 10, (bw * f.guard) / f.maxGuard, 3);
        if (f.rush > CFG.rush.ramAt && d < 60) { v2.subVectors(me.pos, f.pos).normalize(); if (f.vel.dot(v2) > f.speed * 0.6) text('RAM!', a.x, y - z - 32, 16, '#ff5a48'); }
        text(top || d < 42 ? `${f.name}  ${Math.round(d)} m` : `${Math.round(d)} m`, a.x, y - z - 16, top ? 13 : 11);
      } else {
        const ang = Math.atan2(-a.vy, a.vx), z = (top ? 19 : 13) * k; let x = W / 2 + Math.cos(ang) * Math.min(W * 0.36, H * 0.62), y = H / 2 + Math.sin(ang) * H * 0.34;
        if (this.touch && x > W - 195 && y > H - 285) { if (W > H) x = W - 195; else y = H - 285; } // stay clear of the thumb buttons
        const c = Math.cos(ang), n = Math.sin(ang), at = (p, q2) => [x + c * p - n * q2, y + n * p + c * q2]; shape([at(z, 0), at(-z * 0.6, z * 0.72), at(-z * 0.6, -z * 0.72)], color);
        text(`${Math.round(d)} m`, x - c * (z + 19), y - n * (z + 12) + 4, top ? 14 : 12);
      }
    });
  }

  /** Guard, boost and speed: two swept bars and a big number, bottom left. */
  status(g, me, W, H, small, dt) {
    this.guard += (me.guard / me.maxGuard - this.guard) * Math.min(1, dt * 12); this.boost += (me.boost / 100 - this.boost) * Math.min(1, dt * 14);
    const x = small ? 16 : 34, y = H - (small ? 20 : 34), w = small ? 130 : 250, sk = 10; const bar = (yy, h, k, color, back) => { const path = (ww) => { g.beginPath(); g.moveTo(x + sk, yy - h); g.lineTo(x + sk + ww, yy - h); g.lineTo(x + ww, yy); g.lineTo(x, yy); g.closePath(); }; path(w); g.fillStyle = back; g.fill(); if (k > 0.004) { path(w * k); g.fillStyle = color; g.fill(); } };
    const low = this.guard < 0.3 && Math.sin(performance.now() / 90) > 0; bar(y - (small ? 12 : 16), small ? 10 : 14, this.guard, me.shield > 0 ? '#a8e4ff' : low ? '#ff4a3a' : '#fff3dc', '#0a151acc'); bar(y, small ? 6 : 8, this.boost, '#ffa23a', '#0a151acc');
    g.fillStyle = '#fff3dc'; g.textAlign = 'left'; g.font = `700 ${small ? 24 : 40}px ${FONT}`; const sp = Math.round(me.speed * 3.6); g.fillText(sp, x + sk, y - (small ? 28 : 40)); const tw = g.measureText(sp).width; g.font = `600 ${small ? 11 : 14}px ${FONT}`; g.fillStyle = me.rush > 0.02 ? '#ffb04a' : '#fff3dc99'; g.fillText(me.rush > 0.02 ? `km/h  ·  hits ×${(1 + CFG.bolt.rushBonus * me.rush).toFixed(1)}` : 'km/h', x + sk + tw + 7, y - (small ? 28 : 40)); g.textAlign = 'center';
    if (!me.alive) { g.fillStyle = '#fff3dc'; g.font = `600 16px ${FONT}`; g.fillText(`Back in ${Math.max(1, Math.ceil(CFG.respawn - me.outT))}`, W / 2, H * 0.72); }
  }
  clear() { this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.clearRect(0, 0, this.c.width, this.c.height); }
}

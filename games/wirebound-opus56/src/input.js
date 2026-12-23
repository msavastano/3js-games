// Input: keyboard, gamepad and touch all end up as one small object per frame.
const KEYS = { KeyJ: 'light', KeyZ: 'light', KeyK: 'heavy', KeyX: 'heavy', Space: 'jump', KeyL: 'dash', KeyC: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash', KeyI: 'special', KeyV: 'special', KeyE: 'special', KeyQ: 'swap', Tab: 'swap' };
const PAD = { 2: 'light', 3: 'heavy', 0: 'jump', 1: 'dash', 5: 'special', 7: 'special', 4: 'swap', 6: 'dash' };
const DIR = { KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0], KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1] };

export class Input {
  constructor(root) {
    this.keys = new Set(); this.hit = {}; this.menu = {}; this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys'; this.stick = { id: null, x: 0, y: 0 }; this.padWas = []; this.active = () => false; this.onDevice = () => {}; this.onKey = () => {};
    addEventListener('keydown', (e) => {
      const game = this.active(); if (game && (e.code in DIR || e.code === 'Space' || e.code === 'Tab')) e.preventDefault(); if (e.repeat) return; this.use('keys'); this.onKey();
      if (e.code === 'Escape' || e.code === 'KeyP') { this.menu.pause = true; return; } if (e.ctrlKey || e.metaKey || e.altKey) return; this.keys.add(e.code); if (game && KEYS[e.code]) this.hit[KEYS[e.code]] = true;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.clear());
    this.touch(root);
  }
  use(d) { if (this.device !== d) { this.device = d; this.onDevice(d); } }
  clear() { this.keys.clear(); this.hit = {}; this.stick.id = null; this.stick.x = this.stick.y = 0; this.knob?.classList.remove('on'); }
  touch(root) {
    const zone = root.querySelector('#stick'), knob = this.knob = root.querySelector('#knob'), S = this.stick, R = 46;
    zone.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' || S.id !== null) return; this.use('touch'); S.id = e.pointerId; S.ox = e.clientX; S.oy = e.clientY; zone.setPointerCapture(e.pointerId); knob.style.left = S.ox + 'px'; knob.style.top = S.oy + 'px'; knob.classList.add('on'); e.preventDefault(); });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId !== S.id) return; let x = e.clientX - S.ox, y = e.clientY - S.oy; const l = Math.hypot(x, y); if (l > R * 1.5) { S.ox += x * (1 - R * 1.5 / l); S.oy += y * (1 - R * 1.5 / l); knob.style.left = S.ox + 'px'; knob.style.top = S.oy + 'px'; } const k = Math.max(l, R); S.x = l < 9 ? 0 : x / k; S.y = l < 9 ? 0 : y / k; knob.firstElementChild.style.transform = `translate(${S.x * R}px, ${S.y * R}px)`; });
    const end = (e) => { if (e.pointerId !== S.id) return; S.id = null; S.x = S.y = 0; knob.classList.remove('on'); knob.firstElementChild.style.transform = ''; }; zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    for (const b of root.querySelectorAll('[data-act]')) { b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (e.pointerType !== 'mouse') this.use('touch'); if (b.dataset.act === 'pause') this.menu.pause = true; else this.hit[b.dataset.act] = true; b.classList.add('dn'); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => b.classList.remove('dn')); }
    root.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  /** Reads everything once per frame. Presses are true for exactly one frame. */
  read() {
    let mx = this.stick.x, mz = this.stick.y; for (const k of this.keys) if (DIR[k]) { mx += DIR[k][0]; mz += DIR[k][1]; } this.nav = null;
    let pads = []; try { pads = navigator.getGamepads?.() ?? []; } catch { /* an embedding page may forbid gamepads */ } for (const p of pads) {
      if (!p?.connected || p.mapping !== 'standard') continue; const dead = (v) => (Math.abs(v) < 0.22 ? 0 : v), x = dead(p.axes[0]), y = dead(p.axes[1]), b = p.buttons.map((q) => q.pressed); mx += x + (b[15] ? 1 : 0) - (b[14] ? 1 : 0); mz += y + (b[13] ? 1 : 0) - (b[12] ? 1 : 0);
      if (x || y || b.some(Boolean)) this.use('pad'); const edge = (i) => b[i] && !this.padWas[i]; for (const i in PAD) if (edge(i)) this.hit[PAD[i]] = true; if (edge(9)) this.menu.pause = true;
      const n = [mx > 0.6 ? 1 : mx < -0.6 ? -1 : 0, mz > 0.6 ? 1 : mz < -0.6 ? -1 : 0]; if ((n[0] || n[1]) && !this.navWas) this.nav = n; this.navWas = n[0] || n[1]; if (edge(0)) this.menu.ok = true; if (edge(1)) this.menu.back = true; this.padWas = b; break;
    }
    const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } const out = { mx, mz, light: false, heavy: false, jump: false, dash: false, special: false, swap: false, ...this.hit }; this.hit = {}; const menu = this.menu; this.menu = {}; return { play: out, menu };
  }
  label(a) { return { keys: { move: 'WASD', light: 'J', heavy: 'K', jump: 'Space', dash: 'L', special: 'I', swap: 'Q', pause: 'Esc' }, pad: { move: 'Stick', light: 'X', heavy: 'Y', jump: 'A', dash: 'B', special: 'RB', swap: 'LB', pause: 'Start' }, touch: { move: 'Left thumb', light: 'Hit', heavy: 'Heavy', jump: 'Jump', dash: 'Dash', special: 'Burst', swap: 'Swap', pause: 'II' } }[this.device][a]; }
}

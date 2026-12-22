// Input: mouse look with pointer lock, keyboard by physical key, gamepad, and touch (left thumb
// flies, right thumb looks, buttons on the right). Writes into a flyer's `input` once per frame.

const BLOCK = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']);
const STICK = 52;
const dead = (x) => (Math.abs(x) < 0.14 ? 0 : (x - Math.sign(x) * 0.14) / 0.86);

export class Input {
  constructor(surface, stickEl) {
    this.surface = surface; this.stickEl = stickEl;
    this.down = new Set(); this.pressed = new Set();
    this.look = { x: 0, y: 0 }; this.stick = { x: 0, y: 0, id: null, ox: 0, oy: 0 }; this.drag = { id: null, x: 0, y: 0 };
    this.sens = 1; this.invert = false; this.touch = false; this.padPrev = new Set(); this.active = false; this.pad = null;
    const on = (t, k, f, o) => t.addEventListener(k, f, o);
    on(window, 'keydown', (e) => { if (BLOCK.has(e.code)) e.preventDefault(); if (e.repeat) return; this.down.add(e.code); this.pressed.add(e.code); });
    on(window, 'keyup', (e) => this.down.delete(e.code));
    on(window, 'blur', () => this.clear());
    on(window, 'contextmenu', (e) => e.preventDefault());
    on(surface, 'pointerdown', (e) => {
      if (e.pointerType === 'mouse') { if (this.active) this.lock(); const c = `Mouse${e.button}`; this.down.add(c); this.pressed.add(c); return; }
      this.touch = true;
      if (e.clientX < innerWidth * 0.45 && this.stick.id === null) {
        Object.assign(this.stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
        stickEl.style.display = 'block'; stickEl.style.transform = `translate(${e.clientX - 60}px,${e.clientY - 60}px)`; stickEl.firstElementChild.style.transform = '';
      } else if (this.drag.id === null) Object.assign(this.drag, { id: e.pointerId, x: e.clientX, y: e.clientY });
    });
    on(window, 'pointermove', (e) => {
      if (e.pointerType === 'mouse') { if (this.active && Math.abs(e.movementX) + Math.abs(e.movementY) < 600) { this.look.x += e.movementX; this.look.y += e.movementY; } return; }
      if (e.pointerId === this.stick.id) {
        let dx = e.clientX - this.stick.ox, dy = e.clientY - this.stick.oy; const l = Math.hypot(dx, dy); if (l > STICK) { dx *= STICK / l; dy *= STICK / l; }
        this.stick.x = dx / STICK; this.stick.y = dy / STICK; stickEl.firstElementChild.style.transform = `translate(${dx}px,${dy}px)`;
      } else if (e.pointerId === this.drag.id) { this.look.x += (e.clientX - this.drag.x) * 2.3; this.look.y += (e.clientY - this.drag.y) * 2.3; this.drag.x = e.clientX; this.drag.y = e.clientY; }
    });
    const up = (e) => {
      if (e.pointerType === 'mouse') { this.down.delete(`Mouse${e.button}`); return; }
      if (e.pointerId === this.stick.id) { this.stick.id = null; this.stick.x = this.stick.y = 0; stickEl.style.display = 'none'; }
      if (e.pointerId === this.drag.id) this.drag.id = null;
    };
    on(window, 'pointerup', up); on(window, 'pointercancel', up);
    this.canLock = !!surface.requestPointerLock && matchMedia('(pointer: fine)').matches;
  }
  get locked() { return document.pointerLockElement === this.surface; }
  lock() { if (!this.canLock || this.locked) return; try { this.surface.requestPointerLock()?.catch?.(() => { /* refused right after Esc: the next click tries again */ }); } catch { this.canLock = false; } }
  unlock() { if (this.locked) document.exitPointerLock(); }
  clear() { this.down.clear(); this.stick.id = this.drag.id = null; this.stick.x = this.stick.y = 0; this.stickEl.style.display = 'none'; this.look.x = this.look.y = 0; }

  bindButtons(root) {
    for (const el of root.querySelectorAll('[data-btn]')) {
      const c = el.dataset.btn, off = () => { this.down.delete(c); el.classList.remove('held'); };
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); this.touch = true; this.down.add(c); this.pressed.add(c); el.classList.add('held'); el.setPointerCapture?.(e.pointerId); this.btnDrag = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
      // a thumb resting on FIRE can still steer
      el.addEventListener('pointermove', (e) => { const d = this.btnDrag; if (!d || d.id !== e.pointerId) return; this.look.x += (e.clientX - d.x) * 2.3; this.look.y += (e.clientY - d.y) * 2.3; d.x = e.clientX; d.y = e.clientY; });
      el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off);
    }
  }
  is(...c) { return c.some((k) => this.down.has(k)); }
  hit(...c) { return c.some((k) => this.pressed.has(k)); }

  poll() {
    const pad = this.pad = [...(navigator.getGamepads?.() ?? [])].find(Boolean) ?? null; if (!pad) return;
    pad.buttons.forEach((b, i) => { const c = `Pad${i}`; if (b.pressed && !this.padPrev.has(c)) { this.pressed.add(c); this.down.add(c); this.padPrev.add(c); } else if (!b.pressed && this.padPrev.has(c)) { this.padPrev.delete(c); this.down.delete(c); } });
  }

  /** Fills a flyer's input from whatever the player is using. `locked` steadies thumb aiming near a target. */
  fly(I, dt, locked) {
    let x = 0, z = 0, y = 0, lx = 0, ly = 0;
    if (this.is('KeyD')) x++; if (this.is('KeyA')) x--; if (this.is('KeyW')) z--; if (this.is('KeyS')) z++; if (this.is('KeyR')) y++; if (this.is('KeyF')) y--;
    if (this.is('ArrowRight')) lx++; if (this.is('ArrowLeft')) lx--; if (this.is('ArrowDown')) ly++; if (this.is('ArrowUp')) ly--;
    x += this.stick.x; z += this.stick.y;
    if (this.pad) { x += dead(this.pad.axes[0]); z += dead(this.pad.axes[1]); lx += dead(this.pad.axes[2] ?? 0) * 1.15; ly += dead(this.pad.axes[3] ?? 0) * 1.15; }
    const slowNear = locked && (this.touch || this.pad) ? 0.62 : 1, k = 0.0021 * this.sens * slowNear, inv = this.invert ? -1 : 1;
    I.yaw = -this.look.x * k - lx * 2.1 * dt * this.sens * slowNear; I.pitch = (-this.look.y * k - ly * 1.7 * dt * this.sens * slowNear) * inv;
    this.look.x = this.look.y = 0;
    I.roll = (this.is('KeyQ', 'Pad14') ? 1.9 : 0) - (this.is('KeyE', 'Pad15') ? 1.9 : 0);
    I.move.set(x, y, z); if (I.move.lengthSq() > 1) I.move.normalize();
    I.fire = this.is('Mouse0', 'KeyJ', 'Pad7', 'BtnFire') || (this.touch && locked);
    I.tether = this.is('Mouse2', 'KeyK', 'Pad6', 'BtnTether'); I.boost = this.is('ShiftLeft', 'ShiftRight', 'Pad4', 'BtnBoost');
    I.find = this.is('KeyC', 'Pad2', 'BtnFind') || this.hit('KeyC', 'Pad2', 'BtnFind'); if (this.hit('Space', 'Pad0', 'Pad5', 'BtnKick')) I.dodge = true;
  }
  end() { this.pressed.clear(); }
}

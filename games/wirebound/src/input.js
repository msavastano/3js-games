// Input: keyboard (by physical key code), touch (drag stick on the left + DOM buttons on the
// right), and gamepad. Poll it from the game loop, then call endFrame() once per frame.

const BLOCK_DEFAULT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
const STICK_RADIUS_PX = 55;

export const BINDINGS = {
  attack: ['KeyJ', 'KeyZ', 'BtnAttack', 'PadX'],
  heavy: ['KeyK', 'KeyX', 'BtnHeavy', 'PadY'],
  jump: ['Space', 'KeyC', 'BtnJump', 'PadA'],
  dash: ['ShiftLeft', 'ShiftRight', 'KeyL', 'KeyV', 'BtnDash', 'PadB', 'PadRB'],
  pause: ['KeyP', 'Escape', 'PadStart'],
  confirm: ['Enter', 'Space', 'KeyJ', 'KeyZ', 'PadA', 'PadStart'],
};
const PAD_BUTTONS = { 0: 'PadA', 1: 'PadB', 2: 'PadX', 3: 'PadY', 5: 'PadRB', 9: 'PadStart' };

export class Input {
  constructor(surface, stickEl) {
    this.down = new Set();
    this.pressed = new Set();
    this.stick = { x: 0, y: 0, active: false };
    this.stickEl = stickEl;
    this._pointerId = null;
    this._origin = { x: 0, y: 0 };
    this._padPrev = new Set();
    this._off = [];

    this._on(window, 'keydown', (e) => {
      if (BLOCK_DEFAULT.has(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code);
      this.pressed.add(e.code);
    });
    this._on(window, 'keyup', (e) => this.down.delete(e.code));
    this._on(window, 'blur', () => { this.down.clear(); this._releaseStick(); });

    // Drag on the left 60% of the screen = analog stick (appears where the finger lands).
    this._on(surface, 'pointerdown', (e) => {
      if (e.pointerType === 'mouse') return; // mouse plays with the keyboard
      if (this._pointerId !== null || e.clientX > window.innerWidth * 0.6) return;
      this._pointerId = e.pointerId;
      this._origin.x = e.clientX;
      this._origin.y = e.clientY;
      this.stick.active = true;
      if (this.stickEl) {
        this.stickEl.style.display = 'block';
        this.stickEl.style.transform = `translate(${e.clientX - 60}px, ${e.clientY - 60}px)`;
        this.stickEl.firstElementChild.style.transform = 'translate(0px, 0px)';
      }
    });
    this._on(window, 'pointermove', (e) => {
      if (e.pointerId !== this._pointerId) return;
      const dx = e.clientX - this._origin.x;
      const dy = e.clientY - this._origin.y;
      const len = Math.hypot(dx, dy);
      const k = len > STICK_RADIUS_PX ? STICK_RADIUS_PX / len : 1;
      this.stick.x = (dx * k) / STICK_RADIUS_PX;
      this.stick.y = (dy * k) / STICK_RADIUS_PX;
      if (this.stickEl) this.stickEl.firstElementChild.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    });
    const end = (e) => { if (e.pointerId === this._pointerId) this._releaseStick(); };
    this._on(window, 'pointerup', end);
    this._on(window, 'pointercancel', end);
  }

  /** Touch buttons: elements with data-btn="BtnAttack" etc. Held while the finger is down. */
  bindButtons(root) {
    for (const el of root.querySelectorAll('[data-btn]')) {
      const code = el.dataset.btn;
      const press = (e) => { e.preventDefault(); this.down.add(code); this.pressed.add(code); el.classList.add('held'); };
      const release = () => { this.down.delete(code); el.classList.remove('held'); };
      this._on(el, 'pointerdown', press);
      this._on(el, 'pointerup', release);
      this._on(el, 'pointercancel', release);
      this._on(el, 'pointerleave', release);
    }
  }

  _on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    this._off.push(() => target.removeEventListener(type, fn, opts));
  }

  _releaseStick() {
    this._pointerId = null;
    this.stick.x = this.stick.y = 0;
    this.stick.active = false;
    if (this.stickEl) this.stickEl.style.display = 'none';
  }

  isDown(...codes) { return codes.some((c) => this.down.has(c)); }
  wasPressed(...codes) { return codes.some((c) => this.pressed.has(c)); }
  action(name) { return this.wasPressed(...BINDINGS[name]); }

  /** Polls the gamepad (call once per frame before reading). */
  pollPad() {
    const pad = navigator.getGamepads?.()[0];
    this.pad = null;
    if (!pad) return;
    this.pad = pad;
    for (const [i, code] of Object.entries(PAD_BUTTONS)) {
      const on = !!pad.buttons[i]?.pressed;
      if (on && !this._padPrev.has(code)) this.pressed.add(code);
      if (on) this._padPrev.add(code); else this._padPrev.delete(code);
    }
  }

  /** Movement: x = right, y = toward the camera (down on screen). Length <= 1. */
  axis(out) {
    let x = 0, y = 0;
    if (this.isDown('KeyD', 'ArrowRight')) x += 1;
    if (this.isDown('KeyA', 'ArrowLeft')) x -= 1;
    if (this.isDown('KeyS', 'ArrowDown')) y += 1;
    if (this.isDown('KeyW', 'ArrowUp')) y -= 1;
    x += this.stick.x;
    y += this.stick.y;
    if (this.pad) {
      const dz = 0.2;
      if (Math.abs(this.pad.axes[0]) > dz) x += this.pad.axes[0];
      if (Math.abs(this.pad.axes[1]) > dz) y += this.pad.axes[1];
      if (this.pad.buttons[14]?.pressed) x -= 1;
      if (this.pad.buttons[15]?.pressed) x += 1;
      if (this.pad.buttons[12]?.pressed) y -= 1;
      if (this.pad.buttons[13]?.pressed) y += 1;
    }
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    out.x = x; out.y = y;
    return out;
  }

  endFrame() { this.pressed.clear(); }
}

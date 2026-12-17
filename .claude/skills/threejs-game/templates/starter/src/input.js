// Input: keyboard (by physical key code), pointer/touch drag stick, and gamepad.
// Poll it from the game loop: read axis()/isDown()/wasPressed(), then call endFrame() once per frame.

const BLOCK_DEFAULT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
const STICK_RADIUS_PX = 60;

export class Input {
  constructor(surface) {
    this.down = new Set();     // codes held right now
    this.pressed = new Set();  // codes that went down since the last endFrame()
    this.stick = { x: 0, y: 0, active: false };
    this._pointerId = null;
    this._origin = { x: 0, y: 0 };
    this._padPrev = false;
    this._off = [];

    this._on(window, 'keydown', (e) => {
      if (BLOCK_DEFAULT.has(e.code)) e.preventDefault(); // stop page scroll
      if (e.repeat) return;                               // ignore OS key repeat
      this.down.add(e.code);
      this.pressed.add(e.code);
    });
    this._on(window, 'keyup', (e) => this.down.delete(e.code));
    this._on(window, 'blur', () => { this.down.clear(); this._releaseStick(); });

    // Drag anywhere on the canvas = analog stick. A second finger = "Tap" action.
    this._on(surface, 'pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (this._pointerId !== null) { this.pressed.add('Tap'); return; }
      this._pointerId = e.pointerId;
      this._origin.x = e.clientX;
      this._origin.y = e.clientY;
      this.stick.active = true;
    });
    this._on(window, 'pointermove', (e) => {
      if (e.pointerId !== this._pointerId) return;
      const dx = e.clientX - this._origin.x;
      const dy = e.clientY - this._origin.y;
      const len = Math.hypot(dx, dy);
      const k = len > STICK_RADIUS_PX ? STICK_RADIUS_PX / len : 1;
      this.stick.x = (dx * k) / STICK_RADIUS_PX;
      this.stick.y = (dy * k) / STICK_RADIUS_PX;
    });
    const end = (e) => { if (e.pointerId === this._pointerId) this._releaseStick(); };
    this._on(window, 'pointerup', end);
    this._on(window, 'pointercancel', end);
  }

  _on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    this._off.push(() => target.removeEventListener(type, fn, opts));
  }

  _releaseStick() {
    this._pointerId = null;
    this.stick.x = this.stick.y = 0;
    this.stick.active = false;
  }

  isDown(...codes) { return codes.some((c) => this.down.has(c)); }
  wasPressed(...codes) { return codes.some((c) => this.pressed.has(c)); }

  /** Writes the movement direction into `out` ({x, y}, length <= 1). x = right, y = toward the camera. */
  axis(out) {
    let x = 0, y = 0;
    if (this.isDown('KeyD', 'ArrowRight')) x += 1;
    if (this.isDown('KeyA', 'ArrowLeft')) x -= 1;
    if (this.isDown('KeyS', 'ArrowDown')) y += 1;
    if (this.isDown('KeyW', 'ArrowUp')) y -= 1;
    x += this.stick.x;
    y += this.stick.y;

    const pad = navigator.getGamepads?.()[0];
    if (pad) {
      const dz = 0.15; // dead zone
      if (Math.abs(pad.axes[0]) > dz) x += pad.axes[0];
      if (Math.abs(pad.axes[1]) > dz) y += pad.axes[1];
      const a = !!pad.buttons[0]?.pressed;
      if (a && !this._padPrev) this.pressed.add('PadA');
      this._padPrev = a;
    }

    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    out.x = x;
    out.y = y;
    return out;
  }

  endFrame() { this.pressed.clear(); }

  dispose() { this._off.forEach((off) => off()); this._off.length = 0; }
}

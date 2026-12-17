// Input for a click-to-build game: keyboard by physical key code, a pointer that either taps
// (click to act) or drags (orbit the camera), mouse wheel and two-finger pinch to zoom.
// Poll it from the game loop, then call endFrame() once per frame.

const BLOCK_DEFAULT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
const DRAG_PX = 8; // movement before a press counts as a drag instead of a tap

export class Input {
  constructor(surface) {
    this.down = new Set();
    this.pressed = new Set();
    this.taps = []; // {x, y, button, shift}
    this.hover = { x: 0, y: 0, active: false, mouse: false };
    this.cameraDelta = { yaw: 0, pitch: 0, zoom: 1 };
    this.dragging = false;
    this._pointers = new Map(); // id -> {x, y, startX, startY, moved, button}
    this._pinch = 0;
    this._off = [];

    this._on(window, 'keydown', (e) => {
      if (BLOCK_DEFAULT.has(e.code)) e.preventDefault(); // no page scroll
      if (e.repeat) return;
      this.down.add(e.code);
      this.pressed.add(e.code);
    });
    this._on(window, 'keyup', (e) => this.down.delete(e.code));
    this._on(window, 'blur', () => { this.down.clear(); this._pointers.clear(); this.dragging = false; });

    this._on(surface, 'contextmenu', (e) => e.preventDefault());
    this._on(surface, 'pointerdown', (e) => {
      surface.setPointerCapture?.(e.pointerId);
      this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false, button: e.button });
      if (this._pointers.size === 2) this._pinch = this._pinchDist();
    });
    this._on(surface, 'pointermove', (e) => {
      this.hover.x = e.clientX;
      this.hover.y = e.clientY;
      this.hover.active = true;
      this.hover.mouse = e.pointerType === 'mouse';
      const p = this._pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (!p.moved && Math.hypot(p.x - p.startX, p.y - p.startY) > DRAG_PX) p.moved = true;
      if (this._pointers.size >= 2) {
        const d = this._pinchDist();
        if (this._pinch > 0 && d > 0) this.cameraDelta.zoom *= this._pinch / d;
        this._pinch = d;
        for (const q of this._pointers.values()) q.moved = true;
        return;
      }
      if (p.moved) {
        this.dragging = true;
        this.cameraDelta.yaw -= dx * 0.006;
        this.cameraDelta.pitch += dy * 0.004;
      }
    });
    const end = (e, cancelled) => {
      const p = this._pointers.get(e.pointerId);
      if (!p) return;
      this._pointers.delete(e.pointerId);
      if (!cancelled && !p.moved && this._pointers.size === 0) {
        this.taps.push({ x: e.clientX, y: e.clientY, button: p.button, shift: e.shiftKey, touch: e.pointerType !== 'mouse' });
      }
      if (this._pointers.size === 0) this.dragging = false;
      if (this._pointers.size < 2) this._pinch = 0;
    };
    this._on(surface, 'pointerup', (e) => end(e, false));
    this._on(surface, 'pointercancel', (e) => end(e, true));
    this._on(surface, 'pointerleave', (e) => { if (e.pointerType === 'mouse') this.hover.active = false; });
    this._on(surface, 'wheel', (e) => {
      e.preventDefault();
      this.cameraDelta.zoom *= Math.exp(e.deltaY * 0.0012);
    }, { passive: false });
  }

  _pinchDist() {
    const [a, b] = [...this._pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  _on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    this._off.push(() => target.removeEventListener(type, fn, opts));
  }

  isDown(...codes) { return codes.some((c) => this.down.has(c)); }
  wasPressed(...codes) { return codes.some((c) => this.pressed.has(c)); }

  endFrame() {
    this.pressed.clear();
    this.taps.length = 0;
    this.cameraDelta.yaw = this.cameraDelta.pitch = 0;
    this.cameraDelta.zoom = 1;
  }

  dispose() { this._off.forEach((off) => off()); this._off.length = 0; }
}

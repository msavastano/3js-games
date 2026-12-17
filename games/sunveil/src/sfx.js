// Procedural sound effects with WebAudio: no audio files to load or license.
// Browsers keep audio locked until a user gesture, so call unlock() from a click or keydown handler.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this._noise = null;
  }

  unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.35;
  }

  tone({ freq = 440, to = freq, dur = 0.12, type = 'square', vol = 0.5, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise({ dur = 0.2, vol = 0.5, cutoff = 1200, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    if (!this._noise) {
      const len = this.ctx.sampleRate;
      this._noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this._noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    src.buffer = this._noise;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, t);
    filter.frequency.exponentialRampToValueAtTime(80, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  // ---- Sunveil sounds ----
  place(yieldFrac = 0.5) {
    const f = 520 + yieldFrac * 260;
    this.tone({ freq: f, to: f * 1.5, dur: 0.08, type: 'triangle', vol: 0.3 });
    this.tone({ freq: f * 1.5, to: f * 2, dur: 0.1, type: 'sine', vol: 0.18, delay: 0.05 });
  }
  denied() { this.tone({ freq: 160, to: 120, dur: 0.12, type: 'square', vol: 0.15 }); }
  buy() { [440, 660, 880].forEach((f, i) => this.tone({ freq: f, to: f * 1.01, dur: 0.1, type: 'triangle', vol: 0.25, delay: i * 0.06 })); }
  burn() {
    this.noise({ dur: 0.35, vol: 0.4, cutoff: 2400 });
    this.tone({ freq: 300, to: 60, dur: 0.3, type: 'sawtooth', vol: 0.12 });
  }
  collide() {
    this.noise({ dur: 0.45, vol: 0.6, cutoff: 1400 });
    this.tone({ freq: 140, to: 35, dur: 0.4, type: 'square', vol: 0.2 });
  }
  warn() {
    this.tone({ freq: 220, to: 440, dur: 0.35, type: 'sawtooth', vol: 0.12 });
    this.tone({ freq: 233, to: 466, dur: 0.35, type: 'sawtooth', vol: 0.1, delay: 0.4 });
  }
  erupt(strength = 0.5) {
    this.noise({ dur: 0.9, vol: 0.35 + strength * 0.3, cutoff: 900 });
    this.tone({ freq: 90, to: 40, dur: 0.8, type: 'sine', vol: 0.3 });
  }
  block() { this.tone({ freq: 1200, to: 1500, dur: 0.06, type: 'sine', vol: 0.12 }); }
  zap() { this.tone({ freq: 1400, to: 300, dur: 0.12, type: 'sawtooth', vol: 0.18 }); }
  reboost() { this.tone({ freq: 300, to: 700, dur: 0.15, type: 'triangle', vol: 0.2 }); }
  alarm() { this.tone({ freq: 880, to: 660, dur: 0.18, type: 'square', vol: 0.14 }); }
  win() {
    [392, 494, 587, 784, 988].forEach((f, i) =>
      this.tone({ freq: f, to: f * 1.005, dur: 0.35, type: 'triangle', vol: 0.28, delay: i * 0.12 }));
  }
  gameOver() {
    [392, 330, 262, 196].forEach((f, i) =>
      this.tone({ freq: f, to: f * 0.97, dur: 0.24, type: 'square', vol: 0.22, delay: i * 0.17 }));
  }
}

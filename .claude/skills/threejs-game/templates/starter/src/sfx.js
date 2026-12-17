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

  // ---- game-specific sounds: tweak freely ----
  pickup(combo = 0) {
    const f = 660 * Math.pow(2, Math.min(combo, 12) / 12); // rises a semitone per combo step
    this.tone({ freq: f, to: f * 2, dur: 0.09, type: 'triangle', vol: 0.45 });
    this.tone({ freq: f * 1.5, to: f * 3, dur: 0.12, type: 'triangle', vol: 0.25, delay: 0.05 });
  }
  dash() { this.tone({ freq: 220, to: 880, dur: 0.1, type: 'sine', vol: 0.3 }); }
  hit() {
    this.noise({ dur: 0.3, vol: 0.7, cutoff: 1500 });
    this.tone({ freq: 180, to: 40, dur: 0.3, type: 'sawtooth', vol: 0.35 });
  }
  spawn() { this.tone({ freq: 120, to: 240, dur: 0.25, type: 'sine', vol: 0.2 }); }
  gameOver() {
    [392, 330, 262, 196].forEach((f, i) =>
      this.tone({ freq: f, to: f * 0.97, dur: 0.22, type: 'square', vol: 0.25, delay: i * 0.16 }));
  }
}

// Procedural sound effects and a small synth music loop per era. WebAudio only: no files.
// Browsers keep audio locked until a user gesture, so call unlock() from a click or key press.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.muted = false;
    this._noise = null;
    this.music = null;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.4;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.32;
      this.musicGain.connect(this.master);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.4;
  }

  tone({ freq = 440, to = freq, dur = 0.12, type = 'square', vol = 0.5, delay = 0, out = null, attack = 0.002 } = {}) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(out ?? this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise({ dur = 0.2, vol = 0.5, cutoff = 1200, to = 80, delay = 0, type = 'lowpass' } = {}) {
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
    filter.type = type;
    filter.frequency.setValueAtTime(cutoff, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  // ---------------------------------------------------------------- game sounds
  swing(heavy) { this.noise({ dur: heavy ? 0.24 : 0.13, vol: heavy ? 0.35 : 0.22, cutoff: heavy ? 1800 : 3200, to: 400, type: 'bandpass' }); }
  hit(dmg, big) {
    const d = 0.9 + Math.random() * 0.2;
    this.noise({ dur: big ? 0.22 : 0.12, vol: big ? 0.6 : 0.45, cutoff: 2400, to: 200 });
    this.tone({ freq: (big ? 160 : 230) * d, to: 50, dur: big ? 0.22 : 0.12, type: 'square', vol: 0.3 });
  }
  kill(boss) {
    this.tone({ freq: 520, to: 1040, dur: 0.12, type: 'triangle', vol: 0.3 });
    this.noise({ dur: boss ? 1.2 : 0.35, vol: boss ? 0.7 : 0.35, cutoff: 3000, to: 100 });
  }
  heroHit() { this.tone({ freq: 300, to: 90, dur: 0.25, type: 'sawtooth', vol: 0.35 }); this.noise({ dur: 0.2, vol: 0.4, cutoff: 1400 }); }
  shield() { this.tone({ freq: 1300, to: 700, dur: 0.15, type: 'sine', vol: 0.35 }); }
  jump() { this.tone({ freq: 280, to: 560, dur: 0.12, type: 'sine', vol: 0.22 }); }
  dash() { this.noise({ dur: 0.18, vol: 0.3, cutoff: 5000, to: 600, type: 'bandpass' }); }
  land() { this.noise({ dur: 0.1, vol: 0.25, cutoff: 500 }); }
  pickup() {
    this.tone({ freq: 660, to: 1320, dur: 0.1, type: 'triangle', vol: 0.4 });
    this.tone({ freq: 990, to: 1980, dur: 0.14, type: 'triangle', vol: 0.25, delay: 0.06 });
  }
  weapon() { [523, 659, 784, 1047].forEach((f, i) => this.tone({ freq: f, dur: 0.18, type: 'square', vol: 0.22, delay: i * 0.07 })); }
  denied() { this.tone({ freq: 200, to: 150, dur: 0.15, type: 'square', vol: 0.2 }); }
  crate() { this.noise({ dur: 0.15, vol: 0.4, cutoff: 900 }); this.tone({ freq: 140, to: 70, dur: 0.12, type: 'triangle', vol: 0.3 }); }
  telegraph() { this.tone({ freq: 880, to: 900, dur: 0.07, type: 'square', vol: 0.12 }); }
  shoot(kind) {
    if (kind === 'arrow') this.noise({ dur: 0.12, vol: 0.25, cutoff: 4000, to: 1000, type: 'bandpass' });
    else if (kind === 'spore') { this.noise({ dur: 0.18, vol: 0.2, cutoff: 1800, to: 600, type: 'bandpass' }); this.tone({ freq: 900, to: 1300, dur: 0.12, type: 'sine', vol: 0.12 }); }
    else if (kind === 'ray') this.tone({ freq: 2200, to: 600, dur: 0.22, type: 'sine', vol: 0.2 });
    else if (kind === 'laser') this.tone({ freq: 1800, to: 180, dur: 0.12, type: 'sawtooth', vol: 0.16 });
    else if (kind === 'disc') this.tone({ freq: 300, to: 900, dur: 0.2, type: 'triangle', vol: 0.22 });
    else if (kind === 'wave') this.tone({ freq: 400, to: 1600, dur: 0.25, type: 'sawtooth', vol: 0.22 });
    else this.tone({ freq: 1400, to: 300, dur: 0.14, type: 'square', vol: 0.18 });
  }
  slam() { this.noise({ dur: 0.45, vol: 0.7, cutoff: 700, to: 40 }); this.tone({ freq: 90, to: 30, dur: 0.4, type: 'sine', vol: 0.6 }); }
  zap() { this.noise({ dur: 0.25, vol: 0.4, cutoff: 6000, to: 2000, type: 'highpass' }); this.tone({ freq: 1800, to: 200, dur: 0.2, type: 'sawtooth', vol: 0.2 }); }
  beamCharge() { this.tone({ freq: 200, to: 900, dur: 1.0, type: 'sawtooth', vol: 0.15, attack: 0.3 }); }
  beamFire() { this.noise({ dur: 0.5, vol: 0.5, cutoff: 3000, to: 300 }); this.tone({ freq: 120, to: 60, dur: 0.5, type: 'square', vol: 0.3 }); }
  roar() { this.tone({ freq: 110, to: 55, dur: 1.0, type: 'sawtooth', vol: 0.4 }); this.noise({ dur: 1.0, vol: 0.4, cutoff: 600 }); }
  go() { this.tone({ freq: 660, dur: 0.1, type: 'square', vol: 0.2 }); this.tone({ freq: 880, dur: 0.16, type: 'square', vol: 0.2, delay: 0.1 }); }
  shard() { [784, 988, 1175, 1568].forEach((f, i) => this.tone({ freq: f, dur: 0.5, type: 'sine', vol: 0.22, delay: i * 0.1 })); }
  respawn() { this.tone({ freq: 200, to: 1200, dur: 0.6, type: 'sine', vol: 0.3 }); }
  gameOver() { [392, 330, 262, 196].forEach((f, i) => this.tone({ freq: f, to: f * 0.97, dur: 0.25, type: 'square', vol: 0.22, delay: i * 0.18 })); }
  fanfare() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone({ freq: f, dur: 0.22, type: 'square', vol: 0.2, delay: i * 0.12 })); }

  // ---------------------------------------------------------------- music: a tiny step sequencer
  playMusic(theme, intense = false) {
    this.stopMusic();
    if (!this.ctx) return;
    const SONGS = {
      // root notes (midi) per bar, scale, lead wave, tempo
      fantasy: { bpm: 112, bars: [57, 53, 48, 55], scale: [0, 2, 3, 5, 7, 8, 10], lead: 'triangle', bass: 'triangle' },
      steampunk: { bpm: 124, bars: [50, 50, 55, 53], scale: [0, 2, 3, 5, 7, 8, 11], lead: 'square', bass: 'square' },
      scifi: { bpm: 128, bars: [45, 41, 48, 43], scale: [0, 3, 5, 7, 10], lead: 'sawtooth', bass: 'sawtooth' },
      fairy: { bpm: 100, bars: [62, 60, 57, 59], scale: [0, 2, 4, 6, 7, 9, 11], lead: 'sine', bass: 'triangle' },
      retro: { bpm: 132, bars: [53, 58, 48, 53], scale: [0, 2, 4, 5, 7, 9, 10], lead: 'square', bass: 'triangle' },
      space: { bpm: 118, bars: [50, 46, 48, 45], scale: [0, 2, 3, 5, 7, 8, 10], lead: 'sawtooth', bass: 'square' },
    };
    const song = SONGS[theme] ?? SONGS.fantasy;
    const stepDur = 60 / song.bpm / 4;
    const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
    let step = 0;
    let next = this.ctx.currentTime + 0.1;
    const arp = [0, 2, 4, 2, 0, 4, 2, 4];
    const tick = () => {
      if (!this.ctx) return;
      while (next < this.ctx.currentTime + 0.25) {
        const bar = Math.floor(step / 16) % song.bars.length;
        const root = song.bars[bar];
        const s = step % 16;
        const delay = next - this.ctx.currentTime;
        if (!this.muted) {
          if (s % 4 === 0) this.tone({ freq: midi(root - 12), dur: stepDur * 3, type: song.bass, vol: 0.32, delay, out: this.musicGain });
          if (s % 2 === 0 || intense) {
            const deg = arp[(s >> 1) % arp.length] + (intense && s % 2 ? 1 : 0);
            const n = root + song.scale[deg % song.scale.length] + 12 * Math.floor(deg / song.scale.length) + 12;
            this.tone({ freq: midi(n), dur: stepDur * 1.6, type: song.lead, vol: 0.13, delay, out: this.musicGain });
          }
          if (s % 8 === 4) this.noise({ dur: 0.08, vol: intense ? 0.18 : 0.1, cutoff: 6000, to: 3000, type: 'highpass', delay });
          if (intense && s % 4 === 0) this.tone({ freq: 70, to: 40, dur: 0.12, type: 'sine', vol: 0.4, delay, out: this.musicGain });
        }
        next += stepDur;
        step++;
      }
    };
    this.music = setInterval(tick, 60);
    tick();
  }

  stopMusic() { if (this.music) { clearInterval(this.music); this.music = null; } }
}

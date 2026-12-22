// All sound is synthesised here: wind and jets that follow your speed, weapons, a crowd, and a
// small generative score for each arena. No audio files.

import { Vector3, Quaternion } from 'three';
const v = new Vector3(), q = new Quaternion();
const midi = (n) => 440 * 2 ** ((n - 69) / 12);

// chords are built from scale steps, so every bar is generated, not transcribed
const SCORES = {
  hothouse: { bpm: 96, root: 50, scale: [0, 2, 4, 7, 9], roots: [0, 0, 9, 7, 5, 5, 7, 7], lead: 'triangle', steps: 12, swing: 0.1 },
  longorgan: { bpm: 126, root: 45, scale: [0, 2, 3, 7, 8, 10], roots: [0, 0, 8, 8, 3, 3, 10, 7], lead: 'sawtooth', steps: 16, swing: 0 },
  slagcrown: { bpm: 140, root: 40, scale: [0, 1, 4, 5, 7, 8], roots: [0, 0, 0, 1, 0, 0, 8, 7], lead: 'square', steps: 14, swing: 0 },
};

export class Sfx {
  constructor() { this.ctx = null; this.muted = false; this.vol = 0.75; this.musicVol = 0.6; this.loops = {}; this.timer = null; this.heat = 0; }
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = this.ctx = new AC(); this.master = c.createGain(); const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; this.master.connect(comp).connect(c.destination);
      this.fx = c.createGain(); this.fx.connect(this.master); this.music = c.createGain(); this.music.gain.value = this.musicVol * 0.4;
      this.duck = c.createBiquadFilter(); this.duck.type = 'lowpass'; this.duck.frequency.value = 9000; this.music.connect(this.duck).connect(this.master);
      const n = this.buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.apply();
      for (const [k, type, f, Q] of [['wind', 'bandpass', 400, 0.7], ['air', 'highpass', 3500, 0.4], ['jet', 'lowpass', 260, 1], ['crowd', 'bandpass', 620, 0.6], ['gale', 'bandpass', 240, 2.5]]) {
        const s = c.createBufferSource(); s.buffer = n; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = Q; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(this.fx); s.start(0, Math.random()); this.loops[k] = { g, fl };
      }
      const o = c.createOscillator(); o.type = 'sawtooth'; const fl = c.createBiquadFilter(); fl.type = 'bandpass'; fl.Q.value = 6; const g = c.createGain(); g.gain.value = 0; o.connect(fl).connect(g).connect(this.fx); o.start(); this.loops.rope = { g, fl, o };
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  apply() { if (this.master) this.master.gain.value = this.muted ? 0 : this.vol; }
  setMuted(m) { this.muted = m; this.apply(); }
  set(k, vol, freq) { const L = this.loops[k]; if (!L) return; const t = this.ctx.currentTime; L.g.gain.setTargetAtTime(vol, t, 0.07); if (freq) { L.fl.frequency.setTargetAtTime(freq, t, 0.07); L.o?.frequency.setTargetAtTime(freq, t, 0.05); } }

  /** Follows the player each frame. */
  loop(f, crowd, paused) {
    if (!this.ctx) return; const s = paused || !f ? 0 : Math.min(1, f.speed / 60), a = f?.alive && !paused;
    this.set('wind', a ? s * s * 0.55 + 0.02 : 0.01, 220 + s * 1500); this.set('air', a ? Math.max(0, f.rush - 0.3) * 0.16 : 0, 5200 - s * 2200);
    this.set('jet', a ? (f.boosting ? 0.5 : f.input.move.length() * 0.14) : 0, f?.boosting ? 520 : 240); this.set('gale', a ? (f.wind ?? 0) * 0.35 : 0, 200 + s * 300);
    this.set('rope', a && f.tether.on ? 0.07 : 0, 90 + s * 460); this.set('crowd', paused ? 0 : 0.035 + crowd * 0.2, 520 + crowd * 420);
    this.duck.frequency.setTargetAtTime(paused ? 500 : f && !f.alive ? 700 : 9000, this.ctx.currentTime, 0.12); this.heat = f?.rush ?? 0;
  }

  out(pan, vol) { const g = this.ctx.createGain(); g.gain.value = vol; if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(this.fx); } else g.connect(this.fx); return g; }
  tone({ f = 440, to = f, d = 0.15, type = 'sine', vol = 0.3, at = 0, a = 0.003, out = null, cut = 0 }) {
    if (!this.ctx || this.muted) return; const t = this.ctx.currentTime + at, o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d); let n = o; if (cut) { const l = this.ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = cut; n = o.connect(l); } n.connect(g).connect(out ?? this.fx); o.start(t); o.stop(t + d + 0.03);
  }
  noise({ d = 0.2, vol = 0.3, f = 1200, to = 200, type = 'lowpass', at = 0, out = null, Q = 1 }) {
    if (!this.ctx || this.muted) return; const t = this.ctx.currentTime + at, s = this.ctx.createBufferSource(), l = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); s.buffer = this.buf; l.type = type; l.Q.value = Q; l.frequency.setValueAtTime(f, t); l.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + d);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(l).connect(g).connect(out ?? this.fx); s.start(t, Math.random()); s.stop(t + d + 0.03);
  }

  /** Plays the sound for a match event, placed around the listener. */
  event(e, cam, me) {
    if (!this.ctx || this.muted) return; const p = e.pos ?? e.point ?? e.f?.pos, mine = e.f === me || e.by === me || e.a === me || e.b === me; let vol = 1, pan = 0;
    if (p && !mine) { v.subVectors(p, cam.position); const d = v.length(); vol = Math.min(1, 9 / (d + 4)); v.applyQuaternion(q.copy(cam.quaternion).invert()); pan = Math.max(-0.8, Math.min(0.8, v.x / (d + 2))); if (vol < 0.09 && !['ko', 'grab'].includes(e.type)) return; }
    const o = this.out(pan, vol), R = 0.93 + Math.random() * 0.14;
    switch (e.type) {
      case 'fire': this.tone({ f: (950 + e.f.rush * 700) * R, to: 210, d: 0.11, type: 'triangle', vol: mine ? 0.26 : 0.3, out: o }); this.noise({ d: 0.05, vol: 0.13, f: 5200, to: 1500, type: 'bandpass', out: o }); break;
      case 'hit': if (e.by === me && e.f !== me) { this.tone({ f: 1500 * R, to: 2100, d: 0.05, type: 'square', vol: 0.11 }); } if (e.f === me) { this.tone({ f: 190, to: 60, d: 0.2, type: 'sawtooth', vol: 0.34, cut: 900 }); this.noise({ d: 0.12, vol: 0.32, f: 1500 }); } else this.noise({ d: 0.09, vol: 0.24, f: 2600, to: 400, out: o }); break;
      case 'ram': this.noise({ d: 0.5, vol: 0.85, f: 1900, to: 50, out: o }); this.tone({ f: 130, to: 28, d: 0.5, vol: 0.8, out: o }); this.tone({ f: 620, to: 90, d: 0.22, type: 'square', vol: 0.2, out: o }); break;
      case 'clash': this.tone({ f: 900, to: 300, d: 0.4, type: 'triangle', vol: 0.5, out: o }); this.noise({ d: 0.4, vol: 0.6, f: 3000, to: 100, out: o }); break;
      case 'ko': this.noise({ d: 0.7, vol: 0.55, f: 2600, to: 60, out: o }); [660, 495, 330].forEach((f, i) => this.tone({ f: f * R, to: f * 0.6, d: 0.3, type: 'triangle', vol: 0.18, at: i * 0.05, out: o })); if (e.by === me) [523, 784, 1175].forEach((f, i) => this.tone({ f, d: 0.22, type: 'triangle', vol: 0.24, at: 0.06 + i * 0.06 })); break;
      case 'kick': this.noise({ d: 0.18, vol: 0.55, f: 700, to: 90, out: o }); this.tone({ f: 120, to: 340, d: 0.2, type: 'triangle', vol: 0.4, out: o }); break;
      case 'bump': this.noise({ d: 0.12, vol: Math.min(0.5, e.force * 0.02), f: 480, to: 80, out: o }); break;
      case 'dodge': this.noise({ d: 0.26, vol: 0.34, f: 900, to: 4200, type: 'bandpass', out: o }); break;
      case 'tether': this.tone({ f: 260, to: 1300, d: 0.13, type: 'sawtooth', vol: 0.2, cut: 2400, out: o }); this.tone({ f: 1900, to: 1500, d: 0.2, vol: 0.12, at: 0.08, out: o }); break;
      case 'sling': this.tone({ f: 170, to: 880, d: 0.32, type: 'triangle', vol: 0.4, out: o }); this.noise({ d: 0.45, vol: 0.4, f: 600, to: 5200, type: 'bandpass', out: o }); break;
      case 'miss': if (e.f === me) this.tone({ f: 200, to: 140, d: 0.1, type: 'square', vol: 0.08 }); break;
      case 'overheat': if (e.f === me) { this.noise({ d: 0.7, vol: 0.3, f: 5200, to: 1600, type: 'highpass' }); this.tone({ f: 330, to: 160, d: 0.3, type: 'square', vol: 0.1 }); } break;
      case 'deflect': this.tone({ f: 1700 * R, to: 900, d: 0.14, vol: 0.2, out: o }); break;
      case 'splash': case 'soak': this.noise({ d: 0.35, vol: 0.3, f: 1400, to: 260, type: 'bandpass', Q: 2, out: o }); this.tone({ f: 300, to: 760, d: 0.14, vol: 0.15, at: 0.05, out: o }); break;
      case 'grab': { const up = e.saved ? [440, 554] : e.team === 0 ? [659, 831, 988, 1319] : [392, 370, 294]; up.forEach((f, i) => this.tone({ f, d: 0.28, type: e.team ? 'sawtooth' : 'triangle', cut: 2600, vol: (mine ? 0.3 : 0.18), at: i * 0.06 })); if (e.heart) [330, 440, 554, 659].forEach((f) => this.tone({ f, d: 1.1, vol: 0.12, a: 0.05 })); break; }
      case 'respawn': if (mine) this.tone({ f: 180, to: 720, d: 0.5, type: 'triangle', vol: 0.3 }); break;
      case 'count': this.tone({ f: 392, d: 0.16, type: 'triangle', vol: 0.4 }); break;
      case 'go': [523, 784, 1047].forEach((f) => this.tone({ f, d: 0.7, type: 'triangle', vol: 0.26 })); this.noise({ d: 1.1, vol: 0.3, f: 700, to: 2600, type: 'bandpass' }); break;
      case 'heartWarn': [0, 0.22, 0.44].forEach((at) => this.tone({ f: 740, to: 780, d: 0.13, vol: 0.18, at })); break;
      case 'heart': [370, 554, 740, 1109].forEach((f, i) => this.tone({ f, d: 0.9, vol: 0.16, at: i * 0.07 })); break;
      case 'flareWarn': for (let i = 0; i < 5; i++) this.tone({ f: 300 + i * 60, to: 330 + i * 70, d: 0.3, type: 'sawtooth', cut: 1100, vol: 0.14, at: i * 0.55 }); break;
      case 'flare': this.noise({ d: 1.5, vol: 0.75, f: 1300, to: 40 }); this.tone({ f: 70, to: 26, d: 1.3, vol: 0.7 }); break;
      case 'overtime': [440, 440, 587].forEach((f, i) => this.tone({ f, d: 0.3, type: 'square', cut: 1800, vol: 0.2, at: i * 0.18 })); break;
      case 'over': (e.winner === 0 ? [523, 659, 784, 1047, 1319] : [440, 392, 330, 262]).forEach((f, i) => this.tone({ f, d: 0.75, type: 'triangle', vol: 0.3, at: i * 0.13 })); this.noise({ d: 2.6, vol: 0.35, f: 500, to: 1300, type: 'bandpass' }); break;
    }
  }
  ui(up = true) { this.tone({ f: up ? 620 : 440, to: up ? 880 : 330, d: 0.08, type: 'triangle', vol: 0.18 }); }

  play(id) {
    this.stop(); if (!this.ctx) return; const S = SCORES[id], len = 60 / S.bpm / 4; let n = 0, next = this.ctx.currentTime + 0.08, seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, note = (deg, oct = 0) => { const l = S.scale.length, d = ((deg % l) + l) % l; return midi(S.root + S.scale[d] + 12 * (Math.floor(deg / l) + oct)); };
    let motif = []; const tick = () => {
      while (next < this.ctx.currentTime + 0.22) {
        const st = n % S.steps, bar = Math.floor(n / S.steps), at = Math.max(0, next - this.ctx.currentTime), r = S.roots[bar % S.roots.length], out = this.music, hot = this.heat;
        if (st === 0 && bar % 4 === 0) { seed = 11 + (bar / 4 % 3) * 97; motif = Array.from({ length: S.steps }, () => (rnd() < 0.46 ? (rnd() * 7) | 0 : -1)); }
        if (!this.muted) {
          const base = midi(S.root - 12 + r);
          if (st === 0) { for (const k of [0, 7, 12, 16]) this.tone({ f: midi(S.root + r + k), d: len * S.steps * 0.98, a: 0.25, type: id === 'longorgan' ? 'sawtooth' : 'triangle', cut: 700 + hot * 1200, vol: 0.075, at, out }); }
          if ([0, 3, 6, 10, 12].includes(st)) this.tone({ f: base, to: base * 0.99, d: len * 1.7, type: 'sawtooth', cut: 420 + hot * 700, vol: 0.34, at, out });
          if (motif[st] >= 0) this.tone({ f: note(motif[st], 1), d: len * 2.4, type: S.lead, cut: 1700 + hot * 2600, vol: 0.13, at, out });
          if (hot > 0.35 && st % 2 === 0) this.tone({ f: note(st / 2 + (bar % 3), 2), d: len * 0.9, type: 'triangle', vol: 0.085 * hot, at, out });
          if (st === 0 || st === (S.steps >> 1)) this.tone({ f: 120, to: 38, d: 0.17, vol: 0.62, at, out });
          if (st === (S.steps >> 2) || st === ((S.steps * 3) >> 2)) this.noise({ d: 0.12, vol: 0.2, f: 2600, to: 900, type: 'bandpass', at, out }); if (st % 2) this.noise({ d: 0.035, vol: 0.075 + hot * 0.06, f: 8000, to: 6000, type: 'highpass', at, out });
        }
        next += len * (1 + (n % 2 ? -S.swing : S.swing)); n++;
      }
    }; this.timer = setInterval(tick, 55); tick();
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }
}

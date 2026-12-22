// Sound: every note and effect is synthesised. Music follows the fight: a quiet layer while you walk,
// drums and lead when a fight starts, everything at once for a boss.
const SCALES = { dorian: [0, 2, 3, 5, 7, 9, 10], minor: [0, 2, 3, 5, 7, 8, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11], blues: [0, 3, 5, 6, 7, 10, 12], harmonic: [0, 2, 3, 5, 7, 8, 11] };
const CHORDS = { dorian: [0, 3, 6, 4], minor: [0, 5, 3, 4], phrygian: [0, 1, 5, 1], lydian: [0, 1, 4, 1], blues: [0, 0, 2, 4], harmonic: [0, 5, 3, 4] };
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const rand = (a = 1) => (Math.random() * 2 - 1) * a;

export class Audio {
  constructor() { this.ctx = null; this.music = 0.6; this.sfx = 0.8; this.era = null; this.heat = 0; this.level = 0; this.step = 0; this.next = 0; this.last = {}; this.duck = 1; }
  /** Browsers only allow sound after a click or key press, so this runs on the first one. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext ?? window.webkitAudioContext; if (!C) return; const c = this.ctx = new C();
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.connect(c.destination);
    this.mBus = c.createGain(); this.sBus = c.createGain(); this.mBus.connect(comp); this.sBus.connect(comp);
    const n = c.sampleRate, b = this.noise = c.createBuffer(1, n, n), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = rand();
    const L = c.sampleRate * 1.9, ir = c.createBuffer(2, L, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < L; i++) q[i] = rand() * (1 - i / L) ** 3; }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const wet = c.createGain(); wet.gain.value = 0.22; this.verb.connect(wet); wet.connect(this.mBus); this.volumes(); this.next = c.currentTime + 0.1;
  }
  volumes(m = this.music, s = this.sfx) { this.music = m; this.sfx = s; if (this.ctx) { this.mBus.gain.setTargetAtTime(m * 0.55 * this.duck, this.ctx.currentTime, 0.08); this.sBus.gain.setTargetAtTime(s * 0.8, this.ctx.currentTime, 0.05); } }
  setEra(era) { if (this.era === era) return; this.era = era; this.step = 0; const r = era.music; this.sc = SCALES[r.scale]; this.ch = CHORDS[r.scale]; let s = r.root * 7919; const k = () => (s = (s * 16807) % 2147483647) / 2147483647; // a fixed little melody per era
    this.mel = Array.from({ length: 32 }, (_, i) => (i % 8 === 0 || k() < 0.52 ? Math.floor(k() * 5) + (i % 16 > 8 ? 3 : 0) : null)); this.arp = Array.from({ length: 16 }, (_, i) => [0, 2, 4, 7][Math.floor(k() * 4)] + (i % 4 === 3 ? 2 : 0)); this.bassP = Array.from({ length: 16 }, (_, i) => i % 4 === 0 || k() < 0.34); }
  setHeat(h) { this.heat = h; } // 0 walking, 1 fight, 2 boss
  setDuck(v) { if (v !== this.duck) { this.duck = v; this.volumes(); } }

  // ---------------------------------------------------------------- building blocks
  tone(f, t, len, { type = 'triangle', g = 0.2, to = f, a = 0.005, cut = 0, bus = this.sBus, q = 1, det = 0, verb = 0 } = {}) {
    const c = this.ctx, o = c.createOscillator(), v = c.createGain(); o.type = type; o.detune.value = det; o.frequency.setValueAtTime(Math.max(20, f), t); if (to !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
    v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.01, len)); let out = v; if (cut) { const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.setValueAtTime(cut, t); l.frequency.exponentialRampToValueAtTime(Math.max(120, cut * 0.35), t + len); l.Q.value = q; v.connect(l); out = l; }
    o.connect(v); out.connect(bus); if (verb) out.connect(this.verb); o.start(t); o.stop(t + len + 0.05);
  }
  hiss(t, len, { g = 0.2, f = 1800, to = f, q = 0.8, type = 'bandpass', a = 0.003, bus = this.sBus } = {}) {
    const c = this.ctx, s = c.createBufferSource(), v = c.createGain(), l = c.createBiquadFilter(); s.buffer = this.noise; l.type = type; l.Q.value = q; l.frequency.setValueAtTime(f, t); if (to !== f) l.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + len);
    v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.01, len)); s.connect(l); l.connect(v); v.connect(bus); s.start(t, Math.random() * 0.6, len + 0.05);
  }
  play(name, o = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return; const t = this.ctx.currentTime; if (t - (this.last[name] ?? -1) < (GAP[name] ?? 0.03)) return; this.last[name] = t; FX[name]?.(this, t, o);
  }

  // ---------------------------------------------------------------- music, scheduled a little ahead
  update() {
    const c = this.ctx; if (!c || !this.era || c.state !== 'running') return; if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    const bpm = this.era.music.bpm * (this.heat > 1 ? 1.06 : 1), d = 60 / bpm / 4; this.level += (this.heat - this.level) * 0.03;
    while (this.next < c.currentTime + 0.16) { if (this.music > 0.01) this._bar(this.step, this.next, d); this.step++; this.next += d; }
  }
  note(deg, oct = 0) { const n = this.sc.length, k = ((deg % n) + n) % n; return hz(this.era.music.root + this.sc[k] + 12 * (Math.floor(deg / n) + oct)); }
  _bar(s, t, d) {
    const M = this.mBus, i = s % 16, bar = Math.floor(s / 16), root = this.ch[bar % 4], hot = this.heat > 0, boss = this.heat > 1, v = this.era.music.voice;
    if (i === 0) for (const k of [0, 2, 4]) this.tone(this.note(root + k, 0), t, d * 15.5, { type: v === 'saw' || v === 'brass' ? 'sawtooth' : 'triangle', g: v === 'choir' ? 0.055 : 0.038, a: d * 3, cut: hot ? 1500 : 800, bus: M, det: rand(6), verb: 1 });
    if (this.bassP[i] && (hot || i % 8 === 0)) this.tone(this.note(root, -2), t, d * (hot ? 1.7 : 5), { type: v === 'lute' || v === 'bell' ? 'triangle' : 'sawtooth', g: 0.17, cut: 520, bus: M, q: 3 });
    if (hot || i % 2 === 0) { const f = this.note(root + this.arp[i], 1); VOICE[v](this, t, f, d, hot ? 0.055 : 0.04); }
    const ml = this.mel[s % 32]; if (ml !== null && (hot ? bar % 8 >= 2 || boss : bar % 4 === 3) && i % 2 === 0) VOICE[v](this, t, this.note(root + ml, boss ? 2 : 1), d * 3, 0.085, 1);
    if (hot) {
      if (i % 8 === 0 || (boss && i === 10) || i === 6) this.tone(150, t, 0.17, { type: 'sine', to: 42, g: 0.42, bus: M });
      if (i % 8 === 4) { this.hiss(t, 0.15, { g: 0.17, f: 1900, q: 0.6, bus: M }); this.tone(210, t, 0.08, { to: 120, g: 0.12, bus: M }); }
      if (i % 2 === 0 || boss) this.hiss(t, i % 4 === 2 ? 0.09 : 0.03, { g: i % 4 === 2 ? 0.055 : 0.035, f: 8000, type: 'highpass', bus: M });
      if (bar % 4 === 3 && i >= 12) this.tone(240 - (i - 12) * 34, t, 0.13, { type: 'sine', to: 70, g: 0.22, bus: M });
    } else if (i === 0) this.tone(92, t, 0.3, { type: 'sine', to: 46, g: 0.16, bus: M });
  }
}
const VOICE = {
  lute: (a, t, f, d, g) => { a.tone(f, t, d * 2.4, { type: 'triangle', g: g * 1.5, bus: a.mBus, cut: 3200, verb: 1 }); a.tone(f * 2, t, d, { type: 'sine', g: g * 0.4, bus: a.mBus }); },
  organ: (a, t, f, d, g) => { for (const [m, k] of [[0.5, 0.6], [1, 0.8], [1.5, 0.35], [2, 0.4]]) a.tone(f * m, t, d * 1.8, { type: 'sine', g: g * k, a: 0.012, bus: a.mBus, verb: m === 1 }); },
  saw: (a, t, f, d, g) => { for (const q of [-9, 9]) a.tone(f, t, d * 1.6, { type: 'sawtooth', g: g * 0.55, det: q, cut: 2600, q: 5, bus: a.mBus, verb: q > 0 }); },
  bell: (a, t, f, d, g) => { a.tone(f, t, d * 5, { type: 'sine', g: g * 1.2, bus: a.mBus, verb: 1 }); a.tone(f * 2.76, t, d * 2, { type: 'sine', g: g * 0.35, bus: a.mBus }); },
  brass: (a, t, f, d, g) => a.tone(f, t, d * 1.9, { type: 'sawtooth', g: g * 0.9, a: 0.02, cut: 1700, q: 2, bus: a.mBus, verb: 1 }),
  choir: (a, t, f, d, g, lead) => { for (const q of [-7, 0, 8]) a.tone(f, t, d * (lead ? 2.6 : 2), { type: 'triangle', g: g * 0.6, a: 0.03, det: q, bus: a.mBus, verb: q === 0 }); },
};
const GAP = { hit: 0.035, swing: 0.05, step: 0.12, shoot: 0.06, warn: 0.12, zone: 0.07, tick: 0.02 };
const FX = {
  swing: (a, t, { heavy }) => a.hiss(t, heavy ? 0.22 : 0.13, { g: heavy ? 0.20 : 0.13, f: heavy ? 500 : 900, to: heavy ? 1700 : 3400, q: 1.4, a: 0.03 }),
  hit: (a, t, { heavy, crit, combo = 0 }) => { a.hiss(t, heavy ? 0.16 : 0.08, { g: heavy ? 0.42 : 0.28, f: heavy ? 1300 : 2300, to: 500, q: 0.7 }); a.tone(heavy ? 170 : 230, t, heavy ? 0.2 : 0.1, { type: 'sine', to: 50, g: heavy ? 0.5 : 0.3 }); a.tone(620 + Math.min(combo, 24) * 28, t, 0.07, { type: 'square', g: 0.035, cut: 4200 }); if (crit) a.tone(1900, t, 0.22, { type: 'sine', to: 2500, g: 0.09 }); },
  kill: (a, t) => { a.tone(420, t, 0.38, { type: 'sawtooth', to: 60, g: 0.14, cut: 2400 }); a.hiss(t, 0.35, { g: 0.13, f: 3600, to: 500 }); },
  hurt: (a, t) => { a.tone(300, t, 0.22, { type: 'sawtooth', to: 85, g: 0.24, cut: 1600 }); a.hiss(t, 0.12, { g: 0.25, f: 900 }); },
  guard: (a, t) => { a.tone(980, t, 0.2, { type: 'triangle', to: 720, g: 0.16 }); a.tone(1530, t, 0.13, { type: 'sine', g: 0.08 }); },
  shatter: (a, t) => { for (let i = 0; i < 5; i++) a.tone(1300 + Math.random() * 2200, t + i * 0.02, 0.2, { type: 'triangle', g: 0.07 }); a.hiss(t, 0.3, { g: 0.24, f: 4200, to: 1200 }); },
  jump: (a, t) => a.tone(240, t, 0.15, { type: 'sine', to: 520, g: 0.12 }), land: (a, t) => { a.tone(120, t, 0.09, { type: 'sine', to: 50, g: 0.2 }); a.hiss(t, 0.06, { g: 0.06, f: 700 }); },
  step: (a, t) => a.hiss(t, 0.035, { g: 0.045, f: 1500 + rand(300), q: 1.5 }),
  dash: (a, t) => a.hiss(t, 0.2, { g: 0.19, f: 700, to: 4200, q: 1.8, a: 0.02 }),
  perfect: (a, t) => { for (const [i, f] of [880, 1320, 1760].entries()) a.tone(f, t + i * 0.045, 0.34, { type: 'sine', g: 0.13, verb: 1 }); },
  quake: (a, t) => { a.tone(110, t, 0.5, { type: 'sine', to: 28, g: 0.6 }); a.hiss(t, 0.34, { g: 0.3, f: 420, to: 90, type: 'lowpass' }); },
  charge: (a, t) => { a.tone(120, t, 0.42, { type: 'sawtooth', to: 880, g: 0.12, cut: 3000 }); a.hiss(t, 0.4, { g: 0.1, f: 400, to: 5000, a: 0.3 }); },
  burst: (a, t) => { a.tone(180, t, 0.8, { type: 'sine', to: 26, g: 0.7 }); a.hiss(t, 0.7, { g: 0.4, f: 3000, to: 120, q: 0.4 }); for (const f of [523, 784, 1046]) a.tone(f, t, 0.8, { type: 'triangle', g: 0.08, verb: 1 }); },
  warn: (a, t, { boss }) => { a.tone(boss ? 330 : 520, t, 0.09, { type: 'square', g: 0.035, cut: 2200 }); a.tone(boss ? 415 : 660, t + 0.07, 0.09, { type: 'square', g: 0.035, cut: 2200 }); },
  shoot: (a, t, { kind }) => { if (kind === 'arrow') { a.hiss(t, 0.12, { g: 0.16, f: 2600, to: 900, q: 2 }); a.tone(300, t, 0.07, { to: 180, g: 0.1 }); } else if (kind === 'petal' || kind === 'hex') a.tone(1300, t, 0.24, { type: 'sine', to: 640, g: 0.1 }); else if (kind === 'orb') a.tone(260, t, 0.3, { type: 'sawtooth', to: 130, g: 0.1, cut: 1500 }); else a.tone(1500, t, 0.14, { type: 'sawtooth', to: 260, g: 0.08, cut: 4200 }); },
  zone: (a, t, { boss }) => { a.tone(130, t, 0.32, { type: 'sine', to: 36, g: boss ? 0.42 : 0.3 }); a.hiss(t, 0.28, { g: 0.2, f: 1500, to: 200 }); },
  tele: (a, t) => a.tone(320, t, 0.22, { type: 'sine', to: 1700, g: 0.13, verb: 1 }), chain: (a, t) => { for (let i = 0; i < 4; i++) a.hiss(t + i * 0.03, 0.04, { g: 0.2, f: 3000 + Math.random() * 3500, q: 3 }); },
  break: (a, t) => { a.hiss(t, 0.2, { g: 0.3, f: 1200, to: 400, q: 0.6 }); for (let i = 0; i < 3; i++) a.tone(300 + Math.random() * 400, t + i * 0.035, 0.07, { type: 'square', g: 0.05, cut: 1800 }); },
  pickup: (a, t) => { for (const [i, f] of [523, 659, 784, 1046].entries()) a.tone(f, t + i * 0.055, 0.2, { type: 'triangle', g: 0.14 }); }, weapon: (a, t) => { for (const [i, f] of [392, 523, 659, 784, 1046].entries()) a.tone(f, t + i * 0.075, 0.45, { type: 'triangle', g: 0.15, verb: 1 }); a.hiss(t, 0.5, { g: 0.07, f: 5000, to: 9000, q: 3 }); },
  fury: (a, t) => { a.tone(90, t, 0.8, { type: 'sawtooth', to: 360, g: 0.24, cut: 1900 }); a.hiss(t, 0.7, { g: 0.2, f: 500, to: 2600 }); }, furyEnd: (a, t) => a.tone(360, t, 0.5, { type: 'sawtooth', to: 90, g: 0.1, cut: 1200 }),
  swap: (a, t) => { a.tone(700, t, 0.06, { type: 'square', g: 0.06, cut: 3000 }); a.tone(1050, t + 0.05, 0.08, { type: 'square', g: 0.06, cut: 3000 }); }, ready: (a, t) => { for (const [i, f] of [784, 1175].entries()) a.tone(f, t + i * 0.08, 0.35, { type: 'sine', g: 0.12, verb: 1 }); },
  boss: (a, t) => { for (const [i, f] of [98, 92, 73].entries()) for (const q of [-8, 8]) a.tone(f, t + i * 0.42, 0.7, { type: 'sawtooth', det: q, g: 0.24, cut: 900, verb: 1 }); }, stagger: (a, t) => { a.tone(900, t, 0.6, { type: 'triangle', to: 180, g: 0.2 }); FX.shatter(a, t); },
  dead: (a, t) => { for (const [i, f] of [392, 311, 233, 155].entries()) a.tone(f, t + i * 0.16, 0.4, { type: 'triangle', g: 0.2, verb: 1 }); }, go: (a, t) => { a.tone(784, t, 0.1, { g: 0.13 }); a.tone(1046, t + 0.1, 0.2, { g: 0.13 }); },
  win: (a, t) => { for (const [i, f] of [523, 523, 523, 698, 880, 1046].entries()) for (const m of [1, 0.5]) a.tone(f * m, t + [0, 0.13, 0.26, 0.39, 0.6, 0.8][i], i > 4 ? 1.4 : 0.3, { type: 'triangle', g: 0.14, verb: 1 }); }, tick: (a, t) => a.tone(880, t, 0.04, { type: 'square', g: 0.04, cut: 3000 }), ok: (a, t) => { a.tone(660, t, 0.08, { g: 0.12 }); a.tone(990, t + 0.06, 0.16, { g: 0.12 }); },
};

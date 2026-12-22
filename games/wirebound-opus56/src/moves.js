// Timing and reach of every hero move, by weapon class. The rules use these numbers for hits and the
// motion system uses the same ones for poses, so what you see is what connects.
// wind / hit / rec: seconds. dmg: times weapon power. depth: half-width along the street.
const M = (anim, wind, hit, rec, dmg, o = {}) => ({ anim, wind, hit, rec, dmg, reach: 0, depth: 0.95, push: 3, step: 2.6, stun: 0.34, poise: 1, chain: 0.10, ...o });

export const CLASSES = {
  blade: {
    stance: 'blade', name: 'Blade',
    light: [M('slashR', 0.075, 0.11, 0.26, 1), M('slashL', 0.065, 0.11, 0.26, 1), M('over', 0.10, 0.11, 0.34, 1.7, { push: 7, stun: 0.5, poise: 2.5, knock: 1, finisher: 1 })],
    heavy: M('rise', 0.15, 0.13, 0.34, 1.6, { launch: 9.2, push: 1.2, poise: 3, heavy: 1 }),
    ender: M('spin', 0.13, 0.26, 0.34, 2.1, { around: 1, push: 7, poise: 3, knock: 1, heavy: 1, depth: 1.7, finisher: 1 }),
    air: M('over', 0.07, 0.12, 0.2, 1.2, { step: 1.5, poise: 1.5 }),
  },
  rapier: {
    stance: 'rapier', name: 'Rapier',
    light: [M('thrustR', 0.055, 0.075, 0.18, 0.72, { step: 3.4, push: 2 }), M('slashL', 0.055, 0.09, 0.18, 0.72, { push: 2 }), M('thrustR', 0.05, 0.07, 0.17, 0.72, { step: 3.2, push: 2 }), M('thrust', 0.11, 0.09, 0.30, 1.9, { step: 6.5, push: 8, knock: 1, poise: 2.5, extra: 0.5, finisher: 1 })],
    heavy: M('rise', 0.12, 0.11, 0.28, 1.25, { launch: 9.4, push: 1, poise: 2.5, heavy: 1 }),
    ender: M('thrust', 0.16, 0.12, 0.34, 2.4, { step: 12, extra: 1.2, push: 9, knock: 1, poise: 4, heavy: 1, finisher: 1 }),
    air: M('thrustR', 0.06, 0.12, 0.2, 1.1, { step: 3, poise: 1.5 }),
  },
  heavy: {
    stance: 'heavy', name: 'Hammer',
    light: [M('sweep', 0.15, 0.14, 0.32, 1.05, { depth: 1.25, push: 5, poise: 2.2, stun: 0.44 }), M('sweepB', 0.13, 0.14, 0.32, 1.1, { depth: 1.25, push: 5, poise: 2.2, stun: 0.44 }), M('slam', 0.18, 0.11, 0.44, 1.8, { push: 8, poise: 5, knock: 1, quake: 1.9, finisher: 1 })],
    heavy: M('rise', 0.20, 0.14, 0.38, 1.7, { launch: 9.8, push: 1.5, poise: 4, heavy: 1, depth: 1.15 }),
    ender: M('slam', 0.24, 0.11, 0.5, 2.3, { push: 9, poise: 8, knock: 1, quake: 3.1, heavy: 1, finisher: 1 }),
    air: M('slam', 0.09, 0.13, 0.24, 1.3, { step: 1.5, poise: 3 }),
  },
  pole: {
    stance: 'pole', name: 'Polearm',
    light: [M('thrust', 0.09, 0.09, 0.24, 0.92, { step: 2.4, push: 3.4 }), M('sweepB', 0.09, 0.12, 0.26, 0.98, { depth: 1.35, push: 3.4 }), M('sweep', 0.12, 0.13, 0.34, 1.6, { depth: 1.5, push: 7, knock: 1, poise: 2.6, finisher: 1 })],
    heavy: M('rise', 0.15, 0.13, 0.32, 1.45, { launch: 9.4, push: 1.2, poise: 3, heavy: 1 }),
    ender: M('spin', 0.14, 0.28, 0.36, 2.0, { around: 1, depth: 2.2, push: 7, knock: 1, poise: 3, heavy: 1, finisher: 1 }),
    air: M('over', 0.08, 0.12, 0.22, 1.2, { step: 1.5, poise: 1.5 }),
  },
};
export const DIVE = { dmg: 1.5, radius: 1.7, poise: 4 };

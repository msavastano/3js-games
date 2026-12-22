// Everything that differs between eras: palette, weapons, enemies, bosses and the level script.
// Plain data, no three.js.

// kinds of enemy move:  melee (default) | shots | zone | charge | summon | tele
const m = (anim, wind, hit, rec, dmg, reach, o = {}) => ({ anim, wind, hit, rec, dmg, reach, depth: 0.8, push: 4, ...o });
const W = (id, name, cls, power, len, color, o = {}) => ({ id, name, cls, power, len, color, ...o });

export const PICKUPS = {
  heart: { name: 'Heart', color: '#ff5470', text: '+30 health' }, feast: { name: 'Feast', color: '#ffb14a', text: 'Full health' },
  shield: { name: 'Shield', color: '#46b8ff', text: '+50 shield, absorbs hits' }, fury: { name: 'Fury', color: '#ff7a2f', text: '+60% damage for 12 seconds' }, life: { name: 'Extra life', color: '#7dff8a', text: '+1 life' },
};

export const ERAS = [
  {
    id: 'bloomvale', name: 'Bloomvale', when: '1247 AD', blurb: 'Goblins hold the castle road.', floor: 'flags', music: { root: 57, scale: 'dorian', bpm: 132, voice: 'lute' },
    pal: { sky0: '#071225', sky1: '#143a4a', sun: '#ffd27a', fog: '#0a1a28', floor: '#0a1620', line: '#2fbf9a', a: '#4fe0a0', b: '#ffcf6a', c: '#ff7fb0', d: '#5aa8ff' },
    weapons: [W('twig', 'Twig', 'blade', 8, 0.85, '#c79a5a'), W('iron', 'Iron Sword', 'blade', 12, 1.0, '#a8c8f0'), W('hammer', 'War Hammer', 'heavy', 16, 1.15, '#ffb45a'), W('rune', 'Runeblade', 'blade', 19, 1.2, '#5affc8', { perk: 'wave' })],
    enemies: {
      goblin: { name: 'Goblin', hp: 34, speed: 3.3, stance: 'fist', gait: 'jog', cycle: 1, scale: 0.78, score: 100, moves: [m('slashR', 0.42, 0.12, 0.5, 8, 1.25, { step: 3 }), m('over', 0.6, 0.12, 0.6, 11, 1.35, { step: 5 })] },
      knight: { name: 'Knight', hp: 85, speed: 1.9, stance: 'shield', gait: 'walk', scale: 1.06, score: 250, poise: 4, guard: 0.55, moves: [m('over', 0.62, 0.13, 0.7, 14, 1.7, { step: 2.5 }), m('bash', 0.5, 0.12, 0.7, 10, 1.3, { step: 6, knock: 1 })] },
      archer: { name: 'Archer', hp: 38, speed: 2.5, stance: 'bow', gait: 'jog', scale: 0.98, score: 180, ranged: 6.2, moves: [m('bow', 0.85, 0.1, 0.8, 0, 9, { shots: { kind: 'arrow', n: 1, speed: 12, dmg: 10 } })] },
    },
    boss: {
      id: 'thornking', name: 'The Thorn King', title: 'Lord of the briar crown', hp: 1900, speed: 2.3, stance: 'heavy', gait: 'stomp', scale: 1.62, poise: 36, moves: [
        m('sweep', 0.62, 0.16, 0.7, 17, 2.9, { depth: 1.5, step: 3, knock: 1 }), m('slam', 0.82, 0.12, 0.9, 22, 2.8, { step: 4, knock: 1, zone: { type: 'ring', at: 'front', r: 4.2, delay: 0.82, dmg: 12 } }),
        m('raise', 0.7, 0.2, 1.0, 0, 20, { min: 2.5, zone: { type: 'circle', at: 'hero', r: 1.15, delay: 0.95, dmg: 14, n: 4, gap: 0.42, fx: 'thorns' } }), m('thrust', 0.7, 0.4, 0.9, 18, 1.8, { min: 3, step: 11, knock: 1, lane: 1 }), m('roar', 0.6, 0.3, 0.8, 0, 20, { phase: 1, once: 1, summon: { type: 'goblin', n: 2 } })],
    },
    waves: [['goblin goblin', 'goblin goblin goblin'], ['goblin goblin archer', 'knight goblin'], ['archer archer goblin', 'goblin goblin goblin knight'], ['knight archer goblin', 'goblin goblin goblin', 'knight goblin archer'], ['knight knight', 'archer archer goblin goblin', 'knight knight goblin']],
  },
  {
    id: 'cogsmoke', name: 'Cogsmoke Yard', when: '1888', blurb: 'The foundry no longer needs its workers.', floor: 'bricks', music: { root: 50, scale: 'minor', bpm: 118, voice: 'organ' },
    pal: { sky0: '#140d18', sky1: '#4a2a1e', sun: '#ff9a4a', fog: '#1c1216', floor: '#171012', line: '#c07a3c', a: '#ffae55', b: '#5fd8d0', c: '#ff6a4a', d: '#e8d08a' },
    weapons: [W('spanner', 'Spanner', 'blade', 9, 0.8, '#d0a070'), W('cane', 'Sword Cane', 'rapier', 15, 1.05, '#7fe0e0'), W('piston', 'Piston Hammer', 'heavy', 18, 1.15, '#ffb050'), W('tesla', 'Tesla Lance', 'pole', 22, 1.45, '#66e0ff', { perk: 'chain' })],
    enemies: {
      clockwork: { name: 'Clockwork Soldier', hp: 48, speed: 2.5, stance: 'blade', gait: 'walk', scale: 1.0, score: 130, moves: [m('slashR', 0.48, 0.12, 0.55, 10, 1.6, { step: 3 }), m('thrust', 0.62, 0.12, 0.6, 12, 1.7, { step: 6 })] },
      brute: { name: 'Steam Brute', hp: 130, speed: 1.7, stance: 'brute', gait: 'stomp', scale: 1.28, score: 320, poise: 7, moves: [m('clawR', 0.62, 0.14, 0.75, 16, 1.7, { step: 3, knock: 1 }), m('slam', 0.85, 0.12, 0.95, 18, 1.8, { step: 2, knock: 1, zone: { type: 'ring', at: 'self', r: 2.7, delay: 0.85, dmg: 12, fx: 'steam' } })] },
      gyro: { name: 'Gyro Drone', hp: 30, speed: 3.0, fly: 1.35, body: 'gyro', stance: 'float', scale: 1, score: 160, ranged: 5.4, moves: [m('shoot', 0.8, 0.1, 0.9, 0, 8, { shots: { kind: 'bolt', n: 2, spread: 0.10, speed: 9, dmg: 8 } })] },
    },
    boss: {
      id: 'colossus', name: 'Brass Colossus', title: 'Foreman of the foundry', hp: 2300, speed: 1.9, stance: 'brute', gait: 'stomp', scale: 1.85, poise: 44, moves: [
        m('clawR', 0.6, 0.16, 0.7, 18, 2.5, { step: 4, depth: 1.4, knock: 1 }), m('slam', 0.9, 0.12, 1.0, 22, 2.5, { knock: 1, zone: { type: 'ring', at: 'self', r: 5.0, delay: 0.9, dmg: 14, fx: 'steam' } }),
        m('roar', 0.8, 0.3, 1.0, 0, 20, { min: 2, zone: { type: 'lane', at: 'hero', w: 0.8, delay: 0.95, dmg: 15, n: 3, gap: 0.35, fx: 'steam' } }), m('jab', 0.75, 0.55, 0.9, 20, 1.9, { min: 3, step: 10, knock: 1, lane: 1 }),
        m('stomp', 0.75, 0.12, 0.8, 0, 20, { phase: 1, zone: { type: 'circle', at: 'hero', r: 1.3, delay: 1.0, dmg: 15, n: 5, gap: 0.3, scatter: 2.6, fx: 'cog' } }), m('roar', 0.6, 0.3, 0.8, 0, 20, { phase: 1, once: 1, summon: { type: 'gyro', n: 2 } })],
    },
    waves: [['clockwork clockwork', 'clockwork clockwork gyro'], ['gyro gyro clockwork', 'clockwork clockwork clockwork'], ['brute clockwork', 'gyro gyro clockwork clockwork'], ['brute gyro clockwork', 'clockwork clockwork clockwork', 'brute gyro'], ['brute brute', 'clockwork clockwork gyro gyro', 'brute clockwork clockwork']],
  },
  {
    id: 'neonspire', name: 'Neon Spire', when: '2299', blurb: 'The tower thinks, and it does not like you.', floor: 'hex', music: { root: 52, scale: 'phrygian', bpm: 138, voice: 'saw' },
    pal: { sky0: '#0a0620', sky1: '#3a1052', sun: '#ff4fa8', fog: '#140a2a', floor: '#0c0a1c', line: '#7a4fff', a: '#38e0ff', b: '#ff4fb0', c: '#b6ff4a', d: '#8f7bff' },
    weapons: [W('baton', 'Shock Baton', 'blade', 10, 0.8, '#ffe066'), W('katana', 'Laser Katana', 'blade', 16, 1.15, '#ff5a8c'), W('maul', 'Gravity Maul', 'heavy', 21, 1.2, '#b07aff'), W('photon', 'Photon Blade', 'blade', 25, 1.3, '#5affff', { perk: 'wave' })],
    enemies: {
      android: { name: 'Android Trooper', hp: 58, speed: 2.6, stance: 'gun', gait: 'jog', scale: 1.0, score: 160, ranged: 5.6, moves: [m('shoot', 0.65, 0.1, 0.7, 0, 9, { shots: { kind: 'laser', n: 3, gap: 0.13, speed: 13, dmg: 6 } }), m('bash', 0.4, 0.12, 0.6, 9, 1.3, { max: 1.5, step: 3 })] },
      ninja: { name: 'Cyber Ninja', hp: 52, speed: 4.4, stance: 'rapier', gait: 'run', scale: 0.98, score: 220, evade: 0.35, moves: [m('slashR', 0.34, 0.11, 0.42, 10, 1.7, { step: 5 }), m('thrust', 0.55, 0.22, 0.6, 14, 1.7, { min: 2, step: 13, lane: 1 })] },
      mech: { name: 'Riot Mech', hp: 170, speed: 1.6, stance: 'shield', gait: 'stomp', scale: 1.26, score: 380, poise: 8, guard: 0.6, moves: [m('bash', 0.6, 0.16, 0.8, 15, 1.6, { step: 8, knock: 1 }), m('over', 0.75, 0.13, 0.8, 18, 2.0, { step: 3, knock: 1 })] },
      hover: { name: 'Hover Drone', hp: 34, speed: 3.4, fly: 1.45, body: 'hover', stance: 'float', scale: 1, score: 170, ranged: 5.8, moves: [m('shoot', 0.7, 0.1, 0.8, 0, 9, { shots: { kind: 'laser', n: 1, speed: 14, dmg: 10 } })] },
    },
    boss: {
      id: 'omega', name: 'OMEGA-9', title: 'The mind of the Spire', hp: 2900, speed: 3.0, stance: 'blade', gait: 'jog', scale: 1.55, poise: 40, moves: [
        m('slashR', 0.46, 0.13, 0.34, 16, 2.7, { step: 6, depth: 1.3, next: 1 }), m('slashL', 0.3, 0.13, 0.6, 16, 2.7, { step: 6, depth: 1.3, only: 1, knock: 1 }), m('thrust', 0.6, 0.35, 0.8, 20, 2.0, { min: 3, step: 15, knock: 1, lane: 1 }),
        m('cast', 0.7, 0.2, 0.8, 0, 20, { min: 2, shots: { kind: 'orb', n: 5, spread: 0.7, speed: 7.5, dmg: 11 } }), m('raise', 0.7, 0.2, 0.9, 0, 20, { phase: 1, zone: { type: 'lane', at: 'grid', w: 0.6, delay: 1.0, dmg: 16, n: 3, gap: 0.0, fx: 'laser' } }), m('tele', 0.35, 0.05, 0.15, 0, 20, { min: 3.5, tele: 1, next: 0 })],
    },
    waves: [['android android', 'ninja android'], ['hover hover android', 'ninja ninja'], ['mech android', 'ninja android hover hover'], ['ninja ninja android', 'mech hover hover', 'ninja ninja hover'], ['mech mech', 'ninja ninja android android', 'mech ninja hover']],
  },
  {
    id: 'glimmerwood', name: 'Glimmerwood', when: 'Once upon a time', blurb: 'The mushrooms have been listening.', floor: 'moss', music: { root: 55, scale: 'lydian', bpm: 112, voice: 'bell' },
    pal: { sky0: '#081428', sky1: '#1f2a5e', sun: '#c9b6ff', fog: '#0c1630', floor: '#0a1522', line: '#3fb59a', a: '#ff6fae', b: '#7affd0', c: '#c58aff', d: '#ffd97a' },
    weapons: [W('thistle', 'Thistle Stalk', 'blade', 11, 0.9, '#9fe07a'), W('thorn', 'Thorn Rapier', 'rapier', 20, 1.15, '#ff7ab8'), W('mallet', 'Toadstool Mallet', 'heavy', 24, 1.15, '#ff6a6a'), W('glaive', 'Moonpetal Glaive', 'pole', 28, 1.5, '#c0a8ff', { perk: 'leech' })],
    enemies: {
      sporeling: { name: 'Sporeling', hp: 44, speed: 3.0, stance: 'fist', gait: 'jog', scale: 0.72, score: 120, moves: [m('jab', 0.4, 0.12, 0.5, 9, 1.2, { step: 4 }), m('roar', 0.7, 0.2, 0.8, 0, 2.2, { zone: { type: 'circle', at: 'self', r: 1.7, delay: 0.7, dmg: 11, fx: 'spore' } })] },
      pixie: { name: 'Wisp Pixie', hp: 36, speed: 3.8, fly: 1.15, stance: 'float', scale: 0.62, score: 190, ranged: 5.2, evade: 0.3, moves: [m('cast', 0.6, 0.1, 0.8, 0, 9, { shots: { kind: 'petal', n: 3, spread: 0.32, speed: 8, dmg: 7 } })] },
      witch: { name: 'Bramble Witch', hp: 64, speed: 2.0, stance: 'staff', gait: 'walk', scale: 1.0, score: 260, ranged: 6.0, moves: [m('raise', 0.75, 0.2, 1.0, 0, 9, { zone: { type: 'circle', at: 'hero', r: 1.1, delay: 1.0, dmg: 13, n: 2, gap: 0.45, fx: 'thorns' } }), m('cast', 0.6, 0.1, 0.8, 0, 9, { shots: { kind: 'hex', n: 1, speed: 6.5, dmg: 13, home: 1.1 } })] },
      troll: { name: 'Bark Troll', hp: 200, speed: 1.6, stance: 'brute', gait: 'stomp', scale: 1.36, score: 400, poise: 9, moves: [m('clawR', 0.62, 0.15, 0.75, 17, 1.8, { step: 4, knock: 1 }), m('slam', 0.9, 0.12, 1.0, 20, 1.9, { step: 2, knock: 1, zone: { type: 'ring', at: 'self', r: 3.0, delay: 0.9, dmg: 13, fx: 'thorns' } })] },
    },
    boss: {
      id: 'mycelia', name: 'Queen Mycelia', title: 'She who grows beneath', hp: 3200, speed: 2.4, stance: 'staff', gait: 'walk', glide: 1, scale: 1.5, poise: 38, moves: [
        m('sweep', 0.55, 0.16, 0.65, 17, 2.9, { depth: 1.5, step: 5, knock: 1 }), m('raise', 0.7, 0.2, 0.9, 0, 20, { zone: { type: 'circle', at: 'hero', r: 1.25, delay: 0.95, dmg: 15, n: 6, gap: 0.28, scatter: 2.4, fx: 'spore' } }),
        m('cast', 0.6, 0.2, 0.8, 0, 20, { min: 2, shots: { kind: 'petal', n: 9, spread: 1.5, speed: 6.5, dmg: 10 } }), m('raise', 0.7, 0.2, 1.0, 0, 20, { phase: 1, zone: { type: 'ring', at: 'self', r: 6.0, delay: 0.9, dmg: 14, n: 2, gap: 0.7, fx: 'spore' } }), m('roar', 0.6, 0.3, 0.8, 0, 20, { once: 1, phase: 1, summon: { type: 'sporeling', n: 3 } }), m('tele', 0.4, 0.05, 0.2, 0, 20, { min: 4, tele: 1, next: 0 })],
    },
    waves: [['sporeling sporeling sporeling', 'pixie sporeling sporeling'], ['witch sporeling sporeling', 'pixie pixie sporeling sporeling'], ['troll pixie', 'witch sporeling sporeling pixie'], ['witch witch sporeling', 'troll sporeling sporeling', 'pixie pixie witch'], ['troll witch', 'pixie pixie sporeling sporeling', 'troll troll']],
  },
  {
    id: 'aetherpolis', name: 'Aetherpolis', when: '1931', blurb: 'The city of tomorrow, run by yesterday.', floor: 'deco', music: { root: 53, scale: 'blues', bpm: 126, voice: 'brass' },
    pal: { sky0: '#0a1224', sky1: '#4a2c3e', sun: '#ffc66a', fog: '#141a2c', floor: '#10131e', line: '#d09a48', a: '#ffc45e', b: '#4fe0d8', c: '#ff7058', d: '#9ab8ff' },
    weapons: [W('brolly', 'Brolly', 'rapier', 13, 0.95, '#9ab8ff'), W('saber', 'Deco Saber', 'blade', 22, 1.1, '#ffd070'), W('rivet', 'Rivet Hammer', 'heavy', 28, 1.2, '#ff8a5a'), W('ray', 'Ray Rapier', 'rapier', 35, 1.3, '#66fff0', { perk: 'chain' })],
    enemies: {
      sentry: { name: 'Tin Sentry', hp: 66, speed: 2.4, stance: 'pole', gait: 'walk', scale: 1.02, score: 160, moves: [m('thrust', 0.5, 0.12, 0.6, 12, 2.1, { step: 4 }), m('sweep', 0.6, 0.14, 0.65, 13, 1.9, { step: 2, depth: 1.2 })] },
      gunner: { name: 'Ray Gunner', hp: 58, speed: 2.7, stance: 'gun', gait: 'jog', scale: 0.98, score: 210, ranged: 6.0, moves: [m('shoot', 0.7, 0.1, 0.8, 0, 9, { shots: { kind: 'ring', n: 2, gap: 0.22, speed: 9.5, dmg: 9 } })] },
      bandit: { name: 'Rocket Bandit', hp: 56, speed: 3.6, stance: 'fist', gait: 'run', scale: 0.98, score: 230, evade: 0.2, moves: [m('jab', 0.6, 0.4, 0.7, 14, 1.4, { min: 2.4, step: 12, knock: 1, lane: 1 }), m('slashR', 0.4, 0.12, 0.5, 10, 1.3, { step: 4 })] },
      golem: { name: 'Deco Golem', hp: 230, speed: 1.5, stance: 'brute', gait: 'stomp', scale: 1.38, score: 420, poise: 10, moves: [m('clawR', 0.65, 0.15, 0.8, 18, 1.8, { step: 3, knock: 1 }), m('stomp', 0.9, 0.12, 0.9, 0, 6, { zone: { type: 'lane', at: 'self', w: 0.8, delay: 0.9, dmg: 16, fx: 'laser' } })] },
    },
    boss: {
      id: 'mayor', name: 'The Iron Mayor', title: 'Re-elected every year since 1899', hp: 4000, speed: 2.4, stance: 'drag', gait: 'stomp', scale: 1.7, poise: 44, moves: [
        m('slashR', 0.55, 0.15, 0.5, 18, 2.6, { step: 5, depth: 1.4, knock: 1 }), m('slam', 0.85, 0.12, 0.9, 24, 2.6, { step: 3, knock: 1, zone: { type: 'ring', at: 'front', r: 4.5, delay: 0.85, dmg: 13 } }), m('jab', 0.75, 0.5, 0.8, 21, 2.0, { min: 3, step: 13, knock: 1, lane: 1 }),
        m('raise', 0.75, 0.2, 1.0, 0, 20, { min: 1.5, zone: { type: 'circle', at: 'hero', r: 1.35, delay: 1.05, dmg: 17, n: 5, gap: 0.30, scatter: 2.8, fx: 'rocket' } }), m('cast', 0.65, 0.2, 0.8, 0, 20, { phase: 1, shots: { kind: 'ring', n: 5, spread: 0.9, speed: 8, dmg: 12 } }), m('roar', 0.6, 0.3, 0.8, 0, 20, { phase: 1, once: 1, summon: { type: 'gunner', n: 2 } })],
    },
    waves: [['sentry sentry', 'gunner sentry sentry'], ['bandit bandit', 'gunner gunner sentry'], ['golem sentry', 'bandit gunner sentry sentry'], ['bandit bandit gunner', 'golem gunner sentry', 'bandit bandit sentry'], ['golem golem', 'bandit bandit gunner sentry', 'golem gunner bandit']],
  },
  {
    id: 'starfall', name: 'Starfall Armada', when: '4012', blurb: 'One ship against the fleet that eats suns.', floor: 'deck', music: { root: 48, scale: 'harmonic', bpm: 128, voice: 'choir' },
    pal: { sky0: '#04050f', sky1: '#131a40', sun: '#ffdf9a', fog: '#080c20', floor: '#0a0e1c', line: '#4a78d8', a: '#6aa8ff', b: '#ff5a4a', c: '#ffc24a', d: '#5affc0' },
    weapons: [W('pulse', 'Pulse Baton', 'blade', 16, 0.85, '#8ac0ff'), W('plasma', 'Plasma Cutlass', 'blade', 27, 1.15, '#5affb0'), W('nova', 'Nova Hammer', 'heavy', 34, 1.2, '#ffb040'), W('starlance', 'Starlance', 'pole', 40, 1.55, '#ffe48a', { perk: 'wave' })],
    enemies: {
      legion: { name: 'Void Legionnaire', hp: 84, speed: 2.7, stance: 'gun', gait: 'jog', scale: 1.02, score: 190, ranged: 5.6, moves: [m('shoot', 0.65, 0.1, 0.7, 0, 9, { shots: { kind: 'laser', n: 3, gap: 0.14, speed: 12, dmg: 7 } }), m('bash', 0.42, 0.12, 0.6, 11, 1.4, { max: 1.6, step: 3 })] },
      acolyte: { name: 'Blade Acolyte', hp: 100, speed: 3.6, stance: 'pole', gait: 'run', scale: 1.04, score: 320, evade: 0.25, poise: 2, moves: [m('sweep', 0.45, 0.13, 0.5, 13, 2.1, { step: 5, depth: 1.2 }), m('thrust', 0.55, 0.2, 0.6, 15, 2.0, { min: 2, step: 11, lane: 1 }), m('spin', 0.6, 0.26, 0.7, 14, 2.0, { around: 1, depth: 1.8 })] },
      siege: { name: 'Siege Sentinel', hp: 270, speed: 1.5, stance: 'brute', gait: 'stomp', scale: 1.4, score: 460, poise: 11, moves: [m('clawR', 0.65, 0.15, 0.8, 18, 1.9, { step: 3, knock: 1 }), m('roar', 0.9, 0.2, 0.9, 0, 9, { min: 2, zone: { type: 'circle', at: 'hero', r: 1.3, delay: 1.0, dmg: 16, n: 3, gap: 0.3, scatter: 1.6, fx: 'rocket' } })] },
      probe: { name: 'Seeker Probe', hp: 44, speed: 3.6, fly: 1.5, body: 'probe', stance: 'float', scale: 1, score: 190, ranged: 5.6, evade: 0.2, moves: [m('shoot', 0.65, 0.1, 0.8, 0, 9, { shots: { kind: 'orb', n: 1, speed: 6.5, dmg: 12, home: 1.3 } })] },
    },
    boss: {
      id: 'vharos', name: 'Vharos', title: 'The Void Regent', hp: 4700, speed: 2.9, stance: 'heavy', gait: 'walk', glide: 0, scale: 1.6, poise: 44, moves: [
        m('sweep', 0.5, 0.15, 0.32, 18, 2.9, { step: 6, depth: 1.4, next: 1 }), m('sweepB', 0.32, 0.15, 0.6, 18, 2.9, { step: 6, depth: 1.4, only: 1, knock: 1 }), m('slam', 0.8, 0.12, 0.9, 24, 2.8, { step: 5, knock: 1, zone: { type: 'ring', at: 'front', r: 5.5, delay: 0.8, dmg: 14, fx: 'void' } }),
        m('raise', 0.7, 0.2, 0.9, 0, 20, { min: 2, zone: { type: 'circle', at: 'hero', r: 1.4, delay: 1.0, dmg: 17, n: 5, gap: 0.32, scatter: 2.2, fx: 'void' } }), m('cast', 0.6, 0.2, 0.7, 0, 20, { min: 2, shots: { kind: 'orb', n: 7, spread: 1.3, speed: 7, dmg: 12 } }),
        m('tele', 0.35, 0.05, 0.15, 0, 20, { min: 3, tele: 1, next: 0, phase: 1 }), m('raise', 0.8, 0.2, 1.0, 0, 20, { phase: 1, zone: { type: 'lane', at: 'grid', w: 0.6, delay: 1.05, dmg: 17, n: 3, gap: 0, fx: 'void' } })],
    },
    waves: [['legion legion', 'legion probe probe'], ['acolyte legion', 'probe probe legion legion'], ['siege legion', 'acolyte acolyte probe'], ['acolyte legion legion', 'siege probe probe', 'acolyte acolyte'], ['siege acolyte', 'acolyte acolyte legion legion', 'siege siege probe']],
  },
];
export const eraIndex = (id) => ERAS.findIndex((e) => e.id === id);

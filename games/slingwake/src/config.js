// Every tuning number and all the match data in one place. Units: metres-ish and seconds.

export const CFG = {
  flight: {
    thrust: 34,          // acceleration from the suit jets
    boostThrust: 74,     // while the boost is held
    cruise: 21,          // jets stop adding speed past this (momentum may still exceed it)
    boostSpeed: 38,
    maxSpeed: 68,        // hard cap, only reachable by slinging
    coastDrag: 0.10,     // nearly nothing: let go and you keep drifting
    overDrag: 0.42,      // extra drag above cruise speed
    grip: 1.9,           // how fast sideways drift is steered into the thrust direction
    brake: 1.6,
    radius: 1.0,
    bounce: 0.55,
    kickRange: 4.2,      // distance to a surface that turns a dodge into a wall kick
    kickSpeed: 36,
    dodgeSpeed: 17,
    dodgeCooldown: 1.1,
  },
  boost: { max: 100, drain: 34, regen: 17, regenDelay: 0.6, kickCost: 0, slingRefund: 26 },
  tether: {
    range: 85, reel: 17, minLen: 5, releaseGain: 1.16, releaseMin: 24, pull: 26, maxTime: 4.5,
  },
  // Rush is speed turned into power: 0 at rushMin, 1 at rushMax.
  rush: { min: 18, max: 50, ramAt: 0.5 },
  guard: { max: 100, regen: 11, regenDelay: 5.5 },
  bolt: {
    speed: 135, life: 1.15, damage: 11, rushBonus: 1.35, cooldown: 0.17, spread: 0.008,
    heatPer: 9.5, heatCool: 44, overheat: 1.25, homing: 2.6, radius: 1.75,
  },
  ram: { radius: 3.0, damage: 62, rushBonus: 70, cooldown: 1.0, selfKeep: 0.72 },
  respawn: 4.2,
  spawnShield: 2.2,
  cinder: { life: 16, magnet: 8.5, grab: 2.4, pull: 30, drag: 0.55 },
  heart: { first: 32, every: 46, warn: 5, value: 3, life: 24 },
  assist: { cone: 0.976, lockRange: 95 },
  camera: {
    fov: 70, fovRush: 30, stiffness: 11, rollFromTurn: 0.34, shake: 1,
    chase: { back: 6.6, up: 2.1, side: 0 },
    shoulder: { back: 3.9, up: 1.05, side: 1.45 },
  },
};

/** 0..1: how much of your speed counts as power. */
export function rushOf(speed) {
  const r = (speed - CFG.rush.min) / (CFG.rush.max - CFG.rush.min);
  return r < 0 ? 0 : r > 1 ? 1 : r;
}

// Builds change the silhouette and a few stats. Each crew fields one of each before repeating.
export const BUILDS = {
  captain: { label: 'Captain', scale: 1.0, guard: 1.0, thrust: 1.0, damage: 1.0, ram: 1.0 },
  scout: { label: 'Scout', scale: 0.92, guard: 0.82, thrust: 1.16, damage: 0.9, ram: 0.9 },
  anchor: { label: 'Anchor', scale: 1.12, guard: 1.35, thrust: 0.88, damage: 1.05, ram: 1.25 },
  gunner: { label: 'Gunner', scale: 1.02, guard: 1.0, thrust: 0.95, damage: 1.2, ram: 0.95 },
};

export const CREWS = {
  lanternjacks: {
    name: 'The Lanternjacks', short: 'JACKS', helm: 'aviator',
    main: 0xe8932a, second: 0x14474d, trim: 0xf0d9a8, under: 0x1d2a30, visor: 0x7fe9e0, glow: 0xffa23a, css: '#ffb04a',
    flyers: [['Odessa Quill', 'captain'], ['Pim Farrow', 'scout'], ['Bram Tolliver', 'anchor'], ['Ines Okoro', 'gunner'], ['Dov Marsh', 'scout']],
  },
  brineguard: {
    name: 'The Brineguard', short: 'BRINE', helm: 'bell',
    main: 0x2f7f8f, second: 0xb9643a, trim: 0xcfe0d2, under: 0x182326, visor: 0xb8fff0, glow: 0x35e6c8, css: '#45ecd0',
    flyers: [['Marl Dredger', 'captain'], ['Tansy Loch', 'scout'], ['Hob Keel', 'anchor']],
  },
  glasschoir: {
    name: 'The Glass Choir', short: 'CHOIR', helm: 'prism',
    main: 0xb7a9e6, second: 0x43318a, trim: 0xf3e6ff, under: 0x221b3a, visor: 0xff8df0, glow: 0xd36bff, css: '#d98bff',
    flyers: [['Vesper Aune', 'captain'], ['Lio Cantor', 'scout'], ['Sabine Rook', 'gunner'], ['Orrin Vale', 'anchor']],
  },
  sootcourt: {
    name: 'The Soot Court', short: 'SOOT', helm: 'furnace',
    main: 0x4a3f42, second: 0xa3211f, trim: 0xc9a26a, under: 0x17110f, visor: 0xff6a2a, glow: 0xff3b2a, css: '#ff5a48',
    flyers: [['Baron Slate', 'captain'], ['Cass Tinder', 'scout'], ['Magda Holt', 'anchor'], ['Ruk Ashby', 'gunner'], ['Nell Sear', 'scout']],
  },
};

export const LEVELS = [
  {
    id: 'hothouse', arena: 'Hothouse Nine', rival: 'brineguard', size: 3, target: 10, time: 210,
    place: 'A greenhouse sphere above Saturn',
    twist: 'Drifting water globes swallow bolts and refill your boost when you fly through them.',
    brief: 'First night of the season. The Brineguard are old salvage divers: slow to turn, hard to stop.',
    ai: { aim: 0.075, react: 0.7, burst: 3, rest: 1.35, ram: 0.25, sling: 0.25, speed: 0.84, damage: 0.55 },
    crew: { aim: 0.07, react: 0.6, burst: 3, rest: 1.3, ram: 0.3, sling: 0.45, speed: 0.92 },
  },
  {
    id: 'longorgan', arena: 'The Long Organ', rival: 'glasschoir', size: 4, target: 15, time: 240,
    place: 'A crystal wind tunnel inside a comet',
    twist: 'A gale runs down the middle and back along the walls. Ride it for free speed.',
    brief: 'The Glass Choir fly in time with each other and never stop moving. Match their pace.',
    ai: { aim: 0.053, react: 0.48, burst: 4, rest: 1.0, ram: 0.5, sling: 0.55, speed: 0.96, damage: 0.65 },
    crew: { aim: 0.062, react: 0.55, burst: 4, rest: 1.15, ram: 0.35, sling: 0.5, speed: 0.96 },
  },
  {
    id: 'slagcrown', arena: 'The Slag Crown', rival: 'sootcourt', size: 5, target: 20, time: 270,
    place: 'A foundry ring around a captive star',
    twist: 'The star pulls everything in. Orbit it to sling, and stay clear when it flares.',
    brief: 'The final. The Soot Court have held this ring for six years, and they ram first.',
    ai: { aim: 0.048, react: 0.42, burst: 5, rest: 0.95, ram: 0.7, sling: 0.7, speed: 1.0, damage: 0.72 },
    crew: { aim: 0.05, react: 0.45, burst: 5, rest: 0.95, ram: 0.55, sling: 0.6, speed: 1.0 },
  },
];

// Every tuning number lives here: hero, weapons, enemies, bosses, pickups, camera.
// Colors are sRGB hex strings; the renderer converts them.

export const CFG = {
  // The walkable floor is a band: x runs along the level, z is depth (negative = farther away).
  band: { zMin: -4.2, zMax: 2.4 },
  gravity: 32,
  lockHalfWidth: 7.6,          // half-width of an encounter arena; the camera pulls back until all of it is on screen
  bossLockHalfWidth: 8.6,
  maxMeleeAttackers: 2,      // how many melee enemies may attack the hero at the same moment
  depthTolerance: 0.55,      // how far apart in depth two fighters can be and still hit each other
  comboWindow: 2.2,          // seconds between hits before the combo counter resets
  hero: {
    hp: 100, lives: 3, speedX: 6.2, speedZ: 4.2, accel: 14, jumpV: 11.5,
    dashSpeed: 17, dashTime: 0.2, dashCooldown: 0.55,
    hurtTime: 0.32, invulnAfterHit: 0.75, downTime: 0.75, getupInvuln: 1.1,
    respawnInvuln: 2.4, maxShield: 50, radius: 0.45,
  },
  // Light combo (3 steps), heavy attack and air attack. Times are scaled by the weapon's speed.
  attacks: {
    light: [
      { dur: 0.30, hitAt: 0.10, dmg: 1.0, kb: 2.2, lunge: 0.5, pose: 'slashDown' },
      { dur: 0.30, hitAt: 0.10, dmg: 1.0, kb: 2.2, lunge: 0.5, pose: 'slashUp' },
      { dur: 0.46, hitAt: 0.16, dmg: 1.6, kb: 7.0, lunge: 0.8, pose: 'spin', knockdown: true },
    ],
    heavy: { dur: 0.66, hitAt: 0.34, dmg: 2.4, kb: 5.5, launch: 9.5, lunge: 0.9, pose: 'smash' },
    air: { dur: 0.36, hitAt: 0.08, dmg: 1.3, kb: 3.5, pose: 'airSpin' },
    bufferWindow: 0.18,      // a press this close to the end of an attack chains into the next
    chainWindow: 0.32,       // after an attack ends, the next light press continues the combo
  },
  pickups: {
    health: { heal: 25, label: '+25 HP', color: '#ff4f7a' },
    feast: { heal: 60, label: '+60 HP', color: '#ff2f5f' },
    shield: { shield: 50, label: 'SHIELD', color: '#4fc3ff' },
    fury: { time: 12, mult: 1.6, label: 'FURY ×1.6', color: '#ff9a2f' },
    life: { lives: 1, label: '1UP', color: '#ffe95a' },
  },
  dropChance: 0.14,          // chance a regular enemy drops a small health pickup
  camera: { fov: 34, height: 4.3, dist: 15.1, lookY: 1.35, lookZ: -0.8, lead: 1.6, minHalfWidth: 7.5 },
  fx: { bloomStrength: 0.78, bloomRadius: 0.45, bloomThreshold: 0.14, heroLine: 2.1 },
};

export const HERO_COLORS = {
  body: '#3fd4ff', limb: '#2fa8ff', hair: '#b4f6ff', eye: '#ffffff', scarf: '#ff4fd8', accent: '#8a7dff',
};

// Weapons: tier 1 is what the hero starts each era with; tiers 2-4 are found in the level.
// speed scales attack duration (lower = faster). heavy = what the heavy attack does.
export const WEAPONS = {
  twig: { name: 'Twig', era: 0, tier: 1, dmg: 6, reach: 1.35, speed: 0.9, kb: 1, heavy: 'launch', color: '#d9a066',
    blurb: 'A crooked stick. Better than fists.' },
  ironSword: { name: 'Iron Sword', era: 0, tier: 2, dmg: 10, reach: 1.75, speed: 1.0, kb: 1, heavy: 'launch', color: '#e3ecff',
    blurb: 'Honest steel. Longer reach.' },
  warHammer: { name: 'War Hammer', era: 0, tier: 3, dmg: 15, reach: 1.65, speed: 1.22, kb: 1.6, heavy: 'slam', color: '#ffb347',
    blurb: 'Heavy: ground slam shockwave.' },
  runeblade: { name: 'Runeblade', era: 0, tier: 4, dmg: 17, reach: 2.0, speed: 0.92, kb: 1.2, heavy: 'wave', color: '#b8ff4d',
    blurb: 'Heavy: hurls a rune wave.' },

  spanner: { name: 'Spanner', era: 1, tier: 1, dmg: 9, reach: 1.4, speed: 0.95, kb: 1.1, heavy: 'launch', color: '#c8c8c8',
    blurb: 'A mechanic\'s wrench. It will do.' },
  swordCane: { name: 'Sword Cane', era: 1, tier: 2, dmg: 13, reach: 1.85, speed: 0.84, kb: 0.9, heavy: 'launch', color: '#f2dca0',
    blurb: 'A gentleman\'s hidden rapier. Fast.' },
  pistonHammer: { name: 'Piston Hammer', era: 1, tier: 3, dmg: 21, reach: 1.75, speed: 1.22, kb: 1.7, heavy: 'slam', color: '#ff8a3d',
    blurb: 'Heavy: steam-driven ground slam.' },
  teslaLance: { name: 'Tesla Lance', era: 1, tier: 4, dmg: 22, reach: 2.3, speed: 0.98, kb: 1.1, heavy: 'arc', color: '#7df9ff',
    blurb: 'Heavy: chain lightning jumps between foes.' },

  shockBaton: { name: 'Shock Baton', era: 2, tier: 1, dmg: 12, reach: 1.45, speed: 0.9, kb: 1, heavy: 'launch', color: '#9aa6ff',
    blurb: 'Standard-issue stun stick.' },
  laserKatana: { name: 'Laser Katana', era: 2, tier: 2, dmg: 17, reach: 1.95, speed: 0.8, kb: 0.9, heavy: 'launch', color: '#ff4d6a',
    blurb: 'A blade of light. Very fast.' },
  gravityMaul: { name: 'Gravity Maul', era: 2, tier: 3, dmg: 26, reach: 1.8, speed: 1.18, kb: 1.8, heavy: 'slam', color: '#c46bff',
    blurb: 'Heavy: gravity well slam.' },
  photonBlade: { name: 'Photon Blade', era: 2, tier: 4, dmg: 28, reach: 2.35, speed: 0.9, kb: 1.2, heavy: 'wave', color: '#fff36b',
    blurb: 'Heavy: fires a photon crescent.' },
};

// Regular enemies. kind: melee walks up and swings; ranged keeps distance and shoots along the
// lane; flyer hovers and dives; dasher winds up and dashes through the hero's lane.
export const ENEMIES = {
  // ---- Era 1: Bloomvale (fantasy)
  goblin: { name: 'Goblin', kind: 'melee', hp: 30, speed: 3.3, dmg: 6, reach: 1.25, windup: 0.42, atkDur: 0.3,
    cooldown: 1.0, score: 100, h: 1.3, mass: 0.8, color: '#7dff4d' },
  knight: { name: 'Horned Knight', kind: 'melee', hp: 78, speed: 2.1, dmg: 11, reach: 1.65, windup: 0.58, atkDur: 0.34,
    cooldown: 1.45, armor: true, score: 250, h: 1.95, mass: 1.5, color: '#b07bff' },
  archer: { name: 'Briar Archer', kind: 'ranged', hp: 34, speed: 2.7, dmg: 8, range: [5.5, 8.5], windup: 0.75,
    cooldown: 1.9, proj: { kind: 'arrow', speed: 11, y: 1.15 }, score: 200, h: 1.7, mass: 0.9, color: '#ff6a4d' },
  // ---- Era 2: Cogsmoke Yard (steampunk)
  clockSoldier: { name: 'Clockwork Soldier', kind: 'melee', hp: 55, speed: 2.6, dmg: 10, reach: 1.9, windup: 0.5,
    atkDur: 0.3, cooldown: 1.25, lunge: 1.6, score: 200, h: 1.85, mass: 1.1, color: '#ffc94d' },
  steamBrute: { name: 'Steam Brute', kind: 'melee', hp: 150, speed: 1.6, dmg: 17, reach: 1.9, windup: 0.78, atkDur: 0.36,
    cooldown: 1.8, armor: true, slam: true, score: 400, h: 2.2, mass: 2.4, color: '#ff7a2f' },
  gyroDrone: { name: 'Gyro Drone', kind: 'flyer', hp: 28, speed: 3.2, dmg: 9, windup: 0.6, cooldown: 2.1, hover: 2.3,
    score: 150, h: 0.9, mass: 0.6, color: '#26ffd0' },
  // ---- Era 3: Neon Spire (sci-fi)
  trooper: { name: 'Android Trooper', kind: 'ranged', hp: 60, speed: 2.6, dmg: 10, range: [5, 8.5], windup: 0.6,
    cooldown: 1.55, proj: { kind: 'bolt', speed: 15, y: 1.25, burst: 2 }, score: 250, h: 1.9, mass: 1.1, color: '#ff3355' },
  ninja: { name: 'Cyber Ninja', kind: 'dasher', hp: 62, speed: 3.6, dmg: 12, windup: 0.5, cooldown: 1.7, dashSpeed: 16,
    dashDist: 7, score: 300, h: 1.8, mass: 0.9, color: '#b066ff' },
  riotMech: { name: 'Riot Mech', kind: 'melee', hp: 185, speed: 1.5, dmg: 20, reach: 2.0, windup: 0.75, atkDur: 0.36,
    cooldown: 1.7, armor: true, slam: true, score: 500, h: 2.3, mass: 2.6, color: '#ffe23d' },
  hoverDrone: { name: 'Hover Drone', kind: 'flyer', hp: 34, speed: 3.6, dmg: 10, windup: 0.55, cooldown: 1.9, hover: 2.4,
    score: 180, h: 0.9, mass: 0.6, color: '#3dffb0' },
};

// Bosses: big, with poise (take enough damage quickly and they stagger) and a weighted move list.
export const BOSSES = {
  thornKing: { name: 'The Thorn King', title: 'Tyrant of Bloomvale', hp: 760, speed: 2.4, dmg: 14, h: 4.2,
    poise: 110, reach: 3.2, color: '#ff3d7a', mass: 6,
    moves: [['combo', 3], ['leap', 2], ['charge', 2], ['summon', 1]],
    summon: [['goblin', 2]], summon2: [['knight', 1], ['goblin', 1]] },
  brassColossus: { name: 'Brass Colossus', title: 'Engine of Cogsmoke', hp: 1050, speed: 1.9, dmg: 16, h: 4.6,
    poise: 150, reach: 3.0, color: '#ffae2f', mass: 8,
    moves: [['combo', 2], ['beam', 3], ['volley', 2], ['leap', 1], ['summon', 1]],
    summon: [['gyroDrone', 2]], summon2: [['clockSoldier', 1], ['gyroDrone', 1]] },
  omega: { name: 'OMEGA-9', title: 'Mind of the Neon Spire', hp: 1350, speed: 2.7, dmg: 18, h: 4.8,
    poise: 170, reach: 3.2, color: '#ff3df0', mass: 8,
    moves: [['beam', 3], ['rain', 2], ['charge', 2], ['combo', 2], ['volley', 1], ['summon', 1]],
    summon: [['hoverDrone', 2]], summon2: [['ninja', 1], ['hoverDrone', 1]] },
};

export const SCORE = { pickup: 50, weapon: 500, levelBase: 2000, timePar: 300, perSecondUnderPar: 10, comboStep: 10 };

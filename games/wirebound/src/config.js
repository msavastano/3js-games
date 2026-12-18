// Every tuning number lives here: hero, weapons, enemies, bosses, pickups, camera.
// Colors are sRGB hex strings; the renderer converts them.

export const CFG = {
  // The walkable floor is a band: x runs along the level, z is depth (negative = farther away).
  band: { zMin: -5.4, zMax: 3.0 },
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
    // label: the toast on pickup; desc: the line under it; tag: a name floating over it on the ground
    health: { heal: 25, label: '+25 HP', desc: 'Heals 25 health', color: '#ff4f7a' },
    feast: { heal: 60, label: '+60 HP', desc: 'Heals 60 health', color: '#ff2f5f' },
    shield: { shield: 50, label: 'SHIELD', desc: 'Blocks the next 50 damage', tag: 'SHIELD', color: '#4fc3ff' },
    fury: { time: 12, mult: 1.6, label: 'FURY!', desc: 'Your hits do 60% more damage for 12 seconds', tag: 'FURY +60% DMG', color: '#ff9a2f' },
    life: { lives: 1, label: '1UP', desc: 'One extra try', tag: '1UP', color: '#ffe95a' },
  },
  dropChance: 0.14,          // chance a regular enemy drops a small health pickup
  camera: { fov: 34, height: 4.8, dist: 15.1, lookY: 1.3, lookZ: -1.2, lead: 1.6, minHalfWidth: 7.5 },
  // glow levels as [bloom strength, radius, threshold]; soft keeps line detail readable
  fx: { glow: { soft: [0.5, 0.3, 0.25], strong: [0.78, 0.45, 0.14] }, heroLine: 2.1 },
};

export const HERO_COLORS = {
  body: '#3fd4ff', limb: '#2b8fe0', hair: '#6fdcff', eye: '#ffffff', scarf: '#ff4fd8', accent: '#8a7dff',
  skin: '#d8f4ff', lid: '#ffffff', iris: '#ffe95a', pupil: '#ff9a2f', mouth: '#ff6f9a',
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
  runeblade: { name: 'Runeblade', era: 0, tier: 4, dmg: 17, reach: 2.0, speed: 0.92, kb: 1.2, heavy: 'wave', wave: 'rune', color: '#b8ff4d',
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
  photonBlade: { name: 'Photon Blade', era: 2, tier: 4, dmg: 28, reach: 2.35, speed: 0.9, kb: 1.2, heavy: 'wave', wave: 'photon', color: '#fff36b',
    blurb: 'Heavy: fires a photon crescent.' },

  thistleStick: { name: 'Thistle Stalk', era: 3, tier: 1, dmg: 14, reach: 1.4, speed: 0.9, kb: 1, heavy: 'launch', color: '#9dff6b',
    blurb: 'A prickly stalk. It stings a little.' },
  thornRapier: { name: 'Thorn Rapier', era: 3, tier: 2, dmg: 20, reach: 1.95, speed: 0.8, kb: 0.9, heavy: 'launch', color: '#ff7ad9',
    blurb: 'A rose-thorn blade. Very fast.' },
  toadstoolMallet: { name: 'Toadstool Mallet', era: 3, tier: 3, dmg: 30, reach: 1.75, speed: 1.2, kb: 1.7, heavy: 'slam', color: '#ff4f6a',
    blurb: 'Heavy: a spore-burst ground slam.' },
  moonpetalGlaive: { name: 'Moonpetal Glaive', era: 3, tier: 4, dmg: 32, reach: 2.35, speed: 0.92, kb: 1.2, heavy: 'wave', wave: 'petal', color: '#d6b8ff',
    blurb: 'Heavy: hurls a moonpetal crescent.' },

  umbrella: { name: 'Brolly', era: 4, tier: 1, dmg: 16, reach: 1.45, speed: 0.92, kb: 1, heavy: 'launch', color: '#e0e0ff',
    blurb: 'A sturdy umbrella. Proper.' },
  decoSaber: { name: 'Deco Saber', era: 4, tier: 2, dmg: 23, reach: 2.0, speed: 0.82, kb: 0.9, heavy: 'launch', color: '#ffd24d',
    blurb: 'Chrome and brass. Very fast.' },
  rivetHammer: { name: 'Rivet Hammer', era: 4, tier: 3, dmg: 34, reach: 1.8, speed: 1.2, kb: 1.8, heavy: 'slam', color: '#ff9a4d',
    blurb: 'Heavy: pneumatic ground slam.' },
  rayRapier: { name: 'Ray Rapier', era: 4, tier: 4, dmg: 36, reach: 2.3, speed: 0.95, kb: 1.1, heavy: 'arc', color: '#4dffd2',
    blurb: 'Heavy: a death-ray arc jumps between foes.' },

  pulseBaton: { name: 'Pulse Baton', era: 5, tier: 1, dmg: 18, reach: 1.5, speed: 0.9, kb: 1, heavy: 'launch', color: '#8ab4ff',
    blurb: 'Standard fleet sidearm.' },
  plasmaSaber: { name: 'Plasma Saber', era: 5, tier: 2, dmg: 26, reach: 2.05, speed: 0.78, kb: 0.9, heavy: 'launch', color: '#4dff8a',
    blurb: 'A humming blade of plasma. Very fast.' },
  novaHammer: { name: 'Nova Hammer', era: 5, tier: 3, dmg: 38, reach: 1.85, speed: 1.18, kb: 1.8, heavy: 'slam', color: '#ffb84d',
    blurb: 'Heavy: a starburst ground slam.' },
  starlance: { name: 'Starlance', era: 5, tier: 4, dmg: 40, reach: 2.45, speed: 0.9, kb: 1.2, heavy: 'wave', wave: 'nova', color: '#f4f8ff',
    blurb: 'Heavy: fires a nova crescent.' },
};

// Regular enemies. kind: melee walks up and swings; ranged keeps distance and shoots along the
// lane; flyer hovers and dives; dasher winds up and dashes through the hero's lane.
export const ENEMIES = {
  // ---- Era 1: Bloomvale (fantasy)
  goblin: { name: 'Goblin', kind: 'melee', style: 'hunch', hp: 30, speed: 3.3, dmg: 6, reach: 1.25, windup: 0.42, atkDur: 0.3,
    cooldown: 1.0, score: 100, h: 1.3, mass: 0.8, color: '#7dff4d' },
  knight: { name: 'Horned Knight', kind: 'melee', hp: 78, speed: 2.1, dmg: 11, reach: 1.65, windup: 0.58, atkDur: 0.34,
    cooldown: 1.45, armor: true, score: 250, h: 1.95, mass: 1.5, color: '#b07bff' },
  archer: { name: 'Briar Archer', kind: 'ranged', style: 'bow', hp: 34, speed: 2.7, dmg: 8, range: [5.5, 8.5], windup: 0.75,
    cooldown: 1.9, proj: { kind: 'arrow', speed: 11, y: 1.15 }, score: 200, h: 1.7, mass: 0.9, color: '#ff6a4d' },
  // ---- Era 2: Cogsmoke Yard (steampunk)
  clockSoldier: { name: 'Clockwork Soldier', kind: 'melee', atkPose: 'thrust', hp: 55, speed: 2.6, dmg: 10, reach: 1.9, windup: 0.5,
    atkDur: 0.3, cooldown: 1.25, lunge: 1.6, score: 200, h: 1.85, mass: 1.1, color: '#ffc94d' },
  steamBrute: { name: 'Steam Brute', kind: 'melee', atkPose: 'thrust', hp: 150, speed: 1.6, dmg: 17, reach: 1.9, windup: 0.78, atkDur: 0.36,
    cooldown: 1.8, armor: true, slam: true, score: 400, h: 2.2, mass: 2.4, color: '#ff7a2f' },
  gyroDrone: { name: 'Gyro Drone', kind: 'flyer', hp: 28, speed: 3.2, dmg: 9, windup: 0.6, cooldown: 2.1, hover: 2.3,
    score: 150, h: 0.9, mass: 0.6, color: '#26ffd0' },
  // ---- Era 3: Neon Spire (sci-fi)
  trooper: { name: 'Android Trooper', kind: 'ranged', hp: 60, speed: 2.6, dmg: 10, range: [5, 8.5], windup: 0.6,
    cooldown: 1.55, proj: { kind: 'bolt', speed: 15, y: 1.25, burst: 2 }, score: 250, h: 1.9, mass: 1.1, color: '#ff3355' },
  ninja: { name: 'Cyber Ninja', kind: 'dasher', hp: 62, speed: 3.6, dmg: 12, windup: 0.5, cooldown: 1.7, dashSpeed: 16,
    dashDist: 7, score: 300, h: 1.8, mass: 0.9, color: '#b066ff' },
  riotMech: { name: 'Riot Mech', kind: 'melee', atkPose: 'thrust', hp: 185, speed: 1.5, dmg: 20, reach: 2.0, windup: 0.75, atkDur: 0.36,
    cooldown: 1.7, armor: true, slam: true, score: 500, h: 2.3, mass: 2.6, color: '#ffe23d' },
  hoverDrone: { name: 'Hover Drone', kind: 'flyer', hp: 34, speed: 3.6, dmg: 10, windup: 0.55, cooldown: 1.9, hover: 2.4,
    score: 180, h: 0.9, mass: 0.6, color: '#3dffb0' },
  // ---- Era 4: Glimmerwood (fairy mushroom forest)
  sporeling: { name: 'Sporeling', kind: 'melee', style: 'hunch', hp: 72, speed: 3.4, dmg: 12, reach: 1.3, windup: 0.4, atkDur: 0.3,
    cooldown: 0.95, score: 150, h: 1.25, mass: 0.8, color: '#ff5ec4' },
  pixie: { name: 'Wisp Pixie', kind: 'flyer', hp: 44, speed: 4.0, dmg: 12, windup: 0.5, cooldown: 1.8, hover: 2.4,
    score: 200, h: 0.9, mass: 0.5, color: '#7dffea' },
  witch: { name: 'Bramble Witch', kind: 'ranged', style: 'gun', hp: 70, speed: 2.6, dmg: 13, range: [5, 8.5], windup: 0.7,
    cooldown: 1.7, proj: { kind: 'spore', speed: 10, y: 1.2 }, score: 260, h: 1.75, mass: 0.9, color: '#b56bff' },
  barkTroll: { name: 'Bark Troll', kind: 'melee', atkPose: 'thrust', hp: 240, speed: 1.5, dmg: 22, reach: 2.0, windup: 0.8, atkDur: 0.36,
    cooldown: 1.8, armor: true, slam: true, score: 500, h: 2.3, mass: 2.6, color: '#6bff7a' },
  // ---- Era 5: Aetherpolis (retro-future steampunk city)
  tinSentry: { name: 'Tin Sentry', kind: 'melee', atkPose: 'thrust', hp: 88, speed: 2.7, dmg: 15, reach: 1.7, windup: 0.5, atkDur: 0.3,
    cooldown: 1.2, lunge: 1.4, score: 260, h: 1.9, mass: 1.2, color: '#ffd24d' },
  rayGunner: { name: 'Ray Gunner', kind: 'ranged', style: 'gun', hp: 80, speed: 2.6, dmg: 14, range: [5, 8.5], windup: 0.6,
    cooldown: 1.6, proj: { kind: 'ray', speed: 13, y: 1.25, burst: 2 }, score: 280, h: 1.85, mass: 1.0, color: '#4dffd2' },
  rocketeer: { name: 'Rocket Bandit', kind: 'dasher', hp: 86, speed: 3.7, dmg: 16, windup: 0.5, cooldown: 1.7, dashSpeed: 17,
    dashDist: 7.5, score: 320, h: 1.8, mass: 0.9, color: '#ff7a3d' },
  decoGolem: { name: 'Deco Golem', kind: 'melee', atkPose: 'thrust', hp: 270, speed: 1.45, dmg: 25, reach: 2.1, windup: 0.78, atkDur: 0.36,
    cooldown: 1.75, armor: true, slam: true, score: 550, h: 2.4, mass: 2.8, color: '#c9a2ff' },
  // ---- Era 6: Starfall Armada (space opera)
  legionnaire: { name: 'Void Legionnaire', kind: 'ranged', style: 'gun', hp: 84, speed: 2.7, dmg: 12, range: [5, 9], windup: 0.6,
    cooldown: 1.6, proj: { kind: 'laser', speed: 17, y: 1.25, burst: 2 }, score: 300, h: 1.9, mass: 1.1, color: '#ff4d5e' },
  acolyte: { name: 'Blade Acolyte', kind: 'dasher', hp: 92, speed: 3.8, dmg: 15, windup: 0.45, cooldown: 1.6, dashSpeed: 18,
    dashDist: 7.5, score: 350, h: 1.85, mass: 0.95, color: '#ff3df0' },
  sentinel: { name: 'Siege Sentinel', kind: 'melee', atkPose: 'thrust', hp: 280, speed: 1.4, dmg: 23, reach: 2.1, windup: 0.75, atkDur: 0.36,
    cooldown: 1.7, armor: true, slam: true, score: 600, h: 2.5, mass: 3, color: '#9db0ff' },
  seeker: { name: 'Seeker Probe', kind: 'flyer', hp: 52, speed: 4.0, dmg: 12, windup: 0.5, cooldown: 1.8, hover: 2.5,
    score: 220, h: 0.9, mass: 0.6, color: '#ff9a3d' },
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
    volley: 'rivet', summon: [['gyroDrone', 2]], summon2: [['clockSoldier', 1], ['gyroDrone', 1]] },
  omega: { name: 'OMEGA-9', title: 'Mind of the Neon Spire', hp: 1350, speed: 2.7, dmg: 18, h: 4.8,
    poise: 170, reach: 3.2, color: '#ff3df0', mass: 8,
    moves: [['beam', 3], ['rain', 2], ['charge', 2], ['combo', 2], ['volley', 1], ['summon', 1]],
    volley: 'plasma', summon: [['hoverDrone', 2]], summon2: [['ninja', 1], ['hoverDrone', 1]] },
  mycelia: { name: 'Queen Mycelia', title: 'Toadstool Queen of Glimmerwood', hp: 1550, speed: 2.5, dmg: 18, h: 4.4,
    poise: 180, reach: 3.2, color: '#ff6ad5', mass: 7,
    moves: [['combo', 2], ['rain', 3], ['volley', 2], ['leap', 1], ['summon', 1]],
    volley: 'spore', summon: [['sporeling', 2]], summon2: [['pixie', 1], ['sporeling', 1]] },
  ironMayor: { name: 'The Iron Mayor', title: 'Machine Mayor of Aetherpolis', hp: 1750, speed: 2.2, dmg: 20, h: 4.7,
    poise: 200, reach: 3.1, color: '#ffc23d', mass: 8,
    moves: [['beam', 3], ['volley', 2], ['charge', 2], ['combo', 2], ['summon', 1]],
    volley: 'ray', summon: [['tinSentry', 2]], summon2: [['rocketeer', 1], ['rayGunner', 1]] },
  vharos: { name: 'Vharos', title: 'The Void Regent', hp: 1950, speed: 2.8, dmg: 18, h: 4.6,
    poise: 220, reach: 3.4, color: '#ff2a4d', mass: 8,
    moves: [['combo', 3], ['charge', 2], ['beam', 2], ['rain', 2], ['volley', 1], ['leap', 1], ['summon', 1]],
    volley: 'disc', summon: [['legionnaire', 2]], summon2: [['acolyte', 1], ['seeker', 1]] },
};

export const SCORE = { pickup: 50, weapon: 500, levelBase: 2000, timePar: 300, perSecondUnderPar: 10, comboStep: 10 };

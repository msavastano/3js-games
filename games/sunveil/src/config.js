// All tuning numbers live here. Distances are in world units (the star's radius is 1.5),
// angles in radians, times in seconds, energy in E (E/s for rates).

export const CFG = {
  star: {
    radius: 1.5,
    luminosity: 100, // E/s you would collect with 100% of the starlight captured
    spin: 0.09, // rad/s: the active region (dark spots, where most flares start) turns with the star
  },

  orbit: {
    minR: 2.9, // closer than this and panels melt
    maxR: 10,
    k: 1.3, // orbital speed: omega = k / r^1.5 (inner orbits go round faster)
    snap: 0.22, // clicks this close to an existing orbit join it
    minSpacing: 0.45, // orbits closer than this overlap: their panels would collide, so placement refuses
    safeSpacing: 0.95, // closer than this, a flare's knockback can shove a panel into the next orbit
  },

  panel: {
    width: 0.5, // along the orbit; a panel catches width / r radians of starlight
    baseCost: 32,
    costGrowth: 1.04, // each panel you own makes the next one dearer
    launchRef: 6, // cost x sqrt(launchRef / r): deeper in the star's gravity well costs more
    crowding: 0.8, // cost x (1 + crowding * fill^2): the last slots of an orbit cost more
    max: 420,
  },

  heat: {
    hotR: 3.65, // resting heat = eqScale * (hotR / r)^2; 1 = burnout
    eqScale: 0.6,
    rate: 0.12, // how fast heat settles back to its resting value
    flareRef: 3.5, // a flare adds strength * flareRef / r heat
    effStart: 0.45, // above this heat, panels convert light less efficiently
  },

  shield: {
    r: 2.25, // the collar sits just above the star; it blocks plasma, not light
    sockets: 12, // 30 degrees per plate
    maxPlates: 8,
    cost: 35,
    costGrowth: 1.55,
    upkeep: 0.5, // E/s per plate
    turnSpeed: 1.7, // rad/s
  },

  flare: {
    firstAt: 32,
    intervalCalm: 17,
    intervalStorm: 5.5,
    warnCalm: 3.4,
    warnStorm: 2.4,
    speed: 7, // wavefront speed, units/s
    widthMin: 0.7, // full wedge width, radians
    widthMax: 1.5,
    strengthMin: 0.35,
    strengthMax: 0.85,
    knock: 0.7, // knockback = knock * strength, outward
    regionBias: 0.75, // share of flares that start at the active region
    regionSpread: 0.45,
    rampTime: 300, // seconds until the star is at its worst
    moodPeriod: 80, // calm / stormy cycle length
  },

  stray: {
    returnSpeed: 0.13, // knocked panels drift back to their orbit at this speed
    hitBand: 0.3, // a stray this close (radially) to another orbit can hit its panels
    reboostCost: 3,
  },

  debris: {
    perCollision: 4,
    spread: 0.55,
    drift: 0.045, // debris spirals inward and burns up in the star
    life: 50,
    hitBand: 0.22,
    hitDist: 0.36,
    respawnChance: 0.3, // a debris hit can throw off one new fragment
    zapCost: 4,
    pickRadius: 0.7,
    max: 220,
  },

  economy: {
    startBank: 160,
    grace: 15, // seconds before demand starts to grow
    demandStart: 1,
    demandGrowth: 0.12, // E/s per second
    demandMax: 70,
    blackoutTime: 8, // seconds with an empty bank and falling short before the grid collapses
    blackoutRecover: 4,
  },

  goal: { capture: 0.9, hold: 4 }, // sphere power (collected / star output) >= 90% for 4 seconds

  bins: 1440, // angular resolution of the light model (0.25 degrees)
};

export const COLORS = {
  bg: 0x04050d,
  player: 0x4fb6ff, // panel tint for the human builder
  rival: 0xd46bff, // reserved for the rival builder
  hot: 0xff6a1a,
  shaded: 0x1a2140,
  ring: 0x5ee7ff,
  good: 0x7cff6b,
  warn: 0xffc14d,
  bad: 0xff4d6d,
  flare: 0xff4d6d,
  shield: 0x6ff3ff,
  debris: 0xc9b8a6,
};

// Level data: six eras. Each level is a long strip along x. Walking past a zone's x starts an
// encounter: the camera locks, waves of enemies come in from both sides, and the arena opens again
// when they are all down. The last zone is the boss.
//
// Weapons: every level starts with the era's tier-1 weapon. Better ones wait on pedestals or in
// chests; the tier-3 chest always sits on the far edge of the path, so exploring depth pays off.

export const LEVELS = [
  {
    id: 'bloomvale', name: 'Bloomvale', era: 'Age of Legends', year: '1247 AD', theme: 'fantasy', length: 214,
    startWeapon: 'twig', boss: 'thornKing',
    story: 'The Time Grid has shattered into six Shards. The first glows beyond the giant roses of Bloomvale, guarded by the Thorn King.',
    zones: [
      { x: 22, waves: [['goblin', 'goblin'], ['goblin', 'goblin']] },
      { x: 54, waves: [['goblin', 'knight'], ['goblin', 'goblin', 'goblin']] },
      { x: 86, waves: [['archer', 'goblin', 'goblin'], ['knight', 'archer']] },
      { x: 120, waves: [['knight', 'goblin', 'goblin'], ['archer', 'archer', 'goblin'], ['knight']] },
      { x: 154, waves: [['knight', 'knight', 'archer'], ['goblin', 'goblin', 'archer', 'goblin']] },
      { x: 193, boss: 'thornKing' },
    ],
    weapons: [
      { id: 'ironSword', x: 37, z: -1.1 },
      { id: 'warHammer', x: 103, z: -5.1, chest: true },
      { id: 'runeblade', x: 171, z: 2.3 },
    ],
    crates: [
      { x: 12, z: -3.4, drop: 'health' }, { x: 44, z: 1.9, drop: 'shield' }, { x: 70, z: -4.4, drop: 'health' },
      { x: 98, z: 2.2, drop: 'fury' }, { x: 136, z: -4.2, drop: 'feast' }, { x: 141, z: 2.4, drop: 'life' },
      { x: 175, z: -3.9, drop: 'health' }, { x: 179, z: -4.7, drop: 'shield' },
    ],
    crate: 'barrel', crateAlt: 'crate',
  },
  {
    id: 'cogsmoke', name: 'Cogsmoke Yard', era: 'Age of Steam', year: '1888', theme: 'steampunk', length: 226,
    startWeapon: 'spanner', boss: 'brassColossus',
    story: 'The second Shard powers a furnace in a clockwork city. Its foreman is a walking engine of brass.',
    zones: [
      { x: 22, waves: [['clockSoldier', 'clockSoldier'], ['gyroDrone', 'clockSoldier']] },
      { x: 55, waves: [['clockSoldier', 'clockSoldier', 'gyroDrone'], ['steamBrute']] },
      { x: 90, waves: [['gyroDrone', 'gyroDrone', 'clockSoldier'], ['steamBrute', 'clockSoldier']] },
      { x: 124, waves: [['steamBrute', 'clockSoldier', 'clockSoldier'], ['gyroDrone', 'gyroDrone', 'clockSoldier']] },
      { x: 160, waves: [['steamBrute', 'steamBrute'], ['clockSoldier', 'clockSoldier', 'gyroDrone', 'gyroDrone']] },
      { x: 202, boss: 'brassColossus' },
    ],
    weapons: [
      { id: 'swordCane', x: 38, z: -0.9 },
      { id: 'pistonHammer', x: 107, z: -5.1, chest: true },
      { id: 'teslaLance', x: 178, z: 2.3 },
    ],
    crates: [
      { x: 12, z: 1.9, drop: 'health' }, { x: 45, z: -4.3, drop: 'shield' }, { x: 72, z: 2.2, drop: 'health' },
      { x: 76, z: -4.5, drop: 'fury' }, { x: 140, z: 2.1, drop: 'feast' }, { x: 145, z: -4.7, drop: 'shield' },
      { x: 182, z: -4.4, drop: 'health' }, { x: 186, z: 2.2, drop: 'life' },
    ],
    crate: 'boiler', crateAlt: 'crate',
  },
  {
    id: 'neonspire', name: 'Neon Spire', era: 'Age of Circuits', year: '2299', theme: 'scifi', length: 236,
    startWeapon: 'shockBaton', boss: 'omega',
    story: 'The third Shard sits in the core of an arcology run by OMEGA-9, a mind that wants to own every timeline.',
    zones: [
      { x: 22, waves: [['trooper', 'trooper'], ['ninja']] },
      { x: 57, waves: [['trooper', 'ninja', 'hoverDrone'], ['trooper', 'trooper']] },
      { x: 93, waves: [['riotMech', 'trooper'], ['ninja', 'ninja', 'hoverDrone']] },
      { x: 130, waves: [['riotMech', 'ninja', 'trooper'], ['hoverDrone', 'hoverDrone', 'trooper', 'trooper']] },
      { x: 167, waves: [['riotMech', 'riotMech'], ['ninja', 'ninja', 'trooper', 'hoverDrone']] },
      { x: 211, boss: 'omega' },
    ],
    weapons: [
      { id: 'laserKatana', x: 40, z: -1.0 },
      { id: 'gravityMaul', x: 111, z: -5.1, chest: true },
      { id: 'photonBlade', x: 186, z: 2.3 },
    ],
    crates: [
      { x: 12, z: -3.9, drop: 'health' }, { x: 46, z: 2.1, drop: 'shield' }, { x: 75, z: -4.4, drop: 'health' },
      { x: 78, z: 2.2, drop: 'fury' }, { x: 147, z: -4.3, drop: 'feast' }, { x: 150, z: 2.3, drop: 'shield' },
      { x: 190, z: -4.2, drop: 'health' }, { x: 194, z: -4.8, drop: 'life' }, { x: 197, z: 2.2, drop: 'health' },
    ],
    crate: 'pod', crateAlt: 'supply',
  },
  {
    id: 'glimmerwood', name: 'Glimmerwood', era: 'Age of Wonder', year: 'Once upon a time', theme: 'fairy', length: 240,
    startWeapon: 'thistleStick', boss: 'mycelia',
    story: 'The fourth Shard fell into a storybook forest where the mushrooms grow taller than towers. Queen Mycelia has made it her crown.',
    zones: [
      { x: 22, waves: [['sporeling', 'sporeling'], ['pixie', 'sporeling']] },
      { x: 56, waves: [['sporeling', 'witch'], ['pixie', 'pixie', 'sporeling']] },
      { x: 92, waves: [['barkTroll', 'sporeling'], ['witch', 'pixie', 'sporeling']] },
      { x: 128, waves: [['witch', 'witch', 'sporeling'], ['barkTroll', 'pixie', 'pixie']] },
      { x: 166, waves: [['barkTroll', 'witch', 'sporeling'], ['sporeling', 'sporeling', 'pixie', 'witch'], ['barkTroll']] },
      { x: 214, boss: 'mycelia' },
    ],
    weapons: [
      { id: 'thornRapier', x: 39, z: -1.0 },
      { id: 'toadstoolMallet', x: 110, z: -5.1, chest: true },
      { id: 'moonpetalGlaive', x: 186, z: 2.3 },
    ],
    crates: [
      { x: 12, z: 2.0, drop: 'health' }, { x: 46, z: -4.4, drop: 'shield' }, { x: 74, z: 2.2, drop: 'health' },
      { x: 79, z: -4.6, drop: 'fury' }, { x: 146, z: 2.2, drop: 'feast' }, { x: 151, z: -4.5, drop: 'life' },
      { x: 192, z: -4.2, drop: 'health' }, { x: 196, z: 2.3, drop: 'shield' },
    ],
    crate: 'acorn', crateAlt: 'barrel',
  },
  {
    id: 'aetherpolis', name: 'Aetherpolis', era: 'Age of Tomorrow', year: '1931', theme: 'retro', length: 246,
    startWeapon: 'umbrella', boss: 'ironMayor',
    story: 'In a city of brass skyscrapers and rocket trains, the fifth Shard lights the Iron Mayor\'s tower. He calls it civic progress.',
    zones: [
      { x: 22, waves: [['tinSentry', 'tinSentry'], ['rayGunner']] },
      { x: 57, waves: [['tinSentry', 'rocketeer', 'rayGunner'], ['tinSentry', 'tinSentry']] },
      { x: 94, waves: [['decoGolem', 'tinSentry'], ['rocketeer', 'rocketeer', 'rayGunner']] },
      { x: 132, waves: [['rayGunner', 'rayGunner', 'tinSentry'], ['decoGolem', 'rocketeer', 'tinSentry']] },
      { x: 171, waves: [['decoGolem', 'decoGolem'], ['rocketeer', 'rayGunner', 'tinSentry', 'tinSentry'], ['rocketeer', 'rayGunner']] },
      { x: 220, boss: 'ironMayor' },
    ],
    weapons: [
      { id: 'decoSaber', x: 40, z: -0.9 },
      { id: 'rivetHammer', x: 113, z: -5.1, chest: true },
      { id: 'rayRapier', x: 191, z: 2.3 },
    ],
    crates: [
      { x: 12, z: -3.8, drop: 'health' }, { x: 47, z: 2.1, drop: 'shield' }, { x: 76, z: -4.5, drop: 'health' },
      { x: 80, z: 2.3, drop: 'fury' }, { x: 151, z: -4.3, drop: 'feast' }, { x: 155, z: 2.2, drop: 'shield' },
      { x: 197, z: -4.6, drop: 'life' }, { x: 201, z: 2.2, drop: 'health' },
    ],
    crate: 'canister', crateAlt: 'crate',
  },
  {
    id: 'starfall', name: 'Starfall Armada', era: 'Age of Stars', year: '4012', theme: 'space', length: 256,
    startWeapon: 'pulseBaton', boss: 'vharos',
    story: 'The last Shard drives the flagship of a galactic war fleet. Vharos, the Void Regent, waits on its flight deck.',
    zones: [
      { x: 22, waves: [['legionnaire', 'legionnaire'], ['acolyte']] },
      { x: 58, waves: [['legionnaire', 'seeker', 'acolyte'], ['legionnaire', 'legionnaire']] },
      { x: 96, waves: [['sentinel', 'legionnaire'], ['acolyte', 'acolyte', 'seeker']] },
      { x: 136, waves: [['sentinel', 'legionnaire'], ['seeker', 'acolyte', 'legionnaire']] },
      { x: 177, waves: [['sentinel', 'legionnaire'], ['acolyte', 'legionnaire', 'seeker'], ['sentinel', 'acolyte']] },
      { x: 229, boss: 'vharos' },
    ],
    weapons: [
      { id: 'plasmaSaber', x: 41, z: -1.0 },
      { id: 'novaHammer', x: 116, z: -5.1, chest: true },
      { id: 'starlance', x: 198, z: 2.3 },
    ],
    crates: [
      { x: 12, z: 2.1, drop: 'health' }, { x: 48, z: -4.3, drop: 'shield' }, { x: 78, z: 2.2, drop: 'health' },
      { x: 82, z: -4.6, drop: 'fury' }, { x: 156, z: 2.1, drop: 'feast' }, { x: 160, z: -4.4, drop: 'shield' },
      { x: 204, z: -4.2, drop: 'health' }, { x: 207, z: -4.9, drop: 'life' }, { x: 210, z: 2.2, drop: 'health' },
    ],
    crate: 'cargo', crateAlt: 'pod',
  },
];

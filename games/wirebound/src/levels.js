// Level data: three eras. Each level is a long strip along x. Walking past a zone's x starts an
// encounter: the camera locks, waves of enemies come in from both sides, and the arena opens again
// when they are all down. The last zone is the boss.
//
// Weapons: every level starts with the era's tier-1 weapon. Better ones wait on pedestals or in
// chests; the tier-3 chest always sits on the far edge of the path, so exploring depth pays off.

export const LEVELS = [
  {
    id: 'bloomvale', name: 'Bloomvale', era: 'Age of Legends', year: '1247 AD', theme: 'fantasy', length: 214,
    startWeapon: 'twig', boss: 'thornKing',
    story: 'The Time Grid has shattered into three Shards. The first glows beyond the giant roses of Bloomvale, guarded by the Thorn King.',
    zones: [
      { x: 22, waves: [['goblin', 'goblin'], ['goblin', 'goblin']] },
      { x: 54, waves: [['goblin', 'knight'], ['goblin', 'goblin', 'goblin']] },
      { x: 86, waves: [['archer', 'goblin', 'goblin'], ['knight', 'archer']] },
      { x: 120, waves: [['knight', 'goblin', 'goblin'], ['archer', 'archer', 'goblin'], ['knight']] },
      { x: 154, waves: [['knight', 'knight', 'archer'], ['goblin', 'goblin', 'archer', 'goblin']] },
      { x: 193, boss: 'thornKing' },
    ],
    weapons: [
      { id: 'ironSword', x: 37, z: -0.8 },
      { id: 'warHammer', x: 103, z: -3.9, chest: true },
      { id: 'runeblade', x: 171, z: 1.9 },
    ],
    crates: [
      { x: 12, z: -2.6, drop: 'health' }, { x: 44, z: 1.6, drop: 'shield' }, { x: 70, z: -3.4, drop: 'health' },
      { x: 98, z: 1.8, drop: 'fury' }, { x: 136, z: -3.2, drop: 'feast' }, { x: 141, z: 2.0, drop: 'life' },
      { x: 175, z: -3.0, drop: 'health' }, { x: 179, z: -3.6, drop: 'shield' },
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
      { id: 'swordCane', x: 38, z: -0.6 },
      { id: 'pistonHammer', x: 107, z: -3.9, chest: true },
      { id: 'teslaLance', x: 178, z: 1.9 },
    ],
    crates: [
      { x: 12, z: 1.6, drop: 'health' }, { x: 45, z: -3.3, drop: 'shield' }, { x: 72, z: 1.8, drop: 'health' },
      { x: 76, z: -3.5, drop: 'fury' }, { x: 140, z: 1.7, drop: 'feast' }, { x: 145, z: -3.6, drop: 'shield' },
      { x: 182, z: -3.4, drop: 'health' }, { x: 186, z: 1.8, drop: 'life' },
    ],
    crate: 'boiler', crateAlt: 'crate',
  },
  {
    id: 'neonspire', name: 'Neon Spire', era: 'Age of Circuits', year: '2299', theme: 'scifi', length: 236,
    startWeapon: 'shockBaton', boss: 'omega',
    story: 'The last Shard sits in the core of an arcology run by OMEGA-9, a mind that wants to own every timeline.',
    zones: [
      { x: 22, waves: [['trooper', 'trooper'], ['ninja']] },
      { x: 57, waves: [['trooper', 'ninja', 'hoverDrone'], ['trooper', 'trooper']] },
      { x: 93, waves: [['riotMech', 'trooper'], ['ninja', 'ninja', 'hoverDrone']] },
      { x: 130, waves: [['riotMech', 'ninja', 'trooper'], ['hoverDrone', 'hoverDrone', 'trooper', 'trooper']] },
      { x: 167, waves: [['riotMech', 'riotMech'], ['ninja', 'ninja', 'trooper', 'hoverDrone']] },
      { x: 211, boss: 'omega' },
    ],
    weapons: [
      { id: 'laserKatana', x: 40, z: -0.7 },
      { id: 'gravityMaul', x: 111, z: -3.9, chest: true },
      { id: 'photonBlade', x: 186, z: 1.9 },
    ],
    crates: [
      { x: 12, z: -3.0, drop: 'health' }, { x: 46, z: 1.7, drop: 'shield' }, { x: 75, z: -3.4, drop: 'health' },
      { x: 78, z: 1.8, drop: 'fury' }, { x: 147, z: -3.3, drop: 'feast' }, { x: 150, z: 1.9, drop: 'shield' },
      { x: 190, z: -3.2, drop: 'health' }, { x: 194, z: -3.7, drop: 'life' }, { x: 197, z: 1.8, drop: 'health' },
    ],
    crate: 'pod', crateAlt: 'supply',
  },
];

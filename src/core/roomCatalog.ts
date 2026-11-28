import { SlugType } from './arenaGeometry';
import { EnemyArchetype, EnemyZone } from './enemyAgent';
import { Vec2, Vec2Down, Vec2Left, Vec2Right, Vec2Up, vec2 } from './math2d';

export interface RoomWallDef {
  readonly a: Vec2;
  readonly b: Vec2;
}

export interface RoomGateDef {
  readonly a: Vec2;
  readonly b: Vec2;
}

export interface RoomSwitchDef {
  readonly position: Vec2;
  readonly requiredBanks: number;
  readonly radius?: number;
}

export interface RoomPickupDef {
  readonly position: Vec2;
  readonly slugType: SlugType;
  readonly amount: number;
}

export interface RoomBumperDef {
  readonly position: Vec2;
  readonly radius: number;
}

export interface RoomEnemyDef {
  readonly archetype: EnemyArchetype;
  readonly position: Vec2;
  readonly facing: Vec2;
  readonly maxHp: number;
  readonly radius: number;
  readonly zone: EnemyZone;
}

export interface RoomBoostStripDef {
  readonly position: Vec2;
  readonly direction: Vec2;
  readonly length: number;
  readonly bonusBanks: number;
}

export interface RoomPocketPortalDef {
  readonly entryPosition: Vec2;
  readonly exitPosition: Vec2;
  readonly exitDirection: Vec2;
  readonly radius: number;
}

export interface RoomDefinition {
  readonly roomNumber: number;
  readonly chapter: number;
  readonly chapterName: string;
  readonly name: string;
  readonly isBossRoom: boolean;
  readonly tableHalfW: number;
  readonly tableHalfH: number;
  readonly playerSpawn: Vec2;
  readonly goalPosition: Vec2;
  readonly goalRadius: number;
  readonly ammoBudget: number;
  readonly bumperInkCount: number;
  readonly scavengeCap: number;
  readonly walls: readonly RoomWallDef[];
  readonly gates: readonly RoomGateDef[];
  readonly switches: readonly RoomSwitchDef[];
  readonly pickups: readonly RoomPickupDef[];
  readonly bumpers: readonly RoomBumperDef[];
  readonly enemies: readonly RoomEnemyDef[];
  readonly boostStrips: readonly RoomBoostStripDef[];
  readonly pocketPortals: readonly RoomPocketPortalDef[];
}

function outerPerimeterWalls(halfW: number, halfH: number): RoomWallDef[] {
  return [
    { a: vec2(-halfW, -halfH), b: vec2(halfW, -halfH) },
    { a: vec2(halfW, -halfH), b: vec2(halfW, halfH) },
    { a: vec2(halfW, halfH), b: vec2(-halfW, halfH) },
    { a: vec2(-halfW, halfH), b: vec2(-halfW, -halfH) },
  ];
}

/**
 * Builds an enclosed inner arena chamber with a gap on one or more sides sealed by Energy Gates,
 * leaving a full playable outer perimeter corridor (between inner walls and outer table rails).
 */
function innerChamberWithGates(
  innerW: number,
  innerH: number,
  gateSides: Array<'north' | 'west' | 'east' | 'south'>,
  gateHalfGap = 1.5,
): { walls: RoomWallDef[]; gates: RoomGateDef[] } {
  const walls: RoomWallDef[] = [];
  const gates: RoomGateDef[] = [];

  // South wall
  if (gateSides.includes('south')) {
    walls.push({ a: vec2(-innerW, -innerH), b: vec2(-gateHalfGap, -innerH) });
    walls.push({ a: vec2(gateHalfGap, -innerH), b: vec2(innerW, -innerH) });
    gates.push({ a: vec2(-gateHalfGap, -innerH), b: vec2(gateHalfGap, -innerH) });
  } else {
    walls.push({ a: vec2(-innerW, -innerH), b: vec2(innerW, -innerH) });
  }

  // North wall
  if (gateSides.includes('north')) {
    walls.push({ a: vec2(-innerW, innerH), b: vec2(-gateHalfGap, innerH) });
    walls.push({ a: vec2(gateHalfGap, innerH), b: vec2(innerW, innerH) });
    gates.push({ a: vec2(-gateHalfGap, innerH), b: vec2(gateHalfGap, innerH) });
  } else {
    walls.push({ a: vec2(-innerW, innerH), b: vec2(innerW, innerH) });
  }

  // West wall
  if (gateSides.includes('west')) {
    walls.push({ a: vec2(-innerW, -innerH), b: vec2(-innerW, -gateHalfGap) });
    walls.push({ a: vec2(-innerW, gateHalfGap), b: vec2(-innerW, innerH) });
    gates.push({ a: vec2(-innerW, -gateHalfGap), b: vec2(-innerW, gateHalfGap) });
  } else {
    walls.push({ a: vec2(-innerW, -innerH), b: vec2(-innerW, innerH) });
  }

  // East wall
  if (gateSides.includes('east')) {
    walls.push({ a: vec2(innerW, -innerH), b: vec2(innerW, -gateHalfGap) });
    walls.push({ a: vec2(innerW, gateHalfGap), b: vec2(innerW, innerH) });
    gates.push({ a: vec2(innerW, -gateHalfGap), b: vec2(innerW, gateHalfGap) });
  } else {
    walls.push({ a: vec2(innerW, -innerH), b: vec2(innerW, innerH) });
  }

  return { walls, gates };
}

function bumper(x: number, y: number, radius = 0.5): RoomBumperDef {
  return { position: vec2(x, y), radius };
}

function enemy(
  archetype: EnemyArchetype,
  x: number,
  y: number,
  maxHp = 3,
  zone: EnemyZone = 'inner',
  radius = 0.44,
  facing: Vec2 = Vec2Down,
): RoomEnemyDef {
  return { archetype, position: vec2(x, y), facing, maxHp, radius, zone };
}

function pickup(x: number, y: number, slugType: SlugType, amount = 2): RoomPickupDef {
  return { position: vec2(x, y), slugType, amount };
}

function buildRooms(): readonly RoomDefinition[] {
  const rooms: RoomDefinition[] = [];

  // --- CHAPTER 1: THE BILLIARD HALL (Rooms 1-4) ---
  {
    const inner = innerChamberWithGates(5.5, 5.5, ['west', 'east']);
    rooms.push({
      roomNumber: 1,
      chapter: 1,
      chapterName: 'The Billiard Hall',
      name: 'Opening Break',
      isBossRoom: false,
      tableHalfW: 10,
      tableHalfH: 11,
      playerSpawn: vec2(0, -3.8),
      goalPosition: vec2(0, 8.6),
      goalRadius: 1.15,
      ammoBudget: 12,
      bumperInkCount: 4,
      scavengeCap: 3,
      walls: [...outerPerimeterWalls(10, 11), ...inner.walls],
      gates: inner.gates,
      switches: [{ position: vec2(0, 3.8), requiredBanks: 1 }],
      pickups: [
        pickup(-7.8, 1.5, SlugType.StandardLead, 2),
        pickup(7.8, 1.5, SlugType.BumperInk, 2),
      ],
      bumpers: [
        bumper(0, 0),
        bumper(-7.8, -3.5),
        bumper(7.8, -3.5),
        bumper(-7.8, 6.2),
        bumper(7.8, 6.2),
      ],
      enemies: [
        enemy(EnemyArchetype.Grunt, -2.6, 2.8, 2, 'inner'),
        enemy(EnemyArchetype.Grunt, 2.6, 2.8, 2, 'inner'),
        enemy(EnemyArchetype.Grunt, 7.8, 4.8, 2, 'outer'),
      ],
      boostStrips: [{ position: vec2(-7.8, -0.5), direction: Vec2Up, length: 2.4, bonusBanks: 1 }],
      pocketPortals: [],
    });
  }

  {
    const inner = innerChamberWithGates(5.5, 5.5, ['west']);
    rooms.push({
      roomNumber: 2,
      chapter: 1,
      chapterName: 'The Billiard Hall',
      name: 'Side Rail Breakout',
      isBossRoom: false,
      tableHalfW: 10,
      tableHalfH: 11,
      playerSpawn: vec2(0, -4.0),
      goalPosition: vec2(7.8, 8.2),
      goalRadius: 1.15,
      ammoBudget: 12,
      bumperInkCount: 4,
      scavengeCap: 3,
      walls: [
        ...outerPerimeterWalls(10, 11),
        ...inner.walls,
        { a: vec2(-2.2, 0.4), b: vec2(2.2, 0.4) },
        { a: vec2(-10, 4.5), b: vec2(-7.6, 4.5) },
      ],
      gates: inner.gates,
      switches: [{ position: vec2(0, 4.0), requiredBanks: 1 }],
      pickups: [
        pickup(-7.8, 0, SlugType.BumperInk, 2),
        pickup(0, 8.4, SlugType.StandardLead, 2),
      ],
      bumpers: [
        bumper(-3.4, 1.6),
        bumper(3.4, 1.6),
        bumper(-7.6, 8.2),
        bumper(3.5, 8.2),
      ],
      enemies: [
        enemy(EnemyArchetype.Grunt, -2.0, 2.9, 2, 'inner'),
        enemy(EnemyArchetype.Grunt, 2.0, 2.9, 2, 'inner'),
        enemy(EnemyArchetype.Grunt, -7.8, 7.2, 2, 'outer'),
        enemy(EnemyArchetype.FrontShieldKnight, 3.2, 8.4, 4, 'outer', 0.48, Vec2Left),
      ],
      boostStrips: [{ position: vec2(-3.5, 8.4), direction: Vec2Right, length: 2.5, bonusBanks: 1 }],
      pocketPortals: [],
    });
  }

  {
    const inner = innerChamberWithGates(5.5, 6.0, ['north']);
    rooms.push({
      roomNumber: 3,
      chapter: 1,
      chapterName: 'The Billiard Hall',
      name: 'Shield Alley Vault',
      isBossRoom: false,
      tableHalfW: 10,
      tableHalfH: 11.5,
      playerSpawn: vec2(0, -4.4),
      goalPosition: vec2(0, -8.8),
      goalRadius: 1.15,
      ammoBudget: 12,
      bumperInkCount: 4,
      scavengeCap: 3,
      walls: [
        ...outerPerimeterWalls(10, 11.5),
        ...inner.walls,
        { a: vec2(-3.2, -1.2), b: vec2(-1.2, 1.0) },
        { a: vec2(3.2, -1.2), b: vec2(1.2, 1.0) },
      ],
      gates: inner.gates,
      switches: [
        { position: vec2(-3.5, 4.2), requiredBanks: 1 },
        { position: vec2(3.5, 4.2), requiredBanks: 1 },
      ],
      pickups: [
        pickup(-7.8, 2, SlugType.StandardLead, 2),
        pickup(7.8, 2, SlugType.BumperInk, 2),
      ],
      bumpers: [
        bumper(0, 4.4),
        bumper(-7.8, 8.5),
        bumper(7.8, 8.5),
        bumper(-7.8, -5.5),
        bumper(7.8, -5.5),
      ],
      enemies: [
        enemy(EnemyArchetype.FrontShieldKnight, 0, 2.1, 5, 'inner'),
        enemy(EnemyArchetype.Grunt, -2.6, 3.1, 3, 'inner'),
        enemy(EnemyArchetype.Grunt, 2.6, 3.1, 3, 'inner'),
        enemy(EnemyArchetype.FrontShieldKnight, -7.8, -1.5, 5, 'outer'),
        enemy(EnemyArchetype.Grunt, 7.8, -1.5, 3, 'outer'),
      ],
      boostStrips: [],
      pocketPortals: [],
    });
  }

  {
    const inner = innerChamberWithGates(6.0, 6.0, ['west', 'east']);
    rooms.push({
      roomNumber: 4,
      chapter: 1,
      chapterName: 'The Billiard Hall',
      name: 'Split Cushion Citadel',
      isBossRoom: false,
      tableHalfW: 10.5,
      tableHalfH: 11.5,
      playerSpawn: vec2(0, -4.5),
      goalPosition: vec2(0, 9.0),
      goalRadius: 1.15,
      ammoBudget: 12,
      bumperInkCount: 4,
      scavengeCap: 4,
      walls: [
        ...outerPerimeterWalls(10.5, 11.5),
        ...inner.walls,
        { a: vec2(0, -2.0), b: vec2(0, 2.2) },
      ],
      gates: inner.gates,
      switches: [
        { position: vec2(-3.2, 4.2), requiredBanks: 1 },
        { position: vec2(3.2, 4.2), requiredBanks: 1 },
      ],
      pickups: [
        pickup(-8.2, -3, SlugType.StandardLead, 2),
        pickup(8.2, -3, SlugType.BumperInk, 2),
      ],
      bumpers: [
        bumper(-2.8, 0),
        bumper(2.8, 0),
        bumper(-8.2, 5.5),
        bumper(8.2, 5.5),
      ],
      enemies: [
        enemy(EnemyArchetype.FrontShieldKnight, -2.8, 2.8, 6, 'inner'),
        enemy(EnemyArchetype.FrontShieldKnight, 2.8, 2.8, 6, 'inner'),
        enemy(EnemyArchetype.Grunt, 0, 4.4, 3, 'inner'),
        enemy(EnemyArchetype.Demolisher, -8.2, 3.5, 6, 'outer'),
        enemy(EnemyArchetype.Demolisher, 8.2, 3.5, 6, 'outer'),
        enemy(EnemyArchetype.Grunt, 0, 7.6, 3, 'outer'),
      ],
      boostStrips: [
        { position: vec2(-8.2, 0.5), direction: Vec2Up, length: 2.4, bonusBanks: 1 },
        { position: vec2(8.2, 0.5), direction: Vec2Up, length: 2.4, bonusBanks: 1 },
      ],
      pocketPortals: [],
    });
  }

  // --- CHAPTER 2: THE IRON FOUNDRY (Rooms 5-8) ---
  {
    const inner = innerChamberWithGates(6.0, 6.0, ['west', 'east']);
    rooms.push({
      roomNumber: 5,
      chapter: 2,
      chapterName: 'The Iron Foundry',
      name: 'Slug Eater Foundry',
      isBossRoom: false,
      tableHalfW: 10.5,
      tableHalfH: 11.5,
      playerSpawn: vec2(0, -4.5),
      goalPosition: vec2(0, 9.0),
      goalRadius: 1.15,
      ammoBudget: 13,
      bumperInkCount: 4,
      scavengeCap: 4,
      walls: [
        ...outerPerimeterWalls(10.5, 11.5),
        ...inner.walls,
        { a: vec2(-3.8, 0), b: vec2(-1.4, 0) },
        { a: vec2(1.4, 0), b: vec2(3.8, 0) },
      ],
      gates: inner.gates,
      switches: [{ position: vec2(0, 4.5), requiredBanks: 2 }],
      pickups: [
        pickup(-8.2, 0, SlugType.StandardLead, 2),
        pickup(8.2, 0, SlugType.BumperInk, 2),
      ],
      bumpers: [bumper(0, 2.0), bumper(-8.2, 6.0), bumper(8.2, 6.0)],
      enemies: [
        enemy(EnemyArchetype.Demolisher, 0, 3.2, 6, 'inner'),
        enemy(EnemyArchetype.Grunt, -2.8, 3.8, 3, 'inner'),
        enemy(EnemyArchetype.Grunt, 2.8, 3.8, 3, 'inner'),
        enemy(EnemyArchetype.Demolisher, -8.2, 4.8, 6, 'outer'),
        enemy(EnemyArchetype.Demolisher, 8.2, 4.8, 6, 'outer'),
        enemy(EnemyArchetype.FrontShieldKnight, 0, 7.8, 6, 'outer'),
      ],
      boostStrips: [{ position: vec2(0, -2.2), direction: Vec2Up, length: 2.2, bonusBanks: 1 }],
      pocketPortals: [],
    });
  }

  {
    const inner = innerChamberWithGates(6.0, 6.0, ['east']);
    rooms.push({
      roomNumber: 6,
      chapter: 2,
      chapterName: 'The Iron Foundry',
      name: 'Diagonal Ricochet Ring',
      isBossRoom: false,
      tableHalfW: 10.5,
      tableHalfH: 11.5,
      playerSpawn: vec2(-1.5, -4.5),
      goalPosition: vec2(-8.2, 8.8),
      goalRadius: 1.15,
      ammoBudget: 13,
      bumperInkCount: 5,
      scavengeCap: 4,
      walls: [
        ...outerPerimeterWalls(10.5, 11.5),
        ...inner.walls,
        { a: vec2(-2.2, -1.2), b: vec2(2.4, 2.2) },
        { a: vec2(7.4, 5.5), b: vec2(10.5, 3.5) },
      ],
      gates: inner.gates,
      switches: [
        { position: vec2(-3.8, 4.2), requiredBanks: 2 },
        { position: vec2(3.8, -3.5), requiredBanks: 2 },
      ],
      pickups: [
        pickup(8.2, -2, SlugType.StandardLead, 2),
        pickup(0, 8.8, SlugType.BumperInk, 2),
      ],
      bumpers: [
        bumper(-3.8, 2.0),
        bumper(3.8, -1.2),
        bumper(8.2, 8.5),
        bumper(-4.0, 8.8),
      ],
      enemies: [
        enemy(EnemyArchetype.Demolisher, -2.2, 3.5, 6, 'inner'),
        enemy(EnemyArchetype.FrontShieldKnight, 2.2, 3.2, 6, 'inner'),
        enemy(EnemyArchetype.Grunt, 0, 4.5, 3, 'inner'),
        enemy(EnemyArchetype.FrontShieldKnight, 8.2, 6.5, 6, 'outer'),
        enemy(EnemyArchetype.Demolisher, -3.0, 8.8, 6, 'outer'),
        enemy(EnemyArchetype.Grunt, -8.2, 5.5, 3, 'outer'),
      ],
      boostStrips: [{ position: vec2(8.2, 1.5), direction: Vec2Up, length: 2.4, bonusBanks: 1 }],
      pocketPortals: [],
    });
  }

  {
    const inner = innerChamberWithGates(6.0, 6.0, ['west', 'east']);
    rooms.push({
      roomNumber: 7,
      chapter: 2,
      chapterName: 'The Iron Foundry',
      name: 'Pinball Foundry',
      isBossRoom: false,
      tableHalfW: 11,
      tableHalfH: 12,
      playerSpawn: vec2(0, -4.5),
      goalPosition: vec2(0, 9.5),
      goalRadius: 1.2,
      ammoBudget: 14,
      bumperInkCount: 5,
      scavengeCap: 4,
      walls: [
        ...outerPerimeterWalls(11, 12),
        ...inner.walls,
        { a: vec2(-3.2, 2.2), b: vec2(-3.2, -1.2) },
        { a: vec2(3.2, 2.2), b: vec2(3.2, -1.2) },
      ],
      gates: inner.gates,
      switches: [
        { position: vec2(-4.4, 4.4), requiredBanks: 2 },
        { position: vec2(4.4, 4.4), requiredBanks: 2 },
      ],
      pickups: [
        pickup(-8.5, 0, SlugType.BumperInk, 2),
        pickup(8.5, 0, SlugType.StandardLead, 2),
      ],
      bumpers: [
        bumper(0, 0.5),
        bumper(-1.6, 3.2),
        bumper(1.6, 3.2),
        bumper(-8.5, 6.5),
        bumper(8.5, 6.5),
      ],
      enemies: [
        enemy(EnemyArchetype.Demolisher, -1.8, 4.2, 6, 'inner'),
        enemy(EnemyArchetype.Demolisher, 1.8, 4.2, 6, 'inner'),
        enemy(EnemyArchetype.Grunt, 0, 5.0, 3, 'inner'),
        enemy(EnemyArchetype.FrontShieldKnight, -8.5, 4.5, 9, 'outer'),
        enemy(EnemyArchetype.FrontShieldKnight, 8.5, 4.5, 9, 'outer'),
        enemy(EnemyArchetype.Demolisher, 0, 8.2, 6, 'outer'),
      ],
      boostStrips: [
        { position: vec2(0, -2.0), direction: Vec2Up, length: 2.4, bonusBanks: 1 },
        { position: vec2(-8.5, 2.5), direction: Vec2Up, length: 2.4, bonusBanks: 1 },
      ],
      pocketPortals: [
        {
          entryPosition: vec2(-4.5, -4.2),
          exitPosition: vec2(4.5, 2.5),
          exitDirection: vec2(-1, 0.4),
          radius: 0.55,
        },
      ],
    });
  }

  {
    const inner = innerChamberWithGates(6.0, 6.2, ['north']);
    rooms.push({
      roomNumber: 8,
      chapter: 2,
      chapterName: 'The Iron Foundry',
      name: 'Chevron Bastion',
      isBossRoom: false,
      tableHalfW: 11,
      tableHalfH: 12,
      playerSpawn: vec2(0, -4.8),
      goalPosition: vec2(0, -9.4),
      goalRadius: 1.2,
      ammoBudget: 14,
      bumperInkCount: 5,
      scavengeCap: 4,
      walls: [
        ...outerPerimeterWalls(11, 12),
        ...inner.walls,
        { a: vec2(-2.6, 0), b: vec2(0, 2.2) },
        { a: vec2(2.6, 0), b: vec2(0, 2.2) },
      ],
      gates: inner.gates,
      switches: [
        { position: vec2(-4.2, 4.4), requiredBanks: 2 },
        { position: vec2(4.2, 4.4), requiredBanks: 2 },
      ],
      pickups: [
        pickup(-8.5, 8.5, SlugType.StandardLead, 2),
        pickup(8.5, 8.5, SlugType.BumperInk, 2),
        pickup(-8.5, -5.5, SlugType.StandardLead, 2),
      ],
      bumpers: [
        bumper(-4.0, 1.8),
        bumper(4.0, 1.8),
        bumper(0, 4.5),
        bumper(-8.5, 0),
        bumper(8.5, 0),
      ],
      enemies: [
        enemy(EnemyArchetype.FrontShieldKnight, 0, 3.2, 9, 'inner'),
        enemy(EnemyArchetype.Demolisher, -3.0, 4.2, 6, 'inner'),
        enemy(EnemyArchetype.Demolisher, 3.0, 4.2, 6, 'inner'),
        enemy(EnemyArchetype.Demolisher, -8.5, 4.0, 9, 'outer'),
        enemy(EnemyArchetype.Demolisher, 8.5, 4.0, 9, 'outer'),
        enemy(EnemyArchetype.FrontShieldKnight, -4.0, -9.2, 9, 'outer'),
        enemy(EnemyArchetype.FrontShieldKnight, 4.0, -9.2, 9, 'outer'),
      ],
      boostStrips: [
        { position: vec2(-8.5, -2.5), direction: Vec2Down, length: 2.5, bonusBanks: 1 },
        { position: vec2(8.5, -2.5), direction: Vec2Down, length: 2.5, bonusBanks: 1 },
      ],
      pocketPortals: [],
    });
  }

  // --- CHAPTER 3: THE CROWN VAULT (Rooms 9-12) ---
  {
    const inner = innerChamberWithGates(6.2, 6.2, ['west', 'east']);
    rooms.push({
      roomNumber: 9,
      chapter: 3,
      chapterName: 'The Crown Vault',
      name: 'Vault Antechamber',
      isBossRoom: false,
      tableHalfW: 11,
      tableHalfH: 12,
      playerSpawn: vec2(0, -4.8),
      goalPosition: vec2(0, 9.6),
      goalRadius: 1.2,
      ammoBudget: 14,
      bumperInkCount: 5,
      scavengeCap: 4,
      walls: [
        ...outerPerimeterWalls(11, 12),
        ...inner.walls,
        { a: vec2(-4.2, -1.0), b: vec2(-1.6, -1.0) },
        { a: vec2(1.6, 1.6), b: vec2(4.2, 1.6) },
      ],
      gates: inner.gates,
      switches: [
        { position: vec2(-4.2, 4.6), requiredBanks: 3 },
        { position: vec2(4.2, 4.6), requiredBanks: 3 },
      ],
      pickups: [
        pickup(-8.6, 0, SlugType.BumperInk, 2),
        pickup(8.6, 0, SlugType.StandardLead, 2),
      ],
      bumpers: [
        bumper(0, 0),
        bumper(-3.0, 3.0),
        bumper(3.0, 3.0),
        bumper(-8.6, 6.5),
        bumper(8.6, 6.5),
      ],
      enemies: [
        enemy(EnemyArchetype.FrontShieldKnight, -2.2, 4.2, 9, 'inner'),
        enemy(EnemyArchetype.FrontShieldKnight, 2.2, 4.2, 9, 'inner'),
        enemy(EnemyArchetype.Grunt, -1.2, 5.2, 3, 'inner'),
        enemy(EnemyArchetype.Grunt, 1.2, 5.2, 3, 'inner'),
        enemy(EnemyArchetype.Demolisher, -8.6, 4.2, 9, 'outer'),
        enemy(EnemyArchetype.Demolisher, 8.6, 4.2, 9, 'outer'),
        enemy(EnemyArchetype.FrontShieldKnight, 0, 8.4, 9, 'outer'),
      ],
      boostStrips: [{ position: vec2(0, -2.6), direction: Vec2Up, length: 2.2, bonusBanks: 1 }],
      pocketPortals: [],
    });
  }

  {
    const inner = innerChamberWithGates(6.2, 6.2, ['west', 'east']);
    rooms.push({
      roomNumber: 10,
      chapter: 3,
      chapterName: 'The Crown Vault',
      name: 'Twin Corridors',
      isBossRoom: false,
      tableHalfW: 11,
      tableHalfH: 12,
      playerSpawn: vec2(0, -4.8),
      goalPosition: vec2(0, 9.6),
      goalRadius: 1.2,
      ammoBudget: 15,
      bumperInkCount: 6,
      scavengeCap: 4,
      walls: [
        ...outerPerimeterWalls(11, 12),
        ...inner.walls,
        { a: vec2(-2.2, -2.2), b: vec2(-2.2, 2.4) },
        { a: vec2(2.2, -2.2), b: vec2(2.2, 2.4) },
      ],
      gates: inner.gates,
      switches: [
        { position: vec2(-4.4, 4.6), requiredBanks: 3 },
        { position: vec2(4.4, 4.6), requiredBanks: 3 },
      ],
      pickups: [
        pickup(-8.6, -2.5, SlugType.StandardLead, 2),
        pickup(8.6, -2.5, SlugType.BumperInk, 2),
      ],
      bumpers: [
        bumper(0, 2.5),
        bumper(-4.2, 0),
        bumper(4.2, 0),
        bumper(-8.6, 7.0),
        bumper(8.6, 7.0),
      ],
      enemies: [
        enemy(EnemyArchetype.Demolisher, 0, 4.5, 9, 'inner'),
        enemy(EnemyArchetype.FrontShieldKnight, -4.2, 3.6, 9, 'inner'),
        enemy(EnemyArchetype.FrontShieldKnight, 4.2, 3.6, 9, 'inner'),
        enemy(EnemyArchetype.Demolisher, -8.6, 4.5, 9, 'outer'),
        enemy(EnemyArchetype.Demolisher, 8.6, 4.5, 9, 'outer'),
        enemy(EnemyArchetype.FrontShieldKnight, -3.0, 9.2, 9, 'outer'),
        enemy(EnemyArchetype.FrontShieldKnight, 3.0, 9.2, 9, 'outer'),
      ],
      boostStrips: [
        { position: vec2(-4.2, -1.6), direction: Vec2Up, length: 2.0, bonusBanks: 1 },
        { position: vec2(4.2, -1.6), direction: Vec2Up, length: 2.0, bonusBanks: 1 },
      ],
      pocketPortals: [
        {
          entryPosition: vec2(-8.6, 1.5),
          exitPosition: vec2(8.6, 8.6),
          exitDirection: Vec2Left,
          radius: 0.55,
        },
      ],
    });
  }

  {
    const inner = innerChamberWithGates(6.5, 6.5, ['west', 'east']);
    rooms.push({
      roomNumber: 11,
      chapter: 3,
      chapterName: 'The Crown Vault',
      name: 'The Great Divider',
      isBossRoom: false,
      tableHalfW: 11.5,
      tableHalfH: 12.5,
      playerSpawn: vec2(0, -5.0),
      goalPosition: vec2(0, 10.0),
      goalRadius: 1.2,
      ammoBudget: 15,
      bumperInkCount: 6,
      scavengeCap: 4,
      walls: [
        ...outerPerimeterWalls(11.5, 12.5),
        ...inner.walls,
        { a: vec2(-3.2, 0), b: vec2(3.2, 0) },
      ],
      gates: inner.gates,
      switches: [
        { position: vec2(-4.6, 4.8), requiredBanks: 3 },
        { position: vec2(4.6, 4.8), requiredBanks: 3 },
      ],
      pickups: [
        pickup(-9.0, 0, SlugType.StandardLead, 2),
        pickup(9.0, 0, SlugType.BumperInk, 2),
        pickup(0, -9.2, SlugType.BumperInk, 2),
      ],
      bumpers: [
        bumper(-5.0, 0),
        bumper(5.0, 0),
        bumper(-2.2, 3.5),
        bumper(2.2, 3.5),
        bumper(-9.0, 7.5),
        bumper(9.0, 7.5),
      ],
      enemies: [
        enemy(EnemyArchetype.Demolisher, -2.5, 4.8, 9, 'inner'),
        enemy(EnemyArchetype.Demolisher, 2.5, 4.8, 9, 'inner'),
        enemy(EnemyArchetype.FrontShieldKnight, 0, 3.8, 9, 'inner'),
        enemy(EnemyArchetype.Grunt, 0, 5.6, 3, 'inner'),
        enemy(EnemyArchetype.Demolisher, -9.0, 5.0, 9, 'outer'),
        enemy(EnemyArchetype.Demolisher, 9.0, 5.0, 9, 'outer'),
        enemy(EnemyArchetype.FrontShieldKnight, 0, 8.6, 12, 'outer'),
      ],
      boostStrips: [
        { position: vec2(-9.0, 2.5), direction: Vec2Up, length: 2.4, bonusBanks: 1 },
        { position: vec2(9.0, 2.5), direction: Vec2Up, length: 2.4, bonusBanks: 1 },
      ],
      pocketPortals: [],
    });
  }

  {
    const inner = innerChamberWithGates(6.5, 6.5, ['west', 'east', 'north']);
    rooms.push({
      roomNumber: 12,
      chapter: 3,
      chapterName: 'The Crown Vault',
      name: 'Royal Guard Gauntlet',
      isBossRoom: false,
      tableHalfW: 11.5,
      tableHalfH: 12.5,
      playerSpawn: vec2(0, -5.0),
      goalPosition: vec2(0, 10.2),
      goalRadius: 1.2,
      ammoBudget: 16,
      bumperInkCount: 6,
      scavengeCap: 5,
      walls: [
        ...outerPerimeterWalls(11.5, 12.5),
        ...inner.walls,
        { a: vec2(-3.8, -1.6), b: vec2(-1.6, 0.6) },
        { a: vec2(3.8, -1.6), b: vec2(1.6, 0.6) },
        { a: vec2(-1.6, 3.0), b: vec2(1.6, 3.0) },
      ],
      gates: inner.gates,
      switches: [
        { position: vec2(-4.8, 4.8), requiredBanks: 3 },
        { position: vec2(0, 5.2), requiredBanks: 3 },
        { position: vec2(4.8, 4.8), requiredBanks: 3 },
      ],
      pickups: [
        pickup(-9.0, 2, SlugType.StandardLead, 2),
        pickup(9.0, 2, SlugType.BumperInk, 2),
      ],
      bumpers: [
        bumper(0, 0.5),
        bumper(-4.4, 3.0),
        bumper(4.4, 3.0),
        bumper(-9.0, 7.5),
        bumper(9.0, 7.5),
      ],
      enemies: [
        enemy(EnemyArchetype.FrontShieldKnight, -2.5, 4.5, 9, 'inner'),
        enemy(EnemyArchetype.FrontShieldKnight, 2.5, 4.5, 9, 'inner'),
        enemy(EnemyArchetype.Demolisher, 0, 4.0, 9, 'inner'),
        enemy(EnemyArchetype.Grunt, -4.2, 5.2, 3, 'inner'),
        enemy(EnemyArchetype.Grunt, 4.2, 5.2, 3, 'inner'),
        enemy(EnemyArchetype.Demolisher, -9.0, 6.0, 9, 'outer'),
        enemy(EnemyArchetype.Demolisher, 9.0, 6.0, 9, 'outer'),
        enemy(EnemyArchetype.FrontShieldKnight, -3.5, 9.2, 9, 'outer'),
        enemy(EnemyArchetype.FrontShieldKnight, 3.5, 9.2, 9, 'outer'),
      ],
      boostStrips: [{ position: vec2(0, -2.8), direction: Vec2Up, length: 2.2, bonusBanks: 1 }],
      pocketPortals: [],
    });
  }

  // --- ROOM 13: CROWN BOSS ARENA ---
  {
    const inner = innerChamberWithGates(6.8, 6.8, ['west', 'east', 'north']);
    rooms.push({
      roomNumber: 13,
      chapter: 3,
      chapterName: 'Crown Boss',
      name: 'Throne of the Five-Bank Crown',
      isBossRoom: true,
      tableHalfW: 11.5,
      tableHalfH: 12.5,
      playerSpawn: vec2(0, -5.2),
      goalPosition: vec2(0, 10.2),
      goalRadius: 1.35,
      ammoBudget: 18,
      bumperInkCount: 7,
      scavengeCap: 5,
      walls: [
        ...outerPerimeterWalls(11.5, 12.5),
        ...inner.walls,
        { a: vec2(-4.2, -2.2), b: vec2(-2.2, 0) },
        { a: vec2(4.2, -2.2), b: vec2(2.2, 0) },
      ],
      gates: inner.gates,
      switches: [
        { position: vec2(-5.0, 5.0), requiredBanks: 3 },
        { position: vec2(5.0, 5.0), requiredBanks: 3 },
      ],
      pickups: [
        pickup(-9.2, 0, SlugType.BumperInk, 3),
        pickup(9.2, 0, SlugType.StandardLead, 3),
        pickup(-9.2, 8.2, SlugType.BumperInk, 2),
        pickup(9.2, 8.2, SlugType.StandardLead, 2),
      ],
      bumpers: [
        bumper(-3.6, 2.0),
        bumper(3.6, 2.0),
        bumper(0, 0.5),
        bumper(-3.6, 5.2),
        bumper(3.6, 5.2),
        bumper(-9.2, 4.5),
        bumper(9.2, 4.5),
      ],
      enemies: [
        enemy(EnemyArchetype.CrownBoss, 0, 4.2, 36, 'inner', 0.8),
        enemy(EnemyArchetype.FrontShieldKnight, -3.2, 3.2, 6, 'inner'),
        enemy(EnemyArchetype.Demolisher, 3.2, 3.2, 6, 'inner'),
        enemy(EnemyArchetype.Demolisher, -9.2, 6.5, 9, 'outer'),
        enemy(EnemyArchetype.FrontShieldKnight, 9.2, 6.5, 9, 'outer'),
      ],
      boostStrips: [
        { position: vec2(0, -2.8), direction: Vec2Up, length: 2.2, bonusBanks: 2 },
        { position: vec2(-9.2, -3.0), direction: Vec2Up, length: 2.5, bonusBanks: 2 },
        { position: vec2(9.2, -3.0), direction: Vec2Up, length: 2.5, bonusBanks: 2 },
      ],
      pocketPortals: [
        {
          entryPosition: vec2(-9.2, 9.5),
          exitPosition: vec2(9.2, -8.5),
          exitDirection: vec2(-0.6, 0.8),
          radius: 0.6,
        },
      ],
    });
  }

  return rooms;
}

const ROOMS = buildRooms();

export const TOTAL_ROOMS = ROOMS.length;

export function getAllRooms(): readonly RoomDefinition[] {
  return ROOMS;
}

const ROOM_PAR_TIMES_SEC: readonly number[] = [
  30, // Room 1
  35, // Room 2
  38, // Room 3
  40, // Room 4
  42, // Room 5
  45, // Room 6
  45, // Room 7
  50, // Room 8
  50, // Room 9
  55, // Room 10
  60, // Room 11
  65, // Room 12
  75, // Room 13 (Crown Vault Boss)
];

const ROOM_ENEMY_BASE_SPEEDS: readonly number[] = [
  0.58, // Room 1 — gentle opening pace
  0.68, // Room 2 — approachable follow-up
  0.80, // Room 3 — steady ramp
  0.90, // Room 4 — Chapter 1 finale
  0.98, // Room 5 — Chapter 2 entry
  1.05, // Room 6
  1.12, // Room 7
  1.18, // Room 8
  1.24, // Room 9 — Chapter 3 entry
  1.30, // Room 10
  1.36, // Room 11
  1.42, // Room 12
  1.48, // Room 13 — Crown Vault Boss
];

export interface RoomReinforcementPolicy {
  readonly maxBonusEnemies: number;
  readonly intervalScale: number;
}

export function getRoomEnemySpeed(roomNumber: number): number {
  const idx = Math.max(0, Math.min(ROOM_ENEMY_BASE_SPEEDS.length - 1, roomNumber - 1));
  return ROOM_ENEMY_BASE_SPEEDS[idx];
}

export function getRoomReinforcementPolicy(roomNumber: number): RoomReinforcementPolicy {
  if (roomNumber <= 2) {
    return { maxBonusEnemies: 0, intervalScale: 2.0 };
  }
  if (roomNumber <= 4) {
    return { maxBonusEnemies: 1, intervalScale: 1.5 };
  }
  if (roomNumber <= 7) {
    return { maxBonusEnemies: 2, intervalScale: 1.25 };
  }
  if (roomNumber <= 10) {
    return { maxBonusEnemies: 3, intervalScale: 1.05 };
  }
  return { maxBonusEnemies: 4, intervalScale: 0.9 };
}

export function getRoomParTimeSec(roomNumber: number): number {
  const idx = Math.max(0, Math.min(ROOM_PAR_TIMES_SEC.length - 1, roomNumber - 1));
  return ROOM_PAR_TIMES_SEC[idx];
}

export function getRoom(roomNumber: number): RoomDefinition {
  if (roomNumber < 1 || roomNumber > ROOMS.length) {
    throw new RangeError(`Room must be between 1 and ${ROOMS.length}.`);
  }
  return ROOMS[roomNumber - 1];
}

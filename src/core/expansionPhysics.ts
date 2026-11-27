import { ArenaGeometry } from './arenaGeometry';
import { EnemyAgent } from './enemyAgent';
import { ExpansionConfig } from './expansionConfig';
import {
  Vec2,
  distancePointToSegment,
  vecAdd,
  vecDistance,
  vecDot,
  vecMagnitude,
  vecNormalized,
  vecSub,
} from './math2d';

function closestPointOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  return distancePointToSegment(p, a, b).closest;
}

const vecLength = vecMagnitude;

export interface WallWearSpot {
  id: number;
  position: Vec2;
  hits: number;
  conduitExposed: boolean;
}

export interface BountyPocketZone {
  a: Vec2;
  b: Vec2;
  center: Vec2;
  wallIndex: number;
}

export interface RicochetMineNode {
  id: number;
  position: Vec2;
  armed: boolean;
  detonated: boolean;
}

export interface PaintGelZone {
  id: number;
  position: Vec2;
  remainingTurns: number;
}

export interface MagneticBeaconNode {
  id: number;
  position: Vec2;
  remainingSec: number;
  radius: number;
}

export interface DelayedEchoPad {
  id: number;
  position: Vec2;
  timerSec: number;
  damage: number;
  radius: number;
}

export interface FractureWallState {
  id: number;
  a: Vec2;
  b: Vec2;
  hits: number; // 0 intact, 1 cracked, 2+ shattered
}

export interface PivotPaddleState {
  id: number;
  center: Vec2;
  halfLen: number;
  angleRad: number;
}

export interface MomentumBlockState {
  id: number;
  center: Vec2;
  halfSize: number;
  axis: 'x' | 'y';
  minOffset: number;
  maxOffset: number;
  offset: number;
}

export interface ResonancePillarState {
  id: number;
  position: Vec2;
  radius: number;
  charge: number; // 0..3 -> overload at 3
}

export interface SlingshotBumperState {
  id: number;
  position: Vec2;
  radius: number;
  kickDir: Vec2;
}

export interface PrismDividerState {
  id: number;
  position: Vec2;
  radius: number;
}

export interface ArenaExpansionBoardState {
  bountyPocket: BountyPocketZone | null;
  wallWearSpots: WallWearSpot[];
  ricochetMines: RicochetMineNode[];
  paintGelZones: PaintGelZone[];
  magneticBeacons: MagneticBeaconNode[];
  delayedEchoes: DelayedEchoPad[];
  fractureWalls: FractureWallState[];
  pivotPaddles: PivotPaddleState[];
  momentumBlocks: MomentumBlockState[];
  resonancePillars: ResonancePillarState[];
  slingshotBumpers: SlingshotBumperState[];
  prismDividers: PrismDividerState[];
  windVector: Vec2;
  phaseBumperSolid: boolean;
  tiltUsedThisRoom: boolean;
  nextId: number;
}

/**
 * Generates room-scaled interactive expansion fixtures (Slingshots, Resonance Pillar,
 * Prism Divider, Pivot Paddle, Momentum Block, Bounty Pocket, Wind Vector) without
 * blocking spawn or inner gates.
 */
export function createExpansionBoardState(
  tableHalfW: number,
  tableHalfH: number,
  roomNumber: number,
): ArenaExpansionBoardState {
  const hw = tableHalfW - 1.25;
  const hh = tableHalfH - 1.25;

  const slingshotBumpers: SlingshotBumperState[] = [
    {
      id: 1,
      position: { x: -hw + 0.9, y: -hh + 1.2 },
      radius: 0.62,
      kickDir: vecNormalized({ x: 0.5, y: 0.866 }), // 60° upward right
    },
    {
      id: 2,
      position: { x: hw - 0.9, y: -hh + 1.2 },
      radius: 0.62,
      kickDir: vecNormalized({ x: -0.5, y: 0.866 }), // 60° upward left
    },
  ];

  const resonancePillars: ResonancePillarState[] = [
    { id: 3, position: { x: -hw + 1.1, y: 0.2 }, radius: 0.52, charge: 0 },
    { id: 4, position: { x: hw - 1.1, y: 0.2 }, radius: 0.52, charge: 0 },
  ];

  const prismDividers: PrismDividerState[] = [
    { id: 5, position: { x: 0, y: 2.2 }, radius: 0.44 },
  ];

  const pivotPaddles: PivotPaddleState[] = [
    { id: 6, center: { x: -hw + 0.85, y: hh - 2.6 }, halfLen: 0.95, angleRad: Math.PI / 4 },
    { id: 7, center: { x: hw - 0.85, y: hh - 2.6 }, halfLen: 0.95, angleRad: -Math.PI / 4 },
  ];

  const momentumBlocks: MomentumBlockState[] = [
    {
      id: 8,
      center: { x: 0, y: -hh + 1.4 },
      halfSize: 0.52,
      axis: 'x',
      minOffset: -3.0,
      maxOffset: 3.0,
      offset: 0,
    },
  ];

  const windAngle = ((roomNumber * 53) % 360) * (Math.PI / 180);
  const windVector: Vec2 = {
    x: Math.cos(windAngle) * 0.14,
    y: Math.sin(windAngle) * 0.08,
  };

  const state: ArenaExpansionBoardState = {
    bountyPocket: null,
    wallWearSpots: [],
    ricochetMines: [],
    paintGelZones: [],
    magneticBeacons: [],
    delayedEchoes: [],
    fractureWalls: [],
    pivotPaddles,
    momentumBlocks,
    resonancePillars,
    slingshotBumpers,
    prismDividers,
    windVector,
    phaseBumperSolid: true,
    tiltUsedThisRoom: false,
    nextId: 100,
  };

  state.bountyPocket = rollBountyPocket(tableHalfW, tableHalfH, roomNumber);
  return state;
}

/**
 * Item 72: Rolls a golden bounty pocket segment along one of the outer arena walls.
 */
export function rollBountyPocket(
  tableHalfW: number,
  tableHalfH: number,
  seed: number,
): BountyPocketZone {
  const wallIndex = Math.abs(seed) % 4;
  const halfLen = 1.35;
  const span = (((Math.abs(seed * 37) % 100) / 100) - 0.5) * (tableHalfW * 1.1);
  if (wallIndex === 0) {
    // Top outer wall
    const cx = Math.max(-tableHalfW + 2, Math.min(tableHalfW - 2, span));
    const y = tableHalfH - 0.35;
    return { a: { x: cx - halfLen, y }, b: { x: cx + halfLen, y }, center: { x: cx, y }, wallIndex };
  }
  if (wallIndex === 1) {
    // Right outer wall
    const cy = Math.max(-tableHalfH + 2, Math.min(tableHalfH - 2, span));
    const x = tableHalfW - 0.35;
    return { a: { x, y: cy - halfLen }, b: { x, y: cy + halfLen }, center: { x, y: cy }, wallIndex };
  }
  if (wallIndex === 2) {
    // Left outer wall
    const cy = Math.max(-tableHalfH + 2, Math.min(tableHalfH - 2, span));
    const x = -tableHalfW + 0.35;
    return { a: { x, y: cy - halfLen }, b: { x, y: cy + halfLen }, center: { x, y: cy }, wallIndex };
  }
  // Bottom outer wall
  const cx = Math.max(-tableHalfW + 2, Math.min(tableHalfW - 2, span));
  const y = -tableHalfH + 0.35;
  return { a: { x: cx - halfLen, y }, b: { x: cx + halfLen, y }, center: { x: cx, y }, wallIndex };
}

/**
 * Item 2: Protractor Snap — snaps an aim direction vector to 5-degree increments.
 */
export function snapDirectionToIncrement(dir: Vec2, stepDeg = 5): Vec2 {
  const len = vecLength(dir);
  if (len < 1e-5) return dir;
  const angleRad = Math.atan2(dir.y, dir.x);
  const angleDeg = (angleRad * 180) / Math.PI;
  const snappedDeg = Math.round(angleDeg / stepDeg) * stepDeg;
  const snappedRad = (snappedDeg * Math.PI) / 180;
  return { x: Math.cos(snappedRad) * len, y: Math.sin(snappedRad) * len };
}

/**
 * Item 9 & Item 11: Rotates a 2D vector by degrees (used by Spin English & 0.1° Pixel Nudge).
 */
export function rotateVec2Deg(v: Vec2, deg: number): Vec2 {
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

/**
 * Computes angle in degrees [0, 360) of a 2D direction vector.
 */
export function directionAngleDeg(dir: Vec2): number {
  const deg = (Math.atan2(dir.y, dir.x) * 180) / Math.PI;
  return (deg + 360) % 360;
}

/**
 * Item 10: Signed shortest angular delta in degrees [-180, 180].
 */
export function shortestAngleDeltaDeg(fromDeg: number, toDeg: number): number {
  let d = ((toDeg - fromDeg + 540) % 360) - 180;
  if (d <= -180) d += 360;
  return d;
}

/**
 * Item 71: Applies predictable wind drift to a trajectory polyline for preview & flight curvature.
 */
export function applyWindDriftToPoints(
  points: readonly Vec2[],
  wind: Vec2,
): Vec2[] {
  if (points.length < 2) return [...points];
  const out: Vec2[] = [points[0]];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const segLen = vecDistance(a, b);
    if (segLen > 3.2) {
      const mid: Vec2 = {
        x: (a.x + b.x) * 0.5 + wind.x * segLen * 0.42,
        y: (a.y + b.y) * 0.5 + wind.y * segLen * 0.42,
      };
      out.push(mid);
    }
    out.push(b);
  }
  return out;
}

/**
 * Item 4: Detects tight 90-degree wall intersections near a trajectory bounce point
 * where a shot triggers a rapid double-ricochet ("Corner Pocket").
 */
export function detectCornerPocketBounce(points: readonly Vec2[]): Vec2 | null {
  for (let i = 1; i < points.length - 2; i++) {
    const d = vecDistance(points[i], points[i + 1]);
    if (d > 0.05 && d <= 1.25) {
      const v1 = vecNormalized(vecSub(points[i], points[i - 1]));
      const v2 = vecNormalized(vecSub(points[i + 2], points[i + 1]));
      if (Math.abs(vecDot(v1, v2)) > 0.72) {
        return {
          x: (points[i].x + points[i + 1].x) * 0.5,
          y: (points[i].y + points[i + 1].y) * 0.5,
        };
      }
    }
  }
  return null;
}

/**
 * Item 7: Danger Zone — returns true if any post-bounce segment heads directly back
 * within `coreRadius` of the player's own position.
 */
export function isDangerZonePath(
  pathPoints: readonly Vec2[],
  playerPos: Vec2,
  coreRadius = 0.78,
): boolean {
  if (pathPoints.length < 3) return false;
  // Check segments starting from bounce 1 onward (index 1 -> 2, 2 -> 3, ...)
  for (let i = 1; i < pathPoints.length - 1; i++) {
    const closest = closestPointOnSegment(playerPos, pathPoints[i], pathPoints[i + 1]);
    if (vecDistance(playerPos, closest) <= coreRadius) {
      return true;
    }
  }
  return false;
}

/**
 * Item 8: Magnifier PIP trigger — returns graze corner info when any predicted bounce
 * lands within `edgeThreshold` of a static wall endpoint (grazing miss risk).
 */
export function detectWallEdgeGraze(
  pathPoints: readonly Vec2[],
  geometry: ArenaGeometry,
  edgeThreshold = 0.55,
): { point: Vec2; distToEdge: number; cleared: boolean } | null {
  for (let i = 1; i < pathPoints.length; i++) {
    const pt = pathPoints[i];
    for (const w of geometry.staticWalls) {
      const da = vecDistance(pt, w.a);
      if (da <= edgeThreshold) {
        return { point: pt, distToEdge: da, cleared: da > 0.22 };
      }
      const db = vecDistance(pt, w.b);
      if (db <= edgeThreshold) {
        return { point: pt, distToEdge: db, cleared: db > 0.22 };
      }
    }
  }
  return null;
}

/**
 * Item 15: Blind-Spot Radar — returns enemies near the predicted 3rd bounce leg
 * that are obscured or distant from the player.
 */
export function detectBlindSpotTargets(
  pathPoints: readonly Vec2[],
  enemies: readonly EnemyAgent[],
  radarRadius = 2.6,
): EnemyAgent[] {
  if (pathPoints.length < 4) return [];
  const pStart = pathPoints[2];
  const pEnd = pathPoints[3];
  const found: EnemyAgent[] = [];
  for (const e of enemies) {
    if (!e.isAlive) continue;
    const closest = closestPointOnSegment(e.position, pStart, pEnd);
    if (vecDistance(e.position, closest) <= radarRadius) {
      found.push(e);
    }
  }
  return found;
}

/**
 * Item 64: Near-Miss Graze — detects alive enemies narrowly missed (within ~0.45 units)
 * by a multi-bank shot that were not directly hit.
 */
export function detectNearMissGraze(
  pathPoints: readonly Vec2[],
  enemies: readonly EnemyAgent[],
  hitEnemyIds: ReadonlySet<number>,
): { enemy: EnemyAgent; missPx: number } | null {
  if (pathPoints.length < 3) return null;
  let best: { enemy: EnemyAgent; missDist: number } | null = null;
  for (const e of enemies) {
    if (!e.isAlive || hitEnemyIds.has(e.id)) continue;
    for (let i = 1; i < pathPoints.length - 1; i++) {
      const closest = closestPointOnSegment(e.position, pathPoints[i], pathPoints[i + 1]);
      const gap = vecDistance(e.position, closest) - e.radius;
      if (gap > 0.01 && gap <= 0.48) {
        if (!best || gap < best.missDist) {
          best = { enemy: e, missDist: gap };
        }
      }
    }
  }
  if (!best) return null;
  return {
    enemy: best.enemy,
    missPx: Math.max(1, Math.min(5, Math.round(best.missDist * 10))),
  };
}

/**
 * Item 50: Tether Shot — returns enemies standing inside the triangle formed by
 * the first 3 wall-bounce vertices.
 */
export function findEnemiesInTetherTriangle(
  pathPoints: readonly Vec2[],
  enemies: readonly EnemyAgent[],
): EnemyAgent[] {
  if (pathPoints.length < 4) return [];
  const a = pathPoints[1];
  const b = pathPoints[2];
  const c = pathPoints[3];
  const area = Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) * 0.5;
  if (area < 0.5) return [];

  const sign = (p1: Vec2, p2: Vec2, p3: Vec2) =>
    (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y);

  return enemies.filter((e) => {
    if (!e.isAlive) return false;
    const d1 = sign(e.position, a, b);
    const d2 = sign(e.position, b, c);
    const d3 = sign(e.position, c, a);
    const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
    const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
    return !(hasNeg && hasPos);
  });
}

/**
 * Item 56: Overcharge Ricochet — checks if any bounce corner is sharper than 30 degrees.
 */
export function hasSharpOverchargeCorner(pathPoints: readonly Vec2[]): {
  explodedAt: Vec2;
  angleDeg: number;
} | null {
  for (let i = 1; i < pathPoints.length - 1; i++) {
    const incoming = vecNormalized(vecSub(pathPoints[i], pathPoints[i - 1]));
    const outgoing = vecNormalized(vecSub(pathPoints[i + 1], pathPoints[i]));
    // Reversal angle between -incoming and outgoing
    const cosTheta = Math.max(-1, Math.min(1, vecDot({ x: -incoming.x, y: -incoming.y }, outgoing)));
    const angleDeg = (Math.acos(cosTheta) * 180) / Math.PI;
    if (angleDeg < 30) {
      return { explodedAt: pathPoints[i], angleDeg };
    }
  }
  return null;
}

/**
 * Item 62: Updates Wall Wear & Tear spots and returns true if a copper conduit was exposed.
 */
export function recordWallWearHit(
  board: ArenaExpansionBoardState,
  point: Vec2,
): { exposedConduit: boolean; spot: WallWearSpot } {
  for (const spot of board.wallWearSpots) {
    if (vecDistance(spot.position, point) <= 0.95) {
      spot.hits++;
      const newlyExposed = !spot.conduitExposed && spot.hits >= 3;
      if (newlyExposed) spot.conduitExposed = true;
      return { exposedConduit: newlyExposed, spot };
    }
  }
  const newSpot: WallWearSpot = {
    id: board.nextId++,
    position: { ...point },
    hits: 1,
    conduitExposed: false,
  };
  board.wallWearSpots.push(newSpot);
  if (board.wallWearSpots.length > 14) {
    board.wallWearSpots.shift();
  }
  return { exposedConduit: false, spot: newSpot };
}

/**
 * Item 6: Evaluates whether two Split-Vector Waypoint nodes form a symmetrical diamond angle.
 */
export function evaluateSplitVectorSymmetry(
  playerPos: Vec2,
  nodeA: Vec2,
  nodeB: Vec2,
): { isSymmetrical: boolean; angleDiffDeg: number } {
  const vA = vecNormalized(vecSub(nodeA, playerPos));
  const vB = vecNormalized(vecSub(nodeB, nodeA));
  const angA = Math.abs(Math.atan2(vA.y, vA.x) * (180 / Math.PI));
  const angB = Math.abs(Math.atan2(vB.y, vB.x) * (180 / Math.PI));
  const mirrorA = angA > 90 ? 180 - angA : angA;
  const mirrorB = angB > 90 ? 180 - angB : angB;
  const diff = Math.abs(mirrorA - mirrorB);
  return { isSymmetrical: diff <= 4.5, angleDiffDeg: diff };
}

/**
 * Computes vertex bounce angles in degrees along a shot path (used for Kill-Cam blueprint
 * stamps, Super-Elastic 15° sweet spot, Graze Boost <10°, and Style Grade variety).
 */
export function computeVertexAnglesDeg(pathPoints: readonly Vec2[]): number[] {
  const angles: number[] = [];
  for (let i = 1; i < pathPoints.length - 1; i++) {
    const incoming = vecNormalized(vecSub(pathPoints[i], pathPoints[i - 1]));
    const outgoing = vecNormalized(vecSub(pathPoints[i + 1], pathPoints[i]));
    const cosTheta = Math.max(-1, Math.min(1, vecDot({ x: -incoming.x, y: -incoming.y }, outgoing)));
    angles.push((Math.acos(cosTheta) * 180) / Math.PI);
  }
  return angles;
}

/**
 * Checks whether a shot path touches the golden Bounty Pocket, Slingshot, Resonance Pillar,
 * Prism Divider, Super-Elastic sweet spot, or Graze Boost, returning structured triggers
 * to apply in the scene controller.
 */
export interface BoardInteractionSummary {
  bountyHit: boolean;
  slingshotHit: Vec2 | null;
  resonanceOverload: Vec2 | null;
  prismSplit: Vec2 | null;
  superElasticBoost: Vec2 | null;
  grazeIgnite: Vec2 | null;
  conduitExposed: Vec2 | null;
  paintGelBonusBanks: number;
  momentumBlockSlid: boolean;
}

export function evaluateBoardInteractions(
  pathPoints: readonly Vec2[],
  board: ArenaExpansionBoardState,
  config: ExpansionConfig,
  commit: boolean,
): BoardInteractionSummary {
  const summary: BoardInteractionSummary = {
    bountyHit: false,
    slingshotHit: null,
    resonanceOverload: null,
    prismSplit: null,
    superElasticBoost: null,
    grazeIgnite: null,
    conduitExposed: null,
    paintGelBonusBanks: 0,
    momentumBlockSlid: false,
  };

  if (pathPoints.length < 2) return summary;
  const angles = computeVertexAnglesDeg(pathPoints);

  for (let i = 1; i < pathPoints.length - 1; i++) {
    const pt = pathPoints[i];
    const ang = angles[i - 1] ?? 90;

    // 16. Super-Elastic sweet spot (narrow ~15° incidence)
    if (config.superElasticWalls && !summary.superElasticBoost && ang >= 12 && ang <= 28) {
      summary.superElasticBoost = pt;
    }

    // 30. Graze Boost (<10° shallow wall skim -> supplementary interior angle > 160°)
    if (config.grazeBoost && !summary.grazeIgnite && ang >= 158) {
      summary.grazeIgnite = pt;
    }

    // 72. Bounty Pocket gold zone
    if (config.bountyPocket && board.bountyPocket) {
      const cl = closestPointOnSegment(pt, board.bountyPocket.a, board.bountyPocket.b);
      if (vecDistance(pt, cl) <= 0.85) {
        summary.bountyHit = true;
      }
    }

    // 54. Paint-Tag Gel zone bonus
    for (const gel of board.paintGelZones) {
      if (vecDistance(pt, gel.position) <= 1.15) {
        summary.paintGelBonusBanks++;
      }
    }

    // 62. Wall Wear & Tear copper conduit
    if (config.wallWearAndTear && commit) {
      const wear = recordWallWearHit(board, pt);
      if (wear.exposedConduit) {
        summary.conduitExposed = pt;
      }
    }
  }

  // Segment-based mid-board checks
  for (let i = 0; i < pathPoints.length - 1; i++) {
    const a = pathPoints[i];
    const b = pathPoints[i + 1];

    // 26. Pinball Slingshots
    if (config.pinballSlingshots && !summary.slingshotHit) {
      for (const s of board.slingshotBumpers) {
        const cl = closestPointOnSegment(s.position, a, b);
        if (vecDistance(s.position, cl) <= s.radius + 0.35) {
          summary.slingshotHit = s.position;
          break;
        }
      }
    }

    // 28. Resonance Pillars
    if (config.resonancePillars) {
      for (const pillar of board.resonancePillars) {
        const cl = closestPointOnSegment(pillar.position, a, b);
        if (vecDistance(pillar.position, cl) <= pillar.radius + 0.35) {
          if (commit) {
            pillar.charge++;
            if (pillar.charge >= 3) {
              pillar.charge = 0;
              summary.resonanceOverload = pillar.position;
            }
          }
        }
      }
    }

    // 21. Prism Divider (splits on bounce 2+)
    if (config.prismDividers && i >= 2 && !summary.prismSplit) {
      for (const prism of board.prismDividers) {
        const cl = closestPointOnSegment(prism.position, a, b);
        if (vecDistance(prism.position, cl) <= prism.radius + 0.45) {
          summary.prismSplit = prism.position;
          break;
        }
      }
    }

    // 24. Momentum Transfer sliding blocks
    if (config.momentumBlocks && commit && !summary.momentumBlockSlid) {
      for (const blk of board.momentumBlocks) {
        const blkPos: Vec2 = {
          x: blk.center.x + (blk.axis === 'x' ? blk.offset : 0),
          y: blk.center.y + (blk.axis === 'y' ? blk.offset : 0),
        };
        const cl = closestPointOnSegment(blkPos, a, b);
        if (vecDistance(blkPos, cl) <= blk.halfSize + 0.45) {
          const dir = vecSub(b, a);
          const step = (blk.axis === 'x' ? Math.sign(dir.x) : Math.sign(dir.y)) || 1;
          blk.offset = Math.max(blk.minOffset, Math.min(blk.maxOffset, blk.offset + step));
          summary.momentumBlockSlid = true;
          break;
        }
      }
    }
  }

  // 29. Rotate Pivot Paddles 45° after each committed shot & toggle Phase Bumpers
  if (commit) {
    if (config.pivotPaddles) {
      for (const paddle of board.pivotPaddles) {
        paddle.angleRad = (paddle.angleRad + Math.PI / 4) % (Math.PI * 2);
      }
    }
    if (config.phaseBumpers && pathPoints.length >= 3) {
      board.phaseBumperSolid = !board.phaseBumperSolid;
    }
    // Decay paint gel turns
    for (let i = board.paintGelZones.length - 1; i >= 0; i--) {
      board.paintGelZones[i].remainingTurns--;
      if (board.paintGelZones[i].remainingTurns <= 0) {
        board.paintGelZones.splice(i, 1);
      }
    }
  }

  return summary;
}

/**
 * Computes total path length in world units.
 */
export function computeTotalPathDistance(pathPoints: readonly Vec2[]): number {
  let total = 0;
  for (let i = 0; i < pathPoints.length - 1; i++) {
    total += vecDistance(pathPoints[i], pathPoints[i + 1]);
  }
  return total;
}

/**
 * Helper to get rotated endpoints of a Pivot Paddle.
 */
export function getPivotPaddleEndpoints(paddle: PivotPaddleState): [Vec2, Vec2] {
  const dx = Math.cos(paddle.angleRad) * paddle.halfLen;
  const dy = Math.sin(paddle.angleRad) * paddle.halfLen;
  return [
    vecAdd(paddle.center, { x: -dx, y: -dy }),
    vecAdd(paddle.center, { x: dx, y: dy }),
  ];
}

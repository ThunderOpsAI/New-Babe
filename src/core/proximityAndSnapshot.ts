import { SlugType } from './arenaGeometry';
import { EnemyArchetype } from './enemyAgent';
import { shortestAngleDeltaDeg } from './expansionPhysics';
import { Vec2, vecDistance } from './math2d';

export type ProximityUrgency = 'none' | 'caution' | 'critical';

export interface ProximityEnemyInput {
  readonly id: number;
  readonly position: Vec2;
  readonly radius: number;
  readonly archetype: EnemyArchetype;
  readonly isAlive: boolean;
  readonly isStaggered: boolean;
}

export interface ProximityThreatAssessment {
  readonly urgency: ProximityUrgency;
  readonly nearestEnemyId: number | null;
  readonly nearestDistance: number;
  readonly intensity: number; // 0..1
  readonly stereoPan: number; // -1 (left) .. +1 (right)
  readonly intervalSec: number; // cooldown between subtle audio pulses
  readonly approachingCount: number;
}

export const PROXIMITY_WARN_RADIUS = 5.4;
export const PROXIMITY_CRITICAL_RADIUS = 2.85;

/**
 * Evaluates encroaching enemies around the player to drive subtle, stereo-panned
 * non-visual proximity sound cues. Staggered enemies dampen urgency, while heavy
 * threats (CrownBoss / Demolisher) register slightly earlier.
 */
export function evaluateEnemyProximityThreat(
  playerPos: Vec2,
  playerRadius: number,
  enemies: readonly ProximityEnemyInput[],
): ProximityThreatAssessment {
  let nearestEnemy: ProximityEnemyInput | null = null;
  let nearestEffectiveDist = Infinity;
  let nearestRawGap = Infinity;
  let approachingCount = 0;

  for (const enemy of enemies) {
    if (!enemy.isAlive) continue;
    const rawGap = Math.max(0, vecDistance(playerPos, enemy.position) - enemy.radius - playerRadius);
    const archetypeBonus =
      enemy.archetype === EnemyArchetype.CrownBoss ||
      enemy.archetype === EnemyArchetype.Demolisher
        ? 0.55
        : 0;
    const effectiveWarnRadius = PROXIMITY_WARN_RADIUS + archetypeBonus;

    if (rawGap <= effectiveWarnRadius) {
      approachingCount++;
      // Staggered enemies are less immediate threats
      const effectiveDist = enemy.isStaggered ? rawGap + 1.4 : rawGap - archetypeBonus * 0.4;
      if (effectiveDist < nearestEffectiveDist) {
        nearestEffectiveDist = effectiveDist;
        nearestRawGap = rawGap;
        nearestEnemy = enemy;
      }
    }
  }

  if (!nearestEnemy) {
    return {
      urgency: 'none',
      nearestEnemyId: null,
      nearestDistance: Infinity,
      intensity: 0,
      stereoPan: 0,
      intervalSec: 999,
      approachingCount: 0,
    };
  }

  const clampedGap = Math.max(0, nearestRawGap);
  const isCritical =
    !nearestEnemy.isStaggered && clampedGap <= PROXIMITY_CRITICAL_RADIUS;
  const urgency: ProximityUrgency = isCritical ? 'critical' : 'caution';

  const rawNorm = Math.max(
    0,
    Math.min(1, 1 - clampedGap / PROXIMITY_WARN_RADIUS),
  );
  const intensity = nearestEnemy.isStaggered ? rawNorm * 0.45 : rawNorm;

  // Stereo pan maps horizontal offset from player onto [-0.85, +0.85]
  const dx = nearestEnemy.position.x - playerPos.x;
  const stereoPan = Math.max(-0.85, Math.min(0.85, dx / 5.5));

  // Cooldown shortens smoothly as enemy approaches: 1.35s (edge) -> 0.42s (critical)
  const intervalSec = isCritical
    ? Math.max(0.42, 0.72 - intensity * 0.3)
    : Math.max(0.78, 1.38 - intensity * 0.55);

  return {
    urgency,
    nearestEnemyId: nearestEnemy.id,
    nearestDistance: clampedGap,
    intensity,
    stereoPan,
    intervalSec,
    approachingCount,
  };
}

/**
 * Pure cooldown gate for firing a subtle proximity cue during active gameplay.
 */
export function shouldTriggerProximityCue(
  assessment: ProximityThreatAssessment,
  elapsedSec: number,
  lastCueTimeSec: number,
  options: {
    enabled: boolean;
    sessionActive: boolean;
    enemiesPaused: boolean;
  },
): boolean {
  if (!options.enabled || !options.sessionActive || options.enemiesPaused) {
    return false;
  }
  if (assessment.urgency === 'none') return false;
  return elapsedSec - lastCueTimeSec >= assessment.intervalSec;
}

// ============================================================================
// Quick Snapshot Mode (Arena State + Trajectory Local Comparison Overlay)
// ============================================================================

export interface SnapshotEnemyGhost {
  readonly id: number;
  readonly archetype: EnemyArchetype;
  readonly position: Vec2;
  readonly hp: number;
  readonly maxHp: number;
}

export interface ArenaQuickSnapshot {
  readonly id: number;
  readonly roomNumber: number;
  readonly capturedAtMs: number;
  readonly label: string;
  readonly tableHalfW: number;
  readonly tableHalfH: number;
  readonly playerPosition: Vec2;
  readonly enemies: readonly SnapshotEnemyGhost[];
  readonly bumperPositions: readonly Vec2[];
  readonly slugType: SlugType;
  readonly trajectoryPoints: readonly Vec2[];
  readonly aimAngleDeg: number;
  readonly predictedBanks: number;
  readonly predictedDamage: number;
}

export interface LiveAimComparisonInput {
  readonly isAiming: boolean;
  readonly aimAngleDeg: number | null;
  readonly predictedBanks: number | null;
  readonly predictedDamage: number | null;
  readonly trajectoryPoints: readonly Vec2[];
  readonly aliveEnemyCount: number;
}

export type SnapshotVerdict = 'idle' | 'better' | 'worse' | 'equal';

export interface SnapshotComparisonDelta {
  readonly hasLiveAim: boolean;
  readonly angleDeltaDeg: number | null;
  readonly bankDelta: number | null;
  readonly damageDelta: number | null;
  readonly enemyCountDelta: number;
  readonly verdict: SnapshotVerdict;
}

/**
 * Deep-clones the current arena geometry actors and candidate shot trajectory
 * into an immutable temporary local snapshot for side-by-side comparison.
 */
export function createArenaQuickSnapshot(params: {
  id: number;
  roomNumber: number;
  capturedAtMs: number;
  label?: string;
  tableHalfW: number;
  tableHalfH: number;
  playerPosition: Vec2;
  enemies: readonly {
    id: number;
    archetype: EnemyArchetype;
    position: Vec2;
    hp: number;
    maxHp: number;
    isAlive: boolean;
  }[];
  bumperPositions: readonly Vec2[];
  slugType: SlugType;
  trajectoryPoints: readonly Vec2[];
  aimAngleDeg: number;
  predictedBanks: number;
  predictedDamage: number;
}): ArenaQuickSnapshot {
  return {
    id: params.id,
    roomNumber: params.roomNumber,
    capturedAtMs: params.capturedAtMs,
    label: params.label ?? `Snap #${params.id}`,
    tableHalfW: params.tableHalfW,
    tableHalfH: params.tableHalfH,
    playerPosition: { x: params.playerPosition.x, y: params.playerPosition.y },
    enemies: params.enemies
      .filter((e) => e.isAlive)
      .map((e) => ({
        id: e.id,
        archetype: e.archetype,
        position: { x: e.position.x, y: e.position.y },
        hp: e.hp,
        maxHp: e.maxHp,
      })),
    bumperPositions: params.bumperPositions.map((b) => ({ x: b.x, y: b.y })),
    slugType: params.slugType,
    trajectoryPoints: params.trajectoryPoints.map((pt) => ({ x: pt.x, y: pt.y })),
    aimAngleDeg: ((params.aimAngleDeg % 360) + 360) % 360,
    predictedBanks: params.predictedBanks,
    predictedDamage: params.predictedDamage,
  };
}

/**
 * Computes side-by-side comparison deltas between a saved Quick Snapshot and the player's
 * current live aim trajectory.
 */
export function computeSnapshotComparison(
  snapshot: ArenaQuickSnapshot,
  live: LiveAimComparisonInput,
): SnapshotComparisonDelta {
  const enemyCountDelta = live.aliveEnemyCount - snapshot.enemies.length;

  if (
    !live.isAiming ||
    live.aimAngleDeg === null ||
    live.predictedBanks === null ||
    live.predictedDamage === null
  ) {
    return {
      hasLiveAim: false,
      angleDeltaDeg: null,
      bankDelta: null,
      damageDelta: null,
      enemyCountDelta,
      verdict: 'idle',
    };
  }

  const angleDeltaDeg = shortestAngleDeltaDeg(snapshot.aimAngleDeg, live.aimAngleDeg);
  const bankDelta = live.predictedBanks - snapshot.predictedBanks;
  const damageDelta = live.predictedDamage - snapshot.predictedDamage;

  let verdict: SnapshotVerdict = 'equal';
  if (damageDelta > 0 || (damageDelta === 0 && bankDelta > 0)) {
    verdict = 'better';
  } else if (damageDelta < 0 || (damageDelta === 0 && bankDelta < 0)) {
    verdict = 'worse';
  }

  return {
    hasLiveAim: true,
    angleDeltaDeg,
    bankDelta,
    damageDelta,
    enemyCountDelta,
    verdict,
  };
}

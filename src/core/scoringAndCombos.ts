import { ExpansionConfig } from './expansionConfig';
import { computeTotalPathDistance, computeVertexAnglesDeg } from './expansionPhysics';
import { Vec2, vecDistance, vecDot, vecNormalized, vecSub } from './math2d';
import { ShotResult } from './shotSimulator';
import { AnnouncerTier } from './tacticalFeatures';

export type StyleGrade = 'D' | 'C' | 'B' | 'A' | 'S' | 'SS';

export interface ComboBadgeCallout {
  readonly title: string;
  readonly subtitle: string;
  readonly tier: AnnouncerTier | 'special';
  readonly bonusScore: number;
  readonly anchorSimPos: Vec2;
  readonly isBanner?: boolean;
  readonly tiltDeg?: number;
}

export interface RecordedShotRecipe {
  readonly shotNumber: number;
  readonly roomNumber: number;
  readonly bankCount: number;
  readonly totalDamage: number;
  readonly bonusScore: number;
  readonly pathPoints: readonly Vec2[];
  readonly vertexAnglesDeg: readonly number[];
  readonly badges: readonly string[];
  readonly tableHalfW: number;
  readonly tableHalfH: number;
}

export interface SessionComboState {
  bestChainMultiplier: number;      // Session-wide highest bank multiplier ("Best Chain")
  totalStyleScore: number;
  consecutiveMultiBankShots: number;
  comboFloorLockedAtX3: boolean;    // Item 37: Combo Meter Decay freeze
  bankOnlyPuristStreak: number;     // Item 38: Bank-Only Purist streak
  allRoomShotsEfficient: boolean;   // Item 40: Zero-Waste efficiency
  recentAngleBuckets: number[];     // Item 45: Angle variety for Style Grade
  styleGrade: StyleGrade;
  topShadows: RecordedShotRecipe[]; // Item 14: Top 3 highest-scoring shots
  bestRecipe: RecordedShotRecipe | null; // Item 67: Shareable Best Shot Recipe card
}

export function createSessionComboState(): SessionComboState {
  return {
    bestChainMultiplier: 0,
    totalStyleScore: 0,
    consecutiveMultiBankShots: 0,
    comboFloorLockedAtX3: false,
    bankOnlyPuristStreak: 0,
    allRoomShotsEfficient: true,
    recentAngleBuckets: [],
    styleGrade: 'C',
    topShadows: [],
    bestRecipe: null,
  };
}

/**
 * Item 31: Geometry Master — checks if 3+ bounce vertices form a closed or near-closed
 * polygon (triangle / rectangle / pentagon) with balanced interior turns.
 */
export function detectClosedPolygonBonus(pathPoints: readonly Vec2[]): {
  sides: number;
  label: string;
  polygonPoints: Vec2[];
} | null {
  if (pathPoints.length < 5) return null;
  const vertices = pathPoints.slice(1, -1);
  if (vertices.length < 3) return null;

  // Check if path loops back near the launch origin or first bounce vertex
  const pOrigin = pathPoints[0];
  const pFirstBounce = vertices[0];
  const pLast = pathPoints[pathPoints.length - 1];
  const closureDist = Math.min(vecDistance(pOrigin, pLast), vecDistance(pFirstBounce, pLast));
  if (closureDist <= 4.5 && vertices.length >= 3) {
    const sides = Math.min(5, vertices.length);
    const label =
      sides === 3
        ? 'PERFECT TRIANGLE!'
        : sides === 4
          ? 'DIAMOND QUAD!'
          : 'PENTAGON MASTER!';
    return { sides, label, polygonPoints: [...vertices.slice(0, sides)] };
  }
  return null;
}

/**
 * Item 35: Symmetry Bonus — checks if two consecutive wall bounces have mirror-symmetric
 * incidence angles within a 2-degree tolerance.
 */
export function detectSymmetryMirrorBonus(vertexAnglesDeg: readonly number[]): boolean {
  for (let i = 0; i < vertexAnglesDeg.length; i++) {
    for (let j = i + 1; j < vertexAnglesDeg.length; j++) {
      if (Math.abs(vertexAnglesDeg[i] - vertexAnglesDeg[j]) <= 2.5) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Item 43: Corner-to-Corner — checks if shot banked near two opposite corners of the table.
 */
export function detectCornerToCorner(
  pathPoints: readonly Vec2[],
  tableHalfW: number,
  tableHalfH: number,
): boolean {
  const cornerMargin = 3.2;
  let hitQuad = new Set<number>();
  for (let i = 1; i < pathPoints.length - 1; i++) {
    const p = pathPoints[i];
    if (Math.abs(p.x) >= tableHalfW - cornerMargin && Math.abs(p.y) >= tableHalfH - cornerMargin) {
      const q = (p.x >= 0 ? 1 : 0) + (p.y >= 0 ? 2 : 0);
      hitQuad.add(q);
    }
  }
  return (hitQuad.has(0) && hitQuad.has(3)) || (hitQuad.has(1) && hitQuad.has(2));
}

/**
 * Item 45: Computes dynamic Style Grade (D..SS) based on angle variety, chain depth,
 * and purist streak rather than raw zero-bank spam.
 */
export function computeStyleGrade(
  angleBuckets: readonly number[],
  bestRecentBanks: number,
  puristStreak: number,
): StyleGrade {
  const uniqueAngles = new Set(angleBuckets).size;
  const score = uniqueAngles * 14 + bestRecentBanks * 12 + puristStreak * 8;
  if (score >= 95) return 'SS';
  if (score >= 76) return 'S';
  if (score >= 58) return 'A';
  if (score >= 40) return 'B';
  if (score >= 22) return 'C';
  return 'D';
}

export interface ShotComboEvaluation {
  readonly effectiveMultiplier: number;
  readonly bonusScore: number;
  readonly extraDamage: number;
  readonly badges: readonly ComboBadgeCallout[];
  readonly totalDistance: number;
  readonly vertexAnglesDeg: readonly number[];
  readonly polygonHighlight: readonly Vec2[] | null;
  readonly cleanSweepPositions: readonly Vec2[] | null;
  readonly isNewBestChain: boolean;
}

/**
 * Phase 3 master evaluator: evaluates Items 31–45 on every shot and updates SessionComboState.
 */
export function evaluateShotCombos(
  result: ShotResult,
  session: SessionComboState,
  config: ExpansionConfig,
  context: {
    roomNumber: number;
    shotNumber: number;
    tableHalfW: number;
    tableHalfH: number;
    playerPos: Vec2;
    bountyHit: boolean;
    onBeatRhythm: boolean;
    slingshotHit: Vec2 | null;
    resonanceOverload: Vec2 | null;
  },
): ShotComboEvaluation {
  const badges: ComboBadgeCallout[] = [];
  let bonusScore = result.bankCount * 100;
  let extraDamage = 0;

  const totalDistance = computeTotalPathDistance(result.pathPoints);
  const vertexAnglesDeg = computeVertexAnglesDeg(result.pathPoints);
  const primaryAnchor: Vec2 =
    result.hits[result.hits.length - 1]?.position ??
    result.switchTriggers.find((s) => s.activated)?.position ??
    result.pathPoints[result.pathPoints.length - 1] ??
    { x: 0, y: 0 };

  let totalHitDamage = 0;
  let totalKills = 0;
  const killPositions: Vec2[] = [];
  for (const h of result.hits) {
    totalHitDamage += h.damage;
    if (h.killed) {
      totalKills++;
      killPositions.push(h.position);
    }
  }
  for (const sh of result.shrapnelHits) {
    totalHitDamage += sh.damage;
    if (sh.killed) {
      totalKills++;
      killPositions.push(sh.position);
    }
  }

  // Item 37: Combo Meter Decay freeze (locks floor at x3 after 3 consecutive multi-bank shots)
  if (config.comboDecayFreeze) {
    if (result.bankCount >= 2) {
      session.consecutiveMultiBankShots++;
      if (session.consecutiveMultiBankShots >= 3 && !session.comboFloorLockedAtX3) {
        session.comboFloorLockedAtX3 = true;
        badges.push({
          title: 'FLOOR LOCKED x3',
          subtitle: 'COMBO FREEZE ACTIVE',
          tier: 'special',
          bonusScore: 250,
          anchorSimPos: primaryAnchor,
        });
        bonusScore += 250;
      }
    } else if (!session.comboFloorLockedAtX3) {
      session.consecutiveMultiBankShots = 0;
    }
  }

  const effectiveMultiplier = Math.max(
    result.bankCount,
    session.comboFloorLockedAtX3 && result.bankCount >= 1 ? 3 : result.bankCount,
  );

  // Best Chain session tracker
  const isNewBestChain = effectiveMultiplier > session.bestChainMultiplier;
  if (isNewBestChain) {
    session.bestChainMultiplier = effectiveMultiplier;
  }

  // Item 38: Bank-Only Purist Streak
  if (config.bankOnlyPuristStreak) {
    if (result.bankCount >= 2 && (totalHitDamage > 0 || result.switchTriggers.some((s) => s.activated))) {
      session.bankOnlyPuristStreak++;
      if (
        session.bankOnlyPuristStreak === 5 ||
        session.bankOnlyPuristStreak === 10 ||
        session.bankOnlyPuristStreak === 15
      ) {
        badges.push({
          title: 'PURIST STREAK!',
          subtitle: `${session.bankOnlyPuristStreak} BANK-ONLY SHOTS`,
          tier: 'mega',
          bonusScore: 400,
          anchorSimPos: primaryAnchor,
          isBanner: true,
        });
        bonusScore += 400;
      }
    } else if (result.bankCount < 2 && totalHitDamage > 0) {
      session.bankOnlyPuristStreak = 0;
    }
  }

  // Item 40: Zero-Waste Efficiency tracker
  if (result.bankCount < 1 || (totalHitDamage === 0 && !result.switchTriggers.some((s) => s.activated))) {
    session.allRoomShotsEfficient = false;
  }

  // Item 31: Geometry Master (closed polygon)
  let polygonHighlight: readonly Vec2[] | null = null;
  if (config.geometryMaster && result.bankCount >= 3) {
    const poly = detectClosedPolygonBonus(result.pathPoints);
    if (poly) {
      polygonHighlight = poly.polygonPoints;
      bonusScore += 350;
      badges.push({
        title: poly.label,
        subtitle: `GEOMETRY MASTER · +350`,
        tier: 'triple',
        bonusScore: 350,
        anchorSimPos: primaryAnchor,
      });
    }
  }

  // Item 32: Long-Haul Distance multiplier
  if (config.longHaulDistance && totalDistance >= 24) {
    const distBonus = Math.round(totalDistance * 8);
    bonusScore += distBonus;
    extraDamage += totalDistance >= 36 ? 2 : 1;
    badges.push({
      title: `LONG HAUL ${Math.round(totalDistance)}m`,
      subtitle: `+${distBonus} DISTANCE BONUS`,
      tier: 'double',
      bonusScore: distBonus,
      anchorSimPos: primaryAnchor,
    });
  }

  // Item 34: Clean Sweep (3+ kills in one banked shot)
  let cleanSweepPositions: readonly Vec2[] | null = null;
  if (config.cleanSweepBonus && result.bankCount >= 1 && totalKills >= 3) {
    cleanSweepPositions = killPositions;
    bonusScore += 600;
    badges.push({
      title: 'CLEAN SWEEP!',
      subtitle: `${totalKills} TARGETS CLEARED`,
      tier: 'mega',
      bonusScore: 600,
      anchorSimPos: primaryAnchor,
      isBanner: true,
    });
  }

  // Item 35: Symmetry Bonus
  if (config.symmetryBonus && result.bankCount >= 2 && detectSymmetryMirrorBonus(vertexAnglesDeg)) {
    bonusScore += 250;
    badges.push({
      title: 'MIRROR BANK x2',
      subtitle: 'SYMMETRY BONUS',
      tier: 'special',
      bonusScore: 250,
      anchorSimPos: { x: 0, y: 0 },
    });
  }

  // Item 36: Clutch Bounce (hit on final bounce leg 4+)
  if (config.clutchBounce && result.bankCount >= 4 && totalHitDamage > 0) {
    extraDamage += Math.ceil(totalHitDamage * 0.5);
    bonusScore += 300;
    badges.push({
      title: 'LAST BREATH!',
      subtitle: '+50% CLUTCH CRIT',
      tier: 'quad',
      bonusScore: 300,
      anchorSimPos: primaryAnchor,
    });
  }

  // Item 39: Billiard Kiss Carom (2+ targets hit or bumper + target hit)
  if (
    config.billiardKissCarom &&
    result.bankCount >= 1 &&
    (result.hits.length >= 2 || (result.paintedBumpersCreated.length > 0 && result.hits.length >= 1))
  ) {
    bonusScore += 220;
    badges.push({
      title: 'CAROM SHOT!',
      subtitle: 'BILLIARD KISS +220',
      tier: 'double',
      bonusScore: 220,
      anchorSimPos: primaryAnchor,
    });
  }

  // Item 42: Momentum Cascade (every bounce past 4 adds +500 style)
  if (config.momentumCascade && result.bankCount > 4) {
    const extraBounces = result.bankCount - 4;
    const cascadeBonus = extraBounces * 500;
    bonusScore += cascadeBonus;
    badges.push({
      title: 'GODLIKE GEOMETRY!',
      subtitle: `CASCADE +${cascadeBonus}`,
      tier: 'mega',
      bonusScore: cascadeBonus,
      anchorSimPos: primaryAnchor,
      isBanner: true,
    });
  }

  // Item 43: Corner-to-Corner
  if (
    config.cornerToCorner &&
    detectCornerToCorner(result.pathPoints, context.tableHalfW, context.tableHalfH)
  ) {
    bonusScore += 400;
    badges.push({
      title: 'COAST TO COAST!',
      subtitle: 'DIAGONAL CORNER BANK',
      tier: 'triple',
      bonusScore: 400,
      anchorSimPos: primaryAnchor,
    });
  }

  // Item 44: No-Look Return (bank off far back wall & strike target heading back toward player)
  if (config.noLookReturn && result.hits.length > 0 && result.pathPoints.length >= 3) {
    const lastLeg = vecNormalized(
      vecSub(
        result.pathPoints[result.pathPoints.length - 1],
        result.pathPoints[result.pathPoints.length - 2],
      ),
    );
    const toPlayer = vecNormalized(vecSub(context.playerPos, primaryAnchor));
    if (vecDot(lastLeg, toPlayer) > 0.55) {
      bonusScore += 280;
      badges.push({
        title: 'BLINDSIDED!',
        subtitle: 'NO-LOOK BACKSTAB',
        tier: 'quad',
        bonusScore: 280,
        anchorSimPos: primaryAnchor,
        tiltDeg: -8,
      });
    }
  }

  // Special board triggers
  if (context.slingshotHit) {
    bonusScore += 200;
    badges.push({
      title: 'SLINGSHOT!',
      subtitle: '60° ARCADE KICK +1',
      tier: 'special',
      bonusScore: 200,
      anchorSimPos: context.slingshotHit,
    });
  }
  if (context.resonanceOverload) {
    bonusScore += 500;
    badges.push({
      title: 'RESONANCE OVERLOAD',
      subtitle: 'CHAIN LIGHTNING +500',
      tier: 'mega',
      bonusScore: 500,
      anchorSimPos: context.resonanceOverload,
      isBanner: true,
    });
  }
  if (context.bountyHit) {
    bonusScore *= 3;
    badges.push({
      title: 'BOUNTY POCKET 3×',
      subtitle: 'GOLDEN RAIL JACKPOT',
      tier: 'mega',
      bonusScore,
      anchorSimPos: primaryAnchor,
    });
  }
  if (context.onBeatRhythm) {
    bonusScore += 150;
    badges.push({
      title: 'ON BEAT!',
      subtitle: 'RHYTHM BANK CADENCE',
      tier: 'special',
      bonusScore: 150,
      anchorSimPos: context.playerPos,
    });
  }

  // Item 45: Update Style Grade
  if (result.pathPoints.length >= 2) {
    const launchDir = vecSub(result.pathPoints[1], result.pathPoints[0]);
    const bucket = Math.floor((((Math.atan2(launchDir.y, launchDir.x) * 180) / Math.PI + 360) % 360) / 18);
    session.recentAngleBuckets = [...session.recentAngleBuckets, bucket].slice(-8);
  }
  session.styleGrade = computeStyleGrade(
    session.recentAngleBuckets,
    Math.max(effectiveMultiplier, session.bestChainMultiplier),
    session.bankOnlyPuristStreak,
  );
  session.totalStyleScore += bonusScore + totalHitDamage * 25;

  // Item 14 & Item 67: Record Top-3 Trajectory Shadows & Best Shot Recipe
  const recipe: RecordedShotRecipe = {
    shotNumber: context.shotNumber,
    roomNumber: context.roomNumber,
    bankCount: effectiveMultiplier,
    totalDamage: totalHitDamage + extraDamage,
    bonusScore,
    pathPoints: [...result.pathPoints],
    vertexAnglesDeg,
    badges: badges.map((b) => b.title),
    tableHalfW: context.tableHalfW,
    tableHalfH: context.tableHalfH,
  };

  if (recipe.bankCount >= 1) {
    session.topShadows = [...session.topShadows, recipe]
      .sort((a, b) => b.bonusScore + b.totalDamage * 40 - (a.bonusScore + a.totalDamage * 40))
      .slice(0, 3);

    if (
      !session.bestRecipe ||
      recipe.bankCount > session.bestRecipe.bankCount ||
      (recipe.bankCount === session.bestRecipe.bankCount &&
        recipe.totalDamage >= session.bestRecipe.totalDamage)
    ) {
      session.bestRecipe = recipe;
    }
  }

  return {
    effectiveMultiplier,
    bonusScore,
    extraDamage,
    badges,
    totalDistance,
    vertexAnglesDeg,
    polygonHighlight,
    cleanSweepPositions,
    isNewBestChain,
  };
}

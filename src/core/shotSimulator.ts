import {
  ArenaGeometry,
  BoostStrip,
  LockSwitch,
  PaintedBumper,
  PocketPortal,
  SlugType,
  SolidifiedSlug,
  getBoostStripBoxSegments,
  getBoostStripCenterSegment,
} from './arenaGeometry';
import { EnemyAgent, EnemyArchetype } from './enemyAgent';
import { ExpansionConfig } from './expansionConfig';
import {
  ArenaEvolutionState,
  Batch2EnemyArchetype,
  PhaseShiftDelayQueue,
  ReactiveWallResult,
  ReactiveWallType,
  applyDiffractionGrating,
  applyFocalEllipse,
  applyParabolaGravity,
  applyReactiveWallHit,
  applyRefractionLens,
  applyRetroReflector,
  applyTangentSkim,
  applyVectorAveraging,
  checkChordLineShortcut,
  checkConductivePuddleElectrocution,
  checkGoldenRatio,
  checkQuantumCollapse,
  computeGhostBlinkTarget,
  evaluateEnemyCounterPlay,
} from './batch2Systems';
import {
  Vec2,
  Vec2Right,
  Vec2Up,
  raycastCircle,
  raycastSegment,
  vecAdd,
  vecDistance,
  vecNeg,
  vecNormalized,
  vecReflect,
  vecScale,
  vecSqrMagnitude,
  vecSub,
} from './math2d';

export interface EnemyHit {
  readonly enemyId: number;
  readonly damage: number;
  readonly wasBlockedByShield: boolean;
  readonly position: Vec2;
  readonly killed: boolean;
}

export interface ShrapnelHit {
  readonly slugId: number;
  readonly enemyId: number;
  readonly damage: number;
  readonly position: Vec2;
  readonly killed: boolean;
}

export interface SwitchTrigger {
  readonly switchId: number;
  readonly position: Vec2;
  readonly activated: boolean;
  readonly requiredBanks: number;
}

export interface ShotResult {
  readonly pathPoints: Vec2[];
  bankCount: number;
  readonly hits: EnemyHit[];
  readonly paintedBumpersCreated: PaintedBumper[];
  readonly shatteredSlugIds: number[];
  readonly shrapnelHits: ShrapnelHit[];
  readonly boostTriggers: Vec2[];
  readonly portalTriggers: Vec2[];
  readonly switchTriggers: SwitchTrigger[];
  gateUnlocked: boolean;
  solidifiedSlugCreated: SolidifiedSlug | null;
  wallHitAnglesDeg?: number[];
  reactiveWallEffects?: ReactiveWallResult[];
  goldenRatioTriggered?: boolean;
  tangentSkimTriggered?: boolean;
  refractionTriggered?: boolean;
  diffractionTriggered?: boolean;
  quantumCollapsed?: boolean;
  electrocutedEnemyIds?: number[];
}

export function calculateDamage(bankCount: number): number {
  return bankCount <= 0 ? 1 : 3 * bankCount;
}

export function simulateShot(
  origin: Vec2,
  direction: Vec2,
  geometry: ArenaGeometry,
  enemies: readonly EnemyAgent[],
  options?: {
    maxBounces?: number;
    maxSegmentLength?: number;
    commitToArena?: boolean;
    slugType?: SlugType;
    expansion?: ExpansionConfig;
    evolutionState?: ArenaEvolutionState;
    lastAimDir?: Vec2;
    focusB?: Vec2;
  },
): ShotResult {
  const slugType = options?.slugType ?? SlugType.StandardLead;
  const baseBounces = options?.maxBounces ?? (slugType === SlugType.BumperInk ? 6 : 5);
  const maxSegmentLength = options?.maxSegmentLength ?? 22;
  const commitToArena = options?.commitToArena ?? true;

  const result: ShotResult = {
    pathPoints: [],
    bankCount: 0,
    hits: [],
    paintedBumpersCreated: [],
    shatteredSlugIds: [],
    shrapnelHits: [],
    boostTriggers: [],
    portalTriggers: [],
    switchTriggers: [],
    gateUnlocked: false,
    solidifiedSlugCreated: null,
    wallHitAnglesDeg: [],
    reactiveWallEffects: [],
    electrocutedEnemyIds: [],
  };

  let currentOrigin = origin;
  let currentDir = vecNormalized(direction);
  if (vecSqrMagnitude(currentDir) < 1e-6) currentDir = Vec2Up;

  const exp = options?.expansion;
  if (exp?.vectorAveragingMode && options?.lastAimDir) {
    currentDir = applyVectorAveraging(currentDir, options.lastAimDir).fusedDir;
  }
  const phaseQueue = exp?.phaseShiftDelay ? new PhaseShiftDelayQueue() : null;
  if (phaseQueue && commitToArena) {
    phaseQueue.enqueue(currentOrigin, currentDir, 1);
  }

  result.pathPoints.push(currentOrigin);

  let lastSegmentStart = currentOrigin;
  let lastSegmentEnd = vecAdd(currentOrigin, vecScale(currentDir, 1.8));

  let effectiveMaxBounces = baseBounces;
  const paintBumperThreshold = slugType === SlugType.BumperInk ? 1 : 3;
  const piercedEnemyIds = new Set<number>();
  let lastPaintedBumperId = -1;
  let lastBoostStripId = -1;
  let lastPocketPortalId = -1;
  let lastSwitchId = -1;
  let safetyIterations = 0;
  const maxSafetyIterations = 72;

  for (
    let bounce = 0;
    bounce <= effectiveMaxBounces && safetyIterations < maxSafetyIterations;
    bounce++
  ) {
    safetyIterations++;
    let bestT = maxSegmentLength;
    let bestHit = vecAdd(currentOrigin, vecScale(currentDir, maxSegmentLength));
    let bestNormal = vecNeg(currentDir);
    // 0 none, 1 wall/gate, 2 bumper, 3 slug, 4 enemy, 5 boost strip, 6 pocket portal, 7 lock switch
    let hitType = 0;
    let hitId = -1;
    let hitSlugType = SlugType.StandardLead;
    let hitEnemy: EnemyAgent | null = null;
    let hitBoostStrip: BoostStrip | null = null;
    let hitPocketPortal: PocketPortal | null = null;
    let hitSwitch: LockSwitch | null = null;
    let hitIsWallNotGate = false;

    // 1. Static walls
    for (let i = 0; i < geometry.staticWalls.length; i++) {
      const w = geometry.staticWalls[i];
      const hit = raycastSegment(currentOrigin, currentDir, w.a, w.b);
      if (hit && hit.t < bestT) {
        bestT = hit.t;
        bestHit = hit.hitPoint;
        bestNormal = hit.normal;
        hitType = 1;
        hitId = w.id;
        hitIsWallNotGate = true;
      }
    }

    // 1b. Closed Energy Gates (act as reflective laser barriers until unlocked)
    for (let i = 0; i < geometry.gates.length; i++) {
      const g = geometry.gates[i];
      if (g.isOpen) continue;
      const hit = raycastSegment(currentOrigin, currentDir, g.a, g.b);
      if (hit && hit.t < bestT) {
        bestT = hit.t;
        bestHit = hit.hitPoint;
        bestNormal = hit.normal;
        hitType = 1;
        hitId = g.id;
        hitIsWallNotGate = false;
      }
    }

    // 2. Painted bumpers
    for (let i = 0; i < geometry.paintedBumpers.length; i++) {
      const b = geometry.paintedBumpers[i];
      if (b.id === lastPaintedBumperId) continue;
      const hit = raycastCircle(currentOrigin, currentDir, b.position, b.radius);
      if (hit && hit.t < bestT) {
        bestT = hit.t;
        bestHit = hit.hitPoint;
        bestNormal = hit.normal;
        hitType = 2;
        hitId = b.id;
      }
    }

    // 3. Solidified slugs
    for (let i = 0; i < geometry.solidifiedSlugs.length; i++) {
      const s = geometry.solidifiedSlugs[i];
      const hit = raycastSegment(currentOrigin, currentDir, s.a, s.b);
      if (hit && hit.t < bestT) {
        bestT = hit.t;
        bestHit = hit.hitPoint;
        bestNormal = hit.normal;
        hitType = 3;
        hitId = s.id;
        hitSlugType = s.type;
      }
    }

    // 4. Enemies
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.isAlive || piercedEnemyIds.has(e.id)) continue;
      const hit = raycastCircle(currentOrigin, currentDir, e.position, e.radius);
      if (hit && hit.t < bestT) {
        bestT = hit.t;
        bestHit = hit.hitPoint;
        bestNormal = hit.normal;
        hitType = 4;
        hitId = e.id;
        hitEnemy = e;
      }
    }

    // 5. Boost strips
    for (let i = 0; i < geometry.boostStrips.length; i++) {
      const bs = geometry.boostStrips[i];
      if (bs.id === lastBoostStripId) continue;
      const boxSegs = getBoostStripBoxSegments(bs);
      for (let sIdx = 0; sIdx < boxSegs.length; sIdx++) {
        const hit = raycastSegment(
          currentOrigin,
          currentDir,
          boxSegs[sIdx][0],
          boxSegs[sIdx][1],
        );
        if (hit && hit.t < bestT) {
          bestT = hit.t;
          bestHit = hit.hitPoint;
          bestNormal = hit.normal;
          hitType = 5;
          hitId = bs.id;
          hitBoostStrip = bs;
        }
      }
      const [bsA, bsB] = getBoostStripCenterSegment(bs);
      const centerHit = raycastSegment(currentOrigin, currentDir, bsA, bsB);
      if (centerHit && centerHit.t < bestT) {
        bestT = centerHit.t;
        bestHit = centerHit.hitPoint;
        bestNormal = centerHit.normal;
        hitType = 5;
        hitId = bs.id;
        hitBoostStrip = bs;
      }
    }

    // 6. Pocket portals
    for (let i = 0; i < geometry.pocketPortals.length; i++) {
      const pp = geometry.pocketPortals[i];
      if (pp.id === lastPocketPortalId) continue;
      const hit = raycastCircle(currentOrigin, currentDir, pp.entryPosition, pp.radius);
      if (hit && hit.t < bestT) {
        bestT = hit.t;
        bestHit = hit.hitPoint;
        bestNormal = hit.normal;
        hitType = 6;
        hitId = pp.id;
        hitPocketPortal = pp;
      }
    }

    // 7. Lock Switches (banked shots unlock the inner area gate!)
    for (let i = 0; i < geometry.lockSwitches.length; i++) {
      const sw = geometry.lockSwitches[i];
      if (sw.id === lastSwitchId) continue;
      const hit = raycastCircle(currentOrigin, currentDir, sw.position, sw.radius);
      if (hit && hit.t < bestT) {
        bestT = hit.t;
        bestHit = hit.hitPoint;
        bestNormal = hit.normal;
        hitType = 7;
        hitId = sw.id;
        hitSwitch = sw;
      }
    }

    result.pathPoints.push(bestHit);
    lastSegmentStart = currentOrigin;
    lastSegmentEnd = bestHit;

    if (hitType === 0) break;

    if (hitType === 5 && hitBoostStrip) {
      result.bankCount += hitBoostStrip.bonusBanks;
      result.boostTriggers.push(bestHit);
      effectiveMaxBounces++;
      lastBoostStripId = hitBoostStrip.id;
      lastPocketPortalId = -1;
      lastPaintedBumperId = -1;
      lastSwitchId = -1;
      currentDir = vecNormalized(hitBoostStrip.direction);
      currentOrigin = vecAdd(bestHit, vecScale(currentDir, 0.01));
      continue;
    }

    if (hitType === 6 && hitPocketPortal) {
      effectiveMaxBounces++;
      result.portalTriggers.push(bestHit);
      result.pathPoints.push(hitPocketPortal.exitPosition);
      lastPocketPortalId = hitPocketPortal.id;
      lastBoostStripId = -1;
      lastPaintedBumperId = -1;
      lastSwitchId = -1;
      currentDir = vecNormalized(hitPocketPortal.exitDirection);
      currentOrigin = vecAdd(hitPocketPortal.exitPosition, vecScale(currentDir, 0.01));
      continue;
    }

    if (hitType === 7 && hitSwitch) {
      const meetsRequirement = result.bankCount >= hitSwitch.requiredBanks;
      let activatedNow = false;
      if (!hitSwitch.isActivated && meetsRequirement) {
        activatedNow = true;
        if (commitToArena) {
          hitSwitch.isActivated = true;
          if (geometry.allSwitchesActivated) {
            if (geometry.openAllGates()) {
              result.gateUnlocked = true;
            }
          }
        }
      }

      if (!hitSwitch.isActivated || activatedNow) {
        result.switchTriggers.push({
          switchId: hitSwitch.id,
          position: hitSwitch.position,
          activated: activatedNow,
          requiredBanks: hitSwitch.requiredBanks,
        });
      }

      // Switches also act as reactive pylons and bounce the slug onward
      result.bankCount++;
      lastSwitchId = hitSwitch.id;
      lastBoostStripId = -1;
      lastPocketPortalId = -1;
      if (bounce === effectiveMaxBounces) break;
      currentDir = vecNormalized(vecReflect(currentDir, bestNormal));
      currentOrigin = vecAdd(bestHit, vecScale(bestNormal, 0.02));
      continue;
    }

    if (hitType === 4 && hitEnemy) {
      let dmg = calculateDamage(result.bankCount);
      if (exp?.quantumSuperposition && checkQuantumCollapse(result.bankCount, true, true).collapsed) {
        dmg *= 3;
        result.quantumCollapsed = true;
      }

      // Phase 7: Enemy Counter-Play evaluation
      let counterBlocked = false;
      if (
        exp?.angleLockedArmor ||
        exp?.mimicDeflector ||
        exp?.tetheredTwins ||
        exp?.absorberSponge ||
        exp?.phaseDodgeGhost ||
        exp?.counterSniper ||
        exp?.comboBossPlates ||
        exp?.gravityAnchor ||
        exp?.mirrorSporePod ||
        exp?.parasiteLeech
      ) {
        const b2Archetype: Batch2EnemyArchetype = exp.phaseDodgeGhost
          ? 'phase_dodge_ghost'
          : exp.angleLockedArmor
            ? 'angle_locked_armor'
            : exp.mimicDeflector
              ? 'mimic_deflector'
              : exp.tetheredTwins
                ? 'tethered_twins'
                : exp.absorberSponge
                  ? 'absorber_sponge'
                  : exp.counterSniper
                    ? 'counter_sniper'
                    : exp.comboBossPlates
                      ? 'combo_boss_plates'
                      : exp.gravityAnchor
                        ? 'gravity_anchor'
                        : exp.mirrorSporePod
                          ? 'mirror_spore_pod'
                          : 'parasite_leech';
        const cp = evaluateEnemyCounterPlay({
          archetype: b2Archetype,
          bankCount: result.bankCount,
          baseDamage: dmg,
          twinAlive: enemies.some((e) => e.id !== hitEnemy.id && e.isAlive),
          spongeHitsAbsorbed: 0,
          bossPlateIndex: result.bankCount % 4,
          isDirectShot: result.bankCount === 0,
        });
        dmg = cp.finalDamage;
        counterBlocked = cp.blocked;
        if (exp.phaseDodgeGhost && cp.blocked && commitToArena) {
          hitEnemy.position = computeGhostBlinkTarget(hitEnemy.position, 1.5);
        }
      }
      let blocked: boolean;
      let killed = false;
      if (commitToArena) {
        const wasAlive = hitEnemy.isAlive;
        const res = counterBlocked
          ? { dealt: 0, wasBlocked: true }
          : hitEnemy.applyDamage(dmg, currentDir, result.bankCount);
        blocked = res.wasBlocked || counterBlocked;
        killed = wasAlive && !hitEnemy.isAlive;
        result.hits.push({
          enemyId: hitEnemy.id,
          damage: res.dealt,
          wasBlockedByShield: blocked,
          position: hitEnemy.position,
          killed,
        });
      } else {
        blocked = hitEnemy.isShotBlocked(currentDir, result.bankCount) || counterBlocked;
        result.hits.push({
          enemyId: hitEnemy.id,
          damage: blocked ? 0 : dmg,
          wasBlockedByShield: blocked,
          position: hitEnemy.position,
          killed: !blocked && dmg >= hitEnemy.hp,
        });
      }

      // 1+ bank shots pierce Grunts so angled ricochets cleave through squads
      if (result.bankCount >= 1 && hitEnemy.archetype === EnemyArchetype.Grunt && !blocked) {
        piercedEnemyIds.add(hitEnemy.id);
        currentOrigin = vecAdd(bestHit, vecScale(currentDir, 0.01));
        bounce--;
        continue;
      }

      break;
    }

    // Wall, closed gate, bumper, or solidified slug bounce
    result.bankCount++;
    lastSwitchId = -1;

    if (hitType === 3) {
      if (hitSlugType === SlugType.BumperInk) {
        // Bouncy BumperInk barrier adds +1 bonus bank and +1 extra bounce!
        result.bankCount++;
        effectiveMaxBounces++;
      } else if (result.bankCount >= 1) {
        // Shatter existing StandardLead wall into radial shrapnel!
        result.shatteredSlugIds.push(hitId);
        if (commitToArena) {
          geometry.removeSolidifiedSlug(hitId);
        }

        const shrapnelRadius = 2.3;
        const shrapnelDamage = 4;
        for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
          const targetEnemy = enemies[eIdx];
          if (!targetEnemy.isAlive) continue;

          const dist = vecDistance(bestHit, targetEnemy.position);
          if (dist <= shrapnelRadius + targetEnemy.radius) {
            let shrapnelDir = vecNormalized(vecSub(targetEnemy.position, bestHit));
            if (vecSqrMagnitude(shrapnelDir) < 1e-6) shrapnelDir = Vec2Up;

            if (commitToArena) {
              const wasAlive = targetEnemy.isAlive;
              const res = targetEnemy.applyDamage(
                shrapnelDamage,
                shrapnelDir,
                result.bankCount,
              );
              const killed = wasAlive && !targetEnemy.isAlive;
              if (!res.wasBlocked && targetEnemy.isAlive) {
                targetEnemy.applyStagger(1.5);
              }
              result.shrapnelHits.push({
                slugId: hitId,
                enemyId: targetEnemy.id,
                damage: res.dealt,
                position: targetEnemy.position,
                killed,
              });
            } else {
              const blocked = targetEnemy.isShotBlocked(shrapnelDir, result.bankCount);
              result.shrapnelHits.push({
                slugId: hitId,
                enemyId: targetEnemy.id,
                damage: blocked ? 0 : shrapnelDamage,
                position: targetEnemy.position,
                killed: !blocked && shrapnelDamage >= targetEnemy.hp,
              });
            }
          }
        }
      }
    }

    if (result.bankCount >= paintBumperThreshold && hitType === 1 && hitIsWallNotGate) {
      if (commitToArena) {
        const bumper = geometry.addPaintedBumper(bestHit);
        result.paintedBumpersCreated.push(bumper);
        lastPaintedBumperId = bumper.id;
      } else {
        result.paintedBumpersCreated.push({ id: -1, position: bestHit, radius: 0.48 });
      }
    }

    if (bounce === effectiveMaxBounces) break;

    piercedEnemyIds.clear();

    // Compute real incidence angle in degrees
    const dot = Math.max(-1, Math.min(1, Math.abs(currentDir.x * bestNormal.x + currentDir.y * bestNormal.y)));
    const angleDeg = Math.round((Math.acos(dot) * 180) / Math.PI);
    result.wallHitAnglesDeg?.push(angleDeg);

    currentDir = vecNormalized(vecReflect(currentDir, bestNormal));

    // Phase 6: Optics & Trajectory Manipulation
    if (exp?.parabolaGravity) {
      currentDir = applyParabolaGravity(currentDir, 0.03);
    }
    if (exp?.refractionLens && result.bankCount === 1) {
      currentDir = applyRefractionLens(currentDir, bestNormal, currentDir).dir;
      result.refractionTriggered = true;
    }
    if (exp?.diffractionGrating && result.bankCount === 2) {
      currentDir = applyDiffractionGrating(currentDir, 15, 3).splitDirs[0] ?? currentDir;
      result.diffractionTriggered = true;
    }
    if (exp?.retroReflector && angleDeg >= 75) {
      currentDir = applyRetroReflector(currentDir, bestNormal).dir;
    }
    if (exp?.tangentSkim && angleDeg >= 70) {
      currentDir = applyTangentSkim(currentDir, 0.08).dir;
      result.tangentSkimTriggered = true;
    }
    if (exp?.focalEllipseMode && options?.focusB) {
      currentDir = applyFocalEllipse(bestHit, options.focusB);
    }
    if (exp?.chordLineShortcut && result.pathPoints.length >= 3) {
      const chord = checkChordLineShortcut(result.pathPoints[0], 0, 1, 1.5);
      if (chord.triggered) result.bankCount += 1;
    }
    if (exp?.goldenRatioDetector && result.pathPoints.length >= 3) {
      const p0 = result.pathPoints[result.pathPoints.length - 3];
      const p1 = result.pathPoints[result.pathPoints.length - 2];
      if (checkGoldenRatio(vecDistance(p0, p1), vecDistance(p1, bestHit)).matched) {
        result.goldenRatioTriggered = true;
      }
    }

    // Phase 8: Reactive Walls & Conductive Puddles
    const wallType: ReactiveWallType | null = exp?.cryoGlassWalls
      ? 'cryo_glass'
      : exp?.magmaCrustWalls
        ? 'magma_crust'
        : exp?.acousticGelPanels
          ? 'acoustic_gel'
          : null;
    if (wallType) {
      const rw = applyReactiveWallHit(wallType, angleDeg, 1);
      result.reactiveWallEffects?.push(rw);
    }
    if (exp?.conductivePuddles && commitToArena) {
      const elec = checkConductivePuddleElectrocution(
        0,
        bestHit,
        2.2,
        enemies.map((e) => ({ id: e.id, pos: e.position, isAlive: e.isAlive })),
        1.5,
      );
      if (elec.electrocutedIds.length > 0) {
        result.electrocutedEnemyIds?.push(...elec.electrocutedIds);
      }
    }

    currentOrigin = vecAdd(bestHit, vecScale(bestNormal, 0.015));
  }

  // Solidify final segment into a persistent defensive barrier (or bouncy BumperInk rail)
  if (commitToArena) {
    let segDir = vecNormalized(vecSub(lastSegmentEnd, lastSegmentStart));
    if (vecSqrMagnitude(segDir) < 1e-6) segDir = Vec2Right;
    // Place defensive slug perpendicular or cleanly along the resting line, length 1.5 units so it genuinely blocks corridors!
    const slugStart = vecSub(lastSegmentEnd, vecScale(segDir, 1.45));
    result.solidifiedSlugCreated = geometry.addSolidifiedSlug(
      slugStart,
      lastSegmentEnd,
      0.5,
      slugType,
    );
  }

  return result;
}

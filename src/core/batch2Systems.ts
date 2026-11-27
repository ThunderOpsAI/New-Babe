import { shortestAngleDeltaDeg } from './expansionPhysics';
import {
  Vec2,
  vecAdd,
  vecCross,
  vecDistance,
  vecDot,
  vecMagnitude,
  vecNormalized,
  vecRotate,
  vecScale,
  vecSub,
} from './math2d';
import { RicochetEventBus } from './ricochetEventBus';

// ============================================================================
// PHASE 6: ADVANCED GEOMETRY, OPTICS & TRAJECTORY MANIPULATION (Items 76–85)
// ============================================================================

/** Item 76: Refraction Lens mid-board zone (22.5° Snell's-law bend without bounce count) */
export function applyRefractionLens(
  dir: Vec2,
  pos: Vec2,
  lensCenter: Vec2,
  lensRadius: number,
  bendDeg = 22.5,
): { dir: Vec2; refracted: boolean } {
  if (vecMagnitude(vecSub(pos, lensCenter)) > lensRadius) {
    return { dir, refracted: false };
  }
  const rotated = vecNormalized(vecRotate(dir, (bendDeg * Math.PI) / 180));
  return { dir: rotated, refracted: true };
}

/** Item 77: Diffraction Grating (>80% power high-angle bank splits into 5 micro-pellets across 30° cone) */
export function applyDiffractionGrating(
  dir: Vec2,
  powerTier: number,
  incidenceAngleDeg: number,
): { splitDirs: Vec2[]; triggered: boolean } {
  if (powerTier <= 0.8 || incidenceAngleDeg < 35) {
    return { splitDirs: [dir], triggered: false };
  }
  const offsetsDeg = [-15, -7.5, 0, 7.5, 15];
  const splitDirs = offsetsDeg.map((deg) =>
    vecNormalized(vecRotate(dir, (deg * Math.PI) / 180)),
  );
  return { splitDirs, triggered: true };
}

/** Item 78: Retro-Reflector corner prism (180° reversal at 2× speed) */
export function applyRetroReflector(
  dir: Vec2,
  speed: number,
): { dir: Vec2; speed: number; callout: string } {
  return {
    dir: { x: -dir.x, y: -dir.y },
    speed: speed * 2,
    callout: '180° REVERSAL!',
  };
}

/** Item 79: Parabola Gravity ceiling strip (downward ballistic gravity arc) */
export function applyParabolaGravity(
  vel: Vec2,
  dt: number,
  gravityAccel = 18.0,
): Vec2 {
  return { x: vel.x, y: vel.y - gravityAccel * dt };
}

/** Item 80: Phase-Shift Delay wall capacitor (1.5s hold with 3-pip countdown) */
export interface PhaseShiftHold {
  readonly id: number;
  readonly pos: Vec2;
  readonly releaseDir: Vec2;
  readonly speed: number;
  remainingSec: number;
}

export class PhaseShiftDelayQueue {
  private holds: PhaseShiftHold[] = [];
  private nextId = 1;

  enqueue(pos: Vec2, releaseDir: Vec2, speed: number, delaySec = 1.5): PhaseShiftHold {
    const hold: PhaseShiftHold = {
      id: this.nextId++,
      pos,
      releaseDir: vecNormalized(releaseDir),
      speed,
      remainingSec: delaySec,
    };
    this.holds.push(hold);
    return hold;
  }

  tick(dt: number): PhaseShiftHold[] {
    const released: PhaseShiftHold[] = [];
    const active: PhaseShiftHold[] = [];
    for (const h of this.holds) {
      h.remainingSec -= dt;
      if (h.remainingSec <= 0) {
        released.push(h);
      } else {
        active.push(h);
      }
    }
    this.holds = active;
    return released;
  }

  getActiveHolds(): readonly PhaseShiftHold[] {
    return this.holds;
  }

  getPipCount(hold: PhaseShiftHold): number {
    if (hold.remainingSec > 1.0) return 3;
    if (hold.remainingSec > 0.5) return 2;
    return hold.remainingSec > 0 ? 1 : 0;
  }
}

/** Item 81: Chord-Line Shortcut (2 hits on curved wall within 0.2s -> secant slash) */
export function checkChordLineShortcut(
  firstHitTimeSec: number,
  secondHitTimeSec: number,
  p1: Vec2,
  p2: Vec2,
): { triggered: boolean; secantStart: Vec2; secantEnd: Vec2; callout?: string } {
  const dt = Math.abs(secondHitTimeSec - firstHitTimeSec);
  if (dt <= 0.2) {
    return { triggered: true, secantStart: p1, secantEnd: p2, callout: 'SECANT SLASH!' };
  }
  return { triggered: false, secantStart: p1, secantEnd: p2 };
}

/** Item 82: Tangent Skim accelerator (within 5° of tangent slingshots 90° around pillar) */
export function applyTangentSkim(
  dir: Vec2,
  normalFromPillar: Vec2,
): { dir: Vec2; slingshotted: boolean } {
  const nDir = vecNormalized(dir);
  const nNorm = vecNormalized(normalFromPillar);
  const d = Math.abs(vecDot(nDir, nNorm));
  const angleFromTangentDeg = Math.abs(90 - (Math.acos(Math.min(1, d)) * 180) / Math.PI);
  if (angleFromTangentDeg <= 5) {
    // Choose CW vs CCW 90° rotation so projectile slingshots around the pillar, not into it
    const cross = vecCross(nNorm, nDir);
    const angleRad = cross >= 0 ? -Math.PI / 2 : Math.PI / 2;
    return { dir: vecNormalized(vecRotate(nDir, angleRad)), slingshotted: true };
  }
  return { dir, slingshotted: false };
}

/** Item 83: Golden Ratio bounce detector (1:1.618 ±5% -> ×4 multiplier) */
export function checkGoldenRatio(leg1Len: number, leg2Len: number): {
  matched: boolean;
  ratio: number;
  multiplier: number;
} {
  if (leg1Len <= 0.001 || leg2Len <= 0.001) {
    return { matched: false, ratio: 0, multiplier: 1 };
  }
  const ratio = Math.max(leg1Len, leg2Len) / Math.min(leg1Len, leg2Len);
  const phi = 1.618;
  const matched = Math.abs(ratio - phi) / phi <= 0.05;
  return { matched, ratio, multiplier: matched ? 4 : 1 };
}

/** Item 84: Focal Ellipse arena mode (firing through Focus A & banking guarantees Focus B) */
export function applyFocalEllipse(bouncePos: Vec2, focusB: Vec2): Vec2 {
  return vecNormalized(vecSub(focusB, bouncePos));
}

/** Item 85: Vector Averaging dual-launcher mode */
export function applyVectorAveraging(dirA: Vec2, dirB: Vec2): {
  fusedDir: Vec2;
  callout: string;
} {
  const sum = vecAdd(vecNormalized(dirA), vecNormalized(dirB));
  const fusedDir = vecMagnitude(sum) > 0.0001 ? vecNormalized(sum) : vecNormalized(dirA);
  return { fusedDir, callout: 'VECTOR FUSION!' };
}

// ============================================================================
// PHASE 7: ENEMY COUNTER-PLAY & TACTICAL TARGET ARCHETYPES (Items 86–95)
// ============================================================================

export type Batch2EnemyArchetype =
  | 'angle_locked_armor'
  | 'mimic_deflector'
  | 'tethered_twins'
  | 'absorber_sponge'
  | 'phase_dodge_ghost'
  | 'counter_sniper'
  | 'combo_boss_plates'
  | 'gravity_anchor'
  | 'mirror_spore_pod'
  | 'parasite_leech';

export interface CounterPlayHitContext {
  readonly archetype: Batch2EnemyArchetype;
  readonly incomingDir: Vec2;
  readonly bankCount: number;
  readonly baseDamage: number;
  readonly hitAfterSuperElastic?: boolean;
  readonly twinPartnerHitPrevLeg?: boolean;
  readonly plateIndex?: 1 | 2 | 3;
  readonly expectedPlateIndex?: 1 | 2 | 3;
  readonly hitPredictedGhostMarker?: boolean;
  readonly isOppositeWallBank?: boolean;
  readonly bouncedSameVertexTwice?: boolean;
}

export interface CounterPlayResult {
  readonly finalDamage: number;
  readonly blocked: boolean;
  readonly callout?: string;
  readonly spongeScaleDelta?: number;
  readonly spawnChaffBumperRadius?: number;
  readonly retaliationLaserTriggered?: boolean;
}

/** Item 91: Counter-Sniper visited vertex tracker */
export class CounterSniperTracker {
  private visitedVertices: Vec2[] = [];

  recordVertex(v: Vec2, repeatRadius = 0.75): { repeated: boolean; lockedVertex: Vec2 } {
    const repeated = this.visitedVertices.some((prev) => vecDistance(prev, v) <= repeatRadius);
    if (!repeated) {
      this.visitedVertices.push(v);
    }
    return { repeated, lockedVertex: v };
  }

  reset(): void {
    this.visitedVertices = [];
  }
}

export function evaluateEnemyCounterPlay(ctx: CounterPlayHitContext): CounterPlayResult {
  switch (ctx.archetype) {
    case 'angle_locked_armor': {
      if (ctx.incomingDir.y > 0) {
        return { finalDamage: 0, blocked: true };
      }
      return { finalDamage: ctx.baseDamage, blocked: false, callout: 'SHIELD BYPASSED!' };
    }
    case 'mimic_deflector': {
      if (ctx.bankCount < 2) {
        return { finalDamage: 0, blocked: true };
      }
      return { finalDamage: Math.round(ctx.baseDamage * 1.5), blocked: false, callout: 'FLANK BANK!' };
    }
    case 'tethered_twins': {
      if (!ctx.twinPartnerHitPrevLeg) {
        return { finalDamage: 0, blocked: true };
      }
      return { finalDamage: ctx.baseDamage * 2, blocked: false, callout: 'TWIN SEVER!' };
    }
    case 'absorber_sponge': {
      if (ctx.bankCount <= 1) {
        return { finalDamage: 0, blocked: true, spongeScaleDelta: 0.25 };
      }
      if (ctx.bankCount >= 3) {
        return { finalDamage: ctx.baseDamage * 2, blocked: false, callout: 'OVERPRESSURE!' };
      }
      return { finalDamage: ctx.baseDamage, blocked: false };
    }
    case 'phase_dodge_ghost': {
      return {
        finalDamage: ctx.baseDamage,
        blocked: false,
        callout: ctx.hitPredictedGhostMarker ? 'READ LIKE A BOOK!' : undefined,
      };
    }
    case 'counter_sniper': {
      if (ctx.bouncedSameVertexTwice) {
        return {
          finalDamage: 0,
          blocked: true,
          retaliationLaserTriggered: true,
          callout: 'RETALIATION LASER!',
        };
      }
      return { finalDamage: ctx.baseDamage, blocked: false };
    }
    case 'combo_boss_plates': {
      if (ctx.plateIndex !== ctx.expectedPlateIndex) {
        return { finalDamage: 0, blocked: true };
      }
      return {
        finalDamage: ctx.baseDamage,
        blocked: false,
        callout: ctx.plateIndex === 3 ? 'ARMOR CRACKED!' : undefined,
      };
    }
    case 'gravity_anchor': {
      if (!ctx.hitAfterSuperElastic) {
        return { finalDamage: Math.round(ctx.baseDamage * 0.5), blocked: false };
      }
      return { finalDamage: ctx.baseDamage, blocked: false, callout: 'DRAG BROKEN!' };
    }
    case 'mirror_spore_pod': {
      return {
        finalDamage: ctx.baseDamage,
        blocked: false,
        spawnChaffBumperRadius: 80,
        callout: 'IMPROVISED BUMPER!',
      };
    }
    case 'parasite_leech': {
      if (!ctx.isOppositeWallBank) {
        return { finalDamage: 0, blocked: true };
      }
      return { finalDamage: ctx.baseDamage, blocked: false, callout: 'WALL PURGED!' };
    }
  }
}

/** Item 90: Phase-Dodge Ghost blinks 40px sideways on fire input */
export function computeGhostBlinkTarget(pos: Vec2, blinkDistance = 40): Vec2 {
  return { x: pos.x + blinkDistance, y: pos.y };
}

/** Item 95: Parasite Leech randomizes bounce angles ±20° deterministically */
export function applyParasiteLeechJitter(dir: Vec2, jitterNormMinus1To1: number): Vec2 {
  const rad = (jitterNormMinus1To1 * 20 * Math.PI) / 180;
  return vecNormalized(vecRotate(dir, rad));
}

// ============================================================================
// PHASE 8: DYNAMIC BOARD SURFACES, WEATHER & ARENA EVOLUTION (Items 96–105)
// ============================================================================

export type ReactiveWallType = 'cryo_glass' | 'magma_crust' | 'acoustic_gel';

export interface ReactiveWallResult {
  readonly speedMultiplier: number;
  readonly shattered: boolean;
  readonly passThrough: boolean;
  readonly fireTrailSec: number;
}

export function applyReactiveWallHit(
  wallType: ReactiveWallType,
  hitCount: number,
  incomingSpeed: number,
): ReactiveWallResult {
  switch (wallType) {
    case 'cryo_glass':
      if (hitCount === 1) {
        return { speedMultiplier: 1.05, shattered: false, passThrough: false, fireTrailSec: 0 };
      }
      return { speedMultiplier: 1.0, shattered: true, passThrough: true, fireTrailSec: 0 };
    case 'magma_crust':
      return { speedMultiplier: 1.0, shattered: false, passThrough: false, fireTrailSec: 3.0 };
    case 'acoustic_gel':
      return {
        speedMultiplier: 1.0,
        shattered: false,
        passThrough: incomingSpeed >= 18,
        fireTrailSec: 0,
      };
  }
}

export interface ArenaEvolutionState {
  turnCount: number;
  perimeterShrinkPx: number;
  turntableAngleDeg: number;
  pendulumPhaseSec: number;
  labyrinthOpen: boolean;
  blackoutFlareVertices: Array<{ pos: Vec2; radiusPx: number; alpha: number }>;
}

export function createArenaEvolutionState(): ArenaEvolutionState {
  return {
    turnCount: 0,
    perimeterShrinkPx: 0,
    turntableAngleDeg: 0,
    pendulumPhaseSec: 0,
    labyrinthOpen: false,
    blackoutFlareVertices: [],
  };
}

export function stepArenaEvolution(
  state: ArenaEvolutionState,
  dt: number,
  options: { turntableEnabled: boolean; pendulumEnabled: boolean },
): ArenaEvolutionState {
  const nextTurntable = options.turntableEnabled
    ? (state.turntableAngleDeg + 15 * dt) % 360
    : state.turntableAngleDeg;
  const nextPendulum = options.pendulumEnabled
    ? (state.pendulumPhaseSec + dt) % 3.0
    : state.pendulumPhaseSec;
  const nextFlares = state.blackoutFlareVertices
    .map((f) => ({ ...f, alpha: Math.max(0, f.alpha - dt * 0.5) }))
    .filter((f) => f.alpha > 0.02);
  return {
    ...state,
    turntableAngleDeg: nextTurntable,
    pendulumPhaseSec: nextPendulum,
    blackoutFlareVertices: nextFlares,
  };
}

/** Item 99: Shifting Labyrinth toggles hydraulic pillars on Triple Bank+ */
export function toggleShiftingLabyrinth(
  state: ArenaEvolutionState,
  bankCount: number,
): { state: ArenaEvolutionState; toggled: boolean; callout?: string } {
  if (bankCount < 3) {
    return { state, toggled: false };
  }
  return {
    state: { ...state, labyrinthOpen: !state.labyrinthOpen },
    toggled: true,
    callout: 'LANE UNLOCKED!',
  };
}

/** Item 100: Conductive Water Puddles electrocute targets in puddle when overcharged bank skims over */
export function checkConductivePuddleElectrocution(
  puddleCenter: Vec2,
  puddleRadius: number,
  shotPoints: readonly Vec2[],
  isOvercharged: boolean,
  targetPositions: readonly { id: number; pos: Vec2 }[],
): { electrocutedIds: number[]; callout?: string } {
  if (!isOvercharged) return { electrocutedIds: [] };
  const skimmed = shotPoints.some((p) => vecDistance(p, puddleCenter) <= puddleRadius);
  if (!skimmed) return { electrocutedIds: [] };
  const electrocutedIds = targetPositions
    .filter((t) => vecDistance(t.pos, puddleCenter) <= puddleRadius)
    .map((t) => t.id);
  return {
    electrocutedIds,
    callout: electrocutedIds.length > 0 ? 'CONDUCTIVE SURGE!' : undefined,
  };
}

/** Item 104: Blackout Fog 60px magnesium-flare flash at wall-bounce vertices */
export function recordBlackoutFlare(
  state: ArenaEvolutionState,
  vertex: Vec2,
): ArenaEvolutionState {
  return {
    ...state,
    blackoutFlareVertices: [
      ...state.blackoutFlareVertices.slice(-11),
      { pos: vertex, radiusPx: 60, alpha: 1.0 },
    ],
  };
}

export function advanceTurnEvolution(
  state: ArenaEvolutionState,
  collapsingPerimeterEnabled: boolean,
): ArenaEvolutionState {
  const nextTurn = state.turnCount + 1;
  const shrink =
    collapsingPerimeterEnabled && nextTurn % 5 === 0
      ? state.perimeterShrinkPx + 30
      : state.perimeterShrinkPx;
  return {
    ...state,
    turnCount: nextTurn,
    perimeterShrinkPx: shrink,
  };
}

/** Item 105: Quantum Superposition collapse check */
export function checkQuantumCollapse(
  hitNodeA: boolean,
  hitNodeB: boolean,
  baseDamage: number,
): { collapsed: boolean; damage: number; callout?: string } {
  if (hitNodeA && hitNodeB) {
    return { collapsed: true, damage: baseDamage * 3, callout: 'WAVEFORM COLLAPSED!' };
  }
  return { collapsed: false, damage: 0 };
}

// ============================================================================
// PHASE 9: RISK/REWARD ECONOMY, MODIFIERS & TACTICAL LOADOUTS (Items 106–115)
// ============================================================================

export type RouletteState = 'gold_500' | 'blue_split' | 'green_shield' | 'red_bomb';
const ROULETTE_ORDER: readonly RouletteState[] = ['gold_500', 'blue_split', 'green_shield', 'red_bomb'];

export interface RiskRewardEconomyState {
  calledWallId: number | null;
  calledTargetId: number | null;
  doubleOrNothingPrimed: boolean;
  rouletteState: RouletteState;
  craftedDualElement: string | null;
  craftedRoundsLeft: number;
  barrelHeat: number; // 0..100
  lastLaunchAngleDeg: number | null;
  activeBountyTitle: string;
  bountyRemainingSec: number;
  bountyCompleted: boolean;
  spareCoinPos: Vec2 | null;
}

export function createRiskRewardEconomyState(): RiskRewardEconomyState {
  return {
    calledWallId: null,
    calledTargetId: null,
    doubleOrNothingPrimed: false,
    rouletteState: 'gold_500',
    craftedDualElement: null,
    craftedRoundsLeft: 0,
    barrelHeat: 0,
    lastLaunchAngleDeg: null,
    activeBountyTitle: 'Land a 3+ Wall Bank',
    bountyRemainingSec: 30,
    bountyCompleted: false,
    spareCoinPos: null,
  };
}

export function evaluateCalledPocket(
  state: RiskRewardEconomyState,
  hitWallId: number,
  killedTargetId: number,
  baseScore: number,
): { hit: boolean; score: number; callout?: string } {
  if (state.calledWallId === hitWallId && state.calledTargetId === killedTargetId) {
    return { hit: true, score: baseScore * 3, callout: 'CALLED SHOT! ×3' };
  }
  return { hit: false, score: baseScore };
}

/** Item 107: Double-or-Nothing skip-turn super-compression (4->8 max bounces, +100% DMG/bounce) */
export function primeDoubleOrNothing(state: RiskRewardEconomyState): RiskRewardEconomyState {
  return { ...state, doubleOrNothingPrimed: true };
}

/** Item 108: Ricochet Roulette cycling & impact resolution */
export function cycleRouletteState(current: RouletteState): RouletteState {
  const idx = ROULETTE_ORDER.indexOf(current);
  return ROULETTE_ORDER[(idx + 1) % ROULETTE_ORDER.length];
}

export function resolveRouletteImpact(state: RouletteState): {
  bonusGold: number;
  splitShot: boolean;
  grantShield: boolean;
  detonateBomb: boolean;
} {
  return {
    bonusGold: state === 'gold_500' ? 500 : 0,
    splitShot: state === 'blue_split',
    grantShield: state === 'green_shield',
    detonateBomb: state === 'red_bomb',
  };
}

/** Item 109: Ammo Crafting dual-element fusion for next 3 rounds */
export function craftDualElement(
  state: RiskRewardEconomyState,
  elementA: string,
  elementB: string,
): RiskRewardEconomyState {
  return {
    ...state,
    craftedDualElement: `${elementA}+${elementB}`,
    craftedRoundsLeft: 3,
  };
}

/** Item 110: Glass Cannon stance (-30% hitbox tolerance, +2x multiplier per bounce past 2nd) */
export function applyGlassCannonModifier(
  bankCount: number,
  baseMultiplier: number,
  enabled: boolean,
): { hitboxScale: number; multiplier: number } {
  if (!enabled) return { hitboxScale: 1.0, multiplier: baseMultiplier };
  const extra = bankCount > 2 ? (bankCount - 2) * 2 : 0;
  return { hitboxScale: 0.7, multiplier: baseMultiplier + extra };
}

/** Item 111: Bounty Contract 30s ticker */
export function tickBountyContract(
  state: RiskRewardEconomyState,
  dt: number,
  bankCountThisShot: number,
): RiskRewardEconomyState {
  if (bankCountThisShot >= 3 && !state.bountyCompleted) {
    return { ...state, bountyCompleted: true };
  }
  const nextSec = state.bountyRemainingSec - dt;
  if (nextSec <= 0) {
    return {
      ...state,
      bountyRemainingSec: 30,
      bountyCompleted: false,
    };
  }
  return { ...state, bountyRemainingSec: nextSec };
}

/** Item 112: Spare Change coin toss auto-deflect after 2+ banks */
export function checkSpareChangeDeflect(
  coinPos: Vec2 | null,
  shotPos: Vec2,
  bankCount: number,
  nearestWeakSpot: Vec2,
): { deflected: boolean; newDir?: Vec2; callout?: string } {
  if (!coinPos || bankCount < 2) return { deflected: false };
  if (vecDistance(coinPos, shotPos) <= 0.9) {
    return {
      deflected: true,
      newDir: vecNormalized(vecSub(nearestWeakSpot, coinPos)),
      callout: 'COIN RICOCHET!',
    };
  }
  return { deflected: false };
}

export function applyHeatSinkBounce(barrelHeat: number, bankCount: number): number {
  if (bankCount === 0) {
    return Math.min(100, barrelHeat + 25);
  }
  return Math.max(0, barrelHeat - 25 * bankCount);
}

/** Item 114: Salvage Magnet 1s post-shot loot vacuum trail */
export function collectSalvageMagnetLoot(
  trailPoints: readonly Vec2[],
  bankCount: number,
  lootPositions: readonly { id: number; pos: Vec2 }[],
  vacuumRadius = 1.8,
): number[] {
  if (bankCount < 3 || trailPoints.length < 2) return [];
  return lootPositions
    .filter((l) => trailPoints.some((pt) => vecDistance(pt, l.pos) <= vacuumRadius))
    .map((l) => l.id);
}

/** Item 115: Drafting Slipstream with proper 360° wraparound handling */
export function checkDraftingSlipstream(
  prevAngleDeg: number | null,
  currentAngleDeg: number,
): { active: boolean; speedMultiplier: number; callout?: string } {
  if (prevAngleDeg === null) {
    return { active: false, speedMultiplier: 1 };
  }
  const diff = shortestAngleDeltaDeg(prevAngleDeg, currentAngleDeg);
  if (diff <= 10) {
    return { active: true, speedMultiplier: 1.3, callout: 'SLIPSTREAM BOOST!' };
  }
  return { active: false, speedMultiplier: 1 };
}

// ============================================================================
// PHASE 10: TELEMETRY, ACCESSIBILITY, REPLAYABILITY & JUICE (Items 116–125)
// ============================================================================

/** Item 116: Holographic Protractor HUD readout */
export function formatHolographicProtractor(inDeg: number, outDeg: number): string {
  return `In: ${Math.round(inDeg)}° | Out: ${Math.round(outDeg)}°`;
}

/** Item 117: 12-Char Seed Share encode/decode with strict /^[0-9A-Z]{12}$/ validation */
export function encodePuzzleSeed12(
  wallCount: number,
  targetCount: number,
  parBanks: number,
  verifiedPossible = true,
  salt = 42,
): string {
  const w = Math.max(0, Math.min(46655, Math.floor(wallCount))).toString(36).padStart(3, '0');
  const t = Math.max(0, Math.min(46655, Math.floor(targetCount))).toString(36).padStart(3, '0');
  const p = Math.max(0, Math.min(1295, Math.floor(parBanks))).toString(36).padStart(2, '0');
  const v = verifiedPossible ? '1' : '0';
  const s = Math.max(0, Math.min(46655, Math.floor(salt))).toString(36).padStart(3, '0');
  return `${w}${t}${p}${v}${s}`.toUpperCase().slice(0, 12);
}

export function decodePuzzleSeed12(seed: string): {
  wallCount: number;
  targetCount: number;
  parBanks: number;
  verifiedPossible: boolean;
  valid: boolean;
} {
  if (!/^[0-9A-Z]{12}$/.test(seed)) {
    return { wallCount: 0, targetCount: 0, parBanks: 0, verifiedPossible: false, valid: false };
  }
  const wallCount = parseInt(seed.slice(0, 3), 36);
  const targetCount = parseInt(seed.slice(3, 6), 36);
  const parBanks = parseInt(seed.slice(6, 8), 36);
  const verifiedPossible = seed[8] === '1';
  const valid = !Number.isNaN(wallCount) && !Number.isNaN(targetCount) && !Number.isNaN(parBanks);
  return { wallCount, targetCount, parBanks, verifiedPossible, valid };
}

/** Item 118: Ghost Rival comparison */
export function compareGhostRival(yourBanks: number, rivalBanks: number): string {
  return `Your Banks: ${yourBanks} vs Rival Banks: ${rivalBanks}`;
}

/** Item 119: Dynamic Camera Micro-Drift */
export function computeCameraMicroDrift(
  activeVertex: Vec2,
  bankCount: number,
): { offsetPx: Vec2; zoomMultiplier: number } {
  if (bankCount < 2) {
    return { offsetPx: { x: 0, y: 0 }, zoomMultiplier: 1.0 };
  }
  const dir = vecMagnitude(activeVertex) > 0.001 ? vecNormalized(activeVertex) : { x: 0, y: 0 };
  const shift = Math.min(12, 8 + (bankCount - 2) * 2);
  const zoomMultiplier = 1 + (bankCount - 1) * 0.03;
  return {
    offsetPx: vecScale(dir, shift),
    zoomMultiplier,
  };
}

/** Item 121: Post-Match Heatmap zone tracker */
export function getFavoritePocketZone(wallHits: readonly number[]): {
  zoneIndex: number;
  hits: number;
  badge: string;
} {
  let bestIdx = 0;
  let bestHits = -1;
  wallHits.forEach((h, idx) => {
    if (h > bestHits) {
      bestHits = h;
      bestIdx = idx;
    }
  });
  return { zoneIndex: bestIdx, hits: Math.max(0, bestHits), badge: 'FAVORITE POCKET' };
}

/** Item 122: Slow-Mo Bullet-Time Inspect (holding C in flight -> 20% speed) */
export function stepSlowMoInspect(
  holdingC: boolean,
  focusGauge: number,
  dt: number,
): { timeScale: number; focusGauge: number } {
  if (holdingC && focusGauge > 0) {
    return { timeScale: 0.2, focusGauge: Math.max(0, focusGauge - dt * 35) };
  }
  return { timeScale: 1.0, focusGauge: Math.min(100, focusGauge + dt * 15) };
}

/** Item 123: Shatter-Frame overkill finisher */
export function shouldTriggerShatterFrame(
  isFinalStageTarget: boolean,
  killed: boolean,
  bankCount: number,
): { triggered: boolean; callout?: string } {
  if (isFinalStageTarget && killed && bankCount >= 4) {
    return { triggered: true, callout: 'GEOMETRIC OVERKILL!' };
  }
  return { triggered: false };
}

/** Item 124: Training Dojo / Angle Calibration Drill */
export function evaluateDojoAttempt(
  requiredBanks: number,
  actualBanks: number,
  hitTarget: boolean,
  currentIq: number,
): { passed: boolean; geometryIq: number; label: string } {
  const passed = hitTarget && actualBanks === requiredBanks;
  const geometryIq = Math.max(60, Math.min(200, currentIq + (passed ? 8 : -3)));
  return {
    passed,
    geometryIq,
    label: `${requiredBanks}-Bank Only!`,
  };
}

/** Emit Batch 2 announcer event onto the shared RicochetEventBus */
export function emitBatch2Callout(
  bus: RicochetEventBus,
  title: string,
  subtitle: string,
  anchorSimPos: Vec2,
  tier: 'special' | 'mega' | 'warning' = 'special',
): void {
  bus.emit('onAnnouncer', {
    title,
    subtitle,
    tier,
    anchorSimPos,
    isBanner: tier === 'mega',
  });
}

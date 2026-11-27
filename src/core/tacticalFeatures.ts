import { Vec2, vecDistance } from './math2d';
import { ShotResult } from './shotSimulator';

export type AnnouncerTier = 'double' | 'triple' | 'quad' | 'mega';

export interface ChainCalloutData {
  readonly title: string;
  readonly subtitle: string;
  readonly tier: AnnouncerTier;
  readonly bankCount: number;
  readonly totalDamage: number;
  readonly anchorSimPos: Vec2;
}

export const TACTICAL_PING_DURATION_SEC = 12.0;
export const TACTICAL_PING_FADE_SEC = 2.5;
export const TACTICAL_PING_DISMISS_RADIUS = 0.85;
export const TACTICAL_PING_COOLDOWN_SEC = 1.5;

/**
 * Clamps a 2D simulation point cleanly inside the playable table perimeter.
 */
export function clampPingPosition(
  pos: Vec2,
  tableHalfW: number,
  tableHalfH: number,
  margin = 0.55,
): Vec2 {
  const maxX = Math.max(0.5, tableHalfW - margin);
  const maxY = Math.max(0.5, tableHalfH - margin);
  return {
    x: Math.max(-maxX, Math.min(maxX, pos.x)),
    y: Math.max(-maxY, Math.min(maxY, pos.y)),
  };
}

/**
 * Returns true if the player right-clicked close enough to an existing ping to toggle it off.
 */
export function shouldDismissPing(
  existingPos: Vec2 | null,
  clickPos: Vec2,
  threshold = TACTICAL_PING_DISMISS_RADIUS,
): boolean {
  if (!existingPos) return false;
  return vecDistance(existingPos, clickPos) <= threshold;
}

/**
 * Computes the holographic opacity [0..1] for a temporary Tactical Ping based on age.
 */
export function computePingOpacity(
  ageSec: number,
  durationSec = TACTICAL_PING_DURATION_SEC,
  fadeSec = TACTICAL_PING_FADE_SEC,
): number {
  if (ageSec < 0) return 1;
  if (ageSec >= durationSec) return 0;
  const remaining = durationSec - ageSec;
  if (remaining >= fadeSec) return 1;
  return Math.max(0, Math.min(1, remaining / Math.max(0.001, fadeSec)));
}

/**
 * Determines the primary target world point (in 2D sim coordinates) for a shot callout.
 * Priority: damaging enemy hit -> any enemy hit -> activated switch -> shrapnel hit -> final path point.
 */
export function resolveShotTargetPosition(result: ShotResult): Vec2 {
  const damagingHit = [...result.hits].reverse().find((h) => !h.wasBlockedByShield && h.damage > 0);
  if (damagingHit) return damagingHit.position;

  if (result.hits.length > 0) {
    return result.hits[result.hits.length - 1].position;
  }

  const activatedSwitch = result.switchTriggers.find((s) => s.activated);
  if (activatedSwitch) return activatedSwitch.position;

  if (result.shrapnelHits.length > 0) {
    return result.shrapnelHits[0].position;
  }

  if (result.pathPoints.length > 0) {
    return result.pathPoints[result.pathPoints.length - 1];
  }

  return { x: 0, y: 0 };
}

/**
 * Evaluates whether a fired shot qualifies for an audio-visual high-chain callout.
 * Returns null for direct (0-bank) or single-bank (1-bank) shots.
 */
export function evaluateChainCallout(result: ShotResult): ChainCalloutData | null {
  if (result.bankCount < 2) return null;

  let totalDamage = 0;
  for (const hit of result.hits) totalDamage += hit.damage;
  for (const shrap of result.shrapnelHits) totalDamage += shrap.damage;

  const anchorSimPos = resolveShotTargetPosition(result);

  if (result.bankCount === 2) {
    return {
      title: 'Double Bank',
      subtitle: 'Multiplier x2',
      tier: 'double',
      bankCount: 2,
      totalDamage,
      anchorSimPos,
    };
  }

  if (result.bankCount === 3) {
    return {
      title: 'Triple Bank',
      subtitle: 'Multiplier x3',
      tier: 'triple',
      bankCount: 3,
      totalDamage,
      anchorSimPos,
    };
  }

  if (result.bankCount === 4) {
    return {
      title: 'Quad Bank',
      subtitle: 'Multiplier x4',
      tier: 'quad',
      bankCount: 4,
      totalDamage,
      anchorSimPos,
    };
  }

  return {
    title: 'Mega Bank',
    subtitle: `Multiplier x${result.bankCount}`,
    tier: 'mega',
    bankCount: result.bankCount,
    totalDamage,
    anchorSimPos,
  };
}

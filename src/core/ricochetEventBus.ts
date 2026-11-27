import { Vec2 } from './math2d';
import { AnnouncerTier } from './tacticalFeatures';

export interface AimUpdateEvent {
  readonly origin: Vec2;
  readonly direction: Vec2;
  readonly trajectoryPoints: readonly Vec2[];
  readonly predictedBanks: number;
  readonly predictedDamage: number;
  readonly angleDeg: number;
  readonly powerTier: number;
  readonly spinEnglish: number;
}

export interface LaunchEvent {
  readonly origin: Vec2;
  readonly direction: Vec2;
  readonly payload: string;
  readonly powerTier: number;
  readonly spinEnglish: number;
  readonly overcharged: boolean;
  readonly timeDilated: boolean;
}

export interface WallBounceEvent {
  readonly vertex: Vec2;
  readonly incidenceAngleDeg: number;
  readonly wallId: number;
  readonly wallKind: string;
  readonly bounceIndex: number;
}

export interface TargetHitEvent {
  readonly enemyId: number;
  readonly position: Vec2;
  readonly damage: number;
  readonly bankCount: number;
  readonly distanceTraveled: number;
  readonly killed: boolean;
  readonly wasBackstab: boolean;
}

export interface ShotEndEvent {
  readonly shotNumber: number;
  readonly bankCount: number;
  readonly totalDamage: number;
  readonly totalDistance: number;
  readonly kills: number;
  readonly pathPoints: readonly Vec2[];
  readonly vertexAnglesDeg: readonly number[];
  readonly styleGrade: string;
  readonly bonusScore: number;
}

export interface AnnouncerEvent {
  readonly title: string;
  readonly subtitle: string;
  readonly tier: AnnouncerTier | 'special' | 'warning';
  readonly anchorSimPos: Vec2;
  readonly totalDamage?: number;
  readonly isBanner?: boolean;
  readonly tiltDeg?: number;
}

export interface RicochetEventMap {
  onAimUpdate: AimUpdateEvent;
  onLaunch: LaunchEvent;
  onWallBounce: WallBounceEvent;
  onTargetHit: TargetHitEvent;
  onShotEnd: ShotEndEvent;
  onAnnouncer: AnnouncerEvent;
}

type Listener<T> = (payload: T) => void;

/**
 * Phase 0: Shared, typed Ricochet & Trajectory Event Bus.
 * Decouples aiming overlays, physics modifiers, combo evaluators, audio stings,
 * and floating callouts from the core render loop.
 */
export class RicochetEventBus {
  private readonly listeners: {
    [K in keyof RicochetEventMap]: Set<Listener<RicochetEventMap[K]>>;
  } = {
    onAimUpdate: new Set(),
    onLaunch: new Set(),
    onWallBounce: new Set(),
    onTargetHit: new Set(),
    onShotEnd: new Set(),
    onAnnouncer: new Set(),
  };

  on<K extends keyof RicochetEventMap>(
    event: K,
    listener: Listener<RicochetEventMap[K]>,
  ): () => void {
    this.listeners[event].add(listener);
    return () => {
      this.listeners[event].delete(listener);
    };
  }

  emit<K extends keyof RicochetEventMap>(event: K, payload: RicochetEventMap[K]): void {
    for (const listener of this.listeners[event]) {
      listener(payload);
    }
  }

  clear(): void {
    (Object.keys(this.listeners) as Array<keyof RicochetEventMap>).forEach((k) => {
      this.listeners[k].clear();
    });
  }
}

import { ArenaGeometry } from './arenaGeometry';
import {
  Vec2,
  Vec2Down,
  distancePointToSegment,
  vecAdd,
  vecDistance,
  vecDot,
  vecNormalized,
  vecRotate,
  vecScale,
  vecSqrMagnitude,
  vecSub,
} from './math2d';

export enum EnemyArchetype {
  Grunt = 'Grunt',
  FrontShieldKnight = 'FrontShieldKnight',
  Demolisher = 'Demolisher',
  CrownBoss = 'CrownBoss',
}

export type EnemyZone = 'inner' | 'outer';

export class EnemyAgent {
  readonly id: number;
  readonly archetype: EnemyArchetype;
  readonly zone: EnemyZone;
  readonly radius: number;
  readonly maxHp: number;
  readonly chewDuration: number;
  readonly speedMultiplier: number;

  position: Vec2;
  facing: Vec2;
  hp: number;
  chewProgress = 0;
  chewingSlugId: number | null = null;
  staggerTimer = 0;

  constructor(
    id: number,
    archetype: EnemyArchetype,
    position: Vec2,
    facing: Vec2,
    maxHp = 3,
    radius = 0.44,
    zone: EnemyZone = 'inner',
    chewDuration = 0.85,
  ) {
    this.id = id;
    this.archetype = archetype;
    this.zone = zone;
    this.position = position;
    const norm = vecNormalized(facing);
    this.facing = vecSqrMagnitude(norm) > 0 ? norm : Vec2Down;
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.radius = radius;
    this.chewDuration = chewDuration > 0 ? chewDuration : 0.85;
    this.speedMultiplier =
      archetype === EnemyArchetype.Grunt
        ? 1.15
        : archetype === EnemyArchetype.Demolisher
          ? 0.92
          : archetype === EnemyArchetype.CrownBoss
            ? 0.72
            : 0.95;
  }

  get isAlive(): boolean {
    return this.hp > 0;
  }

  get isStaggered(): boolean {
    return this.staggerTimer > 0;
  }

  applyStagger(duration = 1.5): void {
    if (!this.isAlive || duration <= 0) return;
    this.staggerTimer = Math.max(this.staggerTimer, duration);
  }

  isBlockedByFrontShield(incomingShotDir: Vec2, bankCount: number): boolean {
    if (this.archetype !== EnemyArchetype.FrontShieldKnight) return false;
    if (
      bankCount === 0 &&
      vecDot(vecNormalized(incomingShotDir), vecNormalized(this.facing)) < -0.25
    ) {
      return true;
    }
    return false;
  }

  isShotBlocked(incomingShotDir: Vec2, bankCount: number): boolean {
    if (this.isBlockedByFrontShield(incomingShotDir, bankCount)) return true;
    if (this.archetype === EnemyArchetype.CrownBoss && bankCount < 5) return true;
    return false;
  }

  applyDamage(
    damage: number,
    incomingShotDir: Vec2,
    bankCount: number,
  ): { dealt: number; wasBlocked: boolean } {
    if (!this.isAlive) return { dealt: 0, wasBlocked: false };

    if (this.isShotBlocked(incomingShotDir, bankCount)) {
      return { dealt: 0, wasBlocked: true };
    }

    const actual = Math.min(this.hp, Math.max(0, damage));
    this.hp -= actual;

    if (bankCount >= 2 && this.isAlive) {
      this.applyStagger(1.5);
    }

    return { dealt: actual, wasBlocked: false };
  }

  step(
    playerPos: Vec2,
    geometry: ArenaGeometry,
    allEnemies: readonly EnemyAgent[],
    dt: number,
    baseMoveSpeed = 1.85,
  ): void {
    if (!this.isAlive || dt <= 0) return;

    if (this.staggerTimer > 0) {
      this.staggerTimer = Math.max(0, this.staggerTimer - dt);
      return;
    }

    // Outer corridor enemies stay alert on patrol until gates unlock
    if (this.zone === 'outer' && !geometry.areGatesOpen) {
      const toPlayer = vecSub(playerPos, this.position);
      if (vecSqrMagnitude(toPlayer) > 1e-4) {
        this.facing = vecNormalized(toPlayer);
      }
      return;
    }

    const toPlayer = vecSub(playerPos, this.position);
    if (vecSqrMagnitude(toPlayer) < 1e-4) return;

    let desiredDir = vecNormalized(toPlayer);

    // Light separation from neighboring enemies so squads flank instead of stacking
    let sepX = 0;
    let sepY = 0;
    for (let i = 0; i < allEnemies.length; i++) {
      const other = allEnemies[i];
      if (other.id === this.id || !other.isAlive) continue;
      const dist = vecDistance(this.position, other.position);
      const minDist = this.radius + other.radius + 0.25;
      if (dist > 1e-4 && dist < minDist) {
        const push = (minDist - dist) / minDist;
        sepX += ((this.position.x - other.position.x) / dist) * push * 0.65;
        sepY += ((this.position.y - other.position.y) / dist) * push * 0.65;
      }
    }
    if (sepX !== 0 || sepY !== 0) {
      desiredDir = vecNormalized({ x: desiredDir.x + sepX, y: desiredDir.y + sepY });
    }

    this.facing = desiredDir;

    const stepDist = baseMoveSpeed * this.speedMultiplier * dt;
    const candidate = vecAdd(this.position, vecScale(desiredDir, stepDist));

    if (this.archetype === EnemyArchetype.Demolisher) {
      const blockingSlugId = this.findCollidingSlug(candidate, geometry);
      if (blockingSlugId !== null) {
        if (this.chewingSlugId !== blockingSlugId) {
          this.chewingSlugId = blockingSlugId;
          this.chewProgress = 0;
        }
        this.chewProgress += dt;
        if (this.chewProgress >= this.chewDuration) {
          geometry.removeSolidifiedSlug(blockingSlugId);
          this.chewProgress = 0;
          this.chewingSlugId = null;
        }
        return;
      }
    }

    this.chewProgress = 0;
    this.chewingSlugId = null;

    if (!this.isBlocked(candidate, geometry)) {
      this.position = candidate;
      return;
    }

    const probeAngles = [0.45, -0.45, 0.9, -0.9, 1.35, -1.35, 1.75, -1.75];
    for (let i = 0; i < probeAngles.length; i++) {
      const steeredDir = vecRotate(desiredDir, probeAngles[i]);
      const steeredPos = vecAdd(this.position, vecScale(steeredDir, stepDist));
      if (!this.isBlocked(steeredPos, geometry)) {
        this.position = steeredPos;
        return;
      }
    }
  }

  private findCollidingSlug(pos: Vec2, geometry: ArenaGeometry): number | null {
    for (let i = 0; i < geometry.solidifiedSlugs.length; i++) {
      const s = geometry.solidifiedSlugs[i];
      if (distancePointToSegment(pos, s.a, s.b).distance < this.radius) {
        return s.id;
      }
    }
    return null;
  }

  private isBlocked(pos: Vec2, geometry: ArenaGeometry): boolean {
    for (let i = 0; i < geometry.staticWalls.length; i++) {
      const w = geometry.staticWalls[i];
      if (distancePointToSegment(pos, w.a, w.b).distance < this.radius) return true;
    }
    for (let i = 0; i < geometry.gates.length; i++) {
      const g = geometry.gates[i];
      if (!g.isOpen && distancePointToSegment(pos, g.a, g.b).distance < this.radius) {
        return true;
      }
    }
    for (let i = 0; i < geometry.solidifiedSlugs.length; i++) {
      const s = geometry.solidifiedSlugs[i];
      if (distancePointToSegment(pos, s.a, s.b).distance < this.radius) return true;
    }
    return false;
  }
}

import { AmmoEconomy } from './ammoEconomy';
import { ArenaGeometry, SlugType } from './arenaGeometry';
import { EnemyAgent, EnemyArchetype } from './enemyAgent';
import {
  Vec2,
  distancePointToSegment,
  vecDistance,
  vecNormalized,
  vecSqrMagnitude,
} from './math2d';
import { RoomDefinition, TOTAL_ROOMS, getRoom } from './roomCatalog';
import { SavedRoomBookmark } from './roomBookmark';
import { ExpansionConfig } from './expansionConfig';
import { ArenaEvolutionState, applyParasiteLeechJitter } from './batch2Systems';
import { ShotResult, simulateShot } from './shotSimulator';

export enum SessionState {
  Active = 'Active',
  Cleared = 'Cleared',
  Failed = 'Failed',
}

export enum FailReason {
  None = 'None',
  OutOfAmmo = 'OutOfAmmo',
  EnemyReachedPlayer = 'EnemyReachedPlayer',
}

export interface StarObjectives {
  readonly roomCleared: boolean;
  readonly bankMaster: boolean;
  readonly ammoSaver: boolean;
  readonly earnedCount: number;
}

export class ArenaSession {
  readonly roomNumber: number;
  readonly roomDef: RoomDefinition;
  readonly playerRadius: number;
  readonly geometry: ArenaGeometry;
  readonly ammo: AmmoEconomy;
  readonly scavengeCap: number;
  readonly ammoBudget: number;

  private readonly _enemies: EnemyAgent[] = [];
  private _nextEnemyId = 1;
  private _reinforcementCounter = 0;
  private _hasScavenged = false;
  private _nextDropToggle = false;

  state: SessionState = SessionState.Active;
  failReason: FailReason = FailReason.None;
  playerPosition: Vec2;
  shotsFired = 0;
  totalBanks = 0;
  scavengedSlugsOnClear = 0;
  maxBanksInSingleShot = 0;
  earnedStars = 0;
  objectives: StarObjectives = {
    roomCleared: false,
    bankMaster: false,
    ammoSaver: false,
    earnedCount: 0,
  };

  static startRoom(
    roomNumber: number,
    carryOverStandardSlugs = 0,
    carryOverBumperInkSlugs = 0,
  ): ArenaSession {
    return new ArenaSession(
      getRoom(roomNumber),
      carryOverStandardSlugs,
      carryOverBumperInkSlugs,
    );
  }

  static fromBookmark(bookmark: SavedRoomBookmark): ArenaSession {
    const room = getRoom(bookmark.roomNumber);
    const session = new ArenaSession(room, 0, 0);
    session.playerPosition = { x: bookmark.playerPosition.x, y: bookmark.playerPosition.y };
    session.ammo.restoreCounts(
      bookmark.standardLeadCount,
      bookmark.bumperInkCount,
      bookmark.activeSlugType,
    );
    session.shotsFired = bookmark.shotsFired;
    session.totalBanks = bookmark.totalBanks;
    session.maxBanksInSingleShot = bookmark.maxBanksInSingleShot;

    for (const idx of bookmark.activatedSwitchIndices) {
      if (idx >= 0 && idx < session.geometry.lockSwitches.length) {
        session.geometry.lockSwitches[idx].isActivated = true;
      }
    }
    if (bookmark.gatesOpen || session.geometry.allSwitchesActivated) {
      session.geometry.openAllGates();
    }

    for (const idx of bookmark.collectedPickupIndices) {
      if (idx >= 0 && idx < session.geometry.ammoPickups.length) {
        session.geometry.ammoPickups[idx].collected = true;
      }
    }

    session.geometry.clearPaintedBumpers();
    for (const b of bookmark.paintedBumpers) {
      session.geometry.addPaintedBumper(b.position, b.radius);
    }

    for (const s of bookmark.solidifiedSlugs) {
      session.geometry.addExactSolidifiedSlug(s.a, s.b, s.type);
    }

    session._enemies.length = 0;
    let maxId = 0;
    for (const savedEnemy of bookmark.enemies) {
      const agent = new EnemyAgent(
        savedEnemy.id,
        savedEnemy.archetype,
        savedEnemy.position,
        savedEnemy.facing,
        savedEnemy.maxHp,
        savedEnemy.radius,
        savedEnemy.zone,
      );
      agent.hp = Math.max(0, Math.min(savedEnemy.maxHp, savedEnemy.hp));
      session._enemies.push(agent);
      if (savedEnemy.id > maxId) maxId = savedEnemy.id;
    }
    session._nextEnemyId = maxId + 1;
    session.state = SessionState.Active;
    session.failReason = FailReason.None;
    return session;
  }

  constructor(
    room: RoomDefinition,
    carryOverStandardSlugs = 0,
    carryOverBumperInkSlugs = 0,
    playerRadius = 0.45,
  ) {
    this.roomNumber = room.roomNumber;
    this.roomDef = room;
    this.playerPosition = room.playerSpawn;
    this.playerRadius = playerRadius;
    this.scavengeCap = room.scavengeCap;
    this.ammoBudget = room.ammoBudget;
    this.geometry = new ArenaGeometry();
    this.geometry.goalZone = {
      position: room.goalPosition,
      radius: room.goalRadius,
    };

    const baseStandard = Math.max(0, room.ammoBudget - room.bumperInkCount);
    const totalStandard = baseStandard + Math.max(0, carryOverStandardSlugs);
    const totalBumperInk =
      Math.max(0, room.bumperInkCount) + Math.max(0, carryOverBumperInkSlugs);
    const maxMag = Math.max(room.ammoBudget + 6, totalStandard + totalBumperInk + 4);
    this.ammo = new AmmoEconomy(maxMag, totalStandard, totalBumperInk);

    for (const w of room.walls) {
      this.geometry.addStaticWall(w.a, w.b);
    }

    for (const g of room.gates) {
      this.geometry.addGate(g.a, g.b);
    }

    for (const sw of room.switches) {
      this.geometry.addLockSwitch(sw.position, sw.requiredBanks, sw.radius ?? 0.58);
    }

    for (const p of room.pickups) {
      this.geometry.addAmmoPickup(p.position, p.slugType, p.amount);
    }

    for (const b of room.bumpers) {
      this.geometry.addPaintedBumper(b.position, b.radius);
    }

    for (const bs of room.boostStrips) {
      this.geometry.addBoostStrip(bs.position, bs.direction, bs.length, bs.bonusBanks);
    }

    for (const pp of room.pocketPortals) {
      this.geometry.addPocketPortal(
        pp.entryPosition,
        pp.exitPosition,
        pp.exitDirection,
        pp.radius,
      );
    }

    for (let i = 0; i < room.enemies.length; i++) {
      const e = room.enemies[i];
      this._enemies.push(
        new EnemyAgent(i + 1, e.archetype, e.position, e.facing, e.maxHp, e.radius, e.zone),
      );
    }
    this._nextEnemyId = room.enemies.length + 1;
  }

  get enemies(): readonly EnemyAgent[] {
    return this._enemies;
  }

  get isBossAlive(): boolean {
    if (!this.roomDef.isBossRoom) return false;
    return this._enemies.some((e) => e.archetype === EnemyArchetype.CrownBoss && e.isAlive);
  }

  get isGoalUnlocked(): boolean {
    if (!this.geometry.areGatesOpen) return false;
    if (this.isBossAlive) return false;
    return true;
  }

  get activatedSwitchCount(): number {
    return this.geometry.lockSwitches.filter((s) => s.isActivated).length;
  }

  get totalSwitchCount(): number {
    return this.geometry.lockSwitches.length;
  }

  movePlayer(
    inputDir: Vec2,
    dt: number,
    moveSpeed = 4.8,
  ): { collectedAmmo: number; reachedGoal: boolean } {
    if (this.state !== SessionState.Active || dt <= 0) {
      return { collectedAmmo: 0, reachedGoal: false };
    }

    let collectedAmmo = 0;

    if (vecSqrMagnitude(inputDir) > 1e-4) {
      const norm = vecNormalized(inputDir);
      const step = moveSpeed * dt;
      const fullCandidate: Vec2 = {
        x: this.playerPosition.x + norm.x * step,
        y: this.playerPosition.y + norm.y * step,
      };

      if (!this.isPlayerBlocked(fullCandidate)) {
        this.playerPosition = fullCandidate;
      } else {
        // Axis-separated sliding along walls / gates / solidified barriers
        const xCandidate: Vec2 = {
          x: this.playerPosition.x + norm.x * step,
          y: this.playerPosition.y,
        };
        const yCandidate: Vec2 = {
          x: this.playerPosition.x,
          y: this.playerPosition.y + norm.y * step,
        };
        if (Math.abs(norm.x) > 1e-3 && !this.isPlayerBlocked(xCandidate)) {
          this.playerPosition = xCandidate;
        } else if (Math.abs(norm.y) > 1e-3 && !this.isPlayerBlocked(yCandidate)) {
          this.playerPosition = yCandidate;
        }
      }
    }

    // Collect nearby ammo pickups
    for (const p of this.geometry.ammoPickups) {
      if (p.collected) continue;
      if (vecDistance(this.playerPosition, p.position) <= this.playerRadius + 0.65) {
        p.collected = true;
        this.ammo.recoverSlugs(p.amount, p.slugType);
        collectedAmmo += p.amount;
      }
    }

    // Check goal extraction pad
    let reachedGoal = false;
    if (
      this.isGoalUnlocked &&
      vecDistance(this.playerPosition, this.geometry.goalZone.position) <=
        this.geometry.goalZone.radius + this.playerRadius * 0.6
    ) {
      this.state = SessionState.Cleared;
      this.scavengedSlugsOnClear = Math.min(
        this.scavengeCap,
        this.geometry.solidifiedSlugs.length,
      );
      this.evaluateStarMastery();
      reachedGoal = true;
    }

    return { collectedAmmo, reachedGoal };
  }

  private isPlayerBlocked(pos: Vec2): boolean {
    const r = this.playerRadius;
    // Stay inside table bounds
    if (
      Math.abs(pos.x) > this.roomDef.tableHalfW - r ||
      Math.abs(pos.y) > this.roomDef.tableHalfH - r
    ) {
      return true;
    }

    for (const w of this.geometry.staticWalls) {
      if (distancePointToSegment(pos, w.a, w.b).distance < r) return true;
    }
    for (const g of this.geometry.gates) {
      if (!g.isOpen && distancePointToSegment(pos, g.a, g.b).distance < r) return true;
    }
    for (const s of this.geometry.solidifiedSlugs) {
      if (distancePointToSegment(pos, s.a, s.b).distance < r * 0.78) return true;
    }
    for (const b of this.geometry.paintedBumpers) {
      if (vecDistance(pos, b.position) < r + b.radius * 0.85) return true;
    }
    return false;
  }

  fireShot(
    direction: Vec2,
    options?: {
      slugTypeOverride?: SlugType;
      maxBounces?: number;
      maxSegmentLength?: number;
      expansion?: ExpansionConfig;
      evolutionState?: ArenaEvolutionState;
      lastAimDir?: Vec2;
      focusB?: Vec2;
    },
  ): ShotResult | null {
    if (this.state !== SessionState.Active || !this.ammo.canFire) return null;

    let usedType: SlugType | null;
    if (options?.slugTypeOverride !== undefined) {
      if (!this.ammo.tryConsumeSlug(options.slugTypeOverride)) return null;
      usedType = options.slugTypeOverride;
    } else {
      usedType = this.ammo.tryConsumeWithType();
      if (!usedType) return null;
    }

    const effectiveDir = options?.expansion?.parasiteLeech
      ? applyParasiteLeechJitter(direction, Math.sin(this.shotsFired * 1.7))
      : direction;

    const result = simulateShot(
      this.playerPosition,
      effectiveDir,
      this.geometry,
      this._enemies,
      {
        maxBounces:
          options?.maxBounces ?? (usedType === SlugType.BumperInk ? 6 : 5),
        maxSegmentLength: options?.maxSegmentLength ?? 22,
        commitToArena: true,
        slugType: usedType,
        expansion: options?.expansion,
        evolutionState: options?.evolutionState,
        lastAimDir: options?.lastAimDir,
        focusB: options?.focusB,
      },
    );

    this.shotsFired++;
    this.totalBanks += result.bankCount;
    if (result.bankCount > this.maxBanksInSingleShot) {
      this.maxBanksInSingleShot = result.bankCount;
    }

    // Spawn ammo pickups when enemies are defeated!
    for (const hit of result.hits) {
      if (hit.killed) {
        this._nextDropToggle = !this._nextDropToggle;
        this.geometry.addAmmoPickup(
          hit.position,
          this._nextDropToggle ? SlugType.BumperInk : SlugType.StandardLead,
          1,
        );
      }
    }
    for (const shrap of result.shrapnelHits) {
      if (shrap.killed) {
        this.geometry.addAmmoPickup(shrap.position, SlugType.StandardLead, 1);
      }
    }

    // Only fail from out-of-ammo if the player cannot unlock the goal AND has no uncollected pickups left
    const hasPickupsLeft = this.geometry.ammoPickups.some((p) => !p.collected);
    if (!this.ammo.canFire && !this.isGoalUnlocked && !hasPickupsLeft) {
      this.state = SessionState.Failed;
      this.failReason = FailReason.OutOfAmmo;
    }

    return result;
  }

  stepEnemies(dt: number, baseMoveSpeed = 1.85): void {
    if (this.state !== SessionState.Active || dt <= 0) return;

    for (let i = 0; i < this._enemies.length; i++) {
      const enemy = this._enemies[i];
      if (!enemy.isAlive) continue;

      enemy.step(this.playerPosition, this.geometry, this._enemies, dt, baseMoveSpeed);

      if (
        vecDistance(enemy.position, this.playerPosition) <=
        enemy.radius + this.playerRadius * 0.88
      ) {
        this.state = SessionState.Failed;
        this.failReason = FailReason.EnemyReachedPlayer;
        return;
      }
    }
  }

  /**
   * Spawns a reinforcement hostile at the room enemy spawn farthest from the player,
   * respecting the difficulty mode's active enemy cap and minimum safe spawn distance.
   */
  spawnReinforcement(maxExtraEnemies: number, allowElite = false): EnemyAgent | null {
    if (this.state !== SessionState.Active || this.roomDef.enemies.length === 0) {
      return null;
    }

    const aliveCount = this._enemies.filter((e) => e.isAlive).length;
    const cap = Math.max(2, this.roomDef.enemies.length) + Math.max(0, maxExtraEnemies);
    if (aliveCount >= cap) {
      return null;
    }

    // Pick the room spawn anchor farthest from the player (minimum 3.8u safe clearance)
    let bestSpawn = this.roomDef.enemies[0];
    let bestDist = -1;
    for (const candidate of this.roomDef.enemies) {
      const d = vecDistance(candidate.position, this.playerPosition);
      if (d > bestDist) {
        bestDist = d;
        bestSpawn = candidate;
      }
    }
    if (bestDist < 3.8) {
      return null;
    }

    // Avoid stacking directly on top of an already-living enemy at that spawn point
    const occupied = this._enemies.some(
      (e) => e.isAlive && vecDistance(e.position, bestSpawn.position) < 1.15,
    );
    if (occupied) {
      return null;
    }

    this._reinforcementCounter++;
    const archetype =
      allowElite && this._reinforcementCounter % 2 === 0
        ? EnemyArchetype.FrontShieldKnight
        : EnemyArchetype.Grunt;
    const maxHp = archetype === EnemyArchetype.FrontShieldKnight ? 4 : 3;

    const spawned = new EnemyAgent(
      this._nextEnemyId++,
      archetype,
      { x: bestSpawn.position.x, y: bestSpawn.position.y },
      { x: bestSpawn.facing.x, y: bestSpawn.facing.y },
      maxHp,
      bestSpawn.radius,
      bestSpawn.zone,
    );
    this._enemies.push(spawned);
    return spawned;
  }

  scavengeForNextRoom(): number {
    if (this.state !== SessionState.Cleared) return 0;
    if (!this._hasScavenged) {
      this.scavengedSlugsOnClear = Math.min(
        this.scavengeCap,
        this.geometry.solidifiedSlugs.length,
      );
      this.ammo.recoverSlugs(this.scavengedSlugsOnClear, SlugType.StandardLead);
      this._hasScavenged = true;
    }
    return this.scavengedSlugsOnClear;
  }

  advanceToNextRoom(): ArenaSession {
    if (this.state !== SessionState.Cleared) {
      throw new Error('Cannot advance before clearing current room.');
    }
    if (this.roomNumber >= TOTAL_ROOMS) {
      throw new Error('Already at the final room.');
    }
    const scavenged = this.scavengeForNextRoom();
    return ArenaSession.startRoom(this.roomNumber + 1, scavenged, 0);
  }

  private evaluateStarMastery(): void {
    const roomCleared = this.state === SessionState.Cleared;
    const bankMaster = this.maxBanksInSingleShot >= 4;
    const allDead = this._enemies.every((e) => !e.isAlive);
    const ammoSaver = allDead || this.shotsFired <= Math.ceil(this.ammoBudget * 0.55);
    const earnedCount = (roomCleared ? 1 : 0) + (bankMaster ? 1 : 0) + (ammoSaver ? 1 : 0);
    this.objectives = { roomCleared, bankMaster, ammoSaver, earnedCount };
    this.earnedStars = earnedCount;
  }
}

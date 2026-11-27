import {
  Vec2,
  Vec2Right,
  Vec2Up,
  vecAdd,
  vecDistance,
  vecNormalized,
  vecScale,
  vecSqrMagnitude,
  vecSub,
} from './math2d';

export enum SlugType {
  StandardLead = 'StandardLead',
  BumperInk = 'BumperInk',
}

export interface WallSegment {
  readonly id: number;
  readonly a: Vec2;
  readonly b: Vec2;
}

export interface GateSegment {
  readonly id: number;
  readonly a: Vec2;
  readonly b: Vec2;
  isOpen: boolean;
}

export interface LockSwitch {
  readonly id: number;
  readonly position: Vec2;
  readonly radius: number;
  readonly requiredBanks: number;
  isActivated: boolean;
}

export interface AmmoPickup {
  readonly id: number;
  readonly position: Vec2;
  readonly slugType: SlugType;
  readonly amount: number;
  collected: boolean;
}

export interface GoalZone {
  readonly position: Vec2;
  readonly radius: number;
}

export interface PaintedBumper {
  readonly id: number;
  readonly position: Vec2;
  readonly radius: number;
}

export interface SolidifiedSlug {
  readonly id: number;
  readonly a: Vec2;
  readonly b: Vec2;
  readonly type: SlugType;
}

export interface BoostStrip {
  readonly id: number;
  readonly position: Vec2;
  readonly direction: Vec2;
  readonly length: number;
  readonly bonusBanks: number;
  readonly width: number;
}

export interface PocketPortal {
  readonly id: number;
  readonly entryPosition: Vec2;
  readonly exitPosition: Vec2;
  readonly exitDirection: Vec2;
  readonly radius: number;
}

export function getBoostStripBoxSegments(bs: BoostStrip): Array<[Vec2, Vec2]> {
  const fwd = bs.direction;
  const perp: Vec2 = { x: -fwd.y, y: fwd.x };
  const halfLen = bs.length * 0.5;
  const halfWid = bs.width * 0.5;

  const p1 = vecSub(vecSub(bs.position, vecScale(fwd, halfLen)), vecScale(perp, halfWid));
  const p2 = vecSub(vecAdd(bs.position, vecScale(fwd, halfLen)), vecScale(perp, halfWid));
  const p3 = vecAdd(vecAdd(bs.position, vecScale(fwd, halfLen)), vecScale(perp, halfWid));
  const p4 = vecAdd(vecSub(bs.position, vecScale(fwd, halfLen)), vecScale(perp, halfWid));

  return [
    [p1, p2],
    [p2, p3],
    [p3, p4],
    [p4, p1],
  ];
}

export function getBoostStripCenterSegment(bs: BoostStrip): [Vec2, Vec2] {
  const perp: Vec2 = { x: -bs.direction.y, y: bs.direction.x };
  const half = bs.length * 0.5;
  return [
    vecSub(bs.position, vecScale(perp, half)),
    vecAdd(bs.position, vecScale(perp, half)),
  ];
}

export function snapToLattice(p: Vec2, latticeSize = 0.5): Vec2 {
  if (latticeSize <= 0) return p;
  return {
    x: Math.round(p.x / latticeSize) * latticeSize,
    y: Math.round(p.y / latticeSize) * latticeSize,
  };
}

export class ArenaGeometry {
  private readonly _staticWalls: WallSegment[] = [];
  private readonly _gates: GateSegment[] = [];
  private readonly _lockSwitches: LockSwitch[] = [];
  private readonly _ammoPickups: AmmoPickup[] = [];
  private readonly _paintedBumpers: PaintedBumper[] = [];
  private readonly _solidifiedSlugs: SolidifiedSlug[] = [];
  private readonly _boostStrips: BoostStrip[] = [];
  private readonly _pocketPortals: PocketPortal[] = [];
  private _nextId = 1;

  goalZone: GoalZone = { position: { x: 0, y: 8.5 }, radius: 1.05 };

  get staticWalls(): readonly WallSegment[] {
    return this._staticWalls;
  }
  get gates(): readonly GateSegment[] {
    return this._gates;
  }
  get lockSwitches(): readonly LockSwitch[] {
    return this._lockSwitches;
  }
  get ammoPickups(): readonly AmmoPickup[] {
    return this._ammoPickups;
  }
  get paintedBumpers(): readonly PaintedBumper[] {
    return this._paintedBumpers;
  }
  get solidifiedSlugs(): readonly SolidifiedSlug[] {
    return this._solidifiedSlugs;
  }
  get boostStrips(): readonly BoostStrip[] {
    return this._boostStrips;
  }
  get pocketPortals(): readonly PocketPortal[] {
    return this._pocketPortals;
  }

  get allSwitchesActivated(): boolean {
    if (this._lockSwitches.length === 0) return true;
    for (let i = 0; i < this._lockSwitches.length; i++) {
      if (!this._lockSwitches[i].isActivated) return false;
    }
    return true;
  }

  get areGatesOpen(): boolean {
    if (this._gates.length === 0) return true;
    for (let i = 0; i < this._gates.length; i++) {
      if (!this._gates[i].isOpen) return false;
    }
    return true;
  }

  addStaticWall(a: Vec2, b: Vec2): WallSegment {
    const wall: WallSegment = { id: this._nextId++, a, b };
    this._staticWalls.push(wall);
    return wall;
  }

  addGate(a: Vec2, b: Vec2): GateSegment {
    const gate: GateSegment = { id: this._nextId++, a, b, isOpen: false };
    this._gates.push(gate);
    return gate;
  }

  openAllGates(): boolean {
    let newlyOpened = false;
    for (let i = 0; i < this._gates.length; i++) {
      if (!this._gates[i].isOpen) {
        this._gates[i].isOpen = true;
        newlyOpened = true;
      }
    }
    return newlyOpened;
  }

  addLockSwitch(position: Vec2, requiredBanks = 1, radius = 0.58): LockSwitch {
    const sw: LockSwitch = {
      id: this._nextId++,
      position,
      radius,
      requiredBanks: Math.max(1, requiredBanks),
      isActivated: false,
    };
    this._lockSwitches.push(sw);
    return sw;
  }

  addAmmoPickup(position: Vec2, slugType: SlugType, amount = 2): AmmoPickup {
    const pickup: AmmoPickup = {
      id: this._nextId++,
      position,
      slugType,
      amount,
      collected: false,
    };
    this._ammoPickups.push(pickup);
    return pickup;
  }

  addPaintedBumper(position: Vec2, radius = 0.48): PaintedBumper {
    const bumper: PaintedBumper = { id: this._nextId++, position, radius };
    this._paintedBumpers.push(bumper);
    return bumper;
  }

  addBoostStrip(
    position: Vec2,
    direction: Vec2,
    length = 2.2,
    bonusBanks = 1,
    width = 1.1,
  ): BoostStrip {
    const norm = vecNormalized(direction);
    const strip: BoostStrip = {
      id: this._nextId++,
      position,
      direction: vecSqrMagnitude(norm) > 0 ? norm : Vec2Up,
      length: length > 0 ? length : 2.2,
      bonusBanks: bonusBanks > 0 ? bonusBanks : 1,
      width: width > 0 ? width : 1.1,
    };
    this._boostStrips.push(strip);
    return strip;
  }

  addPocketPortal(
    entryPosition: Vec2,
    exitPosition: Vec2,
    exitDirection: Vec2,
    radius = 0.52,
  ): PocketPortal {
    const norm = vecNormalized(exitDirection);
    const portal: PocketPortal = {
      id: this._nextId++,
      entryPosition,
      exitPosition,
      exitDirection: vecSqrMagnitude(norm) > 0 ? norm : Vec2Up,
      radius: radius > 0 ? radius : 0.52,
    };
    this._pocketPortals.push(portal);
    return portal;
  }

  addSolidifiedSlug(
    rawA: Vec2,
    rawB: Vec2,
    latticeSize = 0.5,
    slugType: SlugType = SlugType.StandardLead,
  ): SolidifiedSlug {
    const snappedA = snapToLattice(rawA, latticeSize);
    let snappedB = snapToLattice(rawB, latticeSize);
    if (vecDistance(snappedA, snappedB) < latticeSize * 0.5) {
      let dir = vecNormalized(vecSub(rawB, rawA));
      if (vecSqrMagnitude(dir) < 1e-6) dir = Vec2Right;
      snappedB = vecAdd(snappedA, vecScale(dir, latticeSize));
    }

    const slug: SolidifiedSlug = {
      id: this._nextId++,
      a: snappedA,
      b: snappedB,
      type: slugType,
    };
    this._solidifiedSlugs.push(slug);
    return slug;
  }

  clearPaintedBumpers(): void {
    this._paintedBumpers.length = 0;
  }

  addExactSolidifiedSlug(
    a: Vec2,
    b: Vec2,
    slugType: SlugType = SlugType.StandardLead,
  ): SolidifiedSlug {
    const slug: SolidifiedSlug = {
      id: this._nextId++,
      a: { x: a.x, y: a.y },
      b: { x: b.x, y: b.y },
      type: slugType,
    };
    this._solidifiedSlugs.push(slug);
    return slug;
  }

  removeSolidifiedSlug(id: number): boolean {
    const idx = this._solidifiedSlugs.findIndex((s) => s.id === id);
    if (idx === -1) return false;
    this._solidifiedSlugs.splice(idx, 1);
    return true;
  }
}

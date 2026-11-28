import * as THREE from 'three';
import { ArenaEvolutionState } from '../core/batch2Systems';
import { ExpansionConfig, SignatureTheme } from '../core/expansionConfig';
import {
  ArenaExpansionBoardState,
  getPivotPaddleEndpoints,
} from '../core/expansionPhysics';
import { Vec2 } from '../core/math2d';
import { ArenaQuickSnapshot } from '../core/proximityAndSnapshot';
import { RecordedShotRecipe } from '../core/scoringAndCombos';

function simToWorld(v: Vec2, y: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(v.x, y, -v.y);
}

export interface AmmoExhaustionSample {
  readonly x: number;
  readonly y: number;
  readonly weight: number;
}

export interface RicochetHistoryShot {
  readonly id: number;
  readonly pathPoints: readonly Vec2[];
  readonly bankCount: number;
  readonly succeeded: boolean;
}

export interface DamageHeatmapSample {
  readonly x: number;
  readonly y: number;
  readonly damage: number;
}

function disposeGroupChildren(group: THREE.Group): void {
  while (group.children.length > 0) {
    const child = group.children[0];
    child.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
        obj.geometry.dispose();
      }
    });
    group.remove(child);
  }
}

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();

/**
 * Modular 3D visual layer for Bank Shot Expansion Phases 1–5:
 * Keeps ArenaSceneController clean while rendering all tactical overlays,
 * board physics fixtures, reactive LED border, rhythm ring, wind motes,
 * focal lock, split-vector waypoints, trajectory shadows, and polygon flashes.
 */
export class ArenaExpansionVisuals {
  readonly root = new THREE.Group();

  private readonly lastTraceGroup = new THREE.Group();
  private readonly bookmarkGroup = new THREE.Group();
  private readonly mirrorGroup = new THREE.Group();
  private readonly rulerGroup = new THREE.Group();
  private readonly waypointsGroup = new THREE.Group();
  private readonly shadowsGroup = new THREE.Group();
  private readonly fixturesGroup = new THREE.Group();
  private readonly transientFxGroup = new THREE.Group();
  private readonly ledBorderGroup = new THREE.Group();
  private readonly telegraphGroup = new THREE.Group();
  private readonly snapshotGroup = new THREE.Group();
  private readonly batch2FixturesGroup = new THREE.Group();
  private readonly persistentTrajectoriesGroup = new THREE.Group();
  private readonly ammoHeatmapGroup = new THREE.Group();
  private readonly damageHeatmapGroup = new THREE.Group();
  private readonly ricochetHistoryGroup = new THREE.Group();
  private ammoHeatmapTexture: THREE.CanvasTexture | null = null;
  private ammoHeatmapMaterial: THREE.MeshBasicMaterial | null = null;
  private damageHeatmapTexture: THREE.CanvasTexture | null = null;
  private damageHeatmapMaterial: THREE.MeshBasicMaterial | null = null;

  private readonly focalRing: THREE.Mesh;
  private readonly rhythmRing: THREE.Mesh;
  private readonly cornerGlowMesh: THREE.Mesh;
  private windPoints: THREE.Points | null = null;
  private ledNodes: THREE.Mesh[] = [];

  private readonly matTraceWarm: THREE.MeshBasicMaterial;
  private readonly matTraceCool: THREE.MeshBasicMaterial;
  private readonly matBookmark: THREE.MeshBasicMaterial;
  private readonly matMirror: THREE.MeshBasicMaterial;
  private readonly matRuler: THREE.MeshBasicMaterial;
  private readonly matWaypointMatch: THREE.MeshBasicMaterial;
  private readonly matWaypointPending: THREE.MeshBasicMaterial;
  private readonly matFocalAmber: THREE.MeshBasicMaterial;
  private readonly matFocalBlue: THREE.MeshBasicMaterial;
  private readonly matShadowGold: THREE.MeshBasicMaterial;
  private readonly matShadowCyan: THREE.MeshBasicMaterial;
  private readonly matBountyGold: THREE.MeshBasicMaterial;
  private readonly matSlingshot: THREE.MeshBasicMaterial;
  private readonly matResonance: THREE.MeshBasicMaterial;
  private readonly matPrism: THREE.MeshBasicMaterial;
  private readonly matPaddle: THREE.MeshBasicMaterial;
  private readonly matPaddleGhost: THREE.MeshBasicMaterial;
  private readonly matMomentumBlock: THREE.MeshBasicMaterial;
  private readonly matMine: THREE.MeshBasicMaterial;
  private readonly matGel: THREE.MeshBasicMaterial;
  private readonly matConduit: THREE.MeshBasicMaterial;
  private readonly matPolygon: THREE.MeshBasicMaterial;
  private readonly matTelegraph: THREE.MeshBasicMaterial;
  private readonly matRhythm: THREE.MeshBasicMaterial;
  private readonly matCornerGlow: THREE.MeshBasicMaterial;
  private readonly matSnapshotRibbon: THREE.MeshBasicMaterial;
  private readonly matSnapshotGhost: THREE.MeshBasicMaterial;
  private readonly matSnapshotPlayer: THREE.MeshBasicMaterial;
  private readonly matPersistentShotOldest: THREE.MeshBasicMaterial;
  private readonly matPersistentShotMid: THREE.MeshBasicMaterial;
  private readonly matPersistentShotNewest: THREE.MeshBasicMaterial;
  private readonly matRicochetHitTiers: readonly THREE.MeshBasicMaterial[];
  private readonly matRicochetMissTiers: readonly THREE.MeshBasicMaterial[];
  private readonly matAmmoHeatmapRing: THREE.MeshBasicMaterial;
  private readonly matWind: THREE.PointsMaterial;
  private readonly ledGeo: THREE.BoxGeometry;

  private lastTraceAge = 0;
  private transientFxTimer = 0;
  private ledChainEnergy = 0;

  constructor() {
    this.root.name = 'ArenaExpansionVisualsRoot';

    this.matTraceWarm = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matTraceCool = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matBookmark = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matMirror = new THREE.MeshBasicMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matRuler = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matWaypointMatch = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matWaypointPending = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matFocalAmber = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matFocalBlue = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matShadowGold = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matShadowCyan = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matBountyGold = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matSlingshot = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    this.matResonance = new THREE.MeshBasicMaterial({
      color: 0x818cf8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    this.matPrism = new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    this.matPaddle = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
    });
    this.matPaddleGhost = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    this.matMomentumBlock = new THREE.MeshBasicMaterial({
      color: 0xfb923c,
      transparent: true,
      opacity: 0.85,
    });
    this.matMine = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.9,
    });
    this.matGel = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matConduit = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    this.matPolygon = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matTelegraph = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matRhythm = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matCornerGlow = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matSnapshotRibbon = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matSnapshotGhost = new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matSnapshotPlayer = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matPersistentShotOldest = new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matPersistentShotMid = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matPersistentShotNewest = new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matRicochetHitTiers = [0.24, 0.44, 0.72].map(
      (opacity) =>
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          transparent: true,
          opacity,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
    );
    this.matRicochetMissTiers = [0.22, 0.4, 0.68].map(
      (opacity) =>
        new THREE.MeshBasicMaterial({
          color: 0xfb7185,
          transparent: true,
          opacity,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
    );
    this.matAmmoHeatmapRing = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.matWind = new THREE.PointsMaterial({
      color: 0xbae6fd,
      size: 0.14,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    this.ledGeo = new THREE.BoxGeometry(0.42, 0.08, 0.14);

    // Persistent reusable rings
    const focalGeo = new THREE.RingGeometry(0.62, 0.76, 24);
    focalGeo.rotateX(-Math.PI / 2);
    this.focalRing = new THREE.Mesh(focalGeo, this.matFocalAmber);
    this.focalRing.visible = false;

    const rhythmGeo = new THREE.RingGeometry(0.85, 0.94, 28);
    rhythmGeo.rotateX(-Math.PI / 2);
    this.rhythmRing = new THREE.Mesh(rhythmGeo, this.matRhythm);
    this.rhythmRing.visible = false;

    const cornerGeo = new THREE.RingGeometry(0.32, 0.54, 18);
    cornerGeo.rotateX(-Math.PI / 2);
    this.cornerGlowMesh = new THREE.Mesh(cornerGeo, this.matCornerGlow);
    this.cornerGlowMesh.visible = false;

    this.root.add(
      this.lastTraceGroup,
      this.bookmarkGroup,
      this.mirrorGroup,
      this.rulerGroup,
      this.waypointsGroup,
      this.shadowsGroup,
      this.fixturesGroup,
      this.transientFxGroup,
      this.ledBorderGroup,
      this.telegraphGroup,
      this.snapshotGroup,
      this.persistentTrajectoriesGroup,
      this.ammoHeatmapGroup,
      this.damageHeatmapGroup,
      this.ricochetHistoryGroup,
      this.focalRing,
      this.rhythmRing,
      this.cornerGlowMesh,
    );
  }

  private addRibbon(
    group: THREE.Group,
    points: readonly Vec2[],
    y: number,
    width: number,
    matA: THREE.Material,
    matB?: THREE.Material,
  ): void {
    for (let i = 0; i < points.length - 1; i++) {
      simToWorld(points[i], y, _vA);
      simToWorld(points[i + 1], y, _vB);
      const dist = _vA.distanceTo(_vB);
      if (dist < 0.03 || dist > 36) continue;
      const geo = new THREE.PlaneGeometry(dist, width);
      geo.rotateX(-Math.PI / 2);
      const seg = new THREE.Mesh(geo, i < 2 ? matA : matB ?? matA);
      seg.position.set((_vA.x + _vB.x) * 0.5, y, (_vA.z + _vB.z) * 0.5);
      seg.rotation.y = -Math.atan2(_vB.z - _vA.z, _vB.x - _vA.x);
      group.add(seg);
    }
  }

  rebuildForRoom(tableHalfW: number, tableHalfH: number, config: ExpansionConfig): void {
    this.rebuildRulerAndMirror(tableHalfW, tableHalfH, config);
    this.rebuildLedBorder(tableHalfW, tableHalfH);
    this.rebuildWindMotes(tableHalfW, tableHalfH, config.windDriftEnabled);
    disposeGroupChildren(this.lastTraceGroup);
    disposeGroupChildren(this.bookmarkGroup);
    disposeGroupChildren(this.waypointsGroup);
    disposeGroupChildren(this.transientFxGroup);
    disposeGroupChildren(this.telegraphGroup);
    disposeGroupChildren(this.snapshotGroup);
    disposeGroupChildren(this.batch2FixturesGroup);
    this.focalRing.visible = false;
    this.cornerGlowMesh.visible = false;
  }

  rebuildRulerAndMirror(tableHalfW: number, tableHalfH: number, config: ExpansionConfig): void {
    disposeGroupChildren(this.mirrorGroup);
    disposeGroupChildren(this.rulerGroup);

    // Item 12: Symmetry Mirror center-line axis
    if (config.symmetryMirror) {
      this.addRibbon(
        this.mirrorGroup,
        [
          { x: 0, y: -tableHalfH },
          { x: 0, y: tableHalfH },
        ],
        0.06,
        0.09,
        this.matMirror,
      );
      this.addRibbon(
        this.mirrorGroup,
        [
          { x: -tableHalfW, y: 0 },
          { x: tableHalfW, y: 0 },
        ],
        0.06,
        0.06,
        this.matMirror,
      );
    }

    // Item 63: Tactical Ruler coordinate hash marks along all 4 walls
    if (config.tacticalRuler) {
      for (let x = -Math.floor(tableHalfW); x <= Math.floor(tableHalfW); x += 2) {
        const tickGeo = new THREE.PlaneGeometry(0.08, 0.45);
        tickGeo.rotateX(-Math.PI / 2);
        const topTick = new THREE.Mesh(tickGeo, this.matRuler);
        topTick.position.set(x, 0.06, -(tableHalfH - 0.35));
        this.rulerGroup.add(topTick);

        const botTick = new THREE.Mesh(tickGeo.clone(), this.matRuler);
        botTick.position.set(x, 0.06, tableHalfH - 0.35);
        this.rulerGroup.add(botTick);
      }
      for (let y = -Math.floor(tableHalfH); y <= Math.floor(tableHalfH); y += 2) {
        const tickGeo = new THREE.PlaneGeometry(0.45, 0.08);
        tickGeo.rotateX(-Math.PI / 2);
        const leftTick = new THREE.Mesh(tickGeo, this.matRuler);
        leftTick.position.set(-(tableHalfW - 0.35), 0.06, -y);
        this.rulerGroup.add(leftTick);

        const rightTick = new THREE.Mesh(tickGeo.clone(), this.matRuler);
        rightTick.position.set(tableHalfW - 0.35, 0.06, -y);
        this.rulerGroup.add(rightTick);
      }
    }
  }

  private rebuildLedBorder(tableHalfW: number, tableHalfH: number): void {
    for (const node of this.ledNodes) {
      (node.material as THREE.Material).dispose();
      this.ledBorderGroup.remove(node);
    }
    this.ledNodes = [];

    const countPerSide = 8;
    const addNode = (x: number, z: number, rotY: number) => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x0f766e,
        transparent: true,
        opacity: 0.45,
      });
      const m = new THREE.Mesh(this.ledGeo, mat);
      m.position.set(x, 0.56, z);
      m.rotation.y = rotY;
      this.ledBorderGroup.add(m);
      this.ledNodes.push(m);
    };

    for (let i = 0; i < countPerSide; i++) {
      const t = (i + 0.5) / countPerSide;
      const x = -tableHalfW + t * tableHalfW * 2;
      addNode(x, -(tableHalfH + 0.38), 0);
    }
    for (let i = 0; i < countPerSide; i++) {
      const t = (i + 0.5) / countPerSide;
      const z = -tableHalfH + t * tableHalfH * 2;
      addNode(tableHalfW + 0.38, z, Math.PI / 2);
    }
    for (let i = 0; i < countPerSide; i++) {
      const t = 1 - (i + 0.5) / countPerSide;
      const x = -tableHalfW + t * tableHalfW * 2;
      addNode(x, tableHalfH + 0.38, 0);
    }
    for (let i = 0; i < countPerSide; i++) {
      const t = 1 - (i + 0.5) / countPerSide;
      const z = -tableHalfH + t * tableHalfH * 2;
      addNode(-(tableHalfW + 0.38), z, Math.PI / 2);
    }
  }

  rebuildWindMotes(tableHalfW: number, tableHalfH: number, enabled: boolean): void {
    if (this.windPoints) {
      this.windPoints.geometry.dispose();
      this.root.remove(this.windPoints);
      this.windPoints = null;
    }
    if (!enabled) return;
    const count = 48;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() * 2 - 1) * tableHalfW;
      positions[i * 3 + 1] = 0.25 + Math.random() * 1.1;
      positions[i * 3 + 2] = (Math.random() * 2 - 1) * tableHalfH;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.windPoints = new THREE.Points(geo, this.matWind);
    this.root.add(this.windPoints);
  }

  /**
   * Syncs Phase 2 & 4 board fixtures (Bounty Pocket, Slingshots, Resonance Pillars,
   * Prism Dividers, Pivot Paddles + Ghost Preview, Sliding Block, Wall Wear, Mines, Gel).
   */
  syncBoardFixtures(board: ArenaExpansionBoardState, config: ExpansionConfig): void {
    disposeGroupChildren(this.fixturesGroup);

    // 72. Golden Bounty Pocket
    if (config.bountyPocket && board.bountyPocket) {
      this.addRibbon(
        this.fixturesGroup,
        [board.bountyPocket.a, board.bountyPocket.b],
        0.16,
        0.34,
        this.matBountyGold,
      );
    }

    // 26. Pinball Slingshots
    if (config.pinballSlingshots) {
      for (const s of board.slingshotBumpers) {
        const geo = new THREE.CylinderGeometry(s.radius * 0.72, s.radius * 0.85, 0.38, 3);
        const mesh = new THREE.Mesh(geo, this.matSlingshot);
        simToWorld(s.position, -0.04, mesh.position);
        this.fixturesGroup.add(mesh);
      }
    }

    // 28. Resonance Pillars
    if (config.resonancePillars) {
      for (const p of board.resonancePillars) {
        const geo = new THREE.CylinderGeometry(0.24, 0.3, 0.72 + p.charge * 0.18, 6);
        const mesh = new THREE.Mesh(geo, this.matResonance);
        simToWorld(p.position, 0.12, mesh.position);
        this.fixturesGroup.add(mesh);
      }
    }

    // 21. Prism Divider
    if (config.prismDividers) {
      for (const pr of board.prismDividers) {
        const geo = new THREE.OctahedronGeometry(pr.radius * 0.85, 0);
        const mesh = new THREE.Mesh(geo, this.matPrism);
        simToWorld(pr.position, 0.28, mesh.position);
        this.fixturesGroup.add(mesh);
      }
    }

    // 29. Pivot Paddles + 45° next-turn ghost preview
    if (config.pivotPaddles) {
      for (const pad of board.pivotPaddles) {
        const [a, b] = getPivotPaddleEndpoints(pad);
        this.addRibbon(this.fixturesGroup, [a, b], 0.14, 0.18, this.matPaddle);
        const nextPad = { ...pad, angleRad: pad.angleRad + Math.PI / 4 };
        const [ga, gb] = getPivotPaddleEndpoints(nextPad);
        this.addRibbon(this.fixturesGroup, [ga, gb], 0.08, 0.12, this.matPaddleGhost);
      }
    }

    // 24. Momentum Transfer sliding block
    if (config.momentumBlocks) {
      for (const blk of board.momentumBlocks) {
        const geo = new THREE.BoxGeometry(blk.halfSize * 1.5, 0.34, blk.halfSize * 1.1);
        const mesh = new THREE.Mesh(geo, this.matMomentumBlock);
        const x = blk.center.x + (blk.axis === 'x' ? blk.offset : 0);
        const y = blk.center.y + (blk.axis === 'y' ? blk.offset : 0);
        simToWorld({ x, y }, -0.05, mesh.position);
        this.fixturesGroup.add(mesh);
      }
    }

    // 59. Ricochet Mines
    for (const mine of board.ricochetMines) {
      if (mine.detonated) continue;
      const geo = new THREE.SphereGeometry(0.18, 8, 8);
      const mesh = new THREE.Mesh(geo, this.matMine);
      simToWorld(mine.position, 0.04, mesh.position);
      this.fixturesGroup.add(mesh);
    }

    // 54. Paint-Tag Reflective Gel
    for (const gel of board.paintGelZones) {
      const geo = new THREE.CircleGeometry(0.55, 14);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, this.matGel);
      simToWorld(gel.position, 0.05, mesh.position);
      this.fixturesGroup.add(mesh);
    }

    // 62. Wall Wear & Exposed Copper Conduits
    if (config.wallWearAndTear) {
      for (const spot of board.wallWearSpots) {
        if (!spot.conduitExposed && spot.hits < 2) continue;
        const geo = new THREE.RingGeometry(0.18, spot.conduitExposed ? 0.48 : 0.32, 12);
        geo.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(geo, this.matConduit);
        simToWorld(spot.position, 0.07, mesh.position);
        this.fixturesGroup.add(mesh);
      }
    }
  }

  setLastShotTrace(points: readonly Vec2[], enabled: boolean): void {
    disposeGroupChildren(this.lastTraceGroup);
    if (!enabled || points.length < 2) return;
    this.lastTraceAge = 0;
    this.matTraceWarm.opacity = 0.34;
    this.matTraceCool.opacity = 0.28;
    this.addRibbon(
      this.lastTraceGroup,
      points,
      0.07,
      0.075,
      this.matTraceWarm,
      this.matTraceCool,
    );
  }

  setBookmarkLine(points: readonly Vec2[]): void {
    disposeGroupChildren(this.bookmarkGroup);
    if (points.length < 2) return;
    this.addRibbon(this.bookmarkGroup, points, 0.09, 0.07, this.matBookmark);
  }

  setSplitWaypoints(nodes: readonly Vec2[], isSymmetrical: boolean): void {
    disposeGroupChildren(this.waypointsGroup);
    const mat = isSymmetrical ? this.matWaypointMatch : this.matWaypointPending;
    for (const n of nodes) {
      const geo = new THREE.RingGeometry(0.24, 0.38, 16);
      geo.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(geo, mat);
      simToWorld(n, 0.08, m.position);
      this.waypointsGroup.add(m);
    }
    if (nodes.length === 2) {
      this.addRibbon(this.waypointsGroup, nodes, 0.08, 0.08, mat);
    }
  }

  setTrajectoryShadows(shadows: readonly RecordedShotRecipe[], visible: boolean): void {
    disposeGroupChildren(this.shadowsGroup);
    if (!visible) return;
    shadows.forEach((rec, idx) => {
      this.addRibbon(
        this.shadowsGroup,
        rec.pathPoints,
        0.055 + idx * 0.008,
        0.065,
        idx === 0 ? this.matShadowGold : this.matShadowCyan,
      );
    });
  }

  setFocalLock(pos: Vec2 | null, isHitByAim: boolean): void {
    if (!pos) {
      this.focalRing.visible = false;
      return;
    }
    this.focalRing.visible = true;
    simToWorld(pos, 0.08, this.focalRing.position);
    this.focalRing.material = isHitByAim ? this.matFocalBlue : this.matFocalAmber;
  }

  setCornerPocketHighlight(pos: Vec2 | null): void {
    if (!pos) {
      this.cornerGlowMesh.visible = false;
      return;
    }
    this.cornerGlowMesh.visible = true;
    simToWorld(pos, 0.09, this.cornerGlowMesh.position);
  }

  showPolygonOrSweepFlash(points: readonly Vec2[]): void {
    disposeGroupChildren(this.transientFxGroup);
    if (points.length < 2) return;
    const closed = points.length >= 3 ? [...points, points[0]] : points;
    this.addRibbon(this.transientFxGroup, closed, 0.16, 0.14, this.matPolygon);
    this.transientFxTimer = 1.25;
    this.matPolygon.opacity = 0.55;
  }

  setEnemyTelegraph(from: Vec2 | null, to: Vec2 | null): void {
    disposeGroupChildren(this.telegraphGroup);
    if (!from || !to) return;
    this.addRibbon(this.telegraphGroup, [from, to], 0.12, 0.07, this.matTelegraph);
  }

  /**
   * Renders or hides the temporary local Quick Snapshot ghost overlay in 3D:
   * saved trajectory ribbon + bounce markers + translucent player & enemy position rings.
   */
  setQuickSnapshot(snapshot: ArenaQuickSnapshot | null, visible: boolean): void {
    disposeGroupChildren(this.snapshotGroup);
    disposeGroupChildren(this.batch2FixturesGroup);
    if (!snapshot || !visible) return;

    if (snapshot.trajectoryPoints.length >= 2) {
      this.addRibbon(
        this.snapshotGroup,
        snapshot.trajectoryPoints,
        0.13,
        0.105,
        this.matSnapshotRibbon,
      );
      for (let i = 1; i < snapshot.trajectoryPoints.length - 1; i++) {
        const pt = snapshot.trajectoryPoints[i];
        const dotGeo = new THREE.CircleGeometry(0.18, 12);
        dotGeo.rotateX(-Math.PI / 2);
        const dot = new THREE.Mesh(dotGeo, this.matSnapshotRibbon);
        simToWorld(pt, 0.145, dot.position);
        this.snapshotGroup.add(dot);
      }
    }

    // Saved player origin ring
    const pRingGeo = new THREE.RingGeometry(0.42, 0.56, 20);
    pRingGeo.rotateX(-Math.PI / 2);
    const pRing = new THREE.Mesh(pRingGeo, this.matSnapshotPlayer);
    simToWorld(snapshot.playerPosition, 0.09, pRing.position);
    this.snapshotGroup.add(pRing);

    // Saved enemy ghost rings
    for (const enemy of snapshot.enemies) {
      const eRingGeo = new THREE.RingGeometry(0.34, 0.48, 16);
      eRingGeo.rotateX(-Math.PI / 2);
      const eRing = new THREE.Mesh(eRingGeo, this.matSnapshotGhost);
      simToWorld(enemy.position, 0.085, eRing.position);
      this.snapshotGroup.add(eRing);
    }
  }

  pulseLedChain(bankCount: number): void {
    this.ledChainEnergy = Math.min(1, 0.35 + bankCount * 0.16);
  }

  applyTheme(theme: SignatureTheme): void {
    if (theme === 'billiards') {
      this.matPolygon.color.setHex(0x34d399);
      this.matTraceWarm.color.setHex(0xfbbf24);
    } else if (theme === 'arcade') {
      this.matPolygon.color.setHex(0xe879f9);
      this.matTraceWarm.color.setHex(0xf43f5e);
    } else {
      this.matPolygon.color.setHex(0x38bdf8);
      this.matTraceWarm.color.setHex(0xf97316);
    }
  }

  update(
    dt: number,
    elapsed: number,
    playerPos: Vec2,
    board: ArenaExpansionBoardState,
    config: ExpansionConfig,
    tableHalfW: number,
    tableHalfH: number,
  ): void {
    // Fade last-shot heat trace gently over 14s
    if (this.lastTraceGroup.children.length > 0) {
      this.lastTraceAge += dt;
      const fade = Math.max(0, 1 - this.lastTraceAge / 14);
      this.matTraceWarm.opacity = 0.34 * fade;
      this.matTraceCool.opacity = 0.28 * fade;
      if (fade <= 0) disposeGroupChildren(this.lastTraceGroup);
    }

    // Fade polygon / tether / clean sweep flash
    if (this.transientFxTimer > 0) {
      this.transientFxTimer = Math.max(0, this.transientFxTimer - dt);
      this.matPolygon.opacity = 0.55 * (this.transientFxTimer / 1.25);
      if (this.transientFxTimer <= 0) disposeGroupChildren(this.transientFxGroup);
    }

    // Item 65: Rhythm Bank beat ring around player
    this.rhythmRing.visible = config.rhythmBankCadence;
    if (config.rhythmBankCadence) {
      simToWorld(playerPos, 0.04, this.rhythmRing.position);
      const beatPhase = (elapsed * 2.0) % 1; // 120 BPM beat
      const scale = 0.78 + beatPhase * 0.38;
      this.rhythmRing.scale.setScalar(scale);
      this.matRhythm.opacity = (1 - beatPhase) * 0.42;
    }

    // Item 68: Reactive LED Chase Border
    this.ledBorderGroup.visible = config.reactiveLedBorder;
    if (config.reactiveLedBorder && this.ledNodes.length > 0) {
      this.ledChainEnergy = Math.max(0, this.ledChainEnergy - dt * 0.32);
      const head = Math.floor(elapsed * (6 + this.ledChainEnergy * 14)) % this.ledNodes.length;
      for (let i = 0; i < this.ledNodes.length; i++) {
        const dist = Math.min(
          Math.abs(i - head),
          this.ledNodes.length - Math.abs(i - head),
        );
        const lit = Math.max(0, 1 - dist / 4);
        const mat = this.ledNodes[i].material as THREE.MeshBasicMaterial;
        mat.opacity = 0.16 + lit * (0.32 + this.ledChainEnergy * 0.52);
        mat.color.setHex(this.ledChainEnergy > 0.45 && lit > 0.4 ? 0xfbbf24 : 0x2dd4bf);
      }
    }

    // Item 71: Wind dust motes drift
    if (this.windPoints && config.windDriftEnabled) {
      const posAttr = this.windPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        let x = posAttr.getX(i) + board.windVector.x * dt * 14;
        let z = posAttr.getZ(i) - board.windVector.y * dt * 14;
        if (x > tableHalfW) x = -tableHalfW;
        if (x < -tableHalfW) x = tableHalfW;
        if (z > tableHalfH) z = -tableHalfH;
        if (z < -tableHalfH) z = tableHalfH;
        posAttr.setXYZ(i, x, posAttr.getY(i), z);
      }
      posAttr.needsUpdate = true;
    }
  }

  syncBatch2Fixtures(config: ExpansionConfig, evolution: ArenaEvolutionState): void {
    if (!this.batch2FixturesGroup.parent) {
      this.root.add(this.batch2FixturesGroup);
    }
    disposeGroupChildren(this.batch2FixturesGroup);

    // Phase 6 fixtures
    if (config.refractionLens) {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.9, 0.9, 0.12, 24),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 }),
      );
      mesh.position.set(0, 0.14, 0);
      this.batch2FixturesGroup.add(mesh);
    }
    if (config.diffractionGrating) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.1, 0.25),
        new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.6 }),
      );
      strip.position.set(0, 0.12, -2.5);
      this.batch2FixturesGroup.add(strip);
    }
    if (config.retroReflector) {
      const prism = new THREE.Mesh(
        new THREE.ConeGeometry(0.6, 0.7, 3),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.65 }),
      );
      prism.position.set(5.5, 0.35, -3.5);
      this.batch2FixturesGroup.add(prism);
    }
    if (config.focalEllipseMode) {
      for (const fx of [-3.2, 3.2]) {
        const node = new THREE.Mesh(
          new THREE.RingGeometry(0.3, 0.5, 20),
          new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide, transparent: true, opacity: 0.75 }),
        );
        node.rotation.x = -Math.PI / 2;
        node.position.set(fx, 0.08, 0);
        this.batch2FixturesGroup.add(node);
      }
    }
    if (config.phaseShiftDelay) {
      const cap = new THREE.Mesh(
        new THREE.TorusGeometry(0.7, 0.08, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.7 }),
      );
      cap.rotation.x = Math.PI / 2;
      cap.position.set(-4.5, 0.12, 2.5);
      this.batch2FixturesGroup.add(cap);
    }

    // Phase 8 fixtures
    if (config.cryoGlassWalls || config.magmaCrustWalls || config.acousticGelPanels) {
      const wallColor = config.cryoGlassWalls ? 0x67e8f9 : config.magmaCrustWalls ? 0xf97316 : 0x4ade80;
      const overlay = new THREE.Mesh(
        new THREE.BoxGeometry(12.2, 0.18, 0.18),
        new THREE.MeshBasicMaterial({ color: wallColor, transparent: true, opacity: 0.55 }),
      );
      overlay.position.set(0, 0.25, -4.4);
      this.batch2FixturesGroup.add(overlay);
    }
    if (config.conductivePuddles) {
      const puddle = new THREE.Mesh(
        new THREE.CircleGeometry(1.4, 24),
        new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.35 }),
      );
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.set(2.2, 0.04, 1.5);
      this.batch2FixturesGroup.add(puddle);
    }
    if (config.pendulumCleavers) {
      const cleaver = new THREE.Mesh(
        new THREE.BoxGeometry(0.25, 0.4, 2.2),
        new THREE.MeshBasicMaterial({ color: 0xf43f5e }),
      );
      cleaver.position.set(Math.sin(evolution.pendulumPhaseSec) * 3.5, 0.3, 0);
      this.batch2FixturesGroup.add(cleaver);
    }
    if (config.turntableFloor) {
      const disc = new THREE.Mesh(
        new THREE.RingGeometry(2.4, 2.65, 32),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.45 }),
      );
      disc.rotation.x = -Math.PI / 2;
      disc.rotation.z = evolution.turntableAngleDeg * (Math.PI / 180);
      disc.position.set(0, 0.05, 0);
      this.batch2FixturesGroup.add(disc);
    }
    if (config.blackoutFog) {
      const fogPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 10),
        new THREE.MeshBasicMaterial({ color: 0x020617, transparent: true, opacity: 0.55 }),
      );
      fogPlane.rotation.x = -Math.PI / 2;
      fogPlane.position.set(0, 0.03, 0);
      this.batch2FixturesGroup.add(fogPlane);
      for (const flare of evolution.blackoutFlarePositions) {
        const lightRing = new THREE.Mesh(
          new THREE.CircleGeometry(0.85, 16),
          new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.35 }),
        );
        lightRing.rotation.x = -Math.PI / 2;
        lightRing.position.set(flare.x, 0.06, -flare.y);
        this.batch2FixturesGroup.add(lightRing);
      }
    }
    if (config.quantumSuperposition) {
      for (const qx of [-1.8, 1.8]) {
        const holo = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.35),
          new THREE.MeshBasicMaterial({ color: 0xe879f9, wireframe: true }),
        );
        holo.position.set(qx, 0.4, -1.5);
        this.batch2FixturesGroup.add(holo);
      }
    }
  }

  triggerShatterOverkill(pos: Vec2): void {
    for (let i = 0; i < 6; i++) {
      const shard = new THREE.Mesh(
        new THREE.TetrahedronGeometry(0.22),
        new THREE.MeshBasicMaterial({ color: 0xf43f5e }),
      );
      const ang = (i / 6) * Math.PI * 2;
      shard.position.set(pos.x + Math.cos(ang) * 0.6, 0.35, -pos.y + Math.sin(ang) * 0.6);
      this.transientFxGroup.add(shard);
    }
    this.transientFxTimer = 0.8;
  }

  triggerVictoryFireworks(pathPoints: Vec2[]): void {
    for (let i = 1; i < Math.min(pathPoints.length, 4); i++) {
      const pt = pathPoints[i];
      const burst = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 8, 8),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfacc15 : 0x38bdf8, transparent: true, opacity: 0.85 }),
      );
      burst.position.set(pt.x, 0.5, -pt.y);
      this.transientFxGroup.add(burst);
    }
    this.transientFxTimer = 1.2;
  }

  /**
   * Renders faint dotted lines on the arena floor tracing the player's last 3 shots
   * so bank shot angles and bounce vertices can be compared and refined.
   */
  setPersistentTrajectoryPaths(
    paths: readonly (readonly Vec2[])[],
    enabled: boolean,
  ): void {
    disposeGroupChildren(this.persistentTrajectoriesGroup);
    if (!enabled || paths.length === 0) return;

    const recent = paths.slice(-3);
    const palette: THREE.MeshBasicMaterial[] =
      recent.length === 1
        ? [this.matPersistentShotNewest]
        : recent.length === 2
          ? [this.matPersistentShotMid, this.matPersistentShotNewest]
          : [
              this.matPersistentShotOldest,
              this.matPersistentShotMid,
              this.matPersistentShotNewest,
            ];

    const dotSpacing = 0.34;
    const dummy = new THREE.Object3D();

    for (let pIdx = 0; pIdx < recent.length; pIdx++) {
      const pts = recent[pIdx];
      if (pts.length < 2) continue;
      const mat = palette[pIdx];
      const heightY = 0.082 + pIdx * 0.006;

      const dotPositions: Array<{ x: number; z: number }> = [];
      const vertexPositions: Array<{ x: number; z: number }> = [];

      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const segLen = Math.hypot(dx, dy);
        if (segLen < 0.04 || segLen > 28) continue;

        const ux = dx / segLen;
        const uy = dy / segLen;
        for (let d = 0.12; d < segLen - 0.08; d += dotSpacing) {
          dotPositions.push({
            x: a.x + ux * d,
            z: -(a.y + uy * d),
          });
        }

        if (i > 0) {
          vertexPositions.push({ x: a.x, z: -a.y });
        }
      }

      if (dotPositions.length > 0) {
        const dotGeo = new THREE.CircleGeometry(0.052, 8);
        dotGeo.rotateX(-Math.PI / 2);
        const instanced = new THREE.InstancedMesh(dotGeo, mat, dotPositions.length);
        for (let k = 0; k < dotPositions.length; k++) {
          dummy.position.set(dotPositions[k].x, heightY, dotPositions[k].z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          instanced.setMatrixAt(k, dummy.matrix);
        }
        instanced.instanceMatrix.needsUpdate = true;
        this.persistentTrajectoriesGroup.add(instanced);
      }

      for (const vp of vertexPositions) {
        const ringGeo = new THREE.RingGeometry(0.085, 0.135, 14);
        ringGeo.rotateX(-Math.PI / 2);
        const ring = new THREE.Mesh(ringGeo, mat);
        ring.position.set(vp.x, heightY + 0.004, vp.z);
        this.persistentTrajectoriesGroup.add(ring);
      }
    }
  }

  /**
   * Overlays a faint density heatmap on the arena floor showing locations where
   * the player most frequently exhausts their slug magazine.
   */
  setAmmoConsumptionHeatmap(
    samples: readonly AmmoExhaustionSample[],
    tableHalfW: number,
    tableHalfH: number,
    enabled: boolean,
  ): void {
    disposeGroupChildren(this.ammoHeatmapGroup);
    if (this.ammoHeatmapTexture) {
      this.ammoHeatmapTexture.dispose();
      this.ammoHeatmapTexture = null;
    }
    if (this.ammoHeatmapMaterial) {
      this.ammoHeatmapMaterial.dispose();
      this.ammoHeatmapMaterial = null;
    }
    if (!enabled || samples.length === 0) return;

    const texW = 128;
    const texH = 128;
    const density = new Float32Array(texW * texH);
    const radiusSim = Math.max(2.1, Math.min(tableHalfW, tableHalfH) * 0.28);
    const invTwoSigmaSq = 1 / (2 * (radiusSim * 0.45) * (radiusSim * 0.45));

    let maxDensity = 0;
    for (let py = 0; py < texH; py++) {
      const simY = (1 - (py + 0.5) / texH) * (tableHalfH * 2) - tableHalfH;
      for (let px = 0; px < texW; px++) {
        const simX = ((px + 0.5) / texW) * (tableHalfW * 2) - tableHalfW;
        let acc = 0;
        for (let s = 0; s < samples.length; s++) {
          const sample = samples[s];
          const dx = simX - sample.x;
          const dy = simY - sample.y;
          const distSq = dx * dx + dy * dy;
          if (distSq > radiusSim * radiusSim * 2.2) continue;
          acc += sample.weight * Math.exp(-distSq * invTwoSigmaSq);
        }
        const idx = py * texW + px;
        density[idx] = acc;
        if (acc > maxDensity) maxDensity = acc;
      }
    }

    if (maxDensity <= 0.01) return;

    const canvas = document.createElement('canvas');
    canvas.width = texW;
    canvas.height = texH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const imgData = ctx.createImageData(texW, texH);
    const data = imgData.data;
    const normDenom = Math.max(1.25, maxDensity);

    for (let i = 0; i < density.length; i++) {
      const t = Math.min(1, density[i] / normDenom);
      if (t < 0.06) continue;

      let r = 0;
      let g = 0;
      let b = 0;
      if (t < 0.45) {
        const k = t / 0.45;
        r = Math.round(56 + (245 - 56) * k);
        g = Math.round(189 + (158 - 189) * k);
        b = Math.round(248 + (11 - 248) * k);
      } else {
        const k = (t - 0.45) / 0.55;
        r = Math.round(245 + (244 - 245) * k);
        g = Math.round(158 + (63 - 158) * k);
        b = Math.round(11 + (94 - 11) * k);
      }
      const alpha = Math.round(Math.min(132, Math.pow(t, 0.85) * 132));
      const p = i * 4;
      data[p] = r;
      data[p + 1] = g;
      data[p + 2] = b;
      data[p + 3] = alpha;
    }

    ctx.putImageData(imgData, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    this.ammoHeatmapTexture = texture;

    const mat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.ammoHeatmapMaterial = mat;

    const planeGeo = new THREE.PlaneGeometry(tableHalfW * 2, tableHalfH * 2);
    planeGeo.rotateX(-Math.PI / 2);
    const plane = new THREE.Mesh(planeGeo, mat);
    plane.position.set(0, 0.056, 0);
    this.ammoHeatmapGroup.add(plane);

    // Faint perimeter rings around recent full-exhaustion spots for crisp positional legibility
    const fullExhaustions = samples.filter((s) => s.weight >= 0.9).slice(-6);
    for (const spot of fullExhaustions) {
      const ringGeo = new THREE.RingGeometry(0.42, 0.52, 20);
      ringGeo.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(ringGeo, this.matAmmoHeatmapRing);
      ring.position.set(spot.x, 0.062, -spot.y);
      this.ammoHeatmapGroup.add(ring);
    }
  }

  /**
   * Renders persistent color-coded bounce paths for the last 10 shots on the arena floor:
   * emerald lines for successful bank shots and coral-rose lines for missed shots.
   */
  setRicochetHistory(
    shots: readonly RicochetHistoryShot[],
    enabled: boolean,
  ): void {
    disposeGroupChildren(this.ricochetHistoryGroup);
    if (!enabled || shots.length === 0) return;

    const recent = shots.slice(-10);
    const total = recent.length;

    for (let idx = 0; idx < total; idx++) {
      const shot = recent[idx];
      if (shot.pathPoints.length < 2) continue;

      const recencyRatio = total <= 1 ? 1 : idx / (total - 1);
      const tier = recencyRatio >= 0.7 ? 2 : recencyRatio >= 0.35 ? 1 : 0;
      const mat = shot.succeeded
        ? this.matRicochetHitTiers[tier]
        : this.matRicochetMissTiers[tier];
      const y = 0.066 + idx * 0.0022;
      const width = shot.succeeded ? 0.052 : 0.04;

      this.addRibbon(this.ricochetHistoryGroup, shot.pathPoints, y, width, mat);

      // Bounce vertex markers along the shot's wall impact points
      for (let p = 1; p < shot.pathPoints.length - 1; p++) {
        const pt = shot.pathPoints[p];
        const markerGeo = new THREE.RingGeometry(0.075, 0.125, 4);
        markerGeo.rotateX(-Math.PI / 2);
        const marker = new THREE.Mesh(markerGeo, mat);
        marker.position.set(pt.x, y + 0.002, -pt.y);
        this.ricochetHistoryGroup.add(marker);
      }
    }
  }

  /**
   * Overlays a sector-based + radial intensity map on the arena floor showing which sectors
   * have absorbed the highest cumulative ricochet damage from the player's shots.
   */
  setDamageDealtHeatmap(
    samples: readonly DamageHeatmapSample[],
    tableHalfW: number,
    tableHalfH: number,
    enabled: boolean,
  ): void {
    disposeGroupChildren(this.damageHeatmapGroup);
    if (this.damageHeatmapTexture) {
      this.damageHeatmapTexture.dispose();
      this.damageHeatmapTexture = null;
    }
    if (this.damageHeatmapMaterial) {
      this.damageHeatmapMaterial.dispose();
      this.damageHeatmapMaterial = null;
    }
    if (!enabled || samples.length === 0) return;

    const texW = 128;
    const texH = 128;
    const sectorCols = 6;
    const sectorRows = 4;
    const sectorTotals = new Float32Array(sectorCols * sectorRows);
    let maxSectorTotal = 0;

    for (let s = 0; s < samples.length; s++) {
      const sample = samples[s];
      const u = Math.min(0.999, Math.max(0, (sample.x + tableHalfW) / (tableHalfW * 2)));
      const v = Math.min(0.999, Math.max(0, (sample.y + tableHalfH) / (tableHalfH * 2)));
      const col = Math.floor(u * sectorCols);
      const row = Math.floor((1 - v) * sectorRows);
      const sIdx = row * sectorCols + col;
      sectorTotals[sIdx] += Math.max(0, sample.damage);
      if (sectorTotals[sIdx] > maxSectorTotal) maxSectorTotal = sectorTotals[sIdx];
    }

    const density = new Float32Array(texW * texH);
    const radiusSim = Math.max(2.0, Math.min(tableHalfW, tableHalfH) * 0.25);
    const invTwoSigmaSq = 1 / (2 * (radiusSim * 0.44) * (radiusSim * 0.44));

    let maxPointDensity = 0;
    for (let py = 0; py < texH; py++) {
      const simY = (1 - (py + 0.5) / texH) * (tableHalfH * 2) - tableHalfH;
      for (let px = 0; px < texW; px++) {
        const simX = ((px + 0.5) / texW) * (tableHalfW * 2) - tableHalfW;
        let acc = 0;
        for (let s = 0; s < samples.length; s++) {
          const sample = samples[s];
          const dx = simX - sample.x;
          const dy = simY - sample.y;
          const distSq = dx * dx + dy * dy;
          if (distSq > radiusSim * radiusSim * 2.2) continue;
          acc += sample.damage * Math.exp(-distSq * invTwoSigmaSq);
        }
        const idx = py * texW + px;
        density[idx] = acc;
        if (acc > maxPointDensity) maxPointDensity = acc;
      }
    }

    if (maxSectorTotal <= 0 && maxPointDensity <= 0.01) return;

    const canvas = document.createElement('canvas');
    canvas.width = texW;
    canvas.height = texH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const imgData = ctx.createImageData(texW, texH);
    const data = imgData.data;
    const sectorNorm = Math.max(6, maxSectorTotal);
    const pointNorm = Math.max(6, maxPointDensity);

    for (let py = 0; py < texH; py++) {
      const row = Math.min(sectorRows - 1, Math.floor((py / texH) * sectorRows));
      for (let px = 0; px < texW; px++) {
        const col = Math.min(sectorCols - 1, Math.floor((px / texW) * sectorCols));
        const sectorT = Math.min(1, sectorTotals[row * sectorCols + col] / sectorNorm);
        const pointT = Math.min(1, density[py * texW + px] / pointNorm);
        const t = Math.min(1, sectorT * 0.42 + pointT * 0.72);
        if (t < 0.04) continue;

        let r = 0;
        let g = 0;
        let b = 0;
        if (t < 0.5) {
          // Teal-emerald → bright gold
          const k = t / 0.5;
          r = Math.round(45 + (250 - 45) * k);
          g = Math.round(212 + (204 - 212) * k);
          b = Math.round(191 + (21 - 191) * k);
        } else {
          // Bright gold → high-saturation magenta-crimson
          const k = (t - 0.5) / 0.5;
          r = Math.round(250 + (244 - 250) * k);
          g = Math.round(204 + (63 - 204) * k);
          b = Math.round(21 + (94 - 21) * k);
        }

        const alpha = Math.round(Math.min(142, Math.pow(t, 0.82) * 142));
        const p = (py * texW + px) * 4;
        data[p] = r;
        data[p + 1] = g;
        data[p + 2] = b;
        data[p + 3] = alpha;
      }
    }

    ctx.putImageData(imgData, 0, 0);

    // Subtle tactical sector borders for instant offensive saturation analysis
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.22)';
    ctx.lineWidth = 1;
    for (let c = 1; c < sectorCols; c++) {
      const gx = Math.round((c / sectorCols) * texW) + 0.5;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, texH);
      ctx.stroke();
    }
    for (let r = 1; r < sectorRows; r++) {
      const gy = Math.round((r / sectorRows) * texH) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(texW, gy);
      ctx.stroke();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    this.damageHeatmapTexture = texture;

    const mat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.damageHeatmapMaterial = mat;

    const planeGeo = new THREE.PlaneGeometry(tableHalfW * 2, tableHalfH * 2);
    planeGeo.rotateX(-Math.PI / 2);
    const plane = new THREE.Mesh(planeGeo, mat);
    plane.position.set(0, 0.052, 0);
    this.damageHeatmapGroup.add(plane);
  }

  dispose(): void {
    disposeGroupChildren(this.lastTraceGroup);
    disposeGroupChildren(this.bookmarkGroup);
    disposeGroupChildren(this.mirrorGroup);
    disposeGroupChildren(this.rulerGroup);
    disposeGroupChildren(this.waypointsGroup);
    disposeGroupChildren(this.shadowsGroup);
    disposeGroupChildren(this.fixturesGroup);
    disposeGroupChildren(this.transientFxGroup);
    disposeGroupChildren(this.telegraphGroup);
    disposeGroupChildren(this.snapshotGroup);
    disposeGroupChildren(this.batch2FixturesGroup);
    disposeGroupChildren(this.persistentTrajectoriesGroup);
    disposeGroupChildren(this.ammoHeatmapGroup);
    disposeGroupChildren(this.damageHeatmapGroup);
    disposeGroupChildren(this.ricochetHistoryGroup);
    if (this.ammoHeatmapTexture) {
      this.ammoHeatmapTexture.dispose();
      this.ammoHeatmapTexture = null;
    }
    if (this.ammoHeatmapMaterial) {
      this.ammoHeatmapMaterial.dispose();
      this.ammoHeatmapMaterial = null;
    }
    if (this.damageHeatmapTexture) {
      this.damageHeatmapTexture.dispose();
      this.damageHeatmapTexture = null;
    }
    if (this.damageHeatmapMaterial) {
      this.damageHeatmapMaterial.dispose();
      this.damageHeatmapMaterial = null;
    }
    for (const node of this.ledNodes) {
      (node.material as THREE.Material).dispose();
    }
    this.ledNodes = [];
    if (this.windPoints) {
      this.windPoints.geometry.dispose();
      this.windPoints = null;
    }
    this.focalRing.geometry.dispose();
    this.rhythmRing.geometry.dispose();
    this.cornerGlowMesh.geometry.dispose();
    this.ledGeo.dispose();

    [
      this.matTraceWarm,
      this.matTraceCool,
      this.matBookmark,
      this.matMirror,
      this.matRuler,
      this.matWaypointMatch,
      this.matWaypointPending,
      this.matFocalAmber,
      this.matFocalBlue,
      this.matShadowGold,
      this.matShadowCyan,
      this.matBountyGold,
      this.matSlingshot,
      this.matResonance,
      this.matPrism,
      this.matPaddle,
      this.matPaddleGhost,
      this.matMomentumBlock,
      this.matMine,
      this.matGel,
      this.matConduit,
      this.matPolygon,
      this.matTelegraph,
      this.matRhythm,
      this.matCornerGlow,
      this.matSnapshotRibbon,
      this.matSnapshotGhost,
      this.matSnapshotPlayer,
      this.matPersistentShotOldest,
      this.matPersistentShotMid,
      this.matPersistentShotNewest,
      ...this.matRicochetHitTiers,
      ...this.matRicochetMissTiers,
      this.matAmmoHeatmapRing,
      this.matWind,
    ].forEach((m) => m.dispose());
  }
}

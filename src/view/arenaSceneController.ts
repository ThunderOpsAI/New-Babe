import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ActiveShotCallout } from '../components/ShotAnnouncerOverlay';
import {
  SlowMotionReplayOverlayState,
  SlowMotionReplayVertexStamp,
  TacticalOverlayState,
} from '../components/TacticalOverlays';
import { SlugType } from '../core/arenaGeometry';
import {
  ArenaSession,
  FailReason,
  SessionState,
  StarObjectives,
} from '../core/arenaSession';
import { EnemyArchetype } from '../core/enemyAgent';
import {
  DIFFICULTY_PROFILES,
  ExpansionConfig,
  PROJECTILE_PAYLOADS,
  createDefaultExpansionConfig,
} from '../core/expansionConfig';
import {
  ArenaExpansionBoardState,
  applyWindDriftToPoints,
  computeTotalPathDistance,
  createExpansionBoardState,
  detectBlindSpotTargets,
  detectCornerPocketBounce,
  detectNearMissGraze,
  detectWallEdgeGraze,
  directionAngleDeg,
  evaluateBoardInteractions,
  evaluateSplitVectorSymmetry,
  findEnemiesInTetherTriangle,
  hasSharpOverchargeCorner,
  isDangerZonePath,
  rollBountyPocket,
  rotateVec2Deg,
  shortestAngleDeltaDeg,
  snapDirectionToIncrement,
} from '../core/expansionPhysics';
import {
  Vec2,
  distancePointToSegment,
  vecDistance,
  vecNormalized,
  vecSqrMagnitude,
  vecSub,
} from '../core/math2d';
import {
  ArenaQuickSnapshot,
  ProximityUrgency,
  computeSnapshotComparison,
  createArenaQuickSnapshot,
  evaluateEnemyProximityThreat,
  shouldTriggerProximityCue,
} from '../core/proximityAndSnapshot';
import { RicochetEventBus } from '../core/ricochetEventBus';
import {
  getRoom,
  getRoomEnemySpeed,
  getRoomParTimeSec,
  getRoomReinforcementPolicy,
} from '../core/roomCatalog';
import { SavedRoomBookmark } from '../core/roomBookmark';
import {
  RecordedShotRecipe,
  SessionComboState,
  createSessionComboState,
  evaluateShotCombos,
} from '../core/scoringAndCombos';
import { ShotResult, calculateDamage, simulateShot } from '../core/shotSimulator';
import {
  TACTICAL_PING_COOLDOWN_SEC,
  TACTICAL_PING_DURATION_SEC,
  clampPingPosition,
  computePingOpacity,
  evaluateChainCallout,
  shouldDismissPing,
} from '../core/tacticalFeatures';
import {
  AmmoExhaustionSample,
  ArenaExpansionVisuals,
  DamageHeatmapSample,
  RicochetHistoryShot,
} from './arenaExpansionVisuals';
import {
  buildOuterBeveledRailsGeometry,
  buildTableApronAndPedestalGeometry,
  buildTacticalFloorGeometry,
  buildWallBarGeometry,
} from './arenaTableArtBuilder';
import {
  TacticalPingVisual,
  createAmmoPickupVisual,
  createChargedBumperVisual,
  createCrownBossVisual,
  createDemolisherVisual,
  createEnergyGateVisual,
  createFrontShieldKnightVisual,
  createGoalPadVisual,
  createGruntVisual,
  createLockSwitchVisual,
  createPaintedBumperVisual,
  createPlayerVisual,
  createSlugBarrierVisual,
  createTacticalPingVisual,
} from './arenaUnitArtBuilder';
import { BankShotMaterials, createBankShotMaterials } from './bankShotMaterialLibrary';
import {
  AUDIO_PING_PLACE_EVENT,
  AUDIO_PING_READY_EVENT,
  AUDIO_WARNING_LOW_AMMO_EVENT,
  AudioMixSettings,
  SoundEngine,
} from './soundEngine';
import {
  ArenaEvolutionState,
  CounterSniperTracker,
  RiskRewardEconomyState,
  advanceTurnEvolution,
  applyGlassCannonModifier,
  applyHeatSinkBounce,
  checkDraftingSlipstream,
  checkGoldenRatio,
  checkSpareChangeDeflect,
  collectSalvageMagnetLoot,
  computeCameraMicroDrift,
  craftDualElement,
  createArenaEvolutionState,
  createRiskRewardEconomyState,
  cycleRouletteState,
  emitBatch2Callout,
  evaluateCalledPocket,
  primeDoubleOrNothing,
  recordBlackoutFlare,
  resolveRouletteImpact,
  shouldTriggerShatterFrame,
  stepArenaEvolution,
  stepSlowMoInspect,
  tickBountyContract,
  toggleShiftingLabyrinth,
} from '../core/batch2Systems';

export interface HudEnemyInfo {
  id: number;
  archetype: EnemyArchetype;
  hp: number;
  maxHp: number;
  isStaggered: boolean;
}

export interface ShotLogEntry {
  id: number;
  kind: 'shot' | 'ammo_pickup' | 'tactical_ping';
  shotNumber: number;
  bankCount: number;
  totalDamage: number;
  slugsAdded?: number;
  pingCoords?: { x: number; y: number };
  summary: string;
}

export interface SlugSwitchLogEntry {
  readonly id: number;
  readonly slugType: SlugType;
  readonly slugLabel: string;
  readonly roomElapsedSec: number;
  readonly timestampLabel: string;
}

export interface KillGalleryEntry {
  readonly archetype: EnemyArchetype;
  readonly defeatedCount: number;
  readonly totalDamageDealt: number;
  readonly totalMaxHp: number;
  readonly criticalEfficiencyPct: number;
}

export interface RoomEfficiencyRecord {
  readonly id: number;
  readonly roomNumber: number;
  readonly roomName: string;
  readonly totalBanks: number;
  readonly totalDamage: number;
  readonly cleared: boolean;
}

export interface PingAnalyticsSample {
  readonly id: number;
  readonly roomNumber: number;
  readonly coords: { x: number; y: number };
  readonly potentialDamage: number;
  readonly damageDealt: number;
  readonly successRate: number | null;
  readonly resolved: boolean;
}

export interface CrosshairChainBurst {
  readonly id: number;
  readonly bankCount: number;
  readonly effectiveMultiplier: number;
  readonly consecutiveChain: number;
  readonly totalDamage: number;
  readonly isNewBest: boolean;
}

export interface KillComboEvent {
  readonly id: number;
  readonly count: number;
  readonly windowMs: number;
}

export interface HudSnapshot {
  roomNumber: number;
  chapter: number;
  chapterName: string;
  roomName: string;
  isBossRoom: boolean;
  state: SessionState;
  failReason: FailReason;
  remainingSlugs: number;
  maxMagazine: number;
  standardLeadCount: number;
  bumperInkCount: number;
  activeSlugType: SlugType;
  shotsFired: number;
  totalBanks: number;
  maxBanksInSingleShot: number;
  earnedStars: number;
  objectives: StarObjectives;
  scavengedSlugsOnClear: number;
  aliveEnemies: HudEnemyInfo[];
  lastShotSummary: string;
  recentShots: ShotLogEntry[];
  recentSlugSwitches: SlugSwitchLogEntry[];
  damageHistory: number[];
  previewBankCount: number | null;
  previewDamage: number | null;
  isAiming: boolean;
  enemiesPaused: boolean;
  fastForwardActive: boolean;
  activatedSwitches: number;
  totalSwitches: number;
  requiredSwitchBanks: number;
  gatesOpen: boolean;
  goalUnlocked: boolean;
  isBossAlive: boolean;
  tacticalPingActive: boolean;
  tacticalPingBanks: number | null;
  tacticalPingDamage: number | null;
  bestChainMultiplier: number;
  consecutiveMultiBankShots: number;
  lastChainBurst: CrosshairChainBurst | null;
  lastKillCombo: KillComboEvent | null;
  playerScreenPos: { x: number; y: number };
  expansionConfig: ExpansionConfig;
  bestRecipe: RecordedShotRecipe | null;
  overlayState: TacticalOverlayState;
  proximityThreatLevel: ProximityUrgency;
  proximityCueCount: number;
  hasQuickSnapshot: boolean;
  quickSnapshotVisible: boolean;
  consecutiveClears: number;
  wallHoverPreviewActive: boolean;
  shotExitVelocity: number;
  roomElapsedSec: number;
  roomParTimeSec: number;
  pingCooldownRemainingSec: number;
  pingCooldownDurationSec: number;
  pingCooldownTriggerId: number;
  killGallery: KillGalleryEntry[];
  recordedTrajectoryPathCount: number;
  ammoExhaustionHotspotCount: number;
  damageHeatmapSampleCount: number;
  ricochetHistoryCount: number;
  pingAnalyticsHistory: PingAnalyticsSample[];
  pingModeActive: boolean;
  creativeShotStreak: number;
  styleMultiplier: number;
  bumperInkPaintedCount: number;
  totalArenaBumperCount: number;
  bumperInkCoveragePct: number;
  fastReloadEarned: boolean;
  fastReloadDeltaSec: number | null;
  roomEnemyHitShots: number;
  roomEfficiencyHistory: RoomEfficiencyRecord[];
}

interface ActiveTacticalPing {
  simPos: Vec2;
  age: number;
  visual: TacticalPingVisual;
  banks: number;
  damage: number;
  lastPlayerX: number;
  lastPlayerY: number;
  lastSlugType: SlugType;
}

interface TransientRing {
  mesh: THREE.Mesh;
  age: number;
  duration: number;
  maxScale: number;
}

interface ProjectileAnim {
  mesh: THREE.Mesh;
  points: Vec2[];
  progress: number;
  duration: number;
}

interface RecordedSlowMoClip {
  readonly shotNumber: number;
  readonly pathPoints: Vec2[];
  readonly vertexAnglesDeg: number[];
  readonly bankCount: number;
  readonly totalDamage: number;
  readonly wasInk: boolean;
  readonly clipDurationSec: number;
  readonly flightDurationSec: number;
}

interface EnemyVisualEntry {
  group: THREE.Group;
  hpFill: THREE.Mesh;
  hpBarGroup: THREE.Group;
}

interface SlugVisualEntry {
  group: THREE.Group;
  damaged: boolean;
  slugType: SlugType;
  length: number;
}

interface SwitchVisualEntry {
  group: THREE.Group;
  activated: boolean;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function simToWorld(v: Vec2, y: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(v.x, y, -v.y);
}

function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
    }
  });
}

// Reusable scratch vectors to avoid GC churn in the render loop
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpVecC = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();
const _ndc = new THREE.Vector2();
const _tablePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

export class ArenaSceneController {
  private readonly container: HTMLElement;
  private readonly onHudUpdate: (snapshot: HudSnapshot) => void;
  private readonly onShotCallout?: (callout: ActiveShotCallout) => void;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly raycaster = new THREE.Raycaster();
  private readonly materials: BankShotMaterials;
  private readonly sound = new SoundEngine();
  private arenaEvolutionState: ArenaEvolutionState = createArenaEvolutionState();
  private economyState: RiskRewardEconomyState = createRiskRewardEconomyState();
  private readonly counterSniperTracker = new CounterSniperTracker();
  private readonly eventBus = new RicochetEventBus();
  private readonly expansionVisuals = new ArenaExpansionVisuals();

  private readonly tableRoot = new THREE.Group();
  private readonly interactiveRoot = new THREE.Group();
  private readonly unitsRoot = new THREE.Group();
  private readonly barriersRoot = new THREE.Group();
  private readonly fxRoot = new THREE.Group();

  private playerVisual: THREE.Group | null = null;
  private goalVisual: THREE.Group | null = null;
  private goalVisualUnlocked = false;
  private readonly enemyVisuals = new Map<number, EnemyVisualEntry>();
  private readonly bumperVisuals = new Map<number, THREE.Group>();
  private readonly slugVisuals = new Map<number, SlugVisualEntry>();
  private readonly gateVisuals = new Map<number, THREE.Group>();
  private readonly switchVisuals = new Map<number, SwitchVisualEntry>();
  private readonly pickupVisuals = new Map<number, THREE.Group>();
  private readonly transientRings: TransientRing[] = [];
  private activeProjectile: ProjectileAnim | null = null;

  private readonly aimPreviewGroup = new THREE.Group();
  private readonly shotTrailGroup = new THREE.Group();
  private readonly pullCueGroup = new THREE.Group();
  private readonly pingPreviewGroup = new THREE.Group();
  private readonly wallHoverPreviewGroup = new THREE.Group();
  private readonly slowMoFirstBankMarkerGroup = new THREE.Group();

  private readonly aimMatLead: THREE.MeshBasicMaterial;
  private readonly aimMatInk: THREE.MeshBasicMaterial;
  private readonly pingRibbonMat: THREE.MeshBasicMaterial;
  private readonly wallHoverMat: THREE.MeshBasicMaterial;
  private readonly wallHoverLeadInMat: THREE.MeshBasicMaterial;
  private readonly wallHoverReticleMat: THREE.MeshBasicMaterial;
  private readonly slowMoFirstBankXMat: THREE.MeshBasicMaterial;
  private readonly trailMat: THREE.MeshBasicMaterial;
  private readonly cueMat: THREE.MeshBasicMaterial;
  private readonly hpBgMat: THREE.MeshBasicMaterial;
  private readonly hpFillMat: THREE.MeshBasicMaterial;
  private readonly ringGeo: THREE.RingGeometry;
  private readonly projectileGeo: THREE.SphereGeometry;
  private readonly envRT: THREE.WebGLRenderTarget;

  private session: ArenaSession;
  private expansionConfig: ExpansionConfig = createDefaultExpansionConfig();
  private comboState: SessionComboState = createSessionComboState();
  private boardState: ArenaExpansionBoardState;
  private lastShotSummary =
    'Move with WASD, right-click to place a Tactical Ping, drag & release to bank-shot!';
  private static readonly PING_RIBBON_BASE_OPACITY = 0.46;
  private static readonly WALL_HOVER_MAT_BASE_OPACITY = 0.34;
  private static readonly WALL_HOVER_LEADIN_BASE_OPACITY = 0.14;
  private static readonly WALL_HOVER_RETICLE_BASE_OPACITY = 0.46;

  private recentShots: ShotLogEntry[] = [];
  private nextShotLogId = 0;
  private recentSlugSwitches: SlugSwitchLogEntry[] = [];
  private nextSlugSwitchLogId = 0;
  private wallHoverPreviewActive = false;
  private wallHoverFadeAlpha = 0;
  private wallHoverTargetAlpha = 0;
  private pingGuideFadeAlpha = 0;
  private pingGuideTargetAlpha = 0;
  private lastHoverCheckMs = 0;
  private lastHoverClientPos: { x: number; y: number } | null = null;
  private damageHistory: number[] = [];
  private previewBankCount: number | null = null;
  private previewDamage: number | null = null;
  private enemiesPaused = false;
  private fastForwardActive = false;
  private tacticalPing: ActiveTacticalPing | null = null;
  private nextCalloutId = 0;
  private lastChainBurst: CrosshairChainBurst | null = null;
  private nextChainBurstId = 0;
  private readonly killComboWindowMs = 4500;
  private killComboCount = 0;
  private killComboLastKillMs = 0;
  private lastKillCombo: KillComboEvent | null = null;
  private nextKillComboId = 0;
  private consecutiveClears = 0;
  private enemySpawnTimerSec = 0;
  private shotExitVelocity = 0;
  private lastFiredExitVelocity = 0;
  private roomElapsedSec = 0;
  private wasInAmmoCrisis = false;
  private pingCooldownRemainingSec = 0;
  private pingCooldownTriggerId = 0;
  private recentShotPaths: Vec2[][] = [];
  private ricochetHistory: RicochetHistoryShot[] = [];
  private nextRicochetHistoryId = 0;
  private roomAmmoExhaustionMap = new Map<number, AmmoExhaustionSample[]>();
  private roomDamageHeatmapMap = new Map<number, DamageHeatmapSample[]>();
  private roomArchetypeDamage = new Map<EnemyArchetype, number>();
  private roomArchetypeKills = new Map<EnemyArchetype, number>();
  private roomArchetypeDefeatedMaxHp = new Map<EnemyArchetype, number>();
  private countedDefeatedEnemyIds = new Set<number>();
  private roomEnemyHitShots = 0;
  private roomTotalDamageDealt = 0;
  private roomEfficiencyHistory: RoomEfficiencyRecord[] = [];
  private nextRoomEfficiencyId = 0;
  private creativeShotStreak = 0;
  private lastMagExhaustedAtSec: number | null = null;
  private fastReloadEarnedInRoom = false;
  private fastReloadDeltaSec: number | null = null;
  private pingAnalyticsHistory: PingAnalyticsSample[] = [];
  private activePingAnalyticsId: number | null = null;
  private nextPingAnalyticsId = 0;
  private pingModeActive = false;

  // Phase 1–5 interactive expansion state
  private aimAngleDeg: number | null = null;
  private nudgeAngleDeg = 0;
  private lastProtractorBucket: number | null = null;
  private bookmarkedAngleDeg: number | null = null;
  private dangerZoneActive = false;
  private cornerPocketActive = false;
  private magnifierGraze: { distToEdge: number; cleared: boolean } | null = null;
  private splitWaypoints: Vec2[] = [];
  private splitVectorSymmetrical = false;
  private focalLockTarget: { kind: 'enemy' | 'bumper'; id: number; pos: Vec2 } | null = null;
  private lastDangerThrumMs = 0;
  private lastSonarPingMs = 0;
  private timeDilatedTimer = 0;
  private tiltFlashTimer = 0;
  private chainFreezeTimer = 0;
  private killCamTimer = 0;
  private killCamAnglesDeg: number[] = [];
  private lastSlowMoClip: RecordedSlowMoClip | null = null;
  private slowMoReplayActive = false;
  private slowMoReplayClipTimeSec = 0;
  private slowMoReplayLastBounceIdx = 0;
  private slowMoProjectileMesh: THREE.Mesh | null = null;
  private flightOdometerMeters: number | null = null;
  private bountySeed = 1;
  private proximityThreatLevel: ProximityUrgency = 'none';
  private lastProximityCueSec = -999;
  private proximityCueCount = 0;
  private quickSnapshot: ArenaQuickSnapshot | null = null;
  private quickSnapshotVisible = false;
  private nextSnapshotId = 0;
  private livePreviewPathPoints: Vec2[] = [];

  private readonly heldKeys = new Set<string>();
  private isDragging = false;
  private activePointerId: number | null = null;
  private dragStartWorld = new THREE.Vector3();
  private dragCurrentWorld = new THREE.Vector3();
  private lastAimDir: Vec2 = { x: 0, y: 1 };

  private shotTrailTimer = 0;
  private screenShakeTimer = 0;
  private screenShakeIntensity = 0;
  private cameraOffset = new THREE.Vector3(0, 22.5, 16.5);
  private cameraTarget = new THREE.Vector3(0, 0, 0);
  private cameraPos = new THREE.Vector3(0, 22.5, 16.5);

  private frameId = 0;
  private disposed = false;
  private lastTimeMs = performance.now();
  private elapsedSeconds = 0;
  private lastHudEmitMs = 0;
  private lastState: SessionState = SessionState.Active;

  private readonly handleResizeBound: () => void;
  private readonly handlePointerDownBound: (e: PointerEvent) => void;
  private readonly handlePointerMoveBound: (e: PointerEvent) => void;
  private readonly handlePointerUpBound: (e: PointerEvent) => void;
  private readonly handlePointerLeaveBound: () => void;
  private readonly handleWheelBound: (e: WheelEvent) => void;
  private readonly handleContextMenuBound: (e: MouseEvent) => void;
  private readonly handleKeyDownBound: (e: KeyboardEvent) => void;
  private readonly handleKeyUpBound: (e: KeyboardEvent) => void;
  private readonly handleBlurBound: () => void;

  constructor(
    container: HTMLElement,
    initialRoomNumber: number,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onShotCallout?: (callout: ActiveShotCallout) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onShotCallout = onShotCallout;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a1015);
    this.scene.fog = new THREE.FogExp2(0x0d141a, 0.0085);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    const aspect =
      (container.clientWidth || window.innerWidth) /
      Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(48, aspect, 0.3, 240);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.materials = createBankShotMaterials(maxAniso);

    this.aimMatLead = new THREE.MeshBasicMaterial({
      color: 0x4ce8ff,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.aimMatInk = new THREE.MeshBasicMaterial({
      color: 0x00f5d4,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.pingRibbonMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.wallHoverMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.wallHoverLeadInMat = new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.wallHoverReticleMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.slowMoFirstBankXMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.54,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.trailMat = new THREE.MeshBasicMaterial({
      color: 0xffc83d,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.cueMat = new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.hpBgMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      side: THREE.DoubleSide,
    });
    this.hpFillMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      side: THREE.DoubleSide,
    });
    this.ringGeo = new THREE.RingGeometry(0.18, 0.36, 20);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.projectileGeo = new THREE.SphereGeometry(0.24, 12, 12);

    this.setupLighting();

    this.scene.add(this.tableRoot);
    this.scene.add(this.interactiveRoot);
    this.scene.add(this.barriersRoot);
    this.scene.add(this.unitsRoot);
    this.scene.add(this.fxRoot);
    this.scene.add(this.expansionVisuals.root);
    this.fxRoot.add(this.aimPreviewGroup);
    this.fxRoot.add(this.shotTrailGroup);
    this.fxRoot.add(this.pullCueGroup);
    this.fxRoot.add(this.pingPreviewGroup);
    this.fxRoot.add(this.wallHoverPreviewGroup);
    this.fxRoot.add(this.slowMoFirstBankMarkerGroup);

    this.session = ArenaSession.startRoom(initialRoomNumber);
    this.boardState = createExpansionBoardState(
      this.session.roomDef.tableHalfW,
      this.session.roomDef.tableHalfH,
      initialRoomNumber,
    );
    this.updateCameraFraming();
    this.rebuildRoomVisuals();
    this.emitHud(true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.handleResizeBound = this.handleResize.bind(this);
    this.handlePointerDownBound = this.handlePointerDown.bind(this);
    this.handlePointerMoveBound = this.handlePointerMove.bind(this);
    this.handlePointerUpBound = this.handlePointerUp.bind(this);
    this.handlePointerLeaveBound = () => {
      this.lastHoverClientPos = null;
      this.clearWallHoverPreview();
    };
    this.handleWheelBound = this.handleWheel.bind(this);
    this.handleContextMenuBound = (e: MouseEvent) => e.preventDefault();
    this.handleKeyDownBound = this.handleKeyDown.bind(this);
    this.handleKeyUpBound = this.handleKeyUp.bind(this);
    this.handleBlurBound = this.handleBlur.bind(this);

    window.addEventListener('resize', this.handleResizeBound);
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.handlePointerDownBound);
    el.addEventListener('pointerleave', this.handlePointerLeaveBound);
    el.addEventListener('wheel', this.handleWheelBound, { passive: true });
    el.addEventListener('contextmenu', this.handleContextMenuBound);
    window.addEventListener('pointermove', this.handlePointerMoveBound);
    window.addEventListener('pointerup', this.handlePointerUpBound);
    window.addEventListener('pointercancel', this.handlePointerUpBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('blur', this.handleBlurBound);

    this.scheduleNextTick();
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0x88b4d8, 0x151e24, 0.78);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xf5faff, 1.85);
    keyLight.position.set(-12, 24, 12);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 65;
    const d = 18;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const warmFill = new THREE.PointLight(0xffb86b, 65, 44, 1.45);
    warmFill.position.set(-13, 8, 12);
    this.scene.add(warmFill);

    const coolFill = new THREE.PointLight(0x52c7f2, 58, 46, 1.45);
    coolFill.position.set(13, 8, -13);
    this.scene.add(coolFill);
  }

  private rebuildTableDiorama(tableHalfW: number, tableHalfH: number): void {
    while (this.tableRoot.children.length > 0) {
      const child = this.tableRoot.children[0];
      disposeObject3D(child);
      this.tableRoot.remove(child);
    }

    const width = tableHalfW * 2 + 0.6;
    const depth = tableHalfH * 2 + 0.6;

    const floorMesh = new THREE.Mesh(
      buildTacticalFloorGeometry(width, depth, 0.25),
      this.materials.floor,
    );
    floorMesh.receiveShadow = true;
    this.tableRoot.add(floorMesh);

    const railsMesh = new THREE.Mesh(
      buildOuterBeveledRailsGeometry(width, depth, 1.0, 0.9),
      this.materials.rail,
    );
    railsMesh.castShadow = true;
    railsMesh.receiveShadow = true;
    this.tableRoot.add(railsMesh);

    const apronMesh = new THREE.Mesh(
      buildTableApronAndPedestalGeometry(width, depth, 0.25, 1.25, 2.4),
      this.materials.pedestal,
    );
    apronMesh.receiveShadow = true;
    this.tableRoot.add(apronMesh);
  }

  private updateCameraFraming(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = w / h;
    this.camera.aspect = aspect;
    const zoomFactor = aspect < 0.85 ? 1.32 : aspect < 1.15 ? 1.12 : 1.0;
    this.cameraOffset.set(0, 21.5 * zoomFactor, 15.2 * zoomFactor);
    this.camera.updateProjectionMatrix();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    this.updateCameraFraming();
  }

  private handleWheel(e: WheelEvent): void {
    if (!this.expansionConfig.velocityScrubbing) return;
    const delta = e.deltaY < 0 ? 0.05 : -0.05;
    const nextPower = Math.max(0.7, Math.min(1.35, Math.round((this.expansionConfig.powerTier + delta) * 100) / 100));
    if (nextPower !== this.expansionConfig.powerTier) {
      this.expansionConfig = { ...this.expansionConfig, powerTier: nextPower };
      this.sound.playPrecisionClick(delta > 0);
      if (this.isDragging) {
        this.recomputeCurrentAimPreview();
      }
      this.emitHud(true);
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    this.sound.unlock();
    this.heldKeys.add(e.code);

    // Item 11: Pixel Nudge (A/D while dragging for 0.1° precision steps)
    if (this.isDragging && this.expansionConfig.pixelNudge && (e.code === 'KeyA' || e.code === 'KeyD')) {
      this.nudgeAngleDeg += e.code === 'KeyA' ? 0.1 : -0.1;
      this.sound.playPrecisionClick(true);
      this.recomputeCurrentAimPreview();
      return;
    }

    if (e.repeat) return;

    // Item 10: Bookmark Angle (Q)
    if (e.code === 'KeyQ' && this.expansionConfig.bookmarkAngle) {
      const ang = this.aimAngleDeg ?? directionAngleDeg(this.lastAimDir);
      this.bookmarkedAngleDeg = ang;
      const rad = (ang * Math.PI) / 180;
      const dir: Vec2 = { x: Math.cos(rad), y: Math.sin(rad) };
      const preview = simulateShot(
        this.session.playerPosition,
        dir,
        this.session.geometry,
        this.session.enemies,
        { maxBounces: 3, commitToArena: false, slugType: this.session.ammo.activeSlugType },
      );
      this.expansionVisuals.setBookmarkLine(preview.pathPoints);
      this.sound.playCameraShutter();
      this.emitHud(true);
      return;
    }

    // Item 12: Symmetry Mirror (Tab)
    if (e.code === 'Tab') {
      e.preventDefault();
      this.updateExpansionConfig({ symmetryMirror: !this.expansionConfig.symmetryMirror });
      return;
    }

    // Item 63: Tactical Ruler Grid (G)
    if (e.code === 'KeyG') {
      this.updateExpansionConfig({ tacticalRuler: !this.expansionConfig.tacticalRuler });
      return;
    }

    // Item 46: Remote Vector Snap (V or Space mid-flight)
    if (
      this.expansionConfig.remoteVectorSnap &&
      this.activeProjectile &&
      (e.code === 'KeyV' || e.code === 'Space')
    ) {
      this.triggerRemoteVectorSnap();
      return;
    }

    // Quick Snapshot capture (C) and overlay toggle / clear (X / Shift+X)
    if (e.code === 'KeyC') {
      this.captureQuickSnapshot();
      return;
    }

    if (e.code === 'KeyX') {
      if (e.shiftKey) {
        this.clearQuickSnapshot();
      } else {
        this.toggleQuickSnapshotOverlay();
      }
      return;
    }

    // Item 66: Board Tilt Nudge (B)
    if (e.code === 'KeyB' && this.expansionConfig.boardTiltEnabled) {
      this.triggerBoardTilt();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.heldKeys.delete(e.code);
    if (this.isDragging && (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'AltLeft' || e.code === 'AltRight')) {
      this.recomputeCurrentAimPreview();
    }
  }

  private handleBlur(): void {
    this.heldKeys.clear();
    if (this.fastForwardActive) {
      this.fastForwardActive = false;
      this.emitHud(true);
    }
  }

  getExpansionConfig(): ExpansionConfig {
    return this.expansionConfig;
  }

  updateExpansionConfig(patch: Partial<ExpansionConfig>): void {
    this.expansionConfig = { ...this.expansionConfig, ...patch };
    if (patch.signatureTheme) {
      this.sound.theme = patch.signatureTheme;
      this.expansionVisuals.applyTheme(patch.signatureTheme);
    }
    this.expansionVisuals.rebuildRulerAndMirror(
      this.session.roomDef.tableHalfW,
      this.session.roomDef.tableHalfH,
      this.expansionConfig,
    );
    if (patch.windDriftEnabled !== undefined) {
      this.expansionVisuals.rebuildWindMotes(
        this.session.roomDef.tableHalfW,
        this.session.roomDef.tableHalfH,
        this.expansionConfig.windDriftEnabled,
      );
    }
    this.expansionVisuals.syncBoardFixtures(this.boardState, this.expansionConfig);
    this.expansionVisuals.setTrajectoryShadows(
      this.comboState.topShadows,
      this.expansionConfig.trajectoryShadows,
    );
    if (patch.persistentTrajectoryPath !== undefined) {
      this.expansionVisuals.setPersistentTrajectoryPaths(
        this.recentShotPaths,
        this.expansionConfig.persistentTrajectoryPath,
      );
    }
    if (patch.ammoConsumptionHeatmap !== undefined) {
      this.expansionVisuals.setAmmoConsumptionHeatmap(
        this.roomAmmoExhaustionMap.get(this.session.roomNumber) ?? [],
        this.session.roomDef.tableHalfW,
        this.session.roomDef.tableHalfH,
        this.expansionConfig.ammoConsumptionHeatmap,
      );
    }
    if (patch.damageDealtHeatmap !== undefined) {
      this.expansionVisuals.setDamageDealtHeatmap(
        this.roomDamageHeatmapMap.get(this.session.roomNumber) ?? [],
        this.session.roomDef.tableHalfW,
        this.session.roomDef.tableHalfH,
        this.expansionConfig.damageDealtHeatmap,
      );
    }
    if (patch.ricochetHistory !== undefined) {
      this.expansionVisuals.setRicochetHistory(
        this.ricochetHistory,
        this.expansionConfig.ricochetHistory,
      );
    }
    if (!this.expansionConfig.enemyTargetTelegraph) {
      this.expansionVisuals.setEnemyTelegraph(null, null);
    }
    if (patch.slowMotionReplay !== undefined) {
      if (patch.slowMotionReplay) {
        if (this.lastSlowMoClip) {
          this.startSlowMotionReplay();
        }
      } else {
        this.stopSlowMotionReplay(false);
      }
    }
    if (patch.difficulty !== undefined) {
      this.enemySpawnTimerSec = 0;
    }
    if (this.isDragging) {
      this.recomputeCurrentAimPreview();
    } else if (patch.fullRicochetPathPreview !== undefined && this.lastHoverClientPos) {
      this.updateWallHoverPreview(this.lastHoverClientPos.x, this.lastHoverClientPos.y);
    }
    this.emitHud(true);
  }

  triggerExpansionAction(
    action:
      | 'rollBounty'
      | 'toggleShadows'
      | 'clearWaypoints'
      | 'replayKillCam'
      | 'restartSlowMoReplay',
  ): void {
    if (action === 'rollBounty') {
      this.bountySeed += 7;
      this.boardState.bountyPocket = rollBountyPocket(
        this.session.roomDef.tableHalfW,
        this.session.roomDef.tableHalfH,
        this.session.roomNumber + this.bountySeed,
      );
      this.expansionVisuals.syncBoardFixtures(this.boardState, this.expansionConfig);
      this.sound.playSpecialEffect('bounty');
      this.emitHud(true);
    } else if (action === 'toggleShadows') {
      this.updateExpansionConfig({ trajectoryShadows: !this.expansionConfig.trajectoryShadows });
    } else if (action === 'clearWaypoints') {
      this.splitWaypoints = [];
      this.splitVectorSymmetrical = false;
      this.expansionVisuals.setSplitWaypoints([], false);
      this.emitHud(true);
    } else if (action === 'replayKillCam' && this.comboState.bestRecipe) {
      this.startKillCamReplay(this.comboState.bestRecipe);
    } else if (action === 'restartSlowMoReplay' && this.lastSlowMoClip) {
      this.startSlowMotionReplay();
    }
  }

  private placeSlowMoFirstBankXMarker(collisionPoint: Vec2): void {
    this.clearRibbonGroup(this.slowMoFirstBankMarkerGroup);
    simToWorld(collisionPoint, 0.165, _tmpVecA);

    const armLen = 0.64;
    const armWidth = 0.105;
    for (const rotY of [Math.PI / 4, -Math.PI / 4]) {
      const geo = new THREE.PlaneGeometry(armLen, armWidth);
      geo.rotateX(-Math.PI / 2);
      const arm = new THREE.Mesh(geo, this.slowMoFirstBankXMat);
      arm.position.set(_tmpVecA.x, 0.165, _tmpVecA.z);
      arm.rotation.y = rotY;
      this.slowMoFirstBankMarkerGroup.add(arm);
    }
    this.slowMoFirstBankXMat.opacity = 0.54;
  }

  startSlowMotionReplay(): void {
    const clip = this.lastSlowMoClip;
    if (!clip || clip.pathPoints.length < 2) return;
    this.slowMoReplayActive = true;
    this.slowMoReplayClipTimeSec = 0;
    this.slowMoReplayLastBounceIdx = 0;

    this.setRibbonPoints(this.shotTrailGroup, clip.pathPoints, 0.2, 0.22, this.trailMat);
    this.trailMat.opacity = 0.94;
    this.shotTrailTimer = 0;

    // Automatically place a semi-transparent 'X' marker on the floor at the first bank collision point
    if (clip.bankCount >= 1 && clip.pathPoints.length >= 3) {
      this.placeSlowMoFirstBankXMarker(clip.pathPoints[1]);
    } else {
      this.clearRibbonGroup(this.slowMoFirstBankMarkerGroup);
    }

    if (!this.slowMoProjectileMesh) {
      const mat = clip.wasInk ? this.materials.neonInk : this.materials.neonLead;
      this.slowMoProjectileMesh = new THREE.Mesh(this.projectileGeo, mat);
      this.slowMoProjectileMesh.scale.setScalar(1.3);
      this.fxRoot.add(this.slowMoProjectileMesh);
    } else {
      this.slowMoProjectileMesh.material = clip.wasInk
        ? this.materials.neonInk
        : this.materials.neonLead;
    }
    const p0 = clip.pathPoints[0];
    this.slowMoProjectileMesh.position.set(p0.x, 0.28, -p0.y);
    this.sound.playSlowMoCue(true);
    this.emitHud(true);
  }

  stopSlowMotionReplay(syncConfig = true): void {
    const wasActive = this.slowMoReplayActive;
    this.slowMoReplayActive = false;
    this.slowMoReplayClipTimeSec = 0;
    this.slowMoReplayLastBounceIdx = 0;
    this.clearRibbonGroup(this.slowMoFirstBankMarkerGroup);
    if (this.slowMoProjectileMesh) {
      this.fxRoot.remove(this.slowMoProjectileMesh);
      this.slowMoProjectileMesh = null;
    }
    if (wasActive) {
      this.clearRibbonGroup(this.shotTrailGroup);
      this.sound.playSlowMoCue(false);
    }
    if (syncConfig && this.expansionConfig.slowMotionReplay) {
      this.expansionConfig = { ...this.expansionConfig, slowMotionReplay: false };
    }
    this.emitHud(true);
  }

  captureQuickSnapshot(): void {
    if (this.session.state !== SessionState.Active) return;

    let trajectoryPoints: Vec2[] = [];
    let aimAngleDeg: number;
    let predictedBanks: number;
    let predictedDamage: number;

    if (
      this.isDragging &&
      this.livePreviewPathPoints.length >= 2 &&
      this.aimAngleDeg !== null &&
      this.previewBankCount !== null &&
      this.previewDamage !== null
    ) {
      trajectoryPoints = this.livePreviewPathPoints;
      aimAngleDeg = this.aimAngleDeg;
      predictedBanks = this.previewBankCount;
      predictedDamage = this.previewDamage;
    } else {
      let dir = this.lastAimDir;
      if (this.tacticalPing) {
        const toPing = vecSub(this.tacticalPing.simPos, this.session.playerPosition);
        if (vecSqrMagnitude(toPing) > 0.04) {
          dir = vecNormalized(toPing);
        }
      }
      const preview = simulateShot(
        this.session.playerPosition,
        dir,
        this.session.geometry,
        this.session.enemies,
        {
          maxBounces: 4,
          commitToArena: false,
          slugType: this.session.ammo.activeSlugType,
        },
      );
      trajectoryPoints = this.expansionConfig.windDriftEnabled
        ? applyWindDriftToPoints(preview.pathPoints, this.boardState.windVector)
        : preview.pathPoints;
      aimAngleDeg = directionAngleDeg(dir);
      predictedBanks = preview.bankCount;
      predictedDamage = calculateDamage(preview.bankCount);
    }

    const id = ++this.nextSnapshotId;
    this.quickSnapshot = createArenaQuickSnapshot({
      id,
      roomNumber: this.session.roomNumber,
      capturedAtMs: Date.now(),
      tableHalfW: this.session.roomDef.tableHalfW,
      tableHalfH: this.session.roomDef.tableHalfH,
      playerPosition: this.session.playerPosition,
      enemies: this.session.enemies,
      bumperPositions: this.session.geometry.paintedBumpers.map((b) => b.position),
      slugType: this.session.ammo.activeSlugType,
      trajectoryPoints,
      aimAngleDeg,
      predictedBanks,
      predictedDamage,
    });
    this.quickSnapshotVisible = true;
    this.expansionVisuals.setQuickSnapshot(this.quickSnapshot, true);
    this.sound.playCameraShutter();
    this.emitHud(true);
  }

  toggleQuickSnapshotOverlay(): void {
    if (!this.quickSnapshot) {
      this.captureQuickSnapshot();
      return;
    }
    this.quickSnapshotVisible = !this.quickSnapshotVisible;
    this.expansionVisuals.setQuickSnapshot(this.quickSnapshot, this.quickSnapshotVisible);
    this.sound.playPrecisionClick(this.quickSnapshotVisible);
    this.emitHud(true);
  }

  clearQuickSnapshot(): void {
    if (!this.quickSnapshot && !this.quickSnapshotVisible) return;
    this.quickSnapshot = null;
    this.quickSnapshotVisible = false;
    this.expansionVisuals.setQuickSnapshot(null, false);
    this.sound.playPrecisionClick(false);
    this.emitHud(true);
  }

  loadRoom(roomNumber: number, carryOverLead = 0, carryOverInk = 0): void {
    this.session = ArenaSession.startRoom(roomNumber, carryOverLead, carryOverInk);
    this.lastState = this.session.state;
    this.isDragging = false;
    this.activePointerId = null;
    this.clearRibbonGroup(this.aimPreviewGroup);
    this.clearRibbonGroup(this.shotTrailGroup);
    this.clearRibbonGroup(this.pullCueGroup);
    this.clearRibbonGroup(this.slowMoFirstBankMarkerGroup);
    this.clearWallHoverPreview(true);
    this.clearTacticalPing(true);
    if (this.activeProjectile) {
      this.fxRoot.remove(this.activeProjectile.mesh);
      this.activeProjectile = null;
    }
    this.shotTrailTimer = 0;
    this.recentShots = [];
    this.recentSlugSwitches = [];
    this.recentShotPaths = [];
    this.ricochetHistory = [];
    this.roomArchetypeDamage.clear();
    this.roomArchetypeKills.clear();
    this.roomArchetypeDefeatedMaxHp.clear();
    this.countedDefeatedEnemyIds.clear();
    this.roomEnemyHitShots = 0;
    this.roomTotalDamageDealt = 0;
    this.lastMagExhaustedAtSec = null;
    this.fastReloadEarnedInRoom = false;
    this.fastReloadDeltaSec = null;
    this.activePingAnalyticsId = null;
    this.pingModeActive = false;
    this.expansionVisuals.setPersistentTrajectoryPaths(
      [],
      this.expansionConfig.persistentTrajectoryPath,
    );
    this.expansionVisuals.setRicochetHistory(
      [],
      this.expansionConfig.ricochetHistory,
    );
    this.expansionVisuals.setAmmoConsumptionHeatmap(
      this.roomAmmoExhaustionMap.get(this.session.roomNumber) ?? [],
      this.session.roomDef.tableHalfW,
      this.session.roomDef.tableHalfH,
      this.expansionConfig.ammoConsumptionHeatmap,
    );
    this.expansionVisuals.setDamageDealtHeatmap(
      this.roomDamageHeatmapMap.get(this.session.roomNumber) ?? [],
      this.session.roomDef.tableHalfW,
      this.session.roomDef.tableHalfH,
      this.expansionConfig.damageDealtHeatmap,
    );
    this.damageHistory = [];
    this.previewBankCount = null;
    this.previewDamage = null;
    this.aimAngleDeg = null;
    this.nudgeAngleDeg = 0;
    this.bookmarkedAngleDeg = null;
    this.dangerZoneActive = false;
    this.cornerPocketActive = false;
    this.magnifierGraze = null;
    this.splitWaypoints = [];
    this.splitVectorSymmetrical = false;
    this.focalLockTarget = null;
    this.timeDilatedTimer = 0;
    this.tiltFlashTimer = 0;
    this.chainFreezeTimer = 0;
    this.killCamTimer = 0;
    this.lastSlowMoClip = null;
    this.slowMoReplayActive = false;
    this.slowMoReplayClipTimeSec = 0;
    this.slowMoReplayLastBounceIdx = 0;
    if (this.slowMoProjectileMesh) {
      this.fxRoot.remove(this.slowMoProjectileMesh);
      this.slowMoProjectileMesh = null;
    }
    this.flightOdometerMeters = null;
    this.proximityThreatLevel = 'none';
    this.lastProximityCueSec = -999;
    this.livePreviewPathPoints = [];
    this.quickSnapshot = null;
    this.quickSnapshotVisible = false;
    this.lastChainBurst = null;
    this.killComboCount = 0;
    this.killComboLastKillMs = 0;
    this.lastKillCombo = null;
    this.enemySpawnTimerSec = 0;
    this.shotExitVelocity = 0;
    this.lastFiredExitVelocity = 0;
    this.roomElapsedSec = 0;
    this.wasInAmmoCrisis =
      this.session.ammo.maxMagazine > 0 &&
      this.session.ammo.remainingSlugs / this.session.ammo.maxMagazine < 0.2;
    this.pingCooldownRemainingSec = 0;
    this.comboState.allRoomShotsEfficient = true;
    this.boardState = createExpansionBoardState(
      this.session.roomDef.tableHalfW,
      this.session.roomDef.tableHalfH,
      roomNumber,
    );

    const def = getRoom(roomNumber);
    const reqBanks = def.switches[0]?.requiredBanks ?? 1;
    if (def.isBossRoom) {
      this.lastShotSummary = `WASD to move! Bank-hit ${def.switches.length} Switches (${reqBanks}+ banks) to open outer flank, defeat Crown Boss (5+ banks), & reach Goal!`;
    } else {
      this.lastShotSummary = `WASD to move! Bank-hit the Lock Switch (${reqBanks}+ bank) to open the Energy Gate, then sprint through the outer corridor to the Goal Pad!`;
    }

    this.rebuildRoomVisuals();
    // Snap camera immediately on room change
    const px = this.session.playerPosition.x * 0.42;
    const pz = -this.session.playerPosition.y * 0.42;
    this.cameraTarget.set(px, 0, pz);
    this.cameraPos.set(
      px + this.cameraOffset.x,
      this.cameraOffset.y,
      pz + this.cameraOffset.z,
    );
    this.camera.position.copy(this.cameraPos);
    this.camera.lookAt(this.cameraTarget);

    this.emitHud(true);
  }

  exportRoomBookmark(): SavedRoomBookmark {
    const activatedSwitchIndices: number[] = [];
    this.session.geometry.lockSwitches.forEach((sw, idx) => {
      if (sw.isActivated) activatedSwitchIndices.push(idx);
    });
    const collectedPickupIndices: number[] = [];
    this.session.geometry.ammoPickups.forEach((p, idx) => {
      if (p.collected) collectedPickupIndices.push(idx);
    });

    return {
      version: 1,
      savedAtIso: new Date().toISOString(),
      roomNumber: this.session.roomNumber,
      roomName: this.session.roomDef.name,
      chapter: this.session.roomDef.chapter,
      playerPosition: {
        x: this.session.playerPosition.x,
        y: this.session.playerPosition.y,
      },
      standardLeadCount: this.session.ammo.standardLeadCount,
      bumperInkCount: this.session.ammo.bumperInkCount,
      activeSlugType: this.session.ammo.activeSlugType,
      shotsFired: this.session.shotsFired,
      totalBanks: this.session.totalBanks,
      maxBanksInSingleShot: this.session.maxBanksInSingleShot,
      roomElapsedSec: this.roomElapsedSec,
      enemiesPaused: this.enemiesPaused,
      activatedSwitchIndices,
      gatesOpen: this.session.geometry.areGatesOpen,
      collectedPickupIndices,
      paintedBumpers: this.session.geometry.paintedBumpers.map((b) => ({
        position: { x: b.position.x, y: b.position.y },
        radius: b.radius,
      })),
      solidifiedSlugs: this.session.geometry.solidifiedSlugs.map((s) => ({
        a: { x: s.a.x, y: s.a.y },
        b: { x: s.b.x, y: s.b.y },
        type: s.type,
      })),
      enemies: this.session.enemies.map((e) => ({
        id: e.id,
        archetype: e.archetype,
        position: { x: e.position.x, y: e.position.y },
        facing: { x: e.facing.x, y: e.facing.y },
        hp: e.hp,
        maxHp: e.maxHp,
        radius: e.radius,
        zone: e.zone,
      })),
      expansionConfig: { ...this.expansionConfig },
    };
  }

  loadRoomBookmark(bookmark: SavedRoomBookmark): void {
    this.session = ArenaSession.fromBookmark(bookmark);
    this.lastState = this.session.state;
    this.expansionConfig = {
      ...createDefaultExpansionConfig(),
      ...bookmark.expansionConfig,
    };
    this.sound.theme = this.expansionConfig.signatureTheme;
    this.expansionVisuals.applyTheme(this.expansionConfig.signatureTheme);

    this.isDragging = false;
    this.activePointerId = null;
    this.clearRibbonGroup(this.aimPreviewGroup);
    this.clearRibbonGroup(this.shotTrailGroup);
    this.clearRibbonGroup(this.pullCueGroup);
    this.clearRibbonGroup(this.slowMoFirstBankMarkerGroup);
    this.clearWallHoverPreview(true);
    this.clearTacticalPing(true);
    if (this.activeProjectile) {
      this.fxRoot.remove(this.activeProjectile.mesh);
      this.activeProjectile = null;
    }
    if (this.slowMoProjectileMesh) {
      this.fxRoot.remove(this.slowMoProjectileMesh);
      this.slowMoProjectileMesh = null;
    }

    this.shotTrailTimer = 0;
    this.recentShots = [];
    this.recentSlugSwitches = [];
    this.recentShotPaths = [];
    this.ricochetHistory = [];
    this.roomArchetypeDamage.clear();
    this.roomArchetypeKills.clear();
    this.roomArchetypeDefeatedMaxHp.clear();
    this.countedDefeatedEnemyIds.clear();
    this.roomEnemyHitShots = 0;
    this.roomTotalDamageDealt = 0;
    this.lastMagExhaustedAtSec = null;
    this.fastReloadEarnedInRoom = false;
    this.fastReloadDeltaSec = null;
    this.activePingAnalyticsId = null;
    this.pingModeActive = false;
    this.expansionVisuals.setPersistentTrajectoryPaths(
      [],
      this.expansionConfig.persistentTrajectoryPath,
    );
    this.expansionVisuals.setRicochetHistory(
      [],
      this.expansionConfig.ricochetHistory,
    );
    this.expansionVisuals.setAmmoConsumptionHeatmap(
      this.roomAmmoExhaustionMap.get(this.session.roomNumber) ?? [],
      this.session.roomDef.tableHalfW,
      this.session.roomDef.tableHalfH,
      this.expansionConfig.ammoConsumptionHeatmap,
    );
    this.expansionVisuals.setDamageDealtHeatmap(
      this.roomDamageHeatmapMap.get(this.session.roomNumber) ?? [],
      this.session.roomDef.tableHalfW,
      this.session.roomDef.tableHalfH,
      this.expansionConfig.damageDealtHeatmap,
    );
    this.damageHistory = [];
    this.previewBankCount = null;
    this.previewDamage = null;
    this.aimAngleDeg = null;
    this.nudgeAngleDeg = 0;
    this.bookmarkedAngleDeg = null;
    this.dangerZoneActive = false;
    this.cornerPocketActive = false;
    this.magnifierGraze = null;
    this.splitWaypoints = [];
    this.splitVectorSymmetrical = false;
    this.focalLockTarget = null;
    this.timeDilatedTimer = 0;
    this.tiltFlashTimer = 0;
    this.chainFreezeTimer = 0;
    this.killCamTimer = 0;
    this.lastSlowMoClip = null;
    this.slowMoReplayActive = false;
    this.slowMoReplayClipTimeSec = 0;
    this.slowMoReplayLastBounceIdx = 0;
    this.flightOdometerMeters = null;
    this.proximityThreatLevel = 'none';
    this.lastProximityCueSec = -999;
    this.livePreviewPathPoints = [];
    this.quickSnapshot = null;
    this.quickSnapshotVisible = false;
    this.lastChainBurst = null;
    this.killComboCount = 0;
    this.killComboLastKillMs = 0;
    this.lastKillCombo = null;
    this.enemySpawnTimerSec = 0;
    this.shotExitVelocity = 0;
    this.lastFiredExitVelocity = 0;
    this.roomElapsedSec = bookmark.roomElapsedSec;
    this.enemiesPaused = bookmark.enemiesPaused;
    this.pingCooldownRemainingSec = 0;
    this.wasInAmmoCrisis =
      this.session.ammo.maxMagazine > 0 &&
      this.session.ammo.remainingSlugs / this.session.ammo.maxMagazine < 0.2;
    this.comboState.allRoomShotsEfficient = true;
    this.boardState = createExpansionBoardState(
      this.session.roomDef.tableHalfW,
      this.session.roomDef.tableHalfH,
      bookmark.roomNumber,
    );

    this.lastShotSummary = `Loaded bookmarked layout: Room ${bookmark.roomNumber} · ${bookmark.roomName}`;
    this.rebuildRoomVisuals();

    const px = this.session.playerPosition.x * 0.42;
    const pz = -this.session.playerPosition.y * 0.42;
    this.cameraTarget.set(px, 0, pz);
    this.cameraPos.set(
      px + this.cameraOffset.x,
      this.cameraOffset.y,
      pz + this.cameraOffset.z,
    );
    this.camera.position.copy(this.cameraPos);
    this.camera.lookAt(this.cameraTarget);

    this.sound.playPrecisionClick(true);
    this.emitHud(true);
  }

  retryRoom(): void {
    this.loadRoom(this.session.roomNumber);
  }

  advanceToNextRoom(): void {
    if (this.session.state !== SessionState.Cleared) return;
    try {
      const scavenged = this.session.scavengeForNextRoom();
      const nextRoomNum = this.session.roomNumber + 1;
      this.loadRoom(nextRoomNum, scavenged, 0);
      if (scavenged > 0) {
        this.lastShotSummary = `Scavenged +${scavenged} Lead slug${scavenged > 1 ? 's' : ''} into Room ${nextRoomNum}!`;
        this.emitHud(true);
      }
    } catch {
      // Already at final room
    }
  }

  selectSlugType(type: SlugType): void {
    const prevType = this.session.ammo.activeSlugType;
    if (this.session.ammo.selectSlugType(type)) {
      if (prevType !== type) {
        const clampedSec = Math.max(0, this.roomElapsedSec);
        const mins = Math.floor(clampedSec / 60);
        const secs = Math.floor(clampedSec % 60);
        const tenths = Math.floor((clampedSec % 1) * 10);
        const timestampLabel = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
        const slugLabel = type === SlugType.BumperInk ? 'Bumper Ink' : 'Standard Lead';
        this.recentSlugSwitches = [
          {
            id: ++this.nextSlugSwitchLogId,
            slugType: type,
            slugLabel,
            roomElapsedSec: this.roomElapsedSec,
            timestampLabel,
          },
          ...this.recentSlugSwitches,
        ].slice(0, 5);
      }
      this.emitHud(true);
    }
  }

  setEnemiesPaused(paused: boolean): void {
    this.enemiesPaused = paused;
    this.emitHud(true);
  }

  setFastForward(active: boolean): void {
    if (this.fastForwardActive === active) return;
    this.fastForwardActive = active;
    this.emitHud(true);
  }

  setPingMode(active: boolean): void {
    if (this.pingModeActive === active) return;
    this.pingModeActive = active;
    if (active && this.isDragging) {
      this.isDragging = false;
      this.activePointerId = null;
      this.clearRibbonGroup(this.aimPreviewGroup);
      this.clearRibbonGroup(this.pullCueGroup);
      this.previewBankCount = null;
      this.previewDamage = null;
      this.aimAngleDeg = null;
      this.livePreviewPathPoints = [];
      this.shotExitVelocity = this.lastFiredExitVelocity;
    }
    this.sound.playPrecisionClick(active);
    this.emitHud(true);
  }

  togglePingMode(): boolean {
    this.setPingMode(!this.pingModeActive);
    return this.pingModeActive;
  }

  setMuted(muted: boolean): void {
    this.sound.muted = muted;
  }

  setAudioMix(patch: Partial<AudioMixSettings>): void {
    this.sound.setAudioMix(patch);
  }

  getAudioMix(): AudioMixSettings {
    return this.sound.getAudioMix();
  }

  private clearDynamicVisuals(): void {
    this.enemyVisuals.forEach((entry) => {
      disposeObject3D(entry.group);
      this.unitsRoot.remove(entry.group);
    });
    this.enemyVisuals.clear();

    this.bumperVisuals.forEach((group) => {
      disposeObject3D(group);
      this.interactiveRoot.remove(group);
    });
    this.bumperVisuals.clear();

    this.slugVisuals.forEach((entry) => {
      disposeObject3D(entry.group);
      this.barriersRoot.remove(entry.group);
    });
    this.slugVisuals.clear();

    this.gateVisuals.forEach((group) => {
      disposeObject3D(group);
      this.interactiveRoot.remove(group);
    });
    this.gateVisuals.clear();

    this.switchVisuals.forEach((entry) => {
      disposeObject3D(entry.group);
      this.interactiveRoot.remove(entry.group);
    });
    this.switchVisuals.clear();

    this.pickupVisuals.forEach((group) => {
      disposeObject3D(group);
      this.interactiveRoot.remove(group);
    });
    this.pickupVisuals.clear();

    if (this.goalVisual) {
      disposeObject3D(this.goalVisual);
      this.interactiveRoot.remove(this.goalVisual);
      this.goalVisual = null;
    }

    if (this.playerVisual) {
      disposeObject3D(this.playerVisual);
      this.unitsRoot.remove(this.playerVisual);
      this.playerVisual = null;
    }

    while (this.interactiveRoot.children.length > 0) {
      const child = this.interactiveRoot.children[0];
      disposeObject3D(child);
      this.interactiveRoot.remove(child);
    }
  }

  private rebuildRoomVisuals(): void {
    this.clearDynamicVisuals();
    this.rebuildTableDiorama(
      this.session.roomDef.tableHalfW,
      this.session.roomDef.tableHalfH,
    );

    // 1. Static walls
    for (const wall of this.session.geometry.staticWalls) {
      const ax = wall.a.x;
      const az = -wall.a.y;
      const bx = wall.b.x;
      const bz = -wall.b.y;
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.01) continue;

      const wallMesh = new THREE.Mesh(
        buildWallBarGeometry(len, 0.28, 0.66),
        this.materials.rail,
      );
      wallMesh.position.set((ax + bx) * 0.5, -0.25, (az + bz) * 0.5);
      wallMesh.rotation.y = -Math.atan2(dz, dx);
      wallMesh.castShadow = true;
      wallMesh.receiveShadow = true;
      this.interactiveRoot.add(wallMesh);
    }

    // 2. Boost strips
    for (const strip of this.session.geometry.boostStrips) {
      const stripGroup = new THREE.Group();
      stripGroup.position.set(strip.position.x, -0.2, -strip.position.y);
      const yaw = Math.atan2(strip.direction.x, -strip.direction.y);
      stripGroup.rotation.y = yaw;

      const padGeo = new THREE.BoxGeometry(strip.width, 0.08, strip.length);
      const padMesh = new THREE.Mesh(padGeo, this.materials.neonLead);
      padMesh.position.y = 0.04;
      stripGroup.add(padMesh);

      for (let c = -1; c <= 1; c++) {
        const chevGeo = new THREE.ConeGeometry(0.22, 0.35, 3);
        chevGeo.rotateX(Math.PI / 2);
        const chev = new THREE.Mesh(chevGeo, this.materials.playerAccent);
        chev.position.set(0, 0.14, c * (strip.length * 0.28));
        stripGroup.add(chev);
      }

      this.interactiveRoot.add(stripGroup);
    }

    // 3. Pocket portals
    for (const portal of this.session.geometry.pocketPortals) {
      const entryVis = createChargedBumperVisual(this.materials, portal.radius, true);
      entryVis.position.set(portal.entryPosition.x, -0.24, -portal.entryPosition.y);
      this.interactiveRoot.add(entryVis);

      const exitVis = createChargedBumperVisual(this.materials, portal.radius, false);
      exitVis.position.set(portal.exitPosition.x, -0.24, -portal.exitPosition.y);
      this.interactiveRoot.add(exitVis);

      const linkPts = [
        new THREE.Vector3(portal.entryPosition.x, -0.2, -portal.entryPosition.y),
        new THREE.Vector3(portal.exitPosition.x, -0.2, -portal.exitPosition.y),
      ];
      const linkGeo = new THREE.BufferGeometry().setFromPoints(linkPts);
      const linkLine = new THREE.Line(
        linkGeo,
        new THREE.LineBasicMaterial({ color: 0x00f5d4, transparent: true, opacity: 0.25 }),
      );
      this.interactiveRoot.add(linkLine);
    }

    // 4. Player visual
    this.playerVisual = createPlayerVisual(this.materials);
    simToWorld(this.session.playerPosition, -0.24, this.playerVisual.position);
    this.playerVisual.lookAt(
      this.playerVisual.position.x,
      this.playerVisual.position.y,
      this.playerVisual.position.z - 1,
    );
    this.unitsRoot.add(this.playerVisual);

    this.goalVisualUnlocked = !this.session.isGoalUnlocked; // force create on first sync
    this.expansionVisuals.rebuildForRoom(
      this.session.roomDef.tableHalfW,
      this.session.roomDef.tableHalfH,
      this.expansionConfig,
    );
    this.expansionVisuals.applyTheme(this.expansionConfig.signatureTheme);
    this.expansionVisuals.syncBoardFixtures(this.boardState, this.expansionConfig);
    this.expansionVisuals.setTrajectoryShadows(
      this.comboState.topShadows,
      this.expansionConfig.trajectoryShadows,
    );
    this.syncDynamicVisuals(0);
  }

  private createEnemyVisualEntry(archetype: EnemyArchetype): EnemyVisualEntry {
    let group: THREE.Group;
    switch (archetype) {
      case EnemyArchetype.FrontShieldKnight:
        group = createFrontShieldKnightVisual(this.materials);
        break;
      case EnemyArchetype.Demolisher:
        group = createDemolisherVisual(this.materials);
        break;
      case EnemyArchetype.CrownBoss:
        group = createCrownBossVisual(this.materials);
        break;
      case EnemyArchetype.Grunt:
      default:
        group = createGruntVisual(this.materials);
        break;
    }

    const hpBarGroup = new THREE.Group();
    const barY = archetype === EnemyArchetype.CrownBoss ? 2.35 : 1.15;
    const barW = archetype === EnemyArchetype.CrownBoss ? 1.45 : 0.85;
    hpBarGroup.position.set(0, barY, 0);

    const bgMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(barW, 0.14),
      this.hpBgMat,
    );
    const fillGeo = new THREE.PlaneGeometry(barW - 0.06, 0.09);
    const fillMat = this.hpFillMat.clone();
    fillMat.color.setHex(
      archetype === EnemyArchetype.CrownBoss
        ? 0xfacc15
        : archetype === EnemyArchetype.FrontShieldKnight
          ? 0xfb923c
          : archetype === EnemyArchetype.Demolisher
            ? 0xc084fc
            : 0xf87171,
    );
    const hpFill = new THREE.Mesh(fillGeo, fillMat);
    hpFill.position.z = 0.01;
    hpBarGroup.add(bgMesh);
    hpBarGroup.add(hpFill);
    group.add(hpBarGroup);

    return { group, hpFill, hpBarGroup };
  }

  private syncDynamicVisuals(timeSec: number): void {
    // 1. Player
    if (this.playerVisual) {
      simToWorld(this.session.playerPosition, -0.24, this.playerVisual.position);
      _tmpVecA.set(
        this.playerVisual.position.x + this.lastAimDir.x,
        this.playerVisual.position.y,
        this.playerVisual.position.z - this.lastAimDir.y,
      );
      this.playerVisual.lookAt(_tmpVecA);
    }

    // 2. Energy Gates (visible while closed; vanish when unlocked)
    const activeGateIds = new Set<number>();
    for (const gate of this.session.geometry.gates) {
      if (gate.isOpen) continue;
      activeGateIds.add(gate.id);
      if (!this.gateVisuals.has(gate.id)) {
        const ax = gate.a.x;
        const az = -gate.a.y;
        const bx = gate.b.x;
        const bz = -gate.b.y;
        const len = Math.hypot(bx - ax, bz - az);
        const vis = createEnergyGateVisual(this.materials, len);
        vis.position.set((ax + bx) * 0.5, -0.24, (az + bz) * 0.5);
        vis.rotation.y = -Math.atan2(bz - az, bx - ax);
        this.interactiveRoot.add(vis);
        this.gateVisuals.set(gate.id, vis);
      }
    }
    for (const [id, group] of this.gateVisuals) {
      if (!activeGateIds.has(id)) {
        this.spawnRing(group.position.x, group.position.z, 0x34d399, 3.6);
        disposeObject3D(group);
        this.interactiveRoot.remove(group);
        this.gateVisuals.delete(id);
      }
    }

    // 3. Bank-Lock Switches
    for (const sw of this.session.geometry.lockSwitches) {
      const existing = this.switchVisuals.get(sw.id);
      if (!existing || existing.activated !== sw.isActivated) {
        if (existing) {
          disposeObject3D(existing.group);
          this.interactiveRoot.remove(existing.group);
        }
        const vis = createLockSwitchVisual(this.materials, sw.radius, sw.isActivated);
        simToWorld(sw.position, -0.24, vis.position);
        this.interactiveRoot.add(vis);
        this.switchVisuals.set(sw.id, { group: vis, activated: sw.isActivated });
      }
      const entry = this.switchVisuals.get(sw.id);
      if (entry) {
        const crystal = entry.group.getObjectByName('SwitchCrystal');
        if (crystal) {
          crystal.rotation.y = timeSec * (sw.isActivated ? 1.2 : 2.8);
          crystal.position.y = 0.68 + Math.sin(timeSec * 3.5 + sw.id) * 0.08;
        }
      }
    }

    // 4. Outer Extraction Goal Pad
    const goalUnlocked = this.session.isGoalUnlocked;
    if (!this.goalVisual || this.goalVisualUnlocked !== goalUnlocked) {
      if (this.goalVisual) {
        disposeObject3D(this.goalVisual);
        this.interactiveRoot.remove(this.goalVisual);
      }
      this.goalVisual = createGoalPadVisual(
        this.materials,
        this.session.geometry.goalZone.radius,
        goalUnlocked,
      );
      simToWorld(this.session.geometry.goalZone.position, -0.24, this.goalVisual.position);
      this.interactiveRoot.add(this.goalVisual);
      this.goalVisualUnlocked = goalUnlocked;
    }
    if (this.goalVisual && goalUnlocked) {
      const beacon = this.goalVisual.getObjectByName('GoalBeaconRing');
      if (beacon) {
        beacon.position.y = 0.55 + Math.sin(timeSec * 3.0) * 0.22;
        beacon.rotation.z = timeSec * 1.4;
      }
    }

    // 5. Ammo Pickups
    const activePickupIds = new Set<number>();
    for (const pickup of this.session.geometry.ammoPickups) {
      if (pickup.collected) continue;
      activePickupIds.add(pickup.id);
      let vis = this.pickupVisuals.get(pickup.id);
      if (!vis) {
        vis = createAmmoPickupVisual(
          this.materials,
          pickup.slugType === SlugType.BumperInk,
        );
        simToWorld(pickup.position, -0.24, vis.position);
        this.interactiveRoot.add(vis);
        this.pickupVisuals.set(pickup.id, vis);
      }
      vis.rotation.y = timeSec * 2.2 + pickup.id;
      vis.position.y = -0.22 + Math.sin(timeSec * 4.0 + pickup.id) * 0.07;
    }
    for (const [id, group] of this.pickupVisuals) {
      if (!activePickupIds.has(id)) {
        this.spawnRing(group.position.x, group.position.z, 0x2dd4bf, 1.5);
        disposeObject3D(group);
        this.interactiveRoot.remove(group);
        this.pickupVisuals.delete(id);
      }
    }

    // 6. Enemies
    const activeEnemyIds = new Set<number>();
    const chewedSlugIds = new Set<number>();

    for (const enemy of this.session.enemies) {
      if (!enemy.isAlive) continue;
      activeEnemyIds.add(enemy.id);
      if (enemy.chewingSlugId !== null) {
        chewedSlugIds.add(enemy.chewingSlugId);
      }

      let entry = this.enemyVisuals.get(enemy.id);
      if (!entry) {
        entry = this.createEnemyVisualEntry(enemy.archetype);
        this.unitsRoot.add(entry.group);
        this.enemyVisuals.set(enemy.id, entry);
      }

      simToWorld(enemy.position, -0.24, entry.group.position);
      if (enemy.isStaggered) {
        entry.group.position.x += Math.sin(timeSec * 42) * 0.09;
      }

      _tmpVecB.set(
        entry.group.position.x + enemy.facing.x,
        entry.group.position.y,
        entry.group.position.z - enemy.facing.y,
      );
      entry.group.lookAt(_tmpVecB);

      const ratio = Math.max(0.01, enemy.hp / enemy.maxHp);
      entry.hpFill.scale.x = ratio;
      entry.hpBarGroup.quaternion.copy(entry.group.quaternion).invert();
      entry.hpBarGroup.lookAt(this.camera.position);
    }

    let newlyKilledCount = 0;
    for (const [id, entry] of this.enemyVisuals) {
      if (!activeEnemyIds.has(id)) {
        newlyKilledCount++;
        this.spawnRing(entry.group.position.x, entry.group.position.z, 0xf97316, 2.2);
        disposeObject3D(entry.group);
        this.unitsRoot.remove(entry.group);
        this.enemyVisuals.delete(id);
      }
    }
    if (newlyKilledCount > 0 && this.session.state !== SessionState.Failed) {
      const nowMs = performance.now();
      if (
        this.killComboCount > 0 &&
        nowMs - this.killComboLastKillMs <= this.killComboWindowMs
      ) {
        this.killComboCount += newlyKilledCount;
      } else {
        this.killComboCount = newlyKilledCount;
      }
      this.killComboLastKillMs = nowMs;
      if (this.killComboCount >= 2) {
        this.lastKillCombo = {
          id: ++this.nextKillComboId,
          count: this.killComboCount,
          windowMs: this.killComboWindowMs,
        };
        this.emitHud(true);
      }
    }

    // 7. Painted bumpers
    const activeBumperIds = new Set<number>();
    for (const bumper of this.session.geometry.paintedBumpers) {
      activeBumperIds.add(bumper.id);
      if (!this.bumperVisuals.has(bumper.id)) {
        const vis = createPaintedBumperVisual(this.materials, bumper.radius, false);
        simToWorld(bumper.position, -0.24, vis.position);
        this.interactiveRoot.add(vis);
        this.bumperVisuals.set(bumper.id, vis);
      }
    }
    for (const [id, group] of this.bumperVisuals) {
      if (!activeBumperIds.has(id)) {
        disposeObject3D(group);
        this.interactiveRoot.remove(group);
        this.bumperVisuals.delete(id);
      }
    }

    // 8. Solidified slugs
    const activeSlugIds = new Set<number>();
    for (const slug of this.session.geometry.solidifiedSlugs) {
      activeSlugIds.add(slug.id);
      const isDamaged = chewedSlugIds.has(slug.id);
      const existing = this.slugVisuals.get(slug.id);

      if (!existing || existing.damaged !== isDamaged) {
        if (existing) {
          disposeObject3D(existing.group);
          this.barriersRoot.remove(existing.group);
        }

        const ax = slug.a.x;
        const az = -slug.a.y;
        const bx = slug.b.x;
        const bz = -slug.b.y;
        const dx = bx - ax;
        const dz = bz - az;
        const len = Math.max(0.85, Math.hypot(dx, dz));

        const vis = createSlugBarrierVisual(
          this.materials,
          slug.type === SlugType.BumperInk,
          len,
          isDamaged,
        );
        vis.position.set((ax + bx) * 0.5, -0.24, (az + bz) * 0.5);
        vis.rotation.y = -Math.atan2(dz, dx);
        this.barriersRoot.add(vis);
        this.slugVisuals.set(slug.id, {
          group: vis,
          damaged: isDamaged,
          slugType: slug.type,
          length: len,
        });
      }
    }

    for (const [id, entry] of this.slugVisuals) {
      if (!activeSlugIds.has(id)) {
        this.spawnRing(entry.group.position.x, entry.group.position.z, 0x38bdf8, 2.8);
        disposeObject3D(entry.group);
        this.barriersRoot.remove(entry.group);
        this.slugVisuals.delete(id);
      }
    }
  }

  private spawnRing(x: number, z: number, colorHex: number, maxScale = 1.8): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.set(x, 0.08, z);
    mesh.scale.setScalar(0.3);
    this.fxRoot.add(mesh);
    this.transientRings.push({ mesh, age: 0, duration: 0.48, maxScale });
  }

  private spawnProjectileAnim(
    points: readonly Vec2[],
    isInk: boolean,
    durationOverride?: number,
  ): void {
    if (this.activeProjectile) {
      this.fxRoot.remove(this.activeProjectile.mesh);
      this.activeProjectile = null;
    }
    if (points.length < 2) return;
    const mesh = new THREE.Mesh(
      this.projectileGeo,
      isInk ? this.materials.neonInk : this.materials.neonLead,
    );
    simToWorld(points[0], 0.22, mesh.position);
    this.fxRoot.add(mesh);
    const baseDur =
      durationOverride ??
      Math.min(0.46, (0.16 + points.length * 0.04) / Math.max(0.7, this.expansionConfig.powerTier));
    this.activeProjectile = {
      mesh,
      points: [...points],
      progress: 0,
      duration: baseDur,
    };
  }

  private clearRibbonGroup(group: THREE.Group): void {
    while (group.children.length > 0) {
      const child = group.children[0];
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
      group.remove(child);
    }
  }

  private setRibbonPoints(
    group: THREE.Group,
    points: readonly Vec2[],
    heightY: number,
    width: number,
    material: THREE.Material,
  ): void {
    this.clearRibbonGroup(group);
    if (points.length < 2) return;

    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      simToWorld(a, heightY, _tmpVecA);
      simToWorld(b, heightY, _tmpVecB);
      const dist = _tmpVecA.distanceTo(_tmpVecB);
      if (dist < 0.02 || dist > 30) continue;

      const isPortalJump = this.session.geometry.pocketPortals.some(
        (p) =>
          Math.hypot(a.x - p.entryPosition.x, a.y - p.entryPosition.y) < 0.9 &&
          Math.hypot(b.x - p.exitPosition.x, b.y - p.exitPosition.y) < 0.9,
      );
      if (isPortalJump) continue;

      const geo = new THREE.PlaneGeometry(dist, width);
      geo.rotateX(-Math.PI / 2);
      const seg = new THREE.Mesh(geo, material);
      seg.position.set(
        (_tmpVecA.x + _tmpVecB.x) * 0.5,
        heightY,
        (_tmpVecA.z + _tmpVecB.z) * 0.5,
      );
      seg.rotation.y = -Math.atan2(_tmpVecB.z - _tmpVecA.z, _tmpVecB.x - _tmpVecA.x);
      group.add(seg);

      if (i > 0) {
        const dotGeo = new THREE.CircleGeometry(width * 1.15, 10);
        dotGeo.rotateX(-Math.PI / 2);
        const dot = new THREE.Mesh(dotGeo, material);
        dot.position.set(_tmpVecA.x, heightY + 0.01, _tmpVecA.z);
        group.add(dot);
      }
    }
  }

  private applyWallHoverFadeOpacity(alpha: number): void {
    const clamped = Math.max(0, Math.min(1, alpha));
    const eased = clamped * clamped * (3 - 2 * clamped);
    this.wallHoverMat.opacity = ArenaSceneController.WALL_HOVER_MAT_BASE_OPACITY * eased;
    this.wallHoverLeadInMat.opacity =
      ArenaSceneController.WALL_HOVER_LEADIN_BASE_OPACITY * eased;
    this.wallHoverReticleMat.opacity =
      ArenaSceneController.WALL_HOVER_RETICLE_BASE_OPACITY * eased;
  }

  private clearWallHoverPreview(immediate = false): void {
    this.wallHoverTargetAlpha = 0;
    if (immediate) {
      this.wallHoverFadeAlpha = 0;
      this.applyWallHoverFadeOpacity(0);
      this.clearRibbonGroup(this.wallHoverPreviewGroup);
    }
    if (this.wallHoverPreviewActive) {
      this.wallHoverPreviewActive = false;
      this.emitHud(false);
    }
  }

  private findHoveredWallPoint(simPos: Vec2): Vec2 | null {
    let bestDist = Infinity;
    let bestPoint: Vec2 | null = null;

    const consider = (a: Vec2, b: Vec2, threshold: number) => {
      const hit = distancePointToSegment(simPos, a, b);
      if (hit.distance <= threshold && hit.distance < bestDist) {
        bestDist = hit.distance;
        bestPoint = hit.closest;
      }
    };

    for (const w of this.session.geometry.staticWalls) {
      consider(w.a, w.b, 0.85);
    }
    for (const g of this.session.geometry.gates) {
      if (!g.isOpen) {
        consider(g.a, g.b, 0.75);
      }
    }
    for (const s of this.session.geometry.solidifiedSlugs) {
      consider(s.a, s.b, 0.65);
    }

    return bestPoint;
  }

  private setWallHoverPathPreview(points: readonly Vec2[], hoveredWallPoint: Vec2): void {
    this.clearRibbonGroup(this.wallHoverPreviewGroup);
    if (points.length < 2) return;

    const addSegmentMesh = (
      a: Vec2,
      b: Vec2,
      heightY: number,
      width: number,
      mat: THREE.Material,
    ) => {
      simToWorld(a, heightY, _tmpVecA);
      simToWorld(b, heightY, _tmpVecB);
      const dist = _tmpVecA.distanceTo(_tmpVecB);
      if (dist < 0.03 || dist > 30) return;
      const geo = new THREE.PlaneGeometry(dist, width);
      geo.rotateX(-Math.PI / 2);
      const seg = new THREE.Mesh(geo, mat);
      seg.position.set(
        (_tmpVecA.x + _tmpVecB.x) * 0.5,
        heightY,
        (_tmpVecA.z + _tmpVecB.z) * 0.5,
      );
      seg.rotation.y = -Math.atan2(_tmpVecB.z - _tmpVecA.z, _tmpVecB.x - _tmpVecA.x);
      this.wallHoverPreviewGroup.add(seg);
    };

    // Subtle incoming sightline from striker to the first wall impact point
    addSegmentMesh(points[0], points[1], 0.12, 0.04, this.wallHoverLeadInMat);

    // Subtle dashed bounce path emanating from the crosshair wall contact point
    const dashLen = 0.42;
    const gapLen = 0.26;
    const stepLen = dashLen + gapLen;

    for (let i = 1; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const segDx = b.x - a.x;
      const segDy = b.y - a.y;
      const segLen = Math.hypot(segDx, segDy);
      if (segLen < 0.04 || segLen > 30) continue;

      const isPortalJump = this.session.geometry.pocketPortals.some(
        (p) =>
          Math.hypot(a.x - p.entryPosition.x, a.y - p.entryPosition.y) < 0.9 &&
          Math.hypot(b.x - p.exitPosition.x, b.y - p.exitPosition.y) < 0.9,
      );
      if (isPortalJump) continue;

      const ux = segDx / segLen;
      const uy = segDy / segLen;
      for (let d = 0; d < segLen; d += stepLen) {
        const end = Math.min(segLen, d + dashLen);
        if (end - d < 0.04) break;
        addSegmentMesh(
          { x: a.x + ux * d, y: a.y + uy * d },
          { x: a.x + ux * end, y: a.y + uy * end },
          0.135,
          0.062,
          this.wallHoverMat,
        );
      }

      if (i > 1) {
        simToWorld(a, 0.145, _tmpVecA);
        const dotGeo = new THREE.CircleGeometry(0.08, 10);
        dotGeo.rotateX(-Math.PI / 2);
        const dot = new THREE.Mesh(dotGeo, this.wallHoverMat);
        dot.position.set(_tmpVecA.x, 0.145, _tmpVecA.z);
        this.wallHoverPreviewGroup.add(dot);
      }
    }

    // Subtle contact ring anchored at the crosshair's wall impact point
    const anchor =
      vecDistance(points[1], hoveredWallPoint) <= 1.25 ? points[1] : hoveredWallPoint;
    simToWorld(anchor, 0.15, _tmpVecA);
    const reticleGeo = new THREE.RingGeometry(0.14, 0.21, 18);
    reticleGeo.rotateX(-Math.PI / 2);
    const reticle = new THREE.Mesh(reticleGeo, this.wallHoverReticleMat);
    reticle.position.set(_tmpVecA.x, 0.15, _tmpVecA.z);
    this.wallHoverPreviewGroup.add(reticle);
  }

  private updateWallHoverPreview(clientX: number, clientY: number, force = false): void {
    if (
      this.isDragging ||
      this.slowMoReplayActive ||
      this.session.state !== SessionState.Active ||
      !this.session.ammo.canFire
    ) {
      this.clearWallHoverPreview();
      return;
    }

    const now = performance.now();
    if (!force && now - this.lastHoverCheckMs < 28) return;
    this.lastHoverCheckMs = now;

    if (!this.tryGetTableWorldPos(clientX, clientY, _tmpVecC)) {
      this.clearWallHoverPreview();
      return;
    }

    const hoverSim: Vec2 = { x: _tmpVecC.x, y: -_tmpVecC.z };
    const maxW = this.session.roomDef.tableHalfW + 1.4;
    const maxH = this.session.roomDef.tableHalfH + 1.4;
    if (Math.abs(hoverSim.x) > maxW || Math.abs(hoverSim.y) > maxH) {
      this.clearWallHoverPreview();
      return;
    }

    const wallPoint = this.findHoveredWallPoint(hoverSim);
    if (!wallPoint) {
      this.clearWallHoverPreview();
      return;
    }

    const rawAimDir = vecSub(wallPoint, this.session.playerPosition);
    if (vecSqrMagnitude(rawAimDir) < 0.04) {
      this.clearWallHoverPreview();
      return;
    }

    const aimDir = this.getEffectiveAimDir(rawAimDir);
    const fullPreview = this.expansionConfig.fullRicochetPathPreview;
    const preview = simulateShot(
      this.session.playerPosition,
      aimDir,
      this.session.geometry,
      this.session.enemies,
      {
        maxBounces: fullPreview ? this.getFullTrajectoryMaxBounces() : 3,
        maxSegmentLength: fullPreview
          ? Math.round(22 * this.expansionConfig.powerTier)
          : undefined,
        commitToArena: false,
        slugType: this.session.ammo.activeSlugType,
        expansion: fullPreview ? this.expansionConfig : undefined,
        evolutionState: fullPreview ? this.arenaEvolutionState : undefined,
        lastAimDir: fullPreview ? this.lastAimDir : undefined,
      },
    );

    const displayPoints = this.expansionConfig.windDriftEnabled
      ? applyWindDriftToPoints(preview.pathPoints, this.boardState.windVector)
      : preview.pathPoints;

    if (displayPoints.length < 2) {
      this.clearWallHoverPreview();
      return;
    }

    this.wallHoverMat.color.setHex(
      this.session.ammo.activeSlugType === SlugType.BumperInk ? 0x5eead4 : 0x7dd3fc,
    );
    this.setWallHoverPathPreview(displayPoints, wallPoint);
    this.wallHoverTargetAlpha = 1;
    this.applyWallHoverFadeOpacity(this.wallHoverFadeAlpha);

    if (!this.wallHoverPreviewActive) {
      this.wallHoverPreviewActive = true;
      this.emitHud(false);
    }
  }

  private tryGetTableWorldPos(clientX: number, clientY: number, out: THREE.Vector3): boolean {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_ndc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(_tablePlane, out);
    return hit !== null;
  }

  clearTacticalPing(immediate = true): void {
    if (this.tacticalPing) {
      disposeObject3D(this.tacticalPing.visual.group);
      this.tacticalPing.visual.materials.forEach((m) => m.dispose());
      this.fxRoot.remove(this.tacticalPing.visual.group);
      this.tacticalPing = null;
    }
    this.pingGuideTargetAlpha = 0;
    if (immediate) {
      this.pingGuideFadeAlpha = 0;
      this.pingRibbonMat.opacity = 0;
      this.clearRibbonGroup(this.pingPreviewGroup);
    }
  }

  private refreshTacticalPingTrajectory(): void {
    if (!this.tacticalPing) return;
    const ping = this.tacticalPing;
    const aimDir = vecSub(ping.simPos, this.session.playerPosition);
    ping.lastPlayerX = this.session.playerPosition.x;
    ping.lastPlayerY = this.session.playerPosition.y;
    ping.lastSlugType = this.session.ammo.activeSlugType;

    if (vecSqrMagnitude(aimDir) < 0.04) {
      this.clearRibbonGroup(this.pingPreviewGroup);
      ping.banks = 0;
      ping.damage = calculateDamage(0);
      return;
    }

    const preview = simulateShot(
      this.session.playerPosition,
      aimDir,
      this.session.geometry,
      this.session.enemies,
      {
        maxBounces: 4,
        commitToArena: false,
        slugType: this.session.ammo.activeSlugType,
      },
    );
    ping.banks = preview.bankCount;
    ping.damage = calculateDamage(preview.bankCount);
    this.setRibbonPoints(
      this.pingPreviewGroup,
      preview.pathPoints,
      0.11,
      0.095,
      this.pingRibbonMat,
    );
  }

  private resolveActivePingAnalytics(damageDealt: number): void {
    if (this.activePingAnalyticsId === null) return;
    const targetId = this.activePingAnalyticsId;
    this.activePingAnalyticsId = null;
    const idx = this.pingAnalyticsHistory.findIndex((s) => s.id === targetId);
    if (idx < 0) return;
    const sample = this.pingAnalyticsHistory[idx];
    const ratio = sample.potentialDamage > 0 ? damageDealt / sample.potentialDamage : 0;
    const clampedRate = Math.max(0, Math.min(1, ratio));
    this.pingAnalyticsHistory = this.pingAnalyticsHistory.map((item, i) =>
      i === idx
        ? {
            ...item,
            damageDealt,
            successRate: clampedRate,
            resolved: true,
          }
        : item,
    );
  }

  private placeOrToggleTacticalPing(worldPos: THREE.Vector3): void {
    if (this.pingCooldownRemainingSec > 0) {
      this.sound.playPrecisionClick(false);
      return;
    }

    const rawSimPos: Vec2 = { x: worldPos.x, y: -worldPos.z };
    const simPos = clampPingPosition(
      rawSimPos,
      this.session.roomDef.tableHalfW,
      this.session.roomDef.tableHalfH,
    );

    if (shouldDismissPing(this.tacticalPing?.simPos ?? null, simPos)) {
      this.resolveActivePingAnalytics(0);
      this.clearTacticalPing(false);
      this.pingCooldownRemainingSec = TACTICAL_PING_COOLDOWN_SEC;
      this.pingCooldownTriggerId += 1;
      this.sound.playTacticalPing(true);
      this.emitHud(true);
      return;
    }

    this.resolveActivePingAnalytics(0);
    this.clearTacticalPing(true);
    const visual = createTacticalPingVisual();
    simToWorld(simPos, -0.24, visual.group.position);
    this.fxRoot.add(visual.group);

    this.tacticalPing = {
      simPos,
      age: 0,
      visual,
      banks: 0,
      damage: 1,
      lastPlayerX: this.session.playerPosition.x,
      lastPlayerY: this.session.playerPosition.y,
      lastSlugType: this.session.ammo.activeSlugType,
    };

    this.pingCooldownRemainingSec = TACTICAL_PING_COOLDOWN_SEC;
    this.pingCooldownTriggerId += 1;
    this.pingGuideFadeAlpha = 0;
    this.pingGuideTargetAlpha = 1;
    this.pingRibbonMat.opacity = 0;
    this.refreshTacticalPingTrajectory();

    const pingBanks = this.tacticalPing.banks;
    const pingDamage = this.tacticalPing.damage;
    const coordX = Number(simPos.x.toFixed(1));
    const coordY = Number(simPos.y.toFixed(1));

    const analyticsId = ++this.nextPingAnalyticsId;
    this.activePingAnalyticsId = analyticsId;
    this.pingAnalyticsHistory = [
      ...this.pingAnalyticsHistory,
      {
        id: analyticsId,
        roomNumber: this.session.roomNumber,
        coords: { x: coordX, y: coordY },
        potentialDamage: Math.max(1, pingDamage),
        damageDealt: 0,
        successRate: null,
        resolved: false,
      },
    ].slice(-20);

    this.recentShots = [
      {
        id: ++this.nextShotLogId,
        kind: 'tactical_ping' as const,
        shotNumber: this.session.shotsFired,
        bankCount: pingBanks,
        totalDamage: pingDamage,
        pingCoords: { x: coordX, y: coordY },
        summary: `(${coordX.toFixed(1)}, ${coordY.toFixed(1)}) · ${pingDamage} DMG${pingBanks > 0 ? ` (${pingBanks}B)` : ''}`,
      },
      ...this.recentShots,
    ].slice(0, 5);

    this.spawnRing(simPos.x, -simPos.y, 0x38bdf8, 1.9);
    this.sound.emit(AUDIO_PING_PLACE_EVENT, {
      coords: { x: coordX, y: coordY },
      banks: pingBanks,
      projectedDamage: pingDamage,
    });
    this.emitHud(true);
  }

  private emitCallout(
    title: string,
    subtitle: string,
    tier: ActiveShotCallout['tier'],
    totalDamage: number,
    anchorSimPos: Vec2,
    isBanner = false,
    tiltDeg?: number,
  ): void {
    this.eventBus.emit('onAnnouncer', {
      title,
      subtitle,
      tier,
      anchorSimPos,
    });
    if (!this.onShotCallout) return;
    simToWorld(anchorSimPos, 1.05, _tmpVecA);
    _tmpVecA.project(this.camera);
    let screenXPercent = 50;
    let screenYPercent = 42;
    if (_tmpVecA.z >= -1 && _tmpVecA.z <= 1) {
      screenXPercent = Math.max(14, Math.min(86, ((_tmpVecA.x + 1) * 0.5) * 100));
      screenYPercent = Math.max(22, Math.min(76, ((1 - _tmpVecA.y) * 0.5) * 100));
    }
    this.onShotCallout({
      id: ++this.nextCalloutId,
      title,
      subtitle,
      tier,
      totalDamage,
      screenXPercent,
      screenYPercent,
      isBanner,
      tiltDeg,
    });
  }

  private getEffectiveAimDir(rawDir: Vec2): Vec2 {
    let dir = rawDir;
    const altHeld = this.heldKeys.has('AltLeft') || this.heldKeys.has('AltRight');
    if (altHeld && this.expansionConfig.protractorSnap) {
      dir = snapDirectionToIncrement(dir, 5);
      const bucket = Math.round(directionAngleDeg(dir) / 5);
      if (bucket !== this.lastProtractorBucket) {
        this.lastProtractorBucket = bucket;
        this.sound.playPrecisionClick(false);
      }
    } else {
      this.lastProtractorBucket = null;
    }

    if (this.nudgeAngleDeg !== 0 && this.expansionConfig.pixelNudge) {
      dir = rotateVec2Deg(dir, this.nudgeAngleDeg);
    }
    if (this.expansionConfig.spinEnglishEnabled && this.expansionConfig.spinEnglishDeg !== 0) {
      dir = rotateVec2Deg(dir, this.expansionConfig.spinEnglishDeg * 0.35);
    }
    return dir;
  }

  private isShiftHeld(): boolean {
    return this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight');
  }

  private isAltHeld(): boolean {
    return this.heldKeys.has('AltLeft') || this.heldKeys.has('AltRight');
  }

  private placeFocalLock(worldPos: THREE.Vector3): void {
    const simPos: Vec2 = { x: worldPos.x, y: -worldPos.z };
    let best: { kind: 'enemy' | 'bumper'; id: number; pos: Vec2; dist: number } | null = null;
    for (const e of this.session.enemies) {
      if (!e.isAlive) continue;
      const d = vecDistance(simPos, e.position);
      if (d < 2.2 && (!best || d < best.dist)) {
        best = { kind: 'enemy', id: e.id, pos: { ...e.position }, dist: d };
      }
    }
    for (const b of this.session.geometry.paintedBumpers) {
      const d = vecDistance(simPos, b.position);
      if (d < 2.0 && (!best || d < best.dist)) {
        best = { kind: 'bumper', id: b.id, pos: { ...b.position }, dist: d };
      }
    }
    if (best) {
      this.focalLockTarget = { kind: best.kind, id: best.id, pos: best.pos };
      this.expansionVisuals.setFocalLock(best.pos, false);
      this.sound.playPrecisionClick(true);
    } else {
      this.focalLockTarget = null;
      this.expansionVisuals.setFocalLock(null, false);
    }
    this.emitHud(true);
  }

  private addSplitVectorWaypoint(worldPos: THREE.Vector3): void {
    const simPos = clampPingPosition(
      { x: worldPos.x, y: -worldPos.z },
      this.session.roomDef.tableHalfW,
      this.session.roomDef.tableHalfH,
    );
    if (this.splitWaypoints.length >= 2) {
      this.splitWaypoints = [simPos];
      this.splitVectorSymmetrical = false;
    } else {
      this.splitWaypoints = [...this.splitWaypoints, simPos];
      if (this.splitWaypoints.length === 2) {
        const evalSym = evaluateSplitVectorSymmetry(
          this.session.playerPosition,
          this.splitWaypoints[0],
          this.splitWaypoints[1],
        );
        this.splitVectorSymmetrical = evalSym.isSymmetrical;
      }
    }
    this.expansionVisuals.setSplitWaypoints(this.splitWaypoints, this.splitVectorSymmetrical);
    this.sound.playTacticalPing(false);
    this.emitHud(true);
  }

  private triggerRemoteVectorSnap(): void {
    if (!this.activeProjectile) return;
    const pts = this.activeProjectile.points;
    const scaled = this.activeProjectile.progress * (pts.length - 1);
    const idx = Math.min(pts.length - 2, Math.floor(scaled));
    const frac = scaled - idx;
    const curPos: Vec2 = {
      x: pts[idx].x + (pts[idx + 1].x - pts[idx].x) * frac,
      y: pts[idx].y + (pts[idx + 1].y - pts[idx].y) * frac,
    };
    let nearest = null as (typeof this.session.enemies)[number] | null;
    let bestD = Infinity;
    for (const e of this.session.enemies) {
      if (!e.isAlive) continue;
      const d = vecDistance(curPos, e.position);
      if (d < bestD) {
        bestD = d;
        nearest = e;
      }
    }
    if (!nearest) return;
    const snapDir = vecNormalized(vecSub(nearest.position, curPos));
    nearest.applyDamage(2, snapDir, 2);
    this.activeProjectile.points = [curPos, { ...nearest.position }];
    this.activeProjectile.progress = 0;
    this.activeProjectile.duration = 0.16;
    this.sound.playSpecialEffect('vector_snap');
    this.spawnRing(curPos.x, -curPos.y, 0x22d3ee, 2.2);
    this.emitCallout('VECTOR SNAP!', '90° MID-FLIGHT LOCK', 'special', 2, curPos);
    this.syncDynamicVisuals(this.elapsedSeconds);
    this.emitHud(true);
  }

  private triggerBoardTilt(): void {
    if (this.boardState.tiltUsedThisRoom || this.session.state !== SessionState.Active) return;
    this.boardState.tiltUsedThisRoom = true;
    this.tiltFlashTimer = 0.55;
    this.screenShakeTimer = 0.28;
    this.screenShakeIntensity = 0.35;
    this.nudgeAngleDeg += 3.0;
    this.sound.playSpecialEffect('tilt');
    this.emitCallout('TILT WARNING!', '3° BOARD NUDGE APPLIED', 'warning', 0, this.session.playerPosition);
    if (this.isDragging) {
      this.recomputeCurrentAimPreview();
    }
    this.emitHud(true);
  }

  private startKillCamReplay(recipe: RecordedShotRecipe): void {
    if (!this.expansionConfig.killCamReplay || recipe.pathPoints.length < 2) return;
    this.killCamTimer = 2.4;
    this.killCamAnglesDeg = [...recipe.vertexAnglesDeg];
    this.setRibbonPoints(this.shotTrailGroup, recipe.pathPoints, 0.2, 0.2, this.trailMat);
    this.shotTrailTimer = 2.4;
    this.trailMat.opacity = 0.95;
    this.spawnProjectileAnim(recipe.pathPoints, false, 1.35);
    this.emitHud(true);
  }

  private computeShotExitVelocity(pullMag: number, speedMultiplier = 1): number {
    const pullRatio = Math.min(1, Math.max(0, (pullMag - 0.18) / 2.42));
    const tierFactor = Math.min(1.35, Math.max(0.65, this.expansionConfig.powerTier));
    return Math.min(1, Math.max(0, pullRatio * (0.85 * tierFactor + 0.15) * speedMultiplier));
  }

  private getFullTrajectoryMaxBounces(): number {
    const payload = this.expansionConfig.activePayload;
    if (this.expansionConfig.doubleOrNothing && this.economyState.doubleOrNothingPrimed) {
      return 8;
    }
    if (payload === 'overcharge_ricochet') return 6;
    if (payload === 'rubberized_heavy') return 5;
    return this.session.ammo.activeSlugType === SlugType.BumperInk ? 6 : 5;
  }

  private recomputeCurrentAimPreview(): void {
    if (!this.isDragging) return;
    _tmpDir.subVectors(this.dragStartWorld, this.dragCurrentWorld);
    const rawAimDir: Vec2 = { x: _tmpDir.x, y: -_tmpDir.z };

    if (vecSqrMagnitude(rawAimDir) > 0.06) {
      const aimDir = this.getEffectiveAimDir(rawAimDir);
      this.shotExitVelocity = this.computeShotExitVelocity(Math.hypot(rawAimDir.x, rawAimDir.y));
      this.lastAimDir = aimDir;
      this.aimAngleDeg = directionAngleDeg(aimDir);

      const ghostBonus = this.isShiftHeld() && this.expansionConfig.ghostRebound ? 1 : 0;
      const fullPreview = this.expansionConfig.fullRicochetPathPreview;
      const previewBounces = fullPreview
        ? this.getFullTrajectoryMaxBounces() + ghostBonus
        : (this.expansionConfig.activePayload === 'overcharge_ricochet' ? 5 : 3) + ghostBonus;

      const aimAngle = Math.atan2(aimDir.y, aimDir.x) * (180 / Math.PI);
      const prevAimAngle = Math.atan2(this.lastAimDir.y, this.lastAimDir.x) * (180 / Math.PI);
      const slipstream =
        fullPreview && this.expansionConfig.draftingSlipstream
          ? checkDraftingSlipstream(aimAngle, prevAimAngle)
          : { active: false, speedMultiplier: 1 };

      const preview = simulateShot(
        this.session.playerPosition,
        aimDir,
        this.session.geometry,
        this.session.enemies,
        {
          maxBounces: previewBounces,
          maxSegmentLength: fullPreview
            ? Math.round(22 * this.expansionConfig.powerTier * slipstream.speedMultiplier)
            : undefined,
          commitToArena: false,
          slugType: this.session.ammo.activeSlugType,
          expansion: fullPreview ? this.expansionConfig : undefined,
          evolutionState: fullPreview ? this.arenaEvolutionState : undefined,
          lastAimDir: fullPreview ? this.lastAimDir : undefined,
        },
      );

      const displayPoints = this.expansionConfig.windDriftEnabled
        ? applyWindDriftToPoints(preview.pathPoints, this.boardState.windVector)
        : preview.pathPoints;

      const previewMat =
        this.session.ammo.activeSlugType === SlugType.BumperInk
          ? this.aimMatInk
          : this.aimMatLead;
      this.setRibbonPoints(
        this.aimPreviewGroup,
        displayPoints,
        0.14,
        fullPreview ? 0.145 : 0.13,
        previewMat,
      );

      // Highlight every reflection vertex when Full Ricochet Path Preview is enabled
      if (fullPreview && displayPoints.length > 2) {
        for (let i = 1; i < displayPoints.length - 1; i++) {
          const pt = displayPoints[i];
          const ringGeo = new THREE.RingGeometry(0.11, 0.18, 16);
          ringGeo.rotateX(-Math.PI / 2);
          const ringMesh = new THREE.Mesh(ringGeo, previewMat);
          ringMesh.position.set(pt.x, 0.15, -pt.y);
          this.aimPreviewGroup.add(ringMesh);
        }
      }

      const pullLen = Math.min(2.6, Math.hypot(aimDir.x, aimDir.y));
      const invLen = pullLen / Math.max(0.001, Math.hypot(aimDir.x, aimDir.y));
      const tailPt: Vec2 = {
        x: this.session.playerPosition.x - aimDir.x * invLen,
        y: this.session.playerPosition.y - aimDir.y * invLen,
      };
      this.setRibbonPoints(
        this.pullCueGroup,
        [this.session.playerPosition, tailPt],
        0.1,
        0.08,
        this.cueMat,
      );

      this.previewBankCount = preview.bankCount;
      this.previewDamage = calculateDamage(preview.bankCount);
      this.livePreviewPathPoints = displayPoints.map((pt) => ({ x: pt.x, y: pt.y }));

      // Phase 1 precision detectors
      this.dangerZoneActive =
        this.expansionConfig.dangerZoneWarning &&
        isDangerZonePath(preview.pathPoints, this.session.playerPosition);
      if (this.dangerZoneActive && performance.now() - this.lastDangerThrumMs > 950) {
        this.lastDangerThrumMs = performance.now();
        this.sound.playDangerThrum();
      }

      const cornerPt = this.expansionConfig.cornerPocketIndicator
        ? detectCornerPocketBounce(preview.pathPoints)
        : null;
      this.cornerPocketActive = cornerPt !== null;
      this.expansionVisuals.setCornerPocketHighlight(cornerPt);

      const edgeGraze = this.expansionConfig.magnifierPip
        ? detectWallEdgeGraze(preview.pathPoints, this.session.geometry)
        : null;
      this.magnifierGraze = edgeGraze
        ? { distToEdge: edgeGraze.distToEdge, cleared: edgeGraze.cleared }
        : null;

      if (this.expansionConfig.blindSpotRadar) {
        const blindTargets = detectBlindSpotTargets(preview.pathPoints, this.session.enemies);
        if (blindTargets.length > 0 && performance.now() - this.lastSonarPingMs > 1200) {
          this.lastSonarPingMs = performance.now();
          this.sound.playSonarPing();
          this.spawnRing(blindTargets[0].position.x, -blindTargets[0].position.y, 0x38bdf8, 1.8);
        }
      }

      if (this.focalLockTarget && this.expansionConfig.focalLock) {
        const isHit =
          this.focalLockTarget.kind === 'enemy'
            ? preview.hits.some((h) => h.enemyId === this.focalLockTarget?.id)
            : preview.pathPoints.some((pt) => vecDistance(pt, this.focalLockTarget!.pos) < 1.0);
        this.expansionVisuals.setFocalLock(this.focalLockTarget.pos, isHit);
      }

      this.eventBus.emit('onAimUpdate', {
        origin: this.session.playerPosition,
        direction: aimDir,
        trajectoryPoints: preview.pathPoints,
        predictedBanks: preview.bankCount,
        predictedDamage: this.previewDamage,
        angleDeg: this.aimAngleDeg,
        powerTier: this.expansionConfig.powerTier,
        spinEnglish: this.expansionConfig.spinEnglishDeg,
      });

      this.emitHud(false);
    } else {
      this.clearRibbonGroup(this.aimPreviewGroup);
      this.clearRibbonGroup(this.pullCueGroup);
      this.previewBankCount = null;
      this.previewDamage = null;
      this.aimAngleDeg = null;
      this.shotExitVelocity = 0;
      this.livePreviewPathPoints = [];
      this.dangerZoneActive = false;
      this.cornerPocketActive = false;
      this.magnifierGraze = null;
      this.expansionVisuals.setCornerPocketHighlight(null);
    }
  }

  private handlePointerDown(e: PointerEvent): void {
    this.sound.unlock();
    // Item 13: Middle-click Focal Lock Tagger
    if (e.button === 1 && this.expansionConfig.focalLock) {
      e.preventDefault();
      if (this.session.state !== SessionState.Active) return;
      if (this.tryGetTableWorldPos(e.clientX, e.clientY, _tmpVecC)) {
        this.placeFocalLock(_tmpVecC);
      }
      return;
    }

    if (e.button === 2) {
      e.preventDefault();
      if (this.session.state !== SessionState.Active) return;
      if (this.tryGetTableWorldPos(e.clientX, e.clientY, _tmpVecC)) {
        // Item 6: Shift + Right-click drops Split-Vector Waypoints
        if (this.isShiftHeld() && this.expansionConfig.splitVectorWaypoints) {
          this.addSplitVectorWaypoint(_tmpVecC);
        } else {
          this.placeOrToggleTacticalPing(_tmpVecC);
        }
      }
      return;
    }

    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (this.session.state !== SessionState.Active) return;

    if (this.pingModeActive) {
      if (this.tryGetTableWorldPos(e.clientX, e.clientY, _tmpVecC)) {
        if (this.isShiftHeld() && this.expansionConfig.splitVectorWaypoints) {
          this.addSplitVectorWaypoint(_tmpVecC);
        } else {
          this.placeOrToggleTacticalPing(_tmpVecC);
        }
      }
      return;
    }

    if (!this.session.ammo.canFire) return;

    if (this.slowMoReplayActive) {
      this.stopSlowMotionReplay(false);
    }

    if (this.tryGetTableWorldPos(e.clientX, e.clientY, _tmpVecC)) {
      this.clearWallHoverPreview();
      this.isDragging = true;
      this.activePointerId = e.pointerId;
      this.nudgeAngleDeg = 0;
      this.dragStartWorld.copy(_tmpVecC);
      this.dragCurrentWorld.copy(_tmpVecC);
      this.emitHud(true);
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.isDragging) {
      if (e.target === this.renderer.domElement) {
        this.lastHoverClientPos = { x: e.clientX, y: e.clientY };
        this.updateWallHoverPreview(e.clientX, e.clientY);
      } else {
        this.lastHoverClientPos = null;
        this.clearWallHoverPreview();
      }
      return;
    }
    if (e.pointerId !== this.activePointerId) return;
    if (!this.tryGetTableWorldPos(e.clientX, e.clientY, _tmpVecC)) return;
    this.dragCurrentWorld.copy(_tmpVecC);
    this.recomputeCurrentAimPreview();
  }

  private handlePointerUp(e: PointerEvent): void {
    if (!this.isDragging || e.pointerId !== this.activePointerId) return;
    this.isDragging = false;
    this.activePointerId = null;
    this.clearRibbonGroup(this.aimPreviewGroup);
    this.clearRibbonGroup(this.pullCueGroup);
    this.previewBankCount = null;
    this.previewDamage = null;
    this.livePreviewPathPoints = [];
    this.dangerZoneActive = false;
    this.cornerPocketActive = false;
    this.magnifierGraze = null;
    this.expansionVisuals.setCornerPocketHighlight(null);

    _tmpDir.subVectors(this.dragStartWorld, this.dragCurrentWorld);
    const rawAimDir: Vec2 = { x: _tmpDir.x, y: -_tmpDir.z };

    if (vecSqrMagnitude(rawAimDir) > 0.06) {
      if (this.expansionConfig.heatSinkCooldown && this.economyState.barrelHeat >= 100) {
        emitBatch2Callout(this.eventBus, 'BARREL OVERHEAT!', 'Bank shots vent 25% heat', this.session.playerPosition, 'warning');
        return;
      }
      const aimDir = this.getEffectiveAimDir(rawAimDir);
      const firedType = this.session.ammo.activeSlugType;
      const payload = this.expansionConfig.activePayload;
      let maxBounces =
        payload === 'overcharge_ricochet'
          ? 6
          : payload === 'rubberized_heavy'
            ? 5
            : undefined;
      if (this.expansionConfig.doubleOrNothing && this.economyState.doubleOrNothingPrimed) {
        maxBounces = 8;
      }
      const aimAngle = Math.atan2(aimDir.y, aimDir.x) * (180 / Math.PI);
      const prevAimAngle = Math.atan2(this.lastAimDir.y, this.lastAimDir.x) * (180 / Math.PI);
      const slipstream = this.expansionConfig.draftingSlipstream
        ? checkDraftingSlipstream(aimAngle, prevAimAngle)
        : { active: false, speedMultiplier: 1 };
      const firedExitVelocity = this.computeShotExitVelocity(
        Math.hypot(rawAimDir.x, rawAimDir.y),
        slipstream.speedMultiplier,
      );
      const maxSegLen = Math.round(22 * this.expansionConfig.powerTier * slipstream.speedMultiplier);
      const result = this.session.fireShot(aimDir, {
        maxBounces,
        maxSegmentLength: maxSegLen,
        expansion: this.expansionConfig,
        evolutionState: this.arenaEvolutionState,
        lastAimDir: this.lastAimDir,
      });
      if (result) {
        this.shotExitVelocity = firedExitVelocity;
        this.lastFiredExitVelocity = firedExitVelocity;
        this.eventBus.emit('onLaunch', {
          origin: this.session.playerPosition,
          direction: aimDir,
          payload,
          powerTier: this.expansionConfig.powerTier,
          spinEnglish: this.expansionConfig.spinEnglishDeg,
          overcharged: payload === 'overcharge_ricochet',
          timeDilated: payload === 'time_dilated',
        });
        this.handleShotFired(result, firedType === SlugType.BumperInk);
      }
    } else {
      this.shotExitVelocity = this.lastFiredExitVelocity;
    }

    this.nudgeAngleDeg = 0;
    this.aimAngleDeg = null;
    this.emitHud(true);
  }

  private checkAmmoCrisisTransition(): void {
    const maxMag = this.session.ammo.maxMagazine;
    const rem = this.session.ammo.remainingSlugs;
    const ratio = maxMag > 0 ? rem / maxMag : 1;
    const inCrisis = maxMag > 0 && ratio < 0.2;
    if (inCrisis && !this.wasInAmmoCrisis) {
      this.sound.emit(AUDIO_WARNING_LOW_AMMO_EVENT, {
        remainingSlugs: rem,
        maxMagazine: maxMag,
        ratio,
      });
    }
    this.wasInAmmoCrisis = inCrisis;
  }

  private handleShotFired(result: ShotResult, wasInk: boolean): void {
    this.checkAmmoCrisisTransition();
    const payload = this.expansionConfig.activePayload;
    const trailDuration = payload === 'harmonic_wave' ? 1.45 : 0.85;
    this.setRibbonPoints(
      this.shotTrailGroup,
      result.pathPoints,
      0.18,
      payload === 'harmonic_wave' ? 0.26 : 0.18,
      this.trailMat,
    );
    this.shotTrailTimer = trailDuration;
    this.trailMat.opacity = 0.95;

    const projSpeedScale =
      payload === 'rubberized_heavy'
        ? 1.55
        : payload === 'time_dilated'
          ? 1.75
          : 1.0;
    this.spawnProjectileAnim(
      result.pathPoints,
      wasInk,
      Math.min(0.75, (0.18 + result.pathPoints.length * 0.04) * projSpeedScale),
    );

    // Item 3: Last-Shot Heat Trace
    this.expansionVisuals.setLastShotTrace(result.pathPoints, this.expansionConfig.lastShotTrace);
    // Item 126: Persistent Trajectory Path (last 3 shots dotted floor guide)
    if (result.pathPoints.length >= 2) {
      this.recentShotPaths = [
        ...this.recentShotPaths,
        result.pathPoints.map((p) => ({ x: p.x, y: p.y })),
      ].slice(-3);
      this.expansionVisuals.setPersistentTrajectoryPaths(
        this.recentShotPaths,
        this.expansionConfig.persistentTrajectoryPath,
      );
    }
    // Item 68: Reactive LED border pulse
    this.expansionVisuals.pulseLedChain(result.bankCount);
    // Item 32: Flight Distance Odometer
    this.flightOdometerMeters = computeTotalPathDistance(result.pathPoints);

    // Item 74: 80ms Chain-Freeze Hitstop buffer on 3+ bank chains
    if (this.expansionConfig.chainFreezeHitstop && result.bankCount >= 3) {
      this.chainFreezeTimer = 0.08;
    }

    for (let i = 1; i < result.pathPoints.length; i++) {
      const pt = result.pathPoints[i];
      this.spawnRing(pt.x, -pt.y, result.bankCount >= 3 ? 0xfacc15 : 0x38bdf8, 1.45);
      const actualAngleDeg = result.wallHitAnglesDeg?.[i - 1] ?? 45;
      if (this.expansionConfig.tactileSynthFoleys) {
        this.sound.playTactileBounce(actualAngleDeg);
      }
      if (this.expansionConfig.blackoutFog) {
        this.arenaEvolutionState = recordBlackoutFlare(this.arenaEvolutionState, pt);
      }
      if (this.expansionConfig.counterSniper) {
        const res = this.counterSniperTracker.recordVertex(pt);
        if (res.repeated) {
          this.sound.playServoWhir();
          emitBatch2Callout(this.eventBus, 'RETALIATION LASER!', 'Counter-Sniper locked repeat vertex', pt, 'warning');
        }
      }
      this.eventBus.emit('onWallBounce', {
        vertex: pt,
        incidenceAngleDeg: actualAngleDeg,
        wallId: i,
        wallKind: 'static',
        bounceIndex: i,
      });
    }

    if (result.refractionTriggered) this.sound.playCrystalChime();
    if (result.diffractionTriggered) this.sound.playHarpGlissando();
    if (result.tangentSkimTriggered) this.sound.playDopplerRoar();

    let totalDmg = 0;
    let hadBlocked = false;
    const hitEnemyIds = new Set<number>();
    let damageHeatmapDirty = false;
    const recordEnemyCombat = (
      enemy:
        | {
            id: number;
            archetype: EnemyArchetype;
            isAlive: boolean;
            maxHp: number;
            position: Vec2;
          }
        | undefined,
      dealt: number,
      forceKilled = false,
    ) => {
      if (!enemy) return;
      if (dealt > 0) {
        this.roomTotalDamageDealt += dealt;
        this.roomArchetypeDamage.set(
          enemy.archetype,
          (this.roomArchetypeDamage.get(enemy.archetype) ?? 0) + dealt,
        );
        const roomNum = this.session.roomNumber;
        const existingDmgSamples = this.roomDamageHeatmapMap.get(roomNum) ?? [];
        const updatedDmgSamples: DamageHeatmapSample[] = [
          ...existingDmgSamples,
          { x: enemy.position.x, y: enemy.position.y, damage: dealt },
        ].slice(-120);
        this.roomDamageHeatmapMap.set(roomNum, updatedDmgSamples);
        damageHeatmapDirty = true;
      }
      if ((forceKilled || !enemy.isAlive) && !this.countedDefeatedEnemyIds.has(enemy.id)) {
        this.countedDefeatedEnemyIds.add(enemy.id);
        this.roomArchetypeKills.set(
          enemy.archetype,
          (this.roomArchetypeKills.get(enemy.archetype) ?? 0) + 1,
        );
        this.roomArchetypeDefeatedMaxHp.set(
          enemy.archetype,
          (this.roomArchetypeDefeatedMaxHp.get(enemy.archetype) ?? 0) + enemy.maxHp,
        );
      }
    };

    for (const hit of result.hits) {
      totalDmg += hit.damage;
      hitEnemyIds.add(hit.enemyId);
      const hitEnemy = this.session.enemies.find((e) => e.id === hit.enemyId);
      recordEnemyCombat(hitEnemy, hit.damage, hit.killed);
      if (hit.wasBlockedByShield) hadBlocked = true;
      this.spawnRing(
        hit.position.x,
        -hit.position.y,
        hit.wasBlockedByShield ? 0x94a3b8 : 0xef4444,
        hit.wasBlockedByShield ? 1.5 : 2.1,
      );
      this.eventBus.emit('onTargetHit', {
        enemyId: hit.enemyId,
        position: hit.position,
        damage: hit.damage,
        bankCount: result.bankCount,
        distanceTraveled: this.flightOdometerMeters ?? 0,
        killed: hit.killed,
        wasBackstab: result.bankCount >= 2,
      });
    }

    for (const shrap of result.shrapnelHits) {
      totalDmg += shrap.damage;
      hitEnemyIds.add(shrap.enemyId);
      const shrapEnemy = this.session.enemies.find((e) => e.id === shrap.enemyId);
      recordEnemyCombat(shrapEnemy, shrap.damage);
    }

    // Phase 4: Projectile Payload active mechanics (Items 47–60)
    const extraNotes: string[] = [];
    if (payload === 'time_dilated') {
      this.timeDilatedTimer = 2.2;
      extraNotes.push('TIME-DILATED');
    } else if (payload === 'tether_shot') {
      const trapped = findEnemiesInTetherTriangle(result.pathPoints, this.session.enemies);
      if (result.pathPoints.length >= 4) {
        this.expansionVisuals.showPolygonOrSweepFlash(result.pathPoints.slice(1, 4));
      }
      for (const e of trapped) {
        const res = e.applyDamage(2, { x: 0, y: 1 }, Math.max(2, result.bankCount));
        totalDmg += res.dealt;
        recordEnemyCombat(e, res.dealt);
      }
      if (trapped.length > 0) {
        extraNotes.push(`Tether Slice ×${trapped.length}`);
        this.emitCallout('TETHER SLICE!', `${trapped.length} TRAPPED IN TRIANGLE`, 'special', trapped.length * 2, trapped[0].position);
      }
    } else if (payload === 'boomerang_core' && result.bankCount >= 2) {
      this.session.ammo.recoverSlugs(1, wasInk ? SlugType.BumperInk : SlugType.StandardLead);
      extraNotes.push('Boomerang +1 Slug');
      this.emitCallout('BOOMERANG CATCH!', 'FREE SLUG RELOADED', 'special', 0, this.session.playerPosition);
    } else if (payload === 'paint_tag' && result.pathPoints.length >= 2) {
      this.boardState.paintGelZones.push({
        id: this.boardState.nextId++,
        position: { ...result.pathPoints[1] },
        remainingTurns: 3,
      });
      extraNotes.push('Neon Gel Coated');
    } else if (payload === 'magnetic_beacon' && result.pathPoints.length >= 2) {
      this.session.geometry.addPaintedBumper(result.pathPoints[1], 0.56);
      extraNotes.push('Mag Beacon Placed');
    } else if (payload === 'ricochet_mine' && result.pathPoints.length >= 3) {
      for (let i = 1; i < Math.min(result.pathPoints.length - 1, 4); i++) {
        this.boardState.ricochetMines.push({
          id: this.boardState.nextId++,
          position: { ...result.pathPoints[i] },
          armed: true,
          detonated: false,
        });
      }
      extraNotes.push('Mines Dropped');
    } else if (payload === 'gravity_well' && result.pathPoints.length >= 3) {
      const wellPt = result.pathPoints[1];
      for (const e of this.session.enemies) {
        if (!e.isAlive) continue;
        const d = vecDistance(e.position, wellPt);
        if (d < 4.5 && d > 0.4) {
          const pull = vecNormalized(vecSub(wellPt, e.position));
          e.position = { x: e.position.x + pull.x * 1.1, y: e.position.y + pull.y * 1.1 };
        }
      }
      this.spawnRing(wellPt.x, -wellPt.y, 0x818cf8, 2.8);
      extraNotes.push('Gravity Pull');
    } else if (payload === 'overcharge_ricochet') {
      const sharp = hasSharpOverchargeCorner(result.pathPoints);
      if (sharp) {
        this.spawnRing(sharp.explodedAt.x, -sharp.explodedAt.y, 0xf97316, 2.8);
        this.emitCallout('OVERCHARGE BLAST!', `${sharp.angleDeg.toFixed(0)}° SHARP DETONATION`, 'warning', 2, sharp.explodedAt);
        extraNotes.push('Overcharge Detonated');
      }
    } else if (
      (payload === 'rubberized_heavy' || payload === 'drill_tip' || payload === 'cluster_bank' || payload === 'echo_clone') &&
      result.bankCount >= 2 &&
      result.hits.length > 0
    ) {
      const bonus = payload === 'rubberized_heavy' ? Math.min(3, result.bankCount) : 1;
      const target = this.session.enemies.find((e) => e.id === result.hits[0].enemyId && e.isAlive);
      if (target) {
        const res = target.applyDamage(bonus, { x: 0, y: 1 }, result.bankCount);
        totalDmg += res.dealt;
        recordEnemyCombat(target, res.dealt);
      }
      extraNotes.push(`${PROJECTILE_PAYLOADS.find((p) => p.id === payload)?.shortTag ?? 'MOD'} +${bonus}`);
    }

    // Phase 2: Evaluate interactive board fixtures
    const boardSummary = evaluateBoardInteractions(
      result.pathPoints,
      this.boardState,
      this.expansionConfig,
      true,
    );
    if (boardSummary.slingshotHit) {
      this.sound.playSpecialEffect('slingshot');
      this.spawnRing(boardSummary.slingshotHit.x, -boardSummary.slingshotHit.y, 0xf43f5e, 2.6);
    }
    if (boardSummary.resonanceOverload) {
      this.sound.playSpecialEffect('resonance');
      for (const e of this.session.enemies) {
        if (e.isAlive) {
          const res = e.applyDamage(2, { x: 0, y: 1 }, 3);
          totalDmg += res.dealt;
          recordEnemyCombat(e, res.dealt);
        }
      }
      this.spawnRing(boardSummary.resonanceOverload.x, -boardSummary.resonanceOverload.y, 0x818cf8, 4.4);
    }
    if (boardSummary.bountyHit) {
      this.sound.playSpecialEffect('bounty');
      this.bountySeed += 5;
      this.boardState.bountyPocket = rollBountyPocket(
        this.session.roomDef.tableHalfW,
        this.session.roomDef.tableHalfH,
        this.session.roomNumber + this.bountySeed,
      );
    }
    if (boardSummary.conduitExposed) {
      this.sound.playSpecialEffect('conduit');
      this.emitCallout('CONDUIT EXPOSED!', 'HIGH-ENERGY WALL SPOT', 'special', 0, boardSummary.conduitExposed);
    }

    // Item 128: Record magazine exhaustion / low-ammo depletion hotspots for floor heatmap
    const remainingAfterShot = this.session.ammo.remainingSlugs;
    const maxMag = Math.max(1, this.session.ammo.maxMagazine);
    if (remainingAfterShot === 0 || remainingAfterShot / maxMag <= 0.2) {
      const roomNum = this.session.roomNumber;
      const existingSamples = this.roomAmmoExhaustionMap.get(roomNum) ?? [];
      const updatedSamples: AmmoExhaustionSample[] = [
        ...existingSamples,
        {
          x: this.session.playerPosition.x,
          y: this.session.playerPosition.y,
          weight: remainingAfterShot === 0 ? 1.0 : 0.35,
        },
      ].slice(-60);
      this.roomAmmoExhaustionMap.set(roomNum, updatedSamples);
      this.expansionVisuals.setAmmoConsumptionHeatmap(
        updatedSamples,
        this.session.roomDef.tableHalfW,
        this.session.roomDef.tableHalfH,
        this.expansionConfig.ammoConsumptionHeatmap,
      );
    }

    // Item 129: Record last 10 bounce paths color-coded by hit vs. missed bank shot
    if (result.pathPoints.length >= 2) {
      const hitTarget =
        totalDmg > 0 || result.switchTriggers.some((st) => st.activated);
      const succeeded = hitTarget && (result.bankCount >= 1 || totalDmg > 0);
      this.ricochetHistory = [
        ...this.ricochetHistory,
        {
          id: ++this.nextRicochetHistoryId,
          pathPoints: result.pathPoints.map((p) => ({ x: p.x, y: p.y })),
          bankCount: result.bankCount,
          succeeded,
        },
      ].slice(-10);
      this.expansionVisuals.setRicochetHistory(
        this.ricochetHistory,
        this.expansionConfig.ricochetHistory,
      );
    }
    if (boardSummary.grazeIgnite) {
      this.sound.playSpecialEffect('graze');
      this.emitCallout('GRAZE IGNITE!', '<10° SHALLOW BURN', 'special', 1, boardSummary.grazeIgnite);
    }
    if (boardSummary.superElasticBoost) {
      this.emitCallout('SUPER-ELASTIC!', '15° SWEET SPOT +25%', 'special', 0, boardSummary.superElasticBoost);
    }

    // Item 65: Rhythm Bank Cadence check (120 BPM beat window)
    const beatPhase = (this.elapsedSeconds * 2.0) % 1;
    const onBeatRhythm =
      this.expansionConfig.rhythmBankCadence &&
      result.bankCount >= 1 &&
      (beatPhase < 0.16 || beatPhase > 0.84);
    if (onBeatRhythm) {
      this.sound.playSpecialEffect('rhythm');
    }

    // Phase 3: Master Combo & Best Chain Evaluator
    const comboEval = evaluateShotCombos(result, this.comboState, this.expansionConfig, {
      roomNumber: this.session.roomNumber,
      shotNumber: this.session.shotsFired,
      tableHalfW: this.session.roomDef.tableHalfW,
      tableHalfH: this.session.roomDef.tableHalfH,
      playerPos: this.session.playerPosition,
      bountyHit: boardSummary.bountyHit,
      onBeatRhythm,
      slingshotHit: boardSummary.slingshotHit,
      resonanceOverload: boardSummary.resonanceOverload,
    });
    if (comboEval.extraDamage > 0 && result.hits.length > 0) {
      const target = this.session.enemies.find((e) => e.id === result.hits[0].enemyId && e.isAlive);
      if (target) {
        const res = target.applyDamage(comboEval.extraDamage, { x: 0, y: 1 }, result.bankCount);
        totalDmg += res.dealt;
        recordEnemyCombat(target, res.dealt);
      }
    }
    for (const enemy of this.session.enemies) {
      if (!enemy.isAlive) {
        recordEnemyCombat(enemy, 0, true);
      }
    }
    if (damageHeatmapDirty) {
      this.expansionVisuals.setDamageDealtHeatmap(
        this.roomDamageHeatmapMap.get(this.session.roomNumber) ?? [],
        this.session.roomDef.tableHalfW,
        this.session.roomDef.tableHalfH,
        this.expansionConfig.damageDealtHeatmap,
      );
    }
    if (this.session.ammo.remainingSlugs === 0) {
      this.lastMagExhaustedAtSec = this.roomElapsedSec;
    }
    const shotHitEnemy = hitEnemyIds.size > 0 || totalDmg > 0;
    if (shotHitEnemy) {
      this.roomEnemyHitShots += 1;
    }
    if (shotHitEnemy && result.bankCount > 3) {
      this.creativeShotStreak += 1;
      if (this.creativeShotStreak >= 3) {
        const styleMult = this.creativeShotStreak - 1;
        this.comboState.totalStyleScore +=
          Math.max(150, comboEval.bonusScore) * (styleMult - 1);
      }
    } else {
      this.creativeShotStreak = 0;
    }
    this.resolveActivePingAnalytics(totalDmg);
    if (result.bankCount >= 2 || comboEval.effectiveMultiplier >= 2) {
      this.lastChainBurst = {
        id: ++this.nextChainBurstId,
        bankCount: result.bankCount,
        effectiveMultiplier: Math.max(2, comboEval.effectiveMultiplier),
        consecutiveChain: this.comboState.consecutiveMultiBankShots,
        totalDamage: totalDmg,
        isNewBest: comboEval.isNewBestChain,
      };
    }
    if (result.pathPoints.length >= 2) {
      this.lastSlowMoClip = {
        shotNumber: this.session.shotsFired,
        pathPoints: result.pathPoints.map((p) => ({ x: p.x, y: p.y })),
        vertexAnglesDeg: [...comboEval.vertexAnglesDeg],
        bankCount: result.bankCount,
        totalDamage: totalDmg,
        wasInk,
        clipDurationSec: 3.0,
        flightDurationSec: 1.8,
      };
      if (this.expansionConfig.slowMotionReplay) {
        this.startSlowMotionReplay();
      }
    }
    if (comboEval.polygonHighlight) {
      this.expansionVisuals.showPolygonOrSweepFlash(comboEval.polygonHighlight);
    } else if (comboEval.cleanSweepPositions) {
      this.expansionVisuals.showPolygonOrSweepFlash(comboEval.cleanSweepPositions);
    }

    // Item 64: Near-Miss Graze Detector
    if (this.expansionConfig.nearMissGraze && result.bankCount >= 1) {
      const graze = detectNearMissGraze(result.pathPoints, this.session.enemies, hitEnemyIds);
      if (graze) {
        graze.enemy.applyStagger(0.45);
        this.emitCallout(
          `SO CLOSE! (${graze.missPx}px)`,
          'NEAR-MISS GRAZE',
          'special',
          0,
          graze.enemy.position,
          false,
          -6,
        );
      }
    }

    let activatedSwitch = false;
    let rejectedSwitchBanks = 0;
    for (const sw of result.switchTriggers) {
      if (sw.activated) {
        activatedSwitch = true;
        this.spawnRing(sw.position.x, -sw.position.y, 0x34d399, 2.8);
      } else {
        rejectedSwitchBanks = sw.requiredBanks;
        this.spawnRing(sw.position.x, -sw.position.y, 0xf43f5e, 1.8);
      }
    }

    if (result.bankCount >= 3 || result.gateUnlocked) {
      this.screenShakeTimer = 0.26;
      this.screenShakeIntensity = Math.min(0.45, 0.15 + result.bankCount * 0.05);
    }

    this.sound.playShotAndBanks(
      result.bankCount,
      result.shatteredSlugIds.length > 0,
      hadBlocked,
    );
    if (result.gateUnlocked) {
      this.sound.playGateUnlocked();
    } else if (activatedSwitch) {
      this.sound.playSwitchActivated();
    }

    // Subtle audio-visual announcer for high-chain bank shots (2+ banks) + top combo badge
    const callout = evaluateChainCallout(result);
    if (callout) {
      this.sound.playChainAnnouncer(callout.bankCount);
      this.emitCallout(
        callout.title,
        callout.subtitle,
        callout.tier,
        totalDmg,
        callout.anchorSimPos,
      );
    }
    if (comboEval.badges.length > 0) {
      const topBadge = comboEval.badges[0];
      this.emitCallout(
        topBadge.title,
        topBadge.subtitle,
        topBadge.tier,
        0,
        topBadge.anchorSimPos,
        topBadge.isBanner,
        topBadge.tiltDeg,
      );
    }

    const parts = [`Banks: ${result.bankCount}`, `DMG: ${totalDmg}`];
    if (result.gateUnlocked) {
      parts.push('GATE UNLOCKED! Move to Outer Goal!');
    } else if (activatedSwitch) {
      parts.push('Switch Activated!');
    } else if (rejectedSwitchBanks > 0) {
      parts.push(`Switch needs ${rejectedSwitchBanks}+ bank!`);
    }
    if (result.paintedBumpersCreated.length > 0) {
      parts.push(`Bumpers+: ${result.paintedBumpersCreated.length}`);
    }
    if (result.shatteredSlugIds.length > 0) {
      parts.push(`Shrapnel: ${result.shatteredSlugIds.length}`);
    }
    if (extraNotes.length > 0) {
      parts.push(extraNotes.join(', '));
    }
    if (hadBlocked && totalDmg === 0) {
      parts.push(
        this.session.roomDef.isBossRoom
          ? 'BLOCKED (Need 5+ banks!)'
          : 'SHIELD BLOCKED (Bank behind!)',
      );
    }
    this.lastShotSummary = parts.join(' | ');
    this.recentShots = [
      {
        id: ++this.nextShotLogId,
        kind: 'shot' as const,
        shotNumber: this.session.shotsFired,
        bankCount: result.bankCount,
        totalDamage: totalDmg,
        summary: this.lastShotSummary,
      },
      ...this.recentShots,
    ].slice(0, 5);
    this.damageHistory = [...this.damageHistory, totalDmg].slice(-10);

    this.eventBus.emit('onShotEnd', {
      shotNumber: this.session.shotsFired,
      bankCount: result.bankCount,
      totalDamage: totalDmg,
      totalDistance: comboEval.totalDistance,
      kills: result.hits.filter((h) => h.killed).length,
      pathPoints: result.pathPoints,
      vertexAnglesDeg: comboEval.vertexAnglesDeg,
      styleGrade: this.comboState.styleGrade,
      bonusScore: comboEval.bonusScore,
    });

    // Batch 2 (Phases 6–10) live post-shot hooks
    if (this.expansionConfig.goldenRatioDetector && result.pathPoints.length >= 3) {
      const l1 = Math.hypot(
        result.pathPoints[1].x - result.pathPoints[0].x,
        result.pathPoints[1].y - result.pathPoints[0].y,
      );
      const l2 = Math.hypot(
        result.pathPoints[2].x - result.pathPoints[1].x,
        result.pathPoints[2].y - result.pathPoints[1].y,
      );
      const phi = checkGoldenRatio(l1, l2);
      if (phi.matched) {
        this.sound.playChoralSting();
        emitBatch2Callout(this.eventBus, 'GOLDEN RATIO ×4!', `1:1.618 (${phi.ratio.toFixed(2)})`, result.pathPoints[1], 'mega');
      }
    }
    if (this.expansionConfig.shiftingLabyrinth) {
      const lab = toggleShiftingLabyrinth(this.arenaEvolutionState, result.bankCount);
      this.arenaEvolutionState = lab.state;
      if (lab.toggled && lab.callout) {
        emitBatch2Callout(this.eventBus, lab.callout, 'Hydraulic pillars shifted', result.pathPoints[0], 'special');
      }
    }
    if (this.expansionConfig.heatSinkCooldown) {
      this.economyState = {
        ...this.economyState,
        barrelHeat: applyHeatSinkBounce(this.economyState.barrelHeat, result.bankCount),
      };
    }
    if (this.expansionConfig.bountyContract) {
      const prevDone = this.economyState.bountyCompleted;
      this.economyState = tickBountyContract(this.economyState, 1, result.bankCount);
      if (!prevDone && this.economyState.bountyCompleted) {
        this.sound.playCashRegister();
        emitBatch2Callout(this.eventBus, 'BOUNTY COMPLETE!', this.economyState.activeBountyTitle, result.pathPoints[0], 'special');
      }
    }
    if (this.expansionConfig.shatterFrameOverkill) {
      const killedCount = result.hits.filter((h) => h.killed).length;
      const shatter = shouldTriggerShatterFrame(this.session.state === SessionState.Cleared, killedCount > 0, result.bankCount);
      if (shatter.triggered && shatter.callout) {
        this.sound.playBassDrop();
        this.expansionVisuals.triggerShatterOverkill(result.pathPoints[result.pathPoints.length - 1]);
        emitBatch2Callout(this.eventBus, shatter.callout, '4+ Bank Stage Finisher', result.pathPoints[result.pathPoints.length - 1], 'mega');
      }
    }
    if (this.expansionConfig.victoryFireworksRicochet && this.session.state === SessionState.Cleared) {
      this.sound.playFireworkBurst();
      this.expansionVisuals.triggerVictoryFireworks(result.pathPoints);
    }

    // Phase 9: Risk/Reward Economy & Loadouts
    if (this.expansionConfig.callYourPocket) {
      const pocket = evaluateCalledPocket(this.economyState, 1, result.hits[0]?.enemyId ?? -1, result.hits.some((h) => h.killed) ? 100 : 0);
      if (pocket.hit) {
        emitBatch2Callout(this.eventBus, pocket.callout ?? 'CALLED POCKET ×3!', 'Wager paid out', result.pathPoints[0], 'mega');
      }
    }
    if (this.expansionConfig.doubleOrNothing) {
      this.economyState = this.economyState.doubleOrNothingPrimed
        ? { ...this.economyState, doubleOrNothingPrimed: false }
        : primeDoubleOrNothing(this.economyState);
    }
    if (this.expansionConfig.ricochetRoulette && result.bankCount >= 1) {
      this.economyState = { ...this.economyState, rouletteState: cycleRouletteState(this.economyState.rouletteState) };
      const rImpact = resolveRouletteImpact(this.economyState.rouletteState);
      if (rImpact.bonusGold > 0 || rImpact.splitShot || rImpact.grantShield || rImpact.detonateBomb) {
        emitBatch2Callout(this.eventBus, `ROULETTE: ${this.economyState.rouletteState}`, 'Roulette Bumper', result.pathPoints[1] ?? result.pathPoints[0], 'special');
      }
    }
    if (this.expansionConfig.ammoCrafting && result.bankCount >= 2) {
      this.economyState = craftDualElement(this.economyState, 'cryo', 'magma');
      this.sound.playAnvilClang();
      emitBatch2Callout(this.eventBus, 'DUAL-ELEMENT CRAFTED!', 'Fused for 3 rounds', result.pathPoints[0], 'special');
    }
    if (this.expansionConfig.glassCannonStance && result.bankCount >= 2) {
      applyGlassCannonModifier(result.bankCount, 10, true);
    }
    if (this.expansionConfig.spareChangeCoin && result.bankCount >= 2) {
      const coin = checkSpareChangeDeflect(result.pathPoints[result.pathPoints.length - 1], { x: 0, y: 0 }, { x: 0, y: 0 }, result.bankCount);
      if (coin.deflected) {
        emitBatch2Callout(this.eventBus, 'COIN DEFLECT!', 'Auto-ricochet to weak spot', result.pathPoints[0], 'special');
      }
    }
    if (this.expansionConfig.salvageMagnetTrail && result.bankCount >= 3) {
      collectSalvageMagnetLoot(result.pathPoints, [], 1.5);
    }

    this.arenaEvolutionState = advanceTurnEvolution(this.arenaEvolutionState, this.expansionConfig.collapsingPerimeter);

    // Sync updated board fixtures & top-3 shadows
    this.expansionVisuals.syncBoardFixtures(this.boardState, this.expansionConfig);
    this.expansionVisuals.syncBatch2Fixtures(this.expansionConfig, this.arenaEvolutionState);
    this.expansionVisuals.setTrajectoryShadows(
      this.comboState.topShadows,
      this.expansionConfig.trajectoryShadows,
    );

    // Refresh active ping guide after arena geometry (bumpers/slugs/gates) changes
    if (this.tacticalPing) {
      this.refreshTacticalPingTrajectory();
    }

    this.syncDynamicVisuals(this.elapsedSeconds);
    this.checkStateTransitions();
  }

  private checkStateTransitions(): void {
    if (this.session.state !== this.lastState) {
      this.lastState = this.session.state;
      if (this.session.state !== SessionState.Active) {
        this.clearWallHoverPreview();
      }
      if (this.session.state === SessionState.Cleared) {
        this.consecutiveClears += 1;
        this.roomEfficiencyHistory = [
          ...this.roomEfficiencyHistory,
          {
            id: ++this.nextRoomEfficiencyId,
            roomNumber: this.session.roomNumber,
            roomName: this.session.roomDef.name,
            totalBanks: this.session.totalBanks,
            totalDamage: this.roomTotalDamageDealt,
            cleared: true,
          },
        ].slice(-5);
        this.sound.playRoomCleared();
        if (this.comboState.bestRecipe && this.expansionConfig.killCamReplay) {
          this.startKillCamReplay(this.comboState.bestRecipe);
        }
      } else if (this.session.state === SessionState.Failed) {
        this.consecutiveClears = 0;
        this.roomEfficiencyHistory = [
          ...this.roomEfficiencyHistory,
          {
            id: ++this.nextRoomEfficiencyId,
            roomNumber: this.session.roomNumber,
            roomName: this.session.roomDef.name,
            totalBanks: this.session.totalBanks,
            totalDamage: this.roomTotalDamageDealt,
            cleared: false,
          },
        ].slice(-5);
        this.sound.playRoomFailed();
      }
      this.emitHud(true);
    }
  }

  private emitHud(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmitMs < 90) return;
    this.lastHudEmitMs = now;

    const aliveEnemies: HudEnemyInfo[] = [];
    for (const e of this.session.enemies) {
      if (!e.isAlive) continue;
      aliveEnemies.push({
        id: e.id,
        archetype: e.archetype,
        hp: e.hp,
        maxHp: e.maxHp,
        isStaggered: e.isStaggered,
      });
    }

    const reqSwitchBanks =
      this.session.geometry.lockSwitches.find((s) => !s.isActivated)?.requiredBanks ??
      this.session.geometry.lockSwitches[0]?.requiredBanks ??
      1;

    const activePayloadLabel =
      PROJECTILE_PAYLOADS.find((p) => p.id === this.expansionConfig.activePayload)?.name ??
      'Standard Slug';

    const bookmarkDeltaDeg =
      this.bookmarkedAngleDeg !== null && this.aimAngleDeg !== null
        ? shortestAngleDeltaDeg(this.bookmarkedAngleDeg, this.aimAngleDeg)
        : null;

    const quickSnapshotDelta = this.quickSnapshot
      ? computeSnapshotComparison(this.quickSnapshot, {
          isAiming: this.isDragging,
          aimAngleDeg: this.aimAngleDeg,
          predictedBanks: this.previewBankCount,
          predictedDamage: this.previewDamage,
          trajectoryPoints: this.livePreviewPathPoints,
          aliveEnemyCount: aliveEnemies.length,
        })
      : null;

    const rect = this.container.getBoundingClientRect();
    let playerScreenX = (rect.width || window.innerWidth) * 0.5 + rect.left;
    let playerScreenY = (rect.height || window.innerHeight) * 0.55 + rect.top;
    simToWorld(this.session.playerPosition, 0.45, _tmpVecA);
    _tmpVecA.project(this.camera);
    if (_tmpVecA.z >= -1 && _tmpVecA.z <= 1 && rect.width > 0 && rect.height > 0) {
      playerScreenX = rect.left + (_tmpVecA.x * 0.5 + 0.5) * rect.width;
      playerScreenY = rect.top + (-_tmpVecA.y * 0.5 + 0.5) * rect.height;
    }

    const projectedVertices: SlowMotionReplayVertexStamp[] = [];
    if (this.slowMoReplayActive && this.lastSlowMoClip && rect.width > 0 && rect.height > 0) {
      const clip = this.lastSlowMoClip;
      const maxVerts = Math.min(clip.vertexAnglesDeg.length, clip.pathPoints.length - 2);
      for (let i = 0; i < maxVerts; i++) {
        const pt = clip.pathPoints[i + 1];
        simToWorld(pt, 0.55, _tmpVecA);
        _tmpVecA.project(this.camera);
        if (_tmpVecA.z >= -1 && _tmpVecA.z <= 1) {
          projectedVertices.push({
            index: i + 1,
            angleDeg: clip.vertexAnglesDeg[i],
            screenX: rect.left + (_tmpVecA.x * 0.5 + 0.5) * rect.width,
            screenY: rect.top + (-_tmpVecA.y * 0.5 + 0.5) * rect.height,
            reached: this.slowMoReplayLastBounceIdx >= i + 1,
          });
        }
      }
    }

    const slowMoReplay: SlowMotionReplayOverlayState = {
      active: this.slowMoReplayActive && this.lastSlowMoClip !== null,
      hasRecordedShot: this.lastSlowMoClip !== null,
      elapsedClipSec: this.slowMoReplayClipTimeSec,
      clipDurationSec: this.lastSlowMoClip?.clipDurationSec ?? 3.0,
      shotNumber: this.lastSlowMoClip?.shotNumber ?? 0,
      bankCount: this.lastSlowMoClip?.bankCount ?? 0,
      totalDamage: this.lastSlowMoClip?.totalDamage ?? 0,
      vertexAnglesDeg: this.lastSlowMoClip?.vertexAnglesDeg ?? [],
      projectedVertices,
    };

    const overlayState: TacticalOverlayState = {
      isAiming: this.isDragging,
      aimAngleDeg: this.aimAngleDeg,
      protractorActive: this.isAltHeld() && this.expansionConfig.protractorSnap,
      ghostReboundActive: this.isShiftHeld() && this.expansionConfig.ghostRebound,
      powerTier: this.expansionConfig.powerTier,
      spinEnglishDeg: this.expansionConfig.spinEnglishDeg,
      bookmarkDeltaDeg,
      dangerZoneActive: this.dangerZoneActive,
      cornerPocketActive: this.cornerPocketActive,
      magnifierGraze: this.magnifierGraze,
      splitVectorSymmetrical: this.splitVectorSymmetrical,
      splitVectorCount: this.splitWaypoints.length,
      styleGrade: this.comboState.styleGrade,
      totalStyleScore: this.comboState.totalStyleScore,
      puristStreak: this.comboState.bankOnlyPuristStreak,
      comboFloorLockedAtX3: this.comboState.comboFloorLockedAtX3,
      windEnabled: this.expansionConfig.windDriftEnabled,
      windVector: this.boardState.windVector,
      activePayloadLabel,
      timeDilatedActive: this.timeDilatedTimer > 0,
      tiltFlashActive: this.tiltFlashTimer > 0,
      killCamActive: this.killCamTimer > 0,
      killCamAnglesDeg: this.killCamAnglesDeg,
      slowMoReplay,
      flightOdometerMeters: this.activeProjectile ? this.flightOdometerMeters : null,
      zeroWasteEligible:
        this.expansionConfig.zeroWasteEfficiency &&
        this.session.shotsFired > 0 &&
        this.comboState.allRoomShotsEfficient,
      quickSnapshot: this.quickSnapshot,
      quickSnapshotVisible: this.quickSnapshotVisible,
      quickSnapshotDelta,
      liveTrajectoryPoints: this.livePreviewPathPoints,
      livePreviewBanks: this.previewBankCount,
      livePreviewDamage: this.previewDamage,
    };

    this.onHudUpdate({
      roomNumber: this.session.roomNumber,
      chapter: this.session.roomDef.chapter,
      chapterName: this.session.roomDef.chapterName,
      roomName: this.session.roomDef.name,
      isBossRoom: this.session.roomDef.isBossRoom,
      state: this.session.state,
      failReason: this.session.failReason,
      remainingSlugs: this.session.ammo.remainingSlugs,
      maxMagazine: this.session.ammo.maxMagazine,
      standardLeadCount: this.session.ammo.standardLeadCount,
      bumperInkCount: this.session.ammo.bumperInkCount,
      activeSlugType: this.session.ammo.activeSlugType,
      shotsFired: this.session.shotsFired,
      totalBanks: this.session.totalBanks,
      maxBanksInSingleShot: this.session.maxBanksInSingleShot,
      earnedStars: this.session.earnedStars,
      objectives: this.session.objectives,
      scavengedSlugsOnClear: this.session.scavengedSlugsOnClear,
      aliveEnemies,
      lastShotSummary: this.lastShotSummary,
      recentShots: this.recentShots,
      recentSlugSwitches: this.recentSlugSwitches,
      damageHistory: this.damageHistory,
      previewBankCount: this.previewBankCount,
      previewDamage: this.previewDamage,
      isAiming: this.isDragging,
      enemiesPaused: this.enemiesPaused,
      fastForwardActive: this.fastForwardActive,
      activatedSwitches: this.session.activatedSwitchCount,
      totalSwitches: this.session.totalSwitchCount,
      requiredSwitchBanks: reqSwitchBanks,
      gatesOpen: this.session.geometry.areGatesOpen,
      goalUnlocked: this.session.isGoalUnlocked,
      isBossAlive: this.session.isBossAlive,
      tacticalPingActive: this.tacticalPing !== null,
      tacticalPingBanks: this.tacticalPing ? this.tacticalPing.banks : null,
      tacticalPingDamage: this.tacticalPing ? this.tacticalPing.damage : null,
      bestChainMultiplier: this.comboState.bestChainMultiplier,
      consecutiveMultiBankShots: this.comboState.consecutiveMultiBankShots,
      lastChainBurst: this.lastChainBurst,
      lastKillCombo: this.lastKillCombo,
      playerScreenPos: { x: playerScreenX, y: playerScreenY },
      expansionConfig: this.expansionConfig,
      bestRecipe: this.comboState.bestRecipe,
      overlayState,
      proximityThreatLevel: this.proximityThreatLevel,
      proximityCueCount: this.proximityCueCount,
      hasQuickSnapshot: this.quickSnapshot !== null,
      quickSnapshotVisible: this.quickSnapshotVisible,
      consecutiveClears: this.consecutiveClears,
      wallHoverPreviewActive: this.wallHoverPreviewActive,
      shotExitVelocity: this.shotExitVelocity,
      roomElapsedSec: this.roomElapsedSec,
      roomParTimeSec: getRoomParTimeSec(this.session.roomNumber),
      pingCooldownRemainingSec: this.pingCooldownRemainingSec,
      pingCooldownDurationSec: TACTICAL_PING_COOLDOWN_SEC,
      pingCooldownTriggerId: this.pingCooldownTriggerId,
      killGallery: this.buildKillGallery(),
      recordedTrajectoryPathCount: this.recentShotPaths.length,
      ammoExhaustionHotspotCount:
        (this.roomAmmoExhaustionMap.get(this.session.roomNumber) ?? []).length,
      damageHeatmapSampleCount:
        (this.roomDamageHeatmapMap.get(this.session.roomNumber) ?? []).length,
      ricochetHistoryCount: this.ricochetHistory.length,
      pingAnalyticsHistory: this.pingAnalyticsHistory,
      pingModeActive: this.pingModeActive,
      creativeShotStreak: this.creativeShotStreak,
      styleMultiplier: this.creativeShotStreak >= 3 ? this.creativeShotStreak - 1 : 1,
      ...(() => {
        const totalArenaBumperCount = this.session.geometry.paintedBumpers.length;
        const bumperInkPaintedCount = Math.max(
          0,
          totalArenaBumperCount - this.session.roomDef.bumpers.length,
        );
        const bumperInkCoveragePct =
          totalArenaBumperCount > 0
            ? Math.min(100, Math.round((bumperInkPaintedCount / totalArenaBumperCount) * 100))
            : 0;
        return {
          bumperInkPaintedCount,
          totalArenaBumperCount,
          bumperInkCoveragePct,
        };
      })(),
      fastReloadEarned: this.fastReloadEarnedInRoom,
      fastReloadDeltaSec: this.fastReloadDeltaSec,
      roomEnemyHitShots: this.roomEnemyHitShots,
      roomEfficiencyHistory: this.roomEfficiencyHistory,
    });
  }

  private buildKillGallery(): KillGalleryEntry[] {
    const entries: KillGalleryEntry[] = [];
    for (const [archetype, defeatedCount] of this.roomArchetypeKills.entries()) {
      if (defeatedCount <= 0) continue;
      const totalDamageDealt = this.roomArchetypeDamage.get(archetype) ?? 0;
      const totalMaxHp = this.roomArchetypeDefeatedMaxHp.get(archetype) ?? 0;
      const criticalEfficiencyPct =
        totalMaxHp > 0 ? Math.round((totalDamageDealt / totalMaxHp) * 100) : 0;
      entries.push({
        archetype,
        defeatedCount,
        totalDamageDealt,
        totalMaxHp,
        criticalEfficiencyPct,
      });
    }
    entries.sort((a, b) => b.totalDamageDealt - a.totalDamageDealt || b.defeatedCount - a.defeatedCount);
    return entries;
  }

  private readMoveInput(): Vec2 {
    if (this.isDragging && this.expansionConfig.pixelNudge) {
      // Allow A/D pixel nudging while dragging without walking the player
      let my = 0;
      if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) my += 1;
      if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) my -= 1;
      return { x: 0, y: my };
    }
    let mx = 0;
    let my = 0;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) my += 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) my -= 1;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) mx -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) mx += 1;
    return { x: mx, y: my };
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;

    const nowMs = performance.now();
    const dt = Math.min(0.08, Math.max(0.001, (nowMs - this.lastTimeMs) / 1000));
    this.lastTimeMs = nowMs;
    let effectiveDt = dt;
    if (this.expansionConfig.slowMoBulletInspect && this.heldKeys.has('KeyC')) {
      const slowMo = stepSlowMoInspect(true, 100, dt);
      effectiveDt = dt * slowMo.timeScale;
    }
    if (this.expansionConfig.turntableFloor || this.expansionConfig.pendulumCleavers) {
      this.arenaEvolutionState = stepArenaEvolution(this.arenaEvolutionState, effectiveDt, {
        turntableEnabled: this.expansionConfig.turntableFloor,
        pendulumEnabled: this.expansionConfig.pendulumCleavers,
      });
    }
    if (this.expansionConfig.dynamicCameraDrift) {
      const drift = computeCameraMicroDrift(this.session.playerPosition, 2);
      this.camera.position.x += drift.offsetPx.x * 0.001;
      this.camera.position.z -= drift.offsetPx.y * 0.001;
    }
    this.elapsedSeconds += effectiveDt;

    for (const shader of this.materials.animatedShaders) {
      shader.uniforms.uTime.value = this.elapsedSeconds;
    }

    // Update Phase 4/5 transient timers (hitstop, slow-mo, tilt flash, kill-cam)
    if (this.timeDilatedTimer > 0) this.timeDilatedTimer = Math.max(0, this.timeDilatedTimer - dt);
    if (this.tiltFlashTimer > 0) this.tiltFlashTimer = Math.max(0, this.tiltFlashTimer - dt);
    if (this.killCamTimer > 0) this.killCamTimer = Math.max(0, this.killCamTimer - dt);
    if (this.pingCooldownRemainingSec > 0) {
      this.pingCooldownRemainingSec = Math.max(0, this.pingCooldownRemainingSec - dt);
      if (this.pingCooldownRemainingSec === 0) {
        this.sound.emit(AUDIO_PING_READY_EVENT, {
          cooldownDurationSec: TACTICAL_PING_COOLDOWN_SEC,
          triggerId: this.pingCooldownTriggerId,
        });
        this.emitHud(true);
      }
    }
    if (
      this.killComboCount > 0 &&
      nowMs - this.killComboLastKillMs > this.killComboWindowMs
    ) {
      this.killComboCount = 0;
    }
    const simDt =
      this.chainFreezeTimer > 0 || this.slowMoReplayActive ? 0 : dt;
    if (this.session.state === SessionState.Active && !this.slowMoReplayActive) {
      this.roomElapsedSec += dt;
    }
    if (this.chainFreezeTimer > 0) this.chainFreezeTimer = Math.max(0, this.chainFreezeTimer - dt);

    // Advance 0.25x Slow-Motion Replay of the last 3 seconds of the previous shot
    if (this.slowMoReplayActive && this.lastSlowMoClip && this.slowMoProjectileMesh) {
      const clip = this.lastSlowMoClip;
      this.slowMoReplayClipTimeSec += dt * 0.25;
      if (this.slowMoReplayClipTimeSec >= clip.clipDurationSec) {
        this.slowMoReplayClipTimeSec = 0;
        this.slowMoReplayLastBounceIdx = 0;
      }
      const u = Math.min(1, this.slowMoReplayClipTimeSec / Math.max(0.1, clip.flightDurationSec));
      const pts = clip.pathPoints;
      const segTotal = pts.length - 1;
      const scaled = u * segTotal;
      const idx = Math.min(segTotal - 1, Math.floor(scaled));
      const frac = scaled - idx;
      const a = pts[idx];
      const b = pts[idx + 1];
      this.slowMoProjectileMesh.position.set(
        a.x + (b.x - a.x) * frac,
        0.28,
        -(a.y + (b.y - a.y) * frac),
      );
      if (idx > this.slowMoReplayLastBounceIdx && idx < pts.length - 1) {
        this.slowMoReplayLastBounceIdx = idx;
        const bouncePt = pts[idx];
        this.spawnRing(bouncePt.x, -bouncePt.y, 0x38bdf8, 1.85);
        this.sound.playPrecisionClick(true);
      }
      this.trailMat.opacity = 0.92;
      if (this.slowMoFirstBankMarkerGroup.children.length > 0) {
        this.slowMoFirstBankXMat.opacity = 0.48 + 0.14 * Math.sin(this.elapsedSeconds * 4.2);
      }
    }

    // 1. Player WASD movement + pickup collection + Goal extraction check
    if (this.session.state === SessionState.Active && simDt > 0) {
      const moveInput = this.readMoveInput();
      const moveRes = this.session.movePlayer(moveInput, simDt, 4.9);
      if (moveInput.x !== 0 || moveInput.y !== 0) {
        if (!this.isDragging) {
          this.lastAimDir = moveInput;
          if (this.lastHoverClientPos && this.wallHoverPreviewActive) {
            this.updateWallHoverPreview(
              this.lastHoverClientPos.x,
              this.lastHoverClientPos.y,
              true,
            );
          }
        }
      }
      if (moveRes.collectedAmmo > 0) {
        if (this.lastMagExhaustedAtSec !== null) {
          const reloadDelta = this.roomElapsedSec - this.lastMagExhaustedAtSec;
          if (reloadDelta >= 0 && reloadDelta <= 5.0) {
            this.fastReloadEarnedInRoom = true;
            this.fastReloadDeltaSec =
              this.fastReloadDeltaSec === null
                ? reloadDelta
                : Math.min(this.fastReloadDeltaSec, reloadDelta);
          }
          this.lastMagExhaustedAtSec = null;
        }
        this.checkAmmoCrisisTransition();
        this.sound.playAmmoPickup();
        this.lastShotSummary = `Picked up +${moveRes.collectedAmmo} slug${moveRes.collectedAmmo > 1 ? 's' : ''}!`;
        this.recentShots = [
          {
            id: ++this.nextShotLogId,
            kind: 'ammo_pickup' as const,
            shotNumber: this.session.shotsFired,
            bankCount: 0,
            totalDamage: 0,
            slugsAdded: moveRes.collectedAmmo,
            summary: `+${moveRes.collectedAmmo} slugs`,
          },
          ...this.recentShots,
        ].slice(0, 5);
        this.emitHud(true);
      }
      if (moveRes.reachedGoal) {
        this.checkStateTransitions();
      }
    }

    // 2. Step enemies with progressive per-room speed scaling, Difficulty profile, 2x Fast Forward, or aim slow-mo
    if (!this.enemiesPaused && this.session.state === SessionState.Active && simDt > 0) {
      const diffProfile = DIFFICULTY_PROFILES[this.expansionConfig.difficulty];
      const timeScale = this.timeDilatedTimer > 0 ? 0.25 : 1.0;
      const speedMult = (this.fastForwardActive ? 2.0 : this.isDragging ? 0.35 : 1.0) * timeScale;
      const roomBaseSpeed = getRoomEnemySpeed(this.session.roomNumber);
      this.session.stepEnemies(simDt * speedMult, roomBaseSpeed * diffProfile.enemySpeedMultiplier);

      const reinfPolicy = getRoomReinforcementPolicy(this.session.roomNumber);
      const effectiveMaxReinforcements = Math.min(
        diffProfile.maxActiveReinforcements,
        reinfPolicy.maxBonusEnemies,
      );
      if (effectiveMaxReinforcements > 0) {
        this.enemySpawnTimerSec += simDt * speedMult;
        if (this.enemySpawnTimerSec >= diffProfile.spawnIntervalSec * reinfPolicy.intervalScale) {
          this.enemySpawnTimerSec = 0;
          const spawned = this.session.spawnReinforcement(
            effectiveMaxReinforcements,
            this.expansionConfig.difficulty === 'pro' && this.session.roomNumber >= 5,
          );
          if (spawned) {
            this.spawnRing(spawned.position.x, -spawned.position.y, 0xf43f5e, 2.1);
            this.sound.playSonarPing();
            this.emitHud(true);
          }
        }
      }

      // Item 59: Proximity detonation for Ricochet Mines
      let mineTriggered = false;
      for (const mine of this.boardState.ricochetMines) {
        if (mine.detonated || !mine.armed) continue;
        for (const enemy of this.session.enemies) {
          if (!enemy.isAlive) continue;
          if (vecDistance(enemy.position, mine.position) <= enemy.radius + 0.95) {
            mine.detonated = true;
            mineTriggered = true;
            enemy.applyDamage(2, { x: 0, y: 1 }, 2);
            this.spawnRing(mine.position.x, -mine.position.y, 0xf59e0b, 2.4);
            this.emitCallout('MINE BLAST!', 'PROXIMITY DETONATION', 'special', 2, mine.position);
            break;
          }
        }
      }
      if (mineTriggered) {
        this.expansionVisuals.syncBoardFixtures(this.boardState, this.expansionConfig);
      }

      // Item 69: Enemy Target Telegraph laser from nearest active enemy
      if (this.expansionConfig.enemyTargetTelegraph) {
        let closestEnemy = null as (typeof this.session.enemies)[number] | null;
        let closestDist = Infinity;
        for (const e of this.session.enemies) {
          if (!e.isAlive) continue;
          const d = vecDistance(e.position, this.session.playerPosition);
          if (d < closestDist) {
            closestDist = d;
            closestEnemy = e;
          }
        }
        if (closestEnemy && closestDist < 9.5) {
          this.expansionVisuals.setEnemyTelegraph(closestEnemy.position, this.session.playerPosition);
        } else {
          this.expansionVisuals.setEnemyTelegraph(null, null);
        }
      }

      // Context-aware subtle proximity sound cues for encroaching enemies
      const proximityThreat = evaluateEnemyProximityThreat(
        this.session.playerPosition,
        this.session.playerRadius,
        this.session.enemies,
      );
      let proximityChanged = false;
      if (proximityThreat.urgency !== this.proximityThreatLevel) {
        this.proximityThreatLevel = proximityThreat.urgency;
        proximityChanged = true;
      }
      if (
        shouldTriggerProximityCue(
          proximityThreat,
          this.elapsedSeconds,
          this.lastProximityCueSec,
          {
            enabled: this.expansionConfig.proximityAudioEnabled,
            sessionActive: this.session.state === SessionState.Active,
            enemiesPaused: this.enemiesPaused,
          },
        )
      ) {
        this.lastProximityCueSec = this.elapsedSeconds;
        this.proximityCueCount++;
        proximityChanged = true;
        this.sound.playProximityCue(
          proximityThreat.urgency as 'caution' | 'critical',
          proximityThreat.intensity,
          proximityThreat.stereoPan,
        );
      }
      if (proximityChanged) {
        this.emitHud(true);
      }

      this.checkStateTransitions();
    } else if (this.proximityThreatLevel !== 'none') {
      this.proximityThreatLevel = 'none';
      this.emitHud(false);
    }

    // 3. Animate glowing bullet projectile orb along shot path
    if (this.activeProjectile) {
      const projDt = this.killCamTimer > 0 ? dt * 0.5 : dt;
      this.activeProjectile.progress += projDt / this.activeProjectile.duration;
      if (this.activeProjectile.progress >= 1) {
        this.fxRoot.remove(this.activeProjectile.mesh);
        this.activeProjectile = null;
      } else {
        const pts = this.activeProjectile.points;
        const scaled = this.activeProjectile.progress * (pts.length - 1);
        const idx = Math.min(pts.length - 2, Math.floor(scaled));
        const frac = scaled - idx;
        const a = pts[idx];
        const b = pts[idx + 1];
        this.activeProjectile.mesh.position.set(
          a.x + (b.x - a.x) * frac,
          0.24,
          -(a.y + (b.y - a.y) * frac),
        );
      }
    }

    // 4. Fade shot trail (preserve ribbon while 0.25x slow-motion replay is active)
    if (!this.slowMoReplayActive && this.shotTrailTimer > 0) {
      this.shotTrailTimer = Math.max(0, this.shotTrailTimer - dt);
      this.trailMat.opacity = Math.min(0.95, this.shotTrailTimer / 0.85);
      if (this.shotTrailTimer <= 0) {
        this.clearRibbonGroup(this.shotTrailGroup);
      }
    }

    // 5. Animate transient shockwave rings
    for (let i = this.transientRings.length - 1; i >= 0; i--) {
      const r = this.transientRings[i];
      r.age += dt;
      const p = r.age / r.duration;
      if (p >= 1) {
        this.fxRoot.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.transientRings.splice(i, 1);
      } else {
        const s = 0.3 + p * r.maxScale;
        r.mesh.scale.setScalar(s);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.85;
      }
    }

    // 5a. Smooth fade-in/out for the wall-hover bounce path preview line
    if (this.wallHoverFadeAlpha !== this.wallHoverTargetAlpha) {
      const fadeRate = this.wallHoverTargetAlpha > this.wallHoverFadeAlpha ? 1 / 0.16 : 1 / 0.2;
      if (this.wallHoverTargetAlpha > this.wallHoverFadeAlpha) {
        this.wallHoverFadeAlpha = Math.min(1, this.wallHoverFadeAlpha + dt * fadeRate);
      } else {
        this.wallHoverFadeAlpha = Math.max(0, this.wallHoverFadeAlpha - dt * fadeRate);
      }
      this.applyWallHoverFadeOpacity(this.wallHoverFadeAlpha);
    }
    if (
      this.wallHoverTargetAlpha === 0 &&
      this.wallHoverFadeAlpha === 0 &&
      this.wallHoverPreviewGroup.children.length > 0
    ) {
      this.clearRibbonGroup(this.wallHoverPreviewGroup);
    }

    // 5b. Smooth fade-in/out for the holographic Tactical Ping marker & guide ribbon
    if (this.pingGuideFadeAlpha !== this.pingGuideTargetAlpha) {
      const pingFadeRate =
        this.pingGuideTargetAlpha > this.pingGuideFadeAlpha ? 1 / 0.18 : 1 / 0.22;
      if (this.pingGuideTargetAlpha > this.pingGuideFadeAlpha) {
        this.pingGuideFadeAlpha = Math.min(1, this.pingGuideFadeAlpha + dt * pingFadeRate);
      } else {
        this.pingGuideFadeAlpha = Math.max(0, this.pingGuideFadeAlpha - dt * pingFadeRate);
      }
    }
    const pingGuideEased =
      this.pingGuideFadeAlpha *
      this.pingGuideFadeAlpha *
      (3 - 2 * this.pingGuideFadeAlpha);
    const hoverBlendEased =
      this.wallHoverFadeAlpha *
      this.wallHoverFadeAlpha *
      (3 - 2 * this.wallHoverFadeAlpha);

    if (this.tacticalPing) {
      this.tacticalPing.age += dt;
      const fadeAlpha = computePingOpacity(
        this.tacticalPing.age,
        TACTICAL_PING_DURATION_SEC,
      );
      if (fadeAlpha <= 0) {
        this.resolveActivePingAnalytics(0);
        this.clearTacticalPing(true);
        this.emitHud(true);
      } else {
        const vis = this.tacticalPing.visual;
        vis.outerReticle.rotation.y = this.elapsedSeconds * 1.15;
        vis.beacon.rotation.y = -this.elapsedSeconds * 2.1;
        vis.beacon.position.y = 1.32 + Math.sin(this.elapsedSeconds * 3.8) * 0.14;
        for (let i = 0; i < vis.materials.length; i++) {
          vis.materials[i].opacity = vis.baseOpacities[i] * fadeAlpha;
        }
        const hoverAtten = 1 - 0.35 * hoverBlendEased;
        this.pingRibbonMat.opacity =
          ArenaSceneController.PING_RIBBON_BASE_OPACITY *
          fadeAlpha *
          pingGuideEased *
          hoverAtten;

        const movedDist = Math.hypot(
          this.session.playerPosition.x - this.tacticalPing.lastPlayerX,
          this.session.playerPosition.y - this.tacticalPing.lastPlayerY,
        );
        if (
          movedDist > 0.04 ||
          this.session.ammo.activeSlugType !== this.tacticalPing.lastSlugType
        ) {
          this.refreshTacticalPingTrajectory();
        }
      }
    } else if (this.pingPreviewGroup.children.length > 0) {
      this.pingRibbonMat.opacity =
        ArenaSceneController.PING_RIBBON_BASE_OPACITY * pingGuideEased;
      if (this.pingGuideTargetAlpha === 0 && this.pingGuideFadeAlpha === 0) {
        this.clearRibbonGroup(this.pingPreviewGroup);
      }
    }

    // 6. Smoothly follow player across larger rooms using exponential damping + screen shake
    const desiredTargetX = this.session.playerPosition.x * 0.45;
    const desiredTargetZ = -this.session.playerPosition.y * 0.45;
    this.cameraTarget.x = THREE.MathUtils.damp(this.cameraTarget.x, desiredTargetX, 5.5, dt);
    this.cameraTarget.z = THREE.MathUtils.damp(this.cameraTarget.z, desiredTargetZ, 5.5, dt);
    this.cameraPos.set(
      this.cameraTarget.x + this.cameraOffset.x,
      this.cameraOffset.y,
      this.cameraTarget.z + this.cameraOffset.z,
    );

    if (this.screenShakeTimer > 0) {
      this.screenShakeTimer = Math.max(0, this.screenShakeTimer - dt);
      const decay = this.screenShakeTimer / 0.26;
      const mag = this.screenShakeIntensity * decay;
      this.camera.position.set(
        this.cameraPos.x + (Math.random() - 0.5) * mag * 2,
        this.cameraPos.y + (Math.random() - 0.5) * mag,
        this.cameraPos.z + (Math.random() - 0.5) * mag * 2,
      );
    } else {
      this.camera.position.copy(this.cameraPos);
    }
    this.camera.lookAt(this.cameraTarget);

    this.expansionVisuals.update(
      dt,
      this.elapsedSeconds,
      this.session.playerPosition,
      this.boardState,
      this.expansionConfig,
      this.session.roomDef.tableHalfW,
      this.session.roomDef.tableHalfH,
    );

    this.syncDynamicVisuals(this.elapsedSeconds);
    this.emitHud(false);

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResizeBound);
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.handlePointerDownBound);
    el.removeEventListener('pointerleave', this.handlePointerLeaveBound);
    el.removeEventListener('wheel', this.handleWheelBound);
    el.removeEventListener('contextmenu', this.handleContextMenuBound);
    window.removeEventListener('pointermove', this.handlePointerMoveBound);
    window.removeEventListener('pointerup', this.handlePointerUpBound);
    window.removeEventListener('pointercancel', this.handlePointerUpBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('blur', this.handleBlurBound);

    this.clearDynamicVisuals();
    this.clearTacticalPing();
    this.clearRibbonGroup(this.aimPreviewGroup);
    this.clearRibbonGroup(this.shotTrailGroup);
    this.clearRibbonGroup(this.pullCueGroup);
    this.clearRibbonGroup(this.wallHoverPreviewGroup);
    this.clearRibbonGroup(this.slowMoFirstBankMarkerGroup);
    disposeObject3D(this.tableRoot);
    this.expansionVisuals.dispose();
    this.eventBus.clear();

    this.transientRings.forEach((r) => {
      (r.mesh.material as THREE.Material).dispose();
    });
    this.transientRings.length = 0;

    this.aimMatLead.dispose();
    this.aimMatInk.dispose();
    this.pingRibbonMat.dispose();
    this.wallHoverMat.dispose();
    this.wallHoverLeadInMat.dispose();
    this.wallHoverReticleMat.dispose();
    this.slowMoFirstBankXMat.dispose();
    this.trailMat.dispose();
    this.cueMat.dispose();
    this.hpBgMat.dispose();
    this.hpFillMat.dispose();
    this.ringGeo.dispose();
    this.projectileGeo.dispose();
    this.materials.dispose();
    this.envRT.dispose();
    this.sound.dispose();

    this.renderer.dispose();
    if (el.parentElement === this.container) {
      this.container.removeChild(el);
    }
  }
}

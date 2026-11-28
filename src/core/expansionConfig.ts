export type SignatureTheme = 'cyberpunk' | 'billiards' | 'arcade';

export type DifficultyMode = 'casual' | 'tactical' | 'pro';

export interface DifficultyProfile {
  readonly id: DifficultyMode;
  readonly label: 'Casual' | 'Tactical' | 'Pro';
  readonly enemySpeedMultiplier: number;
  readonly spawnIntervalSec: number;
  readonly maxActiveReinforcements: number;
  readonly summary: string;
}

export const DIFFICULTY_PROFILES: Record<DifficultyMode, DifficultyProfile> = {
  casual: {
    id: 'casual',
    label: 'Casual',
    enemySpeedMultiplier: 0.72,
    spawnIntervalSec: 26,
    maxActiveReinforcements: 1,
    summary: '0.72× speed · 26s spawns',
  },
  tactical: {
    id: 'tactical',
    label: 'Tactical',
    enemySpeedMultiplier: 1.0,
    spawnIntervalSec: 16,
    maxActiveReinforcements: 2,
    summary: '1.0× speed · 16s spawns',
  },
  pro: {
    id: 'pro',
    label: 'Pro',
    enemySpeedMultiplier: 1.38,
    spawnIntervalSec: 9,
    maxActiveReinforcements: 4,
    summary: '1.38× speed · 9s spawns',
  },
};

export type ProjectilePayload =
  | 'standard'
  | 'cluster_bank'
  | 'drill_tip'
  | 'rubberized_heavy'
  | 'tether_shot'
  | 'skip_stone'
  | 'time_dilated'
  | 'boomerang_core'
  | 'paint_tag'
  | 'magnetic_beacon'
  | 'overcharge_ricochet'
  | 'echo_clone'
  | 'gravity_well'
  | 'ricochet_mine'
  | 'harmonic_wave';

export interface PayloadMeta {
  readonly id: ProjectilePayload;
  readonly name: string;
  readonly shortTag: string;
  readonly description: string;
}

export const PROJECTILE_PAYLOADS: readonly PayloadMeta[] = [
  { id: 'standard', name: 'Standard Slug', shortTag: 'STD', description: 'Balanced tactical ricochet slug' },
  { id: 'cluster_bank', name: 'Cluster Bank', shortTag: 'CLST', description: 'Splits into 3 parallel darts on bounce 2, converges on bounce 3' },
  { id: 'drill_tip', name: 'Drill-Tip', shortTag: 'DRIL', description: 'Pierces first target & banks behind for double-hit return' },
  { id: 'rubberized_heavy', name: 'Rubberized Heavy', shortTag: 'HVY', description: 'Slower flight; +20% DMG & knockback per wall bounce (up to 5)' },
  { id: 'tether_shot', name: 'Tether Shot', shortTag: 'TETH', description: 'Anchors laser wires to wall vertices & slices enemies inside' },
  { id: 'skip_stone', name: 'Skip-Stone', shortTag: 'SKIP', description: 'Hops over floor hazards for 0.3s after every wall bank' },
  { id: 'time_dilated', name: 'Time-Dilated', shortTag: 'SLOW', description: '25% slow-motion arena field until 2nd bounce completes' },
  { id: 'boomerang_core', name: 'Boomerang Core', shortTag: 'BOOM', description: 'Curves back toward player after final bank for free reload' },
  { id: 'paint_tag', name: 'Paint-Tag Gel', shortTag: 'GEL', description: 'Coats struck wall with +1 multiplier neon gel for 3 turns' },
  { id: 'magnetic_beacon', name: 'Magnetic Beacon', shortTag: 'MAG', description: 'Sticks to first wall as a temporary 10s deflector bumper' },
  { id: 'overcharge_ricochet', name: 'Overcharge Gamble', shortTag: 'OVRC', description: 'Boosts bounce cap to 6; detonates early if angle < 30°' },
  { id: 'echo_clone', name: 'Echo Clone', shortTag: 'ECHO', description: 'Spawns 0.25s phantom clone following exact path to shred armor' },
  { id: 'gravity_well', name: 'Gravity Well', shortTag: 'GRAV', description: 'Pulls nearby enemies toward each wall bounce vertex' },
  { id: 'ricochet_mine', name: 'Ricochet Mine', shortTag: 'MINE', description: 'Drops proximity micro-charges at every wall impact vertex' },
  { id: 'harmonic_wave', name: 'Harmonic Wave', shortTag: 'WAVE', description: 'Retraces final multi-bank path with an instant 1s laser pulse' },
];

export interface ExpansionConfig {
  // Phase 1: Aiming, Visualization & Precision Tools (1–15, 63, 73)
  ghostRebound: boolean;          // 1 (Shift)
  protractorSnap: boolean;        // 2 (Alt 5°)
  lastShotTrace: boolean;         // 3
  cornerPocketIndicator: boolean; // 4
  velocityScrubbing: boolean;     // 5 (Wheel)
  splitVectorWaypoints: boolean;  // 6 (Shift+RightClick)
  dangerZoneWarning: boolean;     // 7
  magnifierPip: boolean;          // 8
  spinEnglishEnabled: boolean;    // 9
  bookmarkAngle: boolean;         // 10 (Q)
  pixelNudge: boolean;            // 11 (A/D while dragging)
  symmetryMirror: boolean;        // 12 (Tab)
  focalLock: boolean;             // 13 (Middle-Click)
  trajectoryShadows: boolean;     // 14 (Top-3 toggle)
  blindSpotRadar: boolean;        // 15
  tacticalRuler: boolean;         // 63 (G)
  deadAngleIndicator: boolean;    // 73
  persistentTrajectoryPath: boolean; // 126 (Last 3 shots dotted arena path)
  ricochetHistory: boolean;          // 129 (Last 10 shots color-coded hit/miss bounce paths)
  fullRicochetPathPreview: boolean;  // 130 (Full multi-bounce real-time aim trajectory preview)

  // Phase 2: Ricochet Physics & Board Interactions (16–30, 62, 72)
  superElasticWalls: boolean;     // 16
  dampeningFoam: boolean;         // 17
  fractureWalls: boolean;         // 18
  phaseBumpers: boolean;          // 19
  magnetizedCorners: boolean;     // 20
  prismDividers: boolean;         // 21
  conveyorRails: boolean;         // 22
  ricochetEchoPads: boolean;      // 23
  momentumBlocks: boolean;        // 24
  oneWayMirrors: boolean;         // 25
  pinballSlingshots: boolean;     // 26
  portalSeams: boolean;           // 27
  resonancePillars: boolean;      // 28
  pivotPaddles: boolean;          // 29
  grazeBoost: boolean;            // 30
  wallWearAndTear: boolean;       // 62
  bountyPocket: boolean;          // 72

  // Phase 3: Scoring, Combos & Announcer Systems (31–45)
  geometryMaster: boolean;        // 31
  longHaulDistance: boolean;      // 32
  threadTheNeedle: boolean;       // 33
  cleanSweepBonus: boolean;       // 34
  symmetryBonus: boolean;         // 35
  clutchBounce: boolean;          // 36
  comboDecayFreeze: boolean;      // 37
  bankOnlyPuristStreak: boolean;  // 38
  billiardKissCarom: boolean;     // 39
  zeroWasteEfficiency: boolean;   // 40
  apexPredatorVertex: boolean;    // 41
  momentumCascade: boolean;       // 42
  cornerToCorner: boolean;        // 43
  noLookReturn: boolean;          // 44
  styleGradeSystem: boolean;      // 45

  // Phase 4: Projectile Types & Active Modifiers (46–60)
  activePayload: ProjectilePayload;
  remoteVectorSnap: boolean;      // 46 (Space/V mid-flight)
  boardTiltEnabled: boolean;      // 66 (B or Space+Dir)

  // Phase 5: Arena Feedback, Game Feel & Meta-Tactics (61–75)
  killCamReplay: boolean;         // 61
  slowMotionReplay: boolean;      // 0.25x last-3s previous-shot angle replay
  nearMissGraze: boolean;         // 64
  rhythmBankCadence: boolean;     // 65
  reactiveLedBorder: boolean;     // 68
  enemyTargetTelegraph: boolean;  // 69
  ricochetParry: boolean;         // 70
  windDriftEnabled: boolean;      // 71
  chainFreezeHitstop: boolean;    // 74
  signatureTheme: SignatureTheme; // 75
  difficulty: DifficultyMode;     // Casual / Tactical / Pro enemy speed & spawn rate
  proximityAudioEnabled: boolean; // Context-aware enemy proximity sound cues

  // Interactive dials
  powerTier: number;              // 0.7 .. 1.35 (Velocity Scrubbing)
  spinEnglishDeg: number;         // -15 .. +15 degrees

  // Phase 6: Advanced Geometry, Optics & Trajectory Manipulation (76–85)
  refractionLens: boolean;        // 76
  diffractionGrating: boolean;    // 77
  retroReflector: boolean;        // 78
  parabolaGravity: boolean;       // 79
  phaseShiftDelay: boolean;       // 80
  chordLineShortcut: boolean;     // 81
  tangentSkim: boolean;           // 82
  goldenRatioDetector: boolean;   // 83
  focalEllipseMode: boolean;      // 84
  vectorAveragingMode: boolean;   // 85

  // Phase 7: Enemy Counter-Play & Tactical Target Archetypes (86–95)
  angleLockedArmor: boolean;      // 86
  mimicDeflector: boolean;        // 87
  tetheredTwins: boolean;         // 88
  absorberSponge: boolean;        // 89
  phaseDodgeGhost: boolean;       // 90
  counterSniper: boolean;         // 91
  comboBossPlates: boolean;       // 92
  gravityAnchor: boolean;         // 93
  mirrorSporePod: boolean;        // 94
  parasiteLeech: boolean;         // 95

  // Phase 8: Dynamic Board Surfaces, Weather & Arena Evolution (96–105)
  cryoGlassWalls: boolean;        // 96
  magmaCrustWalls: boolean;       // 97
  acousticGelPanels: boolean;     // 98
  shiftingLabyrinth: boolean;     // 99
  conductivePuddles: boolean;     // 100
  pendulumCleavers: boolean;      // 101
  collapsingPerimeter: boolean;   // 102
  turntableFloor: boolean;        // 103
  blackoutFog: boolean;           // 104
  quantumSuperposition: boolean;  // 105

  // Phase 9: Risk/Reward Economy, Modifiers & Tactical Loadouts (106–115)
  callYourPocket: boolean;        // 106
  doubleOrNothing: boolean;       // 107
  ricochetRoulette: boolean;      // 108
  ammoCrafting: boolean;          // 109
  glassCannonStance: boolean;     // 110
  bountyContract: boolean;        // 111
  spareChangeCoin: boolean;       // 112
  heatSinkCooldown: boolean;      // 113
  salvageMagnetTrail: boolean;    // 114
  draftingSlipstream: boolean;    // 115

  // Phase 10: Telemetry, Accessibility, Replayability & Juice (116–125)
  holographicProtractor: boolean; // 116
  puzzleEditorMode: boolean;      // 117
  ghostRivalTrace: boolean;       // 118
  dynamicCameraDrift: boolean;    // 119
  tactileSynthFoleys: boolean;    // 120
  postMatchHeatmap: boolean;      // 121
  slowMoBulletInspect: boolean;   // 122 (C)
  shatterFrameOverkill: boolean;  // 123
  trainingDojoDrill: boolean;     // 124
  victoryFireworksRicochet: boolean; // 125
  pingAnalytics: boolean;         // 127 (Header heatmap of last 20 tactical pings)
  ammoConsumptionHeatmap: boolean; // 128 (Arena floor heatmap of magazine exhaustion hotspots)
  damageDealtHeatmap: boolean;    // 131 (Arena floor intensity map of cumulative ricochet damage)
}

export function createDefaultExpansionConfig(): ExpansionConfig {
  return {
    // Phase 1
    ghostRebound: true,
    protractorSnap: true,
    lastShotTrace: true,
    cornerPocketIndicator: true,
    velocityScrubbing: true,
    splitVectorWaypoints: true,
    dangerZoneWarning: true,
    magnifierPip: true,
    spinEnglishEnabled: true,
    bookmarkAngle: true,
    pixelNudge: true,
    symmetryMirror: false,
    focalLock: true,
    trajectoryShadows: false,
    blindSpotRadar: true,
    tacticalRuler: false,
    deadAngleIndicator: false,
    persistentTrajectoryPath: false,
    ricochetHistory: false,
    fullRicochetPathPreview: false,

    // Phase 2
    superElasticWalls: true,
    dampeningFoam: true,
    fractureWalls: true,
    phaseBumpers: true,
    magnetizedCorners: true,
    prismDividers: true,
    conveyorRails: true,
    ricochetEchoPads: true,
    momentumBlocks: true,
    oneWayMirrors: true,
    pinballSlingshots: true,
    portalSeams: true,
    resonancePillars: true,
    pivotPaddles: true,
    grazeBoost: true,
    wallWearAndTear: true,
    bountyPocket: true,

    // Phase 3
    geometryMaster: true,
    longHaulDistance: true,
    threadTheNeedle: true,
    cleanSweepBonus: true,
    symmetryBonus: true,
    clutchBounce: true,
    comboDecayFreeze: true,
    bankOnlyPuristStreak: true,
    billiardKissCarom: true,
    zeroWasteEfficiency: true,
    apexPredatorVertex: true,
    momentumCascade: true,
    cornerToCorner: true,
    noLookReturn: true,
    styleGradeSystem: true,

    // Phase 4
    activePayload: 'standard',
    remoteVectorSnap: true,
    boardTiltEnabled: true,

    // Phase 5
    killCamReplay: true,
    slowMotionReplay: false,
    nearMissGraze: true,
    rhythmBankCadence: true,
    reactiveLedBorder: true,
    enemyTargetTelegraph: true,
    ricochetParry: true,
    windDriftEnabled: false,
    chainFreezeHitstop: true,
    signatureTheme: 'cyberpunk',
    difficulty: 'tactical',
    proximityAudioEnabled: true,

    // Interactive dials
    powerTier: 1.0,
    spinEnglishDeg: 0,

    // Phase 6
    refractionLens: true,
    diffractionGrating: true,
    retroReflector: true,
    parabolaGravity: false,
    phaseShiftDelay: true,
    chordLineShortcut: true,
    tangentSkim: true,
    goldenRatioDetector: true,
    focalEllipseMode: false,
    vectorAveragingMode: false,

    // Phase 7
    angleLockedArmor: true,
    mimicDeflector: true,
    tetheredTwins: true,
    absorberSponge: true,
    phaseDodgeGhost: true,
    counterSniper: true,
    comboBossPlates: true,
    gravityAnchor: true,
    mirrorSporePod: true,
    parasiteLeech: true,

    // Phase 8
    cryoGlassWalls: true,
    magmaCrustWalls: true,
    acousticGelPanels: true,
    shiftingLabyrinth: true,
    conductivePuddles: true,
    pendulumCleavers: true,
    collapsingPerimeter: false,
    turntableFloor: false,
    blackoutFog: false,
    quantumSuperposition: true,

    // Phase 9
    callYourPocket: true,
    doubleOrNothing: true,
    ricochetRoulette: true,
    ammoCrafting: true,
    glassCannonStance: false,
    bountyContract: true,
    spareChangeCoin: true,
    heatSinkCooldown: true,
    salvageMagnetTrail: true,
    draftingSlipstream: true,

    // Phase 10
    holographicProtractor: true,
    puzzleEditorMode: false,
    ghostRivalTrace: true,
    dynamicCameraDrift: true,
    tactileSynthFoleys: true,
    postMatchHeatmap: true,
    slowMoBulletInspect: true,
    shatterFrameOverkill: true,
    trainingDojoDrill: false,
    victoryFireworksRicochet: true,
    pingAnalytics: false,
    ammoConsumptionHeatmap: false,
    damageDealtHeatmap: false,
  };
}

export interface FeatureSwitchItem {
  readonly number: number;
  readonly key: keyof ExpansionConfig;
  readonly phase: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
  readonly label: string;
  readonly hotkey?: string;
  readonly summary: string;
}

export const FEATURE_SWITCHBOARD_ITEMS: readonly FeatureSwitchItem[] = [
  // Phase 1
  { number: 1, key: 'ghostRebound', phase: 1, label: 'Ghost Rebound', hotkey: 'Hold Shift', summary: '+1 translucent aim bounce segment & chromatic target lock' },
  { number: 2, key: 'protractorSnap', phase: 1, label: 'Protractor Snap', hotkey: 'Hold Alt', summary: 'Locks aim to 5° geometric increments with degree arc' },
  { number: 3, key: 'lastShotTrace', phase: 1, label: 'Last-Shot Heat Trace', summary: 'Fading velocity-colored silhouette of previous shot' },
  { number: 4, key: 'cornerPocketIndicator', phase: 1, label: 'Corner Pocket 90°', summary: 'Highlights 90° double-ricochet corner intersections' },
  { number: 5, key: 'velocityScrubbing', phase: 1, label: 'Velocity Scrubbing', hotkey: 'Scroll', summary: 'Mouse wheel adjusts launch speed tier (0.7×–1.35×)' },
  { number: 6, key: 'splitVectorWaypoints', phase: 1, label: 'Split-Vector Waypoints', hotkey: 'Shift+RClick', summary: 'Drop 2 linked wall nodes; turns emerald on equal angles' },
  { number: 7, key: 'dangerZoneWarning', phase: 1, label: 'Danger Zone Warning', summary: 'Crimson tail warning + heartbeat if rebound aims at core' },
  { number: 8, key: 'magnifierPip', phase: 1, label: 'Magnifier PIP', summary: 'Corner precision zoom when within 2° of wall edge graze' },
  { number: 9, key: 'spinEnglishEnabled', phase: 1, label: 'Spin English Dial', summary: 'Curves post-bounce angle by up to ±15°' },
  { number: 10, key: 'bookmarkAngle', phase: 1, label: 'Bookmark Angle', hotkey: 'Q', summary: 'Saves cyan reference aim vector & live delta-angle readout' },
  { number: 11, key: 'pixelNudge', phase: 1, label: 'Pixel Nudge', hotkey: 'Drag + A/D', summary: '0.1° precision aim micro-steps while dragging' },
  { number: 12, key: 'symmetryMirror', phase: 1, label: 'Symmetry Mirror', hotkey: 'Tab', summary: 'Center-line axis overlay for symmetrical cross-table banks' },
  { number: 13, key: 'focalLock', phase: 1, label: 'Focal Lock Tagger', hotkey: 'Mid-Click', summary: 'Pins incidence ring on enemy/bumper (amber → blue on hit)' },
  { number: 14, key: 'trajectoryShadows', phase: 1, label: 'Top-3 Trajectory Shadows', summary: 'Holographic ribbons of your top 3 highest-scoring shots' },
  { number: 15, key: 'blindSpotRadar', phase: 1, label: 'Blind-Spot Radar', summary: 'Sonar ripple outlines obscured targets near 3rd bounce' },
  { number: 63, key: 'tacticalRuler', phase: 1, label: 'Tactical Ruler Grid', hotkey: 'G', summary: 'Coordinate diamond hash marks along all four arena walls' },
  { number: 73, key: 'deadAngleIndicator', phase: 1, label: 'Dead-Angle Indicator', summary: 'Dims wall segments blocked from single-bounce target hits' },
  { number: 126, key: 'persistentTrajectoryPath', phase: 1, label: 'Toggle Persistent Trajectory Path', summary: 'Draws faint dotted floor lines tracing your last 3 shots to tune bank geometry' },
  { number: 129, key: 'ricochetHistory', phase: 1, label: 'Toggle Ricochet History', summary: 'Draws persistent color-coded bounce paths of your last 10 shots (emerald hit vs. rose miss)' },
  { number: 130, key: 'fullRicochetPathPreview', phase: 1, label: 'Toggle Full Ricochet Path Preview', summary: 'Extends your live aim line across all wall reflections before firing for complex geometry' },

  // Phase 2
  { number: 16, key: 'superElasticWalls', phase: 2, label: 'Super-Elastic Sweet Spot', summary: '+25% speed surge on 15° incidence sweet-spot wall hits' },
  { number: 17, key: 'dampeningFoam', phase: 2, label: 'Dampening Foam Borders', summary: 'Absorbs 40% energy & flattens rebound unless high-spin' },
  { number: 18, key: 'fractureWalls', phase: 2, label: 'Fracture Walls', summary: 'Cracks on 1st bank, shatters open on 2nd bank' },
  { number: 19, key: 'phaseBumpers', phase: 2, label: 'Phase Bumpers', summary: 'Alternates solid ↔ pass-through gate every 2 bounces' },
  { number: 20, key: 'magnetizedCorners', phase: 2, label: 'Magnetized Corners', summary: 'Gently bends trajectories skimming near table corners' },
  { number: 21, key: 'prismDividers', phase: 2, label: 'Prism Dividers', summary: 'Splits 2+ bank shots into dual 45° sub-projectiles' },
  { number: 22, key: 'conveyorRails', phase: 2, label: 'Conveyor Rails', summary: 'Adds tangential boost along animated rail chevrons' },
  { number: 23, key: 'ricochetEchoPads', phase: 2, label: 'Ricochet Echo Pads', summary: '0.5s delayed 50%-DMG shockwave at wall impact point' },
  { number: 24, key: 'momentumBlocks', phase: 2, label: 'Momentum Transfer Blocks', summary: 'Sliding track blocks shift 1 unit when bank-struck' },
  { number: 25, key: 'oneWayMirrors', phase: 2, label: 'One-Way Mirrors', summary: 'Reflective front face; pass-through from rear' },
  { number: 26, key: 'pinballSlingshots', phase: 2, label: 'Pinball Slingshots', summary: 'Lower corner bumpers kick 60° upward & add +1 chain' },
  { number: 27, key: 'portalSeams', phase: 2, label: 'Portal Seam Walls', summary: 'Paired wall edges warp slug preserving angle & speed' },
  { number: 28, key: 'resonancePillars', phase: 2, label: 'Resonance Pillars', summary: '3 hits discharge board-wide chain lightning overload' },
  { number: 29, key: 'pivotPaddles', phase: 2, label: 'Pivot Paddles', summary: 'Wall paddles rotate 45° after every shot with preview' },
  { number: 30, key: 'grazeBoost', phase: 2, label: 'Graze Boost (<10°)', summary: 'Shallow wall skims ignite projectile for bonus burn DMG' },
  { number: 62, key: 'wallWearAndTear', phase: 2, label: 'Wall Wear & Copper Conduit', summary: 'Repeated hits on same wall spot expose bonus conduit' },
  { number: 72, key: 'bountyPocket', phase: 2, label: 'Bounty Pocket Roulette', summary: 'Random golden wall zone triples score on bank' },

  // Phase 3
  { number: 31, key: 'geometryMaster', phase: 3, label: 'Geometry Master Polygon', summary: 'Closed 3+ bounce polygon awards PERFECT TRIANGLE!' },
  { number: 32, key: 'longHaulDistance', phase: 3, label: 'Long-Haul Odometer', summary: 'Scales bonus DMG/score by total path distance traveled' },
  { number: 33, key: 'threadTheNeedle', phase: 3, label: 'Thread the Needle', summary: 'RAZOR THIN! bonus & micro-freeze on tight gap clears' },
  { number: 34, key: 'cleanSweepBonus', phase: 3, label: 'Clean Sweep Chain', summary: '3+ kills across separate legs link with octave laser' },
  { number: 35, key: 'symmetryBonus', phase: 3, label: 'Symmetry Mirror Bonus', summary: 'MIRROR BANK x2 when left/right angles match within 2°' },
  { number: 36, key: 'clutchBounce', phase: 3, label: 'Clutch Bounce Crit', summary: 'LAST BREATH! +50% crit on final range leg' },
  { number: 37, key: 'comboDecayFreeze', phase: 3, label: 'Combo Decay Freeze', summary: 'Consecutive multi-bank shots lock multiplier floor at x3' },
  { number: 38, key: 'bankOnlyPuristStreak', phase: 3, label: 'Bank-Only Purist Streak', summary: 'Tracks consecutive 2+ bank hits (PURIST STREAK! at 5/10/15)' },
  { number: 39, key: 'billiardKissCarom', phase: 3, label: 'Billiard Kiss Carom', summary: 'CAROM SHOT! bonus for enemy/bumper-to-target ricochet' },
  { number: 40, key: 'zeroWasteEfficiency', phase: 3, label: 'Zero-Waste 100% Seal', summary: 'Golden 100% EFFICIENCY badge if every shot banked & hit' },
  { number: 41, key: 'apexPredatorVertex', phase: 3, label: 'Apex Predator Vertex', summary: 'VERTEX STRIKE badge when hitting at crossing trajectories' },
  { number: 42, key: 'momentumCascade', phase: 3, label: 'Momentum Cascade (4+)', summary: '+500 style & +10% projectile size per bounce past 4' },
  { number: 43, key: 'cornerToCorner', phase: 3, label: 'Corner-to-Corner', summary: 'COAST TO COAST! diagonal beam on opposite-corner bank' },
  { number: 44, key: 'noLookReturn', phase: 3, label: 'No-Look Return Backstab', summary: 'BLINDSIDED! bonus when back-wall bank hits rear arc' },
  { number: 45, key: 'styleGradeSystem', phase: 3, label: 'Style Grade (D–SS)', summary: 'Evaluates bank-angle variety & unlocks reactive audio stems' },

  // Phase 4
  { number: 46, key: 'remoteVectorSnap', phase: 4, label: 'Remote Vector Snap', hotkey: 'V / Mid-Flight Space', summary: 'Snaps airborne slug 90° toward nearest target mid-flight' },
  { number: 66, key: 'boardTiltEnabled', phase: 4, label: 'Board Tilt Nudge', hotkey: 'B', summary: 'Once-per-room 3° table tilt jolt to salvage a bank shot' },

  // Phase 5
  { number: 61, key: 'killCamReplay', phase: 5, label: 'Kill-Cam Blueprint Replay', summary: '50% speed zoomed winning-shot replay with degree stamps' },
  { number: 62, key: 'slowMotionReplay', phase: 5, label: 'Slow-Motion Replay (0.25×)', summary: 'Watches the last 3s of your previous shot at 0.25× speed with bank angles' },
  { number: 64, key: 'nearMissGraze', phase: 5, label: 'Near-Miss Graze Detector', summary: 'SO CLOSE! micro-callout & enemy wobble on close misses' },
  { number: 65, key: 'rhythmBankCadence', phase: 5, label: 'Rhythm Bank Cadence', summary: 'ON BEAT! bonus when firing on the musical beat ring' },
  { number: 68, key: 'reactiveLedBorder', phase: 5, label: 'Reactive LED Border', summary: 'Traveling rail LED chase & stereo pan synced to chain' },
  { number: 69, key: 'enemyTargetTelegraph', phase: 5, label: 'Enemy Telegraph Laser', summary: 'Crimson preview of enemy turret bank-shot vectors' },
  { number: 70, key: 'ricochetParry', phase: 5, label: 'Ricochet Parry', summary: 'COUNTER-BANK! head-on shot intercept reflects at 2× speed' },
  { number: 71, key: 'windDriftEnabled', phase: 5, label: 'Wind / Airflow Drift', summary: 'Predictable cross-breeze curves long bank legs + dust motes' },
  { number: 74, key: 'chainFreezeHitstop', phase: 5, label: '80ms Chain-Freeze Buffer', summary: 'Brief freeze-frame at each wall vertex on 3+ chains' },
  { number: 76, key: 'proximityAudioEnabled', phase: 5, label: 'Enemy Proximity Audio Cues', summary: 'Subtle stereo-panned threat pulse when enemies encroach near you' },

  // Phase 6: Advanced Geometry, Optics & Trajectory Manipulation (76–85)
  { number: 76, key: 'refractionLens', phase: 6, label: 'Refraction Lens', summary: 'Mid-board lens bends path 22.5° via Snell’s law without bounce count' },
  { number: 77, key: 'diffractionGrating', phase: 6, label: 'Diffraction Grating', summary: '>80% power high-angle bank splits into 5 micro-pellets across 30° cone' },
  { number: 78, key: 'retroReflector', phase: 6, label: 'Retro-Reflector Prism', summary: 'Corner prism returns shot 180° along incoming vector at 2× speed' },
  { number: 79, key: 'parabolaGravity', phase: 6, label: 'Parabola Gravity Strip', summary: 'Ceiling strip toggles downward ballistic gravity arc + dotted preview' },
  { number: 80, key: 'phaseShiftDelay', phase: 6, label: 'Phase-Shift Delay', summary: 'Wall capacitor holds shot 1.5s with 3-pip ring before firing' },
  { number: 81, key: 'chordLineShortcut', phase: 6, label: 'Chord-Line Shortcut', summary: '2 curved-wall hits within 0.2s discharge violet plasma secant slash' },
  { number: 82, key: 'tangentSkim', phase: 6, label: 'Tangent Skim Accelerator', summary: 'Grazing central pillar within 5° slingshots 90° around pillar' },
  { number: 83, key: 'goldenRatioDetector', phase: 6, label: 'Golden Ratio (1:1.618)', summary: '1st & 2nd leg ratio 1:1.618 ±5% triggers ×4 multiplier & spiral' },
  { number: 84, key: 'focalEllipseMode', phase: 6, label: 'Focal Ellipse Arena', summary: 'Firing through Focus A & banking off curved border guarantees Focus B' },
  { number: 85, key: 'vectorAveragingMode', phase: 6, label: 'Vector Averaging Dual', summary: 'Dual sub-turrets fuse post-bank collision into massive plasma orb' },

  // Phase 7: Enemy Counter-Play & Tactical Target Archetypes (86–95)
  { number: 86, key: 'angleLockedArmor', phase: 7, label: 'Angle-Locked Armor', summary: 'Immune to southern 180° hits; bank off top wall to shatter' },
  { number: 87, key: 'mimicDeflector', phase: 7, label: 'Mimic Deflector', summary: 'Rotates mirror shield toward launcher; requires 2+ wall flank bank' },
  { number: 88, key: 'tetheredTwins', phase: 7, label: 'Tethered Twins', summary: 'Linked pair only damaged when hit on consecutive bounce legs' },
  { number: 89, key: 'absorberSponge', phase: 7, label: 'Absorber Sponge', summary: 'Grows 25% on 0–1 bounce hits; pops into shrapnel on 3+ bank' },
  { number: 90, key: 'phaseDodgeGhost', phase: 7, label: 'Phase-Dodge Ghost', summary: 'Blinks 40px sideways on fire; aim bank at predicted landing marker' },
  { number: 91, key: 'counterSniper', phase: 7, label: 'Counter-Sniper', summary: 'Locks onto first visited wall vertex; punishes double-bouncing same spot' },
  { number: 92, key: 'comboBossPlates', phase: 7, label: 'Numbered Combo Boss Plates', summary: 'Plates 1, 2, 3 must be struck in ascending order in one flight' },
  { number: 93, key: 'gravityAnchor', phase: 7, label: 'Gravity Anchor', summary: '50% local drag field unless breached right after Super-Elastic bank' },
  { number: 94, key: 'mirrorSporePod', phase: 7, label: 'Mirror-Spore Pod', summary: 'Drops 80px reflective chaff bumper cloud on death for the volley' },
  { number: 95, key: 'parasiteLeech', phase: 7, label: 'Parasite Leech', summary: 'Attaches to wall & randomizes bounce ±20° until purged by opposite bank' },

  // Phase 8: Dynamic Board Surfaces, Weather & Arena Evolution (96–105)
  { number: 96, key: 'cryoGlassWalls', phase: 8, label: 'Cryo-Glass Walls', summary: '1st hit = 105% ice-skate glide; 2nd hit = shatters into 3 frost shards' },
  { number: 97, key: 'magmaCrustWalls', phase: 8, label: 'Magma-Crust Walls', summary: 'Superheats projectile with 3s DoT trail that ignites oil slicks' },
  { number: 98, key: 'acousticGelPanels', phase: 8, label: 'Acoustic Gel Panels', summary: 'Solid vs slow shots; liquefies for high-velocity shots to pass' },
  { number: 99, key: 'shiftingLabyrinth', phase: 8, label: 'Shifting Labyrinth', summary: 'Hydraulic pillars rise/sink on every Triple Bank or higher' },
  { number: 100, key: 'conductivePuddles', phase: 8, label: 'Conductive Water Puddles', summary: 'Electrocutes targets in puddle when overcharged bank skims over' },
  { number: 101, key: 'pendulumCleavers', phase: 8, label: 'Pendulum Cleavers', summary: '3s-period swinging double-sided bank blades across center' },
  { number: 102, key: 'collapsingPerimeter', phase: 8, label: 'Collapsing Perimeter', summary: 'Shrinks arena bounds by 30px every 5 turns with pistons' },
  { number: 103, key: 'turntableFloor', phase: 8, label: 'Turntable Floor Disc', summary: 'Central disc rotates targets & obstacles at 15°/s' },
  { number: 104, key: 'blackoutFog', phase: 8, label: 'Blackout Fog Rounds', summary: 'Dark interior lit only by perimeter & 60px bounce-vertex flares' },
  { number: 105, key: 'quantumSuperposition', phase: 8, label: 'Quantum Superposition', summary: 'Targets flicker in 2 spots; banking through both deals 3× collapse DMG' },

  // Phase 9: Risk/Reward Economy, Modifiers & Tactical Loadouts (106–115)
  { number: 106, key: 'callYourPocket', phase: 9, label: 'Call Your Pocket Wager', hotkey: 'RClick Wall+Target', summary: 'Calling exact wall + target bank-to-kill triples score & gold' },
  { number: 107, key: 'doubleOrNothing', phase: 9, label: 'Double-or-Nothing Chamber', summary: 'Skip turn to compress next shot: 4→8 max bounces & +100% DMG/bank' },
  { number: 108, key: 'ricochetRoulette', phase: 9, label: 'Ricochet Roulette Bumpers', summary: 'Cycling Gold/+500, Blue/Split, Green/Shield, Red/Bomb locks on hit' },
  { number: 109, key: 'ammoCrafting', phase: 9, label: 'Ammo Crafting Anvil', summary: 'Banking through 2 elemental pads fuses dual-element for 3 rounds' },
  { number: 110, key: 'glassCannonStance', phase: 9, label: 'Glass Cannon Stance', summary: '-30% hitbox forgiveness for +2× multiplier per bounce past 2nd' },
  { number: 111, key: 'bountyContract', phase: 9, label: 'Bounty Contract Ticker', summary: 'Live 30s rotating micro-challenges with progress bar & chime' },
  { number: 112, key: 'spareChangeCoin', phase: 9, label: 'Spare Change Coin Toss', summary: 'Flick coin onto board; 2+ bank hit auto-deflects to weak spot' },
  { number: 113, key: 'heatSinkCooldown', phase: 9, label: 'Heat-Sink Cooldown', summary: 'Direct shots build heat; each wall bounce vents 25% barrel heat' },
  { number: 114, key: 'salvageMagnetTrail', phase: 9, label: 'Salvage Magnet Trail', summary: '3+ bank trails stay magnetized 1s post-shot, vacuuming loot/orbs' },
  { number: 115, key: 'draftingSlipstream', phase: 9, label: 'Drafting Slipstream', summary: 'Firing within 10° of previous turn grants +30% velocity boost' },

  // Phase 10: Telemetry, Accessibility, Replayability & Juice (116–125)
  { number: 116, key: 'holographicProtractor', phase: 10, label: 'Holographic Protractor HUD', summary: 'Numeric In/Out angle readouts, color-blind palettes & audio cues' },
  { number: 117, key: 'puzzleEditorMode', phase: 10, label: 'Trick-Shot Puzzle Editor', summary: 'Place walls/targets/par & clear to stamp VERIFIED POSSIBLE! 12-char seed' },
  { number: 118, key: 'ghostRivalTrace', phase: 10, label: 'Ghost Rival Trace', summary: 'Faint silver trajectory of rival best shot + bank comparison card' },
  { number: 119, key: 'dynamicCameraDrift', phase: 10, label: 'Dynamic Camera Micro-Drift', summary: 'Shifts 8–12px toward active vertex & zooms +3% per bounce past 2nd' },
  { number: 120, key: 'tactileSynthFoleys', phase: 10, label: 'Tactile Synth Foleys', summary: 'Synthesizes bounce acoustics by incidence angle + mini-oscilloscope' },
  { number: 121, key: 'postMatchHeatmap', phase: 10, label: 'Post-Match Heatmap', summary: 'Colors perimeter walls by bounce frequency + FAVORITE POCKET stamp' },
  { number: 122, key: 'slowMoBulletInspect', phase: 10, label: 'Slow-Mo Bullet-Time Inspect', hotkey: 'C in flight', summary: 'Drains focus gauge for 20% speed inspection & low-pass sweep' },
  { number: 123, key: 'shatterFrameOverkill', phase: 10, label: 'Shatter-Frame Overkill', summary: '4+ bank stage-final kill fractures target into bouncing shards' },
  { number: 124, key: 'trainingDojoDrill', phase: 10, label: 'Training Dojo Calibration', summary: 'Randomized 1s target rings with mandatory bounce counts & IQ graph' },
  { number: 125, key: 'victoryFireworksRicochet', phase: 10, label: 'Victory Fireworks Ricochet', summary: 'Stage clear auto-fires 3 flare rounds along best trajectory' },
  { number: 127, key: 'pingAnalytics', phase: 10, label: 'Toggle Ping Analytics', summary: 'Displays a header heatmap of damage dealt vs. potential across your last 20 pings' },
  { number: 128, key: 'ammoConsumptionHeatmap', phase: 10, label: 'Toggle Ammo Consumption Heatmap', summary: 'Overlays a faint floor heatmap showing where you most frequently exhaust your slug magazine' },
  { number: 131, key: 'damageDealtHeatmap', phase: 10, label: 'Toggle Damage Dealt Heatmap', summary: 'Overlays a sector intensity map showing where ricochet shots deal the highest cumulative damage' },
];

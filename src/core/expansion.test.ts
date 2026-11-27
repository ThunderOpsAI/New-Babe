import test from 'node:test';
import assert from 'node:assert/strict';
import { RicochetEventBus } from './ricochetEventBus';
import { createDefaultExpansionConfig } from './expansionConfig';
import {
  applyWindDriftToPoints,
  computeVertexAnglesDeg,
  createExpansionBoardState,
  detectCornerPocketBounce,
  evaluateSplitVectorSymmetry,
  findEnemiesInTetherTriangle,
  hasSharpOverchargeCorner,
  isDangerZonePath,
  recordWallWearHit,
  rotateVec2Deg,
  shortestAngleDeltaDeg,
  snapDirectionToIncrement,
} from './expansionPhysics';
import {
  computeStyleGrade,
  createSessionComboState,
  detectClosedPolygonBonus,
  detectCornerToCorner,
  detectSymmetryMirrorBonus,
  evaluateShotCombos,
} from './scoringAndCombos';
import { EnemyAgent, EnemyArchetype } from './enemyAgent';
import { ShotResult } from './shotSimulator';

function makeShot(overrides: Partial<ShotResult> = {}): ShotResult {
  return {
    pathPoints: [
      { x: 0, y: -5 },
      { x: 6, y: 0 },
      { x: 0, y: 6 },
      { x: -6, y: 0 },
      { x: 0, y: -4.9 },
    ],
    bankCount: 3,
    hits: [],
    paintedBumpersCreated: [],
    shatteredSlugIds: [],
    shrapnelHits: [],
    boostTriggers: [],
    portalTriggers: [],
    switchTriggers: [],
    gateUnlocked: false,
    solidifiedSlugCreated: null,
    ...overrides,
  };
}

test('RicochetEventBus subscribes, emits, and unsubscribes cleanly', () => {
  const bus = new RicochetEventBus();
  let received = 0;
  const off = bus.on('onWallBounce', (ev) => {
    received += ev.bounceIndex;
  });
  bus.emit('onWallBounce', {
    vertex: { x: 1, y: 2 },
    incidenceAngleDeg: 45,
    wallId: 1,
    wallKind: 'static',
    bounceIndex: 3,
  });
  assert.equal(received, 3);
  off();
  bus.emit('onWallBounce', {
    vertex: { x: 1, y: 2 },
    incidenceAngleDeg: 45,
    wallId: 1,
    wallKind: 'static',
    bounceIndex: 5,
  });
  assert.equal(received, 3);
});

test('Protractor Snap locks direction to 5-degree increments & rotateVec2Deg nudges cleanly', () => {
  const snapped = snapDirectionToIncrement({ x: 1, y: 0.04 }, 5);
  assert.ok(Math.abs(snapped.y) < 1e-6);

  const nudged = rotateVec2Deg({ x: 1, y: 0 }, 90);
  assert.ok(Math.abs(nudged.x) < 1e-6);
  assert.ok(Math.abs(nudged.y - 1) < 1e-6);

  assert.equal(shortestAngleDeltaDeg(355, 5), 10);
  assert.equal(shortestAngleDeltaDeg(5, 355), -10);
});

test('Danger Zone & Corner Pocket & Split-Vector symmetry math', () => {
  const unsafe = isDangerZonePath(
    [
      { x: 0, y: -4 },
      { x: 0, y: 5 },
      { x: 0, y: -5 },
    ],
    { x: 0, y: -4 },
  );
  assert.equal(unsafe, true);

  const corner = detectCornerPocketBounce([
    { x: 0, y: 0 },
    { x: 5, y: 5 },
    { x: 5.4, y: 4.7 },
    { x: 0, y: -0.3 },
  ]);
  assert.ok(corner !== null);

  const sym = evaluateSplitVectorSymmetry({ x: 0, y: -5 }, { x: 5, y: 0 }, { x: 0, y: 5 });
  assert.equal(sym.isSymmetrical, true);
});

test('Wind drift curves long segments and Tether Shot finds enemies inside triangle', () => {
  const drifted = applyWindDriftToPoints(
    [
      { x: 0, y: 0 },
      { x: 0, y: 10 },
    ],
    { x: 0.2, y: 0 },
  );
  assert.equal(drifted.length, 3);
  assert.ok(drifted[1].x > 0.5);

  const insideEnemy = new EnemyAgent(1, EnemyArchetype.Grunt, { x: 0, y: 0 }, { x: 0, y: -1 }, 3);
  const outsideEnemy = new EnemyAgent(2, EnemyArchetype.Grunt, { x: 9, y: 9 }, { x: 0, y: -1 }, 3);
  const caught = findEnemiesInTetherTriangle(
    [
      { x: 0, y: -8 },
      { x: -4, y: -4 },
      { x: 4, y: -4 },
      { x: 0, y: 5 },
    ],
    [insideEnemy, outsideEnemy],
  );
  assert.equal(caught.length, 1);
  assert.equal(caught[0].id, 1);
});

test('Overcharge Ricochet flags <30° sharp corners & Wall Wear exposes conduit on 3rd hit', () => {
  const sharp = hasSharpOverchargeCorner([
    { x: 0, y: 0 },
    { x: 5, y: 0 },
    { x: 0, y: 0.4 },
  ]);
  assert.ok(sharp !== null);
  assert.ok(sharp.angleDeg < 30);

  const board = createExpansionBoardState(10, 11, 1);
  assert.equal(recordWallWearHit(board, { x: 5, y: 2 }).exposedConduit, false);
  assert.equal(recordWallWearHit(board, { x: 5.1, y: 2.1 }).exposedConduit, false);
  assert.equal(recordWallWearHit(board, { x: 5.05, y: 2.0 }).exposedConduit, true);
});

test('Phase 3 Scoring & Combos updates Best Chain, Polygon Master, Symmetry, Combo Freeze, and Style Grade', () => {
  const cfg = createDefaultExpansionConfig();
  const state = createSessionComboState();

  const shot = makeShot({
    bankCount: 5,
    hits: [
      {
        enemyId: 1,
        damage: 15,
        wasBlockedByShield: false,
        position: { x: 0, y: -4 },
        killed: true,
      },
    ],
  });

  const ev = evaluateShotCombos(shot, state, cfg, {
    roomNumber: 1,
    shotNumber: 1,
    tableHalfW: 10,
    tableHalfH: 11,
    playerPos: { x: 0, y: -5 },
    bountyHit: false,
    onBeatRhythm: true,
    slingshotHit: null,
    resonanceOverload: null,
  });

  assert.equal(ev.isNewBestChain, true);
  assert.equal(state.bestChainMultiplier, 5);
  assert.ok(ev.polygonHighlight !== null);
  assert.ok(ev.badges.some((b) => b.title.includes('GODLIKE GEOMETRY')));
  assert.ok(ev.badges.some((b) => b.title === 'ON BEAT!'));
  assert.ok(state.bestRecipe !== null);
  assert.equal(state.topShadows.length, 1);

  assert.equal(detectClosedPolygonBonus(shot.pathPoints) !== null, true);
  assert.equal(detectSymmetryMirrorBonus(computeVertexAnglesDeg(shot.pathPoints)), true);
  assert.equal(
    detectCornerToCorner(
      [
        { x: 0, y: 0 },
        { x: -9, y: -10 },
        { x: 9, y: 10 },
        { x: 0, y: 0 },
      ],
      10,
      11,
    ),
    true,
  );
  assert.equal(computeStyleGrade([0, 1, 2, 3, 4], 5, 3), 'SS');
});

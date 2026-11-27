import test from 'node:test';
import assert from 'node:assert/strict';
import { SlugType } from './arenaGeometry';
import { EnemyArchetype } from './enemyAgent';
import {
  computeSnapshotComparison,
  createArenaQuickSnapshot,
  evaluateEnemyProximityThreat,
  shouldTriggerProximityCue,
} from './proximityAndSnapshot';

test('evaluateEnemyProximityThreat classifies distance tiers, stereo pan, and stagger dampening', () => {
  const player = { x: 0, y: 0 };

  // Distant enemy -> no threat
  const far = evaluateEnemyProximityThreat(player, 0.45, [
    {
      id: 1,
      position: { x: 9, y: 0 },
      radius: 0.44,
      archetype: EnemyArchetype.Grunt,
      isAlive: true,
      isStaggered: false,
    },
  ]);
  assert.equal(far.urgency, 'none');
  assert.equal(far.approachingCount, 0);

  // Mid-range enemy on the right -> caution + positive stereo pan
  const mid = evaluateEnemyProximityThreat(player, 0.45, [
    {
      id: 2,
      position: { x: 4.5, y: 0 },
      radius: 0.44,
      archetype: EnemyArchetype.Grunt,
      isAlive: true,
      isStaggered: false,
    },
  ]);
  assert.equal(mid.urgency, 'caution');
  assert.equal(mid.approachingCount, 1);
  assert.ok(mid.stereoPan > 0.5);
  assert.ok(mid.intervalSec > 0.7 && mid.intervalSec < 1.4);

  // Close enemy on the left -> critical + negative stereo pan + shorter interval
  const close = evaluateEnemyProximityThreat(player, 0.45, [
    {
      id: 3,
      position: { x: -2.2, y: 0 },
      radius: 0.44,
      archetype: EnemyArchetype.Grunt,
      isAlive: true,
      isStaggered: false,
    },
  ]);
  assert.equal(close.urgency, 'critical');
  assert.ok(close.stereoPan < -0.2);
  assert.ok(close.intervalSec < mid.intervalSec);

  // Staggered close enemy -> downgraded to caution with dampened intensity
  const staggered = evaluateEnemyProximityThreat(player, 0.45, [
    {
      id: 4,
      position: { x: -2.0, y: 0 },
      radius: 0.44,
      archetype: EnemyArchetype.Grunt,
      isAlive: true,
      isStaggered: true,
    },
  ]);
  assert.equal(staggered.urgency, 'caution');
  assert.ok(staggered.intensity < close.intensity);
});

test('shouldTriggerProximityCue respects cooldown, pause state, and enabled toggle', () => {
  const threat = evaluateEnemyProximityThreat({ x: 0, y: 0 }, 0.45, [
    {
      id: 1,
      position: { x: 2.0, y: 0 },
      radius: 0.44,
      archetype: EnemyArchetype.Grunt,
      isAlive: true,
      isStaggered: false,
    },
  ]);

  assert.equal(
    shouldTriggerProximityCue(threat, 2.0, 0.0, {
      enabled: true,
      sessionActive: true,
      enemiesPaused: false,
    }),
    true,
  );
  // Still inside cooldown window
  assert.equal(
    shouldTriggerProximityCue(threat, 2.1, 2.0, {
      enabled: true,
      sessionActive: true,
      enemiesPaused: false,
    }),
    false,
  );
  // Suppressed while enemies are paused
  assert.equal(
    shouldTriggerProximityCue(threat, 5.0, 0.0, {
      enabled: true,
      sessionActive: true,
      enemiesPaused: true,
    }),
    false,
  );
  // Suppressed when disabled
  assert.equal(
    shouldTriggerProximityCue(threat, 5.0, 0.0, {
      enabled: false,
      sessionActive: true,
      enemiesPaused: false,
    }),
    false,
  );
});

test('createArenaQuickSnapshot deep-clones arena state and computeSnapshotComparison calculates deltas', () => {
  const player = { x: 1, y: -3 };
  const enemyPos = { x: 2, y: 4 };
  const snap = createArenaQuickSnapshot({
    id: 1,
    roomNumber: 1,
    capturedAtMs: 1000,
    tableHalfW: 11,
    tableHalfH: 10,
    playerPosition: player,
    enemies: [
      {
        id: 10,
        archetype: EnemyArchetype.Grunt,
        position: enemyPos,
        hp: 3,
        maxHp: 3,
        isAlive: true,
      },
      {
        id: 11,
        archetype: EnemyArchetype.Grunt,
        position: { x: -3, y: 2 },
        hp: 0,
        maxHp: 3,
        isAlive: false,
      },
    ],
    bumperPositions: [{ x: 0, y: 0 }],
    slugType: SlugType.StandardLead,
    trajectoryPoints: [
      { x: 1, y: -3 },
      { x: 6, y: 2 },
      { x: 2, y: 4 },
    ],
    aimAngleDeg: 45,
    predictedBanks: 2,
    predictedDamage: 4,
  });

  // Mutating originals must not mutate snapshot
  player.x = 99;
  enemyPos.y = -99;
  assert.equal(snap.playerPosition.x, 1);
  assert.equal(snap.enemies.length, 1);
  assert.equal(snap.enemies[0].position.y, 4);

  // Idle comparison when not aiming
  const idleDelta = computeSnapshotComparison(snap, {
    isAiming: false,
    aimAngleDeg: null,
    predictedBanks: null,
    predictedDamage: null,
    trajectoryPoints: [],
    aliveEnemyCount: 1,
  });
  assert.equal(idleDelta.hasLiveAim, false);
  assert.equal(idleDelta.verdict, 'idle');

  // Better live aim angle
  const betterDelta = computeSnapshotComparison(snap, {
    isAiming: true,
    aimAngleDeg: 52.5,
    predictedBanks: 3,
    predictedDamage: 8,
    trajectoryPoints: [
      { x: 1, y: -3 },
      { x: 8, y: 1 },
    ],
    aliveEnemyCount: 1,
  });
  assert.equal(betterDelta.hasLiveAim, true);
  assert.equal(betterDelta.angleDeltaDeg, 7.5);
  assert.equal(betterDelta.bankDelta, 1);
  assert.equal(betterDelta.damageDelta, 4);
  assert.equal(betterDelta.verdict, 'better');

  // Worse live aim angle
  const worseDelta = computeSnapshotComparison(snap, {
    isAiming: true,
    aimAngleDeg: 30,
    predictedBanks: 1,
    predictedDamage: 2,
    trajectoryPoints: [
      { x: 1, y: -3 },
      { x: 5, y: 0 },
    ],
    aliveEnemyCount: 2,
  });
  assert.equal(worseDelta.angleDeltaDeg, -15);
  assert.equal(worseDelta.bankDelta, -1);
  assert.equal(worseDelta.damageDelta, -2);
  assert.equal(worseDelta.enemyCountDelta, 1);
  assert.equal(worseDelta.verdict, 'worse');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PhaseShiftDelayQueue,
  advanceTurnEvolution,
  applyDiffractionGrating,
  applyFocalEllipse,
  applyHeatSinkBounce,
  applyParabolaGravity,
  applyParasiteLeechJitter,
  applyReactiveWallHit,
  applyRefractionLens,
  applyRetroReflector,
  applyTangentSkim,
  applyVectorAveraging,
  checkChordLineShortcut,
  checkDraftingSlipstream,
  checkGoldenRatio,
  checkQuantumCollapse,
  computeCameraMicroDrift,
  computeGhostBlinkTarget,
  createArenaEvolutionState,
  createRiskRewardEconomyState,
  decodePuzzleSeed12,
  emitBatch2Callout,
  encodePuzzleSeed12,
  evaluateCalledPocket,
  evaluateEnemyCounterPlay,
  shouldTriggerShatterFrame,
  stepArenaEvolution,
} from './batch2Systems';
import { FEATURE_SWITCHBOARD_ITEMS } from './expansionConfig';
import { RicochetEventBus } from './ricochetEventBus';

test('Phase 6: Advanced Geometry, Optics & Trajectory Manipulation (Items 76–85)', () => {
  const refracted = applyRefractionLens({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, 2.0);
  assert.equal(refracted.refracted, true);
  assert.ok(Math.abs(refracted.dir.y - Math.sin((22.5 * Math.PI) / 180)) < 1e-4);

  const diff = applyDiffractionGrating({ x: 1, y: 0 }, 0.9, 45);
  assert.equal(diff.triggered, true);
  assert.equal(diff.splitDirs.length, 5);

  const retro = applyRetroReflector({ x: 0.6, y: 0.8 }, 10);
  assert.equal(retro.speed, 20);
  assert.equal(retro.callout, '180° REVERSAL!');

  const grav = applyParabolaGravity({ x: 10, y: 5 }, 0.5, 18);
  assert.equal(grav.y, -4);

  const queue = new PhaseShiftDelayQueue();
  const hold = queue.enqueue({ x: 1, y: 2 }, { x: 0, y: 1 }, 12, 1.5);
  assert.equal(queue.getPipCount(hold), 3);
  assert.equal(queue.tick(1.0).length, 0);
  assert.equal(queue.getPipCount(hold), 1);
  assert.equal(queue.tick(0.6).length, 1);

  const chord = checkChordLineShortcut(1.0, 1.15, { x: 0, y: 0 }, { x: 3, y: 4 });
  assert.equal(chord.triggered, true);
  assert.equal(chord.callout, 'SECANT SLASH!');

  const skim = applyTangentSkim({ x: 1, y: 0 }, { x: 0, y: 1 });
  assert.equal(skim.slingshotted, true);

  const phi = checkGoldenRatio(10, 16.18);
  assert.equal(phi.matched, true);
  assert.equal(phi.multiplier, 4);

  const ellipseDir = applyFocalEllipse({ x: 0, y: 5 }, { x: 4, y: 5 });
  assert.ok(Math.abs(ellipseDir.x - 1) < 1e-4);

  const fused = applyVectorAveraging({ x: 1, y: 0 }, { x: 0, y: 1 });
  assert.equal(fused.callout, 'VECTOR FUSION!');
  assert.ok(Math.abs(fused.fusedDir.x - Math.SQRT1_2) < 1e-4);
});

test('Phase 7: Enemy Counter-Play & Tactical Target Archetypes (Items 86–95)', () => {
  assert.equal(
    evaluateEnemyCounterPlay({
      archetype: 'angle_locked_armor',
      incomingDir: { x: 0, y: 1 },
      bankCount: 1,
      baseDamage: 10,
    }).blocked,
    true,
  );
  assert.equal(
    evaluateEnemyCounterPlay({
      archetype: 'angle_locked_armor',
      incomingDir: { x: 0, y: -1 },
      bankCount: 1,
      baseDamage: 10,
    }).callout,
    'SHIELD BYPASSED!',
  );

  assert.equal(
    evaluateEnemyCounterPlay({
      archetype: 'mimic_deflector',
      incomingDir: { x: 1, y: 0 },
      bankCount: 1,
      baseDamage: 10,
    }).blocked,
    true,
  );
  assert.equal(
    evaluateEnemyCounterPlay({
      archetype: 'mimic_deflector',
      incomingDir: { x: 1, y: 0 },
      bankCount: 2,
      baseDamage: 10,
    }).callout,
    'FLANK BANK!',
  );

  assert.equal(
    evaluateEnemyCounterPlay({
      archetype: 'tethered_twins',
      incomingDir: { x: 1, y: 0 },
      bankCount: 2,
      baseDamage: 10,
      twinPartnerHitPrevLeg: true,
    }).callout,
    'TWIN SEVER!',
  );

  assert.equal(
    evaluateEnemyCounterPlay({
      archetype: 'absorber_sponge',
      incomingDir: { x: 1, y: 0 },
      bankCount: 0,
      baseDamage: 10,
    }).spongeScaleDelta,
    0.25,
  );
  assert.equal(
    evaluateEnemyCounterPlay({
      archetype: 'absorber_sponge',
      incomingDir: { x: 1, y: 0 },
      bankCount: 3,
      baseDamage: 10,
    }).callout,
    'OVERPRESSURE!',
  );

  const ghostPos = computeGhostBlinkTarget({ x: 10, y: 20 }, 40);
  assert.equal(ghostPos.x, 50);

  const leechDir = applyParasiteLeechJitter({ x: 1, y: 0 }, 0.5);
  assert.ok(Math.abs(leechDir.y) > 0.1);
});

test('Phase 8: Dynamic Board Surfaces, Weather & Arena Evolution (Items 96–105)', () => {
  const cryo1 = applyReactiveWallHit('cryo_glass', 1, 12);
  assert.equal(cryo1.speedMultiplier, 1.05);
  assert.equal(cryo1.shattered, false);
  const cryo2 = applyReactiveWallHit('cryo_glass', 2, 12);
  assert.equal(cryo2.shattered, true);

  const magma = applyReactiveWallHit('magma_crust', 1, 12);
  assert.equal(magma.fireTrailSec, 3.0);

  assert.equal(applyReactiveWallHit('acoustic_gel', 1, 10).passThrough, false);
  assert.equal(applyReactiveWallHit('acoustic_gel', 1, 20).passThrough, true);

  let evo = createArenaEvolutionState();
  evo = stepArenaEvolution(evo, 1.0, { turntableEnabled: true, pendulumEnabled: true });
  assert.equal(evo.turntableAngleDeg, 15);
  assert.equal(evo.pendulumPhaseSec, 1.0);

  for (let i = 0; i < 5; i++) {
    evo = advanceTurnEvolution(evo, true);
  }
  assert.equal(evo.perimeterShrinkPx, 30);

  const quantum = checkQuantumCollapse(true, true, 25);
  assert.equal(quantum.collapsed, true);
  assert.equal(quantum.damage, 75);
});

test('Phase 9 & 10: Economy, Telemetry, Seed Share & Switchboard (Items 106–125)', () => {
  const econ = createRiskRewardEconomyState();
  const pocket = evaluateCalledPocket({ ...econ, calledWallId: 2, calledTargetId: 5 }, 2, 5, 100);
  assert.equal(pocket.hit, true);
  assert.equal(pocket.score, 300);

  assert.equal(applyHeatSinkBounce(50, 0), 75);
  assert.equal(applyHeatSinkBounce(50, 2), 0);

  const slip = checkDraftingSlipstream(45, 50);
  assert.equal(slip.active, true);
  assert.equal(slip.speedMultiplier, 1.3);

  const seed = encodePuzzleSeed12(6, 4, 3, true, 99);
  assert.equal(seed.length, 12);
  assert.match(seed, /^[0-9A-Z]{12}$/);
  const decoded = decodePuzzleSeed12(seed);
  assert.equal(decoded.valid, true);
  assert.equal(decoded.verifiedPossible, true);
  assert.equal(decoded.wallCount, 6);
  assert.equal(decoded.targetCount, 4);
  assert.equal(decoded.parBanks, 3);
  assert.equal(decodePuzzleSeed12('bad-seed!123').valid, false);

  // Wraparound drafting slipstream (358° vs 2° = 4° delta <= 10°)
  const wrapSlip = checkDraftingSlipstream(358, 2);
  assert.equal(wrapSlip.active, true);
  assert.equal(wrapSlip.speedMultiplier, 1.3);

  const drift = computeCameraMicroDrift({ x: 3, y: 4 }, 3);
  assert.ok(drift.zoomMultiplier > 1.05);

  assert.equal(shouldTriggerShatterFrame(true, true, 4).callout, 'GEOMETRIC OVERKILL!');

  const bus = new RicochetEventBus();
  let announced = '';
  bus.on('onAnnouncer', (ev) => {
    announced = ev.title;
  });
  emitBatch2Callout(bus, 'CALLED SHOT! ×3', 'Pocket cleared', { x: 0, y: 0 });
  assert.equal(announced, 'CALLED SHOT! ×3');

  // Verify all 50 Batch 2 items (Phases 6–10) are registered in FEATURE_SWITCHBOARD_ITEMS
  const batch2Count = FEATURE_SWITCHBOARD_ITEMS.filter((i) => i.phase >= 6 && i.phase <= 10).length;
  assert.equal(batch2Count, 50);
});

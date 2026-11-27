import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampPingPosition,
  computePingOpacity,
  evaluateChainCallout,
  resolveShotTargetPosition,
  shouldDismissPing,
} from './tacticalFeatures';
import { ShotResult } from './shotSimulator';

function makeResult(overrides: Partial<ShotResult> = {}): ShotResult {
  return {
    pathPoints: [
      { x: 0, y: -5 },
      { x: 5, y: 0 },
      { x: 0, y: 5 },
    ],
    bankCount: 0,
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

test('clampPingPosition keeps pings inside playable board bounds', () => {
  const clamped = clampPingPosition({ x: 14, y: -15 }, 10, 11, 0.5);
  assert.deepEqual(clamped, { x: 9.5, y: -10.5 });

  const inside = clampPingPosition({ x: -2.5, y: 3.25 }, 10, 11, 0.5);
  assert.deepEqual(inside, { x: -2.5, y: 3.25 });
});

test('shouldDismissPing toggles off when right-clicking near active marker', () => {
  assert.equal(shouldDismissPing(null, { x: 1, y: 1 }), false);
  assert.equal(shouldDismissPing({ x: 2, y: 2 }, { x: 2.4, y: 2.3 }, 0.85), true);
  assert.equal(shouldDismissPing({ x: 2, y: 2 }, { x: 4, y: 2 }, 0.85), false);
});

test('computePingOpacity holds full opacity then fades smoothly to zero', () => {
  assert.equal(computePingOpacity(0, 12, 2.5), 1);
  assert.equal(computePingOpacity(9.5, 12, 2.5), 1);
  assert.ok(Math.abs(computePingOpacity(10.75, 12, 2.5) - 0.5) < 1e-6);
  assert.equal(computePingOpacity(12, 12, 2.5), 0);
  assert.equal(computePingOpacity(15, 12, 2.5), 0);
});

test('evaluateChainCallout returns null below 2 banks and formats 2/3/4/5+ banks', () => {
  assert.equal(evaluateChainCallout(makeResult({ bankCount: 0 })), null);
  assert.equal(evaluateChainCallout(makeResult({ bankCount: 1 })), null);

  const dbl = evaluateChainCallout(makeResult({ bankCount: 2 }));
  if (!dbl) throw new Error('Expected Double Bank callout');
  assert.equal(dbl.title, 'Double Bank');
  assert.equal(dbl.subtitle, 'Multiplier x2');
  assert.equal(dbl.tier, 'double');

  const trp = evaluateChainCallout(makeResult({ bankCount: 3 }));
  if (!trp) throw new Error('Expected Triple Bank callout');
  assert.equal(trp.title, 'Triple Bank');
  assert.equal(trp.subtitle, 'Multiplier x3');
  assert.equal(trp.tier, 'triple');

  const quad = evaluateChainCallout(makeResult({ bankCount: 4 }));
  if (!quad) throw new Error('Expected Quad Bank callout');
  assert.equal(quad.title, 'Quad Bank');
  assert.equal(quad.subtitle, 'Multiplier x4');
  assert.equal(quad.tier, 'quad');

  const mega = evaluateChainCallout(makeResult({ bankCount: 6 }));
  if (!mega) throw new Error('Expected Mega Bank callout');
  assert.equal(mega.title, 'Mega Bank');
  assert.equal(mega.subtitle, 'Multiplier x6');
  assert.equal(mega.tier, 'mega');
});

test('resolveShotTargetPosition prioritizes enemy hit over switch and path end', () => {
  const hitPos = { x: 3, y: 4 };
  const switchPos = { x: -4, y: 2 };

  const withHit = makeResult({
    bankCount: 3,
    hits: [
      {
        enemyId: 1,
        damage: 9,
        wasBlockedByShield: false,
        position: hitPos,
        killed: true,
      },
    ],
    switchTriggers: [
      { switchId: 1, position: switchPos, activated: true, requiredBanks: 1 },
    ],
  });
  assert.deepEqual(resolveShotTargetPosition(withHit), hitPos);

  const withSwitchOnly = makeResult({
    bankCount: 2,
    switchTriggers: [
      { switchId: 1, position: switchPos, activated: true, requiredBanks: 1 },
    ],
  });
  assert.deepEqual(resolveShotTargetPosition(withSwitchOnly), switchPos);

  const pathOnly = makeResult({ bankCount: 2 });
  assert.deepEqual(resolveShotTargetPosition(pathOnly), { x: 0, y: 5 });
});

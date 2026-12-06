import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDetailLodWeight,
  computeMultiScaleFocusDepth,
  evaluateBackdropClothHeight,
} from './clothDetailMath';

test('computeMultiScaleFocusDepth tracks close camera distance without clamping too far away', () => {
  const macroFocus = computeMultiScaleFocusDepth(2.35, 0.25);
  const closeFocus = computeMultiScaleFocusDepth(0.55, 0.25);
  const extremeFocus = computeMultiScaleFocusDepth(0.32, 0.25);

  assert.ok(Math.abs(macroFocus - 2.1) < 0.01);
  assert.ok(Math.abs(closeFocus - 0.3) < 0.01);
  assert.ok(extremeFocus >= 0.18 && extremeFocus < 0.35);
});

test('computeDetailLodWeight increases smoothly as camera zooms into threads', () => {
  const farWeight = computeDetailLodWeight(2.35);
  const midWeight = computeDetailLodWeight(1.4);
  const closeWeight = computeDetailLodWeight(0.45);

  assert.equal(farWeight, 0);
  assert.ok(midWeight > 0.3 && midWeight < 0.7);
  assert.equal(closeWeight, 1);
});

test('evaluateBackdropClothHeight produces smooth bounded asymmetric cloth fold elevations', () => {
  let minH = Infinity;
  let maxH = -Infinity;

  for (let x = -2.5; x <= 2.5; x += 0.5) {
    for (let y = -1.5; y <= 1.5; y += 0.5) {
      const h = evaluateBackdropClothHeight(x, y, 4.2, 0.35);
      assert.ok(Number.isFinite(h));
      if (h < minH) minH = h;
      if (h > maxH) maxH = h;
    }
  }

  assert.ok(minH >= -0.6 && maxH <= 0.6);
  assert.ok(maxH - minH > 0.35, 'cloth folds should establish visible depth');
});

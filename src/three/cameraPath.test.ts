import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampProgress,
  evaluateCameraTrajectory,
  getStageFromProgress,
  STAGE_PRESETS,
} from './cameraPath';

test('clampProgress bounds inputs between 0 and 1', () => {
  assert.equal(clampProgress(-0.5), 0);
  assert.equal(clampProgress(1.8), 1);
  assert.equal(clampProgress(Number.NaN), 0);
  assert.equal(clampProgress(0.42), 0.42);
});

test('getStageFromProgress resolves microscopic, transit, and studio stages', () => {
  assert.equal(getStageFromProgress(0), 'microscopic');
  assert.equal(getStageFromProgress(0.32), 'microscopic');
  assert.equal(getStageFromProgress(0.48), 'transit');
  assert.equal(getStageFromProgress(0.75), 'studio');
  assert.equal(getStageFromProgress(1), 'studio');
});

test('evaluateCameraTrajectory transitions smoothly from macro textile to studio reveal', () => {
  const start = evaluateCameraTrajectory(0);
  const mid = evaluateCameraTrajectory(0.48);
  const end = evaluateCameraTrajectory(1);

  assert.ok(start.position.z > mid.position.z);
  assert.ok(mid.position.z > end.position.z);
  assert.ok(end.studioLightIntensity > start.studioLightIntensity);
  assert.ok(start.macroVignetteOpacity > end.macroVignetteOpacity);
  assert.equal(end.threadExpansion, 1);
});

test('stage presets align with their corresponding stage boundaries', () => {
  for (const preset of STAGE_PRESETS) {
    assert.equal(getStageFromProgress(preset.progress), preset.id);
  }
});

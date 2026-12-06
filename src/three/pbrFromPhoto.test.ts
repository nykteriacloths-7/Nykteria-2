import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMicroDetailBuffersFromLuma,
  buildPbrBuffersFromHeightField,
  makeSeamlessField,
} from './pbrFromPhoto';

test('makeSeamlessField produces matching periodic boundary values', () => {
  const size = 32;
  const src = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Non-periodic gradient ramp
      src[y * size + x] = (x + y) / (2 * size);
    }
  }

  const seamless = makeSeamlessField(src, size, 0.15);
  // Left boundary blends to shifted pixel (size/2), right boundary blends to shifted ((size-1+size/2)%size)
  // Center remains untouched
  const mid = 16;
  assert.ok(Math.abs(seamless[mid * size + mid] - src[mid * size + mid]) < 1e-6);
  // Opposite edges stay close in value instead of jumping sharply from 0 to 1
  const edgeDiff = Math.abs(seamless[mid * size + 0] - seamless[mid * size + (size - 1)]);
  assert.ok(edgeDiff < 0.08, `Expected smooth wrap, got diff ${edgeDiff}`);
});

test('buildPbrBuffersFromHeightField enforces matte cotton roughness and bounded albedo', () => {
  const size = 16;
  const field = new Float32Array(size * size);
  for (let i = 0; i < field.length; i++) {
    field[i] = (i % size) / size;
  }

  const pbr = buildPbrBuffersFromHeightField(field, size);
  assert.equal(pbr.albedoData.length, size * size * 4);

  for (let i = 0; i < size * size; i++) {
    const p4 = i * 4;
    // Matte obsidian cotton albedo stays deep [5..55]
    assert.ok(pbr.albedoData[p4] >= 5 && pbr.albedoData[p4] <= 55);
    // Cotton roughness stays in matte [194..248] range (~0.76..0.97)
    assert.ok(pbr.roughnessData[p4] >= 194 && pbr.roughnessData[p4] <= 248);
    // Tangent normal Z component points outward (> 127)
    assert.ok(pbr.normalData[p4 + 2] > 127);
  }
});

test('buildMicroDetailBuffersFromLuma outputs calibrated matte fibril modulation and outward normals', () => {
  const size = 16;
  const field = new Float32Array(size * size);
  for (let i = 0; i < field.length; i++) {
    field[i] = Math.abs(Math.sin(i * 0.37));
  }

  const micro = buildMicroDetailBuffersFromLuma(field, size);
  assert.equal(micro.detailNormalData.length, size * size * 4);
  assert.equal(micro.detailPackData.length, size * size * 4);

  for (let i = 0; i < size * size; i++) {
    const p4 = i * 4;
    assert.ok(micro.detailPackData[p4] >= 85 && micro.detailPackData[p4] <= 245);
    assert.ok(micro.detailPackData[p4 + 1] >= 196 && micro.detailPackData[p4 + 1] <= 248);
    assert.ok(micro.detailNormalData[p4 + 2] > 127);
  }
});


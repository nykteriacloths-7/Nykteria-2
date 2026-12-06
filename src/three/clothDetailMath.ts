export function computeMultiScaleFocusDepth(
  cameraZ: number,
  clothCenterZ = 0.25,
): number {
  if (!Number.isFinite(cameraZ)) return 1.8;
  // Track actual viewing distance to the primary textile plane so close-up threads stay sharp
  const dist = Math.abs(cameraZ - clothCenterZ);
  return Math.min(2.6, Math.max(0.18, dist));
}

export function computeDetailLodWeight(
  viewDepth: number,
  nearDist = 0.45,
  farDist = 2.35,
): number {
  if (!Number.isFinite(viewDepth)) return 0.2;
  const span = Math.max(0.001, farDist - nearDist);
  const t = Math.min(1, Math.max(0, (farDist - viewDepth) / span));
  return t * t * (3 - 2 * t);
}

/**
 * Multi-harmonic traveling diagonal cloth fold evaluation matching the GLSL
 * backdrop vertex shader. Bounded amplitude, non-radial catenary drapery waves.
 */
export function evaluateBackdropClothHeight(
  x: number,
  y: number,
  timeSec: number,
  scrollNorm = 0,
): number {
  const px = x;
  const py = y + scrollNorm * 0.48;

  const primaryBillow = Math.sin(px * 1.42 + py * 1.05 + timeSec * 0.22) * 0.22;
  const crossDrape = Math.cos(px * 0.92 - py * 1.85 - timeSec * 0.17) * 0.155;
  const biasCrease =
    Math.sin(px * 2.35 - py * 0.85 + timeSec * 0.27 + 0.9) * 0.062;
  const subtleSlack =
    Math.sin(px * 0.55 + py * 0.45 - timeSec * 0.11) * 0.085;

  const anchorTaper =
    0.58 + 0.42 * (0.5 + 0.5 * Math.tanh(-y * 0.65 + 0.2));

  return (primaryBillow + crossDrape + biasCrease + subtleSlack) * anchorTaper;
}

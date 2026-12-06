export type FabricSceneStage = 'microscopic' | 'transit' | 'studio';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface CameraKeyframe {
  progress: number;
  stage: FabricSceneStage;
  position: Vec3Tuple;
  target: Vec3Tuple;
  fov: number;
  fogDensity: number;
  studioLightIntensity: number;
  threadExpansion: number;
  macroFocusZ: number;
  macroVignetteOpacity: number;
}

export interface StagePreset {
  id: FabricSceneStage;
  index: string;
  label: string;
  summary: string;
  progress: number;
}

export const STAGE_PRESETS: readonly StagePreset[] = [
  {
    id: 'microscopic',
    index: '01',
    label: 'Macro Cotton Weave',
    summary: 'Extreme macro view across heavyweight black combed cotton yarns.',
    progress: 0.06,
  },
  {
    id: 'transit',
    index: '02',
    label: 'Through the Fibers',
    summary: 'Passing through interlocking cotton loops and loose surface fibers.',
    progress: 0.48,
  },
  {
    id: 'studio',
    index: '03',
    label: 'Studio Reveal',
    summary: 'Emerging into the dark studio revealing the NYKTERIA garment.',
    progress: 0.96,
  },
] as const;

const KEYFRAMES: readonly CameraKeyframe[] = [
  {
    progress: 0.0,
    stage: 'microscopic',
    position: { x: -0.16, y: 0.46, z: 2.32 },
    target: { x: 0.0, y: 0.02, z: -0.2 },
    fov: 31,
    fogDensity: 0.034,
    studioLightIntensity: 0.35,
    threadExpansion: 0.0,
    macroFocusZ: -0.2,
    macroVignetteOpacity: 0.84,
  },
  {
    progress: 0.3,
    stage: 'microscopic',
    position: { x: 0.02, y: 0.16, z: 0.72 },
    target: { x: 0.0, y: 0.04, z: -0.85 },
    fov: 33,
    fogDensity: 0.042,
    studioLightIntensity: 0.54,
    threadExpansion: 0.04,
    macroFocusZ: -0.28,
    macroVignetteOpacity: 0.7,
  },
  {
    progress: 0.68,
    stage: 'transit',
    position: { x: 0.04, y: 0.44, z: -0.58 },
    target: { x: 0.0, y: 0.96, z: -6.0 },
    fov: 38,
    fogDensity: 0.036,
    studioLightIntensity: 0.96,
    threadExpansion: 0.92,
    macroFocusZ: -2.4,
    macroVignetteOpacity: 0.42,
  },
  {
    progress: 1.0,
    stage: 'studio',
    position: { x: 0.14, y: 1.24, z: -1.68 },
    target: { x: 0.0, y: 1.12, z: -6.0 },
    fov: 38,
    fogDensity: 0.018,
    studioLightIntensity: 1.32,
    threadExpansion: 1.0,
    macroFocusZ: -6.0,
    macroVignetteOpacity: 0.22,
  },
];

export function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function cubicHermiteScalar(
  p0: number,
  p1: number,
  p2: number,
  p3: number,
  t: number,
  t0: number,
  t1: number,
  t2: number,
  t3: number,
): number {
  const span = Math.max(0.0001, t2 - t1);
  // Centripetal-style finite-difference slopes keep transitions C1-continuous without velocity dead-spots
  const m1 = ((p2 - p0) / Math.max(0.0001, t2 - t0)) * span;
  const m2 = ((p3 - p1) / Math.max(0.0001, t3 - t1)) * span;
  const tSq = t * t;
  const tCu = tSq * t;
  const h00 = 2 * tCu - 3 * tSq + 1;
  const h10 = tCu - 2 * tSq + t;
  const h01 = -2 * tCu + 3 * tSq;
  const h11 = tCu - tSq;
  return h00 * p1 + h10 * m1 + h01 * p2 + h11 * m2;
}

function lerpScalar(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function getStageFromProgress(rawProgress: number): FabricSceneStage {
  const p = clampProgress(rawProgress);
  if (p < 0.36) return 'microscopic';
  if (p < 0.7) return 'transit';
  return 'studio';
}

export function evaluateCameraTrajectory(rawProgress: number): CameraKeyframe {
  const p = clampProgress(rawProgress);

  let segIdx = 0;
  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    if (p >= KEYFRAMES[i].progress && p <= KEYFRAMES[i + 1].progress) {
      segIdx = i;
      break;
    }
  }

  const k0 = KEYFRAMES[Math.max(0, segIdx - 1)];
  const k1 = KEYFRAMES[segIdx];
  const k2 = KEYFRAMES[segIdx + 1];
  const k3 = KEYFRAMES[Math.min(KEYFRAMES.length - 1, segIdx + 2)];

  const span = Math.max(0.0001, k2.progress - k1.progress);
  const localT = Math.min(1, Math.max(0, (p - k1.progress) / span));

  // Soft Hermite interpolation on spatial coordinates avoids intermediate velocity stalls
  const spline = (sel: (k: CameraKeyframe) => number): number =>
    cubicHermiteScalar(
      sel(k0),
      sel(k1),
      sel(k2),
      sel(k3),
      localT,
      k0.progress,
      k1.progress,
      k2.progress,
      k3.progress,
    );

  const smoothLocal = localT * localT * (3 - 2 * localT);
  const clampedExpansion = Math.min(
    1,
    Math.max(0, lerpScalar(k1.threadExpansion, k2.threadExpansion, smoothLocal)),
  );

  return {
    progress: p,
    stage: getStageFromProgress(p),
    position: {
      x: spline((k) => k.position.x),
      y: spline((k) => k.position.y),
      z: spline((k) => k.position.z),
    },
    target: {
      x: spline((k) => k.target.x),
      y: spline((k) => k.target.y),
      z: spline((k) => k.target.z),
    },
    fov: lerpScalar(k1.fov, k2.fov, localT),
    fogDensity: lerpScalar(k1.fogDensity, k2.fogDensity, localT),
    studioLightIntensity: lerpScalar(
      k1.studioLightIntensity,
      k2.studioLightIntensity,
      localT,
    ),
    threadExpansion: p >= 0.999 ? 1 : clampedExpansion,
    macroFocusZ: lerpScalar(k1.macroFocusZ, k2.macroFocusZ, localT),
    macroVignetteOpacity: lerpScalar(
      k1.macroVignetteOpacity,
      k2.macroVignetteOpacity,
      localT,
    ),
  };
}

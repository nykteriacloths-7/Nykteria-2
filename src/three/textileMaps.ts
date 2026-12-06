import * as THREE from 'three';
import {
  buildMicroDetailBuffersFromLuma,
  buildPbrBuffersFromHeightField,
  makeSeamlessField,
} from './pbrFromPhoto';

export type TextileConstruction = 'knit' | 'twill';

export interface MacroTextilePBRMaps {
  albedoMap: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  aoMap: THREE.DataTexture;
  displacementMap: THREE.DataTexture;
  detailNormalMap: THREE.DataTexture;
  detailPackMap: THREE.DataTexture;
  dispose: () => void;
}

export interface BackdropClothPBRMaps {
  albedoMap: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  dispose: () => void;
}

// Fast deterministic value noise for organic cotton yarn irregularities
function hash2(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number): number {
  return (
    valueNoise(x, y) * 0.55 +
    valueNoise(x * 2.13, y * 2.13) * 0.3 +
    valueNoise(x * 4.41, y * 4.41) * 0.15
  );
}

// Smooth minimum / elevation helper for organic yarn crossings
function smoothYarnCross(
  distToCenterline: number,
  radius: number,
  depthBias: number,
  twistPhase: number,
  grainNoise: number,
): number {
  if (distToCenterline >= radius) {
    // Subtle cotton fuzz halo right around yarn boundary
    const halo = Math.max(0, 1 - (distToCenterline - radius) / (radius * 0.42));
    return halo * halo * 0.09 * grainNoise;
  }
  const norm = distToCenterline / radius;
  const arch = Math.sqrt(Math.max(0, 1 - norm * norm));
  const strandTwist =
    Math.sin(twistPhase) * 0.08 + Math.sin(twistPhase * 2.1 + 0.7) * 0.04;
  return arch * depthBias * (0.86 + strandTwist);
}

function sampleKnitHeight(u: number, v: number): {
  height: number;
  ao: number;
  grain: number;
  crown: number;
} {
  // 4x4 interlocking single-jersey / interlock knit cells per seamless tile
  const cols = 4;
  const rows = 4;
  const gx = u * cols;
  const gy = v * rows;

  const cellX = gx - Math.floor(gx); // [0, 1)
  const cellY = gy - Math.floor(gy); // [0, 1)

  // Organic cotton slub & micro-fiber texture
  const slub = (fbm(u * 18, v * 18) - 0.5) * 0.055;
  const fiberFibril = fbm(u * 64, v * 64);
  const fineGrain = valueNoise(u * 150, v * 150);

  let maxH = 0;
  let maxCrown = 0;

  // Evaluate current row and vertical neighbors (-1, 0, +1) so loops truly arch over/under one another
  for (let rowOffset = -1; rowOffset <= 1; rowOffset++) {
    const localY = cellY - rowOffset; // spans roughly [-1, 2]
    if (localY < -0.35 || localY > 1.35) continue;

    // Normalized position along the teardrop knit loop height [-0.28..1.25]
    // Top crown sits around localY = 1.02, bottom neck pinches inward near localY = 0.0
    const yNorm = Math.min(1.15, Math.max(-0.25, localY));

    // Smooth cosine S-curve for knit leg centerline: pinches inward at neck, swells cleanly toward upper head
    const sCurve = 0.5 - 0.5 * Math.cos(Math.min(1, Math.max(0, yNorm)) * Math.PI);
    const halfSpan = 0.145 + 0.145 * sCurve + slub * 0.18;

    const leftX = 0.5 - halfSpan;
    const rightX = 0.5 + halfSpan;
    const radius = 0.145 + slub * 0.2;

    // 3D depth modulation: legs rise cleanly toward the upper head arch and tuck beneath at the neck
    const zDepth = 0.56 + 0.44 * sCurve;

    // Left and right leg distances (only valid up to top arch join)
    if (localY >= -0.22 && localY <= 0.96) {
      const dLeft = Math.abs(cellX - leftX);
      const dRight = Math.abs(cellX - rightX);

      const twistL = (localY * 18 + (cellX - leftX) * 26 + fiberFibril * 1.4) * Math.PI;
      const twistR = (localY * 18 - (cellX - rightX) * 26 + fiberFibril * 1.4) * Math.PI;

      const hLeft = smoothYarnCross(dLeft, radius, zDepth, twistL, fineGrain);
      const hRight = smoothYarnCross(dRight, radius, zDepth, twistR, fineGrain);
      const hLegs = Math.max(hLeft, hRight);
      if (hLegs > maxH) maxH = hLegs;
      if (hLegs * zDepth > maxCrown) maxCrown = hLegs;
    }

    // Rounded upper head arch bridging leftX -> rightX smoothly above localY ~ 0.95
    const archCenterY = 0.94;
    const archRx = 0.29 + slub * 0.18;
    const archRy = 0.24;
    const dxA = (cellX - 0.5) / archRx;
    const dyA = (localY - archCenterY) / archRy;
    const rEllipse = Math.sqrt(dxA * dxA + dyA * dyA);
    if (localY >= archCenterY - 0.04) {
      const dArch = Math.abs(rEllipse - 1.0) * 0.25;
      const twistA = (Math.atan2(dyA, dxA) * 7.0 + rEllipse * 8.0 + fiberFibril) * Math.PI;
      const hArch = smoothYarnCross(dArch, radius * 0.96, 0.98, twistA, fineGrain);
      if (hArch > maxH) maxH = hArch;
      if (hArch > maxCrown) maxCrown = hArch;
    }

    // Lower sinker under-loop connecting adjacent wales behind the neck (centered at x = 0 / 1)
    for (let side = 0; side <= 1; side++) {
      const sinkerCenterX = side;
      const sinkerCenterY = 0.14;
      const dxS = (cellX - sinkerCenterX) / 0.24;
      const dyS = (localY - sinkerCenterY) / 0.19;
      const rS = Math.sqrt(dxS * dxS + dyS * dyS);
      if (localY <= sinkerCenterY + 0.04) {
        const dSinker = Math.abs(rS - 1.0) * 0.21;
        const twistS = (Math.atan2(dyS, dxS) * 6.5 + fiberFibril) * Math.PI;
        // Tuck behind the primary legs (depthBias = 0.62)
        const hSinker = smoothYarnCross(dSinker, radius * 0.9, 0.62, twistS, fineGrain);
        if (hSinker > maxH) maxH = hSinker;
      }
    }
  }

  // Soft cotton surface micro-texture
  const height = Math.min(1, Math.max(0, maxH + (fineGrain - 0.5) * 0.045));
  const ao = Math.min(1, 0.16 + height * 0.86);

  return {
    height,
    ao,
    grain: fineGrain * 0.6 + fiberFibril * 0.4,
    crown: Math.min(1, maxCrown),
  };
}

function sampleTwillHeight(u: number, v: number): {
  height: number;
  ao: number;
  grain: number;
  crown: number;
} {
  // 8x8 2/2 diagonal cotton twill weave with curved over/under transitions
  const threads = 8;
  const gx = u * threads;
  const gy = v * threads;

  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix - 0.5;
  const fy = gy - iy - 0.5;

  const slub = (fbm(u * 24, v * 24) - 0.5) * 0.055;
  const fiberFibril = fbm(u * 68, v * 68);
  const fineGrain = valueNoise(u * 155, v * 155);
  const radius = 0.41 + slub * 0.22;

  const diag = (ix + iy) % 4;
  const warpOver = diag < 2;

  // Smooth periodic undulation along the float direction
  const warpWave = 0.78 + 0.22 * Math.sin(((ix + gy) * Math.PI) / 2);
  const weftWave = 0.78 + 0.22 * Math.sin(((iy + gx) * Math.PI) / 2);

  const warpDepth = warpOver ? Math.max(0.84, warpWave) : Math.min(0.62, warpWave * 0.72);
  const weftDepth = warpOver ? Math.min(0.62, weftWave * 0.72) : Math.max(0.84, weftWave);

  const warpPly = (gy * 12 + fx * 18 + fiberFibril) * Math.PI;
  const weftPly = (gx * 12 + fy * 18 + fiberFibril) * Math.PI;

  const warpProfile = smoothYarnCross(Math.abs(fx), radius, warpDepth, warpPly, fineGrain);
  const weftProfile = smoothYarnCross(Math.abs(fy), radius, weftDepth, weftPly, fineGrain);

  const height = Math.min(1, Math.max(warpProfile, weftProfile) + (fineGrain - 0.5) * 0.04);
  const ao = Math.min(1, 0.18 + height * 0.84);

  return {
    height,
    ao,
    grain: fineGrain * 0.6 + fiberFibril * 0.4,
    crown: height,
  };
}


export const MACRO_PLATE_URLS: Record<TextileConstruction, string> = {
  knit: '/src/assets/images/macro_cotton_knit_plate_1796536606520.jpg',
  twill: '/src/assets/images/macro_cotton_twill_plate_1796536606747.jpg',
};

export const MICRO_DETAIL_PLATE_URL =
  '/src/assets/images/micro_cotton_yarn_detail_1796537679547.jpg';

export function createMacroTextileMaps(
  construction: TextileConstruction,
  resolution = 512,
  maxAnisotropy = 4,
): MacroTextilePBRMaps {
  const size = resolution;
  const total = size * size;

  const heightField = new Float32Array(total);
  const albedoData = new Uint8Array(total * 4);
  const normalData = new Uint8Array(total * 4);
  const roughData = new Uint8Array(total * 4);
  const aoData = new Uint8Array(total * 4);
  const dispData = new Uint8Array(total * 4);

  const sampler =
    construction === 'knit' ? sampleKnitHeight : sampleTwillHeight;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const s = sampler(u, v);

      heightField[idx] = s.height;

      const dyeVar = (fbm(u * 10, v * 10) - 0.5) * 6;
      const baseShade =
        7 + s.crown * 18 + s.grain * 7 + s.ao * 4 + dyeVar;
      const clampedShade = Math.max(4, Math.min(44, Math.round(baseShade)));

      const p4 = idx * 4;
      albedoData[p4] = clampedShade;
      albedoData[p4 + 1] = clampedShade;
      albedoData[p4 + 2] = Math.min(48, clampedShade + 2);
      albedoData[p4 + 3] = 255;

      const roughVal = Math.round(
        Math.max(194, Math.min(248, 244 - s.crown * 42 - s.grain * 10)),
      );
      roughData[p4] = roughVal;
      roughData[p4 + 1] = roughVal;
      roughData[p4 + 2] = roughVal;
      roughData[p4 + 3] = 255;

      const aoVal = Math.round(Math.max(35, Math.min(255, s.ao * 255)));
      aoData[p4] = aoVal;
      aoData[p4 + 1] = aoVal;
      aoData[p4 + 2] = aoVal;
      aoData[p4 + 3] = 255;

      const dispVal = Math.round(Math.max(0, Math.min(255, s.height * 255)));
      dispData[p4] = dispVal;
      dispData[p4 + 1] = dispVal;
      dispData[p4 + 2] = dispVal;
      dispData[p4 + 3] = 255;
    }
  }

  const strength = 2.5;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const hL = heightField[y * size + xm];
      const hR = heightField[y * size + xp];
      const hD = heightField[ym * size + x];
      const hU = heightField[yp * size + x];

      const dx = (hR - hL) * strength;
      const dy = (hU - hD) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const p4 = (y * size + x) * 4;
      normalData[p4] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      normalData[p4 + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      normalData[p4 + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      normalData[p4 + 3] = 255;
    }
  }

  // Procedural spun micro-filament field for frame-1 multi-scale detail
  const microSize = Math.min(256, size);
  const microLuma = new Float32Array(microSize * microSize);
  for (let y = 0; y < microSize; y++) {
    const v = y / microSize;
    for (let x = 0; x < microSize; x++) {
      const u = x / microSize;
      const ply = Math.sin((u * 14 + Math.sin(v * 6.283) * 0.4) * Math.PI * 2);
      const fibril = fbm(u * 46, v * 18);
      microLuma[y * microSize + x] = 0.5 + 0.28 * ply + (fibril - 0.5) * 0.44;
    }
  }
  const microBuffers = buildMicroDetailBuffersFromLuma(microLuma, microSize);

  return packagePbrTextures(
    size,
    { size, albedoData, normalData, roughnessData: roughData, aoData, dispData },
    microBuffers,
    3,
    maxAnisotropy,
  );
}

function configureLinearOrSrgbTex(
  data: Uint8Array,
  size: number,
  colorSpace: THREE.ColorSpace,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = colorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function packagePbrTextures(
  size: number,
  buffers: ReturnType<typeof buildPbrBuffersFromHeightField>,
  microBuffers: ReturnType<typeof buildMicroDetailBuffersFromLuma>,
  repeat: number,
  maxAnisotropy: number,
): MacroTextilePBRMaps {
  const albedoMap = configureLinearOrSrgbTex(
    buffers.albedoData,
    size,
    THREE.SRGBColorSpace,
    repeat,
    repeat,
    maxAnisotropy,
  );
  const normalMap = configureLinearOrSrgbTex(
    buffers.normalData,
    size,
    THREE.NoColorSpace,
    repeat,
    repeat,
    maxAnisotropy,
  );
  const roughnessMap = configureLinearOrSrgbTex(
    buffers.roughnessData,
    size,
    THREE.NoColorSpace,
    repeat,
    repeat,
    maxAnisotropy,
  );
  const aoMap = configureLinearOrSrgbTex(
    buffers.aoData,
    size,
    THREE.NoColorSpace,
    repeat,
    repeat,
    maxAnisotropy,
  );
  const displacementMap = configureLinearOrSrgbTex(
    buffers.dispData,
    size,
    THREE.NoColorSpace,
    repeat,
    repeat,
    maxAnisotropy,
  );

  const detailNormalMap = configureLinearOrSrgbTex(
    microBuffers.detailNormalData,
    microBuffers.size,
    THREE.NoColorSpace,
    1,
    1,
    maxAnisotropy,
  );
  const detailPackMap = configureLinearOrSrgbTex(
    microBuffers.detailPackData,
    microBuffers.size,
    THREE.NoColorSpace,
    1,
    1,
    maxAnisotropy,
  );

  return {
    albedoMap,
    normalMap,
    roughnessMap,
    aoMap,
    displacementMap,
    detailNormalMap,
    detailPackMap,
    dispose: () => {
      albedoMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      aoMap.dispose();
      displacementMap.dispose();
      detailNormalMap.dispose();
      detailPackMap.dispose();
    },
  };
}

function loadImageElement(url: string): Promise<HTMLImageElement | null> {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.referrerPolicy = 'no-referrer';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

function extractNormalizedLuma(img: HTMLImageElement, size: number): Float32Array | null {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0, size, size);
  const imgData = ctx.getImageData(0, 0, size, size).data;
  const rawLuma = new Float32Array(size * size);

  for (let i = 0; i < size * size; i++) {
    const p4 = i * 4;
    rawLuma[i] =
      (imgData[p4] * 0.299 +
        imgData[p4 + 1] * 0.587 +
        imgData[p4 + 2] * 0.114) /
      255;
  }
  return rawLuma;
}

/**
 * Loads both the extreme-macro construction plate and the 200x spun cotton
 * micro-filament plate, deriving seamless dual-scale PBR maps with full mipmaps
 * and anisotropic filtering for 8K-class close-up textile clarity.
 */
export async function loadPhotographicTextileMaps(
  construction: TextileConstruction,
  resolution = 1024,
  maxAnisotropy = 4,
): Promise<MacroTextilePBRMaps | null> {
  if (typeof document === 'undefined') return null;

  const [macroImg, microImg] = await Promise.all([
    loadImageElement(MACRO_PLATE_URLS[construction]),
    loadImageElement(MICRO_DETAIL_PLATE_URL),
  ]);

  if (!macroImg) return null;

  const macroLuma = extractNormalizedLuma(macroImg, resolution);
  if (!macroLuma) return null;

  const microRes = resolution;
  const microLuma =
    (microImg ? extractNormalizedLuma(microImg, microRes) : null) ?? macroLuma;

  const buffers = buildPbrBuffersFromHeightField(macroLuma, resolution);
  const microBuffers = buildMicroDetailBuffersFromLuma(microLuma, microRes);

  return packagePbrTextures(
    resolution,
    buffers,
    microBuffers,
    3,
    maxAnisotropy,
  );
}

/**
 * Instant lightweight twill PBR fallback for the website-wide draped fabric backdrop.
 */
export function createBackdropFallbackClothPBR(
  size = 128,
): BackdropClothPBRMaps {
  const total = size * size;
  const luma = new Float32Array(total);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const diag = Math.sin(((x + y) / size) * Math.PI * 16);
      const warp = Math.sin((x / size) * Math.PI * 32);
      const weft = Math.sin((y / size) * Math.PI * 32);
      const g = diag >= 0 ? warp : weft;
      const noise = (hash2(x * 0.71, y * 0.71) - 0.5) * 0.25;
      luma[y * size + x] = Math.min(1, Math.max(0, 0.5 + 0.34 * g + noise));
    }
  }
  const buffers = buildPbrBuffersFromHeightField(luma, size);
  const albedoMap = configureLinearOrSrgbTex(
    buffers.albedoData,
    size,
    THREE.SRGBColorSpace,
    12,
    8,
    2,
  );
  const normalMap = configureLinearOrSrgbTex(
    buffers.normalData,
    size,
    THREE.NoColorSpace,
    12,
    8,
    2,
  );
  const roughnessMap = configureLinearOrSrgbTex(
    buffers.roughnessData,
    size,
    THREE.NoColorSpace,
    12,
    8,
    2,
  );
  return {
    albedoMap,
    normalMap,
    roughnessMap,
    dispose: () => {
      albedoMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Loads the real woven cotton twill photography plate into full seamless PBR
 * albedo, normal, and matte cotton roughness maps for the website-wide cloth waves.
 */
export async function loadBackdropClothPBR(
  resolution = 512,
  maxAnisotropy = 4,
): Promise<BackdropClothPBRMaps | null> {
  if (typeof document === 'undefined') return null;

  const img = await loadImageElement(MACRO_PLATE_URLS.twill);
  if (!img) return null;

  const luma = extractNormalizedLuma(img, resolution);
  if (!luma) return null;

  const seamless = makeSeamlessField(luma, resolution, 0.14);
  const pbr = buildPbrBuffersFromHeightField(seamless, resolution);

  // Calibrate backdrop albedo cleanly so fold crests reveal fine woven threads softly in dark lighting
  for (let i = 0; i < resolution * resolution; i++) {
    const p4 = i * 4;
    const lifted = Math.min(72, Math.round(pbr.albedoData[p4] * 1.45 + 5));
    pbr.albedoData[p4] = lifted;
    pbr.albedoData[p4 + 1] = lifted;
    pbr.albedoData[p4 + 2] = Math.min(76, lifted + 2);
  }

  const albedoMap = configureLinearOrSrgbTex(
    pbr.albedoData,
    resolution,
    THREE.SRGBColorSpace,
    15,
    10,
    maxAnisotropy,
  );
  const normalMap = configureLinearOrSrgbTex(
    pbr.normalData,
    resolution,
    THREE.NoColorSpace,
    15,
    10,
    maxAnisotropy,
  );
  const roughnessMap = configureLinearOrSrgbTex(
    pbr.roughnessData,
    resolution,
    THREE.NoColorSpace,
    15,
    10,
    maxAnisotropy,
  );

  return {
    albedoMap,
    normalMap,
    roughnessMap,
    dispose: () => {
      albedoMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}



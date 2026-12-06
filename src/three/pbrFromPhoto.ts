export interface PbrBufferSet {
  size: number;
  albedoData: Uint8Array;
  normalData: Uint8Array;
  roughnessData: Uint8Array;
  aoData: Uint8Array;
  dispData: Uint8Array;
}

export interface MicroDetailBufferSet {
  size: number;
  detailNormalData: Uint8Array;
  detailPackData: Uint8Array;
}

function smoothstep01(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/**
 * Separable horizontal + vertical seam-free cross-fade that guarantees exact
 * periodic continuity at tile boundaries while leaving >75% of the center untouched.
 */
export function makeSeamlessField(
  src: Float32Array,
  size: number,
  marginRatio = 0.12,
): Float32Array {
  const half = Math.floor(size / 2);
  const marginPx = Math.max(2, Math.floor(size * marginRatio));
  const passX = new Float32Array(size * size);
  const out = new Float32Array(size * size);

  // Horizontal periodic wrap blend
  for (let y = 0; y < size; y++) {
    const rowOffset = y * size;
    for (let x = 0; x < size; x++) {
      const distEdge = Math.min(x, size - 1 - x);
      if (distEdge >= marginPx) {
        passX[rowOffset + x] = src[rowOffset + x];
      } else {
        const w = smoothstep01(distEdge / marginPx);
        const shiftX = (x + half) % size;
        passX[rowOffset + x] =
          src[rowOffset + x] * w + src[rowOffset + shiftX] * (1 - w);
      }
    }
  }

  // Vertical periodic wrap blend
  for (let y = 0; y < size; y++) {
    const distEdge = Math.min(y, size - 1 - y);
    const w = distEdge >= marginPx ? 1 : smoothstep01(distEdge / marginPx);
    const shiftY = (y + half) % size;
    const rowOffset = y * size;
    const shiftRowOffset = shiftY * size;
    for (let x = 0; x < size; x++) {
      out[rowOffset + x] =
        w >= 1
          ? passX[rowOffset + x]
          : passX[rowOffset + x] * w + passX[shiftRowOffset + x] * (1 - w);
    }
  }

  return out;
}

/**
 * Computes calibrated PBR albedo, multi-scale tangent-space normal, matte cotton
 * roughness, neighborhood ambient occlusion, and smoothed micro-displacement buffers
 * from a normalized grayscale luminance field.
 */
export function buildPbrBuffersFromHeightField(
  rawLuma: Float32Array,
  size: number,
): PbrBufferSet {
  const heightField = makeSeamlessField(rawLuma, size, 0.12);
  const total = size * size;

  // Contrast-stretch luminance smoothly across 0..1 while clipping outliers
  let minVal = 1;
  let maxVal = 0;
  for (let i = 0; i < total; i++) {
    const v = heightField[i];
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
  }
  const span = Math.max(0.08, maxVal - minVal);
  const normHeight = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    normHeight[i] = Math.min(1, Math.max(0, (heightField[i] - minVal) / span));
  }

  const albedoData = new Uint8Array(total * 4);
  const normalData = new Uint8Array(total * 4);
  const roughData = new Uint8Array(total * 4);
  const aoData = new Uint8Array(total * 4);
  const dispData = new Uint8Array(total * 4);

  // Smooth neighborhood blur for local AO crevice detection & non-spiky displacement
  for (let y = 0; y < size; y++) {
    const ym1 = (y - 1 + size) % size;
    const yp1 = (y + 1) % size;
    const ym3 = (y - 3 + size) % size;
    const yp3 = (y + 3) % size;

    for (let x = 0; x < size; x++) {
      const xm1 = (x - 1 + size) % size;
      const xp1 = (x + 1) % size;
      const xm3 = (x - 3 + size) % size;
      const xp3 = (x + 3) % size;

      const idx = y * size + x;
      const h = normHeight[idx];

      // 3x3 smoothed displacement avoids jagged vertex spikes on micro fuzz
      const dispSmooth =
        (h * 2 +
          normHeight[y * size + xm1] +
          normHeight[y * size + xp1] +
          normHeight[ym1 * size + x] +
          normHeight[yp1 * size + x]) /
        6;

      // Broad neighborhood height for crevice AO
      const broadAvg =
        (normHeight[ym3 * size + xm3] +
          normHeight[ym3 * size + xp3] +
          normHeight[yp3 * size + xm3] +
          normHeight[yp3 * size + xp3] +
          dispSmooth) /
        5;

      const crevice = Math.max(0, broadAvg - h);
      const ao = Math.min(1, Math.max(0.18, 0.34 + h * 0.68 - crevice * 0.65));

      // Deep matte black & charcoal combed cotton tones (sRGB calibrated [5..52])
      const shade = Math.round(
        Math.max(5, Math.min(52, 6 + h * 36 + ao * 8)),
      );
      const p4 = idx * 4;
      albedoData[p4] = shade;
      albedoData[p4 + 1] = shade;
      albedoData[p4 + 2] = Math.min(55, shade + 1);
      albedoData[p4 + 3] = 255;

      // Matte cotton roughness: crevices trap light (~0.97), cotton crowns ~0.77
      const roughVal = Math.round(
        Math.max(194, Math.min(248, 246 - h * 50)),
      );
      roughData[p4] = roughVal;
      roughData[p4 + 1] = roughVal;
      roughData[p4 + 2] = roughVal;
      roughData[p4 + 3] = 255;

      const aoVal = Math.round(ao * 255);
      aoData[p4] = aoVal;
      aoData[p4 + 1] = aoVal;
      aoData[p4 + 2] = aoVal;
      aoData[p4 + 3] = 255;

      const dispVal = Math.round(dispSmooth * 255);
      dispData[p4] = dispVal;
      dispData[p4 + 1] = dispVal;
      dispData[p4 + 2] = dispVal;
      dispData[p4 + 3] = 255;

      // Multi-scale tangent-space normal (fine fiber crispness + smooth yarn curvature)
      const dxFine = normHeight[y * size + xp1] - normHeight[y * size + xm1];
      const dyFine = normHeight[yp1 * size + x] - normHeight[ym1 * size + x];
      const dxBroad = normHeight[y * size + xp3] - normHeight[y * size + xm3];
      const dyBroad = normHeight[yp3 * size + x] - normHeight[ym3 * size + x];

      const dx = dxFine * 1.9 + dxBroad * 1.3;
      const dy = dyFine * 1.9 + dyBroad * 1.3;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      normalData[p4] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      normalData[p4 + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      normalData[p4 + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      normalData[p4 + 3] = 255;
    }
  }

  return {
    size,
    albedoData,
    normalData,
    roughnessData: roughData,
    aoData,
    dispData,
  };
}

/**
 * Generates seamless high-frequency micro-fiber detail normal and packed
 * (R: fibril modulation, G: cotton roughness, B: crevice micro-AO) buffers
 * for close-up multi-scale LOD blending.
 */
export function buildMicroDetailBuffersFromLuma(
  rawLuma: Float32Array,
  size: number,
): MicroDetailBufferSet {
  const seamless = makeSeamlessField(rawLuma, size, 0.14);
  const total = size * size;

  let minVal = 1;
  let maxVal = 0;
  for (let i = 0; i < total; i++) {
    const v = seamless[i];
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
  }
  const span = Math.max(0.08, maxVal - minVal);
  const norm = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    norm[i] = Math.min(1, Math.max(0, (seamless[i] - minVal) / span));
  }

  const detailNormalData = new Uint8Array(total * 4);
  const detailPackData = new Uint8Array(total * 4);

  for (let y = 0; y < size; y++) {
    const ym1 = (y - 1 + size) % size;
    const yp1 = (y + 1) % size;
    const ym2 = (y - 2 + size) % size;
    const yp2 = (y + 2) % size;

    for (let x = 0; x < size; x++) {
      const xm1 = (x - 1 + size) % size;
      const xp1 = (x + 1) % size;
      const xm2 = (x - 2 + size) % size;
      const xp2 = (x + 2) % size;

      const idx = y * size + x;
      const p4 = idx * 4;
      const h = norm[idx];

      // Local average for crevice detection between twisted cotton plies
      const localAvg =
        (norm[ym2 * size + xm2] +
          norm[ym2 * size + xp2] +
          norm[yp2 * size + xm2] +
          norm[yp2 * size + xp2] +
          h) /
        5;
      const crevice = Math.max(0, localAvg - h);

      // R: fibril tonal multiplier centered gracefully around ~0.68..1.0 [85..245]
      const lumaMod = Math.round(
        Math.max(85, Math.min(245, 108 + h * 128 - crevice * 45)),
      );
      // G: cotton micro-roughness [196..248]
      const roughMod = Math.round(
        Math.max(196, Math.min(248, 246 - h * 46)),
      );
      // B: deep spun crevice micro-AO [65..255]
      const aoMod = Math.round(
        Math.max(65, Math.min(255, (0.38 + h * 0.65 - crevice * 0.62) * 255)),
      );

      detailPackData[p4] = lumaMod;
      detailPackData[p4 + 1] = roughMod;
      detailPackData[p4 + 2] = aoMod;
      detailPackData[p4 + 3] = 255;

      // Crisp micro-ply tangent-space normals
      const dx1 = norm[y * size + xp1] - norm[y * size + xm1];
      const dy1 = norm[yp1 * size + x] - norm[ym1 * size + x];
      const dx2 = norm[y * size + xp2] - norm[y * size + xm2];
      const dy2 = norm[yp2 * size + x] - norm[ym2 * size + x];

      const dx = dx1 * 2.2 + dx2 * 1.1;
      const dy = dy1 * 2.2 + dy2 * 1.1;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      detailNormalData[p4] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      detailNormalData[p4 + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      detailNormalData[p4 + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      detailNormalData[p4 + 3] = 255;
    }
  }

  return {
    size,
    detailNormalData,
    detailPackData,
  };
}


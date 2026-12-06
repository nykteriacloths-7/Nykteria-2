import * as THREE from 'three';

let cachedSoftwareGl: boolean | null = null;

export function detectSoftwareWebGL(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === 'undefined') return false;

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
      gpu,
    );
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = true;
    return true;
  }
}

export function detectMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.innerWidth < 768 ||
    window.matchMedia('(pointer: coarse)').matches
  );
}

export interface StudioAuxTextures {
  contactShadowMap: THREE.CanvasTexture;
  studioFloorFadeMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createStudioAuxTextures(): StudioAuxTextures {
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const sCtx = shadowCanvas.getContext('2d');
  if (sCtx) {
    const grad = sCtx.createRadialGradient(128, 128, 12, 128, 128, 124);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.92)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.45)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, 256, 256);
  }

  const contactShadowMap = new THREE.CanvasTexture(shadowCanvas);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;

  const floorAlphaCanvas = document.createElement('canvas');
  floorAlphaCanvas.width = 256;
  floorAlphaCanvas.height = 256;
  const fCtx = floorAlphaCanvas.getContext('2d');
  if (fCtx) {
    const fGrad = fCtx.createRadialGradient(128, 128, 22, 128, 128, 126);
    fGrad.addColorStop(0, '#ffffff');
    fGrad.addColorStop(0.5, '#7a7a7a');
    fGrad.addColorStop(1, '#000000');
    fCtx.fillStyle = fGrad;
    fCtx.fillRect(0, 0, 256, 256);
  }

  const studioFloorFadeMap = new THREE.CanvasTexture(floorAlphaCanvas);
  studioFloorFadeMap.colorSpace = THREE.NoColorSpace;

  return {
    contactShadowMap,
    studioFloorFadeMap,
    dispose: () => {
      contactShadowMap.dispose();
      studioFloorFadeMap.dispose();
    },
  };
}

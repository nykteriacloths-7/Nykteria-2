import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { FEATURED_PRODUCT } from '../../data/collection';

interface StudioRevealStageProps {
  contactShadowMap: THREE.CanvasTexture;
  studioFloorFadeMap: THREE.CanvasTexture;
  cottonMicroNormalMap?: THREE.Texture;
  pointerRef?: React.MutableRefObject<{ x: number; y: number }>;
  featuredImageSrc?: string;
  isActive: boolean;
  /**
   * Optional future slot for injecting a 3D GLTF garment model without changing the stage rig.
   */
  productSlot?: React.ReactNode;
}

/**
 * Generates a 1x1 matte obsidian DataTexture so MeshPhysicalMaterial always
 * compiles with USE_MAP active from frame 0 and never flashes unmapped white.
 */
function createDarkPlaceholderTexture(): THREE.DataTexture {
  const data = new Uint8Array([8, 8, 10, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a rounded squircle perimeter feather mask: keeps the central garment
 * and floor shadow crisp while dissolving all four corners and outer edges
 * smoothly into the #050505 dark studio void with zero hard rectangular border.
 */
function createSquircleFeatherMask(): THREE.CanvasTexture {
  const width = 512;
  const height = 384;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const img = ctx.createImageData(width, height);
    const data = img.data;

    for (let py = 0; py < height; py++) {
      const ny = Math.abs((py / (height - 1)) * 2 - 1);
      for (let px = 0; px < width; px++) {
        const nx = Math.abs((px / (width - 1)) * 2 - 1);

        // Superellipse norm keeps full central hoodie silhouette untouched while rounding/fading corners cleanly
        const dx = nx / 0.92;
        const dy = ny / 0.93;
        const squircle = Math.pow(
          Math.pow(dx, 3.2) + Math.pow(dy, 3.2),
          1 / 3.2,
        );

        let alpha = 1;
        if (squircle > 0.68) {
          const t = Math.min(1, Math.max(0, (squircle - 0.68) / 0.32));
          alpha = 1 - t * t * t * (t * (t * 6 - 15) + 10);
        }

        const idx = (py * width + px) * 4;
        const val = Math.round(alpha * 255);
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function StudioRevealStage({
  contactShadowMap,
  studioFloorFadeMap,
  cottonMicroNormalMap,
  pointerRef,
  featuredImageSrc = FEATURED_PRODUCT.imageSrc,
  isActive,
  productSlot,
}: StudioRevealStageProps) {
  const { gl, invalidate } = useThree();
  const displayGroupRef = useRef<THREE.Group>(null);
  const shadowPoolRef = useRef<THREE.Mesh>(null);
  const garmentMatRef = useRef<THREE.MeshPhysicalMaterial>(null);

  const placeholderTex = useMemo(() => createDarkPlaceholderTexture(), []);
  const [garmentTex, setGarmentTex] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    return () => {
      placeholderTex.dispose();
    };
  }, [placeholderTex]);

  useEffect(() => {
    let mounted = true;
    const loader = new THREE.TextureLoader();
    loader.load(
      featuredImageSrc || FEATURED_PRODUCT.imageSrc,
      (tex) => {
        if (!mounted) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.needsUpdate = true;
        setGarmentTex((prev) => {
          prev?.dispose();
          return tex;
        });
        if (garmentMatRef.current) {
          garmentMatRef.current.map = tex;
          garmentMatRef.current.needsUpdate = true;
        }
        invalidate();
      },
      undefined,
      () => {
        // Fallback gracefully to dark obsidian plate if image fails
      },
    );
    return () => {
      mounted = false;
    };
  }, [featuredImageSrc, gl, invalidate]);

  useEffect(() => {
    return () => {
      garmentTex?.dispose();
    };
  }, [garmentTex]);

  const {
    daisLowerGeo,
    daisUpperGeo,
    daisTrimGeo,
    garmentPlaneGeo,
    backdropSlabGeo,
    daisMat,
    daisTrimMat,
    backdropSlabMat,
    floorMat,
    edgeMask,
    normalScaleVec,
  } = useMemo(() => {
    const dLower = new THREE.CylinderGeometry(1.74, 1.86, 0.075, 64);
    const dUpper = new THREE.CylinderGeometry(1.36, 1.42, 0.05, 64);
    const dTrim = new THREE.TorusGeometry(1.365, 0.005, 12, 96);
    dTrim.rotateX(Math.PI / 2);

    const planeW = 2.68;
    const planeH = 2.01;
    const gPlane = new THREE.PlaneGeometry(planeW, planeH, 40, 28);
    const pos = gPlane.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const nx = x / (planeW * 0.5);
      const ny = y / (planeH * 0.5);
      const zCurve = -0.075 * (nx * nx) - 0.02 * (ny * ny);
      pos.setZ(i, zCurve);
    }
    gPlane.computeVertexNormals();

    const bSlab = new THREE.PlaneGeometry(3.4, 2.75, 1, 1);

    const dMat = new THREE.MeshStandardMaterial({
      color: '#09090b',
      roughness: 0.88,
      metalness: 0.04,
    });

    const tMat = new THREE.MeshStandardMaterial({
      color: '#3f3f46',
      roughness: 0.42,
      metalness: 0.72,
    });

    const bMat = new THREE.MeshStandardMaterial({
      color: '#0c0c0f',
      roughness: 0.94,
      metalness: 0.02,
      alphaMap: studioFloorFadeMap,
      transparent: true,
      depthWrite: false,
    });

    const flMat = new THREE.MeshStandardMaterial({
      color: '#0a0a0c',
      roughness: 0.92,
      metalness: 0.02,
      alphaMap: studioFloorFadeMap,
      transparent: true,
    });

    const mask = createSquircleFeatherMask();

    return {
      daisLowerGeo: dLower,
      daisUpperGeo: dUpper,
      daisTrimGeo: dTrim,
      garmentPlaneGeo: gPlane,
      backdropSlabGeo: bSlab,
      daisMat: dMat,
      daisTrimMat: tMat,
      backdropSlabMat: bMat,
      floorMat: flMat,
      edgeMask: mask,
      normalScaleVec: new THREE.Vector2(0.028, 0.028),
    };
  }, [studioFloorFadeMap]);

  useEffect(() => {
    return () => {
      daisLowerGeo.dispose();
      daisUpperGeo.dispose();
      daisTrimGeo.dispose();
      garmentPlaneGeo.dispose();
      backdropSlabGeo.dispose();
      daisMat.dispose();
      daisTrimMat.dispose();
      backdropSlabMat.dispose();
      floorMat.dispose();
      edgeMask.dispose();
    };
  }, [
    daisLowerGeo,
    daisUpperGeo,
    daisTrimGeo,
    garmentPlaneGeo,
    backdropSlabGeo,
    daisMat,
    daisTrimMat,
    backdropSlabMat,
    floorMat,
    edgeMask,
  ]);

  useFrame(({ clock }, delta) => {
    if (!isActive || !displayGroupRef.current) return;
    const t = clock.getElapsedTime();
    const lift = Math.sin(t * 0.72) * 0.024;
    const ptrX = pointerRef?.current.x ?? 0;
    const ptrY = pointerRef?.current.y ?? 0;

    displayGroupRef.current.position.y = 1.2 + lift;
    const targetYaw = Math.sin(t * 0.28) * 0.032 + ptrX * 0.05;
    const targetPitch = Math.cos(t * 0.42) * 0.01 - ptrY * 0.035;
    const smooth = Math.min(1, delta * 5.0);
    displayGroupRef.current.rotation.y +=
      (targetYaw - displayGroupRef.current.rotation.y) * smooth;
    displayGroupRef.current.rotation.x +=
      (targetPitch - displayGroupRef.current.rotation.x) * smooth;

    if (shadowPoolRef.current) {
      const shadowScale = 1 - lift * 2.1;
      shadowPoolRef.current.scale.set(shadowScale, shadowScale, 1);
      const mat = shadowPoolRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.78 - lift * 2.5;
    }
  });

  return (
    <group position={[0, 0, -6.0]} name="StudioRevealStage">
      {/* Subtle architectural dark-room slate separating the black garment from void */}
      <mesh
        position={[0, 1.32, -0.45]}
        geometry={backdropSlabGeo}
        material={backdropSlabMat}
      />

      {/* Seamless dark concrete studio floor */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.02, 0]}
        material={floorMat}
        receiveShadow
      >
        <circleGeometry args={[5.4, 64]} />
      </mesh>

      {/* Ambient contact shadow under architectural dais */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <circleGeometry args={[2.3, 48]} />
        <meshBasicMaterial
          map={contactShadowMap}
          transparent
          opacity={0.85}
          depthWrite={false}
        />
      </mesh>

      {/* Smooth 64-segment architectural matte basalt dais */}
      <mesh
        position={[0, 0.038, 0]}
        geometry={daisLowerGeo}
        material={daisMat}
        receiveShadow
        castShadow
      />
      <mesh
        position={[0, 0.1, 0]}
        geometry={daisUpperGeo}
        material={daisMat}
        receiveShadow
        castShadow
      />
      <mesh
        position={[0, 0.126, 0]}
        geometry={daisTrimGeo}
        material={daisTrimMat}
      />

      {/* Synchronized soft floating garment shadow pool resting on top of the dais */}
      <mesh
        ref={shadowPoolRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.132, 0.04]}
      >
        <circleGeometry args={[0.9, 48]} />
        <meshBasicMaterial
          map={contactShadowMap}
          transparent
          opacity={0.78}
          depthWrite={false}
        />
      </mesh>

      {/* Crisp Luxury Campaign Garment Presentation (or future 3D GLTF slot) */}
      <group
        ref={displayGroupRef}
        position={[0, 1.2, 0]}
        name="StudioGarmentSlot"
      >
        {productSlot ?? (
          <mesh geometry={garmentPlaneGeo}>
            <meshPhysicalMaterial
              ref={garmentMatRef}
              color="#ffffff"
              map={garmentTex ?? placeholderTex}
              alphaMap={edgeMask}
              transparent
              depthWrite={false}
              roughness={0.92}
              metalness={0.0}
              sheen={0.06}
              sheenRoughness={0.92}
              sheenColor="#52525b"
              normalMap={cottonMicroNormalMap}
              normalScale={normalScaleVec}
              emissive="#000000"
              emissiveIntensity={0}
            />
          </mesh>
        )}
      </group>
    </group>
  );
}

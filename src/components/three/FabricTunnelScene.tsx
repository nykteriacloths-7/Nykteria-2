import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  evaluateCameraTrajectory,
  FabricSceneStage,
  getStageFromProgress,
} from '../../three/cameraPath';
import {
  createMacroTextileMaps,
  loadPhotographicTextileMaps,
  MacroTextilePBRMaps,
  TextileConstruction,
} from '../../three/textileMaps';
import {
  createStudioAuxTextures,
  detectMobileViewport,
  detectSoftwareWebGL,
} from '../../three/webglUtils';
import { MicroscopicThreads } from './MicroscopicThreads';
import { StudioRevealStage } from './StudioRevealStage';

interface FabricTunnelSceneProps {
  targetProgressRef: React.MutableRefObject<number>;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  wakeTriggerRef?: React.MutableRefObject<(() => void) | null>;
  construction: TextileConstruction;
  isSceneVisible: boolean;
  onProgressTick?: (progress: number) => void;
  onStageChange?: (stage: FabricSceneStage) => void;
  onVignetteUpdate?: (opacity: number) => void;
  onWebGLContextLost?: () => void;
  featuredImageSrc?: string;
  productSlot?: React.ReactNode;
}

const _lookTarget = new THREE.Vector3();

function StudioEnvironmentAndRig({
  targetProgressRef,
  pointerRef,
  wakeTriggerRef,
  construction,
  isSceneVisible,
  onProgressTick,
  onStageChange,
  onVignetteUpdate,
  isSoftwareGl,
  isMobile,
  featuredImageSrc,
  productSlot,
}: {
  targetProgressRef: React.MutableRefObject<number>;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  wakeTriggerRef?: React.MutableRefObject<(() => void) | null>;
  construction: TextileConstruction;
  isSceneVisible: boolean;
  onProgressTick?: (progress: number) => void;
  onStageChange?: (stage: FabricSceneStage) => void;
  onVignetteUpdate?: (opacity: number) => void;
  isSoftwareGl: boolean;
  isMobile: boolean;
  featuredImageSrc?: string;
  productSlot?: React.ReactNode;
}) {
  const { gl, scene, camera, invalidate } = useThree();

  const currentProgressRef = useRef(targetProgressRef.current);
  const expansionRef = useRef(0);
  const lastReportedStageRef = useRef<FabricSceneStage>(
    getStageFromProgress(targetProgressRef.current),
  );
  const lastReportedProgressRef = useRef(-1);
  const studioKeyLightRef = useRef<THREE.DirectionalLight>(null);
  const fogRef = useRef<THREE.FogExp2>(null);
  const settleTimerRef = useRef<number>(0);

  // Ref-cached callbacks prevent useFrame or effect churn when parent re-renders
  const onProgressTickRef = useRef(onProgressTick);
  onProgressTickRef.current = onProgressTick;
  const onStageChangeRef = useRef(onStageChange);
  onStageChangeRef.current = onStageChange;
  const onVignetteUpdateRef = useRef(onVignetteUpdate);
  onVignetteUpdateRef.current = onVignetteUpdate;

  // Expose immediate invalidate hook for GSAP ScrollTrigger & stage buttons
  useEffect(() => {
    if (!wakeTriggerRef) return;
    wakeTriggerRef.current = () => {
      invalidate();
    };
    return () => {
      if (wakeTriggerRef.current) {
        wakeTriggerRef.current = null;
      }
    };
  }, [wakeTriggerRef, invalidate]);

  const maxAniso = useMemo(
    () => (isSoftwareGl ? 2 : Math.min(8, gl.capabilities.getMaxAnisotropy())),
    [gl, isSoftwareGl],
  );

  // Instant zero-latency procedural baseline before photo PBR finishes decoding
  const fallbackMaps = useMemo(() => {
    return createMacroTextileMaps(construction, 256, maxAniso);
  }, [construction, maxAniso]);

  const [photoMaps, setPhotoMaps] = useState<{
    construction: TextileConstruction;
    maps: MacroTextilePBRMaps;
  } | null>(null);

  useEffect(() => {
    return () => {
      fallbackMaps.dispose();
    };
  }, [fallbackMaps]);

  useEffect(() => {
    let active = true;
    const photoResolution = isMobile ? 512 : 1024;

    loadPhotographicTextileMaps(construction, photoResolution, maxAniso).then(
      (loaded) => {
        if (!active) {
          loaded?.dispose();
          return;
        }
        if (loaded) {
          setPhotoMaps((prev) => {
            prev?.maps.dispose();
            return { construction, maps: loaded };
          });
          invalidate();
        }
      },
    );

    return () => {
      active = false;
    };
  }, [construction, isMobile, maxAniso, invalidate]);

  useEffect(() => {
    return () => {
      setPhotoMaps((prev) => {
        prev?.maps.dispose();
        return null;
      });
    };
  }, []);

  const activeTextileMaps =
    photoMaps && photoMaps.construction === construction
      ? photoMaps.maps
      : fallbackMaps;

  const auxTextures = useMemo(() => createStudioAuxTextures(), []);

  useEffect(() => {
    return () => {
      auxTextures.dispose();
    };
  }, [auxTextures]);

  // Procedural RoomEnvironment reflections via PMREMGenerator + one-time shader pre-compile
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.22;
    roomEnv.dispose();
    pmrem.dispose();

    // Warm shaders once on hardware WebGL so macro->transit->studio scroll has zero first-frame compile stutter
    if (!isSoftwareGl) {
      try {
        gl.compile(scene, camera);
      } catch {
        // Non-fatal; R3F renders normally
      }
    }

    return () => {
      envTarget.dispose();
    };
  }, [gl, scene, camera, isSoftwareGl]);

  // Trigger render when visibility or textile construction switches
  useEffect(() => {
    if (!isSceneVisible) return;
    invalidate();
  }, [isSceneVisible, construction, activeTextileMaps, invalidate]);

  useEffect(() => {
    return () => {
      clearTimeout(settleTimerRef.current);
    };
  }, []);

  useFrame((_, rawDelta) => {
    if (!isSceneVisible) return;

    const delta = Math.min(rawDelta, isSoftwareGl ? 0.32 : 0.06);
    const target = targetProgressRef.current;

    const damped = THREE.MathUtils.damp(
      currentProgressRef.current,
      target,
      isSoftwareGl ? 14 : 8.5,
      delta,
    );
    currentProgressRef.current = damped;

    const keyframe = evaluateCameraTrajectory(damped);
    expansionRef.current = keyframe.threadExpansion;

    const px = pointerRef.current.x * 0.12;
    const py = pointerRef.current.y * 0.08;

    camera.position.set(
      keyframe.position.x + px,
      keyframe.position.y + py,
      keyframe.position.z,
    );

    _lookTarget.set(
      keyframe.target.x + px * 0.18,
      keyframe.target.y + py * 0.18,
      keyframe.target.z,
    );
    camera.lookAt(_lookTarget);

    if (camera instanceof THREE.PerspectiveCamera) {
      if (Math.abs(camera.fov - keyframe.fov) > 0.05) {
        camera.fov = keyframe.fov;
        camera.updateProjectionMatrix();
      }
    }

    if (fogRef.current) {
      fogRef.current.density = keyframe.fogDensity;
    }

    if (studioKeyLightRef.current) {
      studioKeyLightRef.current.intensity =
        1.15 + keyframe.studioLightIntensity * 1.15;
    }

    if (
      onProgressTickRef.current &&
      Math.abs(damped - lastReportedProgressRef.current) > 0.0006
    ) {
      lastReportedProgressRef.current = damped;
      onProgressTickRef.current(damped);
      onVignetteUpdateRef.current?.(keyframe.macroVignetteOpacity);
    }

    // Demand settle tick for software WebGL when damping toward target
    if (isSoftwareGl && Math.abs(target - damped) > 0.004) {
      clearTimeout(settleTimerRef.current);
      settleTimerRef.current = window.setTimeout(() => {
        invalidate();
      }, 90);
    }

    // Emit React state update only when crossing a discrete stage boundary
    const stage = getStageFromProgress(damped);
    if (onStageChangeRef.current && stage !== lastReportedStageRef.current) {
      lastReportedStageRef.current = stage;
      onStageChangeRef.current(stage);
    }
  });

  return (
    <>
      <color attach="background" args={['#050505']} />
      <fogExp2 ref={fogRef} attach="fog" args={['#050505', 0.036]} />

      {/* Chiaroscuro Fashion Studio Lighting */}
      <hemisphereLight args={['#94a3b8', '#050505', 0.24]} />

      {/* Warm grazing macro key light revealing spun cotton yarn topography */}
      <directionalLight
        ref={studioKeyLightRef}
        position={[3.8, 3.6, 2.2]}
        intensity={1.6}
        color="#fff7ed"
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={isMobile ? 512 : 1024}
        shadow-mapSize-height={isMobile ? 512 : 1024}
        shadow-camera-near={0.5}
        shadow-camera-far={20}
        shadow-camera-left={-4.5}
        shadow-camera-right={4.5}
        shadow-camera-top={4.5}
        shadow-camera-bottom={-4.5}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />

      {/* Cool silver rim light catching stray cotton micro-fibers & monolith edges */}
      <directionalLight
        position={[-3.6, 2.4, -7.2]}
        intensity={1.55}
        color="#e2e8f0"
      />

      {/* Controlled soft studio front fill for crisp garment tone */}
      <spotLight
        position={[0.3, 2.6, -2.2]}
        angle={0.5}
        penumbra={0.85}
        intensity={2.2}
        distance={10}
        color="#fafaf9"
      />

      <MicroscopicThreads
        expansionRef={expansionRef}
        maps={activeTextileMaps}
        isLowDetail={isSoftwareGl || isMobile}
      />
      <StudioRevealStage
        contactShadowMap={auxTextures.contactShadowMap}
        studioFloorFadeMap={auxTextures.studioFloorFadeMap}
        cottonMicroNormalMap={activeTextileMaps.normalMap}
        pointerRef={pointerRef}
        featuredImageSrc={featuredImageSrc}
        isActive={isSceneVisible}
        productSlot={productSlot}
      />
    </>
  );
}

export default function FabricTunnelScene({
  targetProgressRef,
  pointerRef,
  wakeTriggerRef,
  construction,
  isSceneVisible,
  onProgressTick,
  onStageChange,
  onVignetteUpdate,
  onWebGLContextLost,
  featuredImageSrc,
  productSlot,
}: FabricTunnelSceneProps) {
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const isMobile = useMemo(() => detectMobileViewport(), []);

  const dpr: [number, number] | number = isSoftwareGl
    ? 0.8
    : isMobile
      ? [1, 1.5]
      : [1, 1.75];

  const frameloop = !isSceneVisible
    ? 'never'
    : isSoftwareGl
      ? 'demand'
      : 'always';

  return (
    <Canvas
      dpr={dpr}
      shadows={!isSoftwareGl}
      frameloop={frameloop}
      camera={{ position: [-0.16, 0.46, 2.32], fov: 31, near: 0.1, far: 60 }}
      gl={{
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.06,
      }}
      onCreated={({ gl }) => {
        gl.outputColorSpace = THREE.SRGBColorSpace;
        const canvas = gl.domElement;
        canvas.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          onWebGLContextLost?.();
        });
      }}
      className="h-full w-full"
    >
      <StudioEnvironmentAndRig
        targetProgressRef={targetProgressRef}
        pointerRef={pointerRef}
        wakeTriggerRef={wakeTriggerRef}
        construction={construction}
        isSceneVisible={isSceneVisible}
        onProgressTick={onProgressTick}
        onStageChange={onStageChange}
        onVignetteUpdate={onVignetteUpdate}
        isSoftwareGl={isSoftwareGl}
        isMobile={isMobile}
        featuredImageSrc={featuredImageSrc}
        productSlot={productSlot}
      />
    </Canvas>
  );
}

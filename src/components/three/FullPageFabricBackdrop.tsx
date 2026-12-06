import { memo, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  BackdropClothPBRMaps,
  createBackdropFallbackClothPBR,
  loadBackdropClothPBR,
} from '../../three/textileMaps';
import {
  detectMobileViewport,
  detectSoftwareWebGL,
} from '../../three/webglUtils';
import { StudioImage } from '../ui/StudioImage';

interface FullPageFabricBackdropProps {
  /** Pauses background RAF whenever the main macro 3D scene occupies the viewport. */
  paused: boolean;
}

const BACKDROP_PLATE_SRC =
  '/src/assets/images/flowing_fabric_backdrop_plate_1796536607284.jpg';

const CLOTH_WAVE_GLSL = `
  uniform float uTime;
  uniform float uScroll;

  float nykteriaClothWave(vec2 xy, float t, float scrollNorm) {
    vec2 p = vec2(xy.x, xy.y + scrollNorm * 0.48);
    float primaryBillow = sin(p.x * 1.42 + p.y * 1.05 + t * 0.22) * 0.22;
    float crossDrape    = cos(p.x * 0.92 - p.y * 1.85 - t * 0.17) * 0.155;
    float biasCrease    = sin(p.x * 2.35 - p.y * 0.85 + t * 0.27 + 0.9) * 0.062;
    float subtleSlack   = sin(p.x * 0.55 + p.y * 0.45 - t * 0.11) * 0.085;
    float anchorTaper   = 0.58 + 0.42 * smoothstep(-1.5, 1.5, -xy.y + 0.3);
    return (primaryBillow + crossDrape + biasCrease + subtleSlack) * anchorTaper;
  }
`;

export const FullPageFabricBackdrop = memo(function FullPageFabricBackdrop({
  paused,
}: FullPageFabricBackdropProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const [useStaticFallback, setUseStaticFallback] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setUseStaticFallback(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (useStaticFallback) return;
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const isMobile = detectMobileViewport();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl && !isMobile,
        alpha: false,
        powerPreference: 'low-power',
      });
    } catch {
      setUseStaticFallback(true);
      return;
    }

    const dpr = isSoftwareGl
      ? 0.65
      : isMobile
        ? 1
        : Math.min(window.devicePixelRatio || 1, 1.25);

    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.appendChild(canvas);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setUseStaticFallback(true);
    };
    canvas.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050505');

    const camera = new THREE.PerspectiveCamera(
      36,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.1,
      20,
    );
    camera.position.set(0, 0.24, 2.45);
    camera.lookAt(0, -0.02, 0);

    // Three-point oblique cotton chiaroscuro lighting for crisp woven cloth relief
    const hemiLight = new THREE.HemisphereLight('#3f3f46', '#050505', 0.32);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#f5f5f4', 2.35);
    keyLight.position.set(-4.8, 3.6, 1.8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#cbd5e1', 1.45);
    rimLight.position.set(4.5, -1.8, 1.5);
    scene.add(rimLight);

    const segX = isSoftwareGl || isMobile ? 36 : 64;
    const segY = isSoftwareGl || isMobile ? 24 : 44;
    const geometry = new THREE.PlaneGeometry(5.6, 3.8, segX, segY);
    geometry.setAttribute('uv2', geometry.attributes.uv);

    const fallbackPbr = createBackdropFallbackClothPBR(128);
    let activePbr: BackdropClothPBRMaps = fallbackPbr;

    const material = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: fallbackPbr.albedoMap,
      normalMap: fallbackPbr.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: fallbackPbr.roughnessMap,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.FrontSide,
    });

    material.userData.uTime = { value: 0 };
    material.userData.uScroll = { value: 0 };
    material.customProgramCacheKey = () => 'nykteria-backdrop-cloth-std';

    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = material.userData.uTime;
      shader.uniforms.uScroll = material.userData.uScroll;

      shader.vertexShader =
        `${CLOTH_WAVE_GLSL}\nvarying vec2 vClothScreenUv;\n` +
        shader.vertexShader;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <beginnormal_vertex>',
        `
        #include <beginnormal_vertex>
        float hC = nykteriaClothWave(position.xy, uTime, uScroll);
        float eps = 0.04;
        float hX = nykteriaClothWave(position.xy + vec2(eps, 0.0), uTime, uScroll);
        float hY = nykteriaClothWave(position.xy + vec2(0.0, eps), uTime, uScroll);
        objectNormal = normalize(cross(vec3(eps, 0.0, hX - hC), vec3(0.0, eps, hY - hC)));
        `,
      );

      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        transformed.z += hC;
        vClothScreenUv = uv;
        `,
      );

      shader.fragmentShader =
        `varying vec2 vClothScreenUv;\n` + shader.fragmentShader;

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `
        #include <dithering_fragment>
        // Matte cotton grazing fold sheen without costly physical sheen LUT pass
        float crestRim = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0), 3.0);
        gl_FragColor.rgb += vec3(0.046, 0.048, 0.054) * crestRim;
        float distEdge = length((vClothScreenUv - 0.5) * vec2(1.22, 1.15));
        float vig = 1.0 - smoothstep(0.30, 0.95, distEdge);
        gl_FragColor.rgb *= (0.32 + 0.68 * vig);
        `,
      );
    };

    const clothMesh = new THREE.Mesh(geometry, material);
    clothMesh.rotation.x = -0.28;
    scene.add(clothMesh);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let lastTimestamp = performance.now();
    let accumulatedTime = 0;
    let smoothedScroll = 0;

    const syncScrollValue = (dt: number, immediate: boolean) => {
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const normScroll = window.scrollY / maxScroll;
      smoothedScroll = immediate
        ? normScroll
        : THREE.MathUtils.damp(smoothedScroll, normScroll, 3.2, dt);
      material.userData.uScroll.value = smoothedScroll;
    };

    const applyMapsToMaterial = (maps: BackdropClothPBRMaps) => {
      material.map = maps.albedoMap;
      material.normalMap = maps.normalMap;
      material.roughnessMap = maps.roughnessMap;
      material.needsUpdate = true;
    };

    const maxAniso = isSoftwareGl
      ? 2
      : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const photoRes = isMobile ? 256 : 512;

    loadBackdropClothPBR(photoRes, maxAniso).then((loaded) => {
      if (disposed) {
        loaded?.dispose();
        return;
      }
      if (loaded) {
        applyMapsToMaterial(loaded);
        if (activePbr !== loaded) {
          activePbr.dispose();
          activePbr = loaded;
        }
        if (!pausedRef.current) {
          renderer.render(scene, camera);
        }
      }
    });

    const handleResize = () => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      if (!pausedRef.current) {
        syncScrollValue(0.016, true);
        renderer.render(scene, camera);
      }
    };
    window.addEventListener('resize', handleResize);

    // Software-WebGL loop pacing via afterDraw leaving plenty of CPU headroom for UI & compositor
    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 900);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync
          ? gl.getSyncParameter(sync, gl.SYNC_STATUS)
          : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 24);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 900);
        }
      };
      frameId = window.setTimeout(poll, 24);
    };

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.12, (now - lastTimestamp) / 1000);
      lastTimestamp = now;

      if (!pausedRef.current && !document.hidden) {
        accumulatedTime += dt;
        syncScrollValue(dt, false);
        material.userData.uTime.value = accumulatedTime;
        renderer.render(scene, camera);

        if (isSoftwareGl) {
          afterDraw(tick);
          return;
        }
      }

      if (isSoftwareGl) {
        frameId = window.setTimeout(tick, 320);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    // Draw initial sculpted cloth folds immediately
    syncScrollValue(0.016, true);
    renderer.render(scene, camera);
    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      geometry.dispose();
      material.dispose();
      activePbr.dispose();
      renderer.dispose();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    };
  }, [useStaticFallback]);

  return (
    <div
      data-testid="fullpage-fabric-backdrop"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#050505]"
    >
      {useStaticFallback ? (
        <div className="relative h-full w-full">
          <StudioImage
            src={BACKDROP_PLATE_SRC}
            alt=""
            titleFallback=""
            className="opacity-55"
          />
          <div className="absolute inset-0 bg-[#050505]/35" />
        </div>
      ) : (
        <div ref={mountRef} className="h-full w-full" />
      )}
    </div>
  );
});

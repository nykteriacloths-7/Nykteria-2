import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { computeMultiScaleFocusDepth } from '../../three/clothDetailMath';
import { MacroTextilePBRMaps } from '../../three/textileMaps';

interface MicroscopicThreadsProps {
  expansionRef: React.MutableRefObject<number>;
  maps: MacroTextilePBRMaps;
  isLowDetail: boolean;
}

export function MicroscopicThreads({
  expansionRef,
  maps,
  isLowDetail,
}: MicroscopicThreadsProps) {
  const groupRef = useRef<THREE.Group>(null);
  const fuzzMatRef = useRef<THREE.LineBasicMaterial | null>(null);
  const initialMapsRef = useRef(maps);

  const {
    primaryGeo,
    underGeo,
    primaryMat,
    underMat,
    fuzzGeo,
    fuzzMat,
  } = useMemo(() => {
    const baseMaps = initialMapsRef.current;
    const segs = isLowDetail ? 72 : 120;
    const pGeo = new THREE.PlaneGeometry(5.2, 5.2, segs, segs);

    // Organic luxury fabric drape wave + UV2 for ambient occlusion
    const pos = pGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const drapeZ =
        Math.sin(x * 1.45 + y * 0.7) * 0.082 +
        Math.cos(y * 1.85 - x * 0.5) * 0.052;
      pos.setZ(i, drapeZ);
    }
    pGeo.computeVertexNormals();
    pGeo.setAttribute('uv2', pGeo.attributes.uv);

    const uSegs = isLowDetail ? 32 : 56;
    const uGeo = new THREE.PlaneGeometry(5.4, 5.4, uSegs, uSegs);
    uGeo.setAttribute('uv2', uGeo.attributes.uv);

    const attachMultiScaleClothShader = (
      mat: THREE.MeshPhysicalMaterial,
      uniformPrefix: string,
      detailNormalTex: THREE.DataTexture,
      detailPackTex: THREE.DataTexture,
    ) => {
      mat.userData.uExpansion = { value: 0 };
      mat.userData.uFocusDist = { value: 2.1 };
      mat.userData.uDetailNormalMap = { value: detailNormalTex };
      mat.userData.uDetailPackMap = { value: detailPackTex };
      mat.customProgramCacheKey = () => `nykteria-8k-macro-v2-${uniformPrefix}`;

      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uExpansion = mat.userData.uExpansion;
        shader.uniforms.uFocusDist = mat.userData.uFocusDist;
        shader.uniforms.uDetailNormalMap = mat.userData.uDetailNormalMap;
        shader.uniforms.uDetailPackMap = mat.userData.uDetailPackMap;

        shader.vertexShader =
          `uniform float uExpansion;\nvarying float vRadialDist;\nvarying float vViewDepth;\nvarying vec2 vClothUv;\n` +
          shader.vertexShader;

        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          vClothUv = uv;
          vec2 portalOffset = transformed.xy - vec2(0.0, 0.14);
          float radialDist = length(portalOffset);
          vRadialDist = radialDist;
          vec2 radialDir = radialDist > 0.0001 ? portalOffset / radialDist : vec2(0.0, 1.0);
          transformed.xy += radialDir * (uExpansion * 0.26);
          float centerCup = 1.0 - smoothstep(0.0, 2.2, radialDist);
          transformed.z -= uExpansion * 0.18 * centerCup;
          `,
        );

        shader.vertexShader = shader.vertexShader.replace(
          '#include <project_vertex>',
          `
          #include <project_vertex>
          vViewDepth = -mvPosition.z;
          `,
        );

        shader.fragmentShader =
          `
          uniform float uExpansion;
          uniform float uFocusDist;
          uniform sampler2D uDetailNormalMap;
          uniform sampler2D uDetailPackMap;
          varying float vRadialDist;
          varying float vViewDepth;
          varying vec2 vClothUv;

          vec3 nykteriaApplyDetailNormal(vec3 eyePos, vec3 surfNorm, vec2 dUv, vec3 mapN, float strength) {
            vec3 q0 = dFdx(eyePos);
            vec3 q1 = dFdy(eyePos);
            vec2 st0 = dFdx(dUv);
            vec2 st1 = dFdy(dUv);
            vec3 N = normalize(surfNorm);
            vec3 q1perp = cross(q1, N);
            vec3 q0perp = cross(N, q0);
            vec3 T = q1perp * st0.x + q0perp * st1.x;
            vec3 B = q1perp * st0.y + q0perp * st1.y;
            float det = max(dot(T, T), dot(B, B));
            float scale = (det == 0.0) ? 0.0 : inversesqrt(det);
            vec3 tangentN = normalize(T * (mapN.x * strength * scale) + B * (mapN.y * strength * scale) + N);
            return tangentN;
          }
          ` + shader.fragmentShader;

        // Single texture2D(uDetailPackMap) fetch per fragment, reused across albedo, roughness & AO/aperture
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
          #include <map_fragment>
          vec2 nykDetailUv = mat2(0.9816, -0.1908, 0.1908, 0.9816) * (vClothUv * 17.5);
          vec3 nykDetailPack = texture2D(uDetailPackMap, nykDetailUv).rgb;
          float nykCloseLod = smoothstep(2.45, 0.42, vViewDepth);
          float fibrilGain = mix(1.0, 0.58 + nykDetailPack.r * 0.78, nykCloseLod * 0.92);
          diffuseColor.rgb *= fibrilGain;
          `,
        );

        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `
          #include <roughnessmap_fragment>
          roughnessFactor = clamp(mix(roughnessFactor, roughnessFactor * 0.55 + nykDetailPack.g * 0.45, nykCloseLod * 0.75), 0.74, 0.98);
          `,
        );

        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <normal_fragment_maps>',
          `
          #include <normal_fragment_maps>
          vec3 nykDetailN = texture2D(uDetailNormalMap, nykDetailUv).xyz * 2.0 - 1.0;
          float nykNormalLod = 0.20 + nykCloseLod * 0.88;
          normal = nykteriaApplyDetailNormal(-vViewPosition, normal, nykDetailUv, nykDetailN, nykNormalLod * 1.15);
          `,
        );

        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <dithering_fragment>',
          `
          #include <dithering_fragment>
          float nykAo = nykDetailPack.b;
          gl_FragColor.rgb *= mix(1.0, 0.64 + nykAo * 0.42, nykCloseLod * 0.82);

          float farFalloff = smoothstep(1.25, 3.4, abs(vViewDepth - uFocusDist));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 0.48, farFalloff * 0.55);

          float holeRadius = max(0.0, uExpansion - 0.22) * 0.58;
          float fiberNoise = (nykDetailPack.r - 0.5) * 0.085 + (nykAo - 0.5) * 0.055;
          float apertureAlpha = uExpansion <= 0.225
            ? 1.0
            : smoothstep(holeRadius - 0.055, holeRadius + 0.085, vRadialDist + fiberNoise);
          float globalFade = 1.0 - smoothstep(0.72, 0.94, uExpansion);
          gl_FragColor.a *= apertureAlpha * globalFade;
          if (gl_FragColor.a < 0.03) discard;
          `,
        );
      };
    };

    const pMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: baseMaps.albedoMap,
      normalMap: baseMaps.normalMap,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: baseMaps.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      aoMap: baseMaps.aoMap,
      aoMapIntensity: 0.96,
      displacementMap: baseMaps.displacementMap,
      displacementScale: 0.014,
      displacementBias: -0.007,
      sheen: 0.58,
      sheenRoughness: 0.76,
      sheenColor: new THREE.Color('#6b7280'),
      transparent: true,
      side: THREE.DoubleSide,
    });
    attachMultiScaleClothShader(
      pMat,
      'primary',
      baseMaps.detailNormalMap,
      baseMaps.detailPackMap,
    );

    const uMat = new THREE.MeshPhysicalMaterial({
      color: '#18181b',
      map: baseMaps.albedoMap,
      normalMap: baseMaps.normalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: baseMaps.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      aoMap: baseMaps.aoMap,
      aoMapIntensity: 1.0,
      sheen: 0.34,
      sheenRoughness: 0.82,
      sheenColor: new THREE.Color('#3f3f46'),
      transparent: true,
      side: THREE.DoubleSide,
    });
    attachMultiScaleClothShader(
      uMat,
      'under',
      baseMaps.detailNormalMap,
      baseMaps.detailPackMap,
    );

    const fiberCount = isLowDetail ? 220 : 440;
    const segmentsPerFiber = 3;
    const positions = new Float32Array(fiberCount * segmentsPerFiber * 2 * 3);
    let ptr = 0;

    for (let i = 0; i < fiberCount; i++) {
      const angle = i * 2.3999632;
      const rad = 0.04 + Math.sqrt((i + 0.5) / fiberCount) * 1.95;
      const bx = Math.cos(angle) * rad;
      const by = Math.sin(angle) * rad;
      const bz =
        0.012 +
        Math.sin(bx * 1.45 + by * 0.7) * 0.082 +
        Math.cos(by * 1.85 - bx * 0.5) * 0.052;

      const tilt = (((i * 37) % 100) / 100) * Math.PI * 2;
      const curl = (((i * 23) % 100) / 100 - 0.5) * 1.3;
      const len = 0.014 + (((i * 19) % 100) / 100) * 0.028;

      const x1 = bx + Math.cos(tilt) * len * 0.34;
      const y1 = by + Math.sin(tilt) * len * 0.34;
      const z1 = bz + len * 0.42;

      const x2 = x1 + Math.cos(tilt + curl * 0.6) * len * 0.36;
      const y2 = y1 + Math.sin(tilt + curl * 0.6) * len * 0.36;
      const z2 = z1 + len * 0.32;

      const x3 = x2 + Math.cos(tilt + curl * 1.35) * len * 0.32;
      const y3 = y2 + Math.sin(tilt + curl * 1.35) * len * 0.32;
      const z3 = z2 + len * 0.14;

      positions[ptr++] = bx;
      positions[ptr++] = by;
      positions[ptr++] = bz;
      positions[ptr++] = x1;
      positions[ptr++] = y1;
      positions[ptr++] = z1;

      positions[ptr++] = x1;
      positions[ptr++] = y1;
      positions[ptr++] = z1;
      positions[ptr++] = x2;
      positions[ptr++] = y2;
      positions[ptr++] = z2;

      positions[ptr++] = x2;
      positions[ptr++] = y2;
      positions[ptr++] = z2;
      positions[ptr++] = x3;
      positions[ptr++] = y3;
      positions[ptr++] = z3;
    }

    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const fMat = new THREE.LineBasicMaterial({
      color: '#71717a',
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    });

    return {
      primaryGeo: pGeo,
      underGeo: uGeo,
      primaryMat: pMat,
      underMat: uMat,
      fuzzGeo: fGeo,
      fuzzMat: fMat,
    };
  }, [isLowDetail]);

  // Swap textile textures in-place on existing materials: ZERO geometry rebuild or shader recompilation
  useEffect(() => {
    primaryMat.map = maps.albedoMap;
    primaryMat.normalMap = maps.normalMap;
    primaryMat.roughnessMap = maps.roughnessMap;
    primaryMat.aoMap = maps.aoMap;
    primaryMat.displacementMap = maps.displacementMap;
    primaryMat.userData.uDetailNormalMap.value = maps.detailNormalMap;
    primaryMat.userData.uDetailPackMap.value = maps.detailPackMap;

    underMat.map = maps.albedoMap;
    underMat.normalMap = maps.normalMap;
    underMat.roughnessMap = maps.roughnessMap;
    underMat.aoMap = maps.aoMap;
    underMat.userData.uDetailNormalMap.value = maps.detailNormalMap;
    underMat.userData.uDetailPackMap.value = maps.detailPackMap;
  }, [maps, primaryMat, underMat]);

  fuzzMatRef.current = fuzzMat;

  useEffect(() => {
    return () => {
      primaryGeo.dispose();
      underGeo.dispose();
      primaryMat.dispose();
      underMat.dispose();
      fuzzGeo.dispose();
      fuzzMat.dispose();
    };
  }, [primaryGeo, underGeo, primaryMat, underMat, fuzzGeo, fuzzMat]);

  useFrame(({ camera }) => {
    const expansion = expansionRef.current;

    if (groupRef.current) {
      groupRef.current.visible = expansion < 0.985;
    }

    const focusDepth = computeMultiScaleFocusDepth(camera.position.z, -0.25);

    if (primaryMat.userData.uExpansion) {
      primaryMat.userData.uExpansion.value = expansion;
      primaryMat.userData.uFocusDist.value = focusDepth;
    }

    if (underMat.userData.uExpansion) {
      underMat.userData.uExpansion.value = Math.min(1, expansion * 1.12);
      underMat.userData.uFocusDist.value = focusDepth + 0.14;
    }

    if (fuzzMatRef.current) {
      fuzzMatRef.current.opacity = Math.max(0, (1 - expansion * 1.35) * 0.26);
    }
  });

  return (
    <group
      ref={groupRef}
      position={[0, 0.05, -0.25]}
      rotation={[-0.38, 0.08, 0.04]}
      name="MacroCottonTextile"
    >
      <mesh
        geometry={primaryGeo}
        material={primaryMat}
        castShadow
        receiveShadow
      />
      <mesh
        position={[0.04, -0.04, -0.14]}
        geometry={underGeo}
        material={underMat}
      />
      <lineSegments geometry={fuzzGeo} material={fuzzMat} />
    </group>
  );
}

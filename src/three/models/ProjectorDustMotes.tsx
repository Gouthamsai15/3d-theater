import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

interface ProjectorDustMotesProps {
  origins: ReadonlyArray<[number, number, number]>;
  screenPosition: [number, number, number];
  screenWidth: number;
  screenHeight: number;
  scaleX: number;
  scaleY: number;
  screenCurvature: number;
  verticalCurvature?: number;
  screenLightTex: THREE.Texture;
  opacityRef: React.MutableRefObject<number>;
  countPerBeam?: number;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * GPU-animated airborne dust motes strictly bounded inside each projector beam frustum.
 * Every mote samples the live downsampled movie light texture at its exact screen-space ray UV
 * so particles shimmer naturally only inside bright movie rays and adopt real frame colors.
 */
export const ProjectorDustMotes: React.FC<ProjectorDustMotesProps> = ({
  origins,
  screenPosition,
  screenWidth,
  screenHeight,
  scaleX,
  scaleY,
  screenCurvature,
  verticalCurvature = 0,
  screenLightTex,
  opacityRef,
  countPerBeam = 260,
}) => {
  const matRef = useRef<THREE.ShaderMaterial | null>(null);
  const elapsedRef = useRef(0);

  const geometry = useMemo(() => {
    const safeCount = Math.max(0, countPerBeam);
    const total = origins.length * safeCount;
    const positions = new Float32Array(total * 3);
    const aBeamUv = new Float32Array(total * 2);
    const aBeamT = new Float32Array(total);
    const aSeed = new Float32Array(total * 3); // x: size, y: phase, z: speed

    const halfW = screenWidth * scaleX * 0.46;
    const halfH = screenHeight * scaleY * 0.46;
    let idx = 0;

    for (let oi = 0; oi < origins.length; oi++) {
      const origin = origins[oi];
      const rng = seededRand(1937 + oi * 7919);

      for (let i = 0; i < safeCount; i++) {
        // Bias motes slightly closer to the mid-throw where beam volume reads strongest
        const u = 0.06 + rng() * 0.88;
        const v = 0.06 + rng() * 0.88;
        const t = 0.05 + Math.pow(rng(), 0.88) * 0.72;

        // Curved screen target matching CinemaScreen frustum projection
        const localX = (u * 2 - 1) * halfW;
        const localY = (v * 2 - 1) * halfH;
        const curveZ =
          screenCurvature > 0
            ? (localX * localX) / Math.max(4, screenCurvature * screenWidth) * 0.35
            : 0;
        const vCurveZ =
          verticalCurvature > 0
            ? (localY * localY) / Math.max(4, verticalCurvature * screenHeight) * 0.25
            : 0;

        const targetX = screenPosition[0] + localX;
        const targetY = screenPosition[1] + localY;
        const targetZ = screenPosition[2] + curveZ + vCurveZ;

        positions[idx * 3] = THREE.MathUtils.lerp(origin[0], targetX, t);
        positions[idx * 3 + 1] = THREE.MathUtils.lerp(origin[1], targetY, t);
        positions[idx * 3 + 2] = THREE.MathUtils.lerp(origin[2], targetZ, t);

        aBeamUv[idx * 2] = u;
        aBeamUv[idx * 2 + 1] = v;
        aBeamT[idx] = t;

        // Mix tiny fine specks with rare larger glowing motes
        const sizeRoll = rng();
        aSeed[idx * 3] = sizeRoll > 0.92 ? 1.8 + rng() * 1.4 : 0.75 + rng() * 0.95;
        aSeed[idx * 3 + 1] = rng() * Math.PI * 2;
        aSeed[idx * 3 + 2] = 0.35 + rng() * 0.85;
        idx++;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aBeamUv', new THREE.BufferAttribute(aBeamUv, 2));
    geo.setAttribute('aBeamT', new THREE.BufferAttribute(aBeamT, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 3));
    geo.computeBoundingSphere();
    return geo;
  }, [origins, screenPosition, screenWidth, screenHeight, scaleX, scaleY, screenCurvature, verticalCurvature, countPerBeam]);

  const material = useMemo(() => {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uScreenLightTex: { value: screenLightTex },
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uPixelRatio: { value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1 },
      },
      vertexShader: /* glsl */ `
        attribute vec2 aBeamUv;
        attribute float aBeamT;
        attribute vec3 aSeed;
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec2 vBeamUv;
        varying float vFade;
        varying float vTwinkle;

        void main() {
          vBeamUv = aBeamUv;
          float phase = aSeed.y;
          float spd = aSeed.z;

          // Slow curl-like thermal air convection inside the theater beam
          vec3 drifted = position;
          drifted.x += sin(uTime * 0.24 * spd + phase) * 0.22 + cos(uTime * 0.13 + drifted.z * 0.45) * 0.08;
          drifted.y += cos(uTime * 0.19 * spd + phase * 1.37) * 0.18 + sin(uTime * 0.11 + drifted.x * 0.6) * 0.06;
          drifted.z += sin(uTime * 0.17 * spd + phase * 0.73) * 0.14;

          vec4 mvPos = modelViewMatrix * vec4(drifted, 1.0);
          gl_Position = projectionMatrix * mvPos;

          float dist = max(1.2, -mvPos.z);
          // Fade smoothly near projector lens and before reaching the screen surface
          vFade = smoothstep(0.05, 0.16, aBeamT) * (1.0 - smoothstep(0.45, 0.78, aBeamT));
          // Gentle optical scintillation as dust rotates through the beam
          vTwinkle = 0.42 + 0.58 * pow(0.5 + 0.5 * sin(uTime * (0.9 + spd * 1.1) + phase * 3.1), 2.0);

          float baseSize = aSeed.x * (22.0 / dist) * uPixelRatio;
          gl_PointSize = clamp(baseSize, 1.15, 6.2);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uScreenLightTex;
        uniform float uOpacity;
        varying vec2 vBeamUv;
        varying float vFade;
        varying float vTwinkle;

        void main() {
          if (uOpacity <= 0.002) discard;

          vec2 p = gl_PointCoord - vec2(0.5);
          float d2 = dot(p, p);
          if (d2 > 0.25) discard;

          vec3 enc = texture2D(uScreenLightTex, clamp(vBeamUv, 0.02, 0.98)).rgb;
          vec3 rayCol = pow(max(enc, vec3(1e-4)), vec3(2.2));
          float lum = dot(rayCol, vec3(0.2126, 0.7152, 0.0722));
          if (lum < 0.008) discard;

          // Soft Airy-disc bokeh mote profile
          float core = exp(-d2 * 19.0);
          float alpha = core * vFade * vTwinkle * uOpacity * smoothstep(0.008, 0.16, lum) * 1.85;
          gl_FragColor = vec4(rayCol * 1.35 + vec3(0.04, 0.045, 0.055) * lum, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    matRef.current = mat;
    return mat;
  }, [screenLightTex]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    elapsedRef.current += dt;
    if (matRef.current) {
      matRef.current.uniforms.uScreenLightTex.value = screenLightTex;
      matRef.current.uniforms.uTime.value = elapsedRef.current;
      matRef.current.uniforms.uOpacity.value = Math.min(1, opacityRef.current * 4.2);
    }
  });

  return (
    <points
      geometry={geometry}
      material={material}
      renderOrder={6}
      frustumCulled={false}
      userData={{ noAo: true, noCameraCollide: true }}
    />
  );
};

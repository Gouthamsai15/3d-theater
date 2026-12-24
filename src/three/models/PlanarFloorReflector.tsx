import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

interface PlanarFloorReflectorProps {
  width: number;
  depth: number;
  position: [number, number, number];
  reflectivity?: number;
  roughBlur?: number;
  tintColor?: string;
  textureSize?: number;
}

const PLANAR_FLOOR_SHADER = {
  name: 'PlanarFloorReflectionShader',
  uniforms: {
    color: { value: null as THREE.Color | null },
    tDiffuse: { value: null as THREE.Texture | null },
    textureMatrix: { value: null as THREE.Matrix4 | null },
    uReflectivity: { value: 0.32 },
    uBlurSpread: { value: 0.008 },
    uTint: { value: new THREE.Color('#dbe6f6') },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec2 vQuadUv;
    varying vec3 vWorldPos;

    #include <common>
    #include <logdepthbuf_pars_vertex>

    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vQuadUv = uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      #include <logdepthbuf_vertex>
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float uReflectivity;
    uniform float uBlurSpread;
    uniform vec3 uTint;
    varying vec4 vUv;
    varying vec2 vQuadUv;
    varying vec3 vWorldPos;

    #include <logdepthbuf_pars_fragment>

    float floorHash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float floorNoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(floorHash(i), floorHash(i + vec2(1.0, 0.0)), u.x),
        mix(floorHash(i + vec2(0.0, 1.0)), floorHash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    void main() {
      #include <logdepthbuf_fragment>

      vec2 wpXZ = vWorldPos.xz;
      float macroGrain = floorNoise(wpXZ * 1.15);
      float microGrain = floorNoise(wpXZ * 7.8);
      vec2 ripple = (vec2(microGrain, macroGrain) - 0.5) * (uBlurSpread * 0.95);

      vec2 projUv = (vUv.xy / max(vUv.w, 1e-4)) + ripple;
      float camDist = length(cameraPosition - vWorldPos);
      float blurScale = mix(0.68, 1.62, clamp(camDist / 22.0, 0.0, 1.0));
      float localRough = mix(0.76, 1.28, macroGrain);
      vec2 o = vec2(uBlurSpread * blurScale * localRough, uBlurSpread * 1.55 * blurScale * localRough);
      vec3 c0 = texture2D(tDiffuse, clamp(projUv, 0.002, 0.998)).rgb;
      vec3 c1 = texture2D(tDiffuse, clamp(projUv + vec2(-o.x, o.y), 0.002, 0.998)).rgb;
      vec3 c2 = texture2D(tDiffuse, clamp(projUv + vec2(o.x, -o.y), 0.002, 0.998)).rgb;
      vec3 c3 = texture2D(tDiffuse, clamp(projUv + vec2(-o.x, -o.y), 0.002, 0.998)).rgb;
      vec3 c4 = texture2D(tDiffuse, clamp(projUv + vec2(o.x, o.y), 0.002, 0.998)).rgb;
      vec3 c5 = texture2D(tDiffuse, clamp(projUv + vec2(0.0, o.y * 1.48), 0.002, 0.998)).rgb;
      vec3 c6 = texture2D(tDiffuse, clamp(projUv + vec2(0.0, -o.y * 1.48), 0.002, 0.998)).rgb;
      vec3 refCol = (c0 * 0.28 + (c1 + c2 + c3 + c4 + c5 + c6) * 0.12) * color * uTint;

      vec3 viewDir = normalize(cameraPosition - vWorldPos);
      float ndotv = clamp(dot(viewDir, vec3(0.0, 1.0, 0.0)), 0.0, 1.0);
      float fresnel = mix(0.24, 1.0, pow(1.0 - ndotv, 2.35));

      // Subtle architectural tile/slab joint breakup so large floors never read as one flat glass sheet
      vec2 slabGrid = abs(fract(wpXZ * 0.42 + 0.5) - 0.5);
      float slabMask = mix(0.84, 1.0, smoothstep(0.0, 0.022, min(slabGrid.x, slabGrid.y)));
      float roughnessFade = mix(0.86, 1.06, 1.0 - macroGrain);

      float edgeMask =
        smoothstep(0.0, 0.08, vQuadUv.x) *
        smoothstep(1.0, 0.92, vQuadUv.x) *
        smoothstep(0.0, 0.06, vQuadUv.y) *
        smoothstep(1.0, 0.84, vQuadUv.y);

      float lum = dot(refCol, vec3(0.2126, 0.7152, 0.0722));
      float alpha = clamp(uReflectivity * fresnel * edgeMask * slabMask * roughnessFade * smoothstep(0.004, 0.08, lum + 0.02), 0.0, 0.64);
      if (alpha < 0.003) discard;

      gl_FragColor = vec4(min(refCol, vec3(1.65)), alpha);

      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

export const PlanarFloorReflector: React.FC<PlanarFloorReflectorProps> = ({
  width,
  depth,
  position,
  reflectivity = 0.34,
  roughBlur = 0.006,
  tintColor = '#dce8fa',
  textureSize = 512,
}) => {
  const safeW = Math.max(0.5, width);
  const safeD = Math.max(0.5, depth);

  const { reflector, geo } = useMemo(() => {
    const planeGeo = new THREE.PlaneGeometry(safeW, safeD);
    const ref = new Reflector(planeGeo, {
      color: 0xffffff,
      textureWidth: textureSize,
      textureHeight: textureSize,
      clipBias: 0.003,
      multisample: 0,
      shader: PLANAR_FLOOR_SHADER,
    });

    const mat = ref.material as THREE.ShaderMaterial;
    mat.transparent = true;
    mat.depthWrite = false;
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -1;
    mat.polygonOffsetUnits = -1;
    mat.uniforms.uReflectivity.value = reflectivity;
    mat.uniforms.uBlurSpread.value = roughBlur;
    mat.uniforms.uTint.value.set(tintColor);

    ref.rotation.x = -Math.PI / 2;
    ref.renderOrder = 2;
    ref.userData.noCameraCollide = true;
    ref.userData.noAo = true;

    return { reflector: ref, geo: planeGeo };
  }, [safeW, safeD, textureSize]);

  useEffect(() => {
    const mat = reflector.material as THREE.ShaderMaterial;
    mat.uniforms.uReflectivity.value = reflectivity;
    mat.uniforms.uBlurSpread.value = roughBlur;
    mat.uniforms.uTint.value.set(tintColor);
  }, [reflector, reflectivity, roughBlur, tintColor]);

  useEffect(() => {
    return () => {
      reflector.dispose();
      geo.dispose();
    };
  }, [reflector, geo]);

  return <primitive object={reflector} position={position} />;
};

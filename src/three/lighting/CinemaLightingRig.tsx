import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { AuditoriumLightingPreset, FourDxWallLedTheme, ShowState, TheaterConfiguration } from '../../types/cinema';
import { CINEMA_SCREEN_LAYER, ScreenBounceSample } from '../models/CinemaScreen';
import { buildCinemaEnvironmentScene } from './cinemaEnvironment';

const NEUTRAL_WALL_FILL_TINT = new THREE.Color('#eae6f2');

interface CinemaLightingRigProps {
  config: TheaterConfiguration;
  showState: ShowState;
  openLightingPreset?: AuditoriumLightingPreset;
  isPaused?: boolean;
  isFullscreen?: boolean;
  isSoftwareGl: boolean;
  onLightFactorChange?: (factor: number) => void;
  fourDxFlashRef?: React.MutableRefObject<{ level: number; color: string }>;
  screenBounceRef?: React.MutableRefObject<ScreenBounceSample>;
  screenReflectionBrightness?: number;
  effectLightIntensity?: number;
  wallLedTheme?: FourDxWallLedTheme;
}

export const CinemaLightingRig: React.FC<CinemaLightingRigProps> = ({
  config,
  showState,
  openLightingPreset = 'doors_open',
  isPaused = false,
  isFullscreen = false,
  isSoftwareGl,
  onLightFactorChange,
  fourDxFlashRef,
  screenBounceRef,
  screenReflectionBrightness = 1,
  effectLightIntensity,
  wallLedTheme,
}) => {
  const { lightingProfile, auditoriumWidth, auditoriumLength, auditoriumHeight, screenPosition } = config;
  const { scene, gl } = useThree();

  const isCobaltVeil = config.sideLightStyle === 'cobalt_veil_laser_recess';
  const isCobaltVeil650 = config.theaterId === 'dolby_cobalt_veil_650';
  const isKakatiyaDolby = config.sideLightStyle === 'telugu_kakatiya_dolby';
  const isDeccanDolby = config.sideLightStyle === 'deccan_basalt_monsoon';
  const isTreeOfLifeImax = config.sideLightStyle === 'imax_tree_of_life';
  const isSovereign2d = config.sideLightStyle === 'sovereign_wave_mandap';
  const isVioletWave = config.sideLightStyle === 'violet_zigzag_waves';
  const isInfinityVision = config.sideLightStyle === 'infinity_vision_horizon';
  const isAmberTriad = config.sideLightStyle === 'amber_atrium_ribs';
  const isAzureTriad = config.sideLightStyle === 'azure_prism_facets';
  const isEmeraldTriad = config.sideLightStyle === 'emerald_loft_louvers';
  const isMultiplexTriad = isAmberTriad || isAzureTriad || isEmeraldTriad;
  const isZeroShineHall = isVioletWave || isInfinityVision || isMultiplexTriad;
  const isKinetic4dx = config.sideLightStyle === 'kinetic_slate_baffles_4dx';
  const isBeach = config.environmentProfile.architectureStyle === 'beach';
  const isBioluminescentBeach = config.theaterId === 'beach_bioluminescent';

  const ambientRef = useRef<THREE.HemisphereLight>(null);
  const mainCeilingRef = useRef<THREE.DirectionalLight>(null);
  const wallFillLeftRef = useRef<THREE.DirectionalLight>(null);
  const wallFillRightRef = useRef<THREE.DirectionalLight>(null);
  const screenGlowRef = useRef<THREE.PointLight>(null);
  const screenHallBounceRef = useRef<THREE.PointLight>(null);
  const houseSpotRef = useRef<THREE.SpotLight>(null);
  const houseSpotTarget = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(0, 1.4, -auditoriumLength * 0.08);
    return obj;
  }, [auditoriumLength]);

  const lightFactorRef = useRef(1);
  const lastShadowFactorRef = useRef(-1);

  // Procedural theater-matched HDR environment reflections (replaces generic white RoomEnvironment)
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const { envScene, dispose } = buildCinemaEnvironmentScene(config);
    const rt = pmrem.fromScene(envScene, 0.035);
    scene.environment = rt.texture;
    scene.environmentIntensity = isZeroShineHall ? 0 : isBeach ? 0.32 : 0.48;
    // Calibrate Infinity Vision laser / Passive 3D projection tone-mapping
    const prevExposure = gl.toneMappingExposure;
    if (isInfinityVision || isAzureTriad) {
      gl.toneMappingExposure = 0.96;
    } else {
      gl.toneMappingExposure = 1.05;
    }
    return () => {
      gl.toneMappingExposure = prevExposure;
      scene.environment = null;
      rt.dispose();
      dispose();
      pmrem.dispose();
    };
  }, [gl, scene, config, isBeach, isZeroShineHall, isInfinityVision, isAzureTriad]);

  useEffect(() => {
    if (houseSpotRef.current) {
      houseSpotRef.current.target = houseSpotTarget;
    }
  }, [houseSpotTarget]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.25);

    const openPresetFactor =
      openLightingPreset === 'feature_blackout'
        ? 0.0
        : openLightingPreset === 'pre_show_dim'
          ? 0.34
          : 1.0;

    // Lights stay ON/preset-tuned when auditorium is open, full when completed or paused, OFF when actively playing
    const targetFactor =
      showState === 'AUDITORIUM_OPEN'
        ? openPresetFactor
        : showState === 'SHOW_COMPLETED' || (showState === 'SHOW_PLAYING' && isPaused)
          ? 1.0
          : showState === 'SHOW_STARTING'
            ? 0.1
            : 0.0;

    const dampSpeed = showState === 'SHOW_STARTING' ? 2.2 : targetFactor >= 0.99 ? 2.8 : 3.4;
    lightFactorRef.current = THREE.MathUtils.damp(lightFactorRef.current, targetFactor, dampSpeed, dt);
    const f = lightFactorRef.current < 0.004 && targetFactor === 0 ? 0 : lightFactorRef.current;

    if (onLightFactorChange) {
      onLightFactorChange(f);
    }

    const bounce = screenBounceRef?.current ?? { r: 0.72, g: 0.8, b: 0.95, luminance: 0.25 };

    // Keep subtle live screen-luminance IBL floor during playback so brass, leather & glass retain real movie glints
    // (disabled completely in zero-shine matte Violet Wave 342)
    const baseEnv = isZeroShineHall ? 0 : isBeach ? 0.32 : 0.48;
    const screenIblFloor =
      !isZeroShineHall && showState === 'SHOW_PLAYING' && !isPaused
        ? THREE.MathUtils.clamp(bounce.luminance * screenReflectionBrightness * (isBeach ? 0.07 : 0.14), 0, isBeach ? 0.09 : 0.16)
        : 0;
    scene.environmentIntensity = Math.min(0.65, f * baseEnv + screenIblFloor);

    // Update shadow maps ONLY when theater lighting changes meaningfully (never every frame!)
    if (gl.shadowMap.enabled) {
      const shouldRedraw =
        !isSoftwareGl &&
        (Math.abs(f - lastShadowFactorRef.current) > 0.12 || lastShadowFactorRef.current < 0);
      if (gl.shadowMap.autoUpdate) {
        gl.shadowMap.autoUpdate = false;
      }
      if (shouldRedraw && (f > 0.02 || isBioluminescentBeach)) {
        lastShadowFactorRef.current = f;
        gl.shadowMap.needsUpdate = true;
      }
    }

    const flashLevel = config.supports4dxEffects ? (fourDxFlashRef?.current.level ?? 0) : 0;
    const flashColor = fourDxFlashRef?.current.color ?? '#7dd3fc';

    const fxScale = isKinetic4dx && effectLightIntensity !== undefined ? 0.25 + effectLightIntensity * 1.15 : 1;
    const kineticWallColor =
      wallLedTheme === 'storm'
        ? '#60a5fa'
        : wallLedTheme === 'action'
          ? '#f97316'
          : wallLedTheme === 'underwater'
            ? '#22d3ee'
            : '#8eeae8';

    if (ambientRef.current) {
      const swBoost = isSoftwareGl ? 1.48 : 1.24;
      if (isBioluminescentBeach) {
        ambientRef.current.intensity = 0.014 + f * lightingProfile.ambientOpenIntensity;
      } else if (isBeach) {
        ambientRef.current.intensity = 0.004 + f * lightingProfile.ambientOpenIntensity;
      } else {
        ambientRef.current.intensity = 0.003 + f * lightingProfile.ambientOpenIntensity * swBoost * (isKinetic4dx ? 0.45 + fxScale * 0.55 : 1);
      }
    }
    if (mainCeilingRef.current) {
      if (isBioluminescentBeach) {
        // Crisp cool silver moonlight illuminating dune ridges even in cinema mode
        mainCeilingRef.current.intensity = 0.34 + f * 0.44;
      } else if (isBeach) {
        mainCeilingRef.current.intensity = 0.035 + f * lightingProfile.mainOpenIntensity;
      } else {
        const mainBoost = isSoftwareGl ? 1.48 : 1.2;
        mainCeilingRef.current.intensity = f * lightingProfile.mainOpenIntensity * mainBoost * (isKinetic4dx ? 0.5 + fxScale * 0.5 : 1);
      }
    }
    if (wallFillLeftRef.current) {
      if (isBeach) {
        wallFillLeftRef.current.intensity = f * lightingProfile.wallOpenIntensity * 0.28;
      } else if (isCobaltVeil) {
        wallFillLeftRef.current.intensity = f * 0.44;
        wallFillLeftRef.current.color.set(isCobaltVeil650 ? '#ffd0a1' : '#ffdcb4');
      } else if (isKakatiyaDolby) {
        wallFillLeftRef.current.intensity = f * 0.46;
        wallFillLeftRef.current.color.set('#ffd59e');
      } else if (isDeccanDolby) {
        wallFillLeftRef.current.intensity = f * 0.62;
        wallFillLeftRef.current.color.set('#96e2c8');
      } else if (isTreeOfLifeImax) {
        wallFillLeftRef.current.intensity = f * 0.58;
        wallFillLeftRef.current.color.set('#ffdcb0');
      } else if (isSovereign2d) {
        wallFillLeftRef.current.intensity = f * 0.56;
        wallFillLeftRef.current.color.set('#ffd8a3');
      } else if (isVioletWave) {
        wallFillLeftRef.current.intensity = f * 0.72;
        wallFillLeftRef.current.color.set(
          config.theaterId === 'dolby_crimson_wave' ? '#fecdd3' : '#f5d0fe',
        );
      } else if (isInfinityVision) {
        wallFillLeftRef.current.intensity = f * 0.56;
        wallFillLeftRef.current.color.set('#efe2cb');
      } else if (isAmberTriad) {
        wallFillLeftRef.current.intensity = f * 0.82;
        wallFillLeftRef.current.color.set('#ffe0b5');
      } else if (isAzureTriad) {
        wallFillLeftRef.current.intensity = f * 0.78;
        wallFillLeftRef.current.color.set('#e2f0ff');
      } else if (isEmeraldTriad) {
        wallFillLeftRef.current.intensity = f * 0.78;
        wallFillLeftRef.current.color.set('#f2ead8');
      } else if (isKinetic4dx) {
        wallFillLeftRef.current.intensity = f * 0.72 * fxScale;
        wallFillLeftRef.current.color.set(kineticWallColor).lerp(NEUTRAL_WALL_FILL_TINT, 0.35);
      } else {
        wallFillLeftRef.current.intensity =
          f * lightingProfile.wallOpenIntensity * 0.34 + flashLevel * 0.85;
        wallFillLeftRef.current.color
          .set(flashLevel > 0.05 ? flashColor : lightingProfile.wallColor)
          .lerp(NEUTRAL_WALL_FILL_TINT, flashLevel > 0.05 ? 0.15 : 0.48);
      }
    }
    if (wallFillRightRef.current) {
      if (isBeach) {
        wallFillRightRef.current.intensity = f * lightingProfile.wallOpenIntensity * 0.26;
      } else if (isCobaltVeil) {
        wallFillRightRef.current.intensity = f * 0.38;
        wallFillRightRef.current.color.set(isCobaltVeil650 ? '#a7f3d0' : '#cbbcf6');
      } else if (isKakatiyaDolby) {
        wallFillRightRef.current.intensity = f * 0.46;
        wallFillRightRef.current.color.set('#ffd59e');
      } else if (isDeccanDolby) {
        wallFillRightRef.current.intensity = f * 0.62;
        wallFillRightRef.current.color.set('#aee2ee');
      } else if (isTreeOfLifeImax) {
        wallFillRightRef.current.intensity = f * 0.58;
        wallFillRightRef.current.color.set('#ffdcb0');
      } else if (isSovereign2d) {
        wallFillRightRef.current.intensity = f * 0.54;
        wallFillRightRef.current.color.set('#e5d2f2');
      } else if (isVioletWave) {
        wallFillRightRef.current.intensity = f * 0.68;
        wallFillRightRef.current.color.set(
          config.theaterId === 'dolby_crimson_wave' ? '#fda4af' : '#e9d5ff',
        );
      } else if (isInfinityVision) {
        wallFillRightRef.current.intensity = f * 0.54;
        wallFillRightRef.current.color.set('#e5d5bc');
      } else if (isAmberTriad) {
        wallFillRightRef.current.intensity = f * 0.8;
        wallFillRightRef.current.color.set('#ffd8a3');
      } else if (isAzureTriad) {
        wallFillRightRef.current.intensity = f * 0.76;
        wallFillRightRef.current.color.set('#d5e9ff');
      } else if (isEmeraldTriad) {
        wallFillRightRef.current.intensity = f * 0.76;
        wallFillRightRef.current.color.set('#e8dfc8');
      } else if (isKinetic4dx) {
        wallFillRightRef.current.intensity = f * 0.7 * fxScale;
        wallFillRightRef.current.color.set(kineticWallColor).lerp(NEUTRAL_WALL_FILL_TINT, 0.35);
      } else {
        wallFillRightRef.current.intensity =
          f * lightingProfile.wallOpenIntensity * 0.32 + flashLevel * 0.85;
        wallFillRightRef.current.color
          .set(flashLevel > 0.05 ? flashColor : lightingProfile.wallColor)
          .lerp(NEUTRAL_WALL_FILL_TINT, flashLevel > 0.05 ? 0.15 : 0.48);
      }
    }

    if (screenGlowRef.current) {
      const openGlowScale =
        showState === 'AUDITORIUM_OPEN' && openLightingPreset === 'feature_blackout'
          ? 0.25
          : showState === 'AUDITORIUM_OPEN' && openLightingPreset === 'pre_show_dim'
            ? 0.72
            : 1.0;
      const targetScreenLight = isBeach
        ? showState === 'SHOW_PLAYING'
          ? 0
          : lightingProfile.screenGlowStrength * 0.42 * screenReflectionBrightness * openGlowScale
        : (showState === 'SHOW_PLAYING'
            ? flashLevel * 6
            : showState === 'SHOW_STARTING'
              ? lightingProfile.screenGlowStrength * (isVioletWave ? 0.38 : 1.1)
              : lightingProfile.screenGlowStrength * (isVioletWave ? 0.25 : 0.55) * openGlowScale) * screenReflectionBrightness;
      screenGlowRef.current.intensity = THREE.MathUtils.damp(
        screenGlowRef.current.intensity,
        targetScreenLight,
        3.5,
        dt,
      );
      screenGlowRef.current.color.setRGB(bounce.r, bounce.g, bounce.b);
    }

    if (screenHallBounceRef.current) {
      screenHallBounceRef.current.intensity = THREE.MathUtils.damp(
        screenHallBounceRef.current.intensity,
        0,
        3.5,
        dt,
      );
    }

    // Soft overhead architectural spot pool casting crisp micro-shadows during house-lights-up
    if (houseSpotRef.current) {
      const targetSpot = !isBeach && !isSoftwareGl ? f * (14.0 + lightingProfile.mainOpenIntensity * 8.0) : 0;
      houseSpotRef.current.intensity = THREE.MathUtils.damp(
        houseSpotRef.current.intensity,
        targetSpot,
        3.2,
        dt,
      );
      houseSpotTarget.updateMatrixWorld();
    }
  });

  const bgColor = isBioluminescentBeach
    ? '#03071e'
    : isBeach
      ? '#0b1426'
      : '#030305';
  const fogDensity = isBioluminescentBeach
    ? 0.02
    : isBeach
      ? 0.0085
      : 0.01;

  const hemiTopColor = isBioluminescentBeach
    ? '#1d3557'
    : isBeach
      ? '#3b5998'
      : lightingProfile.ceilingColor;
  const hemiBotColor = isBioluminescentBeach
    ? '#080e1c'
    : isBeach
      ? '#c2b280'
      : isCobaltVeil
        ? isCobaltVeil650
          ? '#2a3433'
          : '#544236'
        : isKakatiyaDolby
          ? '#463529'
          : isDeccanDolby
            ? '#22362f'
            : '#3d3746';

  const keyPos: [number, number, number] = isBioluminescentBeach
    ? [-24, 38, -60]
    : isBeach
      ? [-20, 14, -48]
      : [2, auditoriumHeight - 0.6, 2];
  const keyColor = isBioluminescentBeach
    ? '#aaccff'
    : isBeach
      ? '#ff9b54'
      : lightingProfile.ceilingColor;

  return (
    <>
      <color attach="background" args={[bgColor]} />
      <fogExp2 attach="fog" args={[bgColor, fogDensity]} />

      {/* Cool/Warm Hemisphere Fill */}
      <hemisphereLight
        ref={ambientRef}
        args={[hemiTopColor, hemiBotColor, lightingProfile.ambientOpenIntensity]}
      />

      {/* Primary Overhead Key Light (Moonlight on Bioluminescent Cove, Sunset on Sunset Cove) */}
      <directionalLight
        ref={mainCeilingRef}
        position={keyPos}
        color={keyColor}
        intensity={lightingProfile.mainOpenIntensity}
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={isSoftwareGl ? 1024 : 2048}
        shadow-mapSize-height={isSoftwareGl ? 1024 : 2048}
        shadow-radius={2.4}
        shadow-bias={-0.0003}
        shadow-normalBias={0.018}
        shadow-camera-left={isBeach ? -26 : -auditoriumWidth / 2}
        shadow-camera-right={isBeach ? 26 : auditoriumWidth / 2}
        shadow-camera-top={isBeach ? 24 : auditoriumLength / 2}
        shadow-camera-bottom={isBeach ? -24 : -auditoriumLength / 2}
        shadow-camera-near={0.5}
        shadow-camera-far={isBeach ? 140 : auditoriumHeight + 14}
      />

      {/* Smooth Parallel Side-Wall Architectural Fills (fade cleanly to 0 during playback) */}
      <directionalLight
        ref={wallFillLeftRef}
        position={[-16, auditoriumHeight * 0.72, 4]}
        color={isCobaltVeil ? '#ffdcb4' : lightingProfile.wallColor}
        intensity={isCobaltVeil ? 0.44 : lightingProfile.wallOpenIntensity * 0.34}
      />
      <directionalLight
        ref={wallFillRightRef}
        position={[16, auditoriumHeight * 0.72, -4]}
        color={isCobaltVeil ? '#cbbcf6' : lightingProfile.wallColor}
        intensity={isCobaltVeil ? 0.38 : lightingProfile.wallOpenIntensity * 0.32}
      />

      {/* Primary Dynamic Movie Screen Bounce Light (kept dark/off on Beach Theaters during movie) */}
      <pointLight
        ref={screenGlowRef}
        position={[screenPosition[0], screenPosition[1], screenPosition[2] + 3.4]}
        color="#c8dcff"
        intensity={isBeach ? 0.35 : 2}
        distance={auditoriumLength * 1.25}
        decay={1.7}
      />

      {/* Secondary Subtle Mid-Hall Screen Reflection Bounce */}
      <pointLight
        ref={screenHallBounceRef}
        position={[0, auditoriumHeight * 0.65, -auditoriumLength * 0.06]}
        color="#c8dcff"
        intensity={0}
        distance={auditoriumLength * 1.3}
        decay={1.8}
      />

      {/* Overhead Soft Shadow-Casting Spot Pool for House-Lights-Up Architectural Micro-Shadows */}
      {!isBeach && !isSoftwareGl && !isFullscreen && (
        <>
          <primitive object={houseSpotTarget} />
          <spotLight
            ref={houseSpotRef}
            position={[0, Math.max(4.5, auditoriumHeight - 0.55), auditoriumLength * 0.14]}
            color={lightingProfile.wallColor}
            intensity={18}
            distance={auditoriumLength * 1.4}
            angle={0.92}
            penumbra={0.72}
            decay={1.45}
            castShadow
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
            shadow-radius={2.6}
            shadow-bias={-0.0003}
            shadow-normalBias={0.02}
          />
        </>
      )}
    </>
  );
};

interface CinemaPostProcessingComposerProps {
  mode: 'bioluminescent' | 'indoor';
  enableAo?: boolean;
  isFullscreen?: boolean;
}

export const CinemaPostProcessingComposer: React.FC<CinemaPostProcessingComposerProps> = ({
  mode,
  enableAo = false,
  isFullscreen = false,
}) => {
  const { gl, scene, camera, size } = useThree();
  const composerRef = useRef<{
    composer: EffectComposer;
    rt: THREE.WebGLRenderTarget;
    depthTexture: THREE.DepthTexture;
    exactScreenRt: THREE.WebGLRenderTarget;
    bloomPass: UnrealBloomPass | null;
    gtaoPass: GTAOPass | null;
    outputPass: OutputPass;
  } | null>(null);

  useEffect(() => {
    const dpr = gl.getPixelRatio();
    const w = Math.max(1, Math.floor(size.width * dpr));
    const h = Math.max(1, Math.floor(size.height * dpr));
    const depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      depthTexture,
    });
    const exactScreenRt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.UnsignedByteType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: false,
    });

    const composer = new EffectComposer(gl, rt);
    composer.setPixelRatio(dpr);
    composer.setSize(size.width, size.height);

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    class CaptureScreenExactPass extends Pass {
      width: number;
      height: number;
      private prevClearColor = new THREE.Color();

      constructor(initW: number, initH: number) {
        super();
        this.width = Math.max(1, initW);
        this.height = Math.max(1, initH);
        this.needsSwap = false;
      }

      setSize(nextW: number, nextH: number): void {
        this.width = Math.max(1, nextW);
        this.height = Math.max(1, nextH);
      }

      render(
        renderer: THREE.WebGLRenderer,
        _writeBuffer: THREE.WebGLRenderTarget,
        readBuffer: THREE.WebGLRenderTarget,
      ): void {
        const depthTex = readBuffer?.depthTexture ?? null;
        if (!depthTex) return;

        const capturedMats: THREE.ShaderMaterial[] = [];
        scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (
            mesh.isMesh &&
            mesh.visible &&
            (obj.userData?.isCinemaScreen || obj.userData?.isScreenXSide)
          ) {
            const mat = mesh.material as THREE.ShaderMaterial | undefined;
            if (mat?.uniforms?.uCaptureMode) {
              mat.uniforms.uCaptureMode.value = 1.0;
              mat.uniforms.uCaptureDepthTex.value = depthTex;
              mat.uniforms.uCaptureInvRes.value.set(1 / this.width, 1 / this.height);
              capturedMats.push(mat);
            }
          }
        });

        const prevTarget = renderer.getRenderTarget();
        const prevAutoClear = renderer.autoClear;
        renderer.getClearColor(this.prevClearColor);
        const prevClearAlpha = renderer.getClearAlpha();

        renderer.setRenderTarget(exactScreenRt);
        renderer.autoClear = false;
        renderer.setClearColor(0x000000, 0);
        renderer.clear(true, false, false);

        if (capturedMats.length > 0) {
          const prevMask = camera.layers.mask;
          const prevBg = scene.background;
          const prevFog = scene.fog;
          const prevShadowAutoUpdate = renderer.shadowMap.autoUpdate;
          scene.background = null;
          scene.fog = null;
          renderer.shadowMap.autoUpdate = false;
          camera.layers.set(CINEMA_SCREEN_LAYER);

          renderer.render(scene, camera);

          camera.layers.mask = prevMask;
          scene.background = prevBg;
          scene.fog = prevFog;
          renderer.shadowMap.autoUpdate = prevShadowAutoUpdate;

          for (let i = 0; i < capturedMats.length; i++) {
            capturedMats[i].uniforms.uCaptureMode.value = 0.0;
            capturedMats[i].uniforms.uCaptureDepthTex.value = null;
          }
        }

        renderer.setClearColor(this.prevClearColor, prevClearAlpha);
        renderer.autoClear = prevAutoClear;
        renderer.setRenderTarget(prevTarget);
      }
    }

    const captureScreenPass = new CaptureScreenExactPass(w, h);
    composer.addPass(captureScreenPass);

    let gtaoPass: GTAOPass | null = null;
    if (enableAo && mode === 'indoor') {
      const aoScale = isFullscreen || w * h >= 1_400_000 ? 0.5 : 0.65;
      const aoW = Math.max(256, Math.floor(w * aoScale));
      const aoH = Math.max(256, Math.floor(h * aoScale));
      gtaoPass = new GTAOPass(scene, camera, aoW, aoH);
      gtaoPass.output = GTAOPass.OUTPUT.Default;
      gtaoPass.blendIntensity = 0.56;
      gtaoPass.updateGtaoMaterial({
        radius: 0.54,
        distanceExponent: 1.5,
        thickness: 0.98,
        distanceFallOff: 0.92,
        scale: 1.18,
        samples: 12,
      });
      gtaoPass.updatePdMaterial({
        lumaPhi: 10,
        depthPhi: 2,
        normalPhi: 3,
        radius: 4,
        rings: 3,
        samples: 8,
      });

      // Prevent transparent volumetric beams, reflectors & billboards from casting solid AO shadows
      const baseGtao = gtaoPass as GTAOPass & {
        _visibilityCache: THREE.Object3D[];
        _overrideVisibility: () => void;
      };
      baseGtao._overrideVisibility = function () {
        const cache = this._visibilityCache;
        scene.traverse((object: THREE.Object3D) => {
          if (!object.visible) return;
          const asMesh = object as THREE.Mesh & { isPoints?: boolean; isLine?: boolean; isLine2?: boolean; isReflector?: boolean };
          let hideForAo = Boolean(
            asMesh.isPoints ||
              asMesh.isLine ||
              asMesh.isLine2 ||
              asMesh.isReflector ||
              object.userData?.noAo,
          );
          if (!hideForAo && asMesh.isMesh && asMesh.material) {
            const mat = Array.isArray(asMesh.material) ? asMesh.material[0] : asMesh.material;
            if (mat && (mat.depthWrite === false || mat.blending === THREE.AdditiveBlending)) {
              hideForAo = true;
            }
          }
          if (hideForAo) {
            object.visible = false;
            cache.push(object);
          }
        });
      };

      composer.addPass(gtaoPass);
    }

    const bloomPass =
      mode === 'bioluminescent'
        ? new UnrealBloomPass(
            new THREE.Vector2(w, h),
            0.3, // delicate crisp glow strictly on bioluminescent highlights without screen halo
            0.34,
            2.18, // strictly above screen ceiling <= 1.15
          )
        : null;

    if (bloomPass) {
      composer.addPass(bloomPass);
    }

    const outputPass = new OutputPass();
    outputPass.uniforms.tExactScreen = { value: exactScreenRt.texture };
    const rawFrag = outputPass.material.fragmentShader;
    const lastBrace = rawFrag.lastIndexOf('}');
    if (lastBrace !== -1) {
      outputPass.material.fragmentShader =
        rawFrag
          .slice(0, lastBrace)
          .replace(
            'uniform sampler2D tDiffuse;',
            'uniform sampler2D tDiffuse;\nuniform sampler2D tExactScreen;\n' +
            'float cinemaDitherHash(vec2 p) {\n' +
            '  vec3 p3 = fract(vec3(p.xyx) * 0.1031);\n' +
            '  p3 += dot(p3, p3.yzx + 33.33);\n' +
            '  return fract((p3.x + p3.y) * p3.z);\n' +
            '}',
          ) +
        '\n// Ultra-subtle optical lens vignette + triangular anti-banding dithering on auditorium only\n' +
        'vec2 vigCoord = vUv * 2.0 - 1.0;\n' +
        'float vigFactor = 1.0 - smoothstep(0.55, 1.58, dot(vigCoord, vigCoord)) * 0.16;\n' +
        'float dither = (cinemaDitherHash(gl_FragCoord.xy) + cinemaDitherHash(gl_FragCoord.xy + 19.19) - 1.0) / 255.0;\n' +
        'vec3 gradedHall = max(gl_FragColor.rgb * vigFactor + vec3(dither), vec3(0.0));\n' +
        'vec4 exactScreen = texture2D( tExactScreen, vUv );\n' +
        'gl_FragColor.rgb = mix( gradedHall, exactScreen.rgb, exactScreen.a );\n' +
        rawFrag.slice(lastBrace);
      outputPass.material.needsUpdate = true;
    }
    composer.addPass(outputPass);

    composerRef.current = {
      composer,
      rt,
      depthTexture,
      exactScreenRt,
      bloomPass,
      gtaoPass,
      outputPass,
    };

    return () => {
      composerRef.current = null;
      gtaoPass?.dispose();
      bloomPass?.dispose();
      outputPass.dispose();
      composer.dispose();
      exactScreenRt.dispose();
      depthTexture.dispose();
      rt.dispose();
    };
    // Build once per mode/AO toggle/renderer/scene/camera instance; resize handled below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera, mode, enableAo]);

  useEffect(() => {
    const entry = composerRef.current;
    if (!entry) return;
    const dpr = gl.getPixelRatio();
    const w = Math.max(1, Math.floor(size.width * dpr));
    const h = Math.max(1, Math.floor(size.height * dpr));
    entry.exactScreenRt.setSize(w, h);
    entry.composer.setPixelRatio(dpr);
    entry.composer.setSize(size.width, size.height);
    entry.bloomPass?.resolution.set(w, h);
    if (entry.gtaoPass) {
      const aoScale = isFullscreen || w * h >= 1_400_000 ? 0.5 : 0.65;
      entry.gtaoPass.setSize(Math.max(256, Math.floor(w * aoScale)), Math.max(256, Math.floor(h * aoScale)));
    }
  }, [gl, size.width, size.height, isFullscreen]);

  useFrame(() => {
    composerRef.current?.composer.render();
  }, 1);

  return null;
};

export const BioluminescentBloomComposer: React.FC = () => (
  <CinemaPostProcessingComposer mode="bioluminescent" enableAo={false} />
);


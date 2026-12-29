import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { TheaterConfiguration } from '../../types/cinema';
import {
  applyScreenBounceToMaterial,
  ScreenBounceUniforms,
} from '../lighting/screenBounceShader';
import { cinemaAudioEngine } from '../../services/audio/cinemaAudioEngine';
import { createBrushedMetalTextures } from '../materials/proceduralTextures';
import { beachHeightAt } from './beachTerrain';
import {
  getBiophilicSpeakerPositions,
  getDolbyVeilWaveHeights,
  getExoskeletonSpeakerPositions,
} from './SideWallLighting';
import {
  getTreeOfLifeCeilingSpeakerPositions,
  getTreeOfLifeSideSpeakerPositions,
} from './TreeOfLifeImaxArchitecture';
import { getSovereignSpeakerLayout } from './SovereignGrandArchitecture';

interface CinemaSpeakersProps {
  config: TheaterConfiguration;
  wallBayZs: number[];
  topTierY: number;
  lightFactor: number;
  speakerGrilleMap: THREE.Texture;
  screenBounceUniforms?: ScreenBounceUniforms;
}

/**
 * Builds a trapezoidal, chamfered cinema surround cabinet oriented along local +Z
 * (narrower rear mounting face, wider flared front acoustic baffle).
 */
function buildTrapezoidCabinetGeometry(
  frontWidth: number,
  rearWidth: number,
  height: number,
  depth: number,
  bevel = 0.018,
): THREE.BufferGeometry {
  const halfFront = frontWidth / 2;
  const halfRear = rearWidth / 2;
  const halfD = depth / 2;

  const shape = new THREE.Shape();
  shape.moveTo(-halfRear, -halfD);
  shape.lineTo(halfRear, -halfD);
  shape.lineTo(halfFront, halfD);
  shape.lineTo(-halfFront, halfD);
  shape.closePath();

  const extrudeH = Math.max(0.08, height - bevel * 2);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeH,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    steps: 1,
  });

  // Extrude runs along +Z; rotate -90 deg on X so shape X stays X, shape Y (depth) becomes +Z, and extrusion becomes +Y
  geom.rotateX(-Math.PI / 2);
  geom.center();
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a sculpted curved woofer cone via LatheGeometry (concave parabolic diaphragm).
 */
function buildWooferConeGeometry(
  outerRadius: number,
  innerRadius: number,
  coneDepth: number,
  segments = 28,
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(innerRadius * 0.9, 0),
    new THREE.Vector2(innerRadius + (outerRadius - innerRadius) * 0.35, coneDepth * 0.32),
    new THREE.Vector2(innerRadius + (outerRadius - innerRadius) * 0.72, coneDepth * 0.72),
    new THREE.Vector2(outerRadius, coneDepth),
  ];
  const geom = new THREE.LatheGeometry(pts, segments);
  geom.rotateX(Math.PI / 2); // cone opens toward +Z
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a flared constant-directivity high-frequency compression horn mouth via ExtrudeGeometry.
 */
function buildHornWaveguideGeometry(
  mouthW: number,
  mouthH: number,
  throatDepth: number,
): THREE.BufferGeometry {
  const hw = mouthW / 2;
  const hh = mouthH / 2;
  const r = Math.min(hw, hh) * 0.32;

  const outer = new THREE.Shape();
  outer.moveTo(-hw + r, -hh);
  outer.lineTo(hw - r, -hh);
  outer.quadraticCurveTo(hw, -hh, hw, -hh + r);
  outer.lineTo(hw, hh - r);
  outer.quadraticCurveTo(hw, hh, hw - r, hh);
  outer.lineTo(-hw + r, hh);
  outer.quadraticCurveTo(-hw, hh, -hw, hh - r);
  outer.lineTo(-hw, -hh + r);
  outer.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const iw = hw * 0.44;
  const ih = hh * 0.38;
  const hole = new THREE.Path();
  hole.moveTo(-iw, -ih);
  hole.lineTo(iw, -ih);
  hole.lineTo(iw, ih);
  hole.lineTo(-iw, ih);
  hole.closePath();
  outer.holes.push(hole);

  const geom = new THREE.ExtrudeGeometry(outer, {
    depth: throatDepth,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  geom.center();
  geom.computeVertexNormals();
  return geom;
}

const LED_METER_COLORS = [
  '#00f5d4',
  '#00f5d4',
  '#00f5d4',
  '#00f5d4',
  '#00bbf9',
  '#00bbf9',
  '#f15bb5',
  '#f15bb5',
] as const;

function getSpeakerBadgeSpec(config: TheaterConfiguration): {
  brand: string;
  spec: string;
  accent: string;
} {
  if (config.categoryId === 'dolby') {
    return { brand: 'DOLBY ATMOS', spec: '64-CH LFE SUB', accent: '#38bdf8' };
  }
  if (config.categoryId === 'imax') {
    return { brand: 'IMAX LASER', spec: 'PRECISION BASS', accent: '#60a5fa' };
  }
  if (config.categoryId === '4dx' || config.supports4dxEffects) {
    return { brand: '4DX ACOUSTICS', spec: 'HIGH-IMPACT LFE', accent: '#ef4444' };
  }
  if (config.categoryId === 'screenx' || config.supportsScreenX) {
    return { brand: 'SCREENX SOUND', spec: '270° ARRAY LFE', accent: '#38bdf8' };
  }
  if (config.categoryId === 'ice') {
    return { brand: 'ICE IMMERSIVE', spec: 'DUAL-18" SUB', accent: '#22d3ee' };
  }
  if (config.categoryId === 'private_luxury') {
    return { brand: 'AURELIA BESPOKE', spec: 'SALON REFERENCE', accent: '#d4af37' };
  }
  return {
    brand: 'AURELIA AUDIO',
    spec: 'DUAL-18" CINEMA',
    accent: config.lightingProfile.accentColor || '#d4af37',
  };
}

function createSpeakerBrandBadgeTexture(config: TheaterConfiguration): THREE.CanvasTexture {
  const { brand, spec, accent } = getSpeakerBadgeSpec(config);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 64);
  grad.addColorStop(0, '#14171f');
  grad.addColorStop(0.5, '#242936');
  grad.addColorStop(1, '#12151c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 64);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, 250, 58);

  // Corner mounting rivets
  ctx.fillStyle = '#94a3b8';
  [
    [12, 12],
    [244, 12],
    [12, 52],
    [244, 52],
  ].forEach(([rx, ry]) => {
    ctx.beginPath();
    ctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 21px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(brand, 128, 25);

  ctx.fillStyle = accent;
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText(spec, 128, 46);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const BeachSpeakers: React.FC<CinemaSpeakersProps> = ({
  config,
  speakerGrilleMap,
  screenBounceUniforms,
}) => {
  const isBioluminescent = config.theaterId === 'beach_bioluminescent';
  const variant = isBioluminescent ? 'bioluminescent' : 'sunset';

  // Refs for 4 subwoofers x 8 LED meter segments
  const ledMeshRefs = useRef<(THREE.Mesh | null)[][]>([[], [], [], []]);
  const fftBufferRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const smoothedBassRef = useRef<Float32Array>(new Float32Array(4));
  const brushedMetalTex = useMemo(() => createBrushedMetalTextures(8), []);

  useEffect(() => {
    return () => {
      brushedMetalTex.dispose();
    };
  }, [brushedMetalTex]);

  const geos = useMemo(() => {
    const lineArrayCabGeo = buildTrapezoidCabinetGeometry(0.76, 0.56, 0.3, 0.5, 0.014);
    const lineArrayBaffleGeo = new THREE.BoxGeometry(0.68, 0.24, 0.022);
    const lineMidRimGeo = new THREE.TorusGeometry(0.088, 0.01, 10, 24);
    const lineMidConeGeo = buildWooferConeGeometry(0.082, 0.022, 0.024, 22);
    const lineHornGeo = buildHornWaveguideGeometry(0.2, 0.16, 0.045);
    const lineHornBladeGeo = new THREE.BoxGeometry(0.012, 0.11, 0.036);
    const splayPinGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.06, 10);
    splayPinGeo.rotateZ(Math.PI / 2);

    const subCabGeo = buildTrapezoidCabinetGeometry(1.06, 0.92, 0.88, 0.82, 0.022);
    const subBaffleGeo = new THREE.BoxGeometry(0.96, 0.78, 0.026);
    const subPlinthGeo = new THREE.BoxGeometry(1.16, 0.1, 0.9);
    const subRimGeo = new THREE.TorusGeometry(0.21, 0.018, 12, 28);
    const subSurroundGeo = new THREE.TorusGeometry(0.188, 0.018, 12, 28);
    const subConeGeo = buildWooferConeGeometry(0.185, 0.048, 0.052, 26);
    const subDustGeo = new THREE.SphereGeometry(0.052, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const subPortGeo = new THREE.BoxGeometry(0.78, 0.06, 0.04);

    // Sunset Cove tripod PA stack
    const paTopGeo = buildTrapezoidCabinetGeometry(0.56, 0.38, 0.86, 0.44, 0.018);
    const paBaffleGeo = new THREE.BoxGeometry(0.5, 0.76, 0.024);
    const paHornGeo = buildHornWaveguideGeometry(0.28, 0.15, 0.05);
    const paWooferRimGeo = new THREE.TorusGeometry(0.165, 0.015, 12, 26);
    const paWooferSurroundGeo = new THREE.TorusGeometry(0.148, 0.015, 10, 26);
    const paWooferConeGeo = buildWooferConeGeometry(0.148, 0.036, 0.044, 24);
    const paPhasePlugGeo = new THREE.CylinderGeometry(0.008, 0.028, 0.036, 14);
    paPhasePlugGeo.rotateX(Math.PI / 2);
    const paDustCapGeo = new THREE.SphereGeometry(0.04, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const hexBoltGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.012, 6);
    hexBoltGeo.rotateX(Math.PI / 2);
    const poleCollarGeo = new THREE.CylinderGeometry(0.045, 0.052, 0.075, 14);
    const ledSegGeo = new THREE.BoxGeometry(0.055, 0.028, 0.018);

    return {
      lineArrayCabGeo,
      lineArrayBaffleGeo,
      lineMidRimGeo,
      lineMidConeGeo,
      lineHornGeo,
      lineHornBladeGeo,
      splayPinGeo,
      subCabGeo,
      subBaffleGeo,
      subPlinthGeo,
      subRimGeo,
      subSurroundGeo,
      subConeGeo,
      subDustGeo,
      subPortGeo,
      paTopGeo,
      paBaffleGeo,
      paHornGeo,
      paWooferRimGeo,
      paWooferSurroundGeo,
      paWooferConeGeo,
      paPhasePlugGeo,
      paDustCapGeo,
      hexBoltGeo,
      poleCollarGeo,
      ledSegGeo,
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
    };
  }, [geos]);

  const mats = useMemo(() => {
    const cabinetMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#141821',
        roughness: 0.78,
        metalness: 0.14,
      }),
      screenBounceUniforms,
    );
    const baffleMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        map: speakerGrilleMap,
        color: '#0e1118',
        roughness: 0.88,
        metalness: 0.08,
      }),
      screenBounceUniforms,
    );
    const slatePlinthMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#222731',
        roughness: 0.88,
        metalness: 0.06,
      }),
      screenBounceUniforms,
    );
    const timberPalletMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#5f4328',
        roughness: 0.9,
        metalness: 0.03,
      }),
      screenBounceUniforms,
    );
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: '#29303d',
      normalMap: brushedMetalTex.normalMap,
      normalScale: new THREE.Vector2(0.3, 0.3),
      roughnessMap: brushedMetalTex.roughnessMap,
      roughness: 0.32,
      metalness: 0.88,
    });
    const aluminumHardwareMat = new THREE.MeshStandardMaterial({
      color: '#7f8999',
      normalMap: brushedMetalTex.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: brushedMetalTex.roughnessMap,
      roughness: 0.2,
      metalness: 0.94,
    });
    const coneMat = new THREE.MeshStandardMaterial({
      color: '#1b2029',
      roughness: 0.64,
      metalness: 0.14,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: '#0b0c10',
      roughness: 0.5,
      metalness: 0.04,
    });
    const hornMat = new THREE.MeshStandardMaterial({
      color: '#1b212b',
      normalMap: brushedMetalTex.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughness: 0.3,
      metalness: 0.72,
    });
    const portMat = new THREE.MeshBasicMaterial({ color: '#030406' });
    const ledDimMat = new THREE.MeshStandardMaterial({
      color: '#11161f',
      roughness: 0.4,
      metalness: 0.2,
    });

    // Dedicated cloned materials per LED slot so each subwoofer's 8 segments animate cleanly without React re-renders
    const subLedMats: THREE.MeshStandardMaterial[][] = [0, 1, 2, 3].map(() =>
      LED_METER_COLORS.map(
        (hex) =>
          new THREE.MeshStandardMaterial({
            color: '#11161f',
            emissive: hex,
            emissiveIntensity: 0.04,
            toneMapped: false,
            roughness: 0.25,
          }),
      ),
    );

    return {
      cabinetMat,
      baffleMat,
      slatePlinthMat,
      timberPalletMat,
      darkSteelMat,
      aluminumHardwareMat,
      coneMat,
      rubberMat,
      hornMat,
      portMat,
      ledDimMat,
      subLedMats,
    };
  }, [speakerGrilleMap, brushedMetalTex, screenBounceUniforms]);

  useEffect(() => {
    return () => {
      mats.subLedMats.forEach((row) => row.forEach((m) => m.dispose()));
      Object.entries(mats).forEach(([k, v]) => {
        if (k !== 'subLedMats' && v instanceof THREE.Material) {
          v.dispose();
        }
      });
    };
  }, [mats]);

  // Animate 8-segment bass LED meters on Bioluminescent Cove subwoofers via cinemaAudioEngine FFT
  useFrame((_, delta) => {
    if (!isBioluminescent) return;
    const dt = Math.min(delta, 0.1);
    const analyser = cinemaAudioEngine.getAnalyserNode();
    let bassEnergy = 0;

    if (analyser && cinemaAudioEngine.isRunning) {
      if (!fftBufferRef.current || fftBufferRef.current.length !== analyser.frequencyBinCount) {
        fftBufferRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      }
      analyser.getByteFrequencyData(fftBufferRef.current);
      // Average lowest ~500Hz bass bins (first ~24 bins at 48kHz / 2048 FFT)
      const binCount = Math.min(24, fftBufferRef.current.length);
      let sum = 0;
      for (let i = 0; i < binCount; i++) {
        sum += fftBufferRef.current[i];
      }
      bassEnergy = binCount > 0 ? sum / (binCount * 255) : 0;
    }

    const smoothed = smoothedBassRef.current;
    for (let s = 0; s < 4; s++) {
      // Slight phase variation per sub cabinet for organic bar movement
      const targetLevel =
        bassEnergy > 0.015
          ? THREE.MathUtils.clamp(bassEnergy * (1.28 + (s % 2) * 0.08), 0, 1)
          : 0;
      smoothed[s] = THREE.MathUtils.damp(smoothed[s], targetLevel, targetLevel > smoothed[s] ? 18 : 7, dt);
      const activeBars = smoothed[s] * 8;

      for (let seg = 0; seg < 8; seg++) {
        const mat = mats.subLedMats[s]?.[seg];
        if (!mat) continue;
        const barFill = THREE.MathUtils.clamp(activeBars - seg, 0, 1);
        mat.emissiveIntensity = barFill > 0.08 ? 0.25 + barFill * 2.15 : 0.03;
      }
    }
  });

  if (isBioluminescent) {
    const lineArrayTopY = config.screenPosition[1] + config.screenHeight * 0.5 + 0.35;

    return (
      <group>
        {/* Left & Right Suspended 7-Cabinet J-Curved Line-Array Towers on Truss Fly-Arms */}
        {([-1, 1] as const).map((side) => {
          const x = side * 8.9;
          const z = -10.6;
          return (
            <group key={`bio-line-array-${side}`} position={[x, lineArrayTopY, z]} rotation={[0, -side * 0.18, 0]}>
              {/* Steel Cantilever Truss Fly-Arm Connecting Back to Screen Truss Tower */}
              <mesh position={[-side * 0.36, 0.16, -0.25]} material={mats.darkSteelMat}>
                <boxGeometry args={[0.92, 0.1, 0.72]} />
              </mesh>
              <mesh position={[0, 0.06, 0]} material={mats.darkSteelMat}>
                <boxGeometry args={[0.84, 0.08, 0.58]} />
              </mesh>
              {/* Side Rigging Bumper Bars */}
              {[-0.4, 0.4].map((rx, ri) => (
                <mesh key={`bio-rig-${ri}`} position={[rx, -1.05, 0.08]} material={mats.darkSteelMat}>
                  <boxGeometry args={[0.04, 2.2, 0.16]} />
                </mesh>
              ))}

              {/* 7 Progressively Canted Line-Array Cabinets Forming a Smooth J-Curve */}
              {Array.from({ length: 7 }, (_, ci) => {
                const pitch = 0.05 + ci * 0.085;
                const offsetY = -0.2 - ci * 0.31;
                const offsetZ = ci * ci * 0.012;
                return (
                  <group
                    key={`bio-arr-cab-${ci}`}
                    position={[0, offsetY, offsetZ]}
                    rotation={[pitch, 0, 0]}
                  >
                    <mesh geometry={geos.lineArrayCabGeo} material={mats.cabinetMat} castShadow />
                    <mesh position={[0, 0, 0.25]} geometry={geos.lineArrayBaffleGeo} material={mats.baffleMat} />
                    {/* Dual 8" Mid-Bass Cones with Machined Phase Plugs */}
                    {[-0.21, 0.21].map((mx, mi) => (
                      <group key={`bio-mid-${mi}`} position={[mx, 0, 0.265]}>
                        <mesh geometry={geos.lineMidRimGeo} material={mats.darkSteelMat} />
                        <mesh position={[0, 0, -0.022]} geometry={geos.lineMidConeGeo} material={mats.coneMat} />
                        <mesh position={[0, 0, -0.008]} geometry={geos.paPhasePlugGeo} material={mats.aluminumHardwareMat} />
                      </group>
                    ))}
                    <mesh position={[0, 0, 0.265]} geometry={geos.lineHornGeo} material={mats.hornMat} />
                    <mesh position={[0, 0, 0.268]} geometry={geos.lineHornBladeGeo} material={mats.aluminumHardwareMat} />
                    {/* Inter-Cabinet Steel Splay Locking Pins */}
                    {[-0.38, 0.38].map((px, pi) => (
                      <mesh key={`bio-pin-${pi}`} position={[px, 0, 0.08]} geometry={geos.splayPinGeo} material={mats.aluminumHardwareMat} />
                    ))}
                  </group>
                );
              })}
            </group>
          );
        })}

        {/* Left & Right Suspended 7-Cabinet J-Curved Line-Array Towers on Truss Fly-Arms (zero speakers below screen) */}
      </group>
    );
  }

  // Sunset Cove Beach Cinema: Left & Right Weathered Tripod PA Stacks + Timber Pallet Subwoofers
  return (
    <group>
      {([-1, 1] as const).map((side) => {
        const x = side * 8.6;
        const z = -10.0;
        const y = beachHeightAt(x, z, variant);
        return (
          <group key={`sunset-pa-${side}`} position={[x, y, z]} rotation={[0, -side * 0.28, 0]}>
            {/* Weathered Timber Pallet Base */}
            <mesh position={[0, 0.06, 0]} material={mats.timberPalletMat} castShadow receiveShadow>
              <boxGeometry args={[1.24, 0.12, 0.96]} />
            </mesh>
            {/* Pallet Ground Dual-18" Subwoofer */}
            <group position={[0, 0.56, -0.04]}>
              <mesh geometry={geos.subCabGeo} material={mats.cabinetMat} castShadow />
              <mesh position={[0, 0, 0.41]} geometry={geos.subBaffleGeo} material={mats.baffleMat} />
              {[-0.25, 0.25].map((wx, wi) => (
                <group key={`sun-sub-drv-${wi}`} position={[wx, 0.04, 0.425]}>
                  <mesh geometry={geos.subRimGeo} material={mats.darkSteelMat} />
                  <mesh position={[0, 0, 0.004]} geometry={geos.subSurroundGeo} material={mats.rubberMat} />
                  <mesh position={[0, 0, -0.045]} geometry={geos.subConeGeo} material={mats.coneMat} />
                  <mesh position={[0, 0, -0.024]} rotation={[Math.PI / 2, 0, 0]} geometry={geos.subDustGeo} material={mats.rubberMat} />
                </group>
              ))}
              <mesh position={[0, -0.34, 0.415]} geometry={geos.subPortGeo} material={mats.portMat} />
              {/* Corner Baffle Allen Bolts */}
              {[
                [-0.44, 0.35],
                [0.44, 0.35],
                [-0.44, -0.35],
                [0.44, -0.35],
              ].map(([bx, by], bi) => (
                <mesh key={`sun-sub-bolt-${bi}`} position={[bx, by, 0.426]} geometry={geos.hexBoltGeo} material={mats.aluminumHardwareMat} />
              ))}
            </group>

            {/* Steel Speaker Tripod Stand Seated Flush on Sand Alongside Pallet */}
            <group position={[side * 0.85, 0, 0.12]}>
              {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((ang, li) => (
                <mesh
                  key={`tripod-leg-${li}`}
                  position={[Math.cos(ang) * 0.22, 0.38, Math.sin(ang) * 0.22]}
                  rotation={[Math.sin(ang) * 0.44, 0, -Math.cos(ang) * 0.44]}
                  material={mats.darkSteelMat}
                  castShadow
                >
                  <cylinderGeometry args={[0.022, 0.026, 0.88, 8]} />
                </mesh>
              ))}
              <mesh position={[0, 1.05, 0]} material={mats.darkSteelMat} castShadow>
                <cylinderGeometry args={[0.028, 0.032, 1.85, 10]} />
              </mesh>
              <mesh position={[0, 0.68, 0]} geometry={geos.poleCollarGeo} material={mats.aluminumHardwareMat} />
              {/* Mounted Full-Range PA Top Cabinet */}
              <group position={[0, 2.28, 0]}>
                <mesh position={[0, -0.45, 0]} geometry={geos.poleCollarGeo} material={mats.darkSteelMat} />
                <mesh geometry={geos.paTopGeo} material={mats.cabinetMat} castShadow />
                <mesh position={[0, 0, 0.22]} geometry={geos.paBaffleGeo} material={mats.baffleMat} />
                <mesh position={[0, 0.2, 0.235]} geometry={geos.paHornGeo} material={mats.hornMat} />
                <mesh position={[0, 0.2, 0.238]} geometry={geos.lineHornBladeGeo} material={mats.aluminumHardwareMat} />
                <group position={[0, -0.14, 0.235]}>
                  <mesh geometry={geos.paWooferRimGeo} material={mats.darkSteelMat} />
                  <mesh position={[0, 0, 0.002]} geometry={geos.paWooferSurroundGeo} material={mats.rubberMat} />
                  <mesh position={[0, 0, -0.04]} geometry={geos.paWooferConeGeo} material={mats.coneMat} />
                  <mesh position={[0, 0, -0.022]} geometry={geos.paPhasePlugGeo} material={mats.aluminumHardwareMat} />
                </group>
                {[
                  [-0.21, 0.34],
                  [0.21, 0.34],
                  [-0.21, -0.34],
                  [0.21, -0.34],
                ].map(([bx, by], bi) => (
                  <mesh key={`sun-pa-bolt-${bi}`} position={[bx, by, 0.235]} geometry={geos.hexBoltGeo} material={mats.aluminumHardwareMat} />
                ))}
              </group>
            </group>
          </group>
        );
      })}
    </group>
  );
};

const IndoorCinemaSpeakers: React.FC<CinemaSpeakersProps> = ({
  config,
  wallBayZs,
  topTierY,
  lightFactor,
  speakerGrilleMap,
  screenBounceUniforms,
}) => {
  const {
    auditoriumWidth: W,
    auditoriumLength: L,
    auditoriumHeight: H,
    screenPosition,
    screenWidth,
    lightingProfile,
    environmentProfile,
  } = config;

  const frontZ = -L / 2;
  const backZ = L / 2;
  const isIce = environmentProfile.architectureStyle === 'ice';
  const isScreenX =
    Boolean(config.supportsScreenX) ||
    environmentProfile.architectureStyle === 'screenx';
  const isArtDecoSunburst = config.sideLightStyle === 'art_deco_navy_sunburst';
  const isArtDecoImax = isArtDecoSunburst && environmentProfile.architectureStyle === 'imax';
  const isModernMultiplex = config.sideLightStyle === 'modern_charcoal_navy_diagonal';
  const isVolcanicCopper2d = config.sideLightStyle === 'volcanic_copper_ribbons';
  const isMandap2d = config.sideLightStyle === 'indian_mandap_jali';
  const isParametricObsidian = config.sideLightStyle === 'parametric_obsidian_waves';
  const isBiophilicMoss = config.sideLightStyle === 'biophilic_crystalline_moss';
  const isSovereign2d = config.sideLightStyle === 'sovereign_wave_mandap';
  const isVioletWave = config.sideLightStyle === 'violet_zigzag_waves';
  const isPrivateVolcanic = config.sideLightStyle === 'private_volcanic_copper_ribbons';
  const isPrivateChampagne = config.sideLightStyle === 'champagne_fluted_oak_alcoves';
  const isCobaltHorizonImax = config.sideLightStyle === 'imax_cobalt_wave';
  const isTreeOfLifeImax = config.sideLightStyle === 'imax_tree_of_life';
  const isReference400Imax = config.sideLightStyle === 'imax_wood_qrd_400';
  const isImaxLaser =
    config.sideLightStyle === 'imax_cobalt_wave' ||
    config.sideLightStyle === 'aurora_ribbon_waves' ||
    config.sideLightStyle === 'horizon_tier_strips' ||
    isTreeOfLifeImax ||
    isReference400Imax ||
    isArtDecoImax;
  const isAuroraMinimal = config.sideLightStyle === 'aurora_ribbon_waves';
  const isAmberHorizontal = config.sideLightStyle === 'horizon_tier_strips';
  const isCrimson4dx = config.sideLightStyle === 'crimson_velocity_4dx';
  const isArctic4dx = config.sideLightStyle === 'arctic_parametric_fins';
  const isThunder4dx = config.sideLightStyle === 'thunder_emerald_waves';
  const isExoskeleton4dx = config.sideLightStyle === 'exoskeleton_crimson_matrix_4dx';
  const isKinetic4dx = config.sideLightStyle === 'kinetic_slate_baffles_4dx';
  const isAny4dx =
    config.categoryId === '4dx' ||
    Boolean(config.supports4dxEffects) ||
    isCrimson4dx ||
    isArctic4dx ||
    isThunder4dx ||
    isExoskeleton4dx ||
    isKinetic4dx;
  const isDolbyMediumLuxury =
    config.sideLightStyle === 'obsidian_slat_grazers' ||
    config.sideLightStyle === 'diagonal_parabolic_ribs';
  const isCobaltVeilDolby = config.sideLightStyle === 'cobalt_veil_laser_recess';
  const isKakatiyaDolby = config.sideLightStyle === 'telugu_kakatiya_dolby';
  const isDeccanDolby = config.sideLightStyle === 'deccan_basalt_monsoon';
  const isWarmBrass =
    environmentProfile.architectureStyle === 'private' ||
    config.sideLightStyle === 'brass_torchieres' ||
    config.sideLightStyle === 'art_deco_stepped_fins' ||
    isArtDecoSunburst ||
    isSovereign2d;

  const speakerScale = useMemo(
    () =>
      Math.min(1.22, Math.max(0.76, W / 19.5)) *
      (isAuroraMinimal || isAmberHorizontal ? 1.02 : isImaxLaser ? 1.08 : 1.0),
    [W, isImaxLaser, isAuroraMinimal, isAmberHorizontal],
  );

  const indoorFftRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const indoorSmoothedBassRef = useRef<Float32Array>(new Float32Array(3));
  const subConeGroupRefs = useRef<(THREE.Group | null)[]>([]);
  const brandBadgeMap = useMemo(() => createSpeakerBrandBadgeTexture(config), [config]);
  const brushedMetalTex = useMemo(() => createBrushedMetalTextures(8), []);

  useEffect(() => {
    return () => {
      brandBadgeMap.dispose();
      brushedMetalTex.dispose();
    };
  }, [brandBadgeMap, brushedMetalTex]);

  const geometries = useMemo(() => {
    // Surround enclosure + driver geometries
    const surroundCabinetGeo = buildTrapezoidCabinetGeometry(0.46, 0.34, 0.7, 0.32, 0.018);
    const surroundBaffleGeo = new THREE.BoxGeometry(0.41, 0.63, 0.025);
    const surroundGrilleRimGeo = new THREE.BoxGeometry(0.44, 0.66, 0.02);
    const surroundWooferRimGeo = new THREE.TorusGeometry(0.145, 0.014, 12, 28);
    const surroundWooferSurroundGeo = new THREE.TorusGeometry(0.128, 0.016, 12, 28);
    const surroundWooferConeGeo = buildWooferConeGeometry(0.125, 0.032, 0.036, 28);
    const surroundDustCapGeo = new THREE.SphereGeometry(0.034, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const surroundHornGeo = buildHornWaveguideGeometry(0.24, 0.135, 0.055);
    const surroundHornBackGeo = new THREE.BoxGeometry(0.14, 0.075, 0.03);
    const surroundPortGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.04, 16);
    surroundPortGeo.rotateX(Math.PI / 2);

    // Wall yoke bracket geometries
    const wallPlateGeo = new THREE.BoxGeometry(0.24, 0.36, 0.03);
    const yokeArmGeo = new THREE.BoxGeometry(0.035, 0.055, 0.28);
    const yokeRearBarGeo = new THREE.BoxGeometry(0.56, 0.055, 0.04);
    const pivotBoltGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.05, 14);
    pivotBoltGeo.rotateZ(Math.PI / 2);

    // Overhead Dolby Atmos ceiling pod geometries
    const atmosCabinetGeo = buildTrapezoidCabinetGeometry(0.58, 0.44, 0.28, 0.52, 0.016);
    const atmosBaffleGeo = new THREE.BoxGeometry(0.52, 0.024, 0.46);
    const atmosWooferRimGeo = new THREE.TorusGeometry(0.165, 0.015, 12, 28);
    const atmosWooferConeGeo = buildWooferConeGeometry(0.15, 0.038, 0.04, 28);
    atmosWooferConeGeo.rotateX(Math.PI / 2); // cone opens downward (-Y)
    const atmosTweeterPodGeo = new THREE.CylinderGeometry(0.038, 0.048, 0.04, 18);
    const atmosCeilingPlateGeo = new THREE.BoxGeometry(0.32, 0.03, 0.32);
    const atmosDropArmGeo = new THREE.BoxGeometry(0.04, 0.22, 0.05);

    // Front stage subwoofer + 3-way line-array tower geometries
    const towerPlinthGeo = new THREE.BoxGeometry(0.88, 0.12, 0.78);
    const subCabinetGeo = buildTrapezoidCabinetGeometry(0.82, 0.68, 1.38, 0.7, 0.024);
    const subBaffleGeo = new THREE.BoxGeometry(0.74, 1.28, 0.03);
    const subWooferRimGeo = new THREE.TorusGeometry(0.245, 0.022, 12, 32);
    const subWooferSurroundGeo = new THREE.TorusGeometry(0.218, 0.024, 12, 32);
    const subWooferConeGeo = buildWooferConeGeometry(0.212, 0.055, 0.065, 32);
    const subDustCapGeo = new THREE.SphereGeometry(0.06, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const subSlotPortGeo = new THREE.BoxGeometry(0.64, 0.065, 0.04);

    const lineArrayCabinetGeo = buildTrapezoidCabinetGeometry(0.78, 0.58, 0.34, 0.54, 0.016);
    const lineArrayBaffleGeo = new THREE.BoxGeometry(0.7, 0.28, 0.025);
    const lineMidRimGeo = new THREE.TorusGeometry(0.095, 0.011, 10, 24);
    const lineMidConeGeo = buildWooferConeGeometry(0.088, 0.022, 0.026, 22);
    const lineHornGeo = buildHornWaveguideGeometry(0.22, 0.2, 0.05);
    const rigBracketGeo = new THREE.BoxGeometry(0.04, 0.92, 0.24);

    // Shared protective bezel frame bars & corner hex mounting fasteners
    const grilleBarVGeo = new THREE.BoxGeometry(0.012, 0.635, 0.012);
    const grilleBarHGeo = new THREE.BoxGeometry(0.415, 0.012, 0.012);
    const grilleGuardRodGeo = new THREE.BoxGeometry(0.39, 0.008, 0.008);
    const hexBoltGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.012, 6);
    hexBoltGeo.rotateX(Math.PI / 2);

    // Sculpted acoustic hardware: woofer phase-plug bullet, cone stiffening rib, HF throat divider + compression dome, flared port trims
    const phasePlugGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.026, 0),
        new THREE.Vector2(0.024, 0.012),
        new THREE.Vector2(0.015, 0.028),
        new THREE.Vector2(0.002, 0.042),
      ],
      16,
    );
    phasePlugGeo.rotateX(Math.PI / 2);
    phasePlugGeo.computeVertexNormals();
    const coneStiffenerGeo = new THREE.TorusGeometry(0.088, 0.0035, 8, 28);
    const hornDividerGeo = new THREE.BoxGeometry(0.012, 0.085, 0.036);
    const compressionDomeGeo = new THREE.SphereGeometry(0.022, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
    compressionDomeGeo.rotateX(Math.PI / 2);
    const portTrimRingGeo = new THREE.TorusGeometry(0.028, 0.0045, 8, 18);

    // Rear cabinet engineering details: amplifier cooling heatsink fins, Speakon jack plate, knurled yoke tension knobs & safety cable tether collar
    const heatsinkFinGeo = new THREE.BoxGeometry(0.007, 0.22, 0.024);
    const terminalPlateGeo = new THREE.BoxGeometry(0.16, 0.11, 0.012);
    const speakonJackGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.014, 12);
    speakonJackGeo.rotateX(Math.PI / 2);
    const yokeKnobGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.024, 12);
    yokeKnobGeo.rotateZ(Math.PI / 2);
    const safetyCableGeo = new THREE.TorusGeometry(0.055, 0.004, 6, 16, Math.PI * 1.15);

    // Coaxial Atmos details: spider bridge struts, downward compression bullet, splay rigging link
    const coaxSpiderGeo = new THREE.BoxGeometry(0.28, 0.009, 0.014);
    const atmosBulletGeo = new THREE.ConeGeometry(0.024, 0.036, 14);
    atmosBulletGeo.rotateX(Math.PI);
    const flushBoltGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.008, 6);
    const splayLinkGeo = new THREE.BoxGeometry(0.026, 0.22, 0.055);
    const splayPinGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.05, 10);
    splayPinGeo.rotateZ(Math.PI / 2);

    // Flush-mounted recessed architectural ceiling speakers (Walnut Reserve Salon & Champagne Ivory Lounge)
    const flushCeilingTrimGeo = new THREE.CylinderGeometry(0.165, 0.165, 0.016, 28);
    const flushCeilingGrilleGeo = new THREE.CylinderGeometry(0.138, 0.138, 0.02, 28);

    // Flush architectural Dolby Atmos overhead ceiling modules (Dolby Cobalt Veil 250 matte-espresso ceiling)
    const cobaltAtmosBezelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.024, 32);
    const cobaltAtmosTrimGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.028, 32);
    const cobaltAtmosGrilleGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.032, 32);
    const cobaltAtmosDriverRimGeo = new THREE.TorusGeometry(0.16, 0.014, 12, 28);
    cobaltAtmosDriverRimGeo.rotateX(Math.PI / 2);
    const cobaltAtmosDriverConeGeo = new THREE.CylinderGeometry(0.145, 0.045, 0.024, 24);
    const cobaltAtmosTweeterGeo = new THREE.CylinderGeometry(0.04, 0.048, 0.024, 18);

    // Subwoofer embossed brand badge + bass LED indicator bar geometries
    const brandBadgePlateGeo = new THREE.BoxGeometry(0.32, 0.08, 0.014);
    const brandBadgeFaceGeo = new THREE.PlaneGeometry(0.3, 0.072);
    const subLedHousingGeo = new THREE.BoxGeometry(0.072, 0.34, 0.016);
    const subLedSegGeo = new THREE.BoxGeometry(0.046, 0.026, 0.014);
    const stageLfeBodyGeo = new THREE.BoxGeometry(0.54, 0.24, 0.32);

    return {
      surroundCabinetGeo,
      surroundBaffleGeo,
      surroundGrilleRimGeo,
      surroundWooferRimGeo,
      surroundWooferSurroundGeo,
      surroundWooferConeGeo,
      surroundDustCapGeo,
      surroundHornGeo,
      surroundHornBackGeo,
      surroundPortGeo,
      wallPlateGeo,
      yokeArmGeo,
      yokeRearBarGeo,
      pivotBoltGeo,
      atmosCabinetGeo,
      atmosBaffleGeo,
      atmosWooferRimGeo,
      atmosWooferConeGeo,
      atmosTweeterPodGeo,
      atmosCeilingPlateGeo,
      atmosDropArmGeo,
      towerPlinthGeo,
      subCabinetGeo,
      subBaffleGeo,
      subWooferRimGeo,
      subWooferSurroundGeo,
      subWooferConeGeo,
      subDustCapGeo,
      subSlotPortGeo,
      lineArrayCabinetGeo,
      lineArrayBaffleGeo,
      lineMidRimGeo,
      lineMidConeGeo,
      lineHornGeo,
      rigBracketGeo,
      grilleBarVGeo,
      grilleBarHGeo,
      grilleGuardRodGeo,
      hexBoltGeo,
      phasePlugGeo,
      coneStiffenerGeo,
      hornDividerGeo,
      compressionDomeGeo,
      portTrimRingGeo,
      heatsinkFinGeo,
      terminalPlateGeo,
      speakonJackGeo,
      yokeKnobGeo,
      safetyCableGeo,
      coaxSpiderGeo,
      atmosBulletGeo,
      flushBoltGeo,
      splayLinkGeo,
      splayPinGeo,
      flushCeilingTrimGeo,
      flushCeilingGrilleGeo,
      cobaltAtmosBezelGeo,
      cobaltAtmosTrimGeo,
      cobaltAtmosGrilleGeo,
      cobaltAtmosDriverRimGeo,
      cobaltAtmosDriverConeGeo,
      cobaltAtmosTweeterGeo,
      brandBadgePlateGeo,
      brandBadgeFaceGeo,
      subLedHousingGeo,
      subLedSegGeo,
      stageLfeBodyGeo,
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((g) => g.dispose());
    };
  }, [geometries]);

  const materials = useMemo(() => {
    const isMatteSpeakerHall = isSovereign2d || isVioletWave;
    const cabinetMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: isVioletWave ? '#141316' : isSovereign2d ? '#121418' : isBiophilicMoss ? '#23272b' : '#171920',
        roughness: isMatteSpeakerHall ? 1.0 : isBiophilicMoss ? 0.88 : 0.72,
        metalness: isMatteSpeakerHall ? 0.0 : isBiophilicMoss ? 0.03 : 0.12,
        envMapIntensity: isMatteSpeakerHall ? 0 : 1,
      }),
      screenBounceUniforms,
    );

    const baffleMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        map: speakerGrilleMap,
        color: isVioletWave ? '#0e0d10' : isSovereign2d ? '#0e1014' : isBiophilicMoss ? '#191c20' : '#101217',
        roughness: isMatteSpeakerHall ? 1.0 : isBiophilicMoss ? 0.92 : 0.88,
        metalness: isMatteSpeakerHall ? 0.0 : isBiophilicMoss ? 0.02 : 0.06,
        envMapIntensity: isMatteSpeakerHall ? 0 : 1,
      }),
      screenBounceUniforms,
    );

    const coneMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: isVioletWave ? '#19181d' : isSovereign2d ? '#181b21' : '#20242e',
        roughness: isMatteSpeakerHall ? 1.0 : 0.6,
        metalness: isMatteSpeakerHall ? 0.0 : 0.16,
        envMapIntensity: isMatteSpeakerHall ? 0 : 1,
      }),
      screenBounceUniforms,
    );

    const rubberMat = new THREE.MeshStandardMaterial({
      color: '#0c0d10',
      roughness: isMatteSpeakerHall ? 0.96 : 0.44,
      metalness: isMatteSpeakerHall ? 0.0 : 0.05,
      envMapIntensity: isMatteSpeakerHall ? 0 : 1,
    });

    const metalTrimMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: isVioletWave
          ? '#222126'
          : isSovereign2d
            ? '#5e4c2e'
            : isBiophilicMoss
              ? '#272b30'
              : isImaxLaser || isDolbyMediumLuxury || isParametricObsidian
                ? '#181b22'
                : isModernMultiplex || isVolcanicCopper2d || isMandap2d
                  ? '#1c1f26'
                  : isWarmBrass
                    ? '#a88743'
                    : '#4a5365',
        normalMap: isBiophilicMoss || isMatteSpeakerHall ? undefined : brushedMetalTex.normalMap,
        normalScale: new THREE.Vector2(0.3, 0.3),
        roughnessMap: isBiophilicMoss || isMatteSpeakerHall ? undefined : brushedMetalTex.roughnessMap,
        roughness: isMatteSpeakerHall
          ? 0.98
          : isBiophilicMoss
            ? 0.82
            : isModernMultiplex || isVolcanicCopper2d || isMandap2d || isParametricObsidian || isImaxLaser || isDolbyMediumLuxury
              ? 0.4
              : 0.22,
        metalness: isMatteSpeakerHall
          ? 0.0
          : isBiophilicMoss
            ? 0.08
            : isModernMultiplex || isVolcanicCopper2d || isMandap2d || isParametricObsidian || isImaxLaser || isDolbyMediumLuxury
              ? 0.72
              : 0.92,
        envMapIntensity: isMatteSpeakerHall ? 0 : 1,
      }),
      screenBounceUniforms,
    );

    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: isVioletWave ? '#1c1b20' : isSovereign2d ? '#181b21' : isBiophilicMoss ? '#1e2226' : '#252932',
      normalMap: isBiophilicMoss || isMatteSpeakerHall ? undefined : brushedMetalTex.normalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: isBiophilicMoss || isMatteSpeakerHall ? undefined : brushedMetalTex.roughnessMap,
      roughness: isMatteSpeakerHall ? 0.98 : isBiophilicMoss ? 0.8 : 0.3,
      metalness: isMatteSpeakerHall ? 0.0 : isBiophilicMoss ? 0.12 : 0.88,
      envMapIntensity: isMatteSpeakerHall ? 0 : 1,
    });

    const phasePlugMat = new THREE.MeshStandardMaterial({
      color: isVioletWave ? '#2a282e' : isSovereign2d ? '#5a4a2f' : isBiophilicMoss ? '#4b5563' : isWarmBrass ? '#d4af37' : '#94a3b8',
      normalMap: isMatteSpeakerHall ? undefined : brushedMetalTex.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: isMatteSpeakerHall ? undefined : brushedMetalTex.roughnessMap,
      roughness: isMatteSpeakerHall ? 0.96 : 0.2,
      metalness: isMatteSpeakerHall ? 0.0 : 0.94,
      envMapIntensity: isMatteSpeakerHall ? 0 : 1,
    });

    const hornThroatMat = new THREE.MeshStandardMaterial({
      color: isVioletWave ? '#111014' : isSovereign2d ? '#15181e' : '#181c24',
      normalMap: isBiophilicMoss || isMatteSpeakerHall ? undefined : brushedMetalTex.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughness: isMatteSpeakerHall ? 0.98 : isBiophilicMoss ? 0.68 : 0.28,
      metalness: isMatteSpeakerHall ? 0.0 : isBiophilicMoss ? 0.14 : 0.72,
      envMapIntensity: isMatteSpeakerHall ? 0 : 1,
    });

    const portVoidMat = new THREE.MeshBasicMaterial({
      color: '#040406',
    });

    const statusLedMat = new THREE.MeshStandardMaterial({
      color: lightingProfile.accentColor,
      emissive: lightingProfile.accentColor,
      emissiveIntensity: isVioletWave ? 0 : isBiophilicMoss ? 0.2 + lightFactor * 0.2 : 0.45 + (1 - lightFactor) * 0.25,
      roughness: isVioletWave ? 1.0 : 0.2,
    });

    const cobaltAtmosBezelMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#2c313b',
        normalMap: brushedMetalTex.normalMap,
        normalScale: new THREE.Vector2(0.28, 0.28),
        roughnessMap: brushedMetalTex.roughnessMap,
        roughness: 0.4,
        metalness: 0.66,
      }),
      screenBounceUniforms,
    );

    const cobaltAtmosBronzeTrimMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#5a4230',
        roughness: 0.44,
        metalness: 0.56,
      }),
      screenBounceUniforms,
    );

    const cobaltAtmosGrilleMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        map: speakerGrilleMap,
        color: '#272c36',
        roughness: 0.84,
        metalness: 0.14,
      }),
      screenBounceUniforms,
    );

    const brandBadgeFaceMat = new THREE.MeshStandardMaterial({
      map: brandBadgeMap,
      emissive: '#ffffff',
      emissiveMap: brandBadgeMap,
      emissiveIntensity: isVioletWave ? 0 : isSovereign2d ? 0.04 : 0.38,
      roughness: isMatteSpeakerHall ? 0.96 : 0.26,
      metalness: isMatteSpeakerHall ? 0.0 : 0.62,
      envMapIntensity: isMatteSpeakerHall ? 0 : 1,
    });

    const accentHex = getSpeakerBadgeSpec(config).accent;
    const subLedColors = [
      accentHex,
      accentHex,
      accentHex,
      accentHex,
      '#38bdf8',
      '#38bdf8',
      '#f59e0b',
      '#ef4444',
    ];
    const subLedMats: THREE.MeshStandardMaterial[][] = [0, 1, 2].map(() =>
      subLedColors.map(
        (hex) =>
          new THREE.MeshStandardMaterial({
            color: '#11161f',
            emissive: hex,
            emissiveIntensity: 0.14,
            toneMapped: false,
            roughness: 0.22,
          }),
      ),
    );

    return {
      cabinetMat,
      baffleMat,
      coneMat,
      rubberMat,
      metalTrimMat,
      darkSteelMat,
      phasePlugMat,
      hornThroatMat,
      portVoidMat,
      statusLedMat,
      cobaltAtmosBezelMat,
      cobaltAtmosBronzeTrimMat,
      cobaltAtmosGrilleMat,
      brandBadgeFaceMat,
      subLedMats,
    };
  }, [
    speakerGrilleMap,
    brandBadgeMap,
    brushedMetalTex,
    config,
    isWarmBrass,
    isModernMultiplex,
    isVolcanicCopper2d,
    isMandap2d,
    isParametricObsidian,
    isBiophilicMoss,
    isSovereign2d,
    isImaxLaser,
    isDolbyMediumLuxury,
    lightingProfile.accentColor,
    screenBounceUniforms,
    lightFactor,
  ]);

  useEffect(() => {
    return () => {
      materials.subLedMats.forEach((row) => row.forEach((m) => m.dispose()));
      Object.entries(materials).forEach(([k, v]) => {
        if (k !== 'subLedMats' && v instanceof THREE.Material) {
          v.dispose();
        }
      });
    };
  }, [materials]);

  // Animate subwoofer bass LED indicator bars via cinemaAudioEngine FFT
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const analyser = cinemaAudioEngine.getAnalyserNode();
    let bassEnergy = 0;

    if (analyser && cinemaAudioEngine.isRunning) {
      if (!indoorFftRef.current || indoorFftRef.current.length !== analyser.frequencyBinCount) {
        indoorFftRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      }
      analyser.getByteFrequencyData(indoorFftRef.current);
      const binCount = Math.min(24, indoorFftRef.current.length);
      let sum = 0;
      for (let i = 0; i < binCount; i++) {
        sum += indoorFftRef.current[i];
      }
      bassEnergy = binCount > 0 ? sum / (binCount * 255) : 0;
    }

    const smoothed = indoorSmoothedBassRef.current;
    for (let s = 0; s < 3; s++) {
      const targetLevel =
        bassEnergy > 0.015
          ? THREE.MathUtils.clamp(bassEnergy * (1.35 + (s % 2) * 0.08), 0, 1)
          : 0;
      smoothed[s] = THREE.MathUtils.damp(smoothed[s], targetLevel, targetLevel > smoothed[s] ? 18 : 7, dt);
      const activeBars = smoothed[s] * 8;

      for (let seg = 0; seg < 8; seg++) {
        const mat = materials.subLedMats[s]?.[seg];
        if (!mat) continue;
        const barFill = THREE.MathUtils.clamp(activeBars - seg, 0, 1);
        mat.emissiveIntensity = barFill > 0.08 ? 0.35 + barFill * 2.1 : 0.08 + lightFactor * 0.12;
      }
    }

    // Physical subwoofer woofer cone excursion driven by real FFT bass pressure
    const cones = subConeGroupRefs.current;
    for (let c = 0; c < cones.length; c++) {
      const grp = cones[c];
      if (!grp) continue;
      const towerIdx = Math.floor(c / 2) % 3;
      grp.position.z = smoothed[towerIdx] * 0.032;
    }
  });

  // Compute safe side-wall surround bay coordinates (concealed in ICE side wall modules, ScreenX panoramic walls, The Deccan basalt/emerald bays, Sovereign custom monoliths & Walnut/Champagne private salons)
  const sideSpeakerPositions = useMemo(() => {
    const arr: { x: number; y: number; z: number; side: -1 | 1; bayIdx: number }[] = [];
    if (isPrivateVolcanic || isPrivateChampagne || isIce || isScreenX || isSovereign2d) return arr;
    if (isDeccanDolby) {
      // 2 sleek matte-black directional surround speakers per side: one ahead of the river canyon, one in middle green bay below the rising river curve
      const placements = [
        { z: frontZ + 7.15, y: 3.95 },
        { z: -2.0, y: 4.15 },
      ];
      placements.forEach((pl, idx) => {
        ([-1, 1] as const).forEach((side) => {
          arr.push({
            x: side * (W / 2 - 0.25),
            y: pl.y,
            z: pl.z,
            side,
            bayIdx: idx,
          });
        });
      });
      return arr;
    }
    if (isKakatiyaDolby) {
      // Sleek matte-black Dolby surround speakers mounted cleanly on the charcoal-stone temple pilasters ascending with the seating rake
      const bayCount = Math.max(5, config.wallBayCount);
      const zMin = -L * 0.44;
      const zMax = L * 0.44;
      const baySpan = (zMax - zMin) / bayCount;
      const springY = (H - 0.34) * 0.58;
      for (let i = 1; i <= bayCount; i++) {
        const spkZ = zMin + i * baySpan;
        const rowFrac = THREE.MathUtils.clamp(
          (spkZ - config.firstRowZ) / Math.max(0.5, config.rowSpacing),
          0,
          Math.max(0, config.seatingRows - 1),
        );
        const spkY = Math.min(springY - 0.65, Math.max(3.15, rowFrac * config.rowElevationStep + 2.35));
        ([-1, 1] as const).forEach((side) => {
          arr.push({
            x: side * (W / 2 - 0.63),
            y: spkY,
            z: spkZ,
            side,
            bayIdx: i - 1,
          });
        });
      }
      return arr;
    }
    if (isCobaltVeilDolby) {
      // 6 symmetrical matte-black directional surround speakers mounted cleanly along the molten-amber wave ridge
      const countPerSide = 6;
      const zMin = -L * 0.482;
      const zMax = L * 0.482;
      const zStart = Math.max(frontZ + 5.2, config.firstRowZ - 0.8);
      const zEnd = Math.min(backZ - 2.6, config.firstRowZ + (config.seatingRows - 1) * config.rowSpacing + 0.4);
      for (let i = 0; i < countPerSide; i++) {
        const t = countPerSide > 1 ? i / (countPerSide - 1) : 0.5;
        const spkZ = THREE.MathUtils.lerp(zStart, zEnd, t);
        const u = THREE.MathUtils.clamp((spkZ - zMin) / Math.max(1, zMax - zMin), 0, 1);
        const { amberTopY } = getDolbyVeilWaveHeights(u, H, topTierY);
        const spkY = amberTopY + 0.36;
        ([-1, 1] as const).forEach((side) => {
          arr.push({
            x: side * (W / 2 - 0.45),
            y: spkY,
            z: spkZ,
            side,
            bayIdx: i,
          });
        });
      }
      return arr;
    }
    if (isMandap2d) {
      const bayCount = 5;
      const zMin = -L * 0.415;
      const zMax = L * 0.415;
      const baySpan = (zMax - zMin) / bayCount;
      const spkY = Math.min(H - 3.2, Math.max(topTierY + 1.15, H * 0.52));
      for (let i = 0; i < bayCount; i++) {
        const bayMidZ = zMin + (i + 0.5) * baySpan;
        ([-1, 1] as const).forEach((side) => {
          arr.push({
            x: side * (W / 2 - 0.325),
            y: spkY,
            z: bayMidZ,
            side,
            bayIdx: i,
          });
        });
      }
      return arr;
    }
    if (isParametricObsidian) {
      // 5 rugged matte-black commercial surround speakers per side wall ascending gently toward rear rows
      const countPerSide = 5;
      const zStart = Math.max(frontZ + 4.8, config.firstRowZ - 1.0);
      const zEnd = Math.min(backZ - 2.6, config.firstRowZ + (config.seatingRows - 1) * config.rowSpacing + 0.2);
      const yLow = Math.max(4.6, H * 0.32);
      const yHigh = Math.min(H - 2.6, topTierY + 1.85);
      for (let i = 0; i < countPerSide; i++) {
        const t = countPerSide > 1 ? i / (countPerSide - 1) : 0.5;
        const spkZ = THREE.MathUtils.lerp(zStart, zEnd, t);
        const spkY = THREE.MathUtils.lerp(yLow, yHigh, t);
        ([-1, 1] as const).forEach((side) => {
          arr.push({
            x: side * (W / 2 - 0.68),
            y: spkY,
            z: spkZ,
            side,
            bayIdx: i,
          });
        });
      }
      return arr;
    }
    if (isDolbyMediumLuxury) {
      // Symmetrical row of neatly mounted black Dolby Atmos surround sound speakers along the mid-upper wall
      const countPerSide = 6;
      const zStart = Math.max(frontZ + 4.4, config.firstRowZ - 1.4);
      const zEnd = Math.min(backZ - 2.6, config.firstRowZ + (config.seatingRows - 1) * config.rowSpacing + 0.4);
      const midUpperY = Math.min(H - 2.15, Math.max(topTierY + 1.45, H * 0.62));
      for (let i = 0; i < countPerSide; i++) {
        const t = countPerSide > 1 ? i / (countPerSide - 1) : 0.5;
        const spkZ = THREE.MathUtils.lerp(zStart, zEnd, t);
        ([-1, 1] as const).forEach((side) => {
          arr.push({
            x: side * (W / 2 - 0.25),
            y: midUpperY,
            z: spkZ,
            side,
            bayIdx: i,
          });
        });
      }
      return arr;
    }

    if (isBiophilicMoss) {
      // Visible matte-charcoal surround speakers stepping cleanly down along the stadium rake inside wood-lined inset alcoves
      const { sideSpeakers } = getBiophilicSpeakerPositions(config, topTierY);
      sideSpeakers.forEach((spk, i) => {
        ([-1, 1] as const).forEach((side) => {
          arr.push({
            x: side * (W / 2 - 0.26),
            y: spk.y,
            z: spk.z,
            side,
            bayIdx: i,
          });
        });
      });
      return arr;
    }

    if (isArtDecoSunburst) {
      const bayCount = Math.max(1, wallBayZs.length - 1);
      for (let idx = 0; idx < bayCount; idx++) {
        const bayMidZ = (wallBayZs[idx] + wallBayZs[idx + 1]) * 0.5;
        const rowFrac = THREE.MathUtils.clamp(
          (bayMidZ - config.firstRowZ) / Math.max(0.5, config.rowSpacing),
          0,
          Math.max(0, config.seatingRows - 1),
        );
        const earLevelY = rowFrac * config.rowElevationStep + 1.32;
        ([-1, 1] as const).forEach((side) => {
          arr.push({
            x: side * (W / 2 - 0.25),
            y: earLevelY,
            z: bayMidZ,
            side,
            bayIdx: idx,
          });
        });
      }
      if (isArtDecoImax) {
        // Grand IMAX upper-tier 12-channel height surround array positioned cleanly above the sunburst chevron crown
        const upperCount = 6;
        const zStart = Math.max(frontZ + 5.2, config.firstRowZ - 1.2);
        const zEnd = Math.min(backZ - 2.6, config.firstRowZ + (config.seatingRows - 1) * config.rowSpacing + 0.6);
        const yLow = Math.max(12.8, H * 0.72);
        const yHigh = Math.min(H - 1.8, Math.max(topTierY + 4.0, H * 0.84));
        for (let i = 0; i < upperCount; i++) {
          const t = upperCount > 1 ? i / (upperCount - 1) : 0.5;
          const spkZ = THREE.MathUtils.lerp(zStart, zEnd, t);
          const spkY = THREE.MathUtils.lerp(yLow, yHigh, t);
          ([-1, 1] as const).forEach((side) => {
            arr.push({
              x: side * (W / 2 - 0.34),
              y: spkY,
              z: spkZ,
              side,
              bayIdx: bayCount + i,
            });
          });
        }
      }
      return arr;
    }

    if (isCobaltHorizonImax) {
      // 6 sleek matte-black tilted IMAX surround speakers per side mounted cleanly in the upper wall band above the neon IMAX® frame
      const countPerSide = 6;
      const zStart = Math.max(frontZ + 5.4, config.firstRowZ - 1.2);
      const zEnd = Math.min(backZ - 2.6, config.firstRowZ + (config.seatingRows - 1) * config.rowSpacing + 0.4);
      const yLow = Math.max(11.15, H * 0.74);
      const yHigh = Math.min(H - 1.55, Math.max(topTierY + 4.3, H * 0.85));
      for (let i = 0; i < countPerSide; i++) {
        const t = countPerSide > 1 ? i / (countPerSide - 1) : 0.5;
        const spkZ = THREE.MathUtils.lerp(zStart, zEnd, t);
        const spkY = THREE.MathUtils.lerp(yLow, yHigh, t);
        ([-1, 1] as const).forEach((side) => {
          arr.push({
            x: side * (W / 2 - 0.34),
            y: spkY,
            z: spkZ,
            side,
            bayIdx: i,
          });
        });
      }
      return arr;
    }

    if (isTreeOfLifeImax) {
      return getTreeOfLifeSideSpeakerPositions(config);
    }

    if (isReference400Imax) {
      // 6 dual-cabinet 12-channel IMAX surround speaker clusters per side wall ascending along the 30-deg rake
      const countPerSide = 6;
      const zStart = Math.max(frontZ + 4.8, config.firstRowZ - 0.8);
      const zEnd = Math.min(backZ - 2.3, config.firstRowZ + (config.seatingRows - 1) * config.rowSpacing + 0.8);
      const yLow = Math.max(6.85, H * 0.38);
      const yHigh = Math.min(H - 1.55, Math.max(topTierY + 3.2, H * 0.84));
      for (let i = 0; i < countPerSide; i++) {
        const t = countPerSide > 1 ? i / (countPerSide - 1) : 0.5;
        const spkZ = THREE.MathUtils.lerp(zStart, zEnd, t);
        const spkY = THREE.MathUtils.lerp(yLow, yHigh, t);
        ([-1, 1] as const).forEach((side) => {
          arr.push({
            x: side * (W / 2 - 0.44),
            y: spkY,
            z: spkZ,
            side,
            bayIdx: i,
          });
        });
      }
      return arr;
    }

    if (isModernMultiplex || isVolcanicCopper2d || isImaxLaser) {
      // Symmetrical horizontal rows of black surrounds mounted along the upper side walls cleanly above the signage band
      const countPerSide = L > 32 ? 7 : 6;
      const zStart = Math.max(frontZ + 4.8, config.firstRowZ - 2.2);
      const zEnd = Math.min(backZ - 2.8, config.firstRowZ + (config.seatingRows - 1) * config.rowSpacing + 0.6);
      const upperWallY = isImaxLaser
        ? Math.min(H - 1.55, Math.max(topTierY + 4.4, H * 0.835))
        : Math.min(H - 1.75, Math.max(topTierY + 2.0, H * 0.69));
      for (let i = 0; i < countPerSide; i++) {
        const t = i / (countPerSide - 1);
        const spkZ = THREE.MathUtils.lerp(zStart, zEnd, t);
        ([-1, 1] as const).forEach((side) => {
          arr.push({
            x: side * (W / 2 - 0.22),
            y: upperWallY,
            z: spkZ,
            side,
            bayIdx: i,
          });
        });
      }
      return arr;
    }

    if (isThunder4dx) {
      // Hidden surround sound speaker arrays integrated cleanly flush between the 3D parametric wall ribs
      const bayCount = Math.max(1, wallBayZs.length - 1);
      for (let idx = 0; idx < bayCount; idx++) {
        const bayMidZ = (wallBayZs[idx] + wallBayZs[idx + 1]) * 0.5;
        const rowFrac = THREE.MathUtils.clamp(
          (bayMidZ - config.firstRowZ) / Math.max(0.5, config.rowSpacing),
          0,
          Math.max(0, config.seatingRows - 1),
        );
        const spkY = Math.min(H - 1.8, Math.max(3.6, rowFrac * config.rowElevationStep + 3.05));
        ([-1, 1] as const).forEach((side) => {
          arr.push({
            x: side * (W / 2 - 0.14),
            y: spkY,
            z: bayMidZ,
            side,
            bayIdx: idx,
          });
        });
      }
      return arr;
    }

    if (isExoskeleton4dx) {
      const { sideSpeakers } = getExoskeletonSpeakerPositions(config, topTierY);
      sideSpeakers.forEach((sp, idx) => {
        ([-1, 1] as const).forEach((side) => {
          arr.push({
            x: side * (W / 2 - 0.34),
            y: sp.y,
            z: sp.z,
            side,
            bayIdx: idx,
          });
        });
      });
      return arr;
    }

    if (isArctic4dx) {
      // 5 evenly spaced matte-black commercial surround speakers per side wall angled along seating slope
      const spkCount = 5;
      const zStart = Math.max(frontZ + 4.4, config.firstRowZ - 0.8);
      const zEnd = Math.min(backZ - 2.6, config.firstRowZ + (config.seatingRows - 1) * config.rowSpacing + 0.2);
      for (let idx = 0; idx < spkCount; idx++) {
        const t = spkCount > 1 ? idx / (spkCount - 1) : 0.5;
        const sz = THREE.MathUtils.lerp(zStart, zEnd, t);
        const sy = Math.min(H - 2.2, Math.max(3.8, THREE.MathUtils.lerp(3.8, topTierY + 2.25, t)));
        ([-1, 1] as const).forEach((side) => {
          arr.push({
            x: side * (W / 2 - 0.26),
            y: sy,
            z: sz,
            side,
            bayIdx: idx,
          });
        });
      }
      return arr;
    }

    if (isCrimson4dx) {
      // Directional surround sound speakers interleaved cleanly at bay midpoints between wind blowers & SFX nozzles
      const bayCount = Math.max(1, wallBayZs.length - 1);
      for (let idx = 0; idx < bayCount; idx++) {
        const bayMidZ = (wallBayZs[idx] + wallBayZs[idx + 1]) * 0.5;
        const rowFrac = THREE.MathUtils.clamp(
          (bayMidZ - config.firstRowZ) / Math.max(0.5, config.rowSpacing),
          0,
          Math.max(0, config.seatingRows - 1),
        );
        const spkY = Math.min(H - 1.75, Math.max(3.6, rowFrac * config.rowElevationStep + 3.05));
        ([-1, 1] as const).forEach((side) => {
          arr.push({
            x: side * (W / 2 - 0.24),
            y: spkY,
            z: bayMidZ,
            side,
            bayIdx: idx,
          });
        });
      }
      return arr;
    }

    if (isKinetic4dx) {
      // 4 sleek matte-black side surround speakers per wall positioned cleanly between the amber dado shelf and cyan LED line
      const kineticCoords: [number, number][] = [
        [-8.6, 3.1],
        [-3.6, 3.6],
        [1.4, 4.48],
        [6.8, 5.82],
      ];
      kineticCoords.forEach(([spkZ, spkY], idx) => {
        ([-1, 1] as const).forEach((side) => {
          arr.push({
            x: side * (W / 2 - 0.36),
            y: spkY,
            z: spkZ,
            side,
            bayIdx: idx,
          });
        });
      });
      return arr;
    }

    if (isVioletWave) {
      // 6 matte-black pro two-way wall-mount surround speakers per side seated cleanly above the sloped black dado
      // and safely BELOW the continuous icy-lavender zig-zag LED contour valleys (tightened 28.6m hall)
      const vwCoords: [number, number][] = [
        [-9.4, 3.35],
        [-4.8, 3.52],
        [-0.2, 4.18],
        [4.2, 4.88],
        [8.6, 5.82],
        [12.6, 6.66],
      ];
      vwCoords.forEach(([spkZ, spkY], idx) => {
        ([-1, 1] as const).forEach((side) => {
          arr.push({
            x: side * (W / 2 - 0.56),
            y: spkY,
            z: spkZ,
            side,
            bayIdx: idx,
          });
        });
      });
      return arr;
    }

    const usableBays = wallBayZs.filter((_, idx) => idx >= 1 && idx <= wallBayZs.length - 1);
    usableBays.forEach((bz, idx) => {
      const spkZ = Math.min(backZ - 1.15, bz + 0.82);
      const spkY = Math.min(
        H - 1.35,
        Math.max(2.35, topTierY + 2.25 - (usableBays.length - 1 - idx) * 0.16),
      );
      ([-1, 1] as const).forEach((side) => {
        arr.push({
          x: side * (W / 2 - 0.22),
          y: spkY,
          z: spkZ,
          side,
          bayIdx: idx,
        });
      });
    });
    return arr;
  }, [isPrivateVolcanic, isPrivateChampagne, isDolbyMediumLuxury, isCobaltVeilDolby, isKakatiyaDolby, isDeccanDolby, isIce, isScreenX, isMandap2d, isParametricObsidian, isBiophilicMoss, isSovereign2d, isVioletWave, isArtDecoSunburst, isModernMultiplex, isVolcanicCopper2d, isCobaltHorizonImax, isTreeOfLifeImax, isReference400Imax, isImaxLaser, isCrimson4dx, isArctic4dx, isThunder4dx, isExoskeleton4dx, isKinetic4dx, config, wallBayZs, frontZ, backZ, H, topTierY, W, L]);

  // Rear-wall surround speakers: dedicated speakers flanking the projector booth window & back wall (omitted on concealed Deccan rear topography, private salons & ScreenX 3-wall halls)
  const rearSpeakerPositions = useMemo(() => {
    if (isPrivateVolcanic || isPrivateChampagne || isScreenX || isDeccanDolby) return [];
    if (isExoskeleton4dx) {
      const { rearSpeakers } = getExoskeletonSpeakerPositions(config, topTierY);
      return rearSpeakers.map((rsp) => ({
        x: rsp.x,
        y: rsp.y,
        z: backZ - 0.36,
        yaw: Math.PI - Math.sign(rsp.x) * 0.18,
        pitch: 0.14,
      }));
    }
    const boothY = isIce
      ? Math.min(H - 1.65, Math.max(10.35, topTierY + 5.6))
      : Math.min(H - 1.4, topTierY + 3.25);
    const boothWinW = Math.min(4.8, W * 0.42);
    const boothWinH = Math.min(1.42, H * 0.24);
    const winTop = Math.min(H - 0.28, boothY + boothWinH / 2);
    const winBot = Math.max(0.25, boothY - boothWinH / 2);
    const winMidY = (winTop + winBot) / 2;
    const rearZ = isCobaltVeilDolby
      ? backZ - 0.46
      : isParametricObsidian
        ? backZ - 0.68
        : isKakatiyaDolby
          ? backZ - 0.27
          : isBiophilicMoss || isKinetic4dx
            ? backZ - 0.32
            : backZ - 0.21;

    const list: { x: number; y: number; z: number; yaw: number; pitch: number }[] = [];

    const boothSideX = Math.min(W / 2 - 0.68, boothWinW / 2 + 0.78);
    ([-1, 1] as const).forEach((side) => {
      list.push({
        x: side * boothSideX,
        y: winMidY,
        z: rearZ,
        yaw: Math.PI - side * (isBiophilicMoss ? 0.06 : 0.14),
        pitch: 0,
      });
    });

    if (W >= 14.0 && !isIce) {
      const cornerX = Math.max(boothSideX + 1.45, Math.min(W * 0.38, W / 2 - 1.05));
      const cornerY = Math.min(H - 1.2, Math.max(2.35, winMidY - 0.12));
      ([-1, 1] as const).forEach((side) => {
        list.push({
          x: side * cornerX,
          y: cornerY,
          z: rearZ,
          yaw: Math.PI - side * (isBiophilicMoss ? 0.08 : 0.24),
          pitch: 0,
        });
      });
    }

    const crownClearance = H - winTop;
    const underBoothClearY = topTierY + 2.58;
    const canFitUnderBooth = winBot - (topTierY + 2.42) >= 0.65;
    const rearCenterY =
      crownClearance >= 0.92
        ? winTop + 0.48
        : underBoothClearY;
    if (!isIce && !isBiophilicMoss && (crownClearance >= 0.92 || canFitUnderBooth)) {
      list.push({
        x: 0,
        y: rearCenterY,
        z: rearZ,
        yaw: Math.PI,
        pitch: 0.12,
      });
    }

    return list;
  }, [isPrivateVolcanic, isPrivateChampagne, isIce, isScreenX, isKakatiyaDolby, isDeccanDolby, isCobaltVeilDolby, isParametricObsidian, isBiophilicMoss, isExoskeleton4dx, isKinetic4dx, config, W, H, topTierY, backZ]);

  // Overhead height speaker coordinates (ICE, ScreenX, Modern Multiplex, Dolby Atmos, IMAX 12-Channel, Private Salons & bespoke 4DX ceilings)
  const atmosSpeakerPositions = useMemo(() => {
    const pts: { x: number; y: number; z: number; side: -1 | 1 }[] = [];
    if (isCobaltHorizonImax || isSovereign2d) {
      // IMAX Cobalt Horizon & Aurelia Grand Sovereign render their own bespoke overhead speaker rigs
      return pts;
    }
    if (isTreeOfLifeImax) {
      return getTreeOfLifeCeilingSpeakerPositions(config);
    }
    if (isReference400Imax) {
      // 8 overhead height speakers recessed directly inside the matte-black ceiling acoustic clouds
      const xs = [-W * 0.22, W * 0.22];
      const zStart = Math.max(frontZ + 3.4, config.firstRowZ - 1.4);
      const zEnd = Math.min(backZ - 2.6, config.firstRowZ + (config.seatingRows - 1) * config.rowSpacing + 0.6);
      xs.forEach((x, xi) => {
        for (let zi = 0; zi < 4; zi++) {
          pts.push({
            x,
            y: H - 0.464,
            z: THREE.MathUtils.lerp(zStart, zEnd, zi / 3),
            side: xi === 0 ? -1 : 1,
          });
        }
      });
      return pts;
    }
    if (isExoskeleton4dx) {
      // 12 heavy-duty Dolby Atmos speaker pods clamped directly under the open matte-black industrial trusses
      const xs = [-W * 0.26, W * 0.26];
      for (let zi = 0; zi < 6; zi++) {
        const tz = frontZ + 4.4 + zi * ((L - 8.2) / 5);
        xs.forEach((x, xi) => {
          pts.push({
            x,
            y: H - 0.6,
            z: tz,
            side: xi === 0 ? -1 : 1,
          });
        });
      }
      return pts;
    }
    if (isKakatiyaDolby) {
      // Inner channel (5 compact Atmos pods/side) & outer channel (3 Atmos pods/side), framing the central starlight tray
      [-W * 0.22, W * 0.22].forEach((x, xi) => {
        [-L * 0.34, -L * 0.18, -L * 0.02, L * 0.14, L * 0.3].forEach((z) => {
          pts.push({
            x,
            y: H - 0.28,
            z,
            side: xi === 0 ? -1 : 1,
          });
        });
      });
      [-W * 0.365, W * 0.365].forEach((x, xi) => {
        [-L * 0.25, 0.01 * L, L * 0.27].forEach((z) => {
          pts.push({
            x,
            y: H - 0.26,
            z,
            side: xi === 0 ? -1 : 1,
          });
        });
      });
      return pts;
    }
    if (isDeccanDolby) {
      // 16 concealed perforated flush Dolby Atmos ceiling grilles integrated cleanly into monsoon acoustic canopy bays
      const xs = [-W * 0.27, -W * 0.095, W * 0.095, W * 0.27];
      const zs = [-L * 0.28, -L * 0.095, L * 0.095, L * 0.28];
      xs.forEach((x, xi) => {
        zs.forEach((z) => {
          pts.push({
            x,
            y: H - 0.16,
            z,
            side: xi < 2 ? -1 : 1,
          });
        });
      });
      return pts;
    }
    if (isCobaltVeilDolby) {
      const xs = [-W * 0.25, 0, W * 0.25];
      const zs = [-L * 0.28, -L * 0.095, L * 0.095, L * 0.28];
      xs.forEach((x, xi) => {
        zs.forEach((z) => {
          pts.push({
            x,
            y: H - 0.2,
            z,
            side: xi === 0 ? -1 : 1,
          });
        });
      });
      return pts;
    }
    if (isScreenX) {
      if (config.ceilingLightStyle === 'screenx_stepped_tray_pods') {
        const xs = [-W * 0.145, W * 0.145];
        const zs = [-L * 0.255, -L * 0.085, L * 0.085, L * 0.255];
        xs.forEach((x, xi) => {
          zs.forEach((z) => {
            pts.push({
              x,
              y: H - 0.204,
              z,
              side: xi === 0 ? -1 : 1,
            });
          });
        });
        return pts;
      }
      const xs = [-W * 0.25, W * 0.25];
      const zs = [-L * 0.27, -L * 0.09, L * 0.09, L * 0.27];
      xs.forEach((x, xi) => {
        zs.forEach((z) => {
          pts.push({
            x,
            y: H - 0.195,
            z,
            side: xi === 0 ? -1 : 1,
          });
        });
      });
      return pts;
    }
    if (isPrivateVolcanic) {
      const xs = [-W * 0.24, W * 0.24];
      const zs = [-1.6, 1.6];
      xs.forEach((x, xi) => {
        zs.forEach((z) => {
          pts.push({
            x,
            y: H - 0.214,
            z,
            side: xi === 0 ? -1 : 1,
          });
        });
      });
      return pts;
    }
    if (isPrivateChampagne) {
      const xs = [-W * 0.31, W * 0.31];
      const zs = [-L * 0.09, L * 0.09];
      xs.forEach((x, xi) => {
        zs.forEach((z) => {
          pts.push({
            x,
            y: H - 0.212,
            z,
            side: xi === 0 ? -1 : 1,
          });
        });
      });
      return pts;
    }
    if (isMandap2d) {
      const xs = [-W * 0.125, W * 0.125];
      const zs = [-L * 0.335, -L * 0.193, 0, L * 0.193, L * 0.335];
      xs.forEach((x, xi) => {
        zs.forEach((z) => {
          pts.push({
            x,
            y: H - 0.188,
            z,
            side: xi === 0 ? -1 : 1,
          });
        });
      });
      return pts;
    }
    if (isParametricObsidian) {
      const countPerRow = 4;
      const xs = [-W * 0.3, -W * 0.1, W * 0.1, W * 0.3];
      const zStart = Math.max(frontZ + 5.2, config.firstRowZ - 3.0);
      const zEnd = Math.min(backZ - 3.6, config.firstRowZ + (config.seatingRows - 1) * config.rowSpacing + 0.4);
      xs.forEach((x, xi) => {
        for (let i = 0; i < countPerRow; i++) {
          const t = countPerRow > 1 ? i / (countPerRow - 1) : 0.5;
          pts.push({
            x,
            y: H - 0.2,
            z: THREE.MathUtils.lerp(zStart, zEnd, t),
            side: xi < 2 ? -1 : 1,
          });
        }
      });
      return pts;
    }
    if (isBiophilicMoss) {
      const countPerRow = 4;
      const xs = [-W * 0.27, -W * 0.09, W * 0.09, W * 0.27];
      const zStart = Math.max(frontZ + 4.4, config.firstRowZ - 2.8);
      const zEnd = Math.min(backZ - 3.0, config.firstRowZ + (config.seatingRows - 1) * config.rowSpacing + 0.8);
      xs.forEach((x, xi) => {
        for (let i = 0; i < countPerRow; i++) {
          const t = countPerRow > 1 ? i / (countPerRow - 1) : 0.5;
          pts.push({
            x,
            y: H - 0.205,
            z: THREE.MathUtils.lerp(zStart, zEnd, t),
            side: xi < 2 ? -1 : 1,
          });
        }
      });
      return pts;
    }
    if (isIce || isModernMultiplex || isVolcanicCopper2d || isImaxLaser || isCrimson4dx || isArctic4dx || isThunder4dx || isDolbyMediumLuxury) {
      const countPerRow = isIce
        ? 6
        : isModernMultiplex || isImaxLaser
          ? L > 32
            ? 7
            : 6
          : isCrimson4dx || isArctic4dx || isThunder4dx || isDolbyMediumLuxury || isVolcanicCopper2d || isBiophilicMoss
            ? 5
            : 7;
      const xs = [-W * 0.22, W * 0.22];
      const zStart = Math.max(frontZ + 4.2, config.firstRowZ - 3.4);
      const zEnd = Math.min(backZ - 3.0, config.firstRowZ + (config.seatingRows - 1) * config.rowSpacing + 1.4);
      const iceCeilingY =
        config.ceilingLightStyle === 'ice_origami_baffles'
          ? H - 0.34
          : config.ceilingLightStyle === 'ice_wave_timber_fins'
            ? H - 0.28
            : H - 0.22;
      xs.forEach((x, xi) => {
        for (let i = 0; i < countPerRow; i++) {
          const t = countPerRow > 1 ? i / (countPerRow - 1) : 0.5;
          pts.push({
            x,
            y: isIce
              ? iceCeilingY
              : isImaxLaser && !isAuroraMinimal && !isAmberHorizontal
                ? H - 0.68
                : isCrimson4dx
                  ? H - 0.56
                  : isArctic4dx
                    ? H - 0.23
                    : isVolcanicCopper2d
                    ? H - 0.34
                    : isBiophilicMoss
                      ? H - 0.205
                      : H - 0.24,
            z: THREE.MathUtils.lerp(zStart, zEnd, t),
            side: xi === 0 ? -1 : 1,
          });
        }
      });
      return pts;
    }

    if (isKinetic4dx) {
      // 3 longitudinal overhead Atmos lines cleanly spaced between ceiling wind turbines & mist manifolds
      const xs = [-W * 0.27, 0, W * 0.27];
      const zStart = Math.max(frontZ + 4.8, config.firstRowZ - 2.0);
      const zEnd = Math.min(backZ - 2.6, config.firstRowZ + (config.seatingRows - 1) * config.rowSpacing + 0.6);
      xs.forEach((x, xi) => {
        for (let i = 0; i < 5; i++) {
          const t = i / 4;
          pts.push({
            x,
            y: H - 0.23,
            z: THREE.MathUtils.lerp(zStart, zEnd, t),
            side: xi === 0 ? -1 : 1,
          });
        }
      });
      return pts;
    }

    if (isArtDecoImax) {
      // Grand Midnight Deco IMAX: 10 overhead coaxial Atmos pods arranged neatly inside the coffered starlight ceiling bays
      const xs = [-W * 0.225, W * 0.225];
      const zStart = Math.max(frontZ + 4.8, config.firstRowZ - 2.4);
      const zEnd = Math.min(backZ - 3.2, config.firstRowZ + (config.seatingRows - 1) * config.rowSpacing + 0.8);
      xs.forEach((x, xi) => {
        for (let i = 0; i < 5; i++) {
          pts.push({
            x,
            y: H - 0.54,
            z: THREE.MathUtils.lerp(zStart, zEnd, i / 4),
            side: xi === 0 ? -1 : 1,
          });
        }
      });
      return pts;
    }

    const xs = [-W * 0.22, W * 0.22];
    const zs = [-L * 0.18, L * 0.08];
    xs.forEach((x, xi) => {
      zs.forEach((z) => {
        pts.push({
          x,
          y: H - 0.2,
          z,
          side: xi === 0 ? -1 : 1,
        });
      });
    });
    return pts;
  }, [isScreenX, isPrivateVolcanic, isPrivateChampagne, isDolbyMediumLuxury, isCobaltVeilDolby, isKakatiyaDolby, isDeccanDolby, isCobaltHorizonImax, isSovereign2d, isTreeOfLifeImax, isReference400Imax, isArtDecoImax, isIce, isModernMultiplex, isVolcanicCopper2d, isMandap2d, isParametricObsidian, isBiophilicMoss, isImaxLaser, isAuroraMinimal, isAmberHorizontal, isCrimson4dx, isArctic4dx, isThunder4dx, isKinetic4dx, W, L, H, frontZ, backZ, config.ceilingLightStyle, config.firstRowZ, config.seatingRows, config.rowSpacing]);

  // Front Proscenium / Behind-Screen Dual-18" Cinema Subwoofers + 3-Way Line-Array Towers (all bottom/front-of-screen speakers omitted across every theater to prevent clipping through floating or wall-to-wall screens)
  const frontTowerPositions = useMemo(() => {
    return [] as { x: number; y: number; z: number; side: -1 | 0 | 1 }[];
  }, []);

  const renderSurroundUnit = (key: string, recessedFlush = false, proMeshGrille = false) => (
    <group key={key} scale={speakerScale}>
      {!recessedFlush && (
        <>
          {/* Flush Wall Mounting Plate + Corner Anchors */}
          <mesh position={[0, 0, 0.015]} geometry={geometries.wallPlateGeo} material={materials.darkSteelMat} />
          {[
            [-0.085, 0.14],
            [0.085, 0.14],
            [-0.085, -0.14],
            [0.085, -0.14],
          ].map(([bx, by], bi) => (
            <mesh key={`wbolt-${bi}`} position={[bx, by, 0.032]} geometry={geometries.hexBoltGeo} material={materials.phasePlugMat} />
          ))}

          {/* Heavy-Duty Steel U-Yoke Bracket + Knurled Pivot Tension Knobs */}
          <mesh position={[0, 0, 0.055]} geometry={geometries.yokeRearBarGeo} material={materials.darkSteelMat} />
          {[-0.265, 0.265].map((yx, yi) => (
            <group key={`yoke-${yi}`} position={[yx, 0, 0.18]}>
              <mesh geometry={geometries.yokeArmGeo} material={materials.darkSteelMat} />
              <mesh position={[0, 0, 0.12]} geometry={geometries.pivotBoltGeo} material={materials.metalTrimMat} />
              <mesh position={[Math.sign(yx) * 0.028, 0, 0.12]} geometry={geometries.yokeKnobGeo} material={materials.phasePlugMat} />
            </group>
          ))}

          {/* Braided Safety Cable Tether Loop */}
          <mesh position={[0, 0.12, 0.11]} rotation={[0.45, Math.PI / 2, 0]} geometry={geometries.safetyCableGeo} material={materials.phasePlugMat} />
        </>
      )}

      {/* Angled or Flush-Recessed Acoustic Cabinet */}
      <group
        position={recessedFlush ? [0, 0, -0.095] : [0, -0.02, 0.28]}
        rotation={recessedFlush ? [0, 0, 0] : [0.34, 0, 0]}
      >
        {/* Main Trapezoidal Cabinet */}
        <mesh
          geometry={geometries.surroundCabinetGeo}
          material={materials.cabinetMat}
          castShadow
        />

        {!recessedFlush && (
          <group position={[0, 0, -0.162]}>
            {/* Recessed Speakon Dual Terminal Plate & Sockets */}
            <mesh position={[0, -0.14, 0]} geometry={geometries.terminalPlateGeo} material={materials.darkSteelMat} />
            {[-0.036, 0.036].map((sx, si) => (
              <mesh key={`spk-${si}`} position={[sx, -0.14, -0.008]} geometry={geometries.speakonJackGeo} material={materials.phasePlugMat} />
            ))}
            {/* Die-Cast Rear Amplifier Heatsink Cooling Fins */}
            {[-0.08, -0.04, 0, 0.04, 0.08].map((fx, fi) => (
              <mesh key={`fin-${fi}`} position={[fx, 0.11, -0.01]} geometry={geometries.heatsinkFinGeo} material={materials.darkSteelMat} />
            ))}
          </group>
        )}

        {/* Chamfered Metallic Front Bezel Frame */}
        <mesh
          position={[0, 0, 0.162]}
          geometry={geometries.surroundGrilleRimGeo}
          material={recessedFlush ? materials.cabinetMat : materials.metalTrimMat}
        />

        {/* Recessed Perforated Hex Acoustic Baffle Plate */}
        <mesh
          position={[0, 0, 0.166]}
          geometry={geometries.surroundBaffleGeo}
          material={materials.baffleMat}
        />

        {/* Outer Steel Perimeter Retaining Trim Frame + 4 Corner Allen Cap Screws */}
        {[-0.205, 0.205].map((gx, gi) => (
          <mesh
            key={`gbar-v-${gi}`}
            position={[gx, 0, 0.178]}
            geometry={geometries.grilleBarVGeo}
            material={materials.darkSteelMat}
          />
        ))}
        {[-0.315, 0.315].map((gy, gi) => (
          <mesh
            key={`gbar-h-${gi}`}
            position={[0, gy, 0.178]}
            geometry={geometries.grilleBarHGeo}
            material={materials.darkSteelMat}
          />
        ))}
        {[
          [-0.185, 0.295],
          [0.185, 0.295],
          [-0.185, -0.295],
          [0.185, -0.295],
        ].map(([bx, by], bi) => (
          <mesh
            key={`bbolt-${bi}`}
            position={[bx, by, 0.183]}
            geometry={geometries.hexBoltGeo}
            material={materials.phasePlugMat}
          />
        ))}

        {/* Lower 8" Sculpted Woofer Driver Assembly with Phase Plug & Cone Rib */}
        <group position={[0, -0.105, 0.178]}>
          <mesh geometry={geometries.surroundWooferRimGeo} material={materials.metalTrimMat} />
          <mesh position={[0, 0, 0.002]} geometry={geometries.surroundWooferSurroundGeo} material={materials.rubberMat} />
          <mesh position={[0, 0, -0.032]} geometry={geometries.surroundWooferConeGeo} material={materials.coneMat} />
          <mesh position={[0, 0, -0.011]} geometry={geometries.coneStiffenerGeo} material={materials.rubberMat} />
          <mesh position={[0, 0, -0.018]} rotation={[Math.PI / 2, 0, 0]} geometry={geometries.surroundDustCapGeo} material={materials.rubberMat} />
          <mesh position={[0, 0, -0.01]} geometry={geometries.phasePlugGeo} material={materials.phasePlugMat} />
        </group>

        {/* Upper Flared High-Frequency Constant-Directivity Horn Waveguide with Phasing Fin & Compression Dome */}
        <group position={[0, 0.165, 0.176]}>
          <mesh geometry={geometries.surroundHornGeo} material={materials.hornThroatMat} />
          <mesh position={[0, 0, -0.028]} geometry={geometries.surroundHornBackGeo} material={materials.portVoidMat} />
          <mesh position={[0, 0, -0.018]} geometry={geometries.compressionDomeGeo} material={materials.phasePlugMat} />
          <mesh position={[0, 0, 0.002]} geometry={geometries.hornDividerGeo} material={materials.darkSteelMat} />
        </group>

        {/* Dual Tuned Bass Reflex Ports with Chamfered Trim Rings */}
        {[-0.12, 0.12].map((px, pi) => (
          <group key={`port-${pi}`} position={[px, -0.272, 0.174]}>
            <mesh geometry={geometries.surroundPortGeo} material={materials.portVoidMat} />
            <mesh position={[0, 0, 0.015]} geometry={geometries.portTrimRingGeo} material={materials.darkSteelMat} />
          </group>
        ))}

        {/* Pro-Cinema Perforated Acoustic Cloth/Mesh Front Grille Sitting Flush Inside Retaining Frame */}
        {proMeshGrille && (
          <group position={[0, 0, 0.194]}>
            {/* Outer molded matte perimeter frame */}
            {[-0.206, 0.206].map((gx, gi) => (
              <mesh key={`pro-fv-${gi}`} position={[gx, 0, 0]} material={materials.cabinetMat}>
                <boxGeometry args={[0.024, 0.64, 0.018]} />
              </mesh>
            ))}
            {[-0.312, 0.312].map((gy, gi) => (
              <mesh key={`pro-fh-${gi}`} position={[0, gy, 0]} material={materials.cabinetMat}>
                <boxGeometry args={[0.436, 0.024, 0.018]} />
              </mesh>
            ))}
            {/* Semi-translucent dark perforated mesh showing woofer & horn depth behind */}
            <mesh position={[0, 0, -0.002]}>
              <boxGeometry args={[0.39, 0.6, 0.008]} />
              <meshLambertMaterial
                map={speakerGrilleMap}
                color="#1c1a1f"
                transparent
                opacity={0.74}
              />
            </mesh>
            {/* Subtle horizontal acoustic rib bracing */}
            <mesh position={[0, 0.035, 0.003]} material={materials.cabinetMat}>
              <boxGeometry args={[0.39, 0.014, 0.006]} />
            </mesh>
            {/* Discreet matte-charcoal brand plate mounted flush on lower bezel */}
            <mesh position={[0, -0.278, 0.008]} material={materials.metalTrimMat}>
              <boxGeometry args={[0.125, 0.024, 0.006]} />
            </mesh>
          </group>
        )}

        {/* Subtle Cinema Power Status Badge LED (omitted on clean matte-black surround halls) */}
        {!isVioletWave && !isBiophilicMoss && !isCobaltVeilDolby && !isKakatiyaDolby && !isDeccanDolby && !isCobaltHorizonImax && !isTreeOfLifeImax && !isReference400Imax && !isExoskeleton4dx && !isArctic4dx && !isKinetic4dx && (
          <mesh position={[0, -0.282, 0.186]} material={materials.statusLedMat}>
            <boxGeometry args={[0.045, 0.012, 0.008]} />
          </mesh>
        )}
      </group>
    </group>
  );

  return (
    <group>
      {/* Side-Wall Surround Speaker Arrays (Wall-Mounted, Twin Clusters, or Recessed in Wall Cavities) */}
      {sideSpeakerPositions.map((sp, i) =>
        isReference400Imax ? (
          <group
            key={`side-surround-${i}`}
            position={[sp.x, sp.y, sp.z]}
            rotation={[0, sp.side === -1 ? Math.PI / 2 : -Math.PI / 2, 0]}
          >
            {/* Black Anodized Dual-Cabinet Cluster Mounting Spine (Zero Visible Wires) */}
            <mesh position={[0, 0, 0.035]} scale={[1.45 * speakerScale, speakerScale, speakerScale]} geometry={geometries.yokeRearBarGeo} material={materials.darkSteelMat} />
            {[-0.23 * speakerScale, 0.23 * speakerScale].map((cx, ci) => (
              <group key={`ref400-cluster-${ci}`} position={[cx, 0, 0]} rotation={[0, ci === 0 ? 0.1 : -0.1, 0]} scale={0.82}>
                {renderSurroundUnit(`side-cluster-${i}-${ci}`, false)}
              </group>
            ))}
          </group>
        ) : isVioletWave ? (
          <group
            key={`side-surround-${i}`}
            position={[sp.x, sp.y, sp.z]}
            rotation={[0, sp.side === -1 ? Math.PI / 2 : -Math.PI / 2, 0]}
            scale={1.18}
          >
            {renderSurroundUnit(`side-unit-${i}`, false, true)}
          </group>
        ) : (
          <group
            key={`side-surround-${i}`}
            position={[sp.x, sp.y, sp.z]}
            rotation={[0, sp.side === -1 ? Math.PI / 2 : -Math.PI / 2, 0]}
          >
            {renderSurroundUnit(
              `side-unit-${i}`,
              (isArtDecoSunburst && sp.bayIdx < Math.max(1, wallBayZs.length - 1)) || isThunder4dx,
            )}
          </group>
        ),
      )}

      {/* Rear-Wall Surround Speakers Flanking & Framing the Projection Booth */}
      {rearSpeakerPositions.map((sp, i) => (
        <group
          key={`rear-surround-${i}`}
          position={[sp.x, sp.y, sp.z]}
          rotation={[sp.pitch, sp.yaw, 0]}
          scale={isVioletWave ? 1.15 : 1}
        >
          {renderSurroundUnit(`rear-unit-${i}`, isIce, isVioletWave)}
        </group>
      ))}

      {/* Overhead Dolby Atmos Ceiling Gimbal Speaker Pods / Concealed Flush Architectural Ceiling Speakers */}
      {atmosSpeakerPositions.map((ap, i) =>
        isCobaltVeilDolby || isDeccanDolby ? (
          <group
            key={`atmos-cobalt-flush-${i}`}
            position={[ap.x, ap.y, ap.z]}
          >
            {/* Outer Anodized Gunmetal Flush Ceiling Ring */}
            <mesh
              position={[0, -0.006, 0]}
              geometry={geometries.cobaltAtmosBezelGeo}
              material={materials.cobaltAtmosBezelMat}
            />
            {/* Satin Dark-Bronze Recessed Trim Ring */}
            <mesh
              position={[0, -0.01, 0]}
              geometry={geometries.cobaltAtmosTrimGeo}
              material={materials.cobaltAtmosBronzeTrimMat}
            />
            {/* Perforated Acoustic Speaker Grille Disc */}
            <mesh
              position={[0, -0.014, 0]}
              geometry={geometries.cobaltAtmosGrilleGeo}
              material={materials.cobaltAtmosGrilleMat}
            />
            {/* Centered Flush Coaxial Atmos Driver */}
            <group position={[0, -0.022, 0]}>
              <mesh
                geometry={geometries.cobaltAtmosDriverRimGeo}
                material={materials.cobaltAtmosBezelMat}
              />
              <mesh
                position={[0, 0.004, 0]}
                geometry={geometries.cobaltAtmosDriverConeGeo}
                material={materials.coneMat}
              />
              <mesh
                position={[0, -0.002, 0]}
                geometry={geometries.cobaltAtmosTweeterGeo}
                material={materials.hornThroatMat}
              />
            </group>
          </group>
        ) : isReference400Imax ? (
          <group
            key={`atmos-ref400-cloud-${i}`}
            position={[ap.x, ap.y, ap.z]}
            rotation={[0.065, 0, 0]}
          >
            {/* Flush Recessed Coaxial Overhead Speaker Inside Matte-Black Acoustic Cloud */}
            <mesh position={[0, 0.004, 0]} scale={[1.48, 1, 1.48]} geometry={geometries.flushCeilingTrimGeo} material={materials.metalTrimMat} />
            <mesh position={[0, -0.001, 0]} scale={[1.64, 1, 1.64]} geometry={geometries.flushCeilingGrilleGeo} material={materials.baffleMat} />
            <mesh position={[0, -0.008, 0]} scale={[0.72, 1, 0.72]} geometry={geometries.cobaltAtmosDriverRimGeo} material={materials.metalTrimMat} />
            <mesh position={[0, -0.006, 0]} scale={[0.72, 1, 0.72]} geometry={geometries.cobaltAtmosDriverConeGeo} material={materials.coneMat} />
            <mesh position={[0, -0.01, 0]} scale={[0.72, 1, 0.72]} geometry={geometries.cobaltAtmosTweeterGeo} material={materials.hornThroatMat} />
          </group>
        ) : isPrivateVolcanic || isPrivateChampagne || isIce || isScreenX || isMandap2d || isKinetic4dx || isTreeOfLifeImax ? (
          <group
            key={`atmos-flush-${i}`}
            position={[ap.x, ap.y, ap.z]}
            rotation={[0, 0, 0]}
          >
            <mesh
              position={[0, 0.004, 0]}
              geometry={geometries.flushCeilingTrimGeo}
              material={isPrivateChampagne || isPrivateVolcanic || isIce || isScreenX || isMandap2d || isKinetic4dx || isTreeOfLifeImax ? materials.cabinetMat : materials.darkSteelMat}
            />
            <mesh
              position={[0, 0.001, 0]}
              geometry={geometries.flushCeilingGrilleGeo}
              material={materials.baffleMat}
            />
            {/* Coaxial Flush Inner Woofer Rim, Cone & Phase Dome + Bezel Micro-Screws */}
            <mesh position={[0, -0.01, 0]} scale={[0.64, 1, 0.64]} geometry={geometries.cobaltAtmosDriverRimGeo} material={materials.metalTrimMat} />
            <mesh position={[0, -0.008, 0]} scale={[0.64, 1, 0.64]} geometry={geometries.cobaltAtmosDriverConeGeo} material={materials.coneMat} />
            <mesh position={[0, -0.012, 0]} scale={[0.64, 1, 0.64]} geometry={geometries.cobaltAtmosTweeterGeo} material={materials.phasePlugMat} />
            {[0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].map((ang, bi) => (
              <mesh
                key={`flush-bolt-${bi}`}
                position={[Math.cos(ang) * 0.148, -0.004, Math.sin(ang) * 0.148]}
                geometry={geometries.flushBoltGeo}
                material={materials.phasePlugMat}
              />
            ))}
          </group>
        ) : (
          <group
            key={`atmos-${i}`}
            position={[ap.x, ap.y, ap.z]}
            scale={speakerScale}
          >
            {/* Ceiling Mounting Plate / Heavy-Duty Truss Bracket Collar */}
            <mesh position={[0, -0.015, 0]} geometry={geometries.atmosCeilingPlateGeo} material={materials.darkSteelMat} />
            {isExoskeleton4dx && (
              <>
                {/* Heavy-Duty Structural Truss Clamp Beam + Gusset Plates */}
                <mesh position={[0, 0.08, 0]} material={materials.darkSteelMat}>
                  <boxGeometry args={[0.64, 0.08, 0.32]} />
                </mesh>
                {[-0.26, 0.26].map((cx, ci) => (
                  <mesh key={`exo-clamp-${ci}`} position={[cx, 0.14, 0]} material={materials.cabinetMat}>
                    <boxGeometry args={[0.08, 0.12, 0.36]} />
                  </mesh>
                ))}
              </>
            )}
            {/* Dual Gimbal Drop Arms + Knurled Pivot Tension Knobs */}
            {[-0.24, 0.24].map((ax, ai) => (
              <group key={`arm-${ai}`} position={[ax, -0.12, 0]}>
                <mesh geometry={geometries.atmosDropArmGeo} material={materials.darkSteelMat} />
                <mesh position={[Math.sign(ax) * 0.025, -0.095, 0]} geometry={geometries.yokeKnobGeo} material={materials.phasePlugMat} />
              </group>
            ))}
            {/* Canted Coaxial Atmos Pod Tilted Inward Toward Sweet Spot */}
            <group position={[0, -0.22, 0]} rotation={[0.1, 0, ap.side * 0.36]}>
              <mesh geometry={geometries.atmosCabinetGeo} material={materials.cabinetMat} />
              {/* Top/Rear Amplifier Cooling Heatsink Fins */}
              {[-0.08, -0.03, 0.02, 0.07].map((fx, fi) => (
                <mesh key={`atmos-fin-${fi}`} position={[fx, 0.14, -0.04]} rotation={[Math.PI / 2, 0, 0]} geometry={geometries.heatsinkFinGeo} material={materials.darkSteelMat} />
              ))}
              <mesh position={[0, -0.145, 0]} geometry={geometries.atmosBaffleGeo} material={materials.baffleMat} />
              {/* Corner Grille Fasteners */}
              {[
                [-0.22, -0.19],
                [0.22, -0.19],
                [-0.22, 0.19],
                [0.22, 0.19],
              ].map(([bx, bz], bi) => (
                <mesh key={`atmos-bolt-${bi}`} position={[bx, -0.157, bz]} rotation={[Math.PI / 2, 0, 0]} geometry={geometries.hexBoltGeo} material={materials.phasePlugMat} />
              ))}
              {/* Coaxial 10" Driver Ring & Cone */}
              <mesh
                position={[0, -0.158, 0]}
                rotation={[Math.PI / 2, 0, 0]}
                geometry={geometries.atmosWooferRimGeo}
                material={materials.metalTrimMat}
              />
              <mesh
                position={[0, -0.118, 0]}
                geometry={geometries.atmosWooferConeGeo}
                material={materials.coneMat}
              />
              {/* Coaxial Spider Struts + Centered Compression Tweeter Waveguide & Phase Bullet */}
              <mesh position={[0, -0.154, 0]} geometry={geometries.coaxSpiderGeo} material={materials.darkSteelMat} />
              <mesh position={[0, -0.154, 0]} rotation={[0, Math.PI / 2, 0]} geometry={geometries.coaxSpiderGeo} material={materials.darkSteelMat} />
              <mesh
                position={[0, -0.155, 0]}
                geometry={geometries.atmosTweeterPodGeo}
                material={materials.hornThroatMat}
              />
              <mesh
                position={[0, -0.184, 0]}
                geometry={geometries.atmosBulletGeo}
                material={materials.phasePlugMat}
              />
              {!isParametricObsidian && !isBiophilicMoss && !isExoskeleton4dx && !isKakatiyaDolby && (
                <mesh position={[0, -0.145, 0.21]} material={materials.statusLedMat}>
                  <boxGeometry args={[0.05, 0.01, 0.01]} />
                </mesh>
              )}
            </group>
          </group>
        ),
      )}

      {/* IMAX Cobalt Horizon: Central Box-Truss Suspended Curved Line-Array Speaker Clusters & Angled Overhead Surrounds */}
      {isCobaltHorizonImax && (
        <group>
          {/* 4 Curved 3-Element Line-Array Clusters Hung Directly Beneath the Central Steel Box-Truss */}
          {[-W * 0.14, W * 0.14].map((tx, xi) =>
            [-L * 0.22, L * 0.08].map((tz, zi) => (
              <group
                key={`imax-truss-array-${xi}-${zi}`}
                position={[tx, H - 0.88, tz]}
                rotation={[0, xi === 0 ? -0.18 : 0.18, 0]}
                scale={speakerScale}
              >
                {/* Steel Truss Clamp & Rigging Fly-Bar */}
                <mesh position={[0, 0.12, 0]} material={materials.darkSteelMat}>
                  <boxGeometry args={[0.84, 0.08, 0.34]} />
                </mesh>
                {[-0.39, 0.39].map((rx, ri) => (
                  <mesh key={`arr-bar-${ri}`} position={[rx, -0.34, 0]} material={materials.darkSteelMat}>
                    <boxGeometry args={[0.04, 0.92, 0.24]} />
                  </mesh>
                ))}
                {/* 3 Canted Matte-Black Line-Array Modules Forming a Curved J-Array with Dual Drivers & Ribbon Waveguides */}
                {[0, 1, 2].map((mi) => (
                  <group
                    key={`imax-arr-mod-${mi}`}
                    position={[0, -0.12 - mi * 0.28, -mi * 0.09]}
                    rotation={[0.32 + mi * 0.2, 0, 0]}
                  >
                    <mesh geometry={geometries.lineArrayCabinetGeo} material={materials.cabinetMat} castShadow />
                    <mesh position={[0, 0, 0.27]} geometry={geometries.lineArrayBaffleGeo} material={materials.baffleMat} />
                    {/* Dual 8" Mid-Bass Drivers + Phase Plugs */}
                    {[-0.22, 0.22].map((mx, di) => (
                      <group key={`imax-arr-mid-${di}`} position={[mx, 0, 0.285]}>
                        <mesh geometry={geometries.lineMidRimGeo} material={materials.metalTrimMat} />
                        <mesh position={[0, 0, -0.022]} geometry={geometries.lineMidConeGeo} material={materials.coneMat} />
                        <mesh position={[0, 0, -0.008]} geometry={geometries.phasePlugGeo} material={materials.phasePlugMat} />
                      </group>
                    ))}
                    {/* Central Planar Waveguide & Phasing Fin */}
                    <mesh position={[0, 0, 0.285]} geometry={geometries.lineHornGeo} material={materials.hornThroatMat} />
                    <mesh position={[0, 0, 0.288]} geometry={geometries.hornDividerGeo} material={materials.phasePlugMat} />
                    {/* Side Inter-Cabinet Splay Bars & Locking Pins */}
                    {[-0.38, 0.38].map((sx, si) => (
                      <group key={`imax-splay-${si}`} position={[sx, -0.08, 0.06]}>
                        <mesh geometry={geometries.splayLinkGeo} material={materials.darkSteelMat} />
                        <mesh position={[0, 0.06, 0]} geometry={geometries.splayPinGeo} material={materials.phasePlugMat} />
                      </group>
                    ))}
                  </group>
                ))}
              </group>
            )),
          )}

          {/* 4 Angled Matte-Black Overhead Surround Canisters Hung From Cross-Trusses */}
          {[-W * 0.075, W * 0.075].map((cx, xi) =>
            [-L * 0.02, L * 0.18].map((cz, zi) => (
              <group
                key={`imax-truss-canister-${xi}-${zi}`}
                position={[cx, H - 0.88, cz]}
                rotation={[0.82, xi === 0 ? -0.22 : 0.22, 0]}
                scale={0.88}
              >
                {renderSurroundUnit(`imax-truss-can-${xi}-${zi}`, false)}
              </group>
            )),
          )}
        </group>
      )}

      {/* Front Proscenium / Behind-Screen Dual-18" Cinema Subwoofers + 3-Way Line-Array Horn Towers */}
      {frontTowerPositions.map((fp, i) => (
        <group
          key={`front-tower-${i}`}
          position={[fp.x, fp.y, fp.z]}
          rotation={[0, isScreenX || isIce || isModernMultiplex || isVolcanicCopper2d || isMandap2d || isParametricObsidian || isBiophilicMoss || isPrivateVolcanic || isPrivateChampagne || isImaxLaser || isCrimson4dx || isArctic4dx || isThunder4dx || isExoskeleton4dx ? 0 : -fp.side * 0.28, 0]}
          scale={speakerScale}
        >
          {/* Vibration-Isolation Plinth Base (bottom sits flush at y=0) */}
          <mesh
            position={[0, 0.06, 0]}
            geometry={geometries.towerPlinthGeo}
            material={materials.darkSteelMat}
            castShadow
          />

          {/* Lower Dual-18" Cinema Subwoofer Enclosure */}
          <group position={[0, 0.81, 0]}>
            <mesh geometry={geometries.subCabinetGeo} material={materials.cabinetMat} castShadow />
            <mesh position={[0, 0, 0.35]} geometry={geometries.subBaffleGeo} material={materials.baffleMat} />

            {/* Dual 18" Subwoofer Cones with real-time bass-driven physical excursion */}
            {[-0.31, 0.28].map((wy, wi) => (
              <group key={`sub-driver-${wi}`} position={[0, wy, 0.365]}>
                <mesh geometry={geometries.subWooferRimGeo} material={materials.metalTrimMat} />
                <group
                  ref={(el) => {
                    subConeGroupRefs.current[i * 2 + wi] = el;
                  }}
                >
                  <mesh position={[0, 0, 0.004]} geometry={geometries.subWooferSurroundGeo} material={materials.rubberMat} />
                  <mesh position={[0, 0, -0.055]} geometry={geometries.subWooferConeGeo} material={materials.coneMat} />
                  <mesh
                    position={[0, 0, -0.032]}
                    rotation={[Math.PI / 2, 0, 0]}
                    geometry={geometries.subDustCapGeo}
                    material={materials.rubberMat}
                  />
                </group>
              </group>
            ))}

            {/* Bottom Laminar Bass Reflex Slot Port */}
            <mesh
              position={[0, -0.61, 0.35]}
              geometry={geometries.subSlotPortGeo}
              material={materials.portVoidMat}
            />

            {/* Embossed Metallic Speaker Brand Badge Plate */}
            <group position={[0, 0.59, 0.368]}>
              <mesh geometry={geometries.brandBadgePlateGeo} material={materials.metalTrimMat} />
              <mesh
                position={[0, 0, 0.008]}
                geometry={geometries.brandBadgeFaceGeo}
                material={materials.brandBadgeFaceMat}
              />
            </group>

            {/* 8-Segment FFT Audio-Reactive Bass Indicator LED Meter */}
            <group position={[0.31, -0.02, 0.368]}>
              <mesh geometry={geometries.subLedHousingGeo} material={materials.darkSteelMat} />
              {LED_METER_COLORS.map((_, segIdx) => (
                <mesh
                  key={`ind-sub-led-${i}-${segIdx}`}
                  position={[0, -0.132 + segIdx * 0.037, 0.009]}
                  geometry={geometries.subLedSegGeo}
                  material={materials.subLedMats[i % 3][segIdx]}
                />
              ))}
            </group>
          </group>

          {/* Steel Rigging Side Struts Connecting Sub to Stacked Line Array */}
          {[-0.38, 0.38].map((rx, ri) => (
            <mesh
              key={`rig-${ri}`}
              position={[rx, 1.94, 0.05]}
              geometry={geometries.rigBracketGeo}
              material={materials.metalTrimMat}
            />
          ))}

          {/* Stacked Twin Line-Array Mid-High Cinema Horn Modules */}
          {[0, 1].map((li) => (
            <group
              key={`line-mod-${li}`}
              position={[0, 1.72 + li * 0.36, 0.04]}
              rotation={[0.06 * (1 - li), 0, 0]}
            >
              <mesh geometry={geometries.lineArrayCabinetGeo} material={materials.cabinetMat} castShadow />
              <mesh position={[0, 0, 0.27]} geometry={geometries.lineArrayBaffleGeo} material={materials.baffleMat} />

              {/* Dual Mid-Range Cones Flanking Center Waveguide */}
              {[-0.22, 0.22].map((mx, mi) => (
                <group key={`mid-${mi}`} position={[mx, 0, 0.285]}>
                  <mesh geometry={geometries.lineMidRimGeo} material={materials.metalTrimMat} />
                  <mesh position={[0, 0, -0.022]} geometry={geometries.lineMidConeGeo} material={materials.coneMat} />
                </group>
              ))}

              {/* Central Planar Ribbon / Horn Waveguide */}
              <mesh position={[0, 0, 0.285]} geometry={geometries.lineHornGeo} material={materials.hornThroatMat} />
            </group>
          ))}
        </group>
      ))}

      {/* 4DX Kinetic Arena 250: Behind-Screen LCR Main Line-Array Enclosures, Floor-Mounted Dual Subwoofers & Corner Bass Traps */}
      {isKinetic4dx && (
        <group>
          {/* Behind-Screen Left, Center, Right Main Horn/Line-Array Enclosures */}
          {[-5.6, 0, 5.6].map((lx, li) => (
            <group key={`kinetic-lcr-${li}`} position={[lx, config.screenPosition[1] - 0.4, frontZ + 0.56]}>
              <mesh position={[0, -1.65, 0]} material={materials.darkSteelMat}>
                <boxGeometry args={[1.1, 2.2, 0.65]} />
              </mesh>
              {[0, 0.42].map((my, mi) => (
                <group key={`kin-lcr-mod-${mi}`} position={[0, my, 0]}>
                  <mesh geometry={geometries.lineArrayCabinetGeo} material={materials.cabinetMat} />
                  <mesh position={[0, 0, 0.27]} geometry={geometries.lineArrayBaffleGeo} material={materials.baffleMat} />
                  {[-0.22, 0.22].map((mx, di) => (
                    <group key={`kin-mid-${di}`} position={[mx, 0, 0.285]}>
                      <mesh geometry={geometries.lineMidRimGeo} material={materials.metalTrimMat} />
                      <mesh position={[0, 0, -0.022]} geometry={geometries.lineMidConeGeo} material={materials.coneMat} />
                      <mesh position={[0, 0, -0.008]} geometry={geometries.phasePlugGeo} material={materials.phasePlugMat} />
                    </group>
                  ))}
                  <mesh position={[0, 0, 0.285]} geometry={geometries.lineHornGeo} material={materials.hornThroatMat} />
                </group>
              ))}
              <mesh position={[0, 0.85, 0.24]} geometry={geometries.lineHornGeo} material={materials.hornThroatMat} />
              <mesh position={[0, 0.85, 0.245]} geometry={geometries.hornDividerGeo} material={materials.phasePlugMat} />
            </group>
          ))}

          {/* Floor-Mounted Front Dual-18" Cinema Subwoofers & Corner Bass Traps */}
          {[-3.8, 3.8].map((sx, si) => (
            <group key={`kinetic-front-sub-${si}`} position={[sx, 0.76, frontZ + 0.64]} scale={0.95}>
              <mesh geometry={geometries.subCabinetGeo} material={materials.cabinetMat} castShadow />
              <mesh position={[0, 0, 0.35]} geometry={geometries.subBaffleGeo} material={materials.baffleMat} />
              {[-0.31, 0.28].map((wy, wi) => (
                <group key={`kin-sub-drv-${wi}`} position={[0, wy, 0.365]}>
                  <mesh geometry={geometries.subWooferRimGeo} material={materials.metalTrimMat} />
                  <mesh position={[0, 0, 0.004]} geometry={geometries.subWooferSurroundGeo} material={materials.rubberMat} />
                  <mesh position={[0, 0, -0.055]} geometry={geometries.subWooferConeGeo} material={materials.coneMat} />
                  <mesh position={[0, 0, -0.032]} rotation={[Math.PI / 2, 0, 0]} geometry={geometries.subDustCapGeo} material={materials.rubberMat} />
                </group>
              ))}
              <mesh position={[0, -0.61, 0.35]} geometry={geometries.subSlotPortGeo} material={materials.portVoidMat} />
            </group>
          ))}
          {[-1, 1].map((side) => (
            <mesh
              key={`kinetic-bass-trap-${side}`}
              position={[side * (W * 0.5 - 0.78), 1.9, frontZ + 0.68]}
              rotation={[0, -side * 0.72, 0]}
              material={materials.cabinetMat}
            >
              <boxGeometry args={[0.92, 3.6, 0.65]} />
            </mesh>
          ))}
        </group>
      )}
      {/* Aurelia Grand Sovereign: Giant Alternative Speaker System (Zero Speakers Above or Below Screen!) */}
      {isSovereign2d && (() => {
        const layout = getSovereignSpeakerLayout(config, topTierY);
        return (
          <group>
            {/* 1. Eight Giant Cantilevered Side-Wall Brass-Cradled Horn Monoliths (4 per side!) */}
            {layout.sideMonoliths.map((sp, i) => (
              <group
                key={`sov-monolith-${i}`}
                position={[sp.x, sp.y, sp.z]}
                rotation={[0, sp.side === -1 ? Math.PI / 2 : -Math.PI / 2, 0]}
              >
                {/* Structural Wall Tie-Back Cantilever Struts */}
                {[-0.52, 0.52].map((tx, ti) => (
                  <group key={`sov-tie-${ti}`} position={[tx, 0, -0.25]}>
                    <mesh position={[0, 1.38, 0]} material={materials.darkSteelMat}>
                      <boxGeometry args={[0.1, 0.14, 0.85]} />
                    </mesh>
                    <mesh position={[0, -1.25, 0]} material={materials.darkSteelMat}>
                      <boxGeometry args={[0.1, 0.14, 0.85]} />
                    </mesh>
                  </group>
                ))}

                {/* Brushed Champagne-Brass Sculptural Exo-Cradle Frame */}
                {[-0.56, 0.56].map((cx, ci) => (
                  <mesh key={`sov-cage-v-${ci}`} position={[cx, 0.06, 0.2]} material={materials.metalTrimMat} castShadow>
                    <boxGeometry args={[0.085, 3.05, 0.82]} />
                  </mesh>
                ))}
                {[-1.44, 0.42, 1.54].map((cy, ci) => (
                  <mesh key={`sov-cage-h-${ci}`} position={[0, cy, 0.2]} material={materials.metalTrimMat}>
                    <boxGeometry args={[1.2, 0.085, 0.84]} />
                  </mesh>
                ))}

                {/* Upper Giant Flared Champagne-Brass Bi-Radial Compression Horn */}
                <group position={[0, 0.98, 0.34]} rotation={[0.24, 0, 0]}>
                  <mesh geometry={geometries.lineHornGeo} scale={[4.1, 3.1, 5.2]} material={materials.metalTrimMat} castShadow />
                  <mesh position={[0, 0, -0.06]} material={materials.portVoidMat}>
                    <boxGeometry args={[0.42, 0.24, 0.18]} />
                  </mesh>
                  <mesh position={[0, 0, 0.02]} material={materials.darkSteelMat}>
                    <boxGeometry args={[0.04, 0.48, 0.14]} />
                  </mesh>
                </group>

                {/* Lower Massive Canted Dual-15" Matte-Obsidian Woofer Monolith */}
                <group position={[0, -0.5, 0.26]} rotation={[0.18, 0, 0]}>
                  <mesh material={materials.cabinetMat} castShadow receiveShadow>
                    <boxGeometry args={[1.02, 1.72, 0.66]} />
                  </mesh>
                  <mesh position={[0, 0, 0.335]} material={materials.baffleMat}>
                    <boxGeometry args={[0.94, 1.62, 0.024]} />
                  </mesh>
                  {/* Dual Oversized 15" Sculpted Woofer Drivers */}
                  {[-0.41, 0.36].map((wy, wi) => (
                    <group key={`sov-mono-drv-${wi}`} position={[0, wy, 0.355]} scale={1.18}>
                      <mesh geometry={geometries.subWooferRimGeo} material={materials.metalTrimMat} />
                      <mesh position={[0, 0, 0.004]} geometry={geometries.subWooferSurroundGeo} material={materials.rubberMat} />
                      <mesh position={[0, 0, -0.055]} geometry={geometries.subWooferConeGeo} material={materials.coneMat} />
                      <mesh position={[0, 0, -0.022]} geometry={geometries.phasePlugGeo} material={materials.phasePlugMat} />
                    </group>
                  ))}
                  {/* Flared Lower Slot Port */}
                  <mesh position={[0, -0.75, 0.34]} scale={[1.25, 1, 1]} geometry={geometries.subSlotPortGeo} material={materials.portVoidMat} />
                </group>
              </group>
            ))}

            {/* 3. Twin Rear-Corner Towering Folded-Horn Dual-18" Sub-Bass Monoliths (Back Corners, Nowhere Near Screen!) */}
            {layout.rearCornerHornSubs.map((sub, si) => (
              <group key={`sov-rear-sub-${si}`} position={[sub.x, sub.y, sub.z]} rotation={[0, sub.yaw, 0]}>
                {/* Heavy Brass Plinth Base */}
                <mesh position={[0, 0.12, 0]} material={materials.metalTrimMat} castShadow>
                  <boxGeometry args={[1.48, 0.24, 1.24]} />
                </mesh>
                {/* Towering 2.7m Folded-Horn Subwoofer Enclosure */}
                <group position={[0, 1.56, 0]}>
                  <mesh material={materials.cabinetMat} castShadow receiveShadow>
                    <boxGeometry args={[1.34, 2.66, 1.08]} />
                  </mesh>
                  <mesh position={[0, 0, 0.545]} material={materials.baffleMat}>
                    <boxGeometry args={[1.22, 2.52, 0.03]} />
                  </mesh>
                  {/* Side Brass Armor Trim Columns */}
                  {[-0.65, 0.65].map((bx, bi) => (
                    <mesh key={`sov-sub-trim-${bi}`} position={[bx, 0, 0.52]} material={materials.metalTrimMat}>
                      <boxGeometry args={[0.06, 2.62, 0.08]} />
                    </mesh>
                  ))}
                  {/* Dual Giant 18" Pumping Subwoofers Driven by Real-Time FFT */}
                  {[-0.56, 0.44].map((wy, wi) => (
                    <group key={`sov-rear-sub-drv-${wi}`} position={[0, wy, 0.57]} scale={1.48}>
                      <mesh geometry={geometries.subWooferRimGeo} material={materials.metalTrimMat} />
                      <group
                        ref={(el) => {
                          subConeGroupRefs.current[si * 2 + wi] = el;
                        }}
                      >
                        <mesh position={[0, 0, 0.004]} geometry={geometries.subWooferSurroundGeo} material={materials.rubberMat} />
                        <mesh position={[0, 0, -0.055]} geometry={geometries.subWooferConeGeo} material={materials.coneMat} />
                        <mesh
                          position={[0, 0, -0.032]}
                          rotation={[Math.PI / 2, 0, 0]}
                          geometry={geometries.subDustCapGeo}
                          material={materials.rubberMat}
                        />
                      </group>
                    </group>
                  ))}
                  {/* Matte Acoustic Rear-Subwoofer Port & Badge (Zero Bright Glare) */}
                  <mesh position={[0, -1.12, 0.55]} scale={[1.65, 1.8, 1]} geometry={geometries.subSlotPortGeo} material={materials.portVoidMat} />
                  <group position={[0, 1.12, 0.575]} scale={1.2}>
                    <mesh geometry={geometries.brandBadgePlateGeo} material={materials.metalTrimMat} />
                    <mesh position={[0, 0, 0.008]} geometry={geometries.brandBadgeFaceGeo} material={materials.brandBadgeFaceMat} />
                  </group>
                </group>
              </group>
            ))}

            {/* 4. Eighteen Oversized Suspended Matte Acoustic Ceiling Speaker Pods (3 × 6 Grid Across New Baffle Ceiling) */}
            {layout.atmosPods.map((ap, ai) => (
              <group key={`sov-ceil-spk-${ai}`} position={[ap.x, ap.y, ap.z]}>
                {/* Matte Ceiling Mounting Plate & Heavy Twin Steel Drop Yokes */}
                <mesh position={[0, 0.36, 0]} material={materials.darkSteelMat}>
                  <boxGeometry args={[0.72, 0.08, 0.52]} />
                </mesh>
                {[-0.46, 0.46].map((ax, xi) => (
                  <mesh key={`sov-cyoke-${xi}`} position={[ax, 0.16, 0]} material={materials.metalTrimMat}>
                    <boxGeometry args={[0.075, 0.46, 0.12]} />
                  </mesh>
                ))}
                {/* Large Downward-Angled Matte-Obsidian Dual-Driver Acoustic Ceiling Pod */}
                <group position={[0, -0.06, 0]} rotation={[0.24, 0, ap.x === 0 ? 0 : ap.side * 0.22]} scale={1.48}>
                  <mesh geometry={geometries.atmosCabinetGeo} material={materials.cabinetMat} castShadow />
                  <mesh position={[0, -0.145, 0]} geometry={geometries.atmosBaffleGeo} material={materials.baffleMat} />
                  {/* Sculpted Oversized Matte-Bronze Woofer Rim, Cone & Phase Bullet */}
                  <mesh
                    position={[0, -0.158, 0]}
                    rotation={[Math.PI / 2, 0, 0]}
                    geometry={geometries.atmosWooferRimGeo}
                    material={materials.metalTrimMat}
                  />
                  <mesh position={[0, -0.118, 0]} geometry={geometries.atmosWooferConeGeo} material={materials.coneMat} />
                  <mesh position={[0, -0.154, 0]} geometry={geometries.coaxSpiderGeo} material={materials.darkSteelMat} />
                  <mesh position={[0, -0.154, 0]} rotation={[0, Math.PI / 2, 0]} geometry={geometries.coaxSpiderGeo} material={materials.darkSteelMat} />
                  <mesh position={[0, -0.155, 0]} geometry={geometries.atmosTweeterPodGeo} material={materials.hornThroatMat} />
                  <mesh position={[0, -0.184, 0]} geometry={geometries.atmosBulletGeo} material={materials.phasePlugMat} />
                </group>
              </group>
            ))}
          </group>
        );
      })()}
    </group>
  );
};

export const CinemaSpeakers: React.FC<CinemaSpeakersProps> = (props) => {
  if (
    props.config.sideLightStyle === 'infinity_vision_horizon' ||
    props.config.sideLightStyle === 'amber_atrium_ribs' ||
    props.config.sideLightStyle === 'azure_prism_facets' ||
    props.config.sideLightStyle === 'emerald_loft_louvers'
  ) {
    return null;
  }
  if (props.config.environmentProfile.architectureStyle === 'beach') {
    return <BeachSpeakers {...props} />;
  }
  return <IndoorCinemaSpeakers {...props} />;
};

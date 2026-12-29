import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { AudioSettings, ShowState, TheaterConfiguration } from '../../types/cinema';
import {
  applyScreenBounceToMaterial,
  ScreenBounceUniforms,
} from '../lighting/screenBounceShader';
import { cinemaAudioEngine } from '../../services/audio/cinemaAudioEngine';

export interface InfinitySpeakerPoint {
  id: string;
  role: 'lcr_l' | 'lcr_c' | 'lcr_r' | 'side_l' | 'side_r' | 'rear_l' | 'rear_r' | 'top_l' | 'top_r';
  position: [number, number, number];
  yaw: number;
  pitch: number;
  visible: boolean;
}

/**
 * Shared 1:1 acoustic & visual speaker coordinates for Infinity Vision Lumiere.
 * Every visible matte speaker housing aligns directly with its live THREE.PositionalAudio emitter.
 */
export function getInfinitySpeakerLayout(config: TheaterConfiguration): InfinitySpeakerPoint[] {
  const halfW = config.auditoriumWidth / 2;
  const wallX = halfW - 0.56;
  const backZ = config.auditoriumLength / 2;
  const screenZ = config.screenPosition[2];
  const screenMidY = config.screenPosition[1];
  const topTierY = (config.seatingRows - 1) * config.rowElevationStep;
  const boothY = Math.min(config.auditoriumHeight - 1.4, topTierY + 3.25);
  const rearY = boothY + 0.08;
  const rearZ = backZ - 0.62;
  const trayFrontY = config.auditoriumHeight - 0.92;
  const trayMidY = config.auditoriumHeight - 0.68;
  const trayRearY = config.auditoriumHeight - 0.44;
  const lcrX = Math.max(4.4, config.screenWidth * 0.32);

  return [
    // Behind-screen LCR array (invisible behind acoustically transparent wide laser screen)
    { id: 'fl', role: 'lcr_l', position: [-lcrX, screenMidY, screenZ - 0.38], yaw: 0, pitch: 0, visible: false },
    { id: 'fc', role: 'lcr_c', position: [0, screenMidY, screenZ - 0.38], yaw: 0, pitch: 0, visible: false },
    { id: 'fr', role: 'lcr_r', position: [lcrX, screenMidY, screenZ - 0.38], yaw: 0, pitch: 0, visible: false },

    // 4 Prominent Side Surround Speakers mounted inside dedicated backlit wall portals
    { id: 'sl1', role: 'side_l', position: [-wallX, 4.15, -1.2], yaw: Math.PI / 2, pitch: 0.22, visible: true },
    { id: 'sr1', role: 'side_r', position: [wallX, 4.15, -1.2], yaw: -Math.PI / 2, pitch: 0.22, visible: true },
    { id: 'sl2', role: 'side_l', position: [-wallX, 4.95, 5.1], yaw: Math.PI / 2, pitch: 0.22, visible: true },
    { id: 'sr2', role: 'side_r', position: [wallX, 4.95, 5.1], yaw: -Math.PI / 2, pitch: 0.22, visible: true },

    // 4 Prominent Rear Surround Speakers flanking the projection booth window
    { id: 'rl1', role: 'rear_l', position: [-3.85, rearY, rearZ], yaw: Math.PI, pitch: 0.16, visible: true },
    { id: 'rr1', role: 'rear_r', position: [3.85, rearY, rearZ], yaw: Math.PI, pitch: 0.16, visible: true },
    { id: 'rl2', role: 'rear_l', position: [-7.35, rearY, rearZ], yaw: Math.PI, pitch: 0.16, visible: true },
    { id: 'rr2', role: 'rear_r', position: [7.35, rearY, rearZ], yaw: Math.PI, pitch: 0.16, visible: true },

    // 6 Suspended Overhead Atmos Ceiling Speaker Pods hanging cleanly BELOW the ceiling baffles
    { id: 'hlf', role: 'top_l', position: [-4.2, trayFrontY - 0.34, -5.6], yaw: 0, pitch: Math.PI / 2, visible: true },
    { id: 'hrf', role: 'top_r', position: [4.2, trayFrontY - 0.34, -5.6], yaw: 0, pitch: Math.PI / 2, visible: true },
    { id: 'hlm', role: 'top_l', position: [-4.2, trayMidY - 0.34, 1.2], yaw: 0, pitch: Math.PI / 2, visible: true },
    { id: 'hrm', role: 'top_r', position: [4.2, trayMidY - 0.34, 1.2], yaw: 0, pitch: Math.PI / 2, visible: true },
    { id: 'hlr', role: 'top_l', position: [-4.2, trayRearY - 0.34, 7.4], yaw: 0, pitch: Math.PI / 2, visible: true },
    { id: 'hrr', role: 'top_r', position: [4.2, trayRearY - 0.34, 7.4], yaw: 0, pitch: Math.PI / 2, visible: true },
  ];
}

function createMatteWalnutFluteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#4c3424';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle vertical wood grain streaks (pure matte, zero gloss varnish)
    for (let x = 0; x < 512; x += 2) {
      const wave = Math.sin(x * 0.08) * 10 + Math.cos(x * 0.23) * 6;
      const lum = Math.max(0, Math.min(255, 68 + wave + ((x * 37) % 14) - 7));
      const r = Math.round(lum * 1.18);
      const g = Math.round(lum * 0.8);
      const b = Math.round(lum * 0.55);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x, 0, 2, 512);
    }

    // Crisp recessed flute channels (8 vertical timber ribs)
    const ribW = 64;
    for (let i = 0; i < 8; i++) {
      const gx = i * ribW;
      ctx.fillStyle = 'rgba(18, 12, 8, 0.72)';
      ctx.fillRect(gx, 0, 12, 512);
      ctx.fillStyle = 'rgba(116, 82, 54, 0.16)';
      ctx.fillRect(gx + 14, 0, 8, 512);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2.2);
  tex.anisotropy = 8;
  return tex;
}

function createMatteAcousticFabricTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#181c26';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 2) {
      for (let x = 0; x < 256; x += 2) {
        const n = ((x * 13 + y * 29) % 11) - 5;
        const r = 24 + n;
        const g = 28 + n;
        const b = 38 + n;
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
    // Hairline acoustic panel seams
    ctx.strokeStyle = 'rgba(6, 7, 10, 0.65)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, 253, 253);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.anisotropy = 8;
  return tex;
}

function createSoftCoveWashTexture(
  coreColor: string,
  midColor: string,
  direction: 'left-to-right' | 'right-to-left' | 'bottom-to-top' | 'top-to-bottom' = 'left-to-right',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    let grad: CanvasGradient;
    if (direction === 'left-to-right') {
      grad = ctx.createLinearGradient(0, 0, 256, 0);
    } else if (direction === 'right-to-left') {
      grad = ctx.createLinearGradient(256, 0, 0, 0);
    } else if (direction === 'bottom-to-top') {
      grad = ctx.createLinearGradient(0, 256, 0, 0);
    } else {
      grad = ctx.createLinearGradient(0, 0, 0, 256);
    }
    grad.addColorStop(0.0, coreColor);
    grad.addColorStop(0.18, midColor);
    grad.addColorStop(0.55, 'rgba(0,0,0,0.0)');
    grad.addColorStop(1.0, 'rgba(0,0,0,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Builds a crisp architectural chamfered floating acoustic blade in (Z, Y) wall coordinates
 * extruded along local +X (pointing inward into the auditorium when rotated for side=-1 / side=+1).
 */
function buildOpticalBladeGeo(
  zStart: number,
  zEnd: number,
  yBotStart: number,
  yTopStart: number,
  yBotEnd: number,
  yTopEnd: number,
  depth: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // In local shape XY -> mapped to (-Z, Y) after rotateY(Math.PI / 2)
  shape.moveTo(-zStart, yBotStart);
  shape.lineTo(-zEnd, yBotEnd);
  shape.lineTo(-zEnd, yTopEnd);
  shape.lineTo(-zStart, yTopStart);
  shape.closePath();

  const bevel = 0.025;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.04, depth - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geo.rotateY(Math.PI / 2);
  geo.translate(bevel, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

interface SegmentBarProps {
  start: [number, number, number];
  end: [number, number, number];
  thickness: number;
  depth: number;
  color: string;
  emissive: string;
  emissiveIntensity: number;
  lightsOff: boolean;
}

const OpticalLinearBar: React.FC<SegmentBarProps> = ({
  start,
  end,
  thickness,
  depth,
  color,
  emissive,
  emissiveIntensity,
  lightsOff,
}) => {
  const { mid, length, quaternion } = useMemo(() => {
    const a = new THREE.Vector3(...start);
    const b = new THREE.Vector3(...end);
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = Math.max(0.05, dir.length());
    const m = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const yAxis = dir.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), yAxis);
    return { mid: m, length: len, quaternion: q };
  }, [start, end]);

  return (
    <mesh position={[mid.x, mid.y, mid.z]} quaternion={quaternion}>
      <boxGeometry args={[depth, length + 0.015, thickness]} />
      <meshStandardMaterial
        color={lightsOff ? '#181a1f' : color}
        emissive={lightsOff ? '#000000' : emissive}
        emissiveIntensity={lightsOff ? 0 : emissiveIntensity}
        toneMapped={false}
        roughness={1.0}
        metalness={0.0}
        envMapIntensity={0}
      />
    </mesh>
  );
};

interface InfinityVisionArchProps {
  config: TheaterConfiguration;
  lightFactor: number;
  screenBounceUniforms?: ScreenBounceUniforms;
}

interface OpticalBladeSpec {
  id: string;
  zStart: number;
  zEnd: number;
  yBotStart: number;
  yTopStart: number;
  yBotEnd: number;
  yTopEnd: number;
  depth: number;
  walnutInset: 'front' | 'center' | 'rear';
  hasDualSlot: boolean;
}

export const InfinityVisionWalls: React.FC<InfinityVisionArchProps> = ({
  config,
  lightFactor,
  screenBounceUniforms,
}) => {
  const { auditoriumWidth: W, auditoriumLength: L, auditoriumHeight: H } = config;
  const halfW = W / 2;
  const backZ = L / 2;
  const frontZ = -L / 2;
  const wallInnerX = halfW - 0.2;
  const screenZ = config.screenPosition[2];
  const screenHalfW = config.screenWidth / 2;
  const sideWingW = Math.max(0.5, wallInnerX - screenHalfW);

  const speakers = useMemo(() => getInfinitySpeakerLayout(config), [config]);
  const walnutTex = useMemo(() => createMatteWalnutFluteTexture(), []);
  const fabricTex = useMemo(() => createMatteAcousticFabricTexture(), []);

  // Procedural soft gradient cove washes (unique dual-spectrum champagne + whisper ice-starlight)
  const washTextures = useMemo(() => {
    const warmFront = createSoftCoveWashTexture(
      'rgba(255, 232, 186, 0.92)',
      'rgba(232, 188, 118, 0.42)',
      'right-to-left',
    );
    const warmBack = createSoftCoveWashTexture(
      'rgba(255, 232, 186, 0.85)',
      'rgba(232, 188, 118, 0.36)',
      'left-to-right',
    );
    const iceFront = createSoftCoveWashTexture(
      'rgba(210, 236, 255, 0.88)',
      'rgba(128, 188, 252, 0.38)',
      'right-to-left',
    );
    const iceBack = createSoftCoveWashTexture(
      'rgba(210, 236, 255, 0.82)',
      'rgba(128, 188, 252, 0.34)',
      'left-to-right',
    );
    const warmUp = createSoftCoveWashTexture(
      'rgba(255, 232, 186, 0.82)',
      'rgba(225, 182, 112, 0.34)',
      'bottom-to-top',
    );
    const iceDown = createSoftCoveWashTexture(
      'rgba(206, 234, 255, 0.78)',
      'rgba(122, 186, 250, 0.30)',
      'top-to-bottom',
    );
    return { warmFront, warmBack, iceFront, iceBack, warmUp, iceDown };
  }, []);

  const mats = useMemo(() => {
    const slateWallMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#b4bcc8',
        map: fabricTex,
        roughness: 1.0,
        metalness: 0.0,
        envMapIntensity: 0,
      }),
      screenBounceUniforms,
    );
    const bladePrimaryMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#1b202b',
        roughness: 1.0,
        metalness: 0.0,
        envMapIntensity: 0,
      }),
      screenBounceUniforms,
    );
    const bladeDeepMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#141821',
        roughness: 1.0,
        metalness: 0.0,
        envMapIntensity: 0,
      }),
      screenBounceUniforms,
    );
    const darkObsidianMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#0c0f15',
        roughness: 1.0,
        metalness: 0.0,
        envMapIntensity: 0,
      }),
      screenBounceUniforms,
    );
    const dadoMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#10131a',
        roughness: 1.0,
        metalness: 0.0,
        envMapIntensity: 0,
      }),
      screenBounceUniforms,
    );
    const walnutMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#d4bea8',
        map: walnutTex,
        roughness: 0.96,
        metalness: 0.0,
        envMapIntensity: 0,
      }),
      screenBounceUniforms,
    );
    const speakerCabMat = new THREE.MeshStandardMaterial({
      color: '#202530',
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0,
    });
    const speakerBezelMat = new THREE.MeshStandardMaterial({
      color: '#343b49',
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0,
    });
    const speakerGrilleMat = new THREE.MeshStandardMaterial({
      color: '#151820',
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0,
    });
    const speakerConeMat = new THREE.MeshStandardMaterial({
      color: '#2e3440',
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0,
    });
    const speakerHornMat = new THREE.MeshStandardMaterial({
      color: '#464e5e',
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0,
    });
    return {
      slateWallMat,
      bladePrimaryMat,
      bladeDeepMat,
      darkObsidianMat,
      dadoMat,
      walnutMat,
      speakerCabMat,
      speakerBezelMat,
      speakerGrilleMat,
      speakerConeMat,
      speakerHornMat,
    };
  }, [fabricTex, walnutTex, screenBounceUniforms]);

  // 5 sculpted full-height stepped Optical-Aperture blades per wall, leaving bespoke recessed
  // portals around the side surround speakers at z = -1.2 (sl1/sr1) and z = 5.1 (sl2/sr2).
  const bladeSpecs: OpticalBladeSpec[] = useMemo(() => {
    const tAt = (z: number) => THREE.MathUtils.clamp((z - -10.2) / (11.2 - -10.2), 0, 1);
    const yBot = (z: number) => THREE.MathUtils.lerp(1.38, 2.55, tAt(z));
    const yTop = (z: number) => THREE.MathUtils.lerp(H - 1.28, H - 0.56, tAt(z));
    return [
      {
        id: 'b0',
        zStart: -10.1,
        zEnd: -6.75,
        yBotStart: yBot(-10.1),
        yTopStart: yTop(-10.1),
        yBotEnd: yBot(-6.75),
        yTopEnd: yTop(-6.75),
        depth: 0.28,
        walnutInset: 'rear',
        hasDualSlot: true,
      },
      {
        id: 'b1',
        zStart: -6.15,
        zEnd: -2.6,
        yBotStart: yBot(-6.15),
        yTopStart: yTop(-6.15),
        yBotEnd: yBot(-2.6),
        yTopEnd: yTop(-2.6),
        depth: 0.34,
        walnutInset: 'center',
        hasDualSlot: true,
      },
      {
        id: 'b2',
        zStart: 0.25,
        zEnd: 3.7,
        yBotStart: yBot(0.25),
        yTopStart: yTop(0.25),
        yBotEnd: yBot(3.7),
        yTopEnd: yTop(3.7),
        depth: 0.32,
        walnutInset: 'front',
        hasDualSlot: true,
      },
      {
        id: 'b3',
        zStart: 6.45,
        zEnd: 8.65,
        yBotStart: yBot(6.45),
        yTopStart: yTop(6.45),
        yBotEnd: yBot(8.65),
        yTopEnd: yTop(8.65),
        depth: 0.29,
        walnutInset: 'rear',
        hasDualSlot: true,
      },
      {
        id: 'b4',
        zStart: 9.15,
        zEnd: 11.2,
        yBotStart: yBot(9.15),
        yTopStart: yTop(9.15),
        yBotEnd: yBot(11.2),
        yTopEnd: yTop(11.2),
        depth: 0.25,
        walnutInset: 'center',
        hasDualSlot: false,
      },
    ];
  }, [H]);

  const bladeGeometries = useMemo(() => {
    return bladeSpecs.map((spec) =>
      buildOpticalBladeGeo(
        spec.zStart,
        spec.zEnd,
        spec.yBotStart,
        spec.yTopStart,
        spec.yBotEnd,
        spec.yTopEnd,
        spec.depth,
      ),
    );
  }, [bladeSpecs]);

  // Speaker Portal specs strictly framing sl1/sr1 (z = -1.2, y = 3.85) & sl2/sr2 (z = 5.1, y = 4.75)
  const speakerPortals = useMemo(
    () => [
      { id: 'spA', zCenter: -1.2, width: 2.05, yBot: 1.9, yTop: H - 1.05 },
      { id: 'spB', zCenter: 5.1, width: 1.95, yBot: 2.28, yTop: H - 0.72 },
    ],
    [H],
  );

  useEffect(() => {
    return () => {
      walnutTex.dispose();
      fabricTex.dispose();
      Object.values(washTextures).forEach((t) => t.dispose());
      bladeGeometries.forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [walnutTex, fabricTex, washTextures, bladeGeometries, mats]);

  // All decorative side wall & cove lights turn strictly OFF when show starts
  const lightsOff = lightFactor < 0.04;
  const coreIntensity = lightsOff ? 0 : 0.62 + lightFactor * 2.15;
  const secondaryIntensity = lightsOff ? 0 : 0.5 + lightFactor * 1.65;
  const washOpacity = lightsOff ? 0 : lightFactor * 0.62;
  const pointWashIntensity = lightsOff ? 0 : lightFactor * 0.82;

  const topTierY = (config.seatingRows - 1) * config.rowElevationStep;
  const boothY = Math.min(H - 1.4, topTierY + 3.25);
  const boothWinW = Math.min(4.8, W * 0.42);
  const boothWinH = Math.min(1.42, H * 0.24);
  const winBot = Math.max(0.25, boothY - boothWinH / 2);
  const rearInnerZ = backZ - 0.3;

  return (
    <group name="infinity-vision-walls">
      {/* Matte Midnight-Slate Recessed Acoustic Side Walls */}
      {([-1, 1] as const).map((side) => {
        const inward = -side;
        const wallX = side * wallInnerX;

        return (
          <group key={`iv-side-${side}`}>
            {/* Deep Matte Acoustic Shadow Wall Behind Floating Aperture Blades */}
            <mesh
              position={[side * (wallInnerX + 0.05), H * 0.5, 0]}
              material={mats.slateWallMat}
              receiveShadow
            >
              <boxGeometry args={[0.14, H, L - 0.2]} />
            </mesh>

            {/* Continuous Matte Acoustic Dado Skirt Beneath Blades */}
            <mesh
              position={[side * (wallInnerX - 0.04), 0.72, 0]}
              material={mats.dadoMat}
              receiveShadow
            >
              <boxGeometry args={[0.09, 1.44, L - 0.6]} />
            </mesh>

            {/* Subtle Lower Recessed Horizon Grazing Rail Sweeping Continuously Under Every Blade */}
            <OpticalLinearBar
              start={[side * (wallInnerX - 0.085), 1.38, -10.2]}
              end={[side * (wallInnerX - 0.085), 2.55, 11.2]}
              thickness={0.042}
              depth={0.036}
              color="#fff6e6"
              emissive="#f2ce90"
              emissiveIntensity={coreIntensity * 0.82}
              lightsOff={lightsOff}
            />

            {/* Upper Recessed Whisper Ice-Starlight Horizon Rail Along Ceiling Shadow Gap */}
            <OpticalLinearBar
              start={[side * (wallInnerX - 0.085), H - 1.26, -10.2]}
              end={[side * (wallInnerX - 0.085), H - 0.54, 11.2]}
              thickness={0.038}
              depth={0.034}
              color="#ebf5ff"
              emissive="#9ed2ff"
              emissiveIntensity={secondaryIntensity * 0.88}
              lightsOff={lightsOff}
            />

            {/* Sculpted Floating Optical-Aperture Acoustic Blades */}
            {bladeSpecs.map((spec, bi) => {
              const spanZ = spec.zEnd - spec.zStart;
              const midZ = (spec.zStart + spec.zEnd) * 0.5;
              const midYBot = (spec.yBotStart + spec.yBotEnd) * 0.5;
              const midYTop = (spec.yTopStart + spec.yTopEnd) * 0.5;
              const midH = midYTop - midYBot;
              const bladeX = side === -1 ? wallX + 0.015 : wallX - spec.depth - 0.015;
              const frontFaceX = wallX + inward * (spec.depth + 0.018);
              const walnutW = 0.54;
              const walnutZ =
                spec.walnutInset === 'front'
                  ? spec.zStart + walnutW * 0.5 + 0.16
                  : spec.walnutInset === 'rear'
                    ? spec.zEnd - walnutW * 0.5 - 0.16
                    : midZ;
              const walnutT = (walnutZ - spec.zStart) / spanZ;
              const walnutYBot = THREE.MathUtils.lerp(spec.yBotStart, spec.yBotEnd, walnutT) + 0.12;
              const walnutYTop = THREE.MathUtils.lerp(spec.yTopStart, spec.yTopEnd, walnutT) - 0.12;
              const walnutH = Math.max(1.2, walnutYTop - walnutYBot);

              // Dual horizontal perspective slot elevations inside the floating blade
              const slotUpperY0 = THREE.MathUtils.lerp(spec.yBotStart, spec.yTopStart, 0.72);
              const slotUpperY1 = THREE.MathUtils.lerp(spec.yBotEnd, spec.yTopEnd, 0.72);
              const slotLowerY0 = THREE.MathUtils.lerp(spec.yBotStart, spec.yTopStart, 0.30);
              const slotLowerY1 = THREE.MathUtils.lerp(spec.yBotEnd, spec.yTopEnd, 0.30);

              return (
                <group key={`iv-blade-${side}-${spec.id}`}>
                  {/* Beveled Matte Floating Acoustic Blade Slab (unrotated on both walls for exact Z symmetry) */}
                  <mesh
                    position={[bladeX, 0, 0]}
                    geometry={bladeGeometries[bi]}
                    material={bi % 2 === 0 ? mats.bladePrimaryMat : mats.bladeDeepMat}
                    castShadow
                    receiveShadow
                  />

                  {/* Inset Matte Smoked-Walnut Fluted Vertical Signature Band */}
                  <mesh
                    position={[frontFaceX + inward * 0.012, (walnutYBot + walnutYTop) * 0.5, walnutZ]}
                    material={mats.walnutMat}
                  >
                    <boxGeometry args={[0.028, walnutH, walnutW]} />
                  </mesh>

                  {/* Soft Backlit Champagne-Ivory Gradient Halo Spilling Out Forward From Blade */}
                  {!lightsOff && (
                    <mesh
                      position={[wallX + inward * 0.022, (spec.yBotStart + spec.yTopStart) * 0.5, spec.zStart - 0.34]}
                      rotation={[0, side === -1 ? Math.PI / 2 : -Math.PI / 2, 0]}
                    >
                      <planeGeometry args={[0.78, spec.yTopStart - spec.yBotStart + 0.55]} />
                      <meshBasicMaterial
                        map={side === -1 ? washTextures.warmBack : washTextures.warmFront}
                        transparent
                        opacity={washOpacity}
                        blending={THREE.AdditiveBlending}
                        depthWrite={false}
                        toneMapped={false}
                        side={THREE.DoubleSide}
                      />
                    </mesh>
                  )}

                  {/* Soft Backlit Whisper Ice-Starlight Gradient Halo Spilling Out Aft From Blade */}
                  {!lightsOff && (
                    <mesh
                      position={[wallX + inward * 0.022, (spec.yBotEnd + spec.yTopEnd) * 0.5, spec.zEnd + 0.34]}
                      rotation={[0, side === -1 ? Math.PI / 2 : -Math.PI / 2, 0]}
                    >
                      <planeGeometry args={[0.78, spec.yTopEnd - spec.yBotEnd + 0.55]} />
                      <meshBasicMaterial
                        map={side === -1 ? washTextures.iceFront : washTextures.iceBack}
                        transparent
                        opacity={washOpacity * 0.92}
                        blending={THREE.AdditiveBlending}
                        depthWrite={false}
                        toneMapped={false}
                        side={THREE.DoubleSide}
                      />
                    </mesh>
                  )}

                  {/* Soft Upward Champagne Wash Glow Above Blade Rim */}
                  {!lightsOff && (
                    <mesh
                      position={[wallX + inward * 0.024, midYTop + 0.28, midZ]}
                      rotation={[0, side === -1 ? Math.PI / 2 : -Math.PI / 2, 0]}
                    >
                      <planeGeometry args={[spanZ + 0.25, 0.62]} />
                      <meshBasicMaterial
                        map={washTextures.warmUp}
                        transparent
                        opacity={washOpacity * 0.72}
                        blending={THREE.AdditiveBlending}
                        depthWrite={false}
                        toneMapped={false}
                        side={THREE.DoubleSide}
                      />
                    </mesh>
                  )}

                  {/* Soft Downward Ice-Starlight Wash Glow Below Blade Rim */}
                  {!lightsOff && (
                    <mesh
                      position={[wallX + inward * 0.024, midYBot - 0.26, midZ]}
                      rotation={[0, side === -1 ? Math.PI / 2 : -Math.PI / 2, 0]}
                    >
                      <planeGeometry args={[spanZ + 0.25, 0.56]} />
                      <meshBasicMaterial
                        map={washTextures.iceDown}
                        transparent
                        opacity={washOpacity * 0.68}
                        blending={THREE.AdditiveBlending}
                        depthWrite={false}
                        toneMapped={false}
                        side={THREE.DoubleSide}
                      />
                    </mesh>
                  )}

                  {/* Crisp Warm Champagne-Ivory Leading Vertical Optical Edge Bar */}
                  <OpticalLinearBar
                    start={[frontFaceX - inward * 0.02, spec.yBotStart + 0.08, spec.zStart + 0.04]}
                    end={[frontFaceX - inward * 0.02, spec.yTopStart - 0.08, spec.zStart + 0.04]}
                    thickness={0.052}
                    depth={0.042}
                    color="#fff7e8"
                    emissive="#f4d498"
                    emissiveIntensity={coreIntensity}
                    lightsOff={lightsOff}
                  />

                  {/* Crisp Whisper Ice-Starlight Trailing Vertical Optical Edge Bar */}
                  <OpticalLinearBar
                    start={[frontFaceX - inward * 0.04, spec.yBotEnd + 0.1, spec.zEnd - 0.04]}
                    end={[frontFaceX - inward * 0.04, spec.yTopEnd - 0.1, spec.zEnd - 0.04]}
                    thickness={0.042}
                    depth={0.036}
                    color="#ecf6ff"
                    emissive="#9ed4ff"
                    emissiveIntensity={secondaryIntensity}
                    lightsOff={lightsOff}
                  />

                  {/* Nested Perspective Horizontal Aperture Light Slots Carved Into Blade Face */}
                  {spec.hasDualSlot && (
                    <>
                      {/* Upper Champagne Horizon Slot */}
                      <OpticalLinearBar
                        start={[frontFaceX + inward * 0.014, slotUpperY0, spec.zStart + 0.16]}
                        end={[frontFaceX + inward * 0.014, slotUpperY1, spec.zEnd - 0.16]}
                        thickness={0.036}
                        depth={0.024}
                        color="#fff7e8"
                        emissive="#f3d296"
                        emissiveIntensity={coreIntensity * 0.85}
                        lightsOff={lightsOff}
                      />
                      {/* Lower Ice-Starlight Horizon Slot */}
                      <OpticalLinearBar
                        start={[frontFaceX + inward * 0.014, slotLowerY0, spec.zStart + 0.16]}
                        end={[frontFaceX + inward * 0.014, slotLowerY1, spec.zEnd - 0.16]}
                        thickness={0.032}
                        depth={0.022}
                        color="#ecf6ff"
                        emissive="#9cd0ff"
                        emissiveIntensity={secondaryIntensity * 0.82}
                        lightsOff={lightsOff}
                      />
                    </>
                  )}

                  {/* Soft Warm Architectural Wall-Wash Pool (OFF during show) */}
                  {!lightsOff && (bi === 0 || bi === 2 || bi === 3) && (
                    <pointLight
                      position={[wallX + inward * 0.95, midYBot + midH * 0.56, midZ]}
                      color={bi === 2 ? '#e0eefc' : '#f3dbb0'}
                      intensity={pointWashIntensity}
                      distance={8.2}
                      decay={2}
                    />
                  )}
                </group>
              );
            })}

            {/* Bespoke Recessed Backlit Acoustic Speaker Portals (zero clipping with side surrounds) */}
            {speakerPortals.map((portal) => {
              const z0 = portal.zCenter - portal.width * 0.5;
              const z1 = portal.zCenter + portal.width * 0.5;
              const pH = portal.yTop - portal.yBot;
              const pMidY = (portal.yTop + portal.yBot) * 0.5;
              const portalX = wallX + inward * 0.03;
              return (
                <group key={`iv-portal-${side}-${portal.id}`}>
                  {/* Dark Recessed Acoustic Backing Panel Behind Speaker */}
                  <mesh position={[portalX, pMidY, portal.zCenter]} material={mats.darkObsidianMat}>
                    <boxGeometry args={[0.06, pH, portal.width]} />
                  </mesh>
                  {/* Top Horizontal Champagne Rim */}
                  <OpticalLinearBar
                    start={[portalX + inward * 0.04, portal.yTop - 0.04, z0 + 0.06]}
                    end={[portalX + inward * 0.04, portal.yTop - 0.04, z1 - 0.06]}
                    thickness={0.04}
                    depth={0.028}
                    color="#fff6e6"
                    emissive="#f2ce90"
                    emissiveIntensity={coreIntensity * 0.9}
                    lightsOff={lightsOff}
                  />
                  {/* Bottom Horizontal Ice-Starlight Rim */}
                  <OpticalLinearBar
                    start={[portalX + inward * 0.04, portal.yBot + 0.04, z0 + 0.06]}
                    end={[portalX + inward * 0.04, portal.yBot + 0.04, z1 - 0.06]}
                    thickness={0.036}
                    depth={0.026}
                    color="#ecf6ff"
                    emissive="#9ed4ff"
                    emissiveIntensity={secondaryIntensity * 0.9}
                    lightsOff={lightsOff}
                  />
                </group>
              );
            })}

            {/* Screen-Side Matte Acoustic Proscenium Wing Framing the 13.7 m Laser Plane */}
            <mesh
              position={[side * (screenHalfW + sideWingW * 0.5), H * 0.5, screenZ - 0.08]}
              material={mats.darkObsidianMat}
              receiveShadow
            >
              <boxGeometry args={[sideWingW + 0.12, H, 0.44]} />
            </mesh>
          </group>
        );
      })}

      {/* Clean Matte Acoustic Stage Apron Below 13.7 m Screen (Zero Shine) */}
      <mesh position={[0, 0.57, screenZ - 0.12]} material={mats.darkObsidianMat} receiveShadow>
        <boxGeometry args={[W - 0.2, 1.14, 0.48]} />
      </mesh>
      <mesh position={[0, 0.12, screenZ + 0.35]} material={mats.dadoMat} receiveShadow>
        <boxGeometry args={[config.screenWidth + 1.2, 0.24, 0.72]} />
      </mesh>

      {/* Clean Matte Black Shadow-Reveal Header Wall Above Screen (Flush to Ceiling, Zero Overhang) */}
      <mesh
        position={[0, (config.screenPosition[1] + config.screenHeight * 0.5 + H) * 0.5, screenZ - 0.12]}
        material={mats.darkObsidianMat}
      >
        <boxGeometry args={[W - 0.2, H - (config.screenPosition[1] + config.screenHeight * 0.5), 0.44]} />
      </mesh>

      {/* Rear Wall Clean Matte Acoustic Framing Around Projection Booth Window */}
      <mesh position={[0, winBot - 0.04, rearInnerZ - 0.025]} material={mats.darkObsidianMat}>
        <boxGeometry args={[boothWinW + 0.22, 0.08, 0.05]} />
      </mesh>
      {/* Split Dual-Spectrum Rear Horizon Lines (Warm Champagne + Whisper Ice-Starlight, OFF during show) */}
      {([-1, 1] as const).map((side) => {
        const segW = Math.max(1.2, wallInnerX - (boothWinW * 0.5 + 0.18));
        const cx = side * (boothWinW * 0.5 + 0.18 + segW * 0.5);
        return (
          <group key={`iv-rear-line-${side}`}>
            {/* Lower Warm Champagne-Ivory Split Horizontal Line */}
            <group position={[cx, winBot - 0.08, rearInnerZ - 0.03]}>
              <mesh>
                <boxGeometry args={[segW, 0.048, 0.038]} />
                <meshStandardMaterial
                  color={lightsOff ? '#1b1916' : '#fff6e6'}
                  emissive={lightsOff ? '#000000' : '#f2ce90'}
                  emissiveIntensity={coreIntensity * 0.92}
                  toneMapped={false}
                  roughness={1.0}
                  metalness={0.0}
                  envMapIntensity={0}
                />
              </mesh>
              {!lightsOff && (
                <mesh position={[0, 0, -0.02]} rotation={[0, Math.PI, 0]}>
                  <planeGeometry args={[segW, 0.42]} />
                  <meshBasicMaterial
                    map={washTextures.iceDown}
                    transparent
                    opacity={washOpacity * 0.42}
                    blending={THREE.AdditiveBlending}
                    depthWrite={false}
                    toneMapped={false}
                    side={THREE.DoubleSide}
                  />
                </mesh>
              )}
            </group>

            {/* Upper Companion Whisper Ice-Starlight Hairline Echo */}
            <mesh position={[cx, winBot + 0.12, rearInnerZ - 0.03]}>
              <boxGeometry args={[segW - 0.35, 0.028, 0.032]} />
              <meshStandardMaterial
                color={lightsOff ? '#181a1f' : '#ecf6ff'}
                emissive={lightsOff ? '#000000' : '#9ed4ff'}
                emissiveIntensity={secondaryIntensity * 0.85}
                toneMapped={false}
                roughness={1.0}
                metalness={0.0}
                envMapIntensity={0}
              />
            </mesh>
          </group>
        );
      })}

      {/* Prominent Realistic Matte Two-Way Cinema Surround & Suspended Ceiling Atmos Speakers (1:1 w/ PositionalAudio) */}
      {speakers
        .filter((s) => s.visible)
        .map((sp) => {
          const isOverhead = sp.role === 'top_l' || sp.role === 'top_r';
          return (
            <group
              key={`iv-spk-${sp.id}`}
              position={sp.position}
              rotation={[0, sp.yaw, 0]}
            >
              <group rotation={[sp.pitch, 0, 0]}>
              {isOverhead ? (
                <>
                  {/* Dual Matte Ceiling Suspension Stems */}
                  <mesh position={[-0.28, 0, -0.22]} material={mats.speakerBezelMat}>
                    <boxGeometry args={[0.04, 0.04, 0.34]} />
                  </mesh>
                  <mesh position={[0.28, 0, -0.22]} material={mats.speakerBezelMat}>
                    <boxGeometry args={[0.04, 0.04, 0.34]} />
                  </mesh>
                  {/* Main Angled Matte Overhead Atmos Enclosure */}
                  <mesh material={mats.speakerCabMat}>
                    <boxGeometry args={[0.92, 0.62, 0.28]} />
                  </mesh>
                  {/* Perimeter Bezel Frame */}
                  <mesh position={[0, 0, 0.145]} material={mats.speakerBezelMat}>
                    <boxGeometry args={[0.88, 0.58, 0.025]} />
                  </mesh>
                  {/* Recessed Acoustic Baffle Cavity */}
                  <mesh position={[0, 0, 0.155]} material={mats.speakerGrilleMat}>
                    <boxGeometry args={[0.78, 0.48, 0.02]} />
                  </mesh>
                  {/* Visible Dual Matte Woofer + Horn Waveguide */}
                  <mesh position={[-0.18, 0, 0.168]} rotation={[Math.PI / 2, 0, 0]} material={mats.speakerConeMat}>
                    <cylinderGeometry args={[0.17, 0.13, 0.025, 20]} />
                  </mesh>
                  <mesh position={[-0.18, 0, 0.182]} rotation={[Math.PI / 2, 0, 0]} material={mats.speakerHornMat}>
                    <cylinderGeometry args={[0.055, 0.055, 0.016, 14]} />
                  </mesh>
                  <mesh position={[0.2, 0, 0.172]} material={mats.speakerHornMat}>
                    <boxGeometry args={[0.26, 0.22, 0.022]} />
                  </mesh>
                  <mesh position={[0.2, 0, 0.184]} material={mats.speakerGrilleMat}>
                    <boxGeometry args={[0.17, 0.13, 0.012]} />
                  </mesh>
                </>
              ) : (
                <>
                  {/* Sturdy Matte Wall-Mount U-Bracket Yoke */}
                  <mesh position={[0, 0, -0.3]} material={mats.speakerBezelMat}>
                    <boxGeometry args={[0.22, 0.56, 0.16]} />
                  </mesh>
                  <mesh position={[0, 0.26, -0.18]} material={mats.speakerBezelMat}>
                    <boxGeometry args={[0.26, 0.05, 0.28]} />
                  </mesh>
                  <mesh position={[0, -0.26, -0.18]} material={mats.speakerBezelMat}>
                    <boxGeometry args={[0.26, 0.05, 0.28]} />
                  </mesh>

                  {/* Bold Pro Two-Way Matte Graphite Cinema Speaker Enclosure */}
                  <mesh material={mats.speakerCabMat} castShadow>
                    <boxGeometry args={[0.66, 0.98, 0.44]} />
                  </mesh>
                  {/* Raised Outer Matte Bezel Frame */}
                  <mesh position={[0, 0, 0.222]} material={mats.speakerBezelMat}>
                    <boxGeometry args={[0.62, 0.94, 0.032]} />
                  </mesh>
                  {/* Dark Recessed Acoustic Baffle */}
                  <mesh position={[0, 0, 0.236]} material={mats.speakerGrilleMat}>
                    <boxGeometry args={[0.54, 0.84, 0.02]} />
                  </mesh>

                  {/* Upper Constant-Directivity Compression Horn Waveguide */}
                  <mesh position={[0, 0.23, 0.248]} material={mats.speakerHornMat}>
                    <boxGeometry args={[0.4, 0.26, 0.024]} />
                  </mesh>
                  <mesh position={[0, 0.23, 0.26]} material={mats.speakerGrilleMat}>
                    <boxGeometry args={[0.28, 0.16, 0.014]} />
                  </mesh>

                  {/* Lower 12-inch Matte Woofer Cone, Surround Ring & Center Dust Cap */}
                  <mesh position={[0, -0.15, 0.246]} rotation={[Math.PI / 2, 0, 0]} material={mats.speakerHornMat}>
                    <cylinderGeometry args={[0.23, 0.21, 0.018, 24]} />
                  </mesh>
                  <mesh position={[0, -0.15, 0.254]} rotation={[Math.PI / 2, 0, 0]} material={mats.speakerConeMat}>
                    <cylinderGeometry args={[0.19, 0.11, 0.022, 24]} />
                  </mesh>
                  <mesh position={[0, -0.15, 0.266]} rotation={[Math.PI / 2, 0, 0]} material={mats.speakerGrilleMat}>
                    <cylinderGeometry args={[0.068, 0.068, 0.016, 16]} />
                  </mesh>

                  {/* Dual Twin Bass-Reflex Ports Along Bottom Baffle */}
                  <mesh position={[-0.17, -0.36, 0.248]} material={mats.speakerBezelMat}>
                    <boxGeometry args={[0.11, 0.045, 0.018]} />
                  </mesh>
                  <mesh position={[0.17, -0.36, 0.248]} material={mats.speakerBezelMat}>
                    <boxGeometry args={[0.11, 0.045, 0.018]} />
                  </mesh>
                </>
              )}
              </group>
            </group>
          );
        })}

      {/* Clean Matte Floor Wall Baseboard Trim Along Front Side Walkways */}
      {([-1, 1] as const).map((side) => (
        <mesh
          key={`iv-skirt-${side}`}
          position={[side * (wallInnerX - 0.05), 0.07, (frontZ + backZ) * 0.5]}
          material={mats.darkObsidianMat}
        >
          <boxGeometry args={[0.04, 0.14, L - 0.8]} />
        </mesh>
      ))}
    </group>
  );
};

export const InfinityVisionCeiling: React.FC<InfinityVisionArchProps> = ({
  config,
  lightFactor,
  screenBounceUniforms,
}) => {
  const { auditoriumWidth: W, auditoriumLength: L, auditoriumHeight: H } = config;
  const canopyW = W - 2.3;
  const lightsOff = lightFactor < 0.04;
  const coveIntensity = lightsOff ? 0 : 0.3 + lightFactor * 1.35;

  const mats = useMemo(() => {
    const canopyMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#12151c',
        roughness: 1.0,
        metalness: 0.0,
        envMapIntensity: 0,
      }),
      screenBounceUniforms,
    );
    const baffleMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#171b24',
        roughness: 1.0,
        metalness: 0.0,
        envMapIntensity: 0,
      }),
      screenBounceUniforms,
    );
    const coveTrimMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#2d231b',
        roughness: 0.96,
        metalness: 0.0,
        envMapIntensity: 0,
      }),
      screenBounceUniforms,
    );
    return { canopyMat, baffleMat, coveTrimMat };
  }, [screenBounceUniforms]);

  useEffect(() => {
    return () => {
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [mats]);

  // 3 stepped floating acoustic canopy trays starting aft of the 19.6 m wide screen (z = -10.8)
  const trays = [
    { zCenter: -6.2, depth: 6.4, yBottom: H - 0.92 },
    { zCenter: 1.2, depth: 6.8, yBottom: H - 0.68 },
    { zCenter: 8.4, depth: 5.8, yBottom: H - 0.44 },
  ];

  // Transverse acoustic slat baffles across each canopy tray (scaled for 20.6 m width)
  const baffleOffsetsX = [-7.2, -4.8, -2.4, 0, 2.4, 4.8, 7.2];

  return (
    <group name="infinity-vision-ceiling">
      {/* Continuous Pure Matte Ceiling Deck */}
      <mesh position={[0, H - 0.04, 0]} material={mats.canopyMat}>
        <boxGeometry args={[W + 0.4, 0.08, L + 0.4]} />
      </mesh>

      {trays.map((tray, ti) => {
        const trayFrontZ = tray.zCenter - tray.depth * 0.5;
        return (
          <group key={`iv-tray-${ti}`}>
            {/* Floating Matte Acoustic Tray Slab */}
            <mesh position={[0, tray.yBottom + 0.08, tray.zCenter]} material={mats.canopyMat}>
              <boxGeometry args={[canopyW, 0.16, tray.depth]} />
            </mesh>

            {/* Transverse Acoustic Ceiling Baffle Fins */}
            {baffleOffsetsX.map((bx, bi) => (
              <mesh
                key={`iv-baffle-${ti}-${bi}`}
                position={[bx, tray.yBottom - 0.07, tray.zCenter]}
                material={mats.baffleMat}
              >
                <boxGeometry args={[0.92, 0.14, tray.depth - 0.45]} />
              </mesh>
            ))}

            {/* Warm Smoked-Walnut Front Fascia Lip */}
            <mesh position={[0, tray.yBottom + 0.06, trayFrontZ - 0.06]} material={mats.coveTrimMat}>
              <boxGeometry args={[canopyW + 0.18, 0.18, 0.12]} />
            </mesh>

            {/* Indirect Recessed Warm Champagne-Ivory Linear Cove Strip (Strictly OFF during playback) */}
            <mesh position={[0, tray.yBottom + 0.2, trayFrontZ + 0.05]}>
              <boxGeometry args={[canopyW - 0.3, 0.055, 0.08]} />
              <meshStandardMaterial
                color={lightsOff ? '#1b1916' : '#fff5e4'}
                emissive={lightsOff ? '#000000' : '#e6d5b8'}
                emissiveIntensity={coveIntensity}
                toneMapped={false}
                roughness={1.0}
                metalness={0.0}
                envMapIntensity={0}
              />
            </mesh>

            {/* Subtle Soft Overhead Cove Glow Wash (OFF during playback) */}
            {!lightsOff && (
              <pointLight
                position={[0, tray.yBottom - 0.35, trayFrontZ + 0.4]}
                color="#efe2cb"
                intensity={lightFactor * 0.45}
                distance={10.5}
                decay={2}
              />
            )}
          </group>
        );
      })}
    </group>
  );
};

interface InfinityVisionPositionalAudioRigProps {
  config: TheaterConfiguration;
  audioSettings: AudioSettings;
  showState: ShowState;
  isPaused: boolean;
}

/**
 * Places 13 genuine Three.js THREE.PositionalAudio emitters around and above the viewer:
 * 3 behind-screen LCR, 4 side surrounds, 2 rear surrounds, and 4 overhead ceiling Atmos pods.
 * Driven from cinemaAudioEngine's stereo speaker feeds so switching/moving the camera produces
 * authentic spatial directionality with zero double-playback.
 */
export const InfinityVisionPositionalAudioRig: React.FC<InfinityVisionPositionalAudioRigProps> = ({
  config,
  audioSettings,
  showState,
  isPaused,
}) => {
  const { camera, scene } = useThree();
  const [engineRunning, setEngineRunning] = React.useState(() => cinemaAudioEngine.isRunning);

  useEffect(() => {
    return cinemaAudioEngine.onStateChange((running) => {
      setEngineRunning(running);
    });
  }, []);

  const nodesRef = useRef<{
    listener: THREE.AudioListener;
    anchors: THREE.Object3D[];
    emitters: { audio: THREE.PositionalAudio; role: InfinitySpeakerPoint['role']; weight: number }[];
    extraNodes: AudioNode[];
  } | null>(null);

  useEffect(() => {
    const ctx = cinemaAudioEngine.getRawContext();
    const feeds = cinemaAudioEngine.getBeachSpeakerFeeds();
    if (!ctx || !feeds.left || !feeds.right) return;

    THREE.AudioContext.setContext(ctx);
    const listener = new THREE.AudioListener();
    camera.add(listener);

    const layout = getInfinitySpeakerLayout(config);
    const anchors: THREE.Object3D[] = [];
    const emitters: { audio: THREE.PositionalAudio; role: InfinitySpeakerPoint['role']; weight: number }[] = [];
    const extraNodes: AudioNode[] = [];

    const leftFeed: AudioNode = feeds.left;
    const rightFeed: AudioNode = feeds.right;

    // Mono center blend behind the 13.7 m screen
    const centerMix = ctx.createGain();
    centerMix.gain.value = 0.5;
    leftFeed.connect(centerMix);
    rightFeed.connect(centerMix);
    extraNodes.push(centerMix);

    const makeChannelBranch = (
      source: AudioNode,
      delaySec: number,
      lpHz?: number,
    ): AudioNode => {
      let current: AudioNode = source;
      if (delaySec > 0) {
        const delay = ctx.createDelay(0.1);
        delay.delayTime.value = delaySec;
        current.connect(delay);
        extraNodes.push(delay);
        current = delay;
      }
      if (lpHz) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = lpHz;
        current.connect(lp);
        extraNodes.push(lp);
        current = lp;
      }
      return current;
    };

    const sideLBranch = makeChannelBranch(leftFeed, 0.012, 11500);
    const sideRBranch = makeChannelBranch(rightFeed, 0.012, 11500);
    const rearLBranch = makeChannelBranch(leftFeed, 0.022, 9200);
    const rearRBranch = makeChannelBranch(rightFeed, 0.022, 9200);
    const topLBranch = makeChannelBranch(leftFeed, 0.009, 10200);
    const topRBranch = makeChannelBranch(rightFeed, 0.009, 10200);

    layout.forEach((sp) => {
      const anchor = new THREE.Object3D();
      anchor.position.set(sp.position[0], sp.position[1], sp.position[2]);
      anchor.rotation.set(sp.pitch, sp.yaw, 0);
      scene.add(anchor);
      anchors.push(anchor);

      const pa = new THREE.PositionalAudio(listener);
      pa.setRefDistance(sp.role.startsWith('lcr') ? 10 : 7.5);
      pa.setRolloffFactor(sp.role.startsWith('lcr') ? 0.55 : 0.72);
      pa.setMaxDistance(48);
      pa.setDirectionalCone(140, 250, 0.55);

      let sourceNode: AudioNode = centerMix;
      let weight = 0.55;
      if (sp.role === 'lcr_l') {
        sourceNode = leftFeed;
        weight = 0.72;
      } else if (sp.role === 'lcr_r') {
        sourceNode = rightFeed;
        weight = 0.72;
      } else if (sp.role === 'lcr_c') {
        sourceNode = centerMix;
        weight = 0.85;
      } else if (sp.role === 'side_l') {
        sourceNode = sideLBranch;
        weight = 0.34;
      } else if (sp.role === 'side_r') {
        sourceNode = sideRBranch;
        weight = 0.34;
      } else if (sp.role === 'rear_l') {
        sourceNode = rearLBranch;
        weight = 0.28;
      } else if (sp.role === 'rear_r') {
        sourceNode = rearRBranch;
        weight = 0.28;
      } else if (sp.role === 'top_l') {
        sourceNode = topLBranch;
        weight = 0.24;
      } else if (sp.role === 'top_r') {
        sourceNode = topRBranch;
        weight = 0.24;
      }

      pa.setNodeSource(sourceNode);
      anchor.add(pa);
      emitters.push({ audio: pa, role: sp.role, weight });
    });

    nodesRef.current = { listener, anchors, emitters, extraNodes };
    cinemaAudioEngine.setBeachPositionalActive(true);

    return () => {
      cinemaAudioEngine.setBeachPositionalActive(false);
      emitters.forEach(({ audio }) => {
        try {
          if (audio.isPlaying) audio.stop();
          audio.disconnect();
        } catch {
          // Ignore cleanup errors
        }
      });
      extraNodes.forEach((n) => {
        try {
          n.disconnect();
        } catch {
          // Ignore cleanup errors
        }
      });
      camera.remove(listener);
      anchors.forEach((a) => scene.remove(a));
      nodesRef.current = null;
    };
  }, [camera, scene, engineRunning, config]);

  useEffect(() => {
    const nodes = nodesRef.current;
    if (!nodes) return;
    const master = audioSettings.muted ? 0 : audioSettings.masterVolume;
    const useSpatial = audioSettings.spatialSimulation && !cinemaAudioEngine.isVideoHijackDisabled;
    cinemaAudioEngine.setBeachPositionalActive(useSpatial);
    const showActive = showState === 'SHOW_PLAYING' && !isPaused;
    const baseGain = useSpatial && showActive ? master * audioSettings.videoVolume : 0;

    nodes.emitters.forEach(({ audio, weight }) => {
      audio.setVolume(baseGain * weight);
    });
  }, [audioSettings, showState, isPaused, engineRunning]);

  return null;
};

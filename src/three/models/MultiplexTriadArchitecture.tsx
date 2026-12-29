import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { AudioSettings, ShowState, TheaterConfiguration } from '../../types/cinema';
import {
  applyScreenBounceToMaterial,
  ScreenBounceUniforms,
} from '../lighting/screenBounceShader';
import { cinemaAudioEngine } from '../../services/audio/cinemaAudioEngine';
import {
  getTriadCrossAisleInfo,
  getTriadTopTierY,
} from '../../config/seating/multiplexTriadLayout';

interface TriadSpeakerPoint {
  id: string;
  role: 'lcr_l' | 'lcr_c' | 'lcr_r' | 'side_l' | 'side_r' | 'rear_l' | 'rear_r' | 'top_l' | 'top_r';
  position: [number, number, number];
  yaw: number;
  pitch: number; // positive = downward tilt toward audience
  visible: boolean;
}

function getTriadSpeakerLayout(config: TheaterConfiguration): TriadSpeakerPoint[] {
  const { auditoriumWidth: W, auditoriumLength: L, auditoriumHeight: H } = config;
  const halfW = W / 2;
  const wallX = halfW - 0.56;
  const backZ = L / 2;
  const rearZ = backZ - 0.62;
  const screenZ = config.screenPosition[2];
  const screenMidY = config.screenPosition[1];
  const topTierY = getTriadTopTierY(config);
  const boothY = Math.min(H - 1.4, topTierY + 3.25);
  const rearY = Math.min(H - 1.85, boothY + 0.15);
  const lcrX = Math.max(4.8, config.screenWidth * 0.31);
  const isEmerald = config.theaterId === 'standard_2d_emerald_296';

  const speakers: TriadSpeakerPoint[] = [
    // Behind-screen Dolby 7.1 LCR array
    { id: 'fl', role: 'lcr_l', position: [-lcrX, screenMidY, screenZ - 0.38], yaw: 0, pitch: 0, visible: false },
    { id: 'fc', role: 'lcr_c', position: [0, screenMidY, screenZ - 0.38], yaw: 0, pitch: 0, visible: false },
    { id: 'fr', role: 'lcr_r', position: [lcrX, screenMidY, screenZ - 0.38], yaw: 0, pitch: 0, visible: false },
  ];

  // Side Surrounds (4 pairs for 702 mega-halls, 3 pairs for Emerald Loft 296)
  const sideCount = isEmerald ? 3 : 4;
  const zStart = isEmerald ? -5.8 : -11.6;
  const zEnd = isEmerald ? 9.8 : 16.2;
  for (let i = 0; i < sideCount; i++) {
    const t = sideCount > 1 ? i / (sideCount - 1) : 0.5;
    const z = THREE.MathUtils.lerp(zStart, zEnd, t);
    const y = THREE.MathUtils.lerp(isEmerald ? 4.4 : 4.9, isEmerald ? 6.6 : 8.8, t);
    speakers.push(
      { id: `sl${i}`, role: 'side_l', position: [-wallX, y, z], yaw: Math.PI / 2, pitch: 0.22, visible: true },
      { id: `sr${i}`, role: 'side_r', position: [wallX, y, z], yaw: -Math.PI / 2, pitch: 0.22, visible: true },
    );
  }

  // 4 Prominent Rear Surrounds flanking the projection booth window
  const innerX = Math.min(halfW - 4.2, 4.4);
  const outerX = Math.min(halfW - 1.9, isEmerald ? 7.6 : 9.8);
  speakers.push(
    { id: 'rl1', role: 'rear_l', position: [-innerX, rearY, rearZ], yaw: Math.PI, pitch: 0.16, visible: true },
    { id: 'rr1', role: 'rear_r', position: [innerX, rearY, rearZ], yaw: Math.PI, pitch: 0.16, visible: true },
    { id: 'rl2', role: 'rear_l', position: [-outerX, rearY, rearZ], yaw: Math.PI, pitch: 0.16, visible: true },
    { id: 'rr2', role: 'rear_r', position: [outerX, rearY, rearZ], yaw: Math.PI, pitch: 0.16, visible: true },
  );

  // Overhead ceiling Atmos/7.1 pods suspended cleanly below ceiling baffles
  const podZRows = isEmerald ? [-3.5, 5.2] : [-9.2, 1.8, 12.6];
  const podX = isEmerald ? 4.4 : 5.6;
  podZRows.forEach((pz, ri) => {
    const py = H - (isEmerald ? 0.92 : 1.05);
    speakers.push(
      { id: `hl${ri}`, role: 'top_l', position: [-podX, py, pz], yaw: 0, pitch: Math.PI / 2, visible: true },
      { id: `hr${ri}`, role: 'top_r', position: [podX, py, pz], yaw: 0, pitch: Math.PI / 2, visible: true },
    );
  });

  return speakers;
}

function createMatteWoodTex(baseHex: string, darkHex: string, fluteCount = 8): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 2) {
      const alpha = 0.04 + 0.05 * Math.abs(Math.sin(x * 0.09 + Math.cos(x * 0.21)));
      ctx.fillStyle = `rgba(0,0,0,${alpha.toFixed(3)})`;
      ctx.fillRect(x, 0, 2, 512);
    }
    const step = 512 / fluteCount;
    for (let i = 0; i < fluteCount; i++) {
      ctx.fillStyle = darkHex;
      ctx.fillRect(i * step, 0, Math.max(6, step * 0.16), 512);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2.4);
  tex.anisotropy = 8;
  return tex;
}

function createSoftGlowGradTex(coreRgba: string, midRgba: string, dir: 'lr' | 'rl' | 'tb' | 'bt'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    const g =
      dir === 'lr'
        ? ctx.createLinearGradient(0, 0, 256, 0)
        : dir === 'rl'
          ? ctx.createLinearGradient(256, 0, 0, 0)
          : dir === 'bt'
            ? ctx.createLinearGradient(0, 256, 0, 0)
            : ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, coreRgba);
    g.addColorStop(0.22, midRgba);
    g.addColorStop(0.65, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEntranceSignTex(accentHex: string, bgHex: string, label = 'ENTRANCE'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = accentHex;
    ctx.font = '600 58px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 256, 66);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Subtle matte recessed architectural downlight puck (warm ceiling glow when house lights are ON,
 * completely dark matte cap when show starts).
 */
const DownlightPuck: React.FC<{
  position: [number, number, number];
  glowColor: string;
  trimMat: THREE.Material;
  lightFactor: number;
  lightsOff: boolean;
}> = ({ position, glowColor, trimMat, lightFactor, lightsOff }) => (
  <group position={position}>
    <mesh rotation={[Math.PI / 2, 0, 0]} material={trimMat}>
      <cylinderGeometry args={[0.16, 0.16, 0.04, 20]} />
    </mesh>
    <mesh position={[0, -0.022, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <circleGeometry args={[0.11, 20]} />
      <meshStandardMaterial
        color={lightsOff ? '#151517' : '#fff7e8'}
        emissive={lightsOff ? '#000000' : glowColor}
        emissiveIntensity={lightsOff ? 0 : 0.35 + lightFactor * 1.1}
        roughness={1.0}
        metalness={0.0}
        envMapIntensity={0}
      />
    </mesh>
  </group>
);

interface TriadProps {
  config: TheaterConfiguration;
  lightFactor: number;
  screenBounceUniforms?: ScreenBounceUniforms;
}

const TriadRealisticSpeakers: React.FC<{
  speakers: TriadSpeakerPoint[];
  mats: {
    speakerCabMat: THREE.Material;
    speakerBezelMat: THREE.Material;
    speakerGrilleMat: THREE.Material;
    speakerConeMat: THREE.Material;
    speakerHornMat: THREE.Material;
  };
}> = ({ speakers, mats }) => (
  <>
    {speakers
      .filter((s) => s.visible)
      .map((sp) => {
        const isOverhead = sp.role === 'top_l' || sp.role === 'top_r';
        return (
          <group key={`triad-spk-${sp.id}`} position={sp.position} rotation={[0, sp.yaw, 0]}>
            <group rotation={[sp.pitch, 0, 0]}>
              {isOverhead ? (
                <>
                  <mesh position={[-0.28, 0, -0.24]} material={mats.speakerBezelMat}>
                    <boxGeometry args={[0.045, 0.045, 0.36]} />
                  </mesh>
                  <mesh position={[0.28, 0, -0.24]} material={mats.speakerBezelMat}>
                    <boxGeometry args={[0.045, 0.045, 0.36]} />
                  </mesh>
                  <mesh material={mats.speakerCabMat}>
                    <boxGeometry args={[0.96, 0.64, 0.3]} />
                  </mesh>
                  <mesh position={[0, 0, 0.155]} material={mats.speakerBezelMat}>
                    <boxGeometry args={[0.92, 0.6, 0.025]} />
                  </mesh>
                  <mesh position={[0, 0, 0.165]} material={mats.speakerGrilleMat}>
                    <boxGeometry args={[0.82, 0.5, 0.02]} />
                  </mesh>
                  <mesh position={[-0.2, 0, 0.178]} rotation={[Math.PI / 2, 0, 0]} material={mats.speakerConeMat}>
                    <cylinderGeometry args={[0.18, 0.13, 0.026, 20]} />
                  </mesh>
                  <mesh position={[-0.2, 0, 0.194]} rotation={[Math.PI / 2, 0, 0]} material={mats.speakerHornMat}>
                    <cylinderGeometry args={[0.058, 0.058, 0.016, 14]} />
                  </mesh>
                  <mesh position={[0.21, 0, 0.182]} material={mats.speakerHornMat}>
                    <boxGeometry args={[0.27, 0.23, 0.022]} />
                  </mesh>
                  <mesh position={[0.21, 0, 0.194]} material={mats.speakerGrilleMat}>
                    <boxGeometry args={[0.18, 0.13, 0.012]} />
                  </mesh>
                </>
              ) : (
                <>
                  <mesh position={[0, 0, -0.3]} material={mats.speakerBezelMat}>
                    <boxGeometry args={[0.24, 0.58, 0.16]} />
                  </mesh>
                  <mesh position={[0, 0.27, -0.18]} material={mats.speakerBezelMat}>
                    <boxGeometry args={[0.28, 0.05, 0.28]} />
                  </mesh>
                  <mesh position={[0, -0.27, -0.18]} material={mats.speakerBezelMat}>
                    <boxGeometry args={[0.28, 0.05, 0.28]} />
                  </mesh>
                  <mesh material={mats.speakerCabMat} castShadow>
                    <boxGeometry args={[0.72, 1.06, 0.46]} />
                  </mesh>
                  <mesh position={[0, 0, 0.232]} material={mats.speakerBezelMat}>
                    <boxGeometry args={[0.68, 1.02, 0.032]} />
                  </mesh>
                  <mesh position={[0, 0, 0.246]} material={mats.speakerGrilleMat}>
                    <boxGeometry args={[0.58, 0.92, 0.02]} />
                  </mesh>
                  <mesh position={[0, 0.25, 0.258]} material={mats.speakerHornMat}>
                    <boxGeometry args={[0.42, 0.28, 0.024]} />
                  </mesh>
                  <mesh position={[0, 0.25, 0.27]} material={mats.speakerGrilleMat}>
                    <boxGeometry args={[0.3, 0.17, 0.014]} />
                  </mesh>
                  <mesh position={[0, -0.16, 0.256]} rotation={[Math.PI / 2, 0, 0]} material={mats.speakerHornMat}>
                    <cylinderGeometry args={[0.24, 0.22, 0.018, 24]} />
                  </mesh>
                  <mesh position={[0, -0.16, 0.264]} rotation={[Math.PI / 2, 0, 0]} material={mats.speakerConeMat}>
                    <cylinderGeometry args={[0.2, 0.12, 0.022, 24]} />
                  </mesh>
                  <mesh position={[0, -0.16, 0.276]} rotation={[Math.PI / 2, 0, 0]} material={mats.speakerGrilleMat}>
                    <cylinderGeometry args={[0.072, 0.072, 0.016, 16]} />
                  </mesh>
                  <mesh position={[-0.18, -0.39, 0.258]} material={mats.speakerBezelMat}>
                    <boxGeometry args={[0.12, 0.048, 0.018]} />
                  </mesh>
                  <mesh position={[0.18, -0.39, 0.258]} material={mats.speakerBezelMat}>
                    <boxGeometry args={[0.12, 0.048, 0.018]} />
                  </mesh>
                </>
              )}
            </group>
          </group>
        );
      })}
  </>
);

const EntrancePortalAlcove: React.FC<{
  position: [number, number, number];
  rotationY: number;
  signTex: THREE.CanvasTexture;
  darkMat: THREE.Material;
  trimMat: THREE.Material;
  accentHex: string;
  lightsOff: boolean;
}> = ({ position, rotationY, signTex, darkMat, trimMat, accentHex, lightsOff }) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <mesh position={[0, 1.35, -0.05]} material={darkMat}>
      <boxGeometry args={[2.1, 2.7, 0.2]} />
    </mesh>
    <mesh position={[-1.12, 1.35, 0.04]} material={trimMat}>
      <boxGeometry args={[0.16, 2.8, 0.22]} />
    </mesh>
    <mesh position={[1.12, 1.35, 0.04]} material={trimMat}>
      <boxGeometry args={[0.16, 2.8, 0.22]} />
    </mesh>
    <mesh position={[0, 2.78, 0.05]} material={trimMat}>
      <boxGeometry args={[2.4, 0.18, 0.24]} />
    </mesh>
    <mesh position={[0, 1.25, 0.06]} material={darkMat}>
      <boxGeometry args={[0.04, 2.5, 0.04]} />
    </mesh>
    <mesh position={[0, 3.12, 0.08]}>
      <boxGeometry args={[1.55, 0.38, 0.08]} />
      <meshBasicMaterial
        map={signTex}
        color={lightsOff ? '#757068' : '#ffffff'}
      />
    </mesh>
    <mesh position={[0, 0.03, 0.18]}>
      <boxGeometry args={[2.1, 0.04, 0.16]} />
      <meshStandardMaterial
        color={accentHex}
        emissive={accentHex}
        emissiveIntensity={lightsOff ? 0.18 : 0.65}
        roughness={1.0}
        metalness={0.0}
        envMapIntensity={0}
      />
    </mesh>
  </group>
);

export const MultiplexTriadWalls: React.FC<TriadProps> = ({
  config,
  lightFactor,
  screenBounceUniforms,
}) => {
  const { auditoriumWidth: W, auditoriumLength: L, auditoriumHeight: H, sideLightStyle } = config;
  const halfW = W / 2;
  const wallInnerX = halfW - 0.2;
  const backZ = L / 2;
  const screenZ = config.screenPosition[2];
  const screenHalfW = config.screenWidth / 2;
  const sideWingW = Math.max(0.25, wallInnerX - screenHalfW);
  const topTierY = getTriadTopTierY(config);
  const boothY = Math.min(H - 1.4, topTierY + 3.25);
  const boothWinW = Math.min(5.2, W * 0.42);
  const boothWinH = Math.min(1.48, H * 0.24);
  const winBot = Math.max(0.3, boothY - boothWinH / 2);
  const rearInnerZ = backZ - 0.3;

  const isAmber = sideLightStyle === 'amber_atrium_ribs';
  const isAzure = sideLightStyle === 'azure_prism_facets';
  const isEmerald = sideLightStyle === 'emerald_loft_louvers';

  const speakers = useMemo(() => getTriadSpeakerLayout(config), [config]);
  const crossInfo = useMemo(() => getTriadCrossAisleInfo(config), [config]);

  // Procedural matte textures
  const oakTex = useMemo(
    () => (isAmber ? createMatteWoodTex('#6b442a', 'rgba(22,13,7,0.68)', 7) : null),
    [isAmber],
  );
  const ashTex = useMemo(
    () => (isEmerald ? createMatteWoodTex('#7c6e5c', 'rgba(20,26,22,0.58)', 9) : null),
    [isEmerald],
  );

  // Velvety soft indirect linear gradient washes (no harsh bare neon tubes!)
  const amberWashLR = useMemo(
    () => (isAmber ? createSoftGlowGradTex('rgba(255,212,140,0.82)', 'rgba(224,148,58,0.28)', 'lr') : null),
    [isAmber],
  );
  const amberWashRL = useMemo(
    () => (isAmber ? createSoftGlowGradTex('rgba(255,212,140,0.82)', 'rgba(224,148,58,0.28)', 'rl') : null),
    [isAmber],
  );
  const azureWashLR = useMemo(
    () => (isAzure ? createSoftGlowGradTex('rgba(195,235,255,0.78)', 'rgba(82,175,235,0.26)', 'lr') : null),
    [isAzure],
  );
  const azureWashRL = useMemo(
    () => (isAzure ? createSoftGlowGradTex('rgba(195,235,255,0.78)', 'rgba(82,175,235,0.26)', 'rl') : null),
    [isAzure],
  );
  const emeraldWashTB = useMemo(
    () => (isEmerald ? createSoftGlowGradTex('rgba(255,238,204,0.76)', 'rgba(138,214,168,0.24)', 'tb') : null),
    [isEmerald],
  );

  const signTex = useMemo(
    () =>
      isAmber
        ? createEntranceSignTex('#ffdca3', '#1c1510', 'ENTRANCE')
        : isAzure
          ? createEntranceSignTex('#d2f0ff', '#0f1b2c', 'ENTRANCE')
          : createEntranceSignTex('#d8f2e1', '#101f18', 'ENTRANCE'),
    [isAmber, isAzure],
  );

  // Zero-shine pure matte materials across all three halls
  const mats = useMemo(() => {
    const mk = (color: string, map?: THREE.Texture | null) =>
      applyScreenBounceToMaterial(
        new THREE.MeshStandardMaterial({
          color,
          ...(map ? { map } : {}),
          roughness: 1.0,
          metalness: 0.0,
          envMapIntensity: 0,
        }),
        screenBounceUniforms,
      );
    const speakerCabMat = new THREE.MeshStandardMaterial({ color: '#1d212b', roughness: 1.0, metalness: 0.0, envMapIntensity: 0 });
    const speakerBezelMat = new THREE.MeshStandardMaterial({ color: '#303644', roughness: 1.0, metalness: 0.0, envMapIntensity: 0 });
    const speakerGrilleMat = new THREE.MeshStandardMaterial({ color: '#13161c', roughness: 1.0, metalness: 0.0, envMapIntensity: 0 });
    const speakerConeMat = new THREE.MeshStandardMaterial({ color: '#2c323d', roughness: 1.0, metalness: 0.0, envMapIntensity: 0 });
    const speakerHornMat = new THREE.MeshStandardMaterial({ color: '#454d5d', roughness: 1.0, metalness: 0.0, envMapIntensity: 0 });

    return {
      darkObsidianMat: mk('#0c0e13'),
      amberBackMat: mk('#221d19'),
      amberPierMat: mk('#2c2520'),
      amberOakMat: mk('#e2cfba', oakTex),
      azureBackMat: mk('#141f31'),
      azurePanelA: mk('#1e3352'),
      azurePanelB: mk('#243c5e'),
      azureTrimMat: mk('#19273d'),
      emeraldBackMat: mk('#173128'),
      emeraldLouverMat: mk('#214a3b'),
      emeraldAshMat: mk('#d6cdc0', ashTex),
      speakerCabMat,
      speakerBezelMat,
      speakerGrilleMat,
      speakerConeMat,
      speakerHornMat,
    };
  }, [oakTex, ashTex, screenBounceUniforms]);

  useEffect(() => {
    return () => {
      oakTex?.dispose();
      ashTex?.dispose();
      amberWashLR?.dispose();
      amberWashRL?.dispose();
      azureWashLR?.dispose();
      azureWashRL?.dispose();
      emeraldWashTB?.dispose();
      signTex.dispose();
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [oakTex, ashTex, amberWashLR, amberWashRL, azureWashLR, azureWashRL, emeraldWashTB, signTex, mats]);

  // All decorative lights strictly OFF when show starts
  const lightsOff = lightFactor < 0.04;
  // Soft, refined architectural cove glow (tone-mapped, never garish neon!)
  const coveIntensity = lightsOff ? 0 : 0.22 + lightFactor * 0.88;
  const washOpacity = lightsOff ? 0 : lightFactor * 0.42;

  // Screen 1: Amber Atrium vertical oak bays (skip dual lateral N/O entrances)
  const amberBayZs = useMemo(() => {
    if (!isAmber) return [];
    const arr: number[] = [];
    for (let z = -17.6; z <= 19.6; z += 4.1) {
      if (crossInfo && Math.abs(z - crossInfo.z) < 2.2) continue;
      arr.push(Number(z.toFixed(2)));
    }
    return arr;
  }, [isAmber, crossInfo]);

  // Screen 2: Azure Prism calm tall architectural bays (skip front-left entrance portal)
  const azureBayZs = useMemo(() => {
    if (!isAzure) return [];
    const arr: number[] = [];
    for (let z = -17.8; z <= 19.6; z += 4.65) {
      arr.push(Number(z.toFixed(2)));
    }
    return arr;
  }, [isAzure]);

  return (
    <group name={`triad-walls-${config.theaterId}`}>
      {/* Clean zero-shine matte proscenium masking framing the wide 2.39:1 Scope screen */}
      {([-1, 1] as const).map((side) => (
        <mesh
          key={`triad-wing-${side}`}
          position={[side * (screenHalfW + sideWingW * 0.5), H * 0.5, screenZ - 0.08]}
          material={mats.darkObsidianMat}
        >
          <boxGeometry args={[sideWingW + 0.14, H, 0.44]} />
        </mesh>
      ))}
      <mesh
        position={[0, (config.screenPosition[1] - config.screenHeight * 0.5) * 0.5, screenZ - 0.1]}
        material={mats.darkObsidianMat}
      >
        <boxGeometry args={[W - 0.2, Math.max(0.3, config.screenPosition[1] - config.screenHeight * 0.5), 0.42]} />
      </mesh>
      <mesh
        position={[0, (config.screenPosition[1] + config.screenHeight * 0.5 + H) * 0.5, screenZ - 0.1]}
        material={mats.darkObsidianMat}
      >
        <boxGeometry args={[W - 0.2, Math.max(0.25, H - (config.screenPosition[1] + config.screenHeight * 0.5)), 0.42]} />
      </mesh>

      {/* ================================================================= */}
      {/* SCREEN 1: AMBER ATRIUM 702 — Warm Espresso-Oak Bays & Soft       */}
      {/* Indirect Champagne-Amber Shadow-Gap Washes                       */}
      {/* ================================================================= */}
      {isAmber &&
        ([-1, 1] as const).map((side) => {
          const inward = -side;
          return (
            <group key={`amber-side-${side}`}>
              {/* Warm matte espresso-charcoal backing wall */}
              <mesh position={[side * (wallInnerX + 0.05), H * 0.5, 0]} material={mats.amberBackMat}>
                <boxGeometry args={[0.14, H, L - 0.2]} />
              </mesh>

              {/* Evenly spaced warm espresso-oak timber bays with soft recessed indirect glow */}
              {amberBayZs.map((bz, idx) => {
                const depth = 0.26;
                const ribH = H - 1.3;
                const centerY = ribH * 0.5 + 0.55;
                const panelX = side * (wallInnerX - depth * 0.5);
                const washX = side * (wallInnerX - 0.035);
                return (
                  <group key={`amber-bay-${side}-${idx}`}>
                    {/* Sculpted espresso-oak slatted timber panel */}
                    <mesh position={[panelX, centerY, bz]} material={mats.amberOakMat} castShadow receiveShadow>
                      <boxGeometry args={[depth, ribH, 2.3]} />
                    </mesh>
                    {/* Soft champagne-amber indirect cove light tucked cleanly behind back edge */}
                    <mesh position={[side * (wallInnerX - 0.09), centerY, bz - 1.19]}>
                      <boxGeometry args={[0.04, ribH - 0.25, 0.05]} />
                      <meshStandardMaterial
                        color={lightsOff ? '#1b1714' : '#ffecd2'}
                        emissive={lightsOff ? '#000000' : '#f2ae4c'}
                        emissiveIntensity={coveIntensity}
                        roughness={1.0}
                        metalness={0.0}
                        envMapIntensity={0}
                      />
                    </mesh>
                    {/* Velvety soft amber gradient spilling peacefully onto the matte backing wall */}
                    {!lightsOff && amberWashLR && amberWashRL && (
                      <mesh
                        position={[washX + inward * 0.01, centerY, bz - 1.85]}
                        rotation={[0, side === -1 ? Math.PI / 2 : -Math.PI / 2, 0]}
                      >
                        <planeGeometry args={[1.38, ribH - 0.1]} />
                        <meshBasicMaterial
                          map={side === -1 ? amberWashLR : amberWashRL}
                          transparent
                          opacity={washOpacity}
                          blending={THREE.AdditiveBlending}
                          depthWrite={false}
                          side={THREE.DoubleSide}
                        />
                      </mesh>
                    )}
                  </group>
                );
              })}

              {/* Slim warm-amber side-wall wainscot glow strip gently following stadium rake */}
              <mesh
                position={[side * (wallInnerX - 0.14), 0.72 + topTierY * 0.42, 0.4]}
                rotation={[Math.atan2(topTierY * 0.84, L - 2.6) * -1, 0, 0]}
              >
                <boxGeometry args={[0.032, 0.036, L - 2.6]} />
                <meshStandardMaterial
                  color={lightsOff ? '#1b1714' : '#ffe8c8'}
                  emissive={lightsOff ? '#000000' : '#f0a846'}
                  emissiveIntensity={coveIntensity * 0.75}
                  roughness={1.0}
                  metalness={0.0}
                  envMapIntensity={0}
                />
              </mesh>

              {/* UNIQUE DUAL LATERAL CROSS-AISLE ENTRANCE PORTALS (Left & Right at N/O walkway) */}
              {crossInfo && (
                <EntrancePortalAlcove
                  position={[side * (wallInnerX - 0.06), crossInfo.y, crossInfo.z]}
                  rotationY={side === -1 ? Math.PI / 2 : -Math.PI / 2}
                  signTex={signTex}
                  darkMat={mats.darkObsidianMat}
                  trimMat={mats.amberPierMat}
                  accentHex="#f2ae4c"
                  lightsOff={lightsOff}
                />
              )}

              {/* Warm architectural wall-wash lights with true cinema reach (OFF during show) */}
              {!lightsOff &&
                [-14, -4.5, 5, 14.5].map((lz, li) => (
                  <pointLight
                    key={`amber-wash-${side}-${li}`}
                    position={[side * (wallInnerX - 2.4), 6.2 + li * 1.1, lz]}
                    color="#ffd496"
                    intensity={lightFactor * 8.5}
                    distance={22}
                    decay={1.45}
                  />
                ))}
            </group>
          );
        })}

      {/* ================================================================= */}
      {/* SCREEN 2: AZURE PRISM 702 (Infinity Vision Passive 3D)           */}
      {/* Minimalist Matte Midnight-Sapphire Bays + Calm Soft Sky-Ivory    */}
      {/* Vertical Shadow-Gap Halos (zero noisy neon chevrons!)            */}
      {/* ================================================================= */}
      {isAzure &&
        ([-1, 1] as const).map((side) => {
          const inward = -side;
          return (
            <group key={`azure-side-${side}`}>
              {/* Deep matte midnight-sapphire backing wall */}
              <mesh position={[side * (wallInnerX + 0.05), H * 0.5, 0]} material={mats.azureBackMat}>
                <boxGeometry args={[0.14, H, L - 0.2]} />
              </mesh>

              {azureBayZs.map((bz, bi) => {
                // Skip front-left doorway bay so entrance portal sits cleanly recessed
                if (side === -1 && Math.abs(bz - -15.6) < 2.2) return null;
                const depth = 0.22;
                const botY = 0.8 + (bi / Math.max(1, azureBayZs.length - 1)) * (topTierY * 0.42);
                const topY = H - 0.9;
                const panelH = topY - botY;
                const midY = (botY + topY) * 0.5;
                const x = side * (wallInnerX - depth * 0.5);
                const washX = side * (wallInnerX - 0.035);
                return (
                  <group key={`azure-bay-${side}-${bi}`}>
                    {/* Calm, crisp matte sapphire-slate architectural acoustic panel */}
                    <mesh
                      position={[x, midY, bz]}
                      material={bi % 2 === 0 ? mats.azurePanelA : mats.azurePanelB}
                      receiveShadow
                    >
                      <boxGeometry args={[depth, panelH, 3.25]} />
                    </mesh>
                    {/* Subtle indirect ice-ivory cove tucked cleanly in shadow gap */}
                    <mesh position={[side * (wallInnerX - 0.075), midY, bz - 1.66]}>
                      <boxGeometry args={[0.038, panelH - 0.25, 0.048]} />
                      <meshStandardMaterial
                        color={lightsOff ? '#131922' : '#eef8ff'}
                        emissive={lightsOff ? '#000000' : '#7dd3fc'}
                        emissiveIntensity={coveIntensity * 0.9}
                        roughness={1.0}
                        metalness={0.0}
                        envMapIntensity={0}
                      />
                    </mesh>
                    {/* Smooth soft sky-white halo washing across the recessed seam */}
                    {!lightsOff && azureWashLR && azureWashRL && (
                      <mesh
                        position={[washX + inward * 0.01, midY, bz - 2.34]}
                        rotation={[0, side === -1 ? Math.PI / 2 : -Math.PI / 2, 0]}
                      >
                        <planeGeometry args={[1.38, panelH - 0.1]} />
                        <meshBasicMaterial
                          map={side === -1 ? azureWashLR : azureWashRL}
                          transparent
                          opacity={washOpacity * 0.95}
                          blending={THREE.AdditiveBlending}
                          depthWrite={false}
                          side={THREE.DoubleSide}
                        />
                      </mesh>
                    )}
                  </group>
                );
              })}

              {/* Soft balanced ivory-sky wall-wash lights illuminating matte sapphire walls (OFF during show) */}
              {!lightsOff &&
                [-14, -4.5, 5, 14.5].map((lz, li) => (
                  <pointLight
                    key={`azure-wash-${side}-${li}`}
                    position={[side * (wallInnerX - 2.5), 6.2 + li * 1.1, lz]}
                    color="#d8eeff"
                    intensity={lightFactor * 8.2}
                    distance={22}
                    decay={1.45}
                  />
                ))}
            </group>
          );
        })}

      {/* UNIQUE Front-Left ENTRANCE Portal for Azure Prism 702 */}
      {isAzure && (
        <EntrancePortalAlcove
          position={[-wallInnerX + 0.06, 0, -15.6]}
          rotationY={Math.PI / 2}
          signTex={signTex}
          darkMat={mats.darkObsidianMat}
          trimMat={mats.azureTrimMat}
          accentHex="#7dd3fc"
          lightsOff={lightsOff}
        />
      )}

      {/* ================================================================= */}
      {/* SCREEN 3: EMERALD LOFT 296 — Serene Horizontal Smoked-Ash &      */}
      {/* Deep Emerald Louvers w/ Soft Concealed Warm-Ivory Under-Glows    */}
      {/* ================================================================= */}
      {isEmerald &&
        ([-1, 1] as const).map((side) => {
          const inward = -side;
          const bands = [
            { y0: 2.3, y1: 3.1, mat: mats.emeraldLouverMat, depth: 0.22, hasGlow: false },
            { y0: 4.15, y1: 5.15, mat: mats.emeraldAshMat, depth: 0.28, hasGlow: true },
            { y0: 6.2, y1: 7.2, mat: mats.emeraldLouverMat, depth: 0.22, hasGlow: false },
            { y0: 8.2, y1: 9.15, mat: mats.emeraldAshMat, depth: 0.28, hasGlow: true },
          ];
          return (
            <group key={`emerald-side-${side}`}>
              <mesh position={[side * (wallInnerX + 0.05), H * 0.5, 0]} material={mats.emeraldBackMat}>
                <boxGeometry args={[0.14, H, L - 0.2]} />
              </mesh>
              {bands.map((band, bi) => {
                const startZ = -11.9;
                const endZ = backZ - 0.45;
                const midZ = (startZ + endZ) * 0.5;
                const len = endZ - startZ;
                const tilt = Math.atan2(band.y1 - band.y0, len);
                const fullLen = Math.hypot(len, band.y1 - band.y0);
                const midY = (band.y0 + band.y1) * 0.5;
                return (
                  <group key={`em-band-${side}-${bi}`} position={[side * (wallInnerX - band.depth * 0.5), midY, midZ]} rotation={[-tilt, 0, 0]}>
                    <mesh material={band.mat} castShadow receiveShadow>
                      <boxGeometry args={[band.depth, 0.72, fullLen]} />
                    </mesh>
                    {/* Soft concealed warm-ivory indirect wash tucked UNDER only the smoked-ash bands */}
                    {band.hasGlow && (
                      <mesh position={[inward * 0.04, -0.37, 0]}>
                        <boxGeometry args={[0.04, 0.028, fullLen - 0.8]} />
                        <meshStandardMaterial
                          color={lightsOff ? '#171c19' : '#fff5df'}
                          emissive={lightsOff ? '#000000' : '#ebd9b2'}
                          emissiveIntensity={coveIntensity * 0.85}
                          roughness={1.0}
                          metalness={0.0}
                          envMapIntensity={0}
                        />
                      </mesh>
                    )}
                    {band.hasGlow && !lightsOff && emeraldWashTB && (
                      <mesh
                        position={[side * (band.depth * 0.5 - 0.04), -0.92, 0]}
                        rotation={[0, side === -1 ? Math.PI / 2 : -Math.PI / 2, 0]}
                      >
                        <planeGeometry args={[fullLen - 0.6, 1.15]} />
                        <meshBasicMaterial
                          map={emeraldWashTB}
                          transparent
                          opacity={washOpacity * 0.9}
                          blending={THREE.AdditiveBlending}
                          depthWrite={false}
                          side={THREE.DoubleSide}
                        />
                      </mesh>
                    )}
                  </group>
                );
              })}

              {/* Soft warm-ivory architectural wall-wash lights illuminating emerald & ash (OFF during show) */}
              {!lightsOff &&
                [-6.5, 1.5, 8.5].map((lz, li) => (
                  <pointLight
                    key={`emerald-wash-${side}-${li}`}
                    position={[side * (wallInnerX - 2.2), 5.0 + li * 0.9, lz]}
                    color="#f2e8d2"
                    intensity={lightFactor * 6.8}
                    distance={18}
                    decay={1.45}
                  />
                ))}
            </group>
          );
        })}

      {/* UNIQUE Front-Left Corner ENTRANCE Alcove + Sloped Acoustic Parapet for Emerald Loft 296 */}
      {isEmerald && (
        <group>
          <EntrancePortalAlcove
            position={[-wallInnerX + 0.06, 0, -9.2]}
            rotationY={Math.PI / 2}
            signTex={signTex}
            darkMat={mats.darkObsidianMat}
            trimMat={mats.emeraldLouverMat}
            accentHex="#c8ebd4"
            lightsOff={lightsOff}
          />
          <mesh position={[-wallInnerX + 1.15, 0.6, -7.2]} material={mats.darkObsidianMat}>
            <boxGeometry args={[0.16, 1.2, 3.6]} />
          </mesh>
        </group>
      )}

      {/* Clean, Subtle Split Horizontal Rear Wall Light Line Below Booth Window (OFF during show) */}
      {([-1, 1] as const).map((side) => {
        const segW = Math.max(1.2, wallInnerX - (boothWinW * 0.5 + 0.25));
        const cx = side * (boothWinW * 0.5 + 0.25 + segW * 0.5);
        const lineColor = isAmber ? '#f2ae4c' : isAzure ? '#8fd8ff' : '#ebd9b2';
        return (
          <mesh key={`triad-rear-line-${side}`} position={[cx, winBot - 0.1, rearInnerZ - 0.03]}>
            <boxGeometry args={[segW, 0.036, 0.028]} />
            <meshStandardMaterial
              color={lightsOff ? '#18181a' : '#fff7e8'}
              emissive={lightsOff ? '#000000' : lineColor}
              emissiveIntensity={coveIntensity * 0.9}
              roughness={1.0}
              metalness={0.0}
              envMapIntensity={0}
            />
          </mesh>
        );
      })}

      {/* Prominent Realistic Matte Dolby 7.1 Surround & Overhead Ceiling Speakers */}
      <TriadRealisticSpeakers speakers={speakers} mats={mats} />
    </group>
  );
};

export const MultiplexTriadCeiling: React.FC<TriadProps> = ({
  config,
  lightFactor,
  screenBounceUniforms,
}) => {
  const { auditoriumWidth: W, auditoriumLength: L, auditoriumHeight: H, sideLightStyle } = config;
  const isAmber = sideLightStyle === 'amber_atrium_ribs';
  const isAzure = sideLightStyle === 'azure_prism_facets';
  const isEmerald = sideLightStyle === 'emerald_loft_louvers';
  const lightsOff = lightFactor < 0.04;
  const coveIntensity = lightsOff ? 0 : 0.24 + lightFactor * 0.85;

  const mats = useMemo(() => {
    const mk = (c: string) =>
      applyScreenBounceToMaterial(
        new THREE.MeshStandardMaterial({ color: c, roughness: 1.0, metalness: 0.0, envMapIntensity: 0 }),
        screenBounceUniforms,
      );
    return {
      deckMat: mk(isAmber ? '#161311' : isAzure ? '#0f1624' : '#121a16'),
      baffleMat: mk(isAmber ? '#251e19' : isAzure ? '#1a283f' : '#1c3027'),
      accentMat: mk(isAmber ? '#402c1e' : isAzure ? '#233652' : '#4a4136'),
      trimMat: mk('#1b1d22'),
    };
  }, [isAmber, isAzure, screenBounceUniforms]);

  useEffect(() => {
    return () => {
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [mats]);

  // Transverse ribs / beams / islands adapted to each theater's signature ceiling style
  const ribZs = useMemo(() => {
    const step = isEmerald ? 4.8 : 5.8;
    const arr: number[] = [];
    for (let z = config.screenPosition[2] + 4.4; z <= L / 2 - 2.4; z += step) {
      arr.push(Number(z.toFixed(2)));
    }
    return arr;
  }, [config.screenPosition, L, isEmerald]);

  const downlightZs = useMemo(() => {
    const step = isEmerald ? 5.2 : 6.4;
    const arr: number[] = [];
    for (let z = config.screenPosition[2] + 5.8; z <= L / 2 - 2.8; z += step) {
      arr.push(Number(z.toFixed(2)));
    }
    return arr;
  }, [config.screenPosition, L, isEmerald]);

  const downlightXs = isEmerald ? [-7.2, 0, 7.2] : [-9.2, -3.2, 3.2, 9.2];
  const downlightColor = isAmber ? '#ffdaa0' : isAzure ? '#eef6ff' : '#fff0cf';
  const coveAccent = isAmber ? '#f0ac4a' : isAzure ? '#8ed4ff' : '#e6d7b5';
  const coveBase = isAmber ? '#fff0d6' : isAzure ? '#eef8ff' : '#fff5df';

  return (
    <group name={`triad-ceiling-${config.theaterId}`}>
      {/* Pure zero-shine matte ceiling deck */}
      <mesh position={[0, H - 0.04, 0]} material={mats.deckMat}>
        <boxGeometry args={[W + 0.4, 0.08, L + 0.4]} />
      </mesh>

      {/* Screen 1: Clean Stepped Coffered Timber-Charcoal Beams + Warm Perimeter Cove */}
      {isAmber && (
        <>
          {ribZs.map((rz, i) => (
            <group key={`amber-ceil-${i}`}>
              <mesh position={[0, H - 0.3, rz]} material={mats.baffleMat}>
                <boxGeometry args={[W - 1.2, 0.42, 0.8]} />
              </mesh>
              <mesh position={[0, H - 0.54, rz]} material={mats.accentMat}>
                <boxGeometry args={[W - 1.8, 0.07, 0.88]} />
              </mesh>
            </group>
          ))}
          {/* Just 2 serene continuous warm-amber cornice light coves flanking the hall */}
          {([-1, 1] as const).map((side) => (
            <mesh key={`amber-cornice-${side}`} position={[side * (W * 0.5 - 1.1), H - 0.16, 0]}>
              <boxGeometry args={[0.14, 0.04, L - 2.4]} />
              <meshStandardMaterial
                color={lightsOff ? '#1a1714' : coveBase}
                emissive={lightsOff ? '#000000' : coveAccent}
                emissiveIntensity={coveIntensity}
                roughness={1.0}
                metalness={0.0}
                envMapIntensity={0}
              />
            </mesh>
          ))}
        </>
      )}

      {/* Screen 2: Minimalist Matte Canopy + 2 Clean Continuous Side Cornice Coves (NO chaotic grid!) */}
      {isAzure && (
        <>
          {ribZs.map((rz, i) => (
            <mesh key={`azure-beam-${i}`} position={[0, H - 0.22, rz]} material={mats.baffleMat}>
              <boxGeometry args={[W - 0.8, 0.3, 0.55]} />
            </mesh>
          ))}
          {([-1, 1] as const).map((side) => (
            <mesh key={`azure-cornice-${side}`} position={[side * (W * 0.5 - 1.1), H - 0.16, 0]}>
              <boxGeometry args={[0.14, 0.04, L - 2.4]} />
              <meshStandardMaterial
                color={lightsOff ? '#141a22' : coveBase}
                emissive={lightsOff ? '#000000' : coveAccent}
                emissiveIntensity={coveIntensity * 0.9}
                roughness={1.0}
                metalness={0.0}
                envMapIntensity={0}
              />
            </mesh>
          ))}
        </>
      )}

      {/* Screen 3: Calm Floating Dark-Pine Acoustic Islands (NO harsh white outlines!) */}
      {isEmerald && (
        <>
          {ribZs.map((rz, ri) =>
            ([-6.2, 0, 6.2] as const).map((ix, ci) => (
              <mesh key={`emerald-island-${ri}-${ci}`} position={[ix, H - 0.26, rz]} material={mats.baffleMat}>
                <boxGeometry args={[4.8, 0.2, 3.0]} />
              </mesh>
            )),
          )}
          {([-1, 1] as const).map((side) => (
            <mesh key={`emerald-cornice-${side}`} position={[side * (W * 0.5 - 0.9), H - 0.16, 0]}>
              <boxGeometry args={[0.12, 0.04, L - 2.0]} />
              <meshStandardMaterial
                color={lightsOff ? '#171c19' : coveBase}
                emissive={lightsOff ? '#000000' : coveAccent}
                emissiveIntensity={coveIntensity * 0.85}
                roughness={1.0}
                metalness={0.0}
                envMapIntensity={0}
              />
            </mesh>
          ))}
        </>
      )}

      {/* Simple, elegant recessed ceiling downlight pucks (beautiful warm glow when lights are ON, OFF during show) */}
      {downlightZs.map((dz, ri) =>
        downlightXs.map((dx, ci) => (
          <DownlightPuck
            key={`triad-dl-${ri}-${ci}`}
            position={[dx, H - 0.1, dz]}
            glowColor={downlightColor}
            trimMat={mats.trimMat}
            lightFactor={lightFactor}
            lightsOff={lightsOff}
          />
        )),
      )}
    </group>
  );
};

interface TriadAudioProps {
  config: TheaterConfiguration;
  audioSettings: AudioSettings;
  showState: ShowState;
  isPaused: boolean;
}

/**
 * Spatial THREE.PositionalAudio Dolby 7.1 rig for Amber Atrium 702, Azure Prism 702
 * (Infinity Vision Passive 3D), and Emerald Loft 296.
 */
export const MultiplexTriadPositionalAudioRig: React.FC<TriadAudioProps> = ({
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

  const layout = useMemo(() => getTriadSpeakerLayout(config), [config]);
  const rigGroupRef = useRef<THREE.Group | null>(null);
  const listenerRef = useRef<THREE.AudioListener | null>(null);
  const emittersRef = useRef<{ role: TriadSpeakerPoint['role']; gain: GainNode; audio: THREE.PositionalAudio }[]>([]);

  useEffect(() => {
    const ctx = cinemaAudioEngine.getRawContext();
    const feeds = cinemaAudioEngine.getBeachSpeakerFeeds();
    if (!engineRunning || !ctx || !feeds.left || !feeds.right) return;
    const leftFeed: AudioNode = feeds.left;
    const rightFeed: AudioNode = feeds.right;

    THREE.AudioContext.setContext(ctx);

    let listener = listenerRef.current;
    if (!listener || listener.context !== ctx) {
      if (listener) camera.remove(listener);
      listener = new THREE.AudioListener();
      listenerRef.current = listener;
      camera.add(listener);
    }

    const group = new THREE.Group();
    group.name = 'multiplex-triad-positional-audio-rig';
    scene.add(group);
    rigGroupRef.current = group;

    const extraNodes: AudioNode[] = [];
    const created: { role: TriadSpeakerPoint['role']; gain: GainNode; audio: THREE.PositionalAudio }[] = [];

    const centerMix = ctx.createGain();
    centerMix.gain.value = 0.5;
    leftFeed.connect(centerMix);
    rightFeed.connect(centerMix);
    extraNodes.push(centerMix);

    const makeChannelBranch = (source: AudioNode, delaySec: number, lpHz: number): AudioNode => {
      const delay = ctx.createDelay(0.1);
      delay.delayTime.value = delaySec;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = lpHz;
      source.connect(delay);
      delay.connect(lp);
      extraNodes.push(delay, lp);
      return lp;
    };

    const sideLBranch = makeChannelBranch(leftFeed, 0.014, 11500);
    const sideRBranch = makeChannelBranch(rightFeed, 0.014, 11500);
    const rearLBranch = makeChannelBranch(leftFeed, 0.024, 9200);
    const rearRBranch = makeChannelBranch(rightFeed, 0.024, 9200);
    const topLBranch = makeChannelBranch(leftFeed, 0.01, 10200);
    const topRBranch = makeChannelBranch(rightFeed, 0.01, 10200);

    layout.forEach((sp) => {
      const audio = new THREE.PositionalAudio(listener!);
      audio.setRefDistance(sp.role.startsWith('lcr') ? 9.5 : 6.2);
      audio.setRolloffFactor(0.95);
      audio.setDistanceModel('inverse');
      audio.setMaxDistance(68);
      audio.setDirectionalCone(175, 250, 0.42);
      audio.position.set(...sp.position);
      audio.rotation.set(0, sp.yaw, 0);

      const gain = ctx.createGain();
      gain.gain.value = 0.0;
      let srcFeed: AudioNode = centerMix;
      if (sp.role === 'lcr_l') srcFeed = leftFeed;
      else if (sp.role === 'lcr_r') srcFeed = rightFeed;
      else if (sp.role === 'lcr_c') srcFeed = centerMix;
      else if (sp.role === 'side_l') srcFeed = sideLBranch;
      else if (sp.role === 'side_r') srcFeed = sideRBranch;
      else if (sp.role === 'rear_l') srcFeed = rearLBranch;
      else if (sp.role === 'rear_r') srcFeed = rearRBranch;
      else if (sp.role === 'top_l') srcFeed = topLBranch;
      else if (sp.role === 'top_r') srcFeed = topRBranch;

      srcFeed.connect(gain);
      audio.setNodeSource(gain);
      group.add(audio);
      created.push({ role: sp.role, gain, audio });
    });

    emittersRef.current = created;
    cinemaAudioEngine.setBeachPositionalActive(true);

    return () => {
      cinemaAudioEngine.setBeachPositionalActive(false);
      created.forEach(({ audio, gain }) => {
        try {
          if (audio.isPlaying) audio.stop();
          audio.disconnect();
        } catch {
          /* ignore */
        }
        try {
          gain.disconnect();
        } catch {
          /* ignore */
        }
        group.remove(audio);
      });
      extraNodes.forEach((n) => {
        try {
          n.disconnect();
        } catch {
          /* ignore */
        }
      });
      emittersRef.current = [];
      scene.remove(group);
      rigGroupRef.current = null;
    };
  }, [engineRunning, camera, scene, layout]);

  useEffect(() => {
    const ctx = cinemaAudioEngine.getRawContext();
    if (!ctx) return;
    const active = showState === 'SHOW_PLAYING' && !isPaused && !audioSettings.muted;
    const base = active ? audioSettings.masterVolume : 0;
    const now = ctx.currentTime;

    emittersRef.current.forEach(({ role, gain }) => {
      let w = 0.14;
      if (role === 'lcr_c') w = 0.2;
      else if (role === 'lcr_l' || role === 'lcr_r') w = 0.24;
      else if (role === 'side_l' || role === 'side_r') w = 0.12;
      else if (role === 'rear_l' || role === 'rear_r') w = 0.1;
      else if (role === 'top_l' || role === 'top_r') w = 0.1;
      gain.gain.setTargetAtTime(base * w, now, 0.08);
    });
  }, [audioSettings.masterVolume, audioSettings.muted, showState, isPaused, engineRunning]);

  return null;
};

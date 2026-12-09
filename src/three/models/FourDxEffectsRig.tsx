import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { TheaterConfiguration } from '../../types/cinema';
import { FourDxLiveTelemetry } from './fourDxTelemetry';

interface FourDxEffectsRigProps {
  config: TheaterConfiguration;
  enabled: boolean;
  isPlaying: boolean;
  intensity: number; // 0..1
  atmosphericLightEnabled: boolean;
  fourDxFlashRef?: React.MutableRefObject<{ level: number; color: string }>;
  fourDxTelemetryRef?: React.MutableRefObject<FourDxLiveTelemetry>;
}

export const FourDxEffectsRig: React.FC<FourDxEffectsRigProps> = ({
  config,
  enabled,
  isPlaying,
  intensity,
  atmosphericLightEnabled,
  fourDxFlashRef,
  fourDxTelemetryRef,
}) => {
  const strobeLightRef = useRef<THREE.PointLight>(null);
  const strobeBarMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const turbineRefs = useRef<(THREE.Group | null)[]>([]);

  const isExoskeleton4dx = config.sideLightStyle === 'exoskeleton_crimson_matrix_4dx';

  const { W, L, H, firstRowZ, screenZ, screenY, screenW, screenH } = useMemo(
    () => ({
      W: config.auditoriumWidth,
      L: config.auditoriumLength,
      H: config.auditoriumHeight,
      firstRowZ: config.firstRowZ,
      screenZ: config.screenPosition[2],
      screenY: config.screenPosition[1],
      screenW: config.screenWidth,
      screenH: config.screenHeight,
    }),
    [config],
  );

  // Front environmental truss storm-wind axial turbine coordinates matching AuditoriumShell shrouds
  const turbinePositions = useMemo(() => {
    if (!isExoskeleton4dx) return [];
    const topTrussY = screenY + screenH * 0.5 + 1.08;
    const flankX = Math.min(W * 0.44, screenW * 0.5 + 0.92);
    const trussZ = screenZ + 0.52;
    return [
      { x: -W * 0.22, y: topTrussY, z: trussZ, radius: 0.62 },
      { x: W * 0.22, y: topTrussY, z: trussZ, radius: 0.62 },
      { x: -flankX, y: screenY + 1.4, z: trussZ, radius: 0.54 },
      { x: flankX, y: screenY + 1.4, z: trussZ, radius: 0.54 },
    ];
  }, [isExoskeleton4dx, W, screenW, screenH, screenY, screenZ]);

  const bladeMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#20242c',
        roughness: 0.34,
        metalness: 0.78,
      }),
    [],
  );

  const hubMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#b91c1c',
        roughness: 0.3,
        metalness: 0.55,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      bladeMat.dispose();
      hubMat.dispose();
    };
  }, [bladeMat, hubMat]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const active = Boolean(config.supports4dxEffects) && enabled && isPlaying && intensity > 0.02;

    if (!active) {
      if (strobeLightRef.current) {
        strobeLightRef.current.intensity = THREE.MathUtils.damp(
          strobeLightRef.current.intensity,
          0,
          10,
          dt,
        );
      }
      if (strobeBarMatRef.current) {
        strobeBarMatRef.current.opacity = THREE.MathUtils.damp(
          strobeBarMatRef.current.opacity,
          0,
          10,
          dt,
        );
      }
      if (fourDxFlashRef) {
        fourDxFlashRef.current.level = 0;
      }
      return;
    }

    const tel = fourDxTelemetryRef?.current;
    const subBass = tel?.audioActive ? tel.subBass : 0;
    const bass = tel?.audioActive ? tel.bass : 0;
    const bassDrive = THREE.MathUtils.clamp(subBass * 0.7 + bass * 0.3, 0, 1);
    const lightningFlash = tel ? tel.lightningFlash : 0;

    // 1. Live Audio-Bass Driven Exo-Skeleton Truss Turbines (zero particle/bubble emissions)
    if (isExoskeleton4dx && bassDrive > 0.04) {
      const omega = (2.5 + bassDrive * 21.0) * intensity * dt;
      for (let i = 0; i < turbinePositions.length; i++) {
        const rotor = turbineRefs.current[i];
        if (rotor) {
          rotor.rotation.z += i % 2 === 0 ? omega : -omega;
        }
      }
    }

    // 2. Live Video-Synced Strobe Lightning Flash
    const flashLevel = atmosphericLightEnabled
      ? THREE.MathUtils.clamp(lightningFlash * intensity, 0, 1)
      : 0;
    const flashColor = tel?.flashColor || '#e0f2fe';

    if (strobeLightRef.current) {
      strobeLightRef.current.intensity = flashLevel * 24;
      strobeLightRef.current.color.set(flashColor);
    }
    if (strobeBarMatRef.current) {
      strobeBarMatRef.current.opacity = flashLevel * 0.8;
      strobeBarMatRef.current.color.set(flashColor);
    }
    if (fourDxFlashRef) {
      fourDxFlashRef.current.level = flashLevel;
      fourDxFlashRef.current.color = flashColor;
    }
  });

  if (!config.supports4dxEffects) return null;

  return (
    <group>
      {/* Animated Storm-Wind Turbine Rotor Assemblies Mounted Inside Front Environmental Truss Cowlings */}
      {isExoskeleton4dx &&
        turbinePositions.map((tp, idx) => (
          <group key={`exo-turbine-rotor-${idx}`} position={[tp.x, tp.y, tp.z]}>
            <group
              ref={(el) => {
                turbineRefs.current[idx] = el;
              }}
            >
              {/* Crimson Spinner Hub */}
              <mesh rotation={[Math.PI / 2, 0, 0]} material={hubMat}>
                <cylinderGeometry args={[tp.radius * 0.22, tp.radius * 0.28, 0.16, 16]} />
              </mesh>
              {/* 6 Pitched Axial Turbine Blades */}
              {Array.from({ length: 6 }, (_, bi) => {
                const ang = (bi * Math.PI) / 3;
                return (
                  <group key={`blade-${bi}`} rotation={[0, 0, ang]}>
                    <mesh
                      position={[0, tp.radius * 0.56, 0]}
                      rotation={[0, 0.38, 0]}
                      material={bladeMat}
                    >
                      <boxGeometry args={[tp.radius * 0.26, tp.radius * 0.66, 0.025]} />
                    </mesh>
                  </group>
                );
              })}
            </group>
          </group>
        ))}

      {/* Overhead 4DX Action Strobe Flash */}
      <pointLight
        ref={strobeLightRef}
        position={[0, H - 1.4, firstRowZ + 2.5]}
        color="#7dd3fc"
        intensity={0}
        distance={L * 0.9}
        decay={1.8}
      />

      {/* Overhead Front Strobe Rig Emitter */}
      <mesh position={[0, H - 0.6, firstRowZ + 1.4]}>
        <boxGeometry args={[W - 4, 0.08, 0.14]} />
        <meshBasicMaterial ref={strobeBarMatRef} color="#7dd3fc" transparent opacity={0} />
      </mesh>
    </group>
  );
};

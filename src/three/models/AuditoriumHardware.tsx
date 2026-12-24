import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { TheaterConfiguration } from '../../types/cinema';

// ---------------------------------------------------------------------------
// Procedural Canvas Textures (Memoized per theater / hardware mount & disposed)
// ---------------------------------------------------------------------------

function createPressureGaugeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();

  // Outer ticks ring
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(64, 64, 56, 0, Math.PI * 2);
  ctx.stroke();

  // Left red recharge zone
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(64, 64, 40, Math.PI * 0.78, Math.PI * 1.28);
  ctx.stroke();

  // Top green safe pressure zone
  ctx.strokeStyle = '#16a34a';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(64, 64, 40, Math.PI * 1.28, Math.PI * 1.72);
  ctx.stroke();

  // Right red overcharge zone
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(64, 64, 40, Math.PI * 1.72, Math.PI * 2.22);
  ctx.stroke();

  // Needle pointing cleanly into green zone
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(64, 24);
  ctx.stroke();

  ctx.fillStyle = '#b45309';
  ctx.beginPath();
  ctx.arc(64, 64, 7, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createExtinguisherLabelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#991b1b';
  ctx.fillRect(0, 0, 256, 256);

  // Spec placard
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(28, 28, 200, 198);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(28, 28, 200, 40);

  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DRY CHEMICAL ABC', 128, 48);

  // Class icons A / B / C
  [
    { x: 64, ch: 'A', bg: '#16a34a' },
    { x: 128, ch: 'B', bg: '#dc2626' },
    { x: 192, ch: 'C', bg: '#2563eb' },
  ].forEach((b) => {
    ctx.fillStyle = b.bg;
    ctx.fillRect(b.x - 20, 82, 40, 40);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(b.ch, b.x, 103);
  });

  // Operating lines
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('1. PULL PIN   2. AIM LOW', 128, 150);
  ctx.fillText('3. SQUEEZE   4. SWEEP', 128, 174);

  ctx.fillStyle = '#dc2626';
  ctx.fillRect(42, 194, 172, 18);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('INSPECTED · PRESSURE OK', 128, 204);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createProjectionMonitorTexture(variant: 'dcp' | 'audio'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#070c16';
  ctx.fillRect(0, 0, 512, 320);

  // Top Header Bar
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 40);
  ctx.fillStyle = variant === 'dcp' ? '#38bdf8' : '#34d399';
  ctx.fillRect(0, 38, 512, 2);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    variant === 'dcp'
      ? 'IMS-3000 DCP AUTOMATION · DUAL-LASER LINK'
      : 'ATMOS CP950 · 64-CH SPATIAL AUDIO MATRIX',
    16,
    20,
  );

  if (variant === 'dcp') {
    // Timecode box
    ctx.fillStyle = '#0b1424';
    ctx.fillRect(16, 56, 232, 82);
    ctx.strokeStyle = 'rgba(56,189,248,0.4)';
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 56, 232, 82);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('SMPTE TIMECODE · 24.00 FPS', 28, 76);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 30px monospace';
    ctx.fillText('01:14:22:08', 28, 112);

    // Laser Telemetry card
    ctx.fillStyle = '#0b1424';
    ctx.fillRect(264, 56, 232, 82);
    ctx.strokeStyle = 'rgba(52,211,153,0.4)';
    ctx.strokeRect(264, 56, 232, 82);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('RGB LASER OUTPUT · CHILLER', 276, 76);
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 26px monospace';
    ctx.fillText('100%  19.8°C', 276, 112);

    // Timeline scrub & waveform
    ctx.fillStyle = '#0b1424';
    ctx.fillRect(16, 154, 480, 148);
    ctx.strokeStyle = 'rgba(148,163,184,0.22)';
    ctx.strokeRect(16, 154, 480, 148);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('PLAYLIST: FEATURE_4K_HDR_24P_ATMOS.DCP', 28, 176);

    for (let i = 0; i < 36; i++) {
      const h = 14 + Math.abs(Math.sin(i * 0.65) * 44 + Math.cos(i * 1.3) * 18);
      ctx.fillStyle = i < 20 ? '#38bdf8' : 'rgba(148,163,184,0.25)';
      ctx.fillRect(28 + i * 12.6, 258 - h, 8, h);
    }

    // Playhead
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(28 + 20 * 12.6, 192, 3, 94);
  } else {
    // 24 vertical channel level bars
    ctx.fillStyle = '#0b1424';
    ctx.fillRect(16, 56, 480, 168);
    ctx.strokeStyle = 'rgba(52,211,153,0.32)';
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 56, 480, 168);

    for (let c = 0; c < 24; c++) {
      const bx = 26 + c * 19;
      const lvl = 4 + Math.floor((Math.sin(c * 0.55) * 0.5 + 0.5) * 8);
      for (let seg = 0; seg < 12; seg++) {
        const sy = 204 - seg * 11;
        ctx.fillStyle =
          seg <= lvl
            ? seg >= 10
              ? '#ef4444'
              : seg >= 8
                ? '#f59e0b'
                : '#34d399'
            : 'rgba(148,163,184,0.16)';
        ctx.fillRect(bx, sy, 13, 8);
      }
    }

    // Bottom room EQ strip
    ctx.fillStyle = '#0b1424';
    ctx.fillRect(16, 236, 480, 68);
    ctx.strokeStyle = 'rgba(148,163,184,0.2)';
    ctx.strokeRect(16, 236, 480, 68);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('LCR + LFE + 12-CH SURR + OVERHEAD ATMOS · 74.5 dBC', 28, 258);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('AES67 SYNC LOCKED · 48kHz / 24-BIT', 28, 282);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createServerOledTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#040a14';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#0ea5e9';
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, 250, 58);

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('RAID-6 OK · 32TB', 14, 22);
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('AES67 · 10GbE ACTIVE', 14, 44);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createPerforatedRackFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1b2029';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#05070a';
  for (let y = 4; y < 128; y += 8) {
    const off = (y / 8) % 2 === 0 ? 0 : 4;
    for (let x = 4; x < 128; x += 8) {
      ctx.beginPath();
      ctx.arc((x + off) % 128, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// 1. Multi-Part Emergency Exit Door + Panic Push-Bar + 3D Backlit EXIT Sign
// ---------------------------------------------------------------------------

export interface EmergencyExitDoorProps {
  position: [number, number, number];
  rotation?: [number, number, number];
  doorWidth?: number;
  doorHeight?: number;
  hingeSide?: -1 | 1;
  exitSignMap: THREE.Texture;
  lightFactor: number;
  frameMaterial: THREE.Material;
  leafMaterial: THREE.Material;
  stainlessMaterial: THREE.Material;
  darkHardwareMaterial: THREE.Material;
  compact?: boolean;
}

export const EmergencyExitDoorAssembly: React.FC<EmergencyExitDoorProps> = ({
  position,
  rotation = [0, 0, 0],
  doorWidth = 1.08,
  doorHeight = 2.34,
  hingeSide = -1,
  exitSignMap,
  lightFactor,
  frameMaterial,
  leafMaterial,
  stainlessMaterial,
  darkHardwareMaterial,
  compact = false,
}) => {
  const frameThick = 0.075;
  const frameDepth = 0.14;
  const leafW = doorWidth - frameThick * 1.4;
  const leafH = doorHeight - frameThick * 0.7;
  const pushBarSide = -hingeSide; // Latch meets opposite stile from hinges
  const signW = compact ? 0.44 : 0.54;
  const signH = compact ? 0.16 : 0.21;
  const signCenterY = doorHeight + (compact ? 0.15 : 0.18);

  return (
    <group position={position} rotation={rotation}>
      {/* Floor Threshold Sill Plate */}
      <mesh position={[0, 0.012, 0.015]} material={stainlessMaterial}>
        <boxGeometry args={[doorWidth + 0.06, 0.024, frameDepth + 0.03]} />
      </mesh>

      {/* Recessed Heavy-Gauge Steel Frame Jambs & Transom Head */}
      <mesh
        position={[-doorWidth * 0.5 + frameThick * 0.5, doorHeight * 0.5, 0]}
        material={frameMaterial}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[frameThick, doorHeight, frameDepth]} />
      </mesh>
      <mesh
        position={[doorWidth * 0.5 - frameThick * 0.5, doorHeight * 0.5, 0]}
        material={frameMaterial}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[frameThick, doorHeight, frameDepth]} />
      </mesh>
      <mesh
        position={[0, doorHeight - frameThick * 0.5, 0]}
        material={frameMaterial}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[doorWidth + 0.04, frameThick, frameDepth + 0.015]} />
      </mesh>

      {/* Recessed Acoustic Door Leaf */}
      <group position={[0, 0.02, -0.015]}>
        <mesh position={[0, leafH * 0.5, 0]} material={leafMaterial} castShadow receiveShadow>
          <boxGeometry args={[leafW, leafH, 0.055]} />
        </mesh>

        {/* Bottom Brushed Stainless Kickplate */}
        <mesh position={[0, 0.13, 0.03]} material={stainlessMaterial}>
          <boxGeometry args={[leafW - 0.03, 0.22, 0.008]} />
        </mesh>

        {/* Narrow Armored Vision-Slit Glass Window & Steel Bezel */}
        <group position={[pushBarSide * leafW * 0.25, leafH * 0.66, 0.029]}>
          <mesh material={darkHardwareMaterial}>
            <boxGeometry args={[0.15, 0.56, 0.016]} />
          </mesh>
          <mesh position={[0, 0, 0.004]}>
            <planeGeometry args={[0.105, 0.5]} />
            <meshPhysicalMaterial
              color="#101822"
              roughness={0.08}
              metalness={0.2}
              clearcoat={1}
              reflectivity={0.9}
            />
          </mesh>
        </group>

        {/* 3 Heavy-Duty Architectural Knuckle Hinges */}
        {[0.3, leafH * 0.5, leafH - 0.28].map((hy, hi) => (
          <group key={`hinge-${hi}`} position={[hingeSide * (leafW * 0.5 - 0.01), hy, 0.034]}>
            <mesh material={stainlessMaterial}>
              <cylinderGeometry args={[0.014, 0.014, 0.11, 10]} />
            </mesh>
            <mesh position={[-hingeSide * 0.025, 0, -0.005]} material={stainlessMaterial}>
              <boxGeometry args={[0.042, 0.095, 0.008]} />
            </mesh>
          </group>
        ))}

        {/* Commercial Panic Push-Bar (Crash Bar + End Caps + Pivot Arms + Latch Housing) */}
        <group position={[0, 1.0, 0.032]}>
          {/* Mounting Backing Rail */}
          <mesh position={[0, 0, 0.006]} material={darkHardwareMaterial}>
            <boxGeometry args={[leafW * 0.84, 0.072, 0.014]} />
          </mesh>
          {/* Hinge-side & Latch-side Chassis End-Caps */}
          <mesh position={[hingeSide * leafW * 0.37, 0, 0.028]} material={darkHardwareMaterial}>
            <boxGeometry args={[0.095, 0.082, 0.048]} />
          </mesh>
          <mesh position={[pushBarSide * leafW * 0.38, 0, 0.032]} material={darkHardwareMaterial}>
            <boxGeometry args={[0.11, 0.09, 0.056]} />
          </mesh>
          {/* Angled Push-Bar Pivot Arms */}
          {[-leafW * 0.31, leafW * 0.31].map((ax, ai) => (
            <mesh
              key={`arm-${ai}`}
              position={[ax, 0, 0.045]}
              rotation={[0.25, 0, 0]}
              material={stainlessMaterial}
            >
              <boxGeometry args={[0.026, 0.045, 0.058]} />
            </mesh>
          ))}
          {/* Horizontal Brushed Stainless Crash Touchpad Bar */}
          <mesh position={[0, 0, 0.068]} material={stainlessMaterial} castShadow>
            <boxGeometry args={[leafW * 0.72, 0.056, 0.032]} />
          </mesh>
          {/* Subtle Center Red/Charcoal Tactile Push Strip */}
          <mesh position={[0, 0, 0.085]}>
            <boxGeometry args={[leafW * 0.28, 0.014, 0.004]} />
            <meshStandardMaterial color="#991b1b" roughness={0.4} metalness={0.2} />
          </mesh>
        </group>
      </group>

      {/* 3D Beveled Backlit EXIT Sign Housing + Wall Mounting Stems */}
      <group position={[0, signCenterY, 0.04]}>
        {/* Mounting Bracket Bar & Stems */}
        <mesh position={[0, 0, -0.045]} material={darkHardwareMaterial}>
          <boxGeometry args={[signW * 0.72, 0.055, 0.03]} />
        </mesh>
        {[-signW * 0.24, signW * 0.24].map((sx, si) => (
          <mesh
            key={`sign-stem-${si}`}
            position={[sx, signH * 0.58, -0.02]}
            material={darkHardwareMaterial}
          >
            <cylinderGeometry args={[0.011, 0.011, 0.09, 8]} />
          </mesh>
        ))}

        {/* 3D Extruded Sign Chassis & Beveled Trim Frame */}
        <mesh material={darkHardwareMaterial} castShadow>
          <boxGeometry args={[signW + 0.045, signH + 0.045, 0.075]} />
        </mesh>
        <mesh position={[0, 0, 0.036]} material={stainlessMaterial}>
          <boxGeometry args={[signW + 0.024, signH + 0.024, 0.012]} />
        </mesh>

        {/* Backlit Glowing EXIT Faceplate */}
        <mesh position={[0, 0, 0.044]}>
          <planeGeometry args={[signW, signH]} />
          <meshStandardMaterial
            map={exitSignMap}
            color="#d1fae5"
            emissive="#34d399"
            emissiveMap={exitSignMap}
            emissiveIntensity={0.45 + lightFactor * 0.75}
            roughness={0.22}
            metalness={0.05}
            toneMapped={false}
          />
        </mesh>
      </group>
    </group>
  );
};

// ---------------------------------------------------------------------------
// 2. Multi-Part Fire Extinguisher (Bracket, Brass Valve, Gauge, Pin & Hose)
// ---------------------------------------------------------------------------

export interface FireExtinguisherProps {
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}

export const FireExtinguisherAssembly: React.FC<FireExtinguisherProps> = ({
  position,
  rotation = [0, 0, 0],
  scale = 1,
}) => {
  const assets = useMemo(() => {
    // Lathe profile for smooth pressure cylinder + rounded dome shoulder (bottom at y = 0)
    const pts = [
      new THREE.Vector2(0.0, 0.02),
      new THREE.Vector2(0.072, 0.02),
      new THREE.Vector2(0.076, 0.04),
      new THREE.Vector2(0.076, 0.37),
      new THREE.Vector2(0.073, 0.405),
      new THREE.Vector2(0.062, 0.438),
      new THREE.Vector2(0.042, 0.462),
      new THREE.Vector2(0.022, 0.474),
      new THREE.Vector2(0.022, 0.49),
      new THREE.Vector2(0.0, 0.49),
    ];
    const tankGeo = new THREE.LatheGeometry(pts, 24);
    tankGeo.computeVertexNormals();

    // Smooth curved rubber discharge hose from valve port down along right flank
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.028, 0.515, 0.015),
      new THREE.Vector3(0.095, 0.48, 0.025),
      new THREE.Vector3(0.105, 0.32, 0.03),
      new THREE.Vector3(0.092, 0.14, 0.045),
    ]);
    const hoseGeo = new THREE.TubeGeometry(hoseCurve, 18, 0.01, 8, false);

    const gaugeTex = createPressureGaugeTexture();
    const labelTex = createExtinguisherLabelTexture();

    const redTankMat = new THREE.MeshStandardMaterial({
      color: '#b91c1c',
      roughness: 0.25,
      metalness: 0.32,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: '#111317',
      roughness: 0.85,
      metalness: 0.05,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#caa552',
      roughness: 0.24,
      metalness: 0.88,
    });
    const bracketSteelMat = new THREE.MeshStandardMaterial({
      color: '#1f242d',
      roughness: 0.48,
      metalness: 0.72,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.2,
      metalness: 0.9,
    });
    const labelMat = new THREE.MeshStandardMaterial({
      map: labelTex,
      roughness: 0.4,
      metalness: 0.08,
    });
    const gaugeFaceMat = new THREE.MeshBasicMaterial({
      map: gaugeTex,
    });

    return {
      tankGeo,
      hoseGeo,
      gaugeTex,
      labelTex,
      redTankMat,
      rubberMat,
      brassMat,
      bracketSteelMat,
      chromeMat,
      labelMat,
      gaugeFaceMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      assets.tankGeo.dispose();
      assets.hoseGeo.dispose();
      assets.gaugeTex.dispose();
      assets.labelTex.dispose();
      assets.redTankMat.dispose();
      assets.rubberMat.dispose();
      assets.brassMat.dispose();
      assets.bracketSteelMat.dispose();
      assets.chromeMat.dispose();
      assets.labelMat.dispose();
      assets.gaugeFaceMat.dispose();
    };
  }, [assets]);

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Wall Mounting Steel Bracket + Cradle + Retention Strap */}
      <group position={[0, 0, -0.09]}>
        <mesh position={[0, 0.27, 0]} material={assets.bracketSteelMat}>
          <boxGeometry args={[0.075, 0.46, 0.014]} />
        </mesh>
        <mesh position={[0, 0.012, 0.075]} material={assets.bracketSteelMat}>
          <boxGeometry args={[0.09, 0.018, 0.14]} />
        </mesh>
        <mesh position={[0, 0.34, 0.09]} rotation={[Math.PI / 2, 0, 0]} material={assets.bracketSteelMat}>
          <torusGeometry args={[0.081, 0.008, 8, 20]} />
        </mesh>
        <mesh position={[0, 0.34, 0.172]} material={assets.chromeMat}>
          <boxGeometry args={[0.032, 0.022, 0.01]} />
        </mesh>
      </group>

      {/* Black Rubber Protective Base Boot */}
      <mesh position={[0, 0.026, 0]} material={assets.rubberMat}>
        <cylinderGeometry args={[0.079, 0.082, 0.052, 20]} />
      </mesh>

      {/* Red Pressurized Steel Tank */}
      <mesh geometry={assets.tankGeo} material={assets.redTankMat} castShadow receiveShadow />

      {/* Front ABC Safety Instructional Label Wrap */}
      <mesh position={[0, 0.22, 0]} rotation={[0, -Math.PI * 0.32, 0]} material={assets.labelMat}>
        <cylinderGeometry args={[0.0775, 0.0775, 0.2, 20, 1, true, 0, Math.PI * 0.65]} />
      </mesh>

      {/* Machined Brass Valve Neck, Carry Handle & Squeeze Trigger */}
      <mesh position={[0, 0.505, 0]} material={assets.brassMat}>
        <cylinderGeometry args={[0.026, 0.03, 0.04, 14]} />
      </mesh>
      <mesh position={[0, 0.535, 0]} material={assets.brassMat}>
        <boxGeometry args={[0.042, 0.038, 0.05]} />
      </mesh>
      {/* Lower Stationary Carry Handle */}
      <mesh position={[-0.048, 0.532, 0]} rotation={[0, 0, 0.08]} material={assets.bracketSteelMat}>
        <boxGeometry args={[0.082, 0.012, 0.02]} />
      </mesh>
      {/* Upper Angled Squeeze Trigger Lever */}
      <mesh position={[-0.045, 0.568, 0]} rotation={[0, 0, -0.22]} material={assets.chromeMat}>
        <boxGeometry args={[0.085, 0.012, 0.018]} />
      </mesh>

      {/* Circular Pressure Gauge Facing Front */}
      <group position={[0, 0.535, 0.03]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={assets.chromeMat}>
          <cylinderGeometry args={[0.021, 0.021, 0.016, 16]} />
        </mesh>
        <mesh position={[0, 0, 0.009]} material={assets.gaugeFaceMat}>
          <circleGeometry args={[0.017, 16]} />
        </mesh>
      </group>

      {/* Yellow/Brass Safety Pull-Pin & Ring */}
      <group position={[0.024, 0.55, 0.022]}>
        <mesh rotation={[0, 0, Math.PI / 2]} material={assets.brassMat}>
          <cylinderGeometry args={[0.003, 0.003, 0.032, 6]} />
        </mesh>
        <mesh position={[0.022, 0, 0]} material={assets.brassMat}>
          <torusGeometry args={[0.014, 0.003, 8, 16]} />
        </mesh>
      </group>

      {/* Curved Rubber Discharge Hose + Side Hose Retention Clip + Flared Nozzle Horn */}
      <mesh geometry={assets.hoseGeo} material={assets.rubberMat} />
      <mesh position={[0.095, 0.25, 0.03]} material={assets.bracketSteelMat}>
        <boxGeometry args={[0.028, 0.022, 0.026]} />
      </mesh>
      <mesh position={[0.09, 0.095, 0.05]} rotation={[0.18, 0, 0.08]} material={assets.rubberMat}>
        <cylinderGeometry args={[0.012, 0.026, 0.095, 14]} />
      </mesh>
    </group>
  );
};

// ---------------------------------------------------------------------------
// 3. Projectionist Desk & Dual Articulated Monitors + Illuminated Console
// ---------------------------------------------------------------------------

export interface ProjectionistDeskProps {
  position: [number, number, number];
  rotation?: [number, number, number];
  accentColor: string;
  lightFactor: number;
}

export const ProjectionistDeskAssembly: React.FC<ProjectionistDeskProps> = ({
  position,
  rotation = [0, 0, 0],
  accentColor,
  lightFactor,
}) => {
  const assets = useMemo(() => {
    const dcpScreenTex = createProjectionMonitorTexture('dcp');
    const audioScreenTex = createProjectionMonitorTexture('audio');

    const frameMat = new THREE.MeshStandardMaterial({
      color: '#1b1f29',
      roughness: 0.42,
      metalness: 0.72,
    });
    const topMat = new THREE.MeshStandardMaterial({
      color: '#14171f',
      roughness: 0.56,
      metalness: 0.18,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#8e98a8',
      roughness: 0.22,
      metalness: 0.88,
    });
    const deskPadMat = new THREE.MeshStandardMaterial({
      color: '#0c0e13',
      roughness: 0.9,
      metalness: 0.04,
    });
    const dcpScreenMat = new THREE.MeshStandardMaterial({
      map: dcpScreenTex,
      emissive: '#ffffff',
      emissiveMap: dcpScreenTex,
      emissiveIntensity: 0.42,
      roughness: 0.16,
    });
    const audioScreenMat = new THREE.MeshStandardMaterial({
      map: audioScreenTex,
      emissive: '#ffffff',
      emissiveMap: audioScreenTex,
      emissiveIntensity: 0.4,
      roughness: 0.16,
    });

    return {
      dcpScreenTex,
      audioScreenTex,
      frameMat,
      topMat,
      chromeMat,
      deskPadMat,
      dcpScreenMat,
      audioScreenMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      assets.dcpScreenTex.dispose();
      assets.audioScreenTex.dispose();
      assets.frameMat.dispose();
      assets.topMat.dispose();
      assets.chromeMat.dispose();
      assets.deskPadMat.dispose();
      assets.dcpScreenMat.dispose();
      assets.audioScreenMat.dispose();
    };
  }, [assets]);

  assets.dcpScreenMat.emissiveIntensity = 0.28 + lightFactor * 0.42;
  assets.audioScreenMat.emissiveIntensity = 0.26 + lightFactor * 0.4;

  return (
    <group position={position} rotation={rotation}>
      {/* Desk Top Work Surface (y = 0.72m above booth floor) */}
      <mesh position={[0, 0.72, 0]} material={assets.topMat} castShadow receiveShadow>
        <boxGeometry args={[1.26, 0.04, 0.68]} />
      </mesh>
      {/* Brushed Chrome Front Trim Edge & Cable Grommets */}
      <mesh position={[0, 0.72, 0.342]} material={assets.chromeMat}>
        <boxGeometry args={[1.26, 0.016, 0.008]} />
      </mesh>
      {[-0.44, 0.44].map((gx, gi) => (
        <mesh key={`grommet-${gi}`} position={[gx, 0.742, -0.22]} material={assets.chromeMat}>
          <cylinderGeometry args={[0.026, 0.026, 0.008, 14]} />
        </mesh>
      ))}

      {/* C-Frame Steel Legs & Perforated Modesty Panel */}
      {[-0.56, 0.56].map((lx, li) => (
        <group key={`desk-leg-${li}`} position={[lx, 0, 0]}>
          <mesh position={[0, 0.35, -0.04]} material={assets.frameMat}>
            <boxGeometry args={[0.05, 0.7, 0.06]} />
          </mesh>
          <mesh position={[0, 0.02, 0]} material={assets.frameMat}>
            <boxGeometry args={[0.06, 0.04, 0.58]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.48, -0.26]} material={assets.frameMat}>
        <boxGeometry args={[1.08, 0.36, 0.02]} />
      </mesh>

      {/* Dark Desk Mat + Keyboard & Mouse */}
      <mesh position={[0.14, 0.742, 0.14]} material={assets.deskPadMat}>
        <boxGeometry args={[0.68, 0.006, 0.28]} />
      </mesh>
      <group position={[0.06, 0.752, 0.16]}>
        <mesh material={assets.frameMat}>
          <boxGeometry args={[0.36, 0.014, 0.12]} />
        </mesh>
        <mesh position={[0, 0.008, 0]}>
          <boxGeometry args={[0.33, 0.003, 0.095]} />
          <meshStandardMaterial
            color="#0f172a"
            emissive="#38bdf8"
            emissiveIntensity={0.35 + lightFactor * 0.45}
          />
        </mesh>
      </group>
      <mesh position={[0.34, 0.754, 0.16]} material={assets.frameMat}>
        <boxGeometry args={[0.055, 0.022, 0.092]} />
      </mesh>

      {/* Illuminated Sloped Cinema Mixing & Automation Playback Console */}
      <group position={[-0.36, 0.77, 0.11]} rotation={[0.16, 0.08, 0]}>
        <mesh material={assets.frameMat}>
          <boxGeometry args={[0.46, 0.055, 0.28]} />
        </mesh>
        {/* Top Brushed Faceplate */}
        <mesh position={[0, 0.028, 0]} material={assets.chromeMat}>
          <boxGeometry args={[0.43, 0.006, 0.25]} />
        </mesh>
        {/* 6 Illuminated Motorized Fader Tracks & Silver Caps */}
        {[-0.14, -0.09, -0.04, 0.01, 0.06, 0.11].map((fx, fi) => (
          <group key={`fader-${fi}`} position={[fx, 0.033, 0.03]}>
            <mesh material={assets.deskPadMat}>
              <boxGeometry args={[0.008, 0.004, 0.11]} />
            </mesh>
            <mesh position={[0, 0.008, ((fi * 3) % 5 - 2) * 0.018]} material={assets.chromeMat}>
              <boxGeometry args={[0.018, 0.014, 0.022]} />
            </mesh>
          </group>
        ))}
        {/* Transport Keys (PLAY / PAUSE / CUE / DOWSER) */}
        {[
          { x: -0.13, col: '#34d399' },
          { x: -0.07, col: '#f59e0b' },
          { x: -0.01, col: '#38bdf8' },
          { x: 0.05, col: accentColor },
        ].map((btn, bi) => (
          <mesh key={`transport-${bi}`} position={[btn.x, 0.033, -0.075]}>
            <boxGeometry args={[0.032, 0.008, 0.024]} />
            <meshStandardMaterial
              color="#0f172a"
              emissive={btn.col}
              emissiveIntensity={0.75}
              toneMapped={false}
            />
          </mesh>
        ))}
        {/* Rotary Jog Shuttle Wheel */}
        <mesh position={[0.16, 0.036, 0.02]} material={assets.frameMat}>
          <cylinderGeometry args={[0.028, 0.03, 0.014, 16]} />
        </mesh>
      </group>

      {/* Dual Articulated VESA Monitor Arm Assembly + Angled Thin-Bezel Cinema Displays */}
      <group position={[0, 0.74, -0.22]}>
        {/* Desk Clamp Base & Vertical Chrome Riser Pole */}
        <mesh position={[0, 0.01, 0]} material={assets.frameMat}>
          <boxGeometry args={[0.09, 0.022, 0.09]} />
        </mesh>
        <mesh position={[0, 0.18, 0]} material={assets.chromeMat}>
          <cylinderGeometry args={[0.018, 0.018, 0.36, 12]} />
        </mesh>
        <mesh position={[0, 0.31, 0]} material={assets.frameMat}>
          <cylinderGeometry args={[0.028, 0.028, 0.045, 12]} />
        </mesh>

        {/* Left & Right Articulating Arms + Displays */}
        {[
          { x: -0.26, yaw: 0.18, mat: assets.dcpScreenMat },
          { x: 0.26, yaw: -0.18, mat: assets.audioScreenMat },
        ].map((mon, mi) => (
          <group key={`vesa-mon-${mi}`}>
            {/* Hinged VESA Arm */}
            <mesh
              position={[mon.x * 0.5, 0.31, 0.04]}
              rotation={[0, -mon.x * 0.45, 0]}
              material={assets.frameMat}
            >
              <boxGeometry args={[0.26, 0.022, 0.024]} />
            </mesh>
            {/* Tilted Chamfered Monitor Chassis & Glowing Screen */}
            <group position={[mon.x, 0.33, 0.08]} rotation={[-0.08, mon.yaw, 0]}>
              <mesh material={assets.frameMat} castShadow>
                <boxGeometry args={[0.47, 0.285, 0.022]} />
              </mesh>
              <mesh position={[0, 0, -0.016]} material={assets.chromeMat}>
                <boxGeometry args={[0.1, 0.1, 0.014]} />
              </mesh>
              <mesh position={[0, 0, 0.012]} material={mon.mat}>
                <planeGeometry args={[0.44, 0.255]} />
              </mesh>
            </group>
          </group>
        ))}
      </group>
    </group>
  );
};

// ---------------------------------------------------------------------------
// 4. Perforated 42U DCP Media Server & Laser Chiller Rack
// ---------------------------------------------------------------------------

export interface DcpServerRackProps {
  position: [number, number, number];
  rotation?: [number, number, number];
  lightFactor: number;
}

export const DcpServerRackAssembly: React.FC<DcpServerRackProps> = ({
  position,
  rotation = [0, 0, 0],
  lightFactor,
}) => {
  const assets = useMemo(() => {
    const perfTex = createPerforatedRackFaceTexture();
    const oledTex = createServerOledTexture();

    const cabinetMat = new THREE.MeshStandardMaterial({
      color: '#14171f',
      roughness: 0.44,
      metalness: 0.68,
    });
    const railMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.26,
      metalness: 0.86,
    });
    const bladeBodyMat = new THREE.MeshStandardMaterial({
      color: '#202632',
      roughness: 0.38,
      metalness: 0.72,
    });
    const perforatedFaceMat = new THREE.MeshStandardMaterial({
      map: perfTex,
      roughness: 0.52,
      metalness: 0.65,
    });
    const oledMat = new THREE.MeshStandardMaterial({
      map: oledTex,
      emissive: '#ffffff',
      emissiveMap: oledTex,
      emissiveIntensity: 0.55,
      roughness: 0.2,
    });

    return {
      perfTex,
      oledTex,
      cabinetMat,
      railMat,
      bladeBodyMat,
      perforatedFaceMat,
      oledMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      assets.perfTex.dispose();
      assets.oledTex.dispose();
      assets.cabinetMat.dispose();
      assets.railMat.dispose();
      assets.bladeBodyMat.dispose();
      assets.perforatedFaceMat.dispose();
      assets.oledMat.dispose();
    };
  }, [assets]);

  assets.oledMat.emissiveIntensity = 0.38 + lightFactor * 0.45;

  return (
    <group position={position} rotation={rotation}>
      {/* Main 42U Steel Rack Enclosure (0 to 1.48m height) */}
      <mesh position={[0, 0.74, -0.02]} material={assets.cabinetMat} castShadow receiveShadow>
        <boxGeometry args={[0.74, 1.48, 0.64]} />
      </mesh>
      {/* Top Overhead Cooling Exhaust Fan Cowl */}
      <mesh position={[0, 1.505, -0.02]} material={assets.bladeBodyMat}>
        <boxGeometry args={[0.56, 0.05, 0.48]} />
      </mesh>

      {/* Left & Right Vertical Brushed Aluminum EIA Mounting Rails */}
      {[-0.325, 0.325].map((rx, ri) => (
        <mesh key={`eia-rail-${ri}`} position={[rx, 0.74, 0.302]} material={assets.railMat}>
          <boxGeometry args={[0.032, 1.38, 0.016]} />
        </mesh>
      ))}

      {/* Blade 1 (Top 4U): Dual-Laser Chiller Manifold Unit */}
      <group position={[0, 1.28, 0.305]}>
        <mesh material={assets.bladeBodyMat}>
          <boxGeometry args={[0.61, 0.22, 0.028]} />
        </mesh>
        <mesh position={[-0.12, 0, 0.016]} material={assets.perforatedFaceMat}>
          <boxGeometry args={[0.3, 0.16, 0.008]} />
        </mesh>
        {/* Dual Braided Coolant Couplings */}
        {[0.14, 0.22].map((cx, ci) => (
          <mesh key={`coolant-${ci}`} position={[cx, -0.02, 0.022]} rotation={[Math.PI / 2, 0, 0]} material={assets.railMat}>
            <cylinderGeometry args={[0.022, 0.024, 0.035, 12]} />
          </mesh>
        ))}
        <mesh position={[0.18, 0.06, 0.018]}>
          <boxGeometry args={[0.11, 0.022, 0.008]} />
          <meshBasicMaterial color="#38bdf8" />
        </mesh>
      </group>

      {/* Blade 2 (Upper 4U): IMS Cinema Server w/ 8 Hot-Swap RAID Drive Sleds */}
      <group position={[0, 1.0, 0.305]}>
        <mesh material={assets.bladeBodyMat}>
          <boxGeometry args={[0.61, 0.24, 0.028]} />
        </mesh>
        {Array.from({ length: 8 }, (_, di) => {
          const dx = -0.245 + di * 0.07;
          return (
            <group key={`raid-sled-${di}`} position={[dx, 0, 0.016]}>
              <mesh material={assets.perforatedFaceMat}>
                <boxGeometry args={[0.058, 0.18, 0.012]} />
              </mesh>
              <mesh position={[0, -0.045, 0.009]} material={assets.railMat}>
                <boxGeometry args={[0.04, 0.012, 0.008]} />
              </mesh>
              <mesh position={[0.014, 0.068, 0.008]}>
                <boxGeometry args={[0.014, 0.008, 0.004]} />
                <meshBasicMaterial color={di % 3 === 0 ? '#38bdf8' : '#34d399'} />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* Blade 3 (Mid 3U): 64-Channel Spatial Audio DSP Processor w/ OLED Readout */}
      <group position={[0, 0.74, 0.305]}>
        <mesh material={assets.bladeBodyMat}>
          <boxGeometry args={[0.61, 0.17, 0.028]} />
        </mesh>
        <mesh position={[-0.14, 0, 0.016]} material={assets.oledMat}>
          <planeGeometry args={[0.24, 0.075]} />
        </mesh>
        <mesh position={[0.12, 0, 0.016]} material={assets.perforatedFaceMat}>
          <boxGeometry args={[0.22, 0.11, 0.008]} />
        </mesh>
        {[0.255].map((kx, ki) => (
          <mesh key={`knob-${ki}`} position={[kx, 0, 0.022]} rotation={[Math.PI / 2, 0, 0]} material={assets.railMat}>
            <cylinderGeometry args={[0.016, 0.018, 0.018, 14]} />
          </mesh>
        ))}
      </group>

      {/* Blades 4 & 5 (Lower 2x 3U): Perforated Cinema Amp & Redundant UPS Units */}
      {[0.51, 0.28].map((by, bi) => (
        <group key={`amp-blade-${bi}`} position={[0, by, 0.305]}>
          <mesh material={assets.bladeBodyMat}>
            <boxGeometry args={[0.61, 0.17, 0.028]} />
          </mesh>
          <mesh position={[-0.04, 0, 0.016]} material={assets.perforatedFaceMat}>
            <boxGeometry args={[0.42, 0.12, 0.008]} />
          </mesh>
          {/* Rack Handle Pulls */}
          {[-0.275, 0.275].map((hx, hi) => (
            <mesh key={`handle-${hi}`} position={[hx, 0, 0.024]} material={assets.railMat}>
              <boxGeometry args={[0.014, 0.11, 0.018]} />
            </mesh>
          ))}
          <mesh position={[0.22, 0.04, 0.016]}>
            <boxGeometry args={[0.04, 0.014, 0.006]} />
            <meshBasicMaterial color={bi === 0 ? '#34d399' : '#f59e0b'} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

// ---------------------------------------------------------------------------
// 5. Aisle Stair Handrails & Steep Tier-Edge / Balcony Safety Railings
// ---------------------------------------------------------------------------

export interface TierMetric {
  row: number;
  y: number;
  z: number;
  depth: number;
  height: number;
}

export interface AisleAndTierSafetyRailingsProps {
  config: TheaterConfiguration;
  tiers: TierMetric[];
  aisleXs: number[];
  brassMat: THREE.Material;
  titaniumMat: THREE.Material;
  darkSteelMat: THREE.Material;
  temperedGlassMat: THREE.Material;
}

export const AisleAndTierSafetyRailings: React.FC<AisleAndTierSafetyRailingsProps> = ({
  config,
  tiers,
  aisleXs,
  brassMat,
  titaniumMat,
  darkSteelMat,
  temperedGlassMat,
}) => {
  const {
    auditoriumWidth: W,
    seatingRows,
    rowSpacing,
    rowElevationStep,
    sideLightStyle,
    environmentProfile,
  } = config;

  const isLuxuryOrBrassHall =
    environmentProfile.architectureStyle === 'private' ||
    sideLightStyle === 'art_deco_navy_sunburst' ||
    sideLightStyle === 'art_deco_stepped_fins' ||
    sideLightStyle === 'indian_mandap_jali' ||
    sideLightStyle === 'telugu_kakatiya_dolby' ||
    sideLightStyle === 'deccan_basalt_monsoon' ||
    sideLightStyle === 'brass_torchieres' ||
    sideLightStyle === 'volcanic_copper_ribbons';

  const isIndustrial4dx =
    sideLightStyle === 'crimson_velocity_4dx' ||
    sideLightStyle === 'exoskeleton_crimson_matrix_4dx';
  const isThunder4dx = sideLightStyle === 'thunder_emerald_waves';

  const postMat = isLuxuryOrBrassHall
    ? brassMat
    : isIndustrial4dx
      ? darkSteelMat
      : titaniumMat;
  const cableMat = isLuxuryOrBrassHall ? brassMat : titaniumMat;

  // Sloped aisle stair handrails on all stadium halls (5+ rows and >= 0.34m rise per tier)
  const showAisleHandrails =
    environmentProfile.architectureStyle !== 'beach' &&
    seatingRows >= 5 &&
    rowElevationStep >= 0.34 &&
    aisleXs.length > 0;

  // Tier-drop balcony safety railings on steep stadium tiers (>= 0.50m step) or 4DX arenas
  const showTierEdgeRailings =
    environmentProfile.architectureStyle !== 'beach' &&
    (rowElevationStep >= 0.5 || isIndustrial4dx || isThunder4dx) &&
    seatingRows >= 2;

  const useTemperedGlassBarrier =
    !isIndustrial4dx && (isThunder4dx || rowElevationStep >= 0.5 || isLuxuryOrBrassHall);

  const railSlopeLen = Math.hypot(rowSpacing, rowElevationStep);
  const railPitch = Math.atan2(rowElevationStep, rowSpacing);

  // Horizontal span segments across auditorium width cleanly split at every aisle
  const tierEdgeSpans = useMemo(() => {
    if (!showTierEdgeRailings) return [] as { x0: number; x1: number }[];
    const sortedAisles = [...aisleXs].sort((a, b) => a - b);
    const leftWallLimit = -W / 2 + 0.62;
    const rightWallLimit = W / 2 - 0.62;
    const aisleMargin = 0.66;
    const spans: { x0: number; x1: number }[] = [];

    if (config.aisleAfterSeats.length === 0) {
      const innerLeft = (sortedAisles[0] ?? leftWallLimit) + aisleMargin;
      const innerRight = (sortedAisles[sortedAisles.length - 1] ?? rightWallLimit) - aisleMargin;
      if (innerRight - innerLeft > 0.8) {
        spans.push({ x0: innerLeft, x1: innerRight });
      }
      return spans;
    }

    let cursor = leftWallLimit;
    for (const ax of sortedAisles) {
      const end = ax - aisleMargin;
      if (end - cursor > 0.75) {
        spans.push({ x0: cursor, x1: end });
      }
      cursor = ax + aisleMargin;
    }
    if (rightWallLimit - cursor > 0.75) {
      spans.push({ x0: cursor, x1: rightWallLimit });
    }
    return spans;
  }, [showTierEdgeRailings, aisleXs, W, config.aisleAfterSeats.length]);

  // Aisle stair rail X positions (situated cleanly on seat-side stair border without touching totems or seats)
  const aisleRailXs = useMemo(() => {
    if (!showAisleHandrails) return [] as number[];
    if (config.aisleAfterSeats.length === 0) {
      return aisleXs.map((ax) => ax + (ax < 0 ? 0.56 : -0.56));
    }
    if (aisleXs.length === 1) {
      const ax = aisleXs[0];
      return [ax - 0.62, ax + 0.62];
    }
    return aisleXs.map((ax) => ax + (ax === 0 ? 0.58 : Math.sign(ax) * 0.58));
  }, [showAisleHandrails, aisleXs, config.aisleAfterSeats.length]);

  if (!showAisleHandrails && !showTierEdgeRailings) return null;

  return (
    <group>
      {/* 1. Continuous Sloped Brushed-Metal / Brass Aisle Stair Handrails + Tension Wires */}
      {showAisleHandrails &&
        aisleRailXs.map((railX, rIdx) => (
          <group key={`aisle-handrail-line-${rIdx}`}>
            {tiers.map((tier) => {
              if (tier.row < 1) return null;
              const isLast = tier.row === tiers.length - 1;
              const postZ = tier.z - tier.depth * 0.5 + 0.14;
              const showPost = tier.row === 1 || tier.row % 2 === 0 || isLast;
              return (
                <group key={`aisle-rail-seg-${rIdx}-${tier.row}`} position={[railX, tier.y, postZ]}>
                  {showPost && (
                    <group>
                      {/* Bolted Floor Escutcheon Flange */}
                      <mesh position={[0, 0.014, 0]} material={postMat}>
                        <cylinderGeometry args={[0.048, 0.054, 0.028, 12]} />
                      </mesh>
                      {/* Vertical Turned Stanchion Post */}
                      <mesh position={[0, 0.39, 0]} material={postMat}>
                        <cylinderGeometry args={[0.02, 0.022, 0.76, 10]} />
                      </mesh>
                      {/* Decorative Stanchion Saddle Neck */}
                      <mesh position={[0, 0.77, 0]} material={postMat}>
                        <sphereGeometry args={[0.028, 10, 8]} />
                      </mesh>
                    </group>
                  )}

                  {/* Sloped Tubular Handrail + Dual Tension Safety Wires to Next Tier */}
                  {!isLast && (
                    <group
                      position={[0, 0.78 + rowElevationStep * 0.5, rowSpacing * 0.5]}
                      rotation={[-railPitch, 0, 0]}
                    >
                      {/* Top Tubular Grab Rail (Z-aligned in local rotated frame via Math.PI/2 X rotation) */}
                      <mesh rotation={[Math.PI / 2, 0, 0]} material={postMat}>
                        <cylinderGeometry args={[0.021, 0.021, railSlopeLen * 1.02, 10]} />
                      </mesh>
                      {/* Two Tensioned Architectural Safety Wires */}
                      <mesh position={[0, -0.24, 0]} rotation={[Math.PI / 2, 0, 0]} material={cableMat}>
                        <cylinderGeometry args={[0.0055, 0.0055, railSlopeLen * 1.02, 8]} />
                      </mesh>
                      <mesh position={[0, -0.46, 0]} rotation={[Math.PI / 2, 0, 0]} material={cableMat}>
                        <cylinderGeometry args={[0.0055, 0.0055, railSlopeLen * 1.02, 8]} />
                      </mesh>
                    </group>
                  )}
                </group>
              );
            })}
          </group>
        ))}

      {/* 2. Steep Stadium Tier-Edge & Upper-Tier Balcony Safety Barriers (Tempered Glass or Tension Wire) */}
      {showTierEdgeRailings &&
        tiers.map((tier) => {
          if (tier.row < 1) return null;
          const railZ = tier.z - tier.depth * 0.5 + 0.08;
          const barrierH = useTemperedGlassBarrier ? 0.58 : 0.46;

          return tierEdgeSpans.map((span, si) => {
            const spanW = span.x1 - span.x0;
            const spanCx = (span.x0 + span.x1) * 0.5;
            const postCount = Math.max(2, Math.round(spanW / 2.6) + 1);
            const postOffsets = Array.from(
              { length: postCount },
              (_, pi) => -spanW * 0.49 + (pi / (postCount - 1)) * (spanW * 0.98),
            );

            return (
              <group
                key={`tier-edge-rail-${tier.row}-${si}`}
                position={[spanCx, tier.y, railZ]}
              >
                {/* Brushed Top Cap Rail */}
                <mesh position={[0, barrierH, 0]} rotation={[0, 0, Math.PI / 2]} material={postMat}>
                  <cylinderGeometry args={[0.018, 0.018, spanW, 10]} />
                </mesh>

                {useTemperedGlassBarrier ? (
                  <>
                    {/* Base Glazing Shoe Channel */}
                    <mesh position={[0, 0.028, 0]} material={postMat}>
                      <boxGeometry args={[spanW, 0.056, 0.048]} />
                    </mesh>
                    {/* Low-Iron Tempered Glass Safety Balustrade Panel */}
                    <mesh position={[0, barrierH * 0.5 + 0.02, 0]} material={temperedGlassMat}>
                      <boxGeometry args={[spanW - 0.04, barrierH - 0.06, 0.016]} />
                    </mesh>
                  </>
                ) : (
                  <>
                    {/* Dual Horizontal Tensioned Safety Wires */}
                    <mesh position={[0, barrierH * 0.66, 0]} rotation={[0, 0, Math.PI / 2]} material={cableMat}>
                      <cylinderGeometry args={[0.0055, 0.0055, spanW, 8]} />
                    </mesh>
                    <mesh position={[0, barrierH * 0.34, 0]} rotation={[0, 0, Math.PI / 2]} material={cableMat}>
                      <cylinderGeometry args={[0.0055, 0.0055, spanW, 8]} />
                    </mesh>
                  </>
                )}

                {/* Vertical Stanchion Posts & Base Escutcheons */}
                {postOffsets.map((px, pi) => (
                  <group key={`tier-stanchion-${pi}`} position={[px, 0, 0]}>
                    <mesh position={[0, barrierH * 0.5, 0]} material={postMat}>
                      <cylinderGeometry args={[0.016, 0.018, barrierH, 10]} />
                    </mesh>
                    <mesh position={[0, 0.012, 0]} material={postMat}>
                      <cylinderGeometry args={[0.036, 0.04, 0.024, 10]} />
                    </mesh>
                  </group>
                ))}
              </group>
            );
          });
        })}
    </group>
  );
};

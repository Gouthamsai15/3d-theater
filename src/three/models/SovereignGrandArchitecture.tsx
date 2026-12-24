import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { TheaterConfiguration } from '../../types/cinema';
import {
  applyScreenBounceToMaterial,
  ScreenBounceUniforms,
} from '../lighting/screenBounceShader';
import { createBrushedMetalTextures } from '../materials/proceduralTextures';

interface SovereignArchProps {
  config: TheaterConfiguration;
  lightFactor: number;
  screenBounceUniforms?: ScreenBounceUniforms;
}

export interface SovereignSpeakerLayout {
  sideMonoliths: {
    x: number;
    y: number;
    z: number;
    side: -1 | 1;
    bayIdx: number;
  }[];
  overheadGantry: {
    z: number;
    y: number;
    radius: number;
    cabinets: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
    }[];
  };
  rearCornerHornSubs: {
    x: number;
    y: number;
    z: number;
    yaw: number;
  }[];
  atmosPods: {
    x: number;
    y: number;
    z: number;
    side: -1 | 1;
  }[];
}

/**
 * Shared geometric layout helper so side wall pilasters, monolith speakers,
 * overhead suspended J-array gantry, rear corner folded-horn subs, and
 * coffered ceiling Atmos pods align perfectly with zero clipping.
 */
export function getSovereignSpeakerLayout(
  config: TheaterConfiguration,
  topTierY: number,
): SovereignSpeakerLayout {
  const { auditoriumWidth: W, auditoriumLength: L, auditoriumHeight: H } = config;
  const frontZ = -L / 2;
  const backZ = L / 2;

  // 4 monumental cantilevered monolith speaker columns per side aligned with the fluted walnut pilasters
  const bayCount = 5;
  const zMin = frontZ + 3.2;
  const zMax = backZ - 2.2;
  const baySpan = (zMax - zMin) / bayCount;
  const sideMonoliths: SovereignSpeakerLayout['sideMonoliths'] = [];
  for (let i = 1; i < bayCount; i++) {
    const pz = zMin + i * baySpan;
    const rowFrac = THREE.MathUtils.clamp(
      (pz - config.firstRowZ) / Math.max(0.5, config.rowSpacing),
      0,
      Math.max(0, config.seatingRows - 1),
    );
    const tierY = rowFrac * config.rowElevationStep;
    const py = Math.min(H - 3.6, Math.max(4.65, tierY + 3.45));
    ([-1, 1] as const).forEach((side) => {
      sideMonoliths.push({
        x: side * (W / 2 - 0.72),
        y: py,
        z: pz,
        side,
        bayIdx: i - 1,
      });
    });
  }

  // Giant curved 9-cabinet overhead cinema Line-Array Gantry suspended above the front stage (ZERO speakers below screen)
  const gantryY = H - 2.35;
  const gantryZ = frontZ + 4.35;
  const arcHalfSpan = 7.4;
  const cabinetCount = 9;
  const cabinets: SovereignSpeakerLayout['overheadGantry']['cabinets'] = [];
  for (let i = 0; i < cabinetCount; i++) {
    const u = i / (cabinetCount - 1) - 0.5; // -0.5 .. +0.5
    const x = u * arcHalfSpan * 2;
    const curveBack = (1 - 4 * u * u) * 0.95; // gentle convex arc bowing toward audience
    const drop = Math.abs(u) * 0.14;
    cabinets.push({
      x,
      y: gantryY - drop,
      z: gantryZ + curveBack,
      yaw: -u * 0.36,
      pitch: 0.42 - Math.abs(u) * 0.08,
    });
  }

  // Twin rear corner towering folded-horn dual-18" sub-bass monoliths (flanking back wall, nowhere near screen)
  const rearCornerHornSubs: SovereignSpeakerLayout['rearCornerHornSubs'] = [
    {
      x: -(W / 2 - 1.35),
      y: 0,
      z: backZ - 1.45,
      yaw: Math.PI - 0.58,
    },
    {
      x: W / 2 - 1.35,
      y: 0,
      z: backZ - 1.45,
      yaw: Math.PI + 0.58,
    },
  ];

  // 12 oversized brass-trimmed circular coaxial Atmos pods centered neatly inside the 3x4 coffered ceiling grid
  const atmosPods: SovereignSpeakerLayout['atmosPods'] = [];
  const xs = [-W * 0.28, 0, W * 0.28];
  const zStart = frontZ + 7.4;
  const zEnd = backZ - 4.4;
  for (let zi = 0; zi < 4; zi++) {
    const az = THREE.MathUtils.lerp(zStart, zEnd, zi / 3);
    xs.forEach((ax) => {
      atmosPods.push({
        x: ax,
        y: H - 0.24,
        z: az,
        side: ax < 0 ? -1 : 1,
      });
    });
  }

  void topTierY;
  return {
    sideMonoliths,
    overheadGantry: {
      z: gantryZ,
      y: gantryY,
      radius: arcHalfSpan,
      cabinets,
    },
    rearCornerHornSubs,
    atmosPods,
  };
}

/** High-resolution antiqued-gold geometric Jali lattice texture inspired by Surya Mandap */
function createJaliFiligreeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#18100d';
  ctx.fillRect(0, 0, 512, 512);

  const goldGrad = ctx.createLinearGradient(0, 0, 512, 512);
  goldGrad.addColorStop(0, '#c8a24d');
  goldGrad.addColorStop(0.5, '#f1d483');
  goldGrad.addColorStop(1, '#9d762f');

  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 5;

  const step = 64;
  for (let y = 0; y <= 512; y += step) {
    for (let x = 0; x <= 512; x += step) {
      // Interlocking diamond & octagonal star lattice
      ctx.beginPath();
      ctx.moveTo(x, y - step * 0.5);
      ctx.lineTo(x + step * 0.5, y);
      ctx.lineTo(x, y + step * 0.5);
      ctx.lineTo(x - step * 0.5, y);
      ctx.closePath();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y, step * 0.26, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x - step * 0.36, y - step * 0.36);
      ctx.lineTo(x + step * 0.36, y + step * 0.36);
      ctx.moveTo(x + step * 0.36, y - step * 0.36);
      ctx.lineTo(x - step * 0.36, y + step * 0.36);
      ctx.stroke();

      ctx.fillStyle = '#3b2416';
      ctx.beginPath();
      ctx.arc(x, y, step * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Fine border highlight lines
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 504);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 1.5);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Faceted sand-limestone & preserved sage-moss acoustic relief texture inspired by Sylva Moss 250 */
function createFacetedStoneMossTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b1a17';
  ctx.fillRect(0, 0, 512, 256);

  const cols = 8;
  const rows = 4;
  const pts: { x: number; y: number }[][] = [];
  for (let r = 0; r <= rows; r++) {
    const rowPts: { x: number; y: number }[] = [];
    for (let c = 0; c <= cols; c++) {
      const edgeX = c === 0 || c === cols;
      const edgeY = r === 0 || r === rows;
      const seed = Math.sin((c + 1) * 12.9898 + (r + 1) * 78.233) * 43758.5453;
      const jx = edgeX ? 0 : ((seed - Math.floor(seed)) - 0.5) * 34;
      const seed2 = Math.sin((c + 3) * 39.346 + (r + 5) * 11.135) * 24634.6345;
      const jy = edgeY ? 0 : ((seed2 - Math.floor(seed2)) - 0.5) * 26;
      rowPts.push({
        x: (c / cols) * 512 + jx,
        y: (r / rows) * 256 + jy,
      });
    }
    pts.push(rowPts);
  }

  const limestonePalette = ['#bfb096', '#a8977d', '#928168', '#cfc1a8', '#7d705c'];
  const mossPalette = ['#3e573b', '#4d6b47', '#2f442c', '#5b7852'];

  const drawTri = (
    p0: { x: number; y: number },
    p1: { x: number; y: number },
    p2: { x: number; y: number },
    idx: number,
  ) => {
    const h = Math.abs(Math.sin(idx * 91.73));
    const isMoss = h > 0.72;
    const fill = isMoss
      ? mossPalette[idx % mossPalette.length]
      : limestonePalette[idx % limestonePalette.length];
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 17, 13, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (isMoss) {
      // Subtle organic moss grain speckles
      ctx.fillStyle = 'rgba(130, 170, 110, 0.25)';
      const cx = (p0.x + p1.x + p2.x) / 3;
      const cy = (p0.y + p1.y + p2.y) / 3;
      for (let d = 0; d < 12; d++) {
        const a = d * 1.9 + idx;
        const rad = 4 + (d % 4) * 5;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad * 0.7, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  let triIdx = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = pts[r][c];
      const b = pts[r][c + 1];
      const d = pts[r + 1][c + 1];
      const e = pts[r + 1][c];
      if ((r + c) % 2 === 0) {
        drawTri(a, b, d, triIdx++);
        drawTri(a, d, e, triIdx++);
      } else {
        drawTri(a, b, e, triIdx++);
        drawTri(b, d, e, triIdx++);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(1.5, 1);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Sculpted pointed Mandap/Deco arch spandrel geometry (solid spandrel with scalloped arch cutout) */
function buildMandapArchSpandrelGeometry(
  bayWidth: number,
  panelHeight: number,
  archWidth: number,
  archHeight: number,
  depth: number,
): THREE.BufferGeometry {
  const hw = bayWidth / 2;
  const hh = panelHeight / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const ahw = archWidth / 2;
  const botY = -hh;
  const springY = botY + archHeight * 0.56;
  const apexY = botY + archHeight;

  const hole = new THREE.Path();
  hole.moveTo(-ahw, botY);
  hole.lineTo(ahw, botY);
  hole.lineTo(ahw, springY);
  hole.bezierCurveTo(
    ahw,
    springY + archHeight * 0.22,
    ahw * 0.34,
    apexY - archHeight * 0.14,
    0,
    apexY,
  );
  hole.bezierCurveTo(
    -ahw * 0.34,
    apexY - archHeight * 0.14,
    -ahw,
    springY + archHeight * 0.22,
    -ahw,
    springY,
  );
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
    curveSegments: 24,
  });
  geo.center();
  return geo;
}

/** Sculpted vertical obsidian S-wave fin inspired by Obsidian Wave 550 */
function buildVerticalSWaveFinGeometry(
  height: number,
  baseDepth: number,
  waveAmp: number,
  thickness: number,
  phase: number,
): THREE.BufferGeometry {
  const segs = 28;
  const shape = new THREE.Shape();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const y = (t - 0.5) * height;
    const bulge = baseDepth + Math.sin(t * Math.PI * 2 + phase) * waveAmp;
    if (i === 0) shape.moveTo(0, y);
    else shape.lineTo(Math.max(0.08, bulge), y);
    if (i === 0) shape.lineTo(Math.max(0.08, bulge), y);
  }
  shape.lineTo(0, height * 0.5);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 1,
    steps: 1,
  });
  geo.translate(0, 0, -thickness * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/** Octagonal Mughal/Deco coffered ceiling frame ring */
function buildOctagonalCofferRingGeometry(
  outerW: number,
  outerD: number,
  border: number,
  height: number,
): THREE.BufferGeometry {
  const hw = outerW / 2;
  const hd = outerD / 2;
  const ch = Math.min(outerW, outerD) * 0.18;

  const makeOct = (w: number, d: number, c: number) => {
    const p = new THREE.Path();
    p.moveTo(-w + c, -d);
    p.lineTo(w - c, -d);
    p.lineTo(w, -d + c);
    p.lineTo(w, d - c);
    p.lineTo(w - c, d);
    p.lineTo(-w + c, d);
    p.lineTo(-w, d - c);
    p.lineTo(-w, -d + c);
    p.closePath();
    return p;
  };

  const outer = new THREE.Shape(makeOct(hw, hd, ch).getPoints());
  const inner = makeOct(
    Math.max(0.5, hw - border),
    Math.max(0.5, hd - border),
    Math.max(0.2, ch * 0.72),
  );
  outer.holes.push(inner);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  geo.center();
  return geo;
}

export const SovereignGrandWalls: React.FC<SovereignArchProps> = ({
  config,
  lightFactor,
  screenBounceUniforms,
}) => {
  const { auditoriumWidth: W, auditoriumLength: L, auditoriumHeight: H } = config;
  const frontZ = -L / 2;
  const backZ = L / 2;
  const bayCount = 5;
  const zMin = frontZ + 3.2;
  const zMax = backZ - 2.2;
  const baySpan = (zMax - zMin) / bayCount;
  const dadoH = 3.2;
  const upperH = H - dadoH - 0.8;

  const jaliTex = useMemo(() => createJaliFiligreeTexture(), []);
  const stoneMossTex = useMemo(() => createFacetedStoneMossTexture(), []);
  const brushedTex = useMemo(() => createBrushedMetalTextures(6), []);

  const geos = useMemo(() => {
    const spandrelGeo = buildMandapArchSpandrelGeometry(
      baySpan - 0.65,
      upperH - 0.45,
      baySpan - 1.55,
      upperH - 2.25,
      0.28,
    );
    const innerArchRimGeo = buildMandapArchSpandrelGeometry(
      baySpan - 1.35,
      upperH - 1.85,
      baySpan - 2.15,
      upperH - 2.95,
      0.22,
    );
    const waveFinAGeo = buildVerticalSWaveFinGeometry(upperH + 2.8, 0.32, 0.24, 0.2, 0.0);
    const waveFinBGeo = buildVerticalSWaveFinGeometry(upperH + 2.8, 0.28, 0.22, 0.18, 1.3);
    const waveFinCGeo = buildVerticalSWaveFinGeometry(upperH + 2.8, 0.35, 0.2, 0.18, 2.7);
    const rearWaveFinGeo = buildVerticalSWaveFinGeometry(H - 1.2, 0.36, 0.24, 0.22, 0.6);

    return {
      spandrelGeo,
      innerArchRimGeo,
      waveFinAGeo,
      waveFinBGeo,
      waveFinCGeo,
      rearWaveFinGeo,
    };
  }, [baySpan, upperH, H]);

  useEffect(() => {
    return () => {
      jaliTex.dispose();
      stoneMossTex.dispose();
      brushedTex.dispose();
      Object.values(geos).forEach((g) => g.dispose());
    };
  }, [jaliTex, stoneMossTex, brushedTex, geos]);

  const mats = useMemo(() => {
    const navyBaseWallMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#0d1626',
        roughness: 0.88,
        metalness: 0.08,
      }),
      screenBounceUniforms,
    );
    const obsidianWaveMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#14171f',
        roughness: 0.62,
        metalness: 0.28,
      }),
      screenBounceUniforms,
    );
    const slateWaveMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#252b38',
        roughness: 0.56,
        metalness: 0.24,
      }),
      screenBounceUniforms,
    );
    const jaliMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        map: jaliTex,
        color: '#d4b262',
        roughness: 0.42,
        metalness: 0.68,
      }),
      screenBounceUniforms,
    );
    const royalBurgundyMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#4e121e',
        roughness: 0.92,
        metalness: 0.02,
      }),
      screenBounceUniforms,
    );
    const sageMossVelvetMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#344736',
        roughness: 0.94,
        metalness: 0.02,
      }),
      screenBounceUniforms,
    );
    const stoneMossDadoMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        map: stoneMossTex,
        roughness: 0.86,
        metalness: 0.04,
      }),
      screenBounceUniforms,
    );
    const darkWalnutMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#312016',
        roughness: 0.64,
        metalness: 0.08,
      }),
      screenBounceUniforms,
    );
    const brushedGoldMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#c9a350',
        normalMap: brushedTex.normalMap,
        normalScale: new THREE.Vector2(0.25, 0.25),
        roughnessMap: brushedTex.roughnessMap,
        roughness: 0.3,
        metalness: 0.88,
      }),
      screenBounceUniforms,
    );
    const alabasterGlowMat = new THREE.MeshStandardMaterial({
      color: '#f7ebd4',
      emissive: '#ffbe6b',
      emissiveIntensity: 0.28 + lightFactor * 1.15,
      roughness: 0.35,
      metalness: 0.04,
    });
    const warmGoldHaloMat = new THREE.MeshStandardMaterial({
      color: '#3b2810',
      emissive: '#f5b942',
      emissiveIntensity: 0.2 + lightFactor * 1.05,
      toneMapped: false,
      roughness: 0.25,
    });
    const violetCanyonMat = new THREE.MeshStandardMaterial({
      color: '#2d184a',
      emissive: '#a855f7',
      emissiveIntensity: 0.16 + lightFactor * 0.95,
      toneMapped: false,
      roughness: 0.22,
    });

    return {
      navyBaseWallMat,
      obsidianWaveMat,
      slateWaveMat,
      jaliMat,
      royalBurgundyMat,
      sageMossVelvetMat,
      stoneMossDadoMat,
      darkWalnutMat,
      brushedGoldMat,
      alabasterGlowMat,
      warmGoldHaloMat,
      violetCanyonMat,
    };
  }, [jaliTex, stoneMossTex, brushedTex, screenBounceUniforms, lightFactor]);

  useEffect(() => {
    return () => {
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [mats]);

  // Update dynamic emissive levels smoothly without rebuilding materials
  useEffect(() => {
    mats.alabasterGlowMat.emissiveIntensity = 0.22 + lightFactor * 1.15;
    mats.warmGoldHaloMat.emissiveIntensity = 0.18 + lightFactor * 1.05;
    mats.violetCanyonMat.emissiveIntensity = 0.14 + lightFactor * 0.95;
  }, [lightFactor, mats]);

  const bayIndices = Array.from({ length: bayCount }, (_, i) => i);
  const pilasterIndices = Array.from({ length: bayCount + 1 }, (_, i) => i);

  return (
    <group>
      {/* Left & Right Hybrid Architectural Walls */}
      {([-1, 1] as const).map((side) => {
        const wallX = side * (W / 2 - 0.22);
        const inward = -side;
        const rotY = side === -1 ? Math.PI / 2 : -Math.PI / 2;
        return (
          <group key={`sovereign-wall-${side}`}>
            {/* Deep Midnight Navy-Obsidian Acoustic Wall Liner */}
            <mesh position={[wallX, H * 0.5, 0]} material={mats.navyBaseWallMat} receiveShadow>
              <boxGeometry args={[0.14, H, L - 0.4]} />
            </mesh>

            {/* Continuous Upper Brushed-Gold Cornice Frieze & Concealed Amber Cove Strip */}
            <mesh position={[wallX + inward * 0.28, H - 0.62, 0]} material={mats.darkWalnutMat}>
              <boxGeometry args={[0.42, 0.55, L - 0.8]} />
            </mesh>
            <mesh position={[wallX + inward * 0.49, H - 0.82, 0]} material={mats.brushedGoldMat}>
              <boxGeometry args={[0.08, 0.14, L - 0.8]} />
            </mesh>
            <mesh position={[wallX + inward * 0.34, H - 0.38, 0]} material={mats.warmGoldHaloMat}>
              <boxGeometry args={[0.06, 0.08, L - 1.2]} />
            </mesh>

            {/* Lower Faceted Sand-Limestone & Preserved Moss Dado Run + Warm-Gold Halo Sill */}
            <mesh position={[wallX + inward * 0.22, dadoH * 0.5, 0]} material={mats.darkWalnutMat} receiveShadow>
              <boxGeometry args={[0.3, dadoH, L - 0.8]} />
            </mesh>
            <mesh position={[wallX + inward * 0.38, dadoH + 0.06, 0]} material={mats.brushedGoldMat}>
              <boxGeometry args={[0.18, 0.11, L - 0.8]} />
            </mesh>
            <mesh position={[wallX + inward * 0.26, dadoH + 0.16, 0]} material={mats.warmGoldHaloMat}>
              <boxGeometry args={[0.06, 0.08, L - 1.2]} />
            </mesh>

            {/* 5 Architectural Bays (Front Wave Bay 0 -> Grand Mandap/Deco/Moss Arches 1-4) */}
            {bayIndices.map((bi) => {
              const midZ = zMin + (bi + 0.5) * baySpan;
              const isFrontWaveBay = bi === 0;
              const midUpperY = dadoH + upperH * 0.5 + 0.1;

              return (
                <group key={`sov-bay-${side}-${bi}`} position={[wallX, 0, midZ]}>
                  {/* Faceted Sand-Limestone & Preserved Moss Acoustic Dado Inset Panel */}
                  <mesh
                    position={[inward * 0.38, dadoH * 0.5, 0]}
                    rotation={[0, rotY, 0]}
                    material={mats.stoneMossDadoMat}
                    receiveShadow
                  >
                    <planeGeometry args={[baySpan - 0.9, dadoH - 0.55]} />
                  </mesh>
                  {/* Brushed Gold Frame Around Dado Relief */}
                  <mesh position={[inward * 0.37, dadoH - 0.26, 0]} material={mats.brushedGoldMat}>
                    <boxGeometry args={[0.06, 0.07, baySpan - 0.82]} />
                  </mesh>

                  {isFrontWaveBay ? (
                    /* Obsidian Wave 550 Signature Front Flanking Vertical 3D S-Wave Wall */
                    <group position={[inward * 0.08, midUpperY - 0.2, 0]}>
                      {Array.from({ length: 7 }, (_, fi) => {
                        const fz = (fi - 3) * ((baySpan - 1.1) / 6.2);
                        const finMat = fi % 2 === 0 ? mats.obsidianWaveMat : mats.slateWaveMat;
                        const finGeo =
                          fi % 3 === 0
                            ? geos.waveFinAGeo
                            : fi % 3 === 1
                              ? geos.waveFinBGeo
                              : geos.waveFinCGeo;
                        return (
                          <group
                            key={`front-wave-fin-${side}-${fi}`}
                            position={[0, 0, fz]}
                            rotation={[0, side === -1 ? 0 : Math.PI, 0]}
                          >
                            <mesh geometry={finGeo} material={finMat} castShadow receiveShadow />
                            {fi % 2 === 1 && (
                              <mesh
                                position={[0.24, 0, 0.12]}
                                material={fi === 3 ? mats.warmGoldHaloMat : mats.violetCanyonMat}
                              >
                                <boxGeometry args={[0.06, upperH + 1.8, 0.055]} />
                              </mesh>
                            )}
                          </group>
                        );
                      })}
                    </group>
                  ) : (
                    /* Fusion Mandap Arch + Gold Jali Filigree + Burgundy/Sage Velvet Recess + Subtle S-Wave Edge Ribs */
                    <group position={[0, midUpperY, 0]}>
                      {/* Deep Royal Burgundy Outer Acoustic Velvet Backing */}
                      <mesh position={[inward * 0.08, -0.35, 0]} material={mats.royalBurgundyMat} receiveShadow>
                        <boxGeometry args={[0.08, upperH - 0.6, baySpan - 0.9]} />
                      </mesh>
                      {/* Sage-Moss Inner Sanctuary Acoustic Velvet Backing */}
                      <mesh position={[inward * 0.12, -0.65, 0]} material={mats.sageMossVelvetMat} receiveShadow>
                        <boxGeometry args={[0.08, upperH - 2.35, baySpan - 2.0]} />
                      </mesh>
                      {/* Sculpted Antiqued-Gold Geometric Jali Mandap Arch Spandrel */}
                      <mesh
                        position={[inward * 0.28, 0, 0]}
                        rotation={[0, rotY, 0]}
                        geometry={geos.spandrelGeo}
                        material={mats.jaliMat}
                        castShadow
                        receiveShadow
                      />
                      {/* Brushed Champagne-Gold Inner Arch Molding */}
                      <mesh
                        position={[inward * 0.2, -0.65, 0]}
                        rotation={[0, rotY, 0]}
                        geometry={geos.innerArchRimGeo}
                        material={mats.brushedGoldMat}
                      />
                      {/* Concealed Warm-Amber Cove Strip Inside the Arch Recess */}
                      <mesh position={[inward * 0.14, upperH * 0.34, 0]} material={mats.warmGoldHaloMat}>
                        <boxGeometry args={[0.05, 0.08, baySpan - 1.9]} />
                      </mesh>
                      {/* Subtle Obsidian Wave Flanking Accent Strips (Echoing Obsidian Wave 550) */}
                      {[-1, 1].map((wSide) => (
                        <mesh
                          key={`bay-wave-accent-${wSide}`}
                          position={[inward * 0.24, -0.2, wSide * (baySpan * 0.42)]}
                          rotation={[0, side === -1 ? 0 : Math.PI, 0]}
                          geometry={geos.waveFinBGeo}
                          material={mats.obsidianWaveMat}
                          scale={[0.55, 0.86, 0.65]}
                        />
                      ))}
                      {/* Delicate Violet-Amethyst Luminous Thread Inside Arch Flanks */}
                      {[-1, 1].map((vSide) => (
                        <mesh
                          key={`bay-violet-${vSide}`}
                          position={[inward * 0.34, -0.4, vSide * (baySpan * 0.45)]}
                          material={mats.violetCanyonMat}
                        >
                          <boxGeometry args={[0.04, upperH - 1.8, 0.045]} />
                        </mesh>
                      ))}
                    </group>
                  )}
                </group>
              );
            })}

            {/* Fluted Dark Walnut Pilasters & Frosted Alabaster Brass Sconces (Midnight Deco DNA) */}
            {pilasterIndices.map((pi) => {
              const pz = zMin + pi * baySpan;
              const sconceY = dadoH + 2.25;
              return (
                <group key={`sov-pilaster-${side}-${pi}`} position={[wallX + inward * 0.3, 0, pz]}>
                  {/* Main Walnut Pilaster Shaft */}
                  <mesh position={[0, H * 0.48, 0]} material={mats.darkWalnutMat} castShadow receiveShadow>
                    <boxGeometry args={[0.42, H - 0.9, 0.68]} />
                  </mesh>
                  {/* Vertical Brushed-Gold Fluting Strips */}
                  {[-0.22, -0.075, 0.075, 0.22].map((fz, fi) => (
                    <mesh key={`flute-${fi}`} position={[inward * 0.215, H * 0.48, fz]} material={mats.brushedGoldMat}>
                      <boxGeometry args={[0.03, H - 1.5, 0.032]} />
                    </mesh>
                  ))}
                  {/* Pilaster Base & Crown Brass Collars */}
                  <mesh position={[inward * 0.05, dadoH + 0.14, 0]} material={mats.brushedGoldMat}>
                    <boxGeometry args={[0.52, 0.16, 0.8]} />
                  </mesh>
                  <mesh position={[inward * 0.05, H - 0.92, 0]} material={mats.brushedGoldMat}>
                    <boxGeometry args={[0.52, 0.2, 0.82]} />
                  </mesh>
                  {/* Frosted Alabaster & Brushed-Brass Linear Art Deco Sconce */}
                  <group position={[inward * 0.28, sconceY, 0]}>
                    <mesh material={mats.alabasterGlowMat}>
                      <boxGeometry args={[0.14, 2.05, 0.22]} />
                    </mesh>
                    {[-1.02, -0.34, 0.34, 1.02].map((ry, ri) => (
                      <mesh key={`sconce-ring-${ri}`} position={[0, ry, 0]} material={mats.brushedGoldMat}>
                        <boxGeometry args={[0.19, 0.065, 0.28]} />
                      </mesh>
                    ))}
                  </group>
                </group>
              );
            })}
          </group>
        );
      })}

      {/* Sculpted Rear Wall Framing the Projection Booth with Twin Wave-Ribbed Wings */}
      <group position={[0, 0, backZ - 0.24]}>
        {[-1, 1].map((side) => (
          <group key={`sov-rear-wing-${side}`}>
            <mesh position={[side * (W * 0.34), H * 0.5, 0]} material={mats.navyBaseWallMat}>
              <boxGeometry args={[W * 0.31, H, 0.16]} />
            </mesh>
            {Array.from({ length: 5 }, (_, wi) => {
              const rx = side * (W * 0.22 + wi * 1.45);
              return (
                <group
                  key={`rear-fin-${side}-${wi}`}
                  position={[rx, H * 0.5, -0.1]}
                  rotation={[0, Math.PI / 2, 0]}
                >
                  <mesh geometry={geos.rearWaveFinGeo} material={wi % 2 === 0 ? mats.obsidianWaveMat : mats.slateWaveMat} />
                  {wi % 2 === 1 && (
                    <mesh position={[0.25, 0, 0.11]} material={wi === 3 ? mats.violetCanyonMat : mats.warmGoldHaloMat}>
                      <boxGeometry args={[0.05, H - 2.4, 0.05]} />
                    </mesh>
                  )}
                </group>
              );
            })}
            <mesh position={[side * (W * 0.34), 1.6, -0.22]} rotation={[0, Math.PI, 0]} material={mats.stoneMossDadoMat}>
              <planeGeometry args={[W * 0.28, 2.8]} />
            </mesh>
          </group>
        ))}
        {/* Gold Jali Crown Crest Above Booth Window */}
        <mesh position={[0, H - 1.35, -0.18]} rotation={[0, Math.PI, 0]} material={mats.jaliMat}>
          <planeGeometry args={[6.4, 1.55]} />
        </mesh>
        <mesh position={[0, H - 0.55, -0.22]} material={mats.brushedGoldMat}>
          <boxGeometry args={[6.6, 0.14, 0.18]} />
        </mesh>
      </group>

      {/* Clean Dark Basalt Shadow Recess Under Floating Giant Screen (ZERO speakers below screen) */}
      <mesh position={[0, 0.22, frontZ + 1.05]} material={mats.obsidianWaveMat} receiveShadow>
        <boxGeometry args={[W - 0.8, 0.44, 0.82]} />
      </mesh>
      <mesh position={[0, 0.45, frontZ + 1.44]} material={mats.brushedGoldMat}>
        <boxGeometry args={[W - 1.4, 0.035, 0.05]} />
      </mesh>
      <mesh position={[0, 0.41, frontZ + 1.46]} material={mats.warmGoldHaloMat}>
        <boxGeometry args={[W - 1.8, 0.028, 0.028]} />
      </mesh>
    </group>
  );
};

export const SovereignGrandCeiling: React.FC<SovereignArchProps> = ({
  config,
  lightFactor,
  screenBounceUniforms,
}) => {
  const { auditoriumWidth: W, auditoriumLength: L, auditoriumHeight: H } = config;
  const starPointsRef = useRef<THREE.Points>(null);
  const starMatRef = useRef<THREE.PointsMaterial>(null);

  const brushedTex = useMemo(() => createBrushedMetalTextures(6), []);

  const cofferCols = 3;
  const cofferRows = 4;
  const cellW = (W - 2.4) / cofferCols;
  const cellD = (L - 3.6) / cofferRows;

  const cofferRingGeo = useMemo(
    () => buildOctagonalCofferRingGeometry(cellW - 0.45, cellD - 0.45, 0.82, 0.46),
    [cellW, cellD],
  );
  const goldTrimRingGeo = useMemo(
    () => buildOctagonalCofferRingGeometry(cellW - 1.25, cellD - 1.25, 0.14, 0.14),
    [cellW, cellD],
  );

  // Twinkling fiber-optic starlight canopy scattered across the dark coffer recesses
  const starGeo = useMemo(() => {
    const count = 420;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const s1 = Math.sin(i * 12.9898 + 1.1) * 43758.5453;
      const s2 = Math.sin(i * 78.233 + 2.3) * 24634.6345;
      positions[i * 3] = ((s1 - Math.floor(s1)) - 0.5) * (W - 3.6);
      positions[i * 3 + 1] = H - 0.22;
      positions[i * 3 + 2] = ((s2 - Math.floor(s2)) - 0.5) * (L - 4.8);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return g;
  }, [W, L, H]);

  const mats = useMemo(() => {
    const espressoCeilingMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#120d0c',
        roughness: 0.9,
        metalness: 0.05,
      }),
      screenBounceUniforms,
    );
    const beamMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#1d1512',
        roughness: 0.78,
        metalness: 0.08,
      }),
      screenBounceUniforms,
    );
    const goldBevelMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#d4af37',
        normalMap: brushedTex.normalMap,
        normalScale: new THREE.Vector2(0.24, 0.24),
        roughnessMap: brushedTex.roughnessMap,
        roughness: 0.28,
        metalness: 0.9,
      }),
      screenBounceUniforms,
    );
    const amberCoveMat = new THREE.MeshStandardMaterial({
      color: '#3f260c',
      emissive: '#ffba52',
      emissiveIntensity: 0.24 + lightFactor * 1.12,
      toneMapped: false,
      roughness: 0.2,
    });
    const baffleMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#151820',
        roughness: 0.7,
        metalness: 0.16,
      }),
      screenBounceUniforms,
    );
    const pinspotMat = new THREE.MeshStandardMaterial({
      color: '#20160c',
      emissive: '#fff3d6',
      emissiveIntensity: 0.18 + lightFactor * 1.35,
      toneMapped: false,
      roughness: 0.2,
    });

    return {
      espressoCeilingMat,
      beamMat,
      goldBevelMat,
      amberCoveMat,
      baffleMat,
      pinspotMat,
    };
  }, [brushedTex, screenBounceUniforms, lightFactor]);

  useEffect(() => {
    return () => {
      brushedTex.dispose();
      cofferRingGeo.dispose();
      goldTrimRingGeo.dispose();
      starGeo.dispose();
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [brushedTex, cofferRingGeo, goldTrimRingGeo, starGeo, mats]);

  useEffect(() => {
    mats.amberCoveMat.emissiveIntensity = 0.22 + lightFactor * 1.12;
    mats.pinspotMat.emissiveIntensity = 0.14 + lightFactor * 1.35;
  }, [lightFactor, mats]);

  useFrame(({ clock }) => {
    if (starMatRef.current) {
      const twinkle = 0.72 + Math.sin(clock.getElapsedTime() * 1.35) * 0.18;
      starMatRef.current.opacity = Math.max(0.28, (0.45 + (1 - lightFactor) * 0.45) * twinkle);
    }
  });

  return (
    <group>
      {/* Main Recessed Matte-Espresso Acoustic Ceiling Plane */}
      <mesh position={[0, H - 0.14, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.espressoCeilingMat}>
        <planeGeometry args={[W - 0.4, L - 0.4]} />
      </mesh>

      {/* Perimeter Warm 2700K Amber Crown Cove Wash */}
      {[-1, 1].map((side) => (
        <mesh key={`sov-cove-x-${side}`} position={[side * (W / 2 - 0.95), H - 0.24, 0]} material={mats.amberCoveMat}>
          <boxGeometry args={[0.14, 0.08, L - 2.2]} />
        </mesh>
      ))}
      {[-1, 1].map((end) => (
        <mesh key={`sov-cove-z-${end}`} position={[0, H - 0.24, end * (L / 2 - 1.2)]} material={mats.amberCoveMat}>
          <boxGeometry args={[W - 2.2, 0.08, 0.14]} />
        </mesh>
      ))}

      {/* 3x4 Grand Octagonal Mughal-Deco Coffered Ceiling Grid */}
      {Array.from({ length: cofferCols }, (_, ci) => {
        const cx = (ci - (cofferCols - 1) / 2) * cellW;
        return Array.from({ length: cofferRows }, (_, ri) => {
          const cz = (ri - (cofferRows - 1) / 2) * cellD;
          return (
            <group key={`sov-coffer-${ci}-${ri}`} position={[cx, H - 0.36, cz]}>
              <mesh geometry={cofferRingGeo} material={mats.beamMat} castShadow receiveShadow />
              <mesh position={[0, -0.18, 0]} geometry={goldTrimRingGeo} material={mats.goldBevelMat} />
              <mesh position={[0, 0.08, -(cellD * 0.5 - 0.72)]} material={mats.amberCoveMat}>
                <boxGeometry args={[cellW - 2.8, 0.06, 0.08]} />
              </mesh>
              <mesh position={[0, 0.08, cellD * 0.5 - 0.72]} material={mats.amberCoveMat}>
                <boxGeometry args={[cellW - 2.8, 0.06, 0.08]} />
              </mesh>
              {/* Recessed Warm Pin-Spot Downlights on Coffer Corners */}
              {[
                [-cellW * 0.36, -cellD * 0.36],
                [cellW * 0.36, -cellD * 0.36],
                [-cellW * 0.36, cellD * 0.36],
                [cellW * 0.36, cellD * 0.36],
              ].map(([dx, dz], di) => (
                <mesh
                  key={`coffer-pin-${di}`}
                  position={[dx, -0.23, dz]}
                  rotation={[Math.PI / 2, 0, 0]}
                  material={mats.pinspotMat}
                >
                  <circleGeometry args={[0.072, 12]} />
                </mesh>
              ))}
            </group>
          );
        });
      })}

      {/* Subtle Sweeping Obsidian Acoustic Ceiling Wave Ribs Flanking Center Aisle */}
      {[-1, 1].map((side) => (
        <mesh
          key={`sov-ceil-wave-${side}`}
          position={[side * (W * 0.165), H - 0.42, 0]}
          material={mats.baffleMat}
        >
          <boxGeometry args={[0.24, 0.22, L - 3.6]} />
        </mesh>
      ))}

      {/* Twinkling Fiber-Optic Starlight Canopy */}
      <points ref={starPointsRef} geometry={starGeo}>
        <pointsMaterial
          ref={starMatRef}
          color="#fff4d6"
          size={0.14}
          transparent
          opacity={0.78}
          sizeAttenuation
          depthWrite={false}
        />
      </points>
    </group>
  );
};

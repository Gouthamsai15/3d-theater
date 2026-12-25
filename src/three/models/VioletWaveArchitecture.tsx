import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { TheaterConfiguration } from '../../types/cinema';
import {
  applyScreenBounceToMaterial,
  ScreenBounceUniforms,
} from '../lighting/screenBounceShader';
import { createCarpetTexture } from '../materials/proceduralTextures';
import { CorridorAnimationState } from './corridorThemes';
import {
  VIOLET_CENTER_AISLE_HALF_W,
  VIOLET_CENTER_AISLE_X,
  VIOLET_EXIT_DOOR_CENTER_X,
  VIOLET_EXIT_DOOR_Z,
  VIOLET_EXIT_WALKWAY_X_MAX,
  VIOLET_EXIT_WALKWAY_X_MIN,
  VIOLET_PARAPET_X,
  VIOLET_PARAPET_Z_BACK,
  VIOLET_PARAPET_Z_FRONT,
  VIOLET_RIGHT_AISLE_HALF_W,
  VIOLET_RIGHT_AISLE_X,
  VIOLET_WAVE_ROWS,
} from '../../config/seating/violetWaveLayout';

interface VioletWaveArchProps {
  config: TheaterConfiguration;
  lightFactor: number;
  screenBounceUniforms?: ScreenBounceUniforms;
  carpetMap?: THREE.CanvasTexture | null;
  corridorStateRef?: React.MutableRefObject<CorridorAnimationState>;
}

/**
 * Exact sloped dado top height along Z so the matte charcoal-black dado tracks
 * the flat front apron, climbs cleanly beside the raked seating, and meets the rear wall.
 */
export function getVioletDadoTopY(z: number): number {
  if (z <= -3.9) return 2.45;
  if (z >= 13.4) return 6.2;
  const t = (z - -3.9) / (13.4 - -3.9);
  return 2.45 + t * (6.2 - 2.45);
}

/**
 * Signature continuous icy-lavender zig-zag LED contour path matching the uploaded
 * reference photograph: four crisp trapezoidal peaks stepping gradually back toward the rear wall.
 * Starts at z = -12.6 (aft of the 23.6m × 10.7m full-wall screen at z = -13.35).
 */
const ZIGZAG_WAYPOINTS: [number, number][] = [
  [-12.6, 3.85],
  [-10.1, 3.92],
  [-8.4, 8.75], // Peak 1 (tall front trapezoid)
  [-6.2, 8.65],
  [-4.3, 4.18], // Valley 1
  [-1.5, 4.28],
  [0.3, 8.12], // Peak 2
  [2.4, 8.02],
  [4.1, 4.98], // Valley 2
  [6.1, 5.18],
  [7.3, 8.35], // Peak 3
  [8.9, 8.28],
  [10.2, 6.08], // Valley 3
  [11.4, 6.28],
  [12.2, 8.45], // Peak 4 (rear compact trapezoid)
  [13.1, 8.4],
  [13.7, 6.72],
  [14.1, 6.82],
];

/**
 * Builds crisp faceted trapezoidal pleated relief geometry for the plum-violet side wall,
 * protruding inward along the exact zig-zag waypoints to catch light & shadow like the photo.
 */
function buildPleatedVioletWallGeo(
  side: -1 | 1,
  wallX: number,
  topY: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const inward = -side; // points toward x = 0

  const addQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    u0: number,
    u1: number,
    v0: number,
    v1: number,
  ) => {
    const verts = side === -1 ? [p0, p2, p1, p0, p3, p2] : [p0, p1, p2, p0, p2, p3];
    const uvList: [number, number][] =
      side === -1
        ? [
            [u0, v0],
            [u1, v1],
            [u1, v0],
            [u0, v0],
            [u0, v1],
            [u1, v1],
          ]
        : [
            [u0, v0],
            [u1, v0],
            [u1, v1],
            [u0, v0],
            [u1, v1],
            [u0, v1],
          ];
    for (let i = 0; i < 6; i++) {
      positions.push(verts[i][0], verts[i][1], verts[i][2]);
      uvs.push(uvList[i][0], uvList[i][1]);
    }
  };

  for (let i = 0; i < ZIGZAG_WAYPOINTS.length - 1; i++) {
    const [z0, y0] = ZIGZAG_WAYPOINTS[i];
    const [z1, y1] = ZIGZAG_WAYPOINTS[i + 1];

    const dado0 = getVioletDadoTopY(z0);
    const dado1 = getVioletDadoTopY(z1);

    // Depth relief pops inward on trapezoid plateaus and recedes near valleys for bold origami pleats
    const depth0 = 0.14 + THREE.MathUtils.clamp((y0 - dado0 - 1.0) / 4.2, 0, 1) * 0.62;
    const depth1 = 0.14 + THREE.MathUtils.clamp((y1 - dado1 - 1.0) / 4.2, 0, 1) * 0.62;

    const xBase = wallX;
    const xLed0 = wallX + inward * depth0;
    const xLed1 = wallX + inward * depth1;
    const xTop0 = wallX + inward * (depth0 * 0.58);
    const xTop1 = wallX + inward * (depth1 * 0.58);

    const u0 = i / (ZIGZAG_WAYPOINTS.length - 1);
    const u1 = (i + 1) / (ZIGZAG_WAYPOINTS.length - 1);

    // Lower facet (from dado top sloping inward up to zig-zag LED contour ridge)
    addQuad(
      [xBase, dado0, z0],
      [xBase, dado1, z1],
      [xLed1, y1, z1],
      [xLed0, y0, z0],
      u0,
      u1,
      0.0,
      0.55,
    );

    // Upper facet (from zig-zag LED ridge receding gently toward ceiling)
    addQuad(
      [xLed0, y0, z0],
      [xLed1, y1, z1],
      [xTop1, topY, z1],
      [xTop0, topY, z0],
      u0,
      u1,
      0.55,
      1.0,
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the continuous glowing icy-lavender zig-zag LED contour tube & soft outer halo ribbon
 * hugging the exact front edge of the folded plum-violet wall facets.
 */
function buildZigZagLedGeometries(side: -1 | 1, wallX: number) {
  const inward = -side;
  const tubePts = ZIGZAG_WAYPOINTS.map(([z, y]) => {
    const dado = getVioletDadoTopY(z);
    const depth = 0.14 + THREE.MathUtils.clamp((y - dado - 1.0) / 4.2, 0, 1) * 0.62;
    return new THREE.Vector3(wallX + inward * (depth + 0.045), y, z);
  });

  const coreGeos: THREE.BufferGeometry[] = [];
  const haloGeos: THREE.BufferGeometry[] = [];

  for (let i = 0; i < tubePts.length - 1; i++) {
    const a = tubePts[i];
    const b = tubePts[i + 1];
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 0.01) continue;
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize(),
    );

    const segCore = new THREE.BoxGeometry(0.055, len + 0.055, 0.085);
    segCore.applyQuaternion(q);
    segCore.translate(mid.x, mid.y, mid.z);
    coreGeos.push(segCore);

    const segHalo = new THREE.BoxGeometry(0.032, len + 0.12, 0.24);
    segHalo.applyQuaternion(q);
    segHalo.translate(mid.x - inward * 0.03, mid.y, mid.z);
    haloGeos.push(segHalo);
  }

  const mergeBoxes = (list: THREE.BufferGeometry[]) => {
    let totalVerts = 0;
    for (const g of list) totalVerts += g.attributes.position.count;
    const pos = new Float32Array(totalVerts * 3);
    const norm = new Float32Array(totalVerts * 3);
    const indices: number[] = [];
    let vOff = 0;
    for (const g of list) {
      pos.set(g.attributes.position.array as Float32Array, vOff * 3);
      norm.set(g.attributes.normal.array as Float32Array, vOff * 3);
      if (g.index) {
        const idxArr = g.index.array;
        for (let k = 0; k < idxArr.length; k++) indices.push(idxArr[k] + vOff);
      }
      vOff += g.attributes.position.count;
      g.dispose();
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    merged.setIndex(indices);
    return merged;
  };

  return {
    coreGeo: mergeBoxes(coreGeos),
    haloGeo: mergeBoxes(haloGeos),
  };
}

/**
 * Builds the single crisp horizontal straight LED line matching the reference photo:
 * runs continuously from each rear corner at y = 6.82 (meeting the side-wall zig-zag end),
 * passes right beneath the rear surround speakers, and stops cleanly on either side of the
 * projection booth window with a dark gap across the window.
 */
function buildRearWaveLedGeometries(
  wallInnerX: number,
  rearInnerZ: number,
  boothWinW: number,
) {
  const zFace = rearInnerZ - 0.04;
  const xOuter = wallInnerX + 0.02;
  const xInner = boothWinW * 0.5 + 0.14;
  const segW = Math.max(0.5, xOuter - xInner);
  const segCenter = xInner + segW * 0.5;
  const lineY = 6.82; // matches ZIGZAG_WAYPOINTS end height [14.1, 6.82]

  const coreGeos: THREE.BufferGeometry[] = [];
  const haloGeos: THREE.BufferGeometry[] = [];

  ([-1, 1] as const).forEach((side) => {
    const cx = side * segCenter;

    const segCore = new THREE.BoxGeometry(segW, 0.058, 0.06);
    segCore.translate(cx, lineY, zFace);
    coreGeos.push(segCore);

    const segHalo = new THREE.BoxGeometry(segW + 0.1, 0.25, 0.032);
    segHalo.translate(cx, lineY, zFace + 0.02);
    haloGeos.push(segHalo);
  });

  const mergeBoxes = (list: THREE.BufferGeometry[]) => {
    let totalVerts = 0;
    for (const g of list) totalVerts += g.attributes.position.count;
    const pos = new Float32Array(totalVerts * 3);
    const norm = new Float32Array(totalVerts * 3);
    const indices: number[] = [];
    let vOff = 0;
    for (const g of list) {
      pos.set(g.attributes.position.array as Float32Array, vOff * 3);
      norm.set(g.attributes.normal.array as Float32Array, vOff * 3);
      if (g.index) {
        const idxArr = g.index.array;
        for (let k = 0; k < idxArr.length; k++) indices.push(idxArr[k] + vOff);
      }
      vOff += g.attributes.position.count;
      g.dispose();
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    merged.setIndex(indices);
    return merged;
  };

  return {
    coreGeo: mergeBoxes(coreGeos),
    haloGeo: mergeBoxes(haloGeos),
  };
}

function buildSlopedDadoGeo(wallX: number, side: -1 | 1, backZ: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-12.6, 0);
  shape.lineTo(backZ + 0.1, 0);
  shape.lineTo(backZ + 0.1, getVioletDadoTopY(backZ));
  shape.lineTo(13.4, getVioletDadoTopY(13.4));
  shape.lineTo(-3.9, getVioletDadoTopY(-3.9));
  shape.lineTo(-12.6, getVioletDadoTopY(-12.6));
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: false });
  // Map shape X -> world Z, shape Y -> world Y
  geo.rotateY(-Math.PI / 2);
  geo.translate(side === -1 ? wallX + 0.22 : wallX, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

function buildSolidParapetGeo(): THREE.BufferGeometry {
  const zFront = VIOLET_PARAPET_Z_FRONT;
  const zBack = VIOLET_PARAPET_Z_BACK;
  const shape = new THREE.Shape();
  shape.moveTo(zFront, -0.05);
  shape.lineTo(zBack, -0.05);
  shape.lineTo(zBack, 2.74); // matches top of Row G front lip + guardrail height
  shape.lineTo(zFront, 0.96); // low rounded cheek front curb on apron
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(VIOLET_PARAPET_X + 0.12, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

function createModularCeilingGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Rich dark matte charcoal-brown acoustic tile base (matches reference photo ceiling)
    ctx.fillStyle = '#251e21';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle micro-fissured acoustic ceiling tile speckles
    for (let i = 0; i < 4800; i++) {
      const px = (i * 97 + (i % 13) * 19) % 512;
      const py = (i * 151 + (i % 11) * 17) % 512;
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(54, 44, 49, 0.25)' : 'rgba(14, 11, 13, 0.28)';
      ctx.fillRect(px, py, 2, 2);
    }

    // Crisp recessed dark modular grid channels (4x4 tile cells)
    ctx.strokeStyle = '#120e10';
    ctx.lineWidth = 4;
    for (let g = 0; g <= 512; g += 128) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, g);
      ctx.lineTo(512, g);
      ctx.stroke();
    }
    // Hairline bevel edge next to each grid seam
    ctx.strokeStyle = 'rgba(72, 58, 64, 0.35)';
    ctx.lineWidth = 1;
    for (let g = 4; g < 512; g += 128) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, g);
      ctx.lineTo(512, g);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 9);
  tex.anisotropy = 8;
  return tex;
}

function createEntranceSignTexture(isCrimson = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = isCrimson ? '#120709' : '#0d0905';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = isCrimson ? '#f43f5e' : '#f5b041';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.strokeStyle = isCrimson ? 'rgba(244, 63, 94, 0.35)' : 'rgba(245, 176, 65, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, 476, 92);
    ctx.fillStyle = isCrimson ? '#ffe4e6' : '#ffdf9a';
    ctx.shadowColor = isCrimson ? '#e11d48' : '#f59e0b';
    ctx.shadowBlur = 16;
    ctx.font = 'bold 62px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ENTRANCE', 256, 66);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export const VioletWaveWalls: React.FC<VioletWaveArchProps> = ({
  config,
  lightFactor,
  screenBounceUniforms,
  carpetMap,
  corridorStateRef,
}) => {
  const leftDoorHingeRef = useRef<THREE.Group>(null);
  const rightDoorHingeRef = useRef<THREE.Group>(null);
  const doorAngleRef = useRef(0);
  const { auditoriumWidth: W, auditoriumLength: L, auditoriumHeight: H } = config;
  const halfW = W / 2;
  const backZ = L / 2;
  const wallInnerX = halfW - 0.2;

  const geos = useMemo(() => {
    const leftPleated = buildPleatedVioletWallGeo(-1, -wallInnerX, H);
    const rightPleated = buildPleatedVioletWallGeo(1, wallInnerX, H);
    const leftLed = buildZigZagLedGeometries(-1, -wallInnerX);
    const rightLed = buildZigZagLedGeometries(1, wallInnerX);
    const leftDado = buildSlopedDadoGeo(-wallInnerX, -1, backZ);
    const rightDado = buildSlopedDadoGeo(wallInnerX, 1, backZ);
    const parapet = buildSolidParapetGeo();

    const boothWinW = Math.min(4.8, W * 0.42);
    const rearLed = buildRearWaveLedGeometries(wallInnerX, backZ - 0.3, boothWinW);

    return { leftPleated, rightPleated, leftLed, rightLed, leftDado, rightDado, parapet, rearLed };
  }, [wallInnerX, H, backZ, W]);

  const isCrimson = config.theaterId === 'dolby_crimson_wave';
  const entranceSignTex = useMemo(() => createEntranceSignTexture(isCrimson), [isCrimson]);
  const localCarpetTex = useMemo(() => {
    if (carpetMap) return null;
    const t = createCarpetTexture(config.environmentProfile, 'violet_zigzag_waves');
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1.2, 3.0);
    return t;
  }, [carpetMap, config.environmentProfile]);
  const resolvedCarpetTex = carpetMap ?? localCarpetTex;

  const mats = useMemo(() => {
    // Matte acoustic side walls with live movie-screen color bounce (zero glossy IBL/floor shine)
    const plumWallMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: isCrimson ? '#6b101b' : '#7c2f74',
        roughness: 0.78,
        metalness: 0.0,
        envMapIntensity: 0,
      }),
      screenBounceUniforms,
    );
    const dadoBlackMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: isCrimson ? '#140d0f' : '#171319',
        roughness: 0.88,
        metalness: 0.0,
        envMapIntensity: 0,
      }),
      screenBounceUniforms,
    );
    const doorDarkMat = new THREE.MeshLambertMaterial({
      color: isCrimson ? '#0f0a0b' : '#120f14',
    });
    const brushedBarMat = new THREE.MeshLambertMaterial({
      color: isCrimson ? '#594246' : '#4e525c',
    });
    const parapetMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: isCrimson ? '#160e10' : '#19141b',
        roughness: 0.9,
        metalness: 0.0,
        envMapIntensity: 0,
      }),
      screenBounceUniforms,
    );
    // Floor stays pure zero-shine matte Lambert
    const floorMat = new THREE.MeshLambertMaterial({
      color: isCrimson
        ? '#52363b'
        : resolvedCarpetTex
          ? '#e8e4ea'
          : '#7f7482',
      map: resolvedCarpetTex ?? undefined,
    });
    return { plumWallMat, dadoBlackMat, doorDarkMat, brushedBarMat, parapetMat, floorMat };
  }, [isCrimson, resolvedCarpetTex, screenBounceUniforms]);

  useEffect(() => {
    return () => {
      geos.leftPleated.dispose();
      geos.rightPleated.dispose();
      geos.leftLed.coreGeo.dispose();
      geos.leftLed.haloGeo.dispose();
      geos.rightLed.coreGeo.dispose();
      geos.rightLed.haloGeo.dispose();
      geos.leftDado.dispose();
      geos.rightDado.dispose();
      geos.parapet.dispose();
      geos.rearLed.coreGeo.dispose();
      geos.rearLed.haloGeo.dispose();
      entranceSignTex.dispose();
      localCarpetTex?.dispose();
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [geos, entranceSignTex, localCarpetTex, mats]);

  // Smoothly swing the twin front-right ENTRANCE doors inward into the vestibule when approached in Walk mode
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const targetOpen = corridorStateRef?.current.doorOpen ?? 0;
    const maxAngle = (78 * Math.PI) / 180;
    doorAngleRef.current = THREE.MathUtils.damp(doorAngleRef.current, targetOpen * maxAngle, 8, dt);
    if (leftDoorHingeRef.current) {
      leftDoorHingeRef.current.rotation.y = -doorAngleRef.current;
    }
    if (rightDoorHingeRef.current) {
      rightDoorHingeRef.current.rotation.y = doorAngleRef.current;
    }
  });

  // Strictly turn ALL side wall lights OFF when show starts (lightFactor < 0.04), back ON when paused/open
  const sideLightsOff = lightFactor < 0.04;
  const zigZagCoreIntensity = sideLightsOff ? 0 : 0.35 + lightFactor * 1.95;
  const zigZagHaloOpacity = sideLightsOff ? 0 : lightFactor * 0.36;
  const skirtingIntensity = sideLightsOff ? 0 : lightFactor * 0.9;
  const doorTrimIntensity = sideLightsOff ? 0 : lightFactor * 0.72;
  const stepLedIntensity = sideLightsOff ? 0.05 : 0.42 + lightFactor * 1.5;
  const entranceGlow = sideLightsOff ? 0.16 : 0.85 + lightFactor * 0.55;

  return (
    <group>
      {/* Solid Plum-Violet Matte Backing Upper Walls (Left & Right) */}
      {([-1, 1] as const).map((side) => (
        <mesh
          key={`violet-backing-${side}`}
          position={[side * (wallInnerX + 0.04), H * 0.55, 0.5]}
          material={mats.plumWallMat}
          receiveShadow
        >
          <boxGeometry args={[0.12, H * 0.9, L - 1.0]} />
        </mesh>
      ))}

      {/* Sculpted Angular Folded/Pleated Trapezoidal Plum-Violet Side Walls */}
      <mesh geometry={geos.leftPleated} material={mats.plumWallMat} receiveShadow castShadow />
      <mesh geometry={geos.rightPleated} material={mats.plumWallMat} receiveShadow castShadow />

      {/* Continuous Zig-Zag LED Contour Tubes + Soft Outer Halo (OFF when show starts) */}
      {[geos.leftLed, geos.rightLed].map((led, idx) => (
        <group key={`violet-zigzag-led-${idx}`}>
          <mesh geometry={led.coreGeo}>
            <meshStandardMaterial
              color={
                sideLightsOff
                  ? isCrimson
                    ? '#221216'
                    : '#1d1724'
                  : isCrimson
                    ? '#ffe8ec'
                    : '#f2eeff'
              }
              emissive={sideLightsOff ? '#000000' : isCrimson ? '#ff4560' : '#d8cbff'}
              emissiveIntensity={zigZagCoreIntensity}
              toneMapped={false}
              roughness={1.0}
              metalness={0.0}
              envMapIntensity={0}
            />
          </mesh>
          {!sideLightsOff && (
            <mesh geometry={led.haloGeo}>
              <meshBasicMaterial
                color={isCrimson ? '#c81e3a' : '#957aff'}
                transparent
                opacity={zigZagHaloOpacity}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          )}
        </group>
      ))}

      {/* Matte Charcoal-Black Sloped Lower Dado Band (Left & Right) */}
      <mesh geometry={geos.leftDado} material={mats.dadoBlackMat} receiveShadow />
      <mesh geometry={geos.rightDado} material={mats.dadoBlackMat} receiveShadow />

      {/* Subtle Floor Skirting Accent Strip Along Front Side Walkways (OFF when show starts) */}
      <mesh position={[wallInnerX - 0.04, 0.06, -8.5]}>
        <boxGeometry args={[0.03, 0.035, 7.6]} />
        <meshStandardMaterial
          color={
            sideLightsOff
              ? isCrimson
                ? '#1f1215'
                : '#1b1620'
              : isCrimson
                ? '#e11d48'
                : '#a78bfa'
          }
          emissive={sideLightsOff ? '#000000' : isCrimson ? '#be123c' : '#8b5cf6'}
          emissiveIntensity={skirtingIntensity}
          toneMapped={false}
          roughness={1.0}
          metalness={0.0}
          envMapIntensity={0}
        />
      </mesh>
      <mesh position={[-wallInnerX + 0.04, 0.06, -8.5]}>
        <boxGeometry args={[0.03, 0.035, 7.6]} />
        <meshStandardMaterial
          color={
            sideLightsOff
              ? isCrimson
                ? '#1f1215'
                : '#1b1620'
              : isCrimson
                ? '#e11d48'
                : '#a78bfa'
          }
          emissive={sideLightsOff ? '#000000' : isCrimson ? '#be123c' : '#8b5cf6'}
          emissiveIntensity={skirtingIntensity}
          toneMapped={false}
          roughness={1.0}
          metalness={0.0}
          envMapIntensity={0}
        />
      </mesh>

      {/* Rear Wall Plum-Violet / Dark-Crimson Upper Section (Carved Cleanly Around Projection Booth Window), Matte Dado & Horizontal Straight Line Lights */}
      {(() => {
        const topTierY = (config.seatingRows - 1) * config.rowElevationStep;
        const boothY = Math.min(H - 1.4, topTierY + 3.25);
        const boothWinW = Math.min(4.8, W * 0.42);
        const boothWinH = Math.min(1.42, H * 0.24);
        const winTop = Math.min(H - 0.28, boothY + boothWinH / 2);
        const winBot = Math.max(0.25, boothY - boothWinH / 2);
        const dadoH = 6.2;
        const sideW = (W - 0.2 - boothWinW) * 0.5;
        const rearInnerZ = backZ - 0.3;
        return (
          <group>
            {/* Solid matte-black lower dado below projection window */}
            <mesh position={[0, dadoH * 0.5, backZ - 0.22]} material={mats.dadoBlackMat} receiveShadow>
              <boxGeometry args={[W - 0.2, dadoH, 0.16]} />
            </mesh>
            {/* Plum-violet / dark-crimson band between dado top & booth window bottom */}
            {winBot > dadoH + 0.04 && (
              <mesh
                position={[0, (dadoH + winBot) * 0.5, backZ - 0.22]}
                material={mats.plumWallMat}
                receiveShadow
              >
                <boxGeometry args={[W - 0.2, winBot - dadoH, 0.16]} />
              </mesh>
            )}
            {/* Plum-violet / dark-crimson band above booth window up to ceiling */}
            {H > winTop + 0.04 && (
              <mesh
                position={[0, (winTop + H) * 0.5, backZ - 0.22]}
                material={mats.plumWallMat}
                receiveShadow
              >
                <boxGeometry args={[W - 0.2, H - winTop, 0.16]} />
              </mesh>
            )}
            {/* Left & Right piers flanking booth window */}
            {sideW > 0.04 && (
              <>
                <mesh
                  position={[-(boothWinW * 0.5 + sideW * 0.5), (winBot + winTop) * 0.5, backZ - 0.22]}
                  material={mats.plumWallMat}
                  receiveShadow
                >
                  <boxGeometry args={[sideW, winTop - winBot, 0.16]} />
                </mesh>
                <mesh
                  position={[boothWinW * 0.5 + sideW * 0.5, (winBot + winTop) * 0.5, backZ - 0.22]}
                  material={mats.plumWallMat}
                  receiveShadow
                >
                  <boxGeometry args={[sideW, winTop - winBot, 0.16]} />
                </mesh>
              </>
            )}

            {/* Rear-Wall Split Horizontal Straight LED Line (Matches Reference Photo, OFF when show starts) */}
            <group>
              <mesh geometry={geos.rearLed.coreGeo}>
                <meshStandardMaterial
                  color={
                    sideLightsOff
                      ? isCrimson
                        ? '#221216'
                        : '#1d1724'
                      : isCrimson
                        ? '#ffe8ec'
                        : '#f2eeff'
                  }
                  emissive={sideLightsOff ? '#000000' : isCrimson ? '#ff4560' : '#d8cbff'}
                  emissiveIntensity={zigZagCoreIntensity}
                  toneMapped={false}
                  roughness={1.0}
                  metalness={0.0}
                  envMapIntensity={0}
                />
              </mesh>
              {!sideLightsOff && (
                <mesh geometry={geos.rearLed.haloGeo}>
                  <meshBasicMaterial
                    color={isCrimson ? '#c81e3a' : '#957aff'}
                    transparent
                    opacity={zigZagHaloOpacity}
                    blending={THREE.AdditiveBlending}
                    depthWrite={false}
                    toneMapped={false}
                  />
                </mesh>
              )}
            </group>

            {/* Soft Architectural Wash Lights Along Left & Right Rear Straight Lines (OFF when show starts) */}
            {!sideLightsOff &&
              ([-7.2, 7.2] as const).map((lx) => (
                <pointLight
                  key={`rear-wall-wash-${lx}`}
                  position={[lx, 6.95, rearInnerZ - 0.72]}
                  color={isCrimson ? '#ff5a75' : '#b49cff'}
                  intensity={lightFactor * 0.42}
                  distance={7.5}
                  decay={2}
                />
              ))}
          </group>
        );
      })()}

      {/* ================================================================= */}
      {/* FRONT-RIGHT ENTRANCE VOMITORY ALCOVE (NO REAR DOORS BEHIND SEATS) */}
      {/* ================================================================= */}
      {/* Solid Matte-Black Sloped Parapet Wall Beside Wide Right Stepped Aisle */}
      <mesh geometry={geos.parapet} material={mats.parapetMat} castShadow receiveShadow />

      {/* Flat Mauve-Grey Carpeted Right Perimeter Promenade Floor (y = 0, joins EntranceCorridor3D at doorway) */}
      <mesh
        position={[
          (VIOLET_EXIT_WALKWAY_X_MIN + VIOLET_EXIT_WALKWAY_X_MAX) * 0.5,
          -0.04,
          (VIOLET_PARAPET_Z_FRONT + (VIOLET_EXIT_DOOR_Z + 0.4)) * 0.5,
        ]}
        material={mats.floorMat}
        receiveShadow
      >
        <boxGeometry
          args={[
            VIOLET_EXIT_WALKWAY_X_MAX - VIOLET_EXIT_WALKWAY_X_MIN + 0.12,
            0.08,
            VIOLET_EXIT_DOOR_Z + 0.4 - VIOLET_PARAPET_Z_FRONT + 0.16,
          ]}
        />
      </mesh>

      {/* Recessed Dark Front-Right ENTRANCE Doorway Portal Below Row G–H Right Wing */}
      <group position={[VIOLET_EXIT_DOOR_CENTER_X, 0, VIOLET_EXIT_DOOR_Z]}>
        {/* Solid Matte-Black Front Bulkhead Surrounding Doorway (opening: x ∈ [-0.86, +0.86], y ∈ [0, 1.76]) */}
        <mesh position={[0, 2.21, 0.06]} material={mats.dadoBlackMat} receiveShadow>
          <boxGeometry args={[2.92, 0.9, 0.22]} />
        </mesh>
        <mesh position={[-1.18, 0.88, 0.06]} material={mats.dadoBlackMat} receiveShadow>
          <boxGeometry args={[0.58, 1.76, 0.22]} />
        </mesh>
        <mesh position={[1.18, 0.88, 0.06]} material={mats.dadoBlackMat} receiveShadow>
          <boxGeometry args={[0.58, 1.76, 0.22]} />
        </mesh>
        {/* Warm Slim Architectural Doorframe Jamb Trim Strips (OFF when show starts) */}
        <mesh position={[-0.88, 0.88, -0.055]}>
          <boxGeometry args={[0.04, 1.74, 0.02]} />
          <meshStandardMaterial
            color={sideLightsOff ? '#201516' : isCrimson ? '#f43f5e' : '#d9a15a'}
            emissive={sideLightsOff ? '#000000' : isCrimson ? '#e11d48' : '#f59e0b'}
            emissiveIntensity={doorTrimIntensity}
            roughness={1.0}
            metalness={0.0}
            envMapIntensity={0}
          />
        </mesh>
        <mesh position={[0.88, 0.88, -0.055]}>
          <boxGeometry args={[0.04, 1.74, 0.02]} />
          <meshStandardMaterial
            color={sideLightsOff ? '#201516' : isCrimson ? '#f43f5e' : '#d9a15a'}
            emissive={sideLightsOff ? '#000000' : isCrimson ? '#e11d48' : '#f59e0b'}
            emissiveIntensity={doorTrimIntensity}
            roughness={1.0}
            metalness={0.0}
            envMapIntensity={0}
          />
        </mesh>

        {/* Hinged Twin ENTRANCE Doors Facing -Z (swing smoothly inward +Z when approached) */}
        <group ref={leftDoorHingeRef} position={[-0.84, 0, 0.16]}>
          <group position={[0.415, 0.87, 0]}>
            <mesh material={mats.parapetMat}>
              <boxGeometry args={[0.82, 1.74, 0.055]} />
            </mesh>
            <mesh position={[0.24, -0.02, -0.04]} material={mats.brushedBarMat}>
              <boxGeometry args={[0.04, 0.64, 0.04]} />
            </mesh>
            <mesh position={[0, -0.74, -0.032]} material={mats.brushedBarMat}>
              <boxGeometry args={[0.74, 0.18, 0.012]} />
            </mesh>
          </group>
        </group>
        <group ref={rightDoorHingeRef} position={[0.84, 0, 0.16]}>
          <group position={[-0.415, 0.87, 0]}>
            <mesh material={mats.parapetMat}>
              <boxGeometry args={[0.82, 1.74, 0.055]} />
            </mesh>
            <mesh position={[-0.24, -0.02, -0.04]} material={mats.brushedBarMat}>
              <boxGeometry args={[0.04, 0.64, 0.04]} />
            </mesh>
            <mesh position={[0, -0.74, -0.032]} material={mats.brushedBarMat}>
              <boxGeometry args={[0.74, 0.18, 0.012]} />
            </mesh>
          </group>
        </group>

        {/* Warm Backlit ENTRANCE Sign Facing Forward (-Z) Directly Over Alcove */}
        <group position={[0, 2.18, -0.06]}>
          <mesh position={[0, 0, -0.012]} material={mats.doorDarkMat}>
            <boxGeometry args={[1.24, 0.36, 0.05]} />
          </mesh>
          <mesh position={[0, 0, -0.04]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[1.14, 0.285]} />
            <meshStandardMaterial
              map={entranceSignTex}
              emissive={isCrimson ? '#f43f5e' : '#f5b041'}
              emissiveMap={entranceSignTex}
              emissiveIntensity={entranceGlow}
              toneMapped={false}
            />
          </mesh>
        </group>
        <pointLight
          position={[0, 1.88, -0.5]}
          color={isCrimson ? '#fb7185' : '#f5b041'}
          intensity={sideLightsOff ? 0 : 0.45 + lightFactor * 0.55}
          distance={4.8}
          decay={2}
        />
        <pointLight
          position={[0, 1.56, 1.05]}
          color={isCrimson ? '#fda4af' : '#f5c97a'}
          intensity={sideLightsOff ? 0.15 : 0.9}
          distance={3.6}
          decay={2}
        />
      </group>

      {/* ================================================================= */}
      {/* DUAL ILLUMINATED BLUE-VIOLET STEPPED AISLES (ALL 15 ROWS A–O)     */}
      {/* ================================================================= */}
      {VIOLET_WAVE_ROWS.map((rowSpec) => {
        const zEdge = rowSpec.z - 0.62;
        const stepY = rowSpec.y + 0.014;
        return (
          <group key={`violet-step-leds-${rowSpec.rowIndex}`}>
            {/* Center Stepped Aisle LED Strip */}
            <mesh position={[VIOLET_CENTER_AISLE_X, stepY, zEdge + 0.03]}>
              <boxGeometry args={[VIOLET_CENTER_AISLE_HALF_W * 1.82, 0.02, 0.04]} />
              <meshStandardMaterial
                color={isCrimson ? '#e11d48' : '#7c6ff7'}
                emissive={isCrimson ? '#be123c' : '#6d5cff'}
                emissiveIntensity={stepLedIntensity * 0.9}
                toneMapped={false}
                roughness={0.3}
              />
            </mesh>

            {/* Wide Right Main Stepped Aisle Full LED Strip + Center Square Dot */}
            <mesh position={[VIOLET_RIGHT_AISLE_X, stepY, zEdge + 0.03]}>
              <boxGeometry args={[VIOLET_RIGHT_AISLE_HALF_W * 1.84, 0.022, 0.045]} />
              <meshStandardMaterial
                color={isCrimson ? '#fb7185' : '#8c7dff'}
                emissive={isCrimson ? '#e11d48' : '#705fff'}
                emissiveIntensity={stepLedIntensity * 1.08}
                toneMapped={false}
                roughness={0.28}
              />
            </mesh>
            {/* Glowing square marker centered on every tread riser */}
            <mesh position={[VIOLET_RIGHT_AISLE_X, rowSpec.y + 0.02, zEdge + 0.075]}>
              <boxGeometry args={[0.14, 0.016, 0.09]} />
              <meshStandardMaterial
                color={isCrimson ? '#fff1f2' : '#eef0ff'}
                emissive={isCrimson ? '#fda4af' : '#c4b5fd'}
                emissiveIntensity={stepLedIntensity * 1.35}
                toneMapped={false}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};

export const VioletWaveCeiling: React.FC<VioletWaveArchProps> = ({
  config,
  lightFactor,
}) => {
  const isCrimson = config.theaterId === 'dolby_crimson_wave';
  const { auditoriumWidth: W, auditoriumLength: L, auditoriumHeight: H } = config;
  const gridTex = useMemo(() => createModularCeilingGridTexture(), []);

  const mats = useMemo(() => {
    // Pure matte Lambert ceiling materials — zero specular glare or sheen
    const tileMat = new THREE.MeshLambertMaterial({
      color: isCrimson ? '#dfd1d4' : '#f0ecef',
      map: gridTex,
    });
    const beamMat = new THREE.MeshLambertMaterial({
      color: isCrimson ? '#130c0e' : '#181316',
    });
    const beamTrimMat = new THREE.MeshLambertMaterial({
      color: isCrimson ? '#3a2227' : '#342c30',
    });
    return { tileMat, beamMat, beamTrimMat };
  }, [isCrimson, gridTex]);

  useEffect(() => {
    return () => {
      gridTex.dispose();
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [gridTex, mats]);

  // Warm golden recessed circular downlights — strictly ON when open/paused, OFF during playback
  const downlightIntensity = lightFactor < 0.04 ? 0 : lightFactor * 2.85;
  const downlightXs = [-10.7, -4.65, 4.65, 10.7];
  const downlightZs = [-10.6, -6.2, -1.8, 2.6, 7.0, 11.4];
  const centerZs = [-8.6, -3.2, 2.2, 7.6, 12.2];

  return (
    <group>
      {/* Main Matte Dark Charcoal-Brown Modular Acoustic Tile Ceiling */}
      <mesh
        position={[0, H - 0.08, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        material={mats.tileMat}
      >
        <planeGeometry args={[W - 0.1, L - 0.1]} />
      </mesh>

      {/* Two Recessed Longitudinal Dark Structural Ceiling Beams / Soffits (stopped cleanly aft of screen) */}
      {(() => {
        const beamStartZ = config.screenPosition[2] + 0.35;
        const beamEndZ = L / 2 - 0.1;
        const beamLen = Math.max(4, beamEndZ - beamStartZ);
        const beamCenterZ = (beamStartZ + beamEndZ) * 0.5;
        return [-5.45, 5.45].map((bx, bi) => (
          <group key={`violet-ceiling-beam-${bi}`} position={[bx, H - 0.28, beamCenterZ]}>
            <mesh material={mats.beamMat}>
              <boxGeometry args={[0.92, 0.36, beamLen]} />
            </mesh>
            <mesh position={[-0.46, -0.17, 0]} material={mats.beamTrimMat}>
              <boxGeometry args={[0.06, 0.04, beamLen]} />
            </mesh>
            <mesh position={[0.46, -0.17, 0]} material={mats.beamTrimMat}>
              <boxGeometry args={[0.06, 0.04, beamLen]} />
            </mesh>
          </group>
        ));
      })()}

      {/* Warm Golden-White Recessed Circular Ceiling Downlights (Auto-Off During Playback) */}
      {downlightXs.map((lx) =>
        downlightZs.map((lz) => (
          <group key={`violet-dl-${lx}-${lz}`} position={[lx, H - 0.12, lz]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.13, 0.19, 18]} />
              <meshStandardMaterial color="#181316" roughness={0.65} metalness={0.35} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.004, 0]}>
              <circleGeometry args={[0.13, 18]} />
              <meshStandardMaterial
                color={lightFactor < 0.04 ? '#151214' : '#fff3d6'}
                emissive="#ffcf78"
                emissiveIntensity={downlightIntensity}
                toneMapped={false}
              />
            </mesh>
          </group>
        )),
      )}
      {centerZs.map((lz) => (
        <group key={`violet-dl-c-${lz}`} position={[0, H - 0.12, lz]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.11, 0.16, 16]} />
            <meshStandardMaterial color="#181316" roughness={0.65} metalness={0.35} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.004, 0]}>
            <circleGeometry args={[0.11, 16]} />
            <meshStandardMaterial
              color={lightFactor < 0.04 ? '#151214' : '#fff3d6'}
              emissive="#ffcf78"
              emissiveIntensity={downlightIntensity * 0.85}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
};

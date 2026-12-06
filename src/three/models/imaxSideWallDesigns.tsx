import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { TheaterConfiguration } from '../../types/cinema';
import {
  applyScreenBounceToMaterial,
  ScreenBounceUniforms,
} from '../lighting/screenBounceShader';

type ScreenSide = 'left' | 'right';

interface ImaxWallDesignProps {
  config: TheaterConfiguration;
  topTierY: number;
  lightFactor: number;
  isShowStarted?: boolean;
  screenBounceUniforms?: ScreenBounceUniforms;
}

const TEX_W = 2048;
const TEX_H = 1024;

function toCanvasX(uFromScreen: number, screenSide: ScreenSide): number {
  const u = screenSide === 'left' ? uFromScreen : 1 - uFromScreen;
  return u * TEX_W;
}

function toCanvasY(vFromTop: number): number {
  return vFromTop * TEX_H;
}

/**
 * Traces the 4 geometric IMAX vector glyphs (I, M, A, X) inside normalized width (~3.04 units) x height (1.0 unit),
 * drawing cleanly left-to-right at (x, y, totalWidth, height).
 */
function traceImaxLetters(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  totalWidth: number,
  height: number,
  includeInnerHoleForFill: boolean,
): { holePoly?: [number, number][]; rightEdgeX: number } {
  const gap = 0.12;
  const iW = 0.24;
  const mW = 0.88;
  const aW = 0.82;
  const xW = 0.8;
  const unitSum = iW + mW + aW + xW + gap * 3;
  const sx = totalWidth / unitSum;
  const sy = height;

  const mapPt = (ux: number, uy: number): [number, number] => [x + ux * sx, y + uy * sy];

  const tracePoly = (pts: [number, number][]) => {
    const [p0x, p0y] = mapPt(pts[0][0], pts[0][1]);
    ctx.moveTo(p0x, p0y);
    for (let i = 1; i < pts.length; i++) {
      const [px, py] = mapPt(pts[i][0], pts[i][1]);
      ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  let cur = 0;

  // 'I'
  tracePoly([
    [cur, 0],
    [cur + iW, 0],
    [cur + iW, 1],
    [cur, 1],
  ]);
  cur += iW + gap;

  // 'M'
  tracePoly([
    [cur, 0],
    [cur + 0.23, 0],
    [cur + mW * 0.5, 0.48],
    [cur + mW - 0.23, 0],
    [cur + mW, 0],
    [cur + mW, 1],
    [cur + mW - 0.21, 1],
    [cur + mW - 0.21, 0.36],
    [cur + mW * 0.5 + 0.055, 0.76],
    [cur + mW * 0.5 - 0.055, 0.76],
    [cur + 0.21, 0.36],
    [cur + 0.21, 1],
    [cur, 1],
  ]);
  cur += mW + gap;

  // 'A' outer
  tracePoly([
    [cur + 0.28, 0],
    [cur + 0.54, 0],
    [cur + aW, 1],
    [cur + aW - 0.22, 1],
    [cur + aW - 0.28, 0.81],
    [cur + 0.28, 0.81],
    [cur + 0.22, 1],
    [cur, 1],
  ]);
  // 'A' inner triangle cutout (wound opposite for even-odd fill, or returned separately for clean stroke)
  const holePts: [number, number][] = [
    [cur + 0.41, 0.23],
    [cur + 0.31, 0.61],
    [cur + 0.51, 0.61],
  ];
  if (includeInnerHoleForFill) {
    tracePoly(holePts);
  }
  cur += aW + gap;

  // 'X'
  tracePoly([
    [cur, 0],
    [cur + 0.25, 0],
    [cur + xW * 0.5, 0.3],
    [cur + xW - 0.25, 0],
    [cur + xW, 0],
    [cur + xW * 0.66, 0.49],
    [cur + xW, 1],
    [cur + xW - 0.25, 1],
    [cur + xW * 0.5, 0.69],
    [cur + 0.25, 1],
    [cur, 1],
    [cur + xW * 0.34, 0.49],
  ]);

  const mappedHole: [number, number][] = holePts.map((pt) => mapPt(pt[0], pt[1]));
  return {
    holePoly: mappedHole,
    rightEdgeX: x + totalWidth,
  };
}

function drawRegisteredSymbol(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  glowColor: string,
  glowBlur?: number,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = glowBlur !== undefined ? glowBlur : Math.max(4, radius * 0.5);
  ctx.lineWidth = Math.max(2, radius * 0.16);
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.font = `700 ${Math.round(radius * 1.28)}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('R', cx, cy + radius * 0.06);
  ctx.restore();
}

function drawHollowImaxWordmark(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  width: number,
  height: number,
  options: {
    haloColor: string;
    haloBlur: number;
    haloWidth: number;
    midColor: string;
    midBlur: number;
    midWidth: number;
    coreColor: string;
    coreWidth: number;
    coreBlur?: number;
    registered?: boolean;
  },
) {
  const x = centerX - width * 0.5;
  const y = centerY - height * 0.5;

  const strokeWordmark = (
    strokeStyle: string,
    lineWidth: number,
    shadowColor: string,
    shadowBlur: number,
  ) => {
    ctx.save();
    ctx.lineJoin = 'miter';
    ctx.miterLimit = 3.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.shadowColor = shadowColor;
    ctx.shadowBlur = shadowBlur;

    ctx.beginPath();
    const { holePoly, rightEdgeX } = traceImaxLetters(ctx, x, y, width, height, false);
    ctx.stroke();

    if (holePoly) {
      ctx.beginPath();
      ctx.moveTo(holePoly[0][0], holePoly[0][1]);
      ctx.lineTo(holePoly[1][0], holePoly[1][1]);
      ctx.lineTo(holePoly[2][0], holePoly[2][1]);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
    return rightEdgeX;
  };

  if (options.haloWidth > 0) {
    strokeWordmark(options.haloColor, options.haloWidth, options.haloColor, options.haloBlur);
  }
  strokeWordmark(options.midColor, options.midWidth, options.midColor, options.midBlur);
  const coreBlur = options.coreBlur ?? 3;
  const rightEdgeX = strokeWordmark(
    options.coreColor,
    options.coreWidth,
    coreBlur > 0 ? 'rgba(255,255,255,0.6)' : 'transparent',
    coreBlur,
  );

  if (options.registered) {
    const rRadius = Math.max(12, height * 0.072);
    drawRegisteredSymbol(
      ctx,
      rightEdgeX + rRadius * 1.45,
      y + rRadius * 1.15,
      rRadius,
      options.coreColor,
      options.midBlur > 0 ? options.midColor : 'transparent',
      options.midBlur > 0 ? undefined : 0,
    );
  }
}

function drawSolidImaxWordmark(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  width: number,
  height: number,
  options: {
    topColor: string;
    botColor: string;
    midStopColor?: string;
    glowColor: string;
    glowBlur: number;
    edgeColor: string;
    registered?: boolean;
  },
) {
  const x = centerX - width * 0.5;
  const y = centerY - height * 0.5;

  ctx.save();
  ctx.beginPath();
  const { rightEdgeX } = traceImaxLetters(ctx, x, y, width, height, true);

  if (options.glowBlur > 0) {
    // Outer glow pass
    ctx.shadowColor = options.glowColor;
    ctx.shadowBlur = options.glowBlur;
    ctx.fillStyle = options.topColor;
    ctx.fill('evenodd');
  }

  // Crisp subtle vertical gradient fill
  ctx.shadowBlur = options.glowBlur > 0 ? 4 : 0;
  ctx.shadowColor = options.glowBlur > 0 ? options.glowColor : 'transparent';
  const grad = ctx.createLinearGradient(0, y, 0, y + height);
  grad.addColorStop(0, options.topColor);
  grad.addColorStop(0.65, options.midStopColor ?? '#f0f9ff');
  grad.addColorStop(1, options.botColor);
  ctx.fillStyle = grad;
  ctx.fill('evenodd');

  ctx.lineWidth = 2.4;
  ctx.strokeStyle = options.edgeColor;
  ctx.stroke();
  ctx.restore();

  if (options.registered) {
    const rRadius = Math.max(11, height * 0.068);
    drawRegisteredSymbol(
      ctx,
      rightEdgeX + rRadius * 1.35,
      y + rRadius * 1.05,
      rRadius,
      options.topColor,
      options.glowBlur > 0 ? options.glowColor : 'transparent',
      options.glowBlur > 0 ? undefined : 0,
    );
  }
}

function finalizeCanvasTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

type SignageTextureMode = 'glow' | 'physical';

/**
 * Theater 1 (IMAX Cobalt Horizon) — Reference Image 3:
 * Closed beveled royal-cobalt neon perimeter outline framing hollow electric-cyan IMAX® lettering.
 */
function createImaxCobaltNeonTexture(
  screenSide: ScreenSide,
  mode: SignageTextureMode = 'glow',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, TEX_W, TEX_H);

  // Normalized polygon coordinates (uFromScreen, vFromTop)
  const polyUV: [number, number][] = [
    [0.035, 0.22], // front top corner near screen
    [0.965, 0.055], // rear top corner
    [0.965, 0.25], // rear upper chamfer corner
    [0.57, 0.845], // bottom bend point clearing stadium seats
    [0.035, 0.845], // front bottom corner near screen
  ];

  const traceFrame = () => {
    ctx.beginPath();
    polyUV.forEach(([u, v], i) => {
      const px = toCanvasX(u, screenSide);
      const py = toCanvasY(v);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
  };

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (mode === 'glow') {
    traceFrame();
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.34)';
    ctx.lineWidth = 30;
    ctx.shadowColor = '#2563eb';
    ctx.shadowBlur = 28;
    ctx.stroke();

    traceFrame();
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 12;
    ctx.shadowColor = '#2563eb';
    ctx.shadowBlur = 14;
    ctx.stroke();

    traceFrame();
    ctx.strokeStyle = '#bfdbfe';
    ctx.lineWidth = 4.2;
    ctx.shadowColor = '#60a5fa';
    ctx.shadowBlur = 5;
    ctx.stroke();
  } else {
    traceFrame();
    ctx.strokeStyle = '#3b4a62';
    ctx.lineWidth = 11;
    ctx.stroke();

    traceFrame();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4.2;
    ctx.stroke();
  }
  ctx.restore();

  // Centered Electric-Cyan (#22d3ee) hollow neon IMAX® (or crisp brushed satin-silver housing when unlit)
  const logoCenterU = 0.295;
  const logoCenterX = toCanvasX(logoCenterU, screenSide);
  const logoCenterY = toCanvasY(0.555);
  drawHollowImaxWordmark(
    ctx,
    logoCenterX,
    logoCenterY,
    TEX_W * 0.39,
    TEX_H * 0.37,
    mode === 'glow'
      ? {
          haloColor: 'rgba(34, 211, 238, 0.34)',
          haloBlur: 26,
          haloWidth: 24,
          midColor: '#22d3ee',
          midBlur: 12,
          midWidth: 11,
          coreColor: '#cffafe',
          coreWidth: 3.6,
          coreBlur: 3,
          registered: true,
        }
      : {
          haloColor: 'transparent',
          haloBlur: 0,
          haloWidth: 0,
          midColor: '#52657d',
          midBlur: 0,
          midWidth: 10.5,
          coreColor: '#cbd5e1',
          coreWidth: 4.0,
          coreBlur: 0,
          registered: true,
        },
  );

  return finalizeCanvasTexture(canvas);
}

/**
 * Theater 2 (IMAX Polar Aurora) — Reference Image 2:
 * Giant hollow outlined ice-white IMAX lettering (cobalt halo), top dashed LED bar row,
 * vertical front-margin short dash column, and 3 stepped lower dashed LED rows above stadium tiers.
 */
function createImaxAuroraDashedTexture(
  screenSide: ScreenSide,
  mode: SignageTextureMode = 'glow',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, TEX_W, TEX_H);

  const drawGlowDash = (x0: number, x1: number, cy: number, thickness: number) => {
    const left = Math.min(x0, x1);
    const w = Math.max(4, Math.abs(x1 - x0));
    const r = thickness * 0.48;

    ctx.save();
    if (mode === 'glow') {
      // Cobalt outer halo
      ctx.fillStyle = 'rgba(37, 99, 235, 0.55)';
      ctx.shadowColor = '#2563eb';
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.roundRect(left - 2, cy - thickness * 0.72, w + 4, thickness * 1.44, r * 1.4);
      ctx.fill();

      // Ice-white (#f0f9ff) luminous fixture bar
      ctx.fillStyle = '#f0f9ff';
      ctx.shadowColor = '#93c5fd';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.roundRect(left, cy - thickness * 0.5, w, thickness, r);
      ctx.fill();

      // Bright center filament
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(left + 2, cy - thickness * 0.24, Math.max(2, w - 4), thickness * 0.48, r * 0.6);
      ctx.fill();
    } else {
      // Unlit physical frosted-acrylic LED bar housing
      ctx.fillStyle = '#5b687c';
      ctx.beginPath();
      ctx.roundRect(left, cy - thickness * 0.5, w, thickness, r);
      ctx.fill();

      ctx.fillStyle = '#a8b4c4';
      ctx.beginPath();
      ctx.roundRect(left + 2, cy - thickness * 0.24, Math.max(2, w - 4), thickness * 0.48, r * 0.6);
      ctx.fill();
    }
    ctx.restore();
  };

  // Rhythmic horizontal LED dash cadence matching Reference Image 2
  const dashPattern = [0.068, 0.044, 0.022, 0.056, 0.028, 0.064, 0.02, 0.048, 0.062, 0.026, 0.054, 0.044, 0.06];
  const gapU = 0.015;

  const drawDashedRow = (uStart: number, uEnd: number, vPos: number, thicknessPx: number, seedShift: number) => {
    const cy = toCanvasY(vPos);
    let cursor = uStart;
    let idx = seedShift;
    while (cursor < uEnd - 0.012) {
      const segLen = Math.min(dashPattern[idx % dashPattern.length], uEnd - cursor);
      if (segLen >= 0.014) {
        const pxA = toCanvasX(cursor, screenSide);
        const pxB = toCanvasX(cursor + segLen, screenSide);
        drawGlowDash(pxA, pxB, cy, thicknessPx);
      }
      cursor += segLen + gapU;
      idx++;
    }
  };

  // 1. Vertical column of short horizontal dashes near screen margin
  const colCount = 9;
  for (let i = 0; i < colCount; i++) {
    const v = THREE.MathUtils.lerp(0.11, 0.87, i / (colCount - 1));
    const pxA = toCanvasX(0.014, screenSide);
    const pxB = toCanvasX(0.036, screenSide);
    drawGlowDash(pxA, pxB, toCanvasY(v), 15);
  }

  // 2. Top continuous dashed row
  drawDashedRow(0.065, 0.97, 0.13, 18, 0);

  // 3. Giant Hollow Outlined IMAX Block Letters
  const logoCenterU = 0.515;
  drawHollowImaxWordmark(
    ctx,
    toCanvasX(logoCenterU, screenSide),
    toCanvasY(0.415),
    TEX_W * 0.8,
    TEX_H * 0.4,
    mode === 'glow'
      ? {
          haloColor: 'rgba(37, 99, 235, 0.46)',
          haloBlur: 24,
          haloWidth: 20,
          midColor: '#60a5fa',
          midBlur: 10,
          midWidth: 9.5,
          coreColor: '#f0f9ff',
          coreWidth: 5.5,
          coreBlur: 3,
          registered: false,
        }
      : {
          haloColor: 'transparent',
          haloBlur: 0,
          haloWidth: 0,
          midColor: '#56647a',
          midBlur: 0,
          midWidth: 9.5,
          coreColor: '#cbd5e1',
          coreWidth: 5.5,
          coreBlur: 0,
          registered: false,
        },
  );

  // 4. Three stepped horizontal dashed rows beneath IMAX clearing stadium slope
  drawDashedRow(0.065, 0.91, 0.685, 16, 2);
  drawDashedRow(0.065, 0.68, 0.778, 15, 5);
  drawDashedRow(0.065, 0.44, 0.87, 14, 1);

  return finalizeCanvasTexture(canvas);
}

/**
 * Theater 3 (IMAX Obsidian Amber) — Reference Image 1:
 * Two continuous bent warm-amber (#f59e0b / #fef3c7) linear LED bars framing
 * a solid cool ice-white / soft-cyan (#e0f2fe / #22d3ee) IMAX® wordmark near the screen.
 */
function createImaxObsidianAmberTexture(
  screenSide: ScreenSide,
  mode: SignageTextureMode = 'glow',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, TEX_W, TEX_H);

  const topLineUV: [number, number][] = [
    [0.028, 0.125],
    [0.145, 0.085],
    [0.69, 0.205],
    [0.972, 0.145],
  ];

  const botLineUV: [number, number][] = [
    [0.028, 0.865],
    [0.425, 0.865],
    [0.972, 0.28],
  ];

  const strokeBentAmberBar = (pts: [number, number][]) => {
    const trace = () => {
      ctx.beginPath();
      pts.forEach(([u, v], idx) => {
        const px = toCanvasX(u, screenSide);
        const py = toCanvasY(v);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
    };

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (mode === 'glow') {
      trace();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.36)';
      ctx.lineWidth = 30;
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 28;
      ctx.stroke();

      trace();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 13;
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 12;
      ctx.stroke();

      trace();
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 5;
      ctx.shadowColor = '#fde68a';
      ctx.shadowBlur = 5;
      ctx.stroke();
    } else {
      trace();
      ctx.strokeStyle = '#6b635a';
      ctx.lineWidth = 12;
      ctx.stroke();

      trace();
      ctx.strokeStyle = '#a8a29e';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    ctx.restore();
  };

  strokeBentAmberBar(topLineUV);
  strokeBentAmberBar(botLineUV);

  // Bold solid cool ice-white / soft-cyan IMAX® above horizontal segment near screen
  drawSolidImaxWordmark(
    ctx,
    toCanvasX(0.228, screenSide),
    toCanvasY(0.675),
    TEX_W * 0.325,
    TEX_H * 0.245,
    mode === 'glow'
      ? {
          topColor: '#ffffff',
          botColor: '#bae6fd',
          midStopColor: '#f0f9ff',
          glowColor: '#22d3ee',
          glowBlur: 18,
          edgeColor: '#a5f3fc',
          registered: true,
        }
      : {
          topColor: '#cbd5e1',
          botColor: '#7c8b9e',
          midStopColor: '#94a3b8',
          glowColor: 'transparent',
          glowBlur: 0,
          edgeColor: '#e2e8f0',
          registered: true,
        },
  );

  return finalizeCanvasTexture(canvas);
}

/**
 * Helper building a 3D recessed channel rail segment along a side wall between two Z-Y points.
 */
const SideWallRail: React.FC<{
  x: number;
  startZY: [number, number];
  endZY: [number, number];
  thickness: number;
  depth: number;
  material: THREE.Material;
}> = ({ x, startZY, endZY, thickness, depth, material }) => {
  const dz = endZY[0] - startZY[0];
  const dy = endZY[1] - startZY[1];
  const length = Math.hypot(dz, dy);
  if (length < 0.02) return null;
  const midZ = (startZY[0] + endZY[0]) * 0.5;
  const midY = (startZY[1] + endZY[1]) * 0.5;
  const rotX = -Math.atan2(dy, dz);
  return (
    <mesh position={[x, midY, midZ]} rotation={[rotX, 0, 0]} material={material}>
      <boxGeometry args={[depth, thickness, length]} />
    </mesh>
  );
};

// ============================================================================
// THEATER 1: IMAX Cobalt Horizon (Image 3 — Cobalt Bevel Frame + Cyan Hollow IMAX®)
// ============================================================================
export const ImaxCobaltSideWalls: React.FC<ImaxWallDesignProps> = ({
  config,
  topTierY,
  lightFactor,
  isShowStarted = false,
  screenBounceUniforms,
}) => {
  const { auditoriumWidth: W, auditoriumLength: L, auditoriumHeight: H } = config;
  const frontZ = -L / 2;
  const backZ = L / 2;

  const panelZFront = frontZ + 1.55;
  const panelZRear = backZ - 4.2;
  const panelSpanZ = panelZRear - panelZFront;
  const panelCenterZ = (panelZFront + panelZRear) * 0.5;
  const panelYBot = 3.15;
  const panelYTop = Math.min(H - 1.9, Math.max(topTierY + 2.85, 10.65));
  const panelSpanY = panelYTop - panelYBot;
  const panelCenterY = (panelYBot + panelYTop) * 0.5;

  const resources = useMemo(() => {
    const texLeftPhysical = createImaxCobaltNeonTexture('right', 'physical');
    const texRightPhysical = createImaxCobaltNeonTexture('left', 'physical');
    const texLeftGlow = createImaxCobaltNeonTexture('right', 'glow'); // left wall faces +X -> screen is on right
    const texRightGlow = createImaxCobaltNeonTexture('left', 'glow'); // right wall faces -X -> screen is on left

    const obsidianPanelMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#0c1018',
        roughness: 0.9,
        metalness: 0.03,
      }),
      screenBounceUniforms,
    );
    const charcoalPanelMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#131823',
        roughness: 0.88,
        metalness: 0.04,
      }),
      screenBounceUniforms,
    );
    const navyDadoMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#13213c',
        roughness: 0.86,
        metalness: 0.05,
      }),
      screenBounceUniforms,
    );
    const revealTrimMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#07090f',
        roughness: 0.5,
        metalness: 0.45,
      }),
      screenBounceUniforms,
    );

    const makePhysicalSignMat = (tex: THREE.CanvasTexture) =>
      applyScreenBounceToMaterial(
        new THREE.MeshStandardMaterial({
          map: tex,
          color: '#ffffff',
          emissive: '#000000',
          emissiveIntensity: 0,
          roughness: 0.34,
          metalness: 0.28,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        }),
        screenBounceUniforms,
      );

    const makeNeonGlowMat = (tex: THREE.CanvasTexture) =>
      new THREE.MeshStandardMaterial({
        map: tex,
        emissive: '#ffffff',
        emissiveMap: tex,
        emissiveIntensity: 1.75,
        roughness: 0.25,
        metalness: 0.0,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        toneMapped: false,
      });

    const leftPhysicalMat = makePhysicalSignMat(texLeftPhysical);
    const rightPhysicalMat = makePhysicalSignMat(texRightPhysical);
    const leftGlowMat = makeNeonGlowMat(texLeftGlow);
    const rightGlowMat = makeNeonGlowMat(texRightGlow);

    const rearCoveCoreMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#475569',
        emissive: '#2563eb',
        emissiveIntensity: 1.55,
        roughness: 0.28,
        metalness: 0.2,
        toneMapped: false,
      }),
      screenBounceUniforms,
    );

    return {
      texLeftPhysical,
      texRightPhysical,
      texLeftGlow,
      texRightGlow,
      obsidianPanelMat,
      charcoalPanelMat,
      navyDadoMat,
      revealTrimMat,
      leftPhysicalMat,
      rightPhysicalMat,
      leftGlowMat,
      rightGlowMat,
      rearCoveCoreMat,
    };
  }, [screenBounceUniforms]);

  const glowFactorRef = useRef(isShowStarted ? 0 : lightFactor);

  useEffect(() => {
    const initial = isShowStarted ? 0 : lightFactor;
    glowFactorRef.current = initial;
    const isGlowVisible = initial > 0.002;
    resources.leftGlowMat.emissiveIntensity = initial * 1.78;
    resources.rightGlowMat.emissiveIntensity = initial * 1.78;
    resources.leftGlowMat.opacity = initial > 0 ? Math.min(1, initial * 1.15) : 0;
    resources.rightGlowMat.opacity = initial > 0 ? Math.min(1, initial * 1.15) : 0;
    resources.leftGlowMat.visible = isGlowVisible;
    resources.rightGlowMat.visible = isGlowVisible;
    resources.rearCoveCoreMat.emissiveIntensity = initial * 1.55;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resources]);

  useFrame((_, delta) => {
    const target = isShowStarted ? 0 : lightFactor;
    const next = THREE.MathUtils.damp(
      glowFactorRef.current,
      target,
      target <= 0.005 ? 7.5 : 3.2,
      Math.min(delta, 0.1),
    );
    const g = next < 0.003 && target <= 0.003 ? 0 : next;
    glowFactorRef.current = g;
    const isGlowVisible = g > 0.002;
    const glowOpacity = g > 0 ? Math.min(1, g * 1.15) : 0;
    resources.leftGlowMat.emissiveIntensity = g * 1.78;
    resources.rightGlowMat.emissiveIntensity = g * 1.78;
    resources.leftGlowMat.opacity = glowOpacity;
    resources.rightGlowMat.opacity = glowOpacity;
    resources.leftGlowMat.visible = isGlowVisible;
    resources.rightGlowMat.visible = isGlowVisible;
    resources.rearCoveCoreMat.emissiveIntensity = g * 1.55;
  });

  useEffect(() => {
    return () => {
      resources.texLeftPhysical.dispose();
      resources.texRightPhysical.dispose();
      resources.texLeftGlow.dispose();
      resources.texRightGlow.dispose();
      resources.obsidianPanelMat.dispose();
      resources.charcoalPanelMat.dispose();
      resources.navyDadoMat.dispose();
      resources.revealTrimMat.dispose();
      resources.leftPhysicalMat.dispose();
      resources.rightPhysicalMat.dispose();
      resources.leftGlowMat.dispose();
      resources.rightGlowMat.dispose();
      resources.rearCoveCoreMat.dispose();
    };
  }, [resources]);

  // Frame rail Z-Y points matching the neon border vertices for subtle 3D physical bezel depth
  const framePolyZY: [number, number][] = useMemo(() => {
    const uvPts: [number, number][] = [
      [0.035, 0.22],
      [0.965, 0.055],
      [0.965, 0.25],
      [0.57, 0.845],
      [0.035, 0.845],
    ];
    return uvPts.map(([u, v]) => [
      THREE.MathUtils.lerp(panelZFront, panelZRear, u),
      THREE.MathUtils.lerp(panelYTop, panelYBot, v),
    ]);
  }, [panelZFront, panelZRear, panelYBot, panelYTop]);

  const bayCount = 6;
  const baySpan = (L - 1.4) / bayCount;
  const boothWinW = Math.min(4.8, W * 0.42);
  const wingMinAbsX = boothWinW * 0.5 + 0.34;
  const wingMaxAbsX = W * 0.5 - 0.34;
  const wingW = Math.max(1.2, wingMaxAbsX - wingMinAbsX);

  return (
    <group>
      {([-1, 1] as const).map((side) => {
        const wallX = side * (W / 2 - 0.21);
        const inDir = -side;
        const physicalMat = side === -1 ? resources.leftPhysicalMat : resources.rightPhysicalMat;
        const glowMat = side === -1 ? resources.leftGlowMat : resources.rightGlowMat;
        const planeRotY = side === -1 ? Math.PI / 2 : -Math.PI / 2;

        return (
          <group key={`imax-cobalt-neon-wall-${side}`}>
            {/* Matte Obsidian Full Acoustic Wall Backing */}
            <mesh position={[wallX + inDir * 0.014, H * 0.5, 0]} material={resources.obsidianPanelMat} receiveShadow>
              <boxGeometry args={[0.032, H * 0.96, L * 0.96]} />
            </mesh>

            {/* Clean Architectural Matte Acoustic Bays + Subtle Navy Dado Strip */}
            {Array.from({ length: bayCount }).map((_, bi) => {
              const bz = frontZ + 0.7 + (bi + 0.5) * baySpan;
              return (
                <group key={`cobalt-bay-${side}-${bi}`}>
                  <mesh
                    position={[wallX + inDir * 0.032, H * 0.5, bz]}
                    material={bi % 2 === 0 ? resources.obsidianPanelMat : resources.charcoalPanelMat}
                    receiveShadow
                  >
                    <boxGeometry args={[0.02, H * 0.9, baySpan - 0.06]} />
                  </mesh>
                  {bi > 0 && (
                    <mesh
                      position={[wallX + inDir * 0.025, H * 0.5, bz - baySpan * 0.5]}
                      material={resources.revealTrimMat}
                    >
                      <boxGeometry args={[0.036, H * 0.92, 0.045]} />
                    </mesh>
                  )}
                </group>
              );
            })}

            {/* Lower Navy Architectural Wainscot Rail Matching Seat Palette */}
            <mesh position={[wallX + inDir * 0.044, 1.45, 0]} material={resources.navyDadoMat} receiveShadow>
              <boxGeometry args={[0.026, 2.5, L * 0.94]} />
            </mesh>

            {/* 3D Satin-Black Recessed Bezel Housing Behind Neon Frame Edges */}
            {framePolyZY.map((pt, pi) => {
              const next = framePolyZY[(pi + 1) % framePolyZY.length];
              return (
                <SideWallRail
                  key={`cobalt-bezel-${side}-${pi}`}
                  x={wallX + inDir * 0.056}
                  startZY={pt}
                  endZY={next}
                  thickness={0.11}
                  depth={0.03}
                  material={resources.revealTrimMat}
                />
              );
            })}

            {/* Physical Unlit Brushed-Satin IMAX® Words & Frame Housing (Always Stays Mounted) */}
            <mesh
              position={[wallX + inDir * 0.075, panelCenterY, panelCenterZ]}
              rotation={[0, planeRotY, 0]}
              material={physicalMat}
              renderOrder={2}
            >
              <planeGeometry args={[panelSpanZ, panelSpanY]} />
            </mesh>

            {/* Internal Royal-Cobalt & Electric-Cyan LED Glow Layer (Turns 100% Off During Show) */}
            <mesh
              position={[wallX + inDir * 0.08, panelCenterY, panelCenterZ]}
              rotation={[0, planeRotY, 0]}
              material={glowMat}
              renderOrder={3}
            >
              <planeGeometry args={[panelSpanZ, panelSpanY]} />
            </mesh>
          </group>
        );
      })}

      {/* Cohesive Clean Matte-Obsidian Rear Wall Acoustic Wings Flanking Booth */}
      <group position={[0, 0, backZ - 0.2]}>
        {([-1, 1] as const).map((wSide) => {
          const wingCx = wSide * (wingMinAbsX + wingW * 0.5);
          return (
            <group key={`imax-cobalt-rear-wing-${wSide}`}>
              <mesh position={[wingCx, H * 0.5, 0.015]} material={resources.obsidianPanelMat} receiveShadow>
                <boxGeometry args={[wingW, H * 0.92, 0.04]} />
              </mesh>
              <mesh position={[wingCx, topTierY + 0.55, 0.042]} material={resources.rearCoveCoreMat}>
                <boxGeometry args={[wingW * 0.84, 0.032, 0.018]} />
              </mesh>
            </group>
          );
        })}
      </group>
    </group>
  );
};

// ============================================================================
// THEATER 2: IMAX Polar Aurora (Image 2 — Slate/Indigo + Giant Hollow IMAX & Dashed LED Rows)
// ============================================================================
export const ImaxAuroraSideWalls: React.FC<ImaxWallDesignProps> = ({
  config,
  topTierY,
  lightFactor,
  isShowStarted = false,
  screenBounceUniforms,
}) => {
  const { auditoriumWidth: W, auditoriumLength: L, auditoriumHeight: H } = config;
  const frontZ = -L / 2;
  const backZ = L / 2;

  const panelZFront = frontZ + 1.25;
  const panelZRear = backZ - 3.3;
  const panelSpanZ = panelZRear - panelZFront;
  const panelCenterZ = (panelZFront + panelZRear) * 0.5;
  const panelYBot = 3.25;
  const panelYTop = Math.min(H - 1.65, Math.max(topTierY + 3.45, 11.45));
  const panelSpanY = panelYTop - panelYBot;
  const panelCenterY = (panelYBot + panelYTop) * 0.5;

  const resources = useMemo(() => {
    const texLeftPhysical = createImaxAuroraDashedTexture('right', 'physical');
    const texRightPhysical = createImaxAuroraDashedTexture('left', 'physical');
    const texLeftGlow = createImaxAuroraDashedTexture('right', 'glow');
    const texRightGlow = createImaxAuroraDashedTexture('left', 'glow');

    const indigoPanelMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#1b2136',
        roughness: 0.88,
        metalness: 0.04,
      }),
      screenBounceUniforms,
    );
    const slateGreyPanelMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#2c3446',
        roughness: 0.86,
        metalness: 0.05,
      }),
      screenBounceUniforms,
    );
    const brushedAluminumMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#404856',
        roughness: 0.32,
        metalness: 0.82,
      }),
      screenBounceUniforms,
    );
    const recessedSeamMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#0b0e17',
        roughness: 0.72,
        metalness: 0.15,
      }),
      screenBounceUniforms,
    );

    const makePhysicalSignMat = (tex: THREE.CanvasTexture) =>
      applyScreenBounceToMaterial(
        new THREE.MeshStandardMaterial({
          map: tex,
          color: '#ffffff',
          emissive: '#000000',
          emissiveIntensity: 0,
          roughness: 0.34,
          metalness: 0.28,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        }),
        screenBounceUniforms,
      );

    const makeGlowDisplayMat = (tex: THREE.CanvasTexture) =>
      new THREE.MeshStandardMaterial({
        map: tex,
        emissive: '#ffffff',
        emissiveMap: tex,
        emissiveIntensity: 1.72,
        roughness: 0.24,
        metalness: 0.0,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        toneMapped: false,
      });

    const leftPhysicalMat = makePhysicalSignMat(texLeftPhysical);
    const rightPhysicalMat = makePhysicalSignMat(texRightPhysical);
    const leftGlowMat = makeGlowDisplayMat(texLeftGlow);
    const rightGlowMat = makeGlowDisplayMat(texRightGlow);

    return {
      texLeftPhysical,
      texRightPhysical,
      texLeftGlow,
      texRightGlow,
      indigoPanelMat,
      slateGreyPanelMat,
      brushedAluminumMat,
      recessedSeamMat,
      leftPhysicalMat,
      rightPhysicalMat,
      leftGlowMat,
      rightGlowMat,
    };
  }, [screenBounceUniforms]);

  const glowFactorRef = useRef(isShowStarted ? 0 : lightFactor);

  useEffect(() => {
    const initial = isShowStarted ? 0 : lightFactor;
    glowFactorRef.current = initial;
    const isGlowVisible = initial > 0.002;
    resources.leftGlowMat.emissiveIntensity = initial * 1.72;
    resources.rightGlowMat.emissiveIntensity = initial * 1.72;
    resources.leftGlowMat.opacity = initial > 0 ? Math.min(1, initial * 1.15) : 0;
    resources.rightGlowMat.opacity = initial > 0 ? Math.min(1, initial * 1.15) : 0;
    resources.leftGlowMat.visible = isGlowVisible;
    resources.rightGlowMat.visible = isGlowVisible;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resources]);

  useFrame((_, delta) => {
    const target = isShowStarted ? 0 : lightFactor;
    const next = THREE.MathUtils.damp(
      glowFactorRef.current,
      target,
      target <= 0.005 ? 7.5 : 3.2,
      Math.min(delta, 0.1),
    );
    const g = next < 0.003 && target <= 0.003 ? 0 : next;
    glowFactorRef.current = g;
    const isGlowVisible = g > 0.002;
    const glowOpacity = g > 0 ? Math.min(1, g * 1.15) : 0;
    resources.leftGlowMat.emissiveIntensity = g * 1.72;
    resources.rightGlowMat.emissiveIntensity = g * 1.72;
    resources.leftGlowMat.opacity = glowOpacity;
    resources.rightGlowMat.opacity = glowOpacity;
    resources.leftGlowMat.visible = isGlowVisible;
    resources.rightGlowMat.visible = isGlowVisible;
  });

  useEffect(() => {
    return () => {
      resources.texLeftPhysical.dispose();
      resources.texRightPhysical.dispose();
      resources.texLeftGlow.dispose();
      resources.texRightGlow.dispose();
      resources.indigoPanelMat.dispose();
      resources.slateGreyPanelMat.dispose();
      resources.brushedAluminumMat.dispose();
      resources.recessedSeamMat.dispose();
      resources.leftPhysicalMat.dispose();
      resources.rightPhysicalMat.dispose();
      resources.leftGlowMat.dispose();
      resources.rightGlowMat.dispose();
    };
  }, [resources]);

  const bayCount = 5;
  const baySpan = (L - 1.4) / bayCount;

  return (
    <group>
      {([-1, 1] as const).map((side) => {
        const wallX = side * (W / 2 - 0.21);
        const inDir = -side;
        const physicalMat = side === -1 ? resources.leftPhysicalMat : resources.rightPhysicalMat;
        const glowMat = side === -1 ? resources.leftGlowMat : resources.rightGlowMat;
        const planeRotY = side === -1 ? Math.PI / 2 : -Math.PI / 2;

        return (
          <group key={`imax-aurora-dashed-wall-${side}`}>
            {/* Deep Indigo-Charcoal Continuous Wall Backing */}
            <mesh position={[wallX + inDir * 0.014, H * 0.5, 0]} material={resources.indigoPanelMat} receiveShadow>
              <boxGeometry args={[0.032, H * 0.96, L * 0.96]} />
            </mesh>

            {/* Alternating Matte Indigo & Slate-Grey Acoustic Fabric Bays with Brushed Dark-Aluminum Vertical Mullions */}
            {Array.from({ length: bayCount }).map((_, bi) => {
              const bz = frontZ + 0.7 + (bi + 0.5) * baySpan;
              return (
                <group key={`aurora-bay-${side}-${bi}`}>
                  <mesh
                    position={[wallX + inDir * 0.036, H * 0.5, bz]}
                    material={bi % 2 === 0 ? resources.indigoPanelMat : resources.slateGreyPanelMat}
                    receiveShadow
                  >
                    <boxGeometry args={[0.024, H * 0.9, baySpan - 0.07]} />
                  </mesh>
                  {bi > 0 && (
                    <mesh
                      position={[wallX + inDir * 0.044, H * 0.5, bz - baySpan * 0.5]}
                      material={resources.brushedAluminumMat}
                    >
                      <boxGeometry args={[0.022, H * 0.9, 0.042]} />
                    </mesh>
                  )}
                </group>
              );
            })}

            {/* Upper & Lower Brushed Dark-Aluminum Cornice Trim Framing the Light Sign Band */}
            <mesh position={[wallX + inDir * 0.056, panelYTop + 0.14, panelCenterZ]} material={resources.brushedAluminumMat}>
              <boxGeometry args={[0.032, 0.048, panelSpanZ + 0.4]} />
            </mesh>
            <mesh position={[wallX + inDir * 0.056, 2.75, 0]} material={resources.brushedAluminumMat}>
              <boxGeometry args={[0.034, 0.052, L * 0.94]} />
            </mesh>

            {/* Recessed Shadow Backing Band Behind Signage */}
            <mesh position={[wallX + inDir * 0.052, panelCenterY, panelCenterZ]} material={resources.recessedSeamMat}>
              <boxGeometry args={[0.01, panelSpanY + 0.12, panelSpanZ + 0.18]} />
            </mesh>

            {/* Physical Unlit Brushed-Satin IMAX Letters & Frosted Dash Bars (Always Stays Mounted) */}
            <mesh
              position={[wallX + inDir * 0.071, panelCenterY, panelCenterZ]}
              rotation={[0, planeRotY, 0]}
              material={physicalMat}
              renderOrder={2}
            >
              <planeGeometry args={[panelSpanZ, panelSpanY]} />
            </mesh>

            {/* Internal Ice-White & Cobalt LED Glow Layer (Turns 100% Off During Show) */}
            <mesh
              position={[wallX + inDir * 0.076, panelCenterY, panelCenterZ]}
              rotation={[0, planeRotY, 0]}
              material={glowMat}
              renderOrder={3}
            >
              <planeGeometry args={[panelSpanZ, panelSpanY]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};

// ============================================================================
// THEATER 3: IMAX Obsidian Amber (Image 1 — Graphite/Teal + Bent Warm-Amber Bars & Solid IMAX®)
// ============================================================================
export const ImaxSolarSideWalls: React.FC<ImaxWallDesignProps> = ({
  config,
  topTierY,
  lightFactor,
  isShowStarted = false,
  screenBounceUniforms,
}) => {
  const { auditoriumWidth: W, auditoriumLength: L, auditoriumHeight: H } = config;
  const frontZ = -L / 2;
  const backZ = L / 2;

  const panelZFront = frontZ + 1.35;
  const panelZRear = backZ - 2.9;
  const panelSpanZ = panelZRear - panelZFront;
  const panelCenterZ = (panelZFront + panelZRear) * 0.5;
  const panelYBot = 3.25;
  const panelYTop = Math.min(H - 1.85, Math.max(topTierY + 3.45, 12.15));
  const panelSpanY = panelYTop - panelYBot;
  const panelCenterY = (panelYBot + panelYTop) * 0.5;

  const resources = useMemo(() => {
    const texLeftPhysical = createImaxObsidianAmberTexture('right', 'physical');
    const texRightPhysical = createImaxObsidianAmberTexture('left', 'physical');
    const texLeftGlow = createImaxObsidianAmberTexture('right', 'glow');
    const texRightGlow = createImaxObsidianAmberTexture('left', 'glow');

    const graphiteMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#171a21',
        roughness: 0.9,
        metalness: 0.03,
      }),
      screenBounceUniforms,
    );
    const oceanTealMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#113f4b',
        roughness: 0.87,
        metalness: 0.05,
      }),
      screenBounceUniforms,
    );
    const shadowGapMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#080a0e',
        roughness: 0.55,
        metalness: 0.35,
      }),
      screenBounceUniforms,
    );

    const makePhysicalSignMat = (tex: THREE.CanvasTexture) =>
      applyScreenBounceToMaterial(
        new THREE.MeshStandardMaterial({
          map: tex,
          color: '#ffffff',
          emissive: '#000000',
          emissiveIntensity: 0,
          roughness: 0.32,
          metalness: 0.28,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        }),
        screenBounceUniforms,
      );

    const makeGlowDisplayMat = (tex: THREE.CanvasTexture) =>
      new THREE.MeshStandardMaterial({
        map: tex,
        emissive: '#ffffff',
        emissiveMap: tex,
        emissiveIntensity: 1.78,
        roughness: 0.22,
        metalness: 0.0,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        toneMapped: false,
      });

    const leftPhysicalMat = makePhysicalSignMat(texLeftPhysical);
    const rightPhysicalMat = makePhysicalSignMat(texRightPhysical);
    const leftGlowMat = makeGlowDisplayMat(texLeftGlow);
    const rightGlowMat = makeGlowDisplayMat(texRightGlow);

    return {
      texLeftPhysical,
      texRightPhysical,
      texLeftGlow,
      texRightGlow,
      graphiteMat,
      oceanTealMat,
      shadowGapMat,
      leftPhysicalMat,
      rightPhysicalMat,
      leftGlowMat,
      rightGlowMat,
    };
  }, [screenBounceUniforms]);

  const glowFactorRef = useRef(isShowStarted ? 0 : lightFactor);

  useEffect(() => {
    const initial = isShowStarted ? 0 : lightFactor;
    glowFactorRef.current = initial;
    const isGlowVisible = initial > 0.002;
    resources.leftGlowMat.emissiveIntensity = initial * 1.78;
    resources.rightGlowMat.emissiveIntensity = initial * 1.78;
    resources.leftGlowMat.opacity = initial > 0 ? Math.min(1, initial * 1.15) : 0;
    resources.rightGlowMat.opacity = initial > 0 ? Math.min(1, initial * 1.15) : 0;
    resources.leftGlowMat.visible = isGlowVisible;
    resources.rightGlowMat.visible = isGlowVisible;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resources]);

  useFrame((_, delta) => {
    const target = isShowStarted ? 0 : lightFactor;
    const next = THREE.MathUtils.damp(
      glowFactorRef.current,
      target,
      target <= 0.005 ? 7.5 : 3.2,
      Math.min(delta, 0.1),
    );
    const g = next < 0.003 && target <= 0.003 ? 0 : next;
    glowFactorRef.current = g;
    const isGlowVisible = g > 0.002;
    const glowOpacity = g > 0 ? Math.min(1, g * 1.15) : 0;
    resources.leftGlowMat.emissiveIntensity = g * 1.78;
    resources.rightGlowMat.emissiveIntensity = g * 1.78;
    resources.leftGlowMat.opacity = glowOpacity;
    resources.rightGlowMat.opacity = glowOpacity;
    resources.leftGlowMat.visible = isGlowVisible;
    resources.rightGlowMat.visible = isGlowVisible;
  });

  useEffect(() => {
    return () => {
      resources.texLeftPhysical.dispose();
      resources.texRightPhysical.dispose();
      resources.texLeftGlow.dispose();
      resources.texRightGlow.dispose();
      resources.graphiteMat.dispose();
      resources.oceanTealMat.dispose();
      resources.shadowGapMat.dispose();
      resources.leftPhysicalMat.dispose();
      resources.rightPhysicalMat.dispose();
      resources.leftGlowMat.dispose();
      resources.rightGlowMat.dispose();
    };
  }, [resources]);

  const topRailPts: [number, number][] = useMemo(
    () =>
      (
        [
          [0.028, 0.125],
          [0.145, 0.085],
          [0.69, 0.205],
          [0.972, 0.145],
        ] as [number, number][]
      ).map(([u, v]) => [
        THREE.MathUtils.lerp(panelZFront, panelZRear, u),
        THREE.MathUtils.lerp(panelYTop, panelYBot, v),
      ]),
    [panelZFront, panelZRear, panelYBot, panelYTop],
  );

  const botRailPts: [number, number][] = useMemo(
    () =>
      (
        [
          [0.028, 0.865],
          [0.425, 0.865],
          [0.972, 0.28],
        ] as [number, number][]
      ).map(([u, v]) => [
        THREE.MathUtils.lerp(panelZFront, panelZRear, u),
        THREE.MathUtils.lerp(panelYTop, panelYBot, v),
      ]),
    [panelZFront, panelZRear, panelYBot, panelYTop],
  );

  const bayCount = 5;
  const baySpan = (L - 1.4) / bayCount;
  const plaqueCenterZ = THREE.MathUtils.lerp(panelZFront, panelZRear, 0.228);
  const plaqueCenterY = THREE.MathUtils.lerp(panelYTop, panelYBot, 0.675);

  return (
    <group>
      {([-1, 1] as const).map((side) => {
        const wallX = side * (W / 2 - 0.21);
        const inDir = -side;
        const physicalMat = side === -1 ? resources.leftPhysicalMat : resources.rightPhysicalMat;
        const glowMat = side === -1 ? resources.leftGlowMat : resources.rightGlowMat;
        const planeRotY = side === -1 ? Math.PI / 2 : -Math.PI / 2;

        return (
          <group key={`imax-solar-bent-wall-${side}`}>
            {/* Satin-Black Shadow-Gap Full Backing Plane */}
            <mesh position={[wallX + inDir * 0.014, H * 0.5, 0]} material={resources.shadowGapMat} receiveShadow>
              <boxGeometry args={[0.03, H * 0.96, L * 0.96]} />
            </mesh>

            {/* Matte Graphite-Black Upper Acoustic Bays + Deep Ocean-Teal Lower Architectural Bays */}
            {Array.from({ length: bayCount }).map((_, bi) => {
              const bz = frontZ + 0.7 + (bi + 0.5) * baySpan;
              return (
                <group key={`solar-bay-${side}-${bi}`}>
                  <mesh
                    position={[wallX + inDir * 0.034, H * 0.57, bz]}
                    material={bi % 2 === 1 ? resources.oceanTealMat : resources.graphiteMat}
                    receiveShadow
                  >
                    <boxGeometry args={[0.022, H * 0.76, baySpan - 0.065]} />
                  </mesh>
                  <mesh
                    position={[wallX + inDir * 0.038, 1.45, bz]}
                    material={resources.oceanTealMat}
                    receiveShadow
                  >
                    <boxGeometry args={[0.026, 2.55, baySpan - 0.065]} />
                  </mesh>
                  {bi > 0 && (
                    <mesh
                      position={[wallX + inDir * 0.03, H * 0.5, bz - baySpan * 0.5]}
                      material={resources.shadowGapMat}
                    >
                      <boxGeometry args={[0.04, H * 0.92, 0.055]} />
                    </mesh>
                  )}
                </group>
              );
            })}

            {/* 3D Satin-Black Recessed LED Channel Housings Along Bent Top & Bottom Amber Bars */}
            {topRailPts.slice(0, -1).map((pt, i) => (
              <SideWallRail
                key={`solar-top-rail-${side}-${i}`}
                x={wallX + inDir * 0.056}
                startZY={pt}
                endZY={topRailPts[i + 1]}
                thickness={0.12}
                depth={0.032}
                material={resources.shadowGapMat}
              />
            ))}
            {botRailPts.slice(0, -1).map((pt, i) => (
              <SideWallRail
                key={`solar-bot-rail-${side}-${i}`}
                x={wallX + inDir * 0.056}
                startZY={pt}
                endZY={botRailPts[i + 1]}
                thickness={0.12}
                depth={0.032}
                material={resources.shadowGapMat}
              />
            ))}

            {/* Raised Matte-Graphite Backing Plaque Directly Behind Solid IMAX® Sign */}
            <mesh position={[wallX + inDir * 0.054, plaqueCenterY, plaqueCenterZ]} material={resources.graphiteMat} receiveShadow>
              <boxGeometry args={[0.028, panelSpanY * 0.34, panelSpanZ * 0.365]} />
            </mesh>

            {/* Physical Unlit Brushed-Satin IMAX® Words & Frosted Diffuser Bars (Always Stays Mounted) */}
            <mesh
              position={[wallX + inDir * 0.075, panelCenterY, panelCenterZ]}
              rotation={[0, planeRotY, 0]}
              material={physicalMat}
              renderOrder={2}
            >
              <planeGeometry args={[panelSpanZ, panelSpanY]} />
            </mesh>

            {/* Internal Warm-Amber & Ice-Cyan LED Glow Layer (Turns 100% Off During Show) */}
            <mesh
              position={[wallX + inDir * 0.08, panelCenterY, panelCenterZ]}
              rotation={[0, planeRotY, 0]}
              material={glowMat}
              renderOrder={3}
            >
              <planeGeometry args={[panelSpanZ, panelSpanY]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};

// ============================================================================
// THEATER 4: IMAX Reference 400 (Perforated Dark Wood Over 150mm Rockwool + Rear 1/3 QRD Wood Diffusers + Black Anodized Aluminum Trim)
// ============================================================================
function createPerforatedDarkWoodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Rich dark stained oak/walnut veneer base
  ctx.fillStyle = '#2a1a11';
  ctx.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x += 4) {
    const wave = Math.sin(x * 0.085) * 8 + Math.cos(x * 0.21) * 4;
    ctx.fillStyle =
      x % 12 === 0
        ? 'rgba(22, 13, 8, 0.38)'
        : x % 8 === 0
          ? 'rgba(72, 46, 28, 0.22)'
          : 'rgba(38, 23, 14, 0.25)';
    ctx.fillRect(x, 0, 3, 512);
    if (x % 16 === 0) {
      ctx.strokeStyle = 'rgba(18, 10, 6, 0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x + wave * 0.15, 0);
      ctx.quadraticCurveTo(x - wave * 0.25, 256, x + wave * 0.12, 512);
      ctx.stroke();
    }
  }

  // Acoustic circular perforation matrix exposing deep black-olive rockwool backing cavity behind veneer
  const pitch = 24;
  for (let y = pitch * 0.5; y < 512; y += pitch) {
    const rowIdx = Math.round(y / pitch);
    const xShift = rowIdx % 2 === 0 ? 0 : pitch * 0.5;
    for (let x = pitch * 0.5 + xShift; x < 512; x += pitch) {
      ctx.fillStyle = '#070807';
      ctx.beginPath();
      ctx.arc(x, y, 5.2, 0, Math.PI * 2);
      ctx.fill();

      // Subtle inner wood bevel shadow rim
      ctx.strokeStyle = 'rgba(74, 48, 30, 0.32)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(x + 0.6, y + 0.6, 5.6, Math.PI * 0.1, Math.PI * 0.9);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 3);
  tex.anisotropy = 8;
  return tex;
}

function createRockwoolAbsorberTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#181a17';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle mineral-wool fibrous matte weave behind shadow fabric scrim
  for (let i = 0; i < 6000; i++) {
    const px = (i * 89 + (i % 17) * 19) % 512;
    const py = (i * 149 + (i % 13) * 23) % 512;
    ctx.fillStyle =
      i % 5 === 0
        ? 'rgba(42, 46, 38, 0.32)'
        : i % 2 === 0
          ? 'rgba(14, 15, 13, 0.45)'
          : 'rgba(28, 30, 26, 0.35)';
    ctx.fillRect(px, py, (i % 3) + 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 4;
  return tex;
}

function createQrdOakTimberTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#382316';
  ctx.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x += 3) {
    ctx.fillStyle =
      x % 9 === 0
        ? 'rgba(24, 14, 8, 0.42)'
        : x % 6 === 0
          ? 'rgba(84, 54, 34, 0.28)'
          : 'rgba(48, 30, 19, 0.25)';
    ctx.fillRect(x, 0, 2.5, 512);
  }

  for (let y = 0; y < 512; y += 64) {
    ctx.strokeStyle = 'rgba(16, 9, 5, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.anisotropy = 8;
  return tex;
}

export const ImaxReference400SideWalls: React.FC<ImaxWallDesignProps> = ({
  config,
  topTierY,
  screenBounceUniforms,
}) => {
  const { auditoriumWidth: W, auditoriumLength: L, auditoriumHeight: H } = config;
  const frontZ = -L / 2;
  const backZ = L / 2;

  const usableZStart = frontZ + 0.55;
  const usableZEnd = backZ - 0.55;
  const usableLen = usableZEnd - usableZStart;
  const splitZ = usableZStart + usableLen * (2 / 3); // Exact front 2/3 absorbers vs rear 1/3 QRD diffusers

  const resources = useMemo(() => {
    const perfWoodTex = createPerforatedDarkWoodTexture();
    const rockwoolTex = createRockwoolAbsorberTexture();
    const qrdOakTex = createQrdOakTimberTexture();

    const matteWallBackingMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#07080a',
        roughness: 0.96,
        metalness: 0.02,
      }),
      screenBounceUniforms,
    );

    const anodizedTrimMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#111419',
        roughness: 0.28,
        metalness: 0.86,
      }),
      screenBounceUniforms,
    );

    const rockwoolMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        map: rockwoolTex,
        color: '#ffffff',
        roughness: 0.96,
        metalness: 0.01,
      }),
      screenBounceUniforms,
    );

    const perfWoodMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        map: perfWoodTex,
        color: '#ffffff',
        roughness: 0.58,
        metalness: 0.04,
      }),
      screenBounceUniforms,
    );

    const qrdWoodMat = applyScreenBounceToMaterial(
      new THREE.MeshStandardMaterial({
        map: qrdOakTex,
        color: '#ffffff',
        roughness: 0.56,
        metalness: 0.05,
      }),
      screenBounceUniforms,
    );

    return {
      perfWoodTex,
      rockwoolTex,
      qrdOakTex,
      matteWallBackingMat,
      anodizedTrimMat,
      rockwoolMat,
      perfWoodMat,
      qrdWoodMat,
    };
  }, [screenBounceUniforms]);

  useEffect(() => {
    return () => {
      resources.perfWoodTex.dispose();
      resources.rockwoolTex.dispose();
      resources.qrdOakTex.dispose();
      resources.matteWallBackingMat.dispose();
      resources.anodizedTrimMat.dispose();
      resources.rockwoolMat.dispose();
      resources.perfWoodMat.dispose();
      resources.qrdWoodMat.dispose();
    };
  }, [resources]);

  // Front 2/3: 6 alternating bays combining 150mm rockwool absorptive panels & perforated dark wood grilles
  const frontBayCount = 6;
  const frontSpan = splitZ - usableZStart;
  const frontBayW = frontSpan / frontBayCount;

  // Rear 1/3: QRD wooden diffusers built with N=7 quadratic residue well sequence [0, 1, 4, 2, 2, 4, 1]
  const qrdSequence = [0, 1, 4, 2, 2, 4, 1];
  const rearBayCount = 3;
  const rearSpan = usableZEnd - splitZ;
  const rearBayW = rearSpan / rearBayCount;
  const wellsPerBay = qrdSequence.length;
  const wellWidth = (rearBayW - 0.16) / wellsPerBay;

  const panelYBot = 0.65;
  const panelYTop = H - 0.55;
  const panelH = panelYTop - panelYBot;
  const panelMidY = (panelYBot + panelYTop) * 0.5;
  const splitRowY = THREE.MathUtils.lerp(panelYBot, panelYTop, 0.44);
  const lowerBandH = splitRowY - panelYBot - 0.08;
  const lowerBandMidY = (panelYBot + splitRowY - 0.04) * 0.5;
  const upperBandH = panelYTop - splitRowY - 0.08;
  const upperBandMidY = (splitRowY + 0.04 + panelYTop) * 0.5;

  const boothWinW = Math.min(4.8, W * 0.42);
  const wingMinAbsX = boothWinW * 0.5 + 0.34;
  const wingMaxAbsX = W * 0.5 - 0.32;
  const wingW = Math.max(1.2, wingMaxAbsX - wingMinAbsX);

  return (
    <group>
      {([-1, 1] as const).map((side) => {
        const wallX = side * (W / 2 - 0.21);
        const inDir = -side;

        return (
          <group key={`imax-ref400-wall-${side}`}>
            {/* Matte Black Acoustic Perimeter Backing */}
            <mesh position={[wallX + inDir * 0.015, H * 0.5, 0]} material={resources.matteWallBackingMat} receiveShadow>
              <boxGeometry args={[0.03, H * 0.98, L * 0.98]} />
            </mesh>

            {/* Continuous Upper & Lower Black Anodized Aluminum Datum Trim Channels */}
            <mesh position={[wallX + inDir * 0.18, panelYTop + 0.04, 0]} material={resources.anodizedTrimMat}>
              <boxGeometry args={[0.06, 0.065, usableLen + 0.2]} />
            </mesh>
            <mesh position={[wallX + inDir * 0.18, panelYBot - 0.04, 0]} material={resources.anodizedTrimMat}>
              <boxGeometry args={[0.06, 0.065, usableLen + 0.2]} />
            </mesh>
            <mesh position={[wallX + inDir * 0.17, splitRowY, usableZStart + frontSpan * 0.5]} material={resources.anodizedTrimMat}>
              <boxGeometry args={[0.055, 0.055, frontSpan]} />
            </mesh>

            {/* FRONT TWO-THIRDS: Alternating 150mm Rockwool Absorptive Panels Behind Perforated Dark Wood Grilles */}
            {Array.from({ length: frontBayCount }, (_, bi) => {
              const bz = usableZStart + (bi + 0.5) * frontBayW;
              const innerW = frontBayW - 0.1;

              return (
                <group key={`ref400-front-bay-${side}-${bi}`}>
                  {/* Black Anodized Vertical Mullion Rail Between Bays */}
                  <mesh
                    position={[wallX + inDir * 0.175, panelMidY, usableZStart + bi * frontBayW]}
                    material={resources.anodizedTrimMat}
                  >
                    <boxGeometry args={[0.06, panelH + 0.08, 0.055]} />
                  </mesh>

                  {[
                    { midY: lowerBandMidY, bandH: lowerBandH, isPerforatedFront: bi % 2 === 0 },
                    { midY: upperBandMidY, bandH: upperBandH, isPerforatedFront: bi % 2 === 1 },
                  ].map((band, bandIdx) => (
                    <group key={`band-${bandIdx}`} position={[wallX, band.midY, bz]}>
                      {/* 150mm Thick Mineral Rockwool Absorptive Core */}
                      <mesh
                        position={[inDir * 0.095, 0, 0]}
                        material={resources.rockwoolMat}
                        receiveShadow
                        castShadow
                      >
                        <boxGeometry args={[0.15, band.bandH, innerW]} />
                      </mesh>

                      {/* Perforated Dark Wood Grille Face Panel Sitting Directly Over 150mm Rockwool */}
                      {band.isPerforatedFront ? (
                        <group>
                          <mesh
                            position={[inDir * 0.182, 0, 0]}
                            material={resources.perfWoodMat}
                            receiveShadow
                            castShadow
                          >
                            <boxGeometry args={[0.024, band.bandH - 0.04, innerW - 0.04]} />
                          </mesh>
                          {/* Black Anodized Aluminum Perimeter Frame Around Perforated Wood Grille */}
                          <mesh position={[inDir * 0.188, band.bandH * 0.5 - 0.018, 0]} material={resources.anodizedTrimMat}>
                            <boxGeometry args={[0.036, 0.036, innerW]} />
                          </mesh>
                          <mesh position={[inDir * 0.188, -band.bandH * 0.5 + 0.018, 0]} material={resources.anodizedTrimMat}>
                            <boxGeometry args={[0.036, 0.036, innerW]} />
                          </mesh>
                        </group>
                      ) : (
                        /* Exposed Recessed Dark Rockwool Absorptive Cassette with Satin Black Anodized Reveals */
                        <group>
                          <mesh position={[inDir * 0.172, band.bandH * 0.5 - 0.016, 0]} material={resources.anodizedTrimMat}>
                            <boxGeometry args={[0.042, 0.032, innerW]} />
                          </mesh>
                          <mesh position={[inDir * 0.172, -band.bandH * 0.5 + 0.016, 0]} material={resources.anodizedTrimMat}>
                            <boxGeometry args={[0.042, 0.032, innerW]} />
                          </mesh>
                        </group>
                      )}
                    </group>
                  ))}
                </group>
              );
            })}

            {/* Transition Black Anodized Aluminum Pilaster at Exact 2/3 -> 1/3 Split */}
            <mesh position={[wallX + inDir * 0.185, panelMidY, splitZ]} material={resources.anodizedTrimMat}>
              <boxGeometry args={[0.08, panelH + 0.12, 0.09]} />
            </mesh>

            {/* REAR ONE-THIRD: Quadratic-Residue (QRD) Wooden Acoustic Diffusers Framed in Black Anodized Aluminum */}
            {Array.from({ length: rearBayCount }, (_, ri) => {
              const bayStartZ = splitZ + ri * rearBayW;
              const bayCenterZ = bayStartZ + rearBayW * 0.5;
              const topTierHeightScale = ri >= 1 ? 0.62 : 0.78;
              const qrdH = panelH * topTierHeightScale;
              const qrdMidY = panelYTop - qrdH * 0.5 - 0.08;

              return (
                <group key={`ref400-qrd-bay-${side}-${ri}`}>
                  {/* Black Anodized Aluminum Divider Mullion */}
                  <mesh
                    position={[wallX + inDir * 0.175, panelMidY, bayStartZ + rearBayW]}
                    material={resources.anodizedTrimMat}
                  >
                    <boxGeometry args={[0.06, panelH + 0.08, 0.055]} />
                  </mesh>

                  {/* Lower Acoustic Rockwool Dado Clearing High Stadium Tiers */}
                  <mesh
                    position={[wallX + inDir * 0.095, (panelYBot + (qrdMidY - qrdH * 0.5 - 0.04)) * 0.5, bayCenterZ]}
                    material={resources.rockwoolMat}
                    receiveShadow
                  >
                    <boxGeometry args={[0.14, Math.max(0.5, qrdMidY - qrdH * 0.5 - 0.06 - panelYBot), rearBayW - 0.08]} />
                  </mesh>

                  {/* Horizontal Black Anodized Shelf Separating Dado From QRD Array */}
                  <mesh
                    position={[wallX + inDir * 0.175, qrdMidY - qrdH * 0.5 - 0.025, bayCenterZ]}
                    material={resources.anodizedTrimMat}
                  >
                    <boxGeometry args={[0.065, 0.045, rearBayW - 0.06]} />
                  </mesh>

                  {/* Recessed Matte Acoustic Well Backing */}
                  <mesh position={[wallX + inDir * 0.04, qrdMidY, bayCenterZ]} material={resources.matteWallBackingMat}>
                    <boxGeometry args={[0.04, qrdH, rearBayW - 0.1]} />
                  </mesh>

                  {/* 3D Quadratic-Residue Stepped Oak Wells & Thin Anodized Aluminum Dividers */}
                  {qrdSequence.map((residue, wi) => {
                    const wz = bayStartZ + 0.09 + (wi + 0.5) * wellWidth;
                    // Stepped well thickness calibrated from residue (0..4) -> 0.055m to 0.21m relief
                    const stepDepth = 0.055 + residue * 0.038;
                    return (
                      <group key={`qrd-well-${wi}`} position={[wallX, qrdMidY, wz]}>
                        <mesh
                          position={[inDir * (0.04 + stepDepth * 0.5), 0, 0]}
                          material={resources.qrdWoodMat}
                          castShadow
                          receiveShadow
                        >
                          <boxGeometry args={[stepDepth, qrdH - 0.06, wellWidth * 0.84]} />
                        </mesh>
                        {/* Thin Anodized Divider Fin Between QRD Wells */}
                        {wi < wellsPerBay - 1 && (
                          <mesh
                            position={[inDir * 0.145, 0, wellWidth * 0.5]}
                            material={resources.anodizedTrimMat}
                          >
                            <boxGeometry args={[0.19, qrdH - 0.04, 0.016]} />
                          </mesh>
                        )}
                      </group>
                    );
                  })}
                </group>
              );
            })}
          </group>
        );
      })}

      {/* Rear Wall Clean Acoustic Wings Flanking Double-Leaf Entrance Portal & Projection Booth */}
      <group position={[0, 0, backZ - 0.2]}>
        {([-1, 1] as const).map((wSide) => {
          const wingCx = wSide * (wingMinAbsX + wingW * 0.5);
          return (
            <group key={`imax-ref400-rear-wing-${wSide}`}>
              <mesh position={[wingCx, topTierY + (H - topTierY) * 0.5, 0.01]} material={resources.rockwoolMat} receiveShadow>
                <boxGeometry args={[wingW, Math.max(2, H - topTierY - 0.25), 0.05]} />
              </mesh>
              <mesh position={[wingCx, topTierY + 0.18, 0.035]} material={resources.anodizedTrimMat}>
                <boxGeometry args={[wingW, 0.045, 0.03]} />
              </mesh>
            </group>
          );
        })}
      </group>
    </group>
  );
};

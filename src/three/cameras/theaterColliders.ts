import * as THREE from 'three';
import { SeatData, TheaterConfiguration } from '../../types/cinema';
import { getFourSeatPodGroupKey } from '../../config/seating/seatGenerator';
import { getSeatProportions } from '../models/SeatModels';
import {
  BEACH_CAMPFIRE_POS,
  BEACH_SURF_RACK_POS,
  BEACH_TIKI_SHACK_POS,
  BOLLARD_POSITIONS,
  CAMPFIRE_BENCH_SPECS,
  FAIRY_POLES,
  PALM_SPECS,
  TORCH_SPECS,
} from '../models/BeachEnvironment';
import { OUTER_HAMMOCK_SPOTS } from '../models/BeachSeats';
import {
  BEACH_WATER_Y,
  BIOLUMINESCENT_PIT_CENTERS,
  beachHeightAt,
  beachShorelineZ,
} from '../models/beachTerrain';
import { getCorridorThemeConfig } from '../models/corridorThemes';
import {
  VIOLET_EXIT_DOOR_CENTER_X,
  VIOLET_EXIT_DOOR_Z,
  VIOLET_PARAPET_X,
  VIOLET_PARAPET_Z_BACK,
  VIOLET_PARAPET_Z_FRONT,
} from '../../config/seating/violetWaveLayout';
import {
  getTriadTierMetrics,
  isMultiplexTriadId,
} from '../../config/seating/multiplexTriadLayout';

export const PLAYER_RADIUS = 0.24;

export interface AxisBox2D {
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
}

export interface OrientedBox2D {
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  cosY: number;
  sinY: number;
}

export interface Circle2D {
  cx: number;
  cz: number;
  radius: number;
}

export interface SeatGazeBox {
  seatId: string;
  cx: number;
  cy: number;
  cz: number;
  hx: number;
  hy: number;
  hz: number;
  cosY: number;
  sinY: number;
}

export interface WalkDoorProximity {
  nearPortal: boolean;
  nearGate: boolean;
  inCorridor: boolean;
  portalX: number;
  portalZ: number;
  gateZ: number;
}

export interface TheaterColliderSet {
  seatBlocks: OrientedBox2D[];
  seatGazeBoxes: SeatGazeBox[];
  solidBoxes: AxisBox2D[];
  solidOrientedBoxes: OrientedBox2D[];
  solidCircles: Circle2D[];
  turnstileBoxes: AxisBox2D[];
  sideClearanceX: number;
  portalX: number;
  portalW: number;
  portalZ: number;
  gateZ: number;
  corridorHalfW: number;
  corridorEndZ: number;
  isBeach: boolean;
}

// Pre-allocated scratch math helpers (zero GC inside useFrame)
const _gazeLocalOrigin = new THREE.Vector3();
const _gazeLocalDir = new THREE.Vector3();
const _orbitDir = new THREE.Vector3();
const _orbitRaycaster = new THREE.Raycaster();
const _tmpSphere = new THREE.Sphere();

/**
 * Exact horizontal + vertical curved screen forward surface offset Z relative to screenPosition[2].
 */
export function getCurvedScreenSurfaceZ(
  x: number,
  config: TheaterConfiguration,
): number {
  const arcAngle = config.screenCurvature;
  let zX = 0;
  if (arcAngle > 0.01) {
    const radiusX = config.screenWidth / arcAngle;
    const halfArc = arcAngle * 0.5;
    const maxSin = Math.sin(halfArc);
    const sinTheta = THREE.MathUtils.clamp(x / radiusX, -maxSin, maxSin);
    const cosTheta = Math.sqrt(Math.max(0, 1 - sinTheta * sinTheta));
    zX = Math.max(0, radiusX * (1 - cosTheta));
  }

  let zY = 0;
  if (config.sideLightStyle === 'imax_wood_qrd_400') {
    const verticalArcAngle = 0.14;
    const radiusY = config.screenHeight / verticalArcAngle;
    zY = Math.max(0, radiusY * (1 - Math.cos(verticalArcAngle * 0.5)));
  }

  return zX + zY;
}

/**
 * Per-architecture inward side-wall clearance (wall baffles/ribs/basalt rock + player radius).
 */
export function getSideWallClearanceX(config: TheaterConfiguration): number {
  switch (config.sideLightStyle) {
    case 'deccan_basalt_monsoon':
      return 0.98;
    case 'exoskeleton_crimson_matrix_4dx':
      return 0.86;
    case 'imax_tree_of_life':
      return 0.85;
    case 'telugu_kakatiya_dolby':
    case 'crimson_velocity_4dx':
    case 'arctic_parametric_fins':
    case 'thunder_emerald_waves':
    case 'kinetic_slate_baffles_4dx':
      return 0.8;
    case 'imax_wood_qrd_400':
    case 'ice_faceted_cyan':
    case 'ice_faceted_cobalt':
    case 'ice_faceted_amber':
    case 'screenx_panoramic_walls':
    case 'screenx_silver_baffles':
    case 'parametric_obsidian_waves':
    case 'biophilic_crystalline_moss':
    case 'cobalt_veil_laser_recess':
      return 0.74;
    case 'sovereign_wave_mandap':
      return 0.88;
    case 'violet_zigzag_waves':
      return 0.86;
    default:
      return 0.68;
  }
}

export function buildTheaterColliders(
  config: TheaterConfiguration,
  seats: SeatData[],
): TheaterColliderSet {
  const isBeach = config.environmentProfile.architectureStyle === 'beach';
  const theme = getCorridorThemeConfig(config);
  const backZ = config.auditoriumLength / 2;
  const frontZ = -config.auditoriumLength / 2;
  const W = config.auditoriumWidth;
  const style = config.sideLightStyle;

  const isVioletWaveStyle = style === 'violet_zigzag_waves';
  const portalX = theme.portalX;
  const portalW = theme.portalW;
  const portalZ = isBeach ? 12.2 : isVioletWaveStyle ? VIOLET_EXIT_DOOR_Z : backZ;
  const gateZ = isBeach ? 16.0 : portalZ + 6.4;
  const corridorEndZ = portalZ + theme.corridorLength;
  const corridorHalfW = Math.max(0.65, theme.corridorWidth * 0.5 - PLAYER_RADIUS - 0.08);
  const sideClearanceX = getSideWallClearanceX(config);

  const seatBlocks: OrientedBox2D[] = [];
  const seatGazeBoxes: SeatGazeBox[] = [];
  const solidBoxes: AxisBox2D[] = [];
  const solidOrientedBoxes: OrientedBox2D[] = [];
  const solidCircles: Circle2D[] = [];
  const turnstileBoxes: AxisBox2D[] = [];

  // Two sculpted speed-gate pedestals flanking the entrance gate
  [-1, 1].forEach((side) => {
    turnstileBoxes.push({
      cx: portalX + side * 0.62,
      cz: gateZ,
      halfW: 0.16 + PLAYER_RADIUS,
      halfD: 0.6 + PLAYER_RADIUS,
    });
  });

  // -------------------------------------------------------------------------
  // SEAT FOOTPRINTS & GAZE TARGET BOXES
  // -------------------------------------------------------------------------
  const widthScale = config.seatWidthScale ?? 1;
  const props = getSeatProportions(config.seatModel, widthScale);
  const hasPodDivider =
    config.seatModel === '4dx_crimson_pod' ||
    config.seatModel === '4dx_arctic_pod' ||
    config.seatModel === '4dx_thunder_pod' ||
    config.seatModel === '4dx_exoskeleton_pod' ||
    config.seatModel === '4dx_kinetic_pod' ||
    config.seatModel === 'walnut_loveseat' ||
    config.seatModel === 'champagne_daybed';

  let seatWidth = isBeach
    ? config.seatModel === 'beach_bioluminescent_lounge'
      ? 0.88
      : 0.78
    : Math.max(
        props.cushionWidth + 0.12,
        props.armOffsetX * 2 + props.armWidth,
      );
  let seatDepthFront = isBeach
    ? 0.42
    : props.hasFootrest
      ? 0.54
      : props.cushionDepth * 0.5 - props.cushionPos[2] + 0.06;
  let seatDepthBack = isBeach
    ? 0.42
    : props.backrestPos[2] + props.backrestDepth * 0.5 + 0.08;

  if (config.seatModel === 'champagne_daybed') {
    seatWidth = Math.max(seatWidth, 0.92);
    seatDepthFront = Math.max(seatDepthFront, 0.58);
  }
  if (hasPodDivider) {
    seatWidth = Math.max(seatWidth, 0.72);
  }

  const rawSeatDepth = seatDepthFront + seatDepthBack;
  const legroomClearance = config.rowSpacing - rawSeatDepth;
  // Keep every row's legroom lane safely walkable (>= 0.24m clearance) on tight auditoriums
  const padZ = isBeach
    ? 0.14
    : Math.max(0.045, Math.min(0.11, (legroomClearance - 0.24) * 0.5));
  const padX = isBeach ? 0.14 : 0.15;
  const zOffsetFromCenter = (seatDepthBack - seatDepthFront) * 0.5;

  // Group seats by rowIndex for straight-row merging (preserving aisles & pod breaks)
  const seatsByRow = new Map<number, SeatData[]>();
  seats.forEach((seat) => {
    const arr = seatsByRow.get(seat.rowIndex);
    if (arr) arr.push(seat);
    else seatsByRow.set(seat.rowIndex, [seat]);

    if (seat.status !== 'unavailable') {
      const yaw = seat.yaw ?? 0;
      seatGazeBoxes.push({
        seatId: seat.id,
        cx: seat.worldPosition[0],
        cy: seat.worldPosition[1] + (isBeach ? 0.36 : 0.62),
        cz: seat.worldPosition[2] + 0.08,
        hx: seatWidth * 0.5 + 0.06,
        hy: isBeach ? 0.42 : 0.54,
        hz: rawSeatDepth * 0.5 + 0.08,
        cosY: Math.cos(yaw),
        sinY: Math.sin(yaw),
      });
    }
  });

  const sortedRowKeys = Array.from(seatsByRow.keys()).sort((a, b) => a - b);
  sortedRowKeys.forEach((rowIdx) => {
    const rowSeats = seatsByRow.get(rowIdx);
    if (!rowSeats || rowSeats.length === 0) return;
    rowSeats.sort((a, b) => a.worldPosition[0] - b.worldPosition[0]);

    const usePerSeatObb =
      isBeach ||
      config.seatPattern === 'curved_arc' ||
      rowSeats.some((s) => Math.abs(s.yaw ?? 0) > 0.01);

    if (usePerSeatObb) {
      rowSeats.forEach((s) => {
        const yaw = s.yaw ?? 0;
        const cosY = Math.cos(yaw);
        const sinY = Math.sin(yaw);
        const localZShift =
          isBeach && !config.seatModel.includes('bioluminescent') && s.rowIndex >= 2
            ? 0
            : zOffsetFromCenter;
        const cx = s.worldPosition[0] + sinY * localZShift;
        const cz = s.worldPosition[2] + cosY * localZShift;
        seatBlocks.push({
          cx,
          cz,
          halfW: seatWidth * 0.5 + padX,
          halfD: rawSeatDepth * 0.5 + padZ,
          cosY,
          sinY,
        });
      });
      return;
    }

    // Merge contiguous seats inside the same row, breaking at vertical aisles & 4DX/twin pods
    let blockStart = 0;
    for (let i = 0; i < rowSeats.length; i++) {
      const cur = rowSeats[i];
      const next = i + 1 < rowSeats.length ? rowSeats[i + 1] : null;
      const shouldSplit =
        !next ||
        config.aisleAfterSeats.includes(cur.seatNumber) ||
        next.worldPosition[0] - cur.worldPosition[0] >
          Math.max(seatWidth + 0.28, config.seatSpacing * 1.15) ||
        (config.seatPattern === 'four_seat_pods' &&
          getFourSeatPodGroupKey(rowIdx, cur.seatNumber, config) !==
            getFourSeatPodGroupKey(rowIdx, next.seatNumber, config));

      if (shouldSplit) {
        const first = rowSeats[blockStart];
        const last = cur;
        const minX = first.worldPosition[0] - seatWidth * 0.5;
        const maxX = last.worldPosition[0] + seatWidth * 0.5;
        seatBlocks.push({
          cx: (minX + maxX) * 0.5,
          cz: first.worldPosition[2] + zOffsetFromCenter,
          halfW: (maxX - minX) * 0.5 + padX,
          halfD: rawSeatDepth * 0.5 + padZ,
          cosY: 1,
          sinY: 0,
        });
        blockStart = i + 1;
      }
    }
  });

  // -------------------------------------------------------------------------
  // BEACH OBSTACLES & COASTAL PROPS
  // -------------------------------------------------------------------------
  if (isBeach) {
    const isBio = config.theaterId === 'beach_bioluminescent';

    // Central projector booth
    solidCircles.push({ cx: 0, cz: isBio ? 9.0 : 8.6, radius: 0.96 });
    // Tiki beach bar shack & surfboard rack
    solidBoxes.push({
      cx: BEACH_TIKI_SHACK_POS.x,
      cz: BEACH_TIKI_SHACK_POS.z,
      halfW: 1.72,
      halfD: 1.32,
    });
    solidCircles.push({
      cx: BEACH_SURF_RACK_POS.x,
      cz: BEACH_SURF_RACK_POS.z,
      radius: 1.15,
    });

    // Sunset beach campfire & curved driftwood benches
    if (!isBio) {
      solidCircles.push({
        cx: BEACH_CAMPFIRE_POS[0],
        cz: BEACH_CAMPFIRE_POS[2],
        radius: 1.38,
      });
      CAMPFIRE_BENCH_SPECS.forEach((b) => {
        solidCircles.push({
          cx: BEACH_CAMPFIRE_POS[0] + Math.cos(b.ang) * b.r,
          cz: BEACH_CAMPFIRE_POS[2] + Math.sin(b.ang) * b.r,
          radius: 0.62,
        });
      });
    }

    // Main screen framing pillars & inflatable/timber screen structure
    const pillarHalfW = config.screenWidth * 0.5 + 0.45;
    solidCircles.push({ cx: -pillarHalfW, cz: config.screenPosition[2], radius: 0.7 });
    solidCircles.push({ cx: pillarHalfW, cz: config.screenPosition[2], radius: 0.7 });
    solidBoxes.push({
      cx: 0,
      cz: config.screenPosition[2],
      halfW: config.screenWidth * 0.5 + 0.25,
      halfD: 0.28 + PLAYER_RADIUS,
    });

    // Palm trees
    PALM_SPECS.forEach((p) => {
      solidCircles.push({ cx: p.x, cz: p.z, radius: 0.32 * p.scale + PLAYER_RADIUS });
    });

    // Bamboo torches / glowing bollards & fairy string-light poles
    TORCH_SPECS.forEach((t) => {
      solidCircles.push({ cx: t.x, cz: t.z, radius: 0.16 + PLAYER_RADIUS });
    });
    FAIRY_POLES.forEach(([fx, fz]) => {
      solidCircles.push({ cx: fx, cz: fz, radius: 0.18 + PLAYER_RADIUS });
    });
    BOLLARD_POSITIONS.forEach(([bx, bz]) => {
      solidCircles.push({ cx: bx, cz: bz, radius: 0.15 + PLAYER_RADIUS });
    });

    // Pier railing posts flanking the entrance boardwalk (z = 13.0 .. 19.2)
    [-1, 1].forEach((side) => {
      [13.0, 14.8, 16.0, 17.6, 19.2].forEach((pz) => {
        solidCircles.push({ cx: side * 1.55, cz: pz, radius: 0.12 + PLAYER_RADIUS });
      });
    });

    // Tide pool coastal rock clusters near water edge
    [-11.2, 10.4].forEach((cx) => {
      solidCircles.push({
        cx,
        cz: beachShorelineZ(cx) + 0.15,
        radius: 1.18 + PLAYER_RADIUS,
      });
    });

    // Bioluminescent Cove pit coffee tables & outer hammocks
    if (isBio) {
      BIOLUMINESCENT_PIT_CENTERS.forEach((pit) => {
        solidOrientedBoxes.push({
          cx: pit.cx,
          cz: pit.cz,
          halfW: 0.98 + 0.18,
          halfD: 0.32 + 0.18,
          cosY: Math.cos(pit.yaw),
          sinY: Math.sin(pit.yaw),
        });
      });

      OUTER_HAMMOCK_SPOTS.forEach((hm) => {
        solidOrientedBoxes.push({
          cx: hm.x,
          cz: hm.z,
          halfW: 0.36 + 0.18,
          halfD: 1.32 + 0.18,
          cosY: Math.cos(hm.yaw),
          sinY: Math.sin(hm.yaw),
        });
      });
    }

    // Crate / acrylic cube side tables between odd-even seat pairs
    for (let i = 0; i < seats.length - 1; i++) {
      const a = seats[i];
      const b = seats[i + 1];
      if (a.rowIndex !== b.rowIndex) continue;
      if (b.seatNumber - a.seatNumber !== 1) continue;
      if (a.seatNumber % 2 !== 1) continue;
      if (!isBio || a.rowIndex >= 2) {
        const mx = (a.worldPosition[0] + b.worldPosition[0]) * 0.5;
        const mz = (a.worldPosition[2] + b.worldPosition[2]) * 0.5 + (isBio ? 0.02 : 0.04);
        solidCircles.push({ cx: mx, cz: mz, radius: 0.28 + 0.12 });
      }
    }

    return {
      seatBlocks,
      seatGazeBoxes,
      solidBoxes,
      solidOrientedBoxes,
      solidCircles,
      turnstileBoxes,
      sideClearanceX,
      portalX,
      portalW,
      portalZ,
      gateZ,
      corridorHalfW,
      corridorEndZ,
      isBeach,
    };
  }

  // -------------------------------------------------------------------------
  // INDOOR STAGES, HEARTHS, TRUSSES, GUARDRAILS & REAR BARS
  // -------------------------------------------------------------------------
  const arch = config.environmentProfile.architectureStyle;
  const isCrimson4dx = style === 'crimson_velocity_4dx';
  const isArctic4dx = style === 'arctic_parametric_fins';
  const isThunder4dx = style === 'thunder_emerald_waves';
  const isExoskeleton4dx = style === 'exoskeleton_crimson_matrix_4dx';
  const isKakatiyaDolby = style === 'telugu_kakatiya_dolby';
  const isDeccanDolby = style === 'deccan_basalt_monsoon';
  const isDolbyVeil = style === 'cobalt_veil_laser_recess';
  const isDolbyFloating =
    style === 'diagonal_parabolic_ribs' ||
    style === 'modern_charcoal_navy_diagonal' ||
    style === 'tiered_cantilever_shelves';
  const isVolcanicCopper2d = style === 'volcanic_copper_ribbons';
  const isMandap2d = style === 'indian_mandap_jali';
  const isParametricObsidian = style === 'parametric_obsidian_waves';
  const isPrivateVolcanic = style === 'private_volcanic_copper_ribbons';
  const isPrivateChampagne = style === 'champagne_fluted_oak_alcoves';
  const isIceFlagship = style === 'ice_faceted_cyan';
  const isIceCobalt = style === 'ice_faceted_cobalt';
  const isIceAmber = style === 'ice_faceted_amber';
  const isZeroStageImax =
    arch === 'imax' &&
    (style === 'imax_cobalt_wave' ||
      style === 'aurora_ribbon_waves' ||
      style === 'horizon_tier_strips' ||
      style === 'imax_tree_of_life' ||
      style === 'imax_wood_qrd_400' ||
      style === 'art_deco_navy_sunburst');

  // Front Stage / Plinth / Hearth / Truss Colliders
  if (isCrimson4dx) {
    solidBoxes.push({
      cx: 0,
      cz: config.screenPosition[2] + 0.9,
      halfW: (W - 0.5) * 0.5 + PLAYER_RADIUS,
      halfD: 0.9 + PLAYER_RADIUS,
    });
  } else if (isArctic4dx) {
    solidBoxes.push({
      cx: 0,
      cz: config.screenPosition[2] + 0.88,
      halfW: (W - 0.6) * 0.5 + PLAYER_RADIUS,
      halfD: 0.92 + PLAYER_RADIUS,
    });
    // Low-lying dry-ice fogger machines perched along front edge of Arctic stage
    [-W * 0.36, -W * 0.14, W * 0.14, W * 0.36].forEach((fx) => {
      solidBoxes.push({
        cx: fx,
        cz: config.screenPosition[2] + 1.56,
        halfW: 0.24 + PLAYER_RADIUS,
        halfD: 0.2 + PLAYER_RADIUS,
      });
    });
  } else if (isIceFlagship) {
    solidBoxes.push({
      cx: 0,
      cz: config.screenPosition[2] + 0.8,
      halfW: (config.screenWidth * 0.96) * 0.5 + PLAYER_RADIUS,
      halfD: 0.68 + PLAYER_RADIUS,
    });
  } else if (isIceCobalt) {
    solidBoxes.push({
      cx: 0,
      cz: config.screenPosition[2] + 0.78,
      halfW: (config.screenWidth * 0.96) * 0.5 + PLAYER_RADIUS,
      halfD: 0.69 + PLAYER_RADIUS,
    });
  } else if (isIceAmber) {
    solidBoxes.push({
      cx: 0,
      cz: config.screenPosition[2] + 0.76,
      halfW: (config.screenWidth * 0.95) * 0.5 + PLAYER_RADIUS,
      halfD: 0.66 + PLAYER_RADIUS,
    });
  } else if (isPrivateVolcanic) {
    solidBoxes.push({
      cx: 0,
      cz: config.screenPosition[2] + 0.58,
      halfW: (config.screenWidth * 0.88) * 0.5 + PLAYER_RADIUS,
      halfD: 0.51 + PLAYER_RADIUS,
    });
  } else if (isPrivateChampagne) {
    solidBoxes.push({
      cx: 0,
      cz: config.screenPosition[2] + 0.48,
      halfW: (config.screenWidth * 0.64) * 0.5 + PLAYER_RADIUS,
      halfD: 0.34 + PLAYER_RADIUS,
    });
  } else if (isDolbyVeil) {
    solidBoxes.push({
      cx: 0,
      cz: frontZ + 1.45,
      halfW: (W - 0.36) * 0.5 + PLAYER_RADIUS,
      halfD: 1.45 + PLAYER_RADIUS,
    });
  } else if (isKakatiyaDolby) {
    solidBoxes.push({
      cx: 0,
      cz: config.screenPosition[2] + 0.72,
      halfW: (config.screenWidth * 0.94) * 0.5 + PLAYER_RADIUS,
      halfD: 0.72 + PLAYER_RADIUS,
    });
  } else if (isExoskeleton4dx) {
    const flankX = Math.min(W * 0.44, config.screenWidth * 0.5 + 0.92);
    const trussZ = config.screenPosition[2] + 0.52;
    [-flankX, flankX].forEach((fx) => {
      solidBoxes.push({
        cx: fx,
        cz: trussZ,
        halfW: 0.36 + PLAYER_RADIUS,
        halfD: 0.36 + PLAYER_RADIUS,
      });
    });
  } else if (isVolcanicCopper2d) {
    solidBoxes.push({
      cx: 0,
      cz: config.screenPosition[2] + 0.75,
      halfW: (W - 0.8) * 0.5 + PLAYER_RADIUS,
      halfD: 0.75 + PLAYER_RADIUS,
    });
  } else if (
    !isZeroStageImax &&
    !isThunder4dx &&
    !isDeccanDolby &&
    !isDolbyFloating &&
    !isMandap2d &&
    !isParametricObsidian
  ) {
    // Standard front architectural stage apron + side stairs
    solidBoxes.push({
      cx: 0,
      cz: config.screenPosition[2] + 0.85,
      halfW: (W - 0.8) * 0.5 + PLAYER_RADIUS,
      halfD: 0.95 + PLAYER_RADIUS,
    });
    [-1, 1].forEach((side) => {
      solidBoxes.push({
        cx: side * (W / 2 - 1.15),
        cz: config.screenPosition[2] + 0.85 + 1.3,
        halfW: 0.5 + PLAYER_RADIUS,
        halfD: 0.4 + PLAYER_RADIUS,
      });
    });
  }

  // Floor 4DX Wind & Mist Columns Near Front Side Walls
  if (
    config.supports4dxEffects ||
    isCrimson4dx ||
    isArctic4dx ||
    isThunder4dx ||
    isExoskeleton4dx
  ) {
    [-1, 1].forEach((side) => {
      [config.firstRowZ - 1.35, config.firstRowZ + 0.1].forEach((colZ, ci) => {
        const safeZ =
          Math.abs(colZ - (frontZ + 2.4)) < 1.35
            ? config.firstRowZ + ci * 1.2
            : colZ;
        solidBoxes.push({
          cx: side * (W / 2 - 0.44),
          cz: safeZ,
          halfW: 0.2 + PLAYER_RADIUS,
          halfD: 0.2 + PLAYER_RADIUS,
        });
      });
    });
  }

  // 4DX Stepped Tier Safety Guardrails (split at vertical aisles so walking aisles stays unobstructed)
  if (isCrimson4dx || isExoskeleton4dx || isThunder4dx) {
    sortedRowKeys.forEach((rowIdx) => {
      if (rowIdx < 1) return;
      const rowSeats = seatsByRow.get(rowIdx);
      if (!rowSeats || rowSeats.length === 0) return;
      const railZ =
        config.firstRowZ + (rowIdx - 0.5) * config.rowSpacing + 0.08;

      let spanStart = 0;
      for (let i = 0; i < rowSeats.length; i++) {
        const cur = rowSeats[i];
        const next = i + 1 < rowSeats.length ? rowSeats[i + 1] : null;
        const atAisle =
          !next ||
          config.aisleAfterSeats.includes(cur.seatNumber) ||
          next.worldPosition[0] - cur.worldPosition[0] >
            Math.max(seatWidth + 0.28, config.seatSpacing * 1.15);
        if (atAisle) {
          const minX = rowSeats[spanStart].worldPosition[0] - seatWidth * 0.42;
          const maxX = cur.worldPosition[0] + seatWidth * 0.42;
          solidBoxes.push({
            cx: (minX + maxX) * 0.5,
            cz: railZ,
            halfW: (maxX - minX) * 0.5 + 0.08,
            halfD: 0.05 + Math.min(0.08, padZ),
          });
          spanStart = i + 1;
        }
      }
    });
  }

  // Rear Bar Counters (non-overlapping with entrance portals)
  if (style === 'private_volcanic_copper_ribbons') {
    solidBoxes.push({
      cx: W / 2 - 1.56,
      cz: backZ - 0.44,
      halfW: 1.42,
      halfD: 0.52,
    });
  } else if (style === 'champagne_fluted_oak_alcoves') {
    solidBoxes.push({
      cx: -1.05,
      cz: backZ - 0.44,
      halfW: 2.28,
      halfD: 0.52,
    });
  } else if (style === 'screenx_panoramic_walls') {
    solidBoxes.push({
      cx: W / 2 - 1.65,
      cz: backZ - 0.52,
      halfW: 1.42,
      halfD: 0.58,
    });
  }

  // Violet Wave 342 front-right ENTRANCE promenade parapet & full 11.12m under-balcony corridor walls
  if (style === 'violet_zigzag_waves') {
    // Solid matte-black sloped parapet separating the wide right stepped aisle from the flat ENTRANCE promenade
    solidBoxes.push({
      cx: VIOLET_PARAPET_X,
      cz: (VIOLET_PARAPET_Z_FRONT + VIOLET_PARAPET_Z_BACK) * 0.5,
      halfW: 0.12 + PLAYER_RADIUS,
      halfD: (VIOLET_PARAPET_Z_BACK - VIOLET_PARAPET_Z_FRONT) * 0.5 + PLAYER_RADIUS * 0.35,
    });
    // Left doorway jamb flanking the open 1.72m ENTRANCE opening (x ∈ [9.74, 11.46])
    solidBoxes.push({
      cx: 9.4,
      cz: VIOLET_EXIT_DOOR_Z + 0.08,
      halfW: 0.34 + PLAYER_RADIUS,
      halfD: 0.12 + PLAYER_RADIUS,
    });
    // Right doorway jamb flanking the open 1.72m ENTRANCE opening
    solidBoxes.push({
      cx: 11.83,
      cz: VIOLET_EXIT_DOOR_Z + 0.08,
      halfW: 0.37 + PLAYER_RADIUS,
      halfD: 0.12 + PLAYER_RADIUS,
    });
    // Full under-balcony corridor back end wall & enclosing side walls (z = 2.92 .. 14.04)
    solidBoxes.push({
      cx: VIOLET_EXIT_DOOR_CENTER_X,
      cz: corridorEndZ + 0.08,
      halfW: 1.55 + PLAYER_RADIUS,
      halfD: 0.12 + PLAYER_RADIUS,
    });
    solidBoxes.push({
      cx: VIOLET_EXIT_DOOR_CENTER_X - (theme.corridorWidth * 0.5 + 0.08),
      cz: (VIOLET_EXIT_DOOR_Z + corridorEndZ) * 0.5,
      halfW: 0.1 + PLAYER_RADIUS,
      halfD: (corridorEndZ - VIOLET_EXIT_DOOR_Z) * 0.5,
    });
    solidBoxes.push({
      cx: VIOLET_EXIT_DOOR_CENTER_X + (theme.corridorWidth * 0.5 + 0.08),
      cz: (VIOLET_EXIT_DOOR_Z + corridorEndZ) * 0.5,
      halfW: 0.1 + PLAYER_RADIUS,
      halfD: (corridorEndZ - VIOLET_EXIT_DOOR_Z) * 0.5,
    });
  }

  return {
    seatBlocks,
    seatGazeBoxes,
    solidBoxes,
    solidOrientedBoxes,
    solidCircles,
    turnstileBoxes,
    sideClearanceX,
    portalX,
    portalW,
    portalZ,
    gateZ,
    corridorHalfW,
    corridorEndZ,
    isBeach,
  };
}

export function getWalkFloorHeight(
  x: number,
  z: number,
  config: TheaterConfiguration,
  currentGroundY = 0,
): number {
  const isBeach = config.environmentProfile.architectureStyle === 'beach';
  if (isBeach) {
    const variant =
      config.theaterId === 'beach_bioluminescent' ? 'bioluminescent' : 'sunset';
    const terrainY = beachHeightAt(x, z, variant);
    const onPier = Math.abs(x) <= 1.65 && z >= 12.2;
    return Math.max(BEACH_WATER_Y + 0.14, terrainY + (onPier ? 0.05 : 0));
  }

  // In Violet Wave 342, the front-right ENTRANCE promenade (beside rows A–F)
  // and full ground-floor entrance corridor (under rows G–O) stay completely flat at y = 0.
  if (
    config.sideLightStyle === 'violet_zigzag_waves' &&
    currentGroundY < 1.1 &&
    x >= VIOLET_PARAPET_X - 0.12 &&
    z <= VIOLET_EXIT_DOOR_Z + 11.4
  ) {
    return 0;
  }

  // Exact stepped riser heights (including wide cross-aisle concourses & VIP Gold Y deck)
  if (isMultiplexTriadId(config.theaterId)) {
    const tiers = getTriadTierMetrics(config);
    if (tiers.length > 0) {
      const firstStart = tiers[0].z - tiers[0].depth * 0.5;
      if (z <= firstStart) return 0;
      for (let i = 0; i < tiers.length; i++) {
        const t = tiers[i];
        const tStart = t.z - t.depth * 0.5;
        const tEnd = t.z + t.depth * 0.5;
        if (z >= tStart && z <= tEnd) {
          return t.y;
        }
        if (i < tiers.length - 1) {
          const next = tiers[i + 1];
          const nextStart = next.z - next.depth * 0.5;
          if (z > tEnd && z < nextStart) {
            const blend = THREE.MathUtils.smoothstep(z, tEnd, nextStart);
            return THREE.MathUtils.lerp(t.y, next.y, blend);
          }
        }
      }
      return tiers[tiers.length - 1].y;
    }
  }

  const rows = Math.max(1, config.seatingRows);
  const spacing = Math.max(0.5, config.rowSpacing);
  const step = config.rowElevationStep;
  const frontStartZ = config.firstRowZ - spacing * 0.5;
  const riserHalfBand = Math.min(0.16, spacing * 0.15);

  if (z <= frontStartZ - riserHalfBand) {
    return 0;
  }

  // Smoothly interpolate across each stepped tier riser (row 0 .. rows - 1)
  for (let r = 1; r < rows; r++) {
    const riserZ = config.firstRowZ + (r - 0.5) * spacing;
    if (Math.abs(z - riserZ) <= riserHalfBand) {
      const t = THREE.MathUtils.smoothstep(
        z,
        riserZ - riserHalfBand,
        riserZ + riserHalfBand,
      );
      return (r - 1 + t) * step;
    }
  }

  const rowIdx = THREE.MathUtils.clamp(
    Math.floor((z - frontStartZ) / spacing),
    0,
    rows - 1,
  );
  return rowIdx * step;
}

function pushOutCircle(
  pos: { x: number; z: number },
  cx: number,
  cz: number,
  minRadius: number,
) {
  const dx = pos.x - cx;
  const dz = pos.z - cz;
  const distSq = dx * dx + dz * dz;
  if (distSq < minRadius * minRadius) {
    const dist = Math.sqrt(distSq);
    if (dist > 1e-4) {
      const s = minRadius / dist;
      pos.x = cx + dx * s;
      pos.z = cz + dz * s;
    } else {
      pos.z = cz + minRadius;
    }
  }
}

function pushOutAxisBox(
  pos: { x: number; z: number },
  box: AxisBox2D,
) {
  const dx = pos.x - box.cx;
  const dz = pos.z - box.cz;
  if (Math.abs(dx) < box.halfW && Math.abs(dz) < box.halfD) {
    const penX = box.halfW - Math.abs(dx);
    const penZ = box.halfD - Math.abs(dz);
    if (penX < penZ) {
      pos.x = box.cx + (dx >= 0 ? 1 : -1) * box.halfW;
    } else {
      pos.z = box.cz + (dz >= 0 ? 1 : -1) * box.halfD;
    }
  }
}

function pushOutOrientedBox(
  pos: { x: number; z: number },
  box: OrientedBox2D,
) {
  const dx = pos.x - box.cx;
  const dz = pos.z - box.cz;
  // Rotate world delta by -yaw into box's local XZ frame
  const localX = dx * box.cosY - dz * box.sinY;
  const localZ = dx * box.sinY + dz * box.cosY;

  if (Math.abs(localX) < box.halfW && Math.abs(localZ) < box.halfD) {
    const penX = box.halfW - Math.abs(localX);
    const penZ = box.halfD - Math.abs(localZ);
    let correctedLocalX = localX;
    let correctedLocalZ = localZ;
    if (penX < penZ) {
      correctedLocalX = (localX >= 0 ? 1 : -1) * box.halfW;
    } else {
      correctedLocalZ = (localZ >= 0 ? 1 : -1) * box.halfD;
    }
    // Rotate corrected local offset back by +yaw into world XZ
    pos.x = box.cx + correctedLocalX * box.cosY + correctedLocalZ * box.sinY;
    pos.z = box.cz - correctedLocalX * box.sinY + correctedLocalZ * box.cosY;
  }
}

export function resolveWalkCollision(
  pos: { x: number; z: number },
  doorOpen: number,
  gateOpen: number,
  config: TheaterConfiguration,
  colliders: TheaterColliderSet,
  currentGroundY = 0,
): WalkDoorProximity {
  const isVioletWave = config.sideLightStyle === 'violet_zigzag_waves';
  const W = config.auditoriumWidth;
  const L = config.auditoriumLength;
  const backZ = L / 2;
  const portalHalfClearance = Math.max(0.42, colliders.portalW * 0.5 - PLAYER_RADIUS - 0.04);

  const clampBoundary = () => {
    if (colliders.isBeach) {
      pos.x = THREE.MathUtils.clamp(pos.x, -20.5, 20.5);
      const minShoreZ = Math.max(-16.5, beachShorelineZ(pos.x) + 0.35);
      const inPortalLane = Math.abs(pos.x - colliders.portalX) <= portalHalfClearance;
      const inPier = pos.z > colliders.portalZ + 0.25;
      if (inPier) {
        pos.x = THREE.MathUtils.clamp(
          pos.x,
          colliders.portalX - colliders.corridorHalfW,
          colliders.portalX + colliders.corridorHalfW,
        );
        pos.z = THREE.MathUtils.clamp(pos.z, minShoreZ, colliders.corridorEndZ - 0.45);
      } else {
        const maxZ =
          doorOpen > 0.48 && inPortalLane
            ? colliders.corridorEndZ - 0.45
            : colliders.portalZ - 0.35;
        pos.z = THREE.MathUtils.clamp(pos.z, minShoreZ, maxZ);
      }

      // Portal surround posts at beach arch (allow passing cleanly through open center lane)
      [-1, 1].forEach((side) => {
        pushOutAxisBox(pos, {
          cx: colliders.portalX + side * (colliders.portalW * 0.5 + 0.14),
          cz: colliders.portalZ,
          halfW: 0.16 + PLAYER_RADIUS,
          halfD: 0.22 + PLAYER_RADIUS,
        });
      });
      return;
    }

    const inVioletCorridor =
      isVioletWave &&
      currentGroundY < 1.1 &&
      pos.x >= VIOLET_PARAPET_X - 0.12 &&
      pos.z > VIOLET_EXIT_DOOR_Z + 0.18;
    const inCorridor = inVioletCorridor || (!isVioletWave && pos.z > backZ - 0.35);
    const minFrontZ =
      config.screenPosition[2] + getCurvedScreenSurfaceZ(pos.x, config) + 0.62;

    if (inCorridor) {
      pos.x = THREE.MathUtils.clamp(
        pos.x,
        colliders.portalX - colliders.corridorHalfW,
        colliders.portalX + colliders.corridorHalfW,
      );
      if (inVioletCorridor) {
        if (pos.z < VIOLET_EXIT_DOOR_Z + 0.42) {
          pos.x = THREE.MathUtils.clamp(
            pos.x,
            colliders.portalX - portalHalfClearance,
            colliders.portalX + portalHalfClearance,
          );
        }
        const minCorrZ = doorOpen > 0.3 ? minFrontZ : VIOLET_EXIT_DOOR_Z + 0.38;
        pos.z = THREE.MathUtils.clamp(pos.z, minCorrZ, colliders.corridorEndZ - 0.56);
      } else {
        if (pos.z < backZ + 0.32) {
          // Inside portal doorway thickness: keep within portal opening jambs
          pos.x = THREE.MathUtils.clamp(
            pos.x,
            colliders.portalX - portalHalfClearance,
            colliders.portalX + portalHalfClearance,
          );
        }
        const minCorrZ = doorOpen > 0.3 ? minFrontZ : backZ + 0.38;
        pos.z = THREE.MathUtils.clamp(pos.z, minCorrZ, colliders.corridorEndZ - 0.56);
      }
    } else {
      const maxHalfX = Math.max(1.2, W / 2 - colliders.sideClearanceX);
      pos.x = THREE.MathUtils.clamp(pos.x, -maxHalfX, maxHalfX);
      const alignedWithPortal = !isVioletWave && Math.abs(pos.x - colliders.portalX) <= portalHalfClearance;
      const maxHallZ =
        !isVioletWave && doorOpen > 0.48 && alignedWithPortal
          ? colliders.corridorEndZ - 0.56
          : backZ - 0.62;
      pos.z = THREE.MathUtils.clamp(pos.z, minFrontZ, maxHallZ);
    }
  };

  // Iterative push-out passes prevent corner snagging between seat rows, walls, & props
  for (let pass = 0; pass < 3; pass++) {
    clampBoundary();

    const inVioletGroundZone =
      isVioletWave &&
      currentGroundY < 1.1 &&
      pos.x >= VIOLET_PARAPET_X - 0.12 &&
      pos.z <= colliders.corridorEndZ + 0.25;

    for (let i = 0; i < colliders.seatBlocks.length; i++) {
      const sb = colliders.seatBlocks[i];
      // Skip overhead upper-right balcony seats (Rows G–O at y >= 1.86m) when inside the ground-floor entrance corridor
      if (inVioletGroundZone && sb.cx > VIOLET_PARAPET_X && sb.cz >= VIOLET_EXIT_DOOR_Z - 0.2) {
        continue;
      }
      pushOutOrientedBox(pos, sb);
    }
    for (let i = 0; i < colliders.solidBoxes.length; i++) {
      // Allow walking freely on upper balcony rows G–O without colliding with the ground-floor corridor walls below
      const sb = colliders.solidBoxes[i];
      if (isVioletWave && currentGroundY >= 1.1 && sb.cx > VIOLET_PARAPET_X && sb.cz > VIOLET_EXIT_DOOR_Z + 0.25) {
        continue;
      }
      pushOutAxisBox(pos, sb);
    }
    for (let i = 0; i < colliders.solidOrientedBoxes.length; i++) {
      pushOutOrientedBox(pos, colliders.solidOrientedBoxes[i]);
    }
    for (let i = 0; i < colliders.solidCircles.length; i++) {
      const c = colliders.solidCircles[i];
      pushOutCircle(pos, c.cx, c.cz, c.radius);
    }

    // Closed front-right ENTRANCE double doors block passage until swung open in Violet Wave 342
    if (isVioletWave && currentGroundY < 1.1 && doorOpen < 0.45) {
      pushOutAxisBox(pos, {
        cx: VIOLET_EXIT_DOOR_CENTER_X,
        cz: VIOLET_EXIT_DOOR_Z + 0.18,
        halfW: 0.92,
        halfD: 0.06 + PLAYER_RADIUS,
      });
    }

    // Turnstile pedestals + closed barrier glass paddles
    const checkTurnstile = isVioletWave
      ? inVioletGroundZone && pos.z > colliders.portalZ + 1.0
      : pos.z > colliders.portalZ - 0.5;
    if (checkTurnstile) {
      for (let i = 0; i < colliders.turnstileBoxes.length; i++) {
        pushOutAxisBox(pos, colliders.turnstileBoxes[i]);
      }
      if (gateOpen < 0.55) {
        pushOutAxisBox(pos, {
          cx: colliders.portalX,
          cz: colliders.gateZ - 0.08,
          halfW: 0.56,
          halfD: 0.08 + PLAYER_RADIUS,
        });
      }
    }
  }
  clampBoundary();

  const distPortalX = Math.abs(pos.x - colliders.portalX);
  const nearPortal = isVioletWave
    ? currentGroundY < 1.1 &&
      Math.abs(pos.x - VIOLET_EXIT_DOOR_CENTER_X) <= 1.45 &&
      pos.z >= VIOLET_EXIT_DOOR_Z - 2.35 &&
      pos.z <= VIOLET_EXIT_DOOR_Z + 2.35
    : colliders.isBeach
      ? distPortalX <= 1.8 && pos.z >= colliders.portalZ - 2.4 && pos.z <= colliders.portalZ + 2.4
      : distPortalX <= colliders.portalW * 0.72 &&
        pos.z >= backZ - 2.35 &&
        pos.z <= backZ + 2.55;

  const nearGate = isVioletWave
    ? currentGroundY < 1.1 &&
      Math.abs(pos.x - colliders.portalX) <= 1.4 &&
      pos.z >= colliders.gateZ - 2.2 &&
      pos.z <= colliders.gateZ + 2.6
    : Math.abs(pos.x - colliders.portalX) <= 1.5 &&
      pos.z >= colliders.gateZ - 2.2 &&
      pos.z <= colliders.gateZ + 2.6;

  const inCorridor = isVioletWave
    ? currentGroundY < 1.1 &&
      pos.x >= VIOLET_PARAPET_X &&
      pos.z > VIOLET_EXIT_DOOR_Z + 0.18 &&
      pos.z <= colliders.corridorEndZ + 0.25
    : pos.z > colliders.portalZ + 0.15;

  return {
    nearPortal,
    nearGate,
    inCorridor,
    portalX: isVioletWave ? VIOLET_EXIT_DOOR_CENTER_X : colliders.portalX,
    portalZ: isVioletWave ? VIOLET_EXIT_DOOR_Z : colliders.portalZ,
    gateZ: colliders.gateZ,
  };
}

/**
 * Analytical ray-OBB intersection returning the nearest gazed available seat within maxDist (zero GC).
 */
export function findGazedSeat(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  colliders: TheaterColliderSet,
  maxDist = 4.8,
): string | null {
  let bestSeatId: string | null = null;
  let bestDist = maxDist;

  const boxes = colliders.seatGazeBoxes;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const ox = origin.x - b.cx;
    const oy = origin.y - b.cy;
    const oz = origin.z - b.cz;

    // Quick sphere reject before rotating ray into OBB frame
    const approxRadiusSq = b.hx * b.hx + b.hy * b.hy + b.hz * b.hz;
    const maxCheck = bestDist + Math.sqrt(approxRadiusSq);
    if (ox * ox + oy * oy + oz * oz > maxCheck * maxCheck) {
      continue;
    }

    _gazeLocalOrigin.set(
      ox * b.cosY - oz * b.sinY,
      oy,
      ox * b.sinY + oz * b.cosY,
    );
    _gazeLocalDir.set(
      dir.x * b.cosY - dir.z * b.sinY,
      dir.y,
      dir.x * b.sinY + dir.z * b.cosY,
    );

    let tMin = 0.25;
    let tMax = bestDist;

    // X slab
    if (Math.abs(_gazeLocalDir.x) < 1e-6) {
      if (_gazeLocalOrigin.x < -b.hx || _gazeLocalOrigin.x > b.hx) continue;
    } else {
      const invD = 1 / _gazeLocalDir.x;
      let t1 = (-b.hx - _gazeLocalOrigin.x) * invD;
      let t2 = (b.hx - _gazeLocalOrigin.x) * invD;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    // Y slab
    if (Math.abs(_gazeLocalDir.y) < 1e-6) {
      if (_gazeLocalOrigin.y < -b.hy || _gazeLocalOrigin.y > b.hy) continue;
    } else {
      const invD = 1 / _gazeLocalDir.y;
      let t1 = (-b.hy - _gazeLocalOrigin.y) * invD;
      let t2 = (b.hy - _gazeLocalOrigin.y) * invD;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    // Z slab
    if (Math.abs(_gazeLocalDir.z) < 1e-6) {
      if (_gazeLocalOrigin.z < -b.hz || _gazeLocalOrigin.z > b.hz) continue;
    } else {
      const invD = 1 / _gazeLocalDir.z;
      let t1 = (-b.hz - _gazeLocalOrigin.z) * invD;
      let t2 = (b.hz - _gazeLocalOrigin.z) * invD;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    if (tMin < bestDist) {
      bestDist = tMin;
      bestSeatId = b.seatId;
    }
  }

  return bestSeatId;
}

/**
 * Collect solid structural meshes inside the auditorium & corridor for Hall Orbit camera raycasting.
 * Skips sky domes, volumetric light beams, additive glow washes, sprites, points, and lines.
 */
export function collectCollidableMeshes(root: THREE.Object3D | null): THREE.Object3D[] {
  const result: THREE.Object3D[] = [];
  if (!root) return result;

  root.updateWorldMatrix(true, true);
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (!obj.visible) return;
    if (obj.userData?.noCameraCollide) return;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    let hasSolidMat = false;
    for (let i = 0; i < mats.length; i++) {
      const mat = mats[i];
      if (!mat) continue;
      if (mat.blending === THREE.AdditiveBlending) continue;
      if (mat.side === THREE.BackSide) continue;
      if (mat.transparent && mat.opacity < 0.45) continue;
      if (mat.depthWrite === false) continue;
      hasSolidMat = true;
      break;
    }
    if (!hasSolidMat) return;

    const geo = obj.geometry;
    if (geo) {
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      if (geo.boundingSphere) {
        _tmpSphere.copy(geo.boundingSphere).applyMatrix4(obj.matrixWorld);
        if (_tmpSphere.radius > 65) return; // Skip ocean / sky dome outer shells
      }
    }

    result.push(obj);
  });

  return result;
}

/**
 * Raycast from OrbitControls target toward camera.position and pull camera inward on obstruction hit.
 */
export function resolveOrbitRayCollision(
  target: THREE.Vector3,
  camPos: THREE.Vector3,
  meshes: THREE.Object3D[],
): void {
  if (meshes.length === 0) return;
  _orbitDir.subVectors(camPos, target);
  const dist = _orbitDir.length();
  if (dist < 1.0) return;

  _orbitDir.divideScalar(dist);
  _orbitRaycaster.set(target, _orbitDir);
  _orbitRaycaster.near = 0.35;
  _orbitRaycaster.far = dist;

  const hits = _orbitRaycaster.intersectObjects(meshes, false);
  for (let i = 0; i < hits.length; i++) {
    const h = hits[i];
    if (h.distance > 0.35 && h.distance < dist - 0.16) {
      const safeDist = Math.max(1.35, h.distance - 0.32);
      camPos.copy(target).addScaledVector(_orbitDir, safeDist);
      return;
    }
  }
}

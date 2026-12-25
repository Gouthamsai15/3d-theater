import { SeatData, SeatStatus, TheaterConfiguration } from '../../types/cinema';

export interface VioletWaveSectionMeta {
  id: 'prime' | 'classic';
  label: string;
  rowIndices: number[]; // ordered back-to-front (highest rowIndex first)
}

export interface VioletWaveRowSpec {
  rowIndex: number; // 0 = A (front), 14 = O (back)
  rowLabel: string;
  section: VioletWaveSectionMeta['id'];
  y: number;
  z: number;
  leftBlockSeats: number[]; // 1..12
  centerRightBlockSeats: number[]; // 13..21
  rightWingSeats: number[]; // 22..24 on rows G..O only (behind front-right EXIT alcove)
}

export const VIOLET_AUDITORIUM_W = 24.4;
export const VIOLET_AUDITORIUM_L = 28.6;
export const VIOLET_AUDITORIUM_H = 11.4;

export const VIOLET_SEAT_SPACING = 0.78;
export const VIOLET_ROW_SPACING = 1.24;
export const VIOLET_ROW_ELEVATION = 0.31;
export const VIOLET_FIRST_ROW_Z = -3.9;
export const VIOLET_NUM_ROWS = 15; // A..O

// Block horizontal anchors (x meters) matching reference photo proportions:
// Left Block: seats 1..12 -> x = -10.18 .. -1.60
export const VIOLET_COL1_X = -10.18;
// Center Aisle (1.30m wide, glowing blue-violet step strips): x ∈ [-1.21, +0.09]
export const VIOLET_CENTER_AISLE_X = -0.56;
export const VIOLET_CENTER_AISLE_HALF_W = 0.64;
// Center-Right Block: seats 13..21 (9 seats) -> x = +0.48 .. +6.72
export const VIOLET_COL13_X = 0.48;
// Wide Right Main Illuminated Stepped Aisle (1.92m wide, blue-violet strips + center dots): x ∈ [+7.11, +9.03]
export const VIOLET_RIGHT_AISLE_X = 8.07;
export const VIOLET_RIGHT_AISLE_HALF_W = 0.96;
// Upper-Right Wing (seats 22..24, 3 seats on rows G..O directly behind front-right ENTRANCE wall): x = +9.42 .. +10.98
export const VIOLET_COL22_X = 9.42;

// Solid matte-black sloped parapet wall separating the wide right stepped aisle from the front-right ENTRANCE promenade
export const VIOLET_PARAPET_X = 9.06;
export const VIOLET_EXIT_WALKWAY_X_MIN = 9.16;
export const VIOLET_EXIT_WALKWAY_X_MAX = 12.0;
export const VIOLET_EXIT_DOOR_CENTER_X = 10.6;
export const VIOLET_EXIT_DOOR_Z = 2.92; // tucked cleanly under front lip of Row G (row 6 zFront = 2.92)
export const VIOLET_PARAPET_Z_FRONT = -4.52;
export const VIOLET_PARAPET_Z_BACK = 3.34;
export const VIOLET_RIGHT_WING_START_ROW = 6; // Row G (index 6)

const ROW_LABELS = 'ABCDEFGHIJKLMNO';
const LEFT_BLOCK = Array.from({ length: 12 }, (_, i) => i + 1); // 1..12
const CENTER_RIGHT_BLOCK = Array.from({ length: 9 }, (_, i) => i + 13); // 13..21
const RIGHT_WING_BLOCK = [22, 23, 24];

export const VIOLET_WAVE_SECTIONS: VioletWaveSectionMeta[] = [
  {
    id: 'prime',
    label: 'PRIME ROWS',
    rowIndices: [14, 13, 12, 11, 10, 9, 8, 7, 6], // O down to G (includes 3-seat right wing 22-24)
  },
  {
    id: 'classic',
    label: 'CLASSIC ROWS',
    rowIndices: [5, 4, 3, 2, 1, 0], // F down to A (open front-right EXIT walkway & alcove)
  },
];

/**
 * Exact 342-seat asymmetric map modeled on the reference photograph:
 * - 15 raked stadium rows (A–O)
 * - Left block: 12 seats (1–12) every row = 180
 * - Center-right block: 9 seats (13–21) every row = 135
 * - Upper-right wing (behind the front-right EXIT vomitory enclosure): 3 seats (22–24) on rows G–O = 27
 * Total = 342 seats (all available, zero prices).
 */
export const VIOLET_WAVE_ROWS: VioletWaveRowSpec[] = Array.from(
  { length: VIOLET_NUM_ROWS },
  (_, rowIndex) => {
    const isUpper = rowIndex >= VIOLET_RIGHT_WING_START_ROW;
    return {
      rowIndex,
      rowLabel: ROW_LABELS[rowIndex],
      section: isUpper ? 'prime' : 'classic',
      y: Number((rowIndex * VIOLET_ROW_ELEVATION).toFixed(3)),
      z: Number((VIOLET_FIRST_ROW_Z + rowIndex * VIOLET_ROW_SPACING).toFixed(3)),
      leftBlockSeats: LEFT_BLOCK,
      centerRightBlockSeats: CENTER_RIGHT_BLOCK,
      rightWingSeats: isUpper ? RIGHT_WING_BLOCK : [],
    };
  },
);

export function getVioletSeatX(seatNumber: number): number {
  if (seatNumber <= 12) {
    return VIOLET_COL1_X + (seatNumber - 1) * VIOLET_SEAT_SPACING;
  }
  if (seatNumber <= 21) {
    return VIOLET_COL13_X + (seatNumber - 13) * VIOLET_SEAT_SPACING;
  }
  return VIOLET_COL22_X + (seatNumber - 22) * VIOLET_SEAT_SPACING;
}

export function getVioletWaveAisleXs(): number[] {
  return [VIOLET_CENTER_AISLE_X, VIOLET_RIGHT_AISLE_X];
}

export function getVioletTierMetrics(backZ: number): {
  row: number;
  y: number;
  z: number;
  depth: number;
  height: number;
  zFront: number;
  zBack: number;
}[] {
  return VIOLET_WAVE_ROWS.map((spec) => {
    const isLast = spec.rowIndex === VIOLET_WAVE_ROWS.length - 1;
    const zFront = spec.z - VIOLET_ROW_SPACING * 0.5;
    const zBack = isLast ? backZ + 0.25 : spec.z + VIOLET_ROW_SPACING * 0.5;
    const depth = zBack - zFront;
    const centerZ = (zFront + zBack) * 0.5;
    return {
      row: spec.rowIndex,
      y: spec.y,
      z: centerZ,
      depth,
      height: Math.max(0.22, spec.y + 0.14),
      zFront,
      zBack,
    };
  });
}

export function generateVioletWaveSeats(config: TheaterConfiguration): SeatData[] {
  const seats: SeatData[] = [];
  const { screenPosition, seatEyeOffsetY, accessibleSeatIds } = config;

  for (const rowSpec of VIOLET_WAVE_ROWS) {
    const allSeatNums = [
      ...rowSpec.leftBlockSeats,
      ...rowSpec.centerRightBlockSeats,
      ...rowSpec.rightWingSeats,
    ];

    for (const s of allSeatNums) {
      const seatId = `${rowSpec.rowLabel}${s}`;
      const seatX = Number(getVioletSeatX(s).toFixed(3));
      const seatY = rowSpec.y;
      const seatZ = rowSpec.z;

      let status: SeatStatus = 'available';
      if (accessibleSeatIds.includes(seatId)) {
        status = 'accessible';
      } else if (rowSpec.section === 'prime') {
        status = 'premium';
      }

      const dCenter = Math.abs(seatX - VIOLET_CENTER_AISLE_X);
      const dRight = Math.abs(seatX - VIOLET_RIGHT_AISLE_X);
      const nearestAisleX = dCenter <= dRight ? VIOLET_CENTER_AISLE_X : VIOLET_RIGHT_AISLE_X;

      seats.push({
        id: seatId,
        rowIndex: rowSpec.rowIndex,
        rowLabel: rowSpec.rowLabel,
        seatNumber: s,
        status,
        mapX: s - 1,
        mapY: rowSpec.rowIndex,
        worldPosition: [seatX, seatY, seatZ],
        eyePosition: [seatX, Number((seatY + seatEyeOffsetY).toFixed(3)), Number((seatZ + 0.08).toFixed(3))],
        lookAtTarget: [screenPosition[0], screenPosition[1], screenPosition[2]],
        nearestAisleX,
        yaw: 0,
        theaterId: config.theaterId,
      });
    }
  }

  return seats;
}

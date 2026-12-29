import { SeatData, SeatStatus, TheaterConfiguration, TheaterId } from '../../types/cinema';

export type TriadTheaterId =
  | 'standard_2d_amber_702'
  | 'standard_2d_azure_702'
  | 'standard_2d_emerald_296';

export type TriadTierId = 'exec' | 'exec_plus' | 'gold';

export interface TriadRowSpec {
  rowIndex: number;
  rowLabel: string;
  tier: TriadTierId;
  blocks: number[]; // seat counts per block separated by vertical aisles
  totalSeats: number;
  seatSpacing: number;
  extraZBefore: number; // cross-aisle concourse or extra VIP legroom before this row
  extraYBefore: number; // extra vertical riser step at cross-aisle / VIP row
}

export interface TriadSectionMeta {
  id: TriadTierId;
  label: string;
  subtitle: string;
  rowRange: string;
  count: number;
  colorHex: string;
  rowIndices: number[];
}

export function isMultiplexTriadId(id: string): id is TriadTheaterId {
  return (
    id === 'standard_2d_amber_702' ||
    id === 'standard_2d_azure_702' ||
    id === 'standard_2d_emerald_296'
  );
}

export function isMultiplexTriadStyle(style: string): boolean {
  return (
    style === 'amber_atrium_ribs' ||
    style === 'azure_prism_facets' ||
    style === 'emerald_loft_louvers'
  );
}

const LABELS = 'ABCDEFGHIJKLMNOPQRSTUVWXY';

// ---------------------------------------------------------------------------
// Screen 1: Amber Atrium 702 (25 rows A-Y)
// Exec A-N = 408 (A-B: 24, C-N: 30) | Exec+ O-X = 272 (O-V: 28, W-X: 24) | Gold Y = 22
// Total = 408 + 272 + 22 = 702 EXACT
// ---------------------------------------------------------------------------
export const AMBER_702_ROWS: TriadRowSpec[] = Array.from({ length: 25 }, (_, i) => {
  const rowLabel = LABELS[i];
  if (i <= 1) {
    return { rowIndex: i, rowLabel, tier: 'exec', blocks: [6, 12, 6], totalSeats: 24, seatSpacing: 0.78, extraZBefore: 0, extraYBefore: 0 };
  }
  if (i <= 13) {
    return { rowIndex: i, rowLabel, tier: 'exec', blocks: [7, 16, 7], totalSeats: 30, seatSpacing: 0.76, extraZBefore: 0, extraYBefore: 0 };
  }
  if (i === 14) {
    // Wide cross-aisle concourse between Exec (N) and Exec+ (O) lined up with left/right wall entrances
    return { rowIndex: i, rowLabel, tier: 'exec_plus', blocks: [7, 14, 7], totalSeats: 28, seatSpacing: 0.80, extraZBefore: 1.65, extraYBefore: 0.34 };
  }
  if (i <= 21) {
    return { rowIndex: i, rowLabel, tier: 'exec_plus', blocks: [7, 14, 7], totalSeats: 28, seatSpacing: 0.80, extraZBefore: 0, extraYBefore: 0 };
  }
  if (i <= 23) {
    return { rowIndex: i, rowLabel, tier: 'exec_plus', blocks: [6, 12, 6], totalSeats: 24, seatSpacing: 0.82, extraZBefore: 0, extraYBefore: 0 };
  }
  // Gold Y: 22 VIP elevated recliners
  return { rowIndex: i, rowLabel, tier: 'gold', blocks: [6, 10, 6], totalSeats: 22, seatSpacing: 0.94, extraZBefore: 0.55, extraYBefore: 0.28 };
});

// ---------------------------------------------------------------------------
// Screen 2: Azure Prism 702 (Infinity Vision Passive 3D, A-Y)
// Exec A-L = 344 (A-D: 26, E-L: 30) | Exec+ M-X = 336 (12x28) | Gold Y = 22
// Total = 344 + 336 + 22 = 702 EXACT (24 Exec/Exec+ rows + Gold Y VIP row)
// ---------------------------------------------------------------------------
export const AZURE_702_ROWS: TriadRowSpec[] = Array.from({ length: 25 }, (_, i) => {
  const rowLabel = LABELS[i];
  if (i <= 3) {
    return { rowIndex: i, rowLabel, tier: 'exec', blocks: [6, 7, 7, 6], totalSeats: 26, seatSpacing: 0.78, extraZBefore: 0, extraYBefore: 0 };
  }
  if (i <= 11) {
    return { rowIndex: i, rowLabel, tier: 'exec', blocks: [7, 8, 8, 7], totalSeats: 30, seatSpacing: 0.76, extraZBefore: 0, extraYBefore: 0 };
  }
  if (i === 12) {
    // Sweeping central concourse between Exec (L) and Exec+ (M)
    return { rowIndex: i, rowLabel, tier: 'exec_plus', blocks: [6, 8, 8, 6], totalSeats: 28, seatSpacing: 0.80, extraZBefore: 1.85, extraYBefore: 0.36 };
  }
  if (i <= 23) {
    return { rowIndex: i, rowLabel, tier: 'exec_plus', blocks: [6, 8, 8, 6], totalSeats: 28, seatSpacing: 0.80, extraZBefore: 0, extraYBefore: 0 };
  }
  // Gold Y: 22 VIP elevated recliners (4-block layout 5-6-6-5)
  return { rowIndex: i, rowLabel, tier: 'gold', blocks: [5, 6, 6, 5], totalSeats: 22, seatSpacing: 0.94, extraZBefore: 0.55, extraYBefore: 0.28 };
});

// ---------------------------------------------------------------------------
// Screen 3: Emerald Loft 296 (Single Executive Class, 14 rows A-N)
// A-B: 16 (3-10-3) | C-N: 22 (5-12-5) -> 32 + 264 = 296 EXACT
// ---------------------------------------------------------------------------
export const EMERALD_296_ROWS: TriadRowSpec[] = Array.from({ length: 14 }, (_, i) => {
  const rowLabel = LABELS[i];
  if (i <= 1) {
    return { rowIndex: i, rowLabel, tier: 'exec', blocks: [3, 10, 3], totalSeats: 16, seatSpacing: 0.86, extraZBefore: 0, extraYBefore: 0 };
  }
  return { rowIndex: i, rowLabel, tier: 'exec', blocks: [5, 12, 5], totalSeats: 22, seatSpacing: 0.82, extraZBefore: 0, extraYBefore: 0 };
});

export function getTriadRowSpecs(theaterId: TheaterId): TriadRowSpec[] {
  if (theaterId === 'standard_2d_amber_702') return AMBER_702_ROWS;
  if (theaterId === 'standard_2d_azure_702') return AZURE_702_ROWS;
  if (theaterId === 'standard_2d_emerald_296') return EMERALD_296_ROWS;
  return [];
}

export function getTriadSections(theaterId: TheaterId): TriadSectionMeta[] {
  if (theaterId === 'standard_2d_amber_702') {
    return [
      { id: 'gold', label: 'GOLD VIP', subtitle: 'Row Y · Elevated rear balcony loungers', rowRange: 'Y', count: 22, colorHex: '#b58b38', rowIndices: [24] },
      { id: 'exec_plus', label: 'EXECUTIVE+', subtitle: 'Rows O–X · Above lateral N/O cross-aisle concourse', rowRange: 'O–X', count: 272, colorHex: '#8f5b33', rowIndices: [23, 22, 21, 20, 19, 18, 17, 16, 15, 14] },
      { id: 'exec', label: 'EXECUTIVE', subtitle: 'Rows A–N · Lower stadium deck', rowRange: 'A–N', count: 408, colorHex: '#7d4638', rowIndices: [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0] },
    ];
  }
  if (theaterId === 'standard_2d_azure_702') {
    return [
      { id: 'gold', label: 'GOLD VIP', subtitle: 'Row Y · Elevated rear Infinity Vision deck', rowRange: 'Y', count: 22, colorHex: '#c9b079', rowIndices: [24] },
      { id: 'exec_plus', label: 'EXECUTIVE+', subtitle: 'Rows M–X · Above sweeping L/M concourse · 4-block aisles', rowRange: 'M–X', count: 336, colorHex: '#1e5c6b', rowIndices: [23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12] },
      { id: 'exec', label: 'EXECUTIVE', subtitle: 'Rows A–L · Front-left ENTRANCE promenade · 4-block aisles', rowRange: 'A–L', count: 344, colorHex: '#28466e', rowIndices: [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0] },
    ];
  }
  if (theaterId === 'standard_2d_emerald_296') {
    return [
      { id: 'exec', label: 'EXECUTIVE', subtitle: 'Rows A–N · Single class stadium · Front-left ENTRANCE alcove', rowRange: 'A–N', count: 296, colorHex: '#1f5946', rowIndices: [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0] },
    ];
  }
  return [];
}

/**
 * Computes consistent aisle center X positions from the reference widest row of each screen.
 */
export function getTriadAisleXs(config: TheaterConfiguration): number[] {
  const specs = getTriadRowSpecs(config.theaterId);
  if (specs.length === 0) return [];
  const gap = config.aisleGapWidth;
  // Use row with largest totalSeats as anchor for perfectly straight vertical stair aisles
  const ref = specs.reduce((best, r) => (r.totalSeats > best.totalSeats ? r : best), specs[0]);
  const xs: number[] = [];
  let cursor = 0;
  const rawAisles: number[] = [];
  for (let b = 0; b < ref.blocks.length; b++) {
    const count = ref.blocks[b];
    for (let s = 0; s < count; s++) {
      xs.push(cursor);
      if (s < count - 1) cursor += ref.seatSpacing;
    }
    if (b < ref.blocks.length - 1) {
      rawAisles.push(cursor + (ref.seatSpacing + gap) * 0.5);
      cursor += ref.seatSpacing + gap;
    }
  }
  const center = (xs[0] + xs[xs.length - 1]) * 0.5;
  return rawAisles.map((a) => Number((a - center).toFixed(3)));
}

/**
 * Computes the Z center and Y elevation of the main cross-aisle concourse (used for side entrances
 * on Amber Atrium 702 at N/O and concourse trim on Azure Prism 702 at L/M).
 */
export function getTriadCrossAisleInfo(config: TheaterConfiguration): { z: number; y: number } | null {
  const specs = getTriadRowSpecs(config.theaterId);
  let z = config.firstRowZ;
  let y = 0;
  for (let r = 0; r < specs.length; r++) {
    const spec = specs[r];
    if (spec.extraZBefore >= 1.2) {
      return {
        z: z + spec.extraZBefore * 0.5 - config.rowSpacing * 0.5,
        y: y + spec.extraYBefore * 0.5,
      };
    }
    z += config.rowSpacing + spec.extraZBefore;
    y += config.rowElevationStep + spec.extraYBefore;
  }
  return null;
}

/**
 * Exact row-by-row seat layout generator for Screens 1, 2, and 3.
 * Aligns every block symmetrically around the screen centerline with straight vertical stair aisles.
 */
export function generateMultiplexTriadSeats(config: TheaterConfiguration): SeatData[] {
  const specs = getTriadRowSpecs(config.theaterId);
  const seats: SeatData[] = [];
  if (specs.length === 0) return seats;

  const aisleGap = config.aisleGapWidth;
  const aisleXs = getTriadAisleXs(config);
  const refAisleCount = aisleXs.length;

  let curZ = config.firstRowZ;
  let curY = 0;

  for (let r = 0; r < specs.length; r++) {
    const spec = specs[r];
    if (r > 0) {
      curZ += config.rowSpacing + spec.extraZBefore;
      curY += config.rowElevationStep + spec.extraYBefore;
    }

    // Build X coordinates strictly aligned around each vertical aisle column so aisles stay arrow-straight
    const rowXs: number[] = [];
    if (spec.blocks.length === refAisleCount + 1) {
      for (let b = 0; b < spec.blocks.length; b++) {
        const count = spec.blocks[b];
        if (b === 0) {
          // Right-aligned to first vertical aisle
          const edgeX = aisleXs[0] - aisleGap * 0.5 - spec.seatSpacing * 0.45;
          for (let s = count - 1; s >= 0; s--) {
            rowXs.push(edgeX - s * spec.seatSpacing);
          }
        } else if (b === spec.blocks.length - 1) {
          // Left-aligned to last vertical aisle
          const edgeX = aisleXs[aisleXs.length - 1] + aisleGap * 0.5 + spec.seatSpacing * 0.45;
          for (let s = 0; s < count; s++) {
            rowXs.push(edgeX + s * spec.seatSpacing);
          }
        } else {
          // Centered cleanly between left & right vertical aisles bounding this middle block
          const spanMid = (aisleXs[b - 1] + aisleXs[b]) * 0.5;
          const blockW = (count - 1) * spec.seatSpacing;
          const startX = spanMid - blockW * 0.5;
          for (let s = 0; s < count; s++) {
            rowXs.push(startX + s * spec.seatSpacing);
          }
        }
      }
    }

    const tierY = Number(curY.toFixed(3));
    const seatZ = Number(curZ.toFixed(3));

    for (let s = 1; s <= spec.totalSeats; s++) {
      const seatX = Number((rowXs[s - 1] ?? 0).toFixed(3));
      const seatId = `${spec.rowLabel}${s}`;
      let status: SeatStatus = 'available';
      if (config.unavailableSeatIds.includes(seatId)) {
        status = 'unavailable';
      } else if (config.accessibleSeatIds.includes(seatId)) {
        status = 'accessible';
      } else if (spec.tier === 'gold' || spec.tier === 'exec_plus') {
        status = 'premium';
      }

      let nearestAisleX = aisleXs[0] ?? 0;
      let minDist = Math.abs(seatX - nearestAisleX);
      for (const ax of aisleXs) {
        const d = Math.abs(seatX - ax);
        if (d < minDist) {
          minDist = d;
          nearestAisleX = ax;
        }
      }

      const eyeY = Number((tierY + config.seatEyeOffsetY).toFixed(3));
      seats.push({
        id: seatId,
        rowIndex: r,
        rowLabel: spec.rowLabel,
        seatNumber: s,
        status,
        mapX: s - 1,
        mapY: r,
        worldPosition: [seatX, tierY, seatZ],
        eyePosition: [seatX, eyeY, Number((seatZ + 0.08).toFixed(3))],
        lookAtTarget: [config.screenPosition[0], config.screenPosition[1], config.screenPosition[2]],
        nearestAisleX: Number(nearestAisleX.toFixed(3)),
        yaw: 0,
        theaterId: config.theaterId,
      });
    }
  }

  return seats;
}

/**
 * Exact tier riser platform metrics matching every seat's worldPosition.y and z,
 * including the wide N/O (Amber 702) and L/M (Azure 702) cross-aisle concourses
 * and the elevated Gold Y VIP deck flush against the rear wall.
 */
export function getTriadTierMetrics(
  config: TheaterConfiguration,
): { row: number; y: number; z: number; depth: number; height: number }[] {
  const specs = getTriadRowSpecs(config.theaterId);
  const backZ = config.auditoriumLength / 2;
  const arr: { row: number; y: number; z: number; depth: number; height: number }[] = [];
  let curZ = config.firstRowZ;
  let curY = 0;

  for (let r = 0; r < specs.length; r++) {
    const spec = specs[r];
    if (r > 0) {
      curZ += config.rowSpacing + spec.extraZBefore;
      curY += config.rowElevationStep + spec.extraYBefore;
    }
    const isLast = r === specs.length - 1;
    const prevExtra = spec.extraZBefore;
    const treadStartZ = curZ - config.rowSpacing * 0.5 - prevExtra * 0.85;
    const treadEndZ = isLast
      ? backZ + 0.5
      : curZ + config.rowSpacing * 0.5 + (specs[r + 1]?.extraZBefore ?? 0) * 0.15;
    const depth = Math.max(config.rowSpacing, treadEndZ - treadStartZ);
    const centerZ = (treadStartZ + treadEndZ) * 0.5;
    arr.push({
      row: r,
      y: Number(curY.toFixed(3)),
      z: Number(centerZ.toFixed(3)),
      depth: Number(depth.toFixed(3)),
      height: Math.max(0.18, curY + 0.12),
    });
  }
  return arr;
}

export function getTriadTopTierY(config: TheaterConfiguration): number {
  const tiers = getTriadTierMetrics(config);
  return tiers.length > 0 ? tiers[tiers.length - 1].y : (config.seatingRows - 1) * config.rowElevationStep;
}

/**
 * Helper used by SeatModels to give Executive, Executive+, and Gold tiers distinct matte upholstery
 * hues inside Amber Atrium 702 and Azure Prism 702.
 */
export function getTriadSeatTierColor(theaterId: TheaterId, rowIndex: number, fallback: string): string {
  const specs = getTriadRowSpecs(theaterId);
  const spec = specs[rowIndex];
  if (!spec) return fallback;
  if (theaterId === 'standard_2d_amber_702') {
    if (spec.tier === 'gold') return '#b58b38';
    if (spec.tier === 'exec_plus') return '#8f5b33';
    return '#7d4638';
  }
  if (theaterId === 'standard_2d_azure_702') {
    if (spec.tier === 'gold') return '#c2a66d';
    if (spec.tier === 'exec_plus') return '#1e5c6b';
    return '#28466e';
  }
  if (theaterId === 'standard_2d_emerald_296') {
    return '#1f5946';
  }
  return fallback;
}

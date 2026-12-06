// Travel Suitcase layout (docs/specs/travel-suitcase.md, AC-25). Pure, no Phaser.
// One shelf safe zone per orientation and one grid fitter replace per-count special cases, so the
// item grid stays clear of the case, the HUD, the Language House plant and lamp, and the
// bottom-right Bip corner. All values are game coordinates (landscape 1280x800, portrait 800x1280).

export interface Point {
  x: number;
  y: number;
}

export interface GameRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type SuitcaseOrientation = 'landscape' | 'portrait';

export interface SuitcaseLayout {
  caseCenter: Point;
  caseScale: number;
  /** One centre per shelf cell (a pile of copies uses one cell). */
  choiceSpots: Point[];
}

/** Side of one shelf cell (an item drawn at 150 game px). */
export const CELL_SIZE = 150;
/** Most shelf cells the zone can hold (3 x 3). The busiest level uses 8. */
export const MAX_SHELF_CELLS = 9;

const CASE_ART_W = 640;
const MAX_COLS = 3;

interface OrientationLayout {
  caseCenter: (w: number) => Point;
  caseScale: number;
  /** Cells are fitted inside this rectangle (cell edges included). */
  shelfZone: GameRect;
  /** Cell step caps, so short rows do not spread to the zone edges. */
  maxStepX: number;
  maxStepY: number;
  /** Rows start at the top of the zone (portrait: close to the case) or are centred in it. */
  alignY: 'top' | 'center';
}

const LAYOUTS: Record<SuitcaseOrientation, OrientationLayout> = {
  landscape: {
    caseCenter: () => ({ x: 320, y: 435 }),
    caseScale: 520 / CASE_ART_W,
    // Right of the case (x 60-580), below the HUD, left of the plant (x >= 1108) and lamp, above the Bip corner.
    shelfZone: { x: 615, y: 200, width: 485, height: 560 },
    maxStepX: 230,
    maxStepY: 190,
    alignY: 'center',
  },
  portrait: {
    caseCenter: (w) => ({ x: w / 2, y: 365 }),
    caseScale: 600 / CASE_ART_W,
    // Under the case (y 159-571), above the bottom-right Bip corner (y > 1150).
    shelfZone: { x: 40, y: 640, width: 720, height: 510 },
    maxStepX: 220,
    maxStepY: 190,
    alignY: 'top',
  },
};

/**
 * Areas the shelf must never cover, in game coordinates: the plant and lamp of the Language House
 * background and the Bip help corner. Plant and lamp are the union of today's SVG background
 * (plant x 1110-1222, y 390-578; lamp x 1076-1184, y 0-140) and the coming WebP background
 * (`feat/scene-bg-webp`, 1600x1000 cover-scaled to 1280x800: plant x 1152-1280, y 396-616;
 * lamp x 1112-1256, y 0-180). The e2e layout check (AC-25) reads these, so it holds on both.
 */
export const SUITCASE_KEEP_OUT: Record<SuitcaseOrientation, Record<'plant' | 'lamp' | 'bipCorner', GameRect | null>> = {
  landscape: {
    plant: { x: 1108, y: 388, width: 172, height: 228 },
    lamp: { x: 1074, y: 0, width: 182, height: 180 },
    bipCorner: { x: 1140, y: 640, width: 140, height: 160 },
  },
  portrait: {
    plant: null,
    lamp: null,
    bipCorner: { x: 680, y: 1150, width: 120, height: 130 },
  },
};

export function orientationOf(w: number, h: number): SuitcaseOrientation {
  return w >= h ? 'landscape' : 'portrait';
}

export function shelfZone(orientation: SuitcaseOrientation): GameRect {
  return { ...LAYOUTS[orientation].shelfZone };
}

/**
 * Fits `cellCount` cells into the zone: up to 3 columns, as many rows as needed, each row centred,
 * the last row holding the remainder. Steps never drop below the cell size, so cells never overlap.
 */
export function fitShelfGrid(zone: GameRect, cellCount: number, maxStepX: number, maxStepY: number, alignY: 'top' | 'center'): Point[] {
  const n = Math.max(0, Math.min(MAX_SHELF_CELLS, cellCount));
  if (n === 0) return [];
  const cols = Math.min(MAX_COLS, n);
  const rows = Math.ceil(n / cols);
  const stepX = Math.max(CELL_SIZE, Math.min(maxStepX, zone.width / cols));
  const stepY = Math.max(CELL_SIZE, Math.min(maxStepY, zone.height / rows));
  const centerX = zone.x + zone.width / 2;
  const firstY = alignY === 'top' ? zone.y + stepY / 2 : zone.y + zone.height / 2 - ((rows - 1) * stepY) / 2;
  const spots: Point[] = [];
  for (let r = 0; r < rows; r++) {
    const inRow = Math.min(cols, n - r * cols);
    const startX = centerX - ((inRow - 1) * stepX) / 2;
    for (let c = 0; c < inRow; c++) spots.push({ x: startX + c * stepX, y: firstY + r * stepY });
  }
  return spots;
}

/** Case placement and one shelf spot per cell for a `w` x `h` game. */
export function computeSuitcaseLayout(w: number, h: number, cellCount: number): SuitcaseLayout {
  const o = LAYOUTS[orientationOf(w, h)];
  return {
    caseCenter: o.caseCenter(w),
    caseScale: o.caseScale,
    choiceSpots: fitShelfGrid(o.shelfZone, cellCount, o.maxStepX, o.maxStepY, o.alignY),
  };
}

/**
 * Offsets of the copies of one pile inside its cell and their drawn size. Copies sit side by side
 * (2), in a triangle (3), or in two rows (4-6), each fully visible so a child can count them.
 */
export function pileOffsets(copies: number): { offsets: Point[]; size: number } {
  if (copies <= 1) return { offsets: [{ x: 0, y: 0 }], size: CELL_SIZE };
  const size = Math.round(CELL_SIZE * 0.48);
  const row = (n: number, y: number, step: number): Point[] =>
    Array.from({ length: n }, (_, k) => ({ x: (k - (n - 1) / 2) * step, y }));
  if (copies === 2) return { offsets: row(2, 0, 76), size };
  if (copies === 3) return { offsets: [...row(2, -30, 76), ...row(1, 32, 76)], size };
  if (copies === 4) return { offsets: [...row(2, -32, 76), ...row(2, 32, 76)], size };
  const top = Math.ceil(copies / 2);
  return { offsets: [...row(top, -32, 48), ...row(copies - top, 32, 48)], size };
}

/** Where copy `stack` (0 = first) of a packed item sits relative to its pack slot (640x440 case units). */
export const STACK_STEP: Point = { x: 12, y: -8 };
export const MAX_STACK = 5;

export function stackOffset(stack: number): Point {
  const k = Math.max(0, Math.min(MAX_STACK - 1, stack));
  return k === 0 ? { x: 0, y: 0 } : { x: STACK_STEP.x * k, y: STACK_STEP.y * k };
}

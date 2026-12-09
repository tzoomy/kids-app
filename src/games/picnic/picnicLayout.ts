// Pure layout for Picnic Train in both supported orientations (1280x800 and 800x1280). No Phaser, so it is unit-testable.
// The train is laid out with src/anim/trainLayout.ts (planTrainView): passengers are never shown smaller than
// TRAIN_LAYOUT.minPassengerHeight, and the camera pans along the train instead of shrinking it. The wheels run on the track
// of the picnic background; the cargo shelf (load) or the number cards (missing) sit in the sky band above the passengers,
// and at the bottom are the picnic basket and the go flag.
// All values are game px; the game is FIT-scaled, so at the two supported sizes 1 game px = 1 CSS px.
import { TRAIN_LAYOUT, planTrainCars, trainContentWidth, type TrainCarType } from '../../anim/trainLayout';
import { fitReplaySpot, replaySpot } from '../../ui/gameReplayStyle';
import { MAX_LOAD } from './picnicLogic';

export interface LayoutRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Top band reserved for the DOM HUD bar. */
export const TOP_RESERVED = 128;
export const MIN_TAP = 64;
/** Seat cushion centres as a fraction of a piece's width (read off art/train/car.svg and car-single.svg). */
const SEAT_FRACTIONS: Record<TrainCarType, readonly number[]> = { car: [0.3, 0.7], single: [0.5] };
/** Cushion top as a fraction of the piece height (art y 122 of 260). */
const SEAT_TOP_FRACTION = 122 / 260;
const SEAT_HIT_WIDTH = 104;
/** Seat tap rectangles start this far above a passenger's head. */
const SEAT_HIT_PAD = 12;
/**
 * Bottom of the train pieces (the wheels) in game px: on the track of the picnic background (art/scenes/picnic-train), not on
 * the fence. Landscape: near rail at y 608-624. Portrait: rails at y 834-890 (the WebP background redo has them at 860-925).
 */
const WHEEL_LINE = { landscape: 620, portrait: 880 } as const;
/** Gap between the items band (shelf, cards) and the HUD above it or the seat tap rectangles below it. */
const BAND_GAP = 12;
const SIDE_MARGIN = 28;
const VISIBLE_MARGIN = 8;

export interface TrainPieceLayout {
  type: 'engine' | TrainCarType;
  /** Content coordinates (before the pan): left edge. */
  x: number;
  width: number;
}

export interface SeatLayout {
  index: number;
  /** Seat centre x in content coordinates. */
  cx: number;
  /** Seat centre x on screen, after the pan. */
  pageCx: number;
  /** Feet line of a seated passenger on screen. */
  feetY: number;
  /** Tap rectangle on screen (after the pan). */
  hit: LayoutRect;
  /** The whole tap rectangle is inside the screen. */
  visible: boolean;
}

export interface PicnicLayout {
  width: number;
  height: number;
  landscape: boolean;
  scale: number;
  /** Display height of a seated passenger (never below TRAIN_LAYOUT.minPassengerHeight). */
  passengerHeight: number;
  /** Left shift that centres a short train on screen. */
  originX: number;
  /** Camera scroll in content pixels. */
  offsetX: number;
  contentWidth: number;
  trainTop: number;
  trainHeight: number;
  pieces: TrainPieceLayout[];
  seats: SeatLayout[];
  basket: { x: number; y: number; width: number; height: number; hit: LayoutRect };
  go: { x: number; y: number; width: number; height: number; hit: LayoutRect };
  shelf: { slots: LayoutRect[] };
}

export interface PicnicLayoutOptions {
  seatCount: number;
  /** 0-based seat the camera must keep in view. */
  focusSeat: number;
  /** When this scroll already shows the focus seat it is kept, so the camera does not jitter. */
  currentOffsetX?: number;
  /** Cargo shelf slots (default MAX_LOAD; the stretch load levels use 20). */
  shelfCapacity?: number;
  /** Game units per CSS px (default 1); keeps shelf slots at least 64 CSS px when the canvas is scaled down. */
  unitsPerCss?: number;
}

export interface TrainBand {
  trainTop: number;
  trainHeight: number;
  scale: number;
  /** Top of the seat tap rectangles (the full-size train). */
  seatTop: number;
  /** The items band (cargo shelf, number cards) between the HUD and the passengers: rows are bottom-aligned on `itemsBottom`. */
  itemsTop: number;
  itemsBottom: number;
}

/** Vertical metrics of the train and of the items band above it, shared with `shelfSlotRects` and `cardRects`. */
export function trainBand(width: number, height: number): TrainBand {
  const landscape = width >= height;
  const scale = Math.max(1, TRAIN_LAYOUT.minPassengerHeight / TRAIN_LAYOUT.passengerHeightAtScale1);
  const trainHeight = TRAIN_LAYOUT.pieceHeight * scale;
  const trainTop = (landscape ? WHEEL_LINE.landscape : WHEEL_LINE.portrait) - trainHeight;
  const seatTop = trainTop + trainHeight * SEAT_TOP_FRACTION - TRAIN_LAYOUT.passengerHeightAtScale1 * scale - SEAT_HIT_PAD;
  return { trainTop, trainHeight, scale, seatTop, itemsTop: TOP_RESERVED + BAND_GAP, itemsBottom: seatTop - BAND_GAP };
}

function fittedReplaySpot(width: number, height: number, unitsPerCss: number) {
  return fitReplaySpot(replaySpot(width, height), width, unitsPerCss, 76 * unitsPerCss);
}

/**
 * Left edge of a centred block of rows whose top is `top`. A block that rises into the replay button's band is centred in the
 * room left of the button instead, so no slot or card sits under it.
 */
function rowsLeft(width: number, height: number, rowWidth: number, top: number, unitsPerCss = 1): number {
  const spot = fittedReplaySpot(width, height, unitsPerCss);
  if (top >= spot.y + spot.radius + BAND_GAP) return (width - rowWidth) / 2;
  const right = spot.x - spot.radius - BAND_GAP;
  return SIDE_MARGIN + (right - SIDE_MARGIN - rowWidth) / 2;
}

/** `count` square rects of `size` in rows of `perRow`, filled in index order, the last row on the items band bottom. */
function bandRows(width: number, height: number, count: number, perRow: number, size: number, gap: number, unitsPerCss = 1): LayoutRect[] {
  const { itemsBottom } = trainBand(width, height);
  const rows = Math.ceil(count / perRow);
  const top = itemsBottom - rows * size - (rows - 1) * gap;
  const left = rowsLeft(width, height, perRow * size + (perRow - 1) * gap, top, unitsPerCss);
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    return { x: left + col * (size + gap), y: top + row * (size + gap), width: size, height: size };
  });
}

/** Landscape cargo shelf: MAX_LOAD slots in one row, gap 6. */
const SHELF_GAP = 6;
/**
 * Portrait cargo shelf: MAX_LOAD slots in PORTRAIT_SHELF_ROWS rows. A portrait phone FIT-scales the 800 px wide game by
 * about 0.45 (360 CSS px), so one row of ten 69 px slots became 31 CSS px targets (portrait audit H4). Two rows of five
 * give 139 px slots (about 63 CSS px at 360 wide, 72 at 412) and fit in the items band above the passengers.
 */
const PORTRAIT_SHELF_ROWS = 2;
const PORTRAIT_SHELF_GAP = 12;
const PORTRAIT_SLOT_MAX = 140;

function fitSlotSize(
  width: number,
  height: number,
  perRow: number,
  rows: number,
  gap: number,
  cap: number,
  unitsPerCss: number,
  clampHeight: boolean,
): number {
  const { itemsTop, itemsBottom } = trainBand(width, height);
  const fullFitW = Math.floor((width - 2 * SIDE_MARGIN - (perRow - 1) * gap) / perRow);
  const fitH = clampHeight ? Math.floor((itemsBottom - itemsTop - (rows - 1) * gap) / rows) : Infinity;
  let size = Math.floor(Math.min(Math.max(MIN_TAP, 64 * unitsPerCss, Math.min(cap, fullFitW, fitH)), fullFitW, fitH));
  const spot = fittedReplaySpot(width, height, unitsPerCss);
  const replayBandBottom = spot.y + spot.radius + BAND_GAP;
  if (itemsBottom - rows * size - (rows - 1) * gap < replayBandBottom) {
    const replayFitW = Math.floor((spot.x - spot.radius - BAND_GAP - SIDE_MARGIN - (perRow - 1) * gap) / perRow);
    const belowReplayMax = Math.floor((itemsBottom - replayBandBottom - (rows - 1) * gap) / rows);
    size = Math.min(size, Math.max(replayFitW, belowReplayMax));
  }
  return size;
}

function slotSize(width: number, height: number, unitsPerCss = 1): number {
  return fitSlotSize(width, height, MAX_LOAD, 1, SHELF_GAP, 76, unitsPerCss, false);
}

/**
 * Stretch shelf (age-5 L9-L10, `capacity` > MAX_LOAD): rows of 10 in landscape and rows of 5 in portrait, each slot as
 * large as fits in the items band above the passengers, capped at the normal sizes. Portrait slots stay above 48 CSS px
 * on a 360 px phone (about 112 game px, see picnic-train.stretch.test.ts).
 */
function stretchSlotRects(width: number, height: number, capacity: number, unitsPerCss = 1): LayoutRect[] {
  const landscape = width >= height;
  const perRow = landscape ? MAX_LOAD : Math.ceil(MAX_LOAD / PORTRAIT_SHELF_ROWS);
  const rows = Math.ceil(capacity / perRow);
  const gap = landscape ? SHELF_GAP : PORTRAIT_SHELF_GAP;
  const cap = landscape ? 76 : PORTRAIT_SLOT_MAX;
  const size = fitSlotSize(width, height, perRow, rows, gap, cap, unitsPerCss, true);
  return bandRows(width, height, capacity, perRow, size, gap, unitsPerCss);
}

/**
 * Cargo shelf slots (load task) in the items band above the passengers: one row in landscape, PORTRAIT_SHELF_ROWS rows in
 * portrait. Filled in index order. `capacity` above MAX_LOAD (stretch levels) uses `stretchSlotRects`; the default keeps the
 * 10-slot shelf.
 */
export function shelfSlotRects(width: number, height: number, capacity: number = MAX_LOAD, unitsPerCss = 1): LayoutRect[] {
  if (capacity > MAX_LOAD) return stretchSlotRects(width, height, capacity, unitsPerCss);
  if (width >= height) return bandRows(width, height, MAX_LOAD, MAX_LOAD, slotSize(width, height, unitsPerCss), SHELF_GAP, unitsPerCss);
  const perRow = Math.ceil(MAX_LOAD / PORTRAIT_SHELF_ROWS);
  const size = fitSlotSize(width, height, perRow, PORTRAIT_SHELF_ROWS, PORTRAIT_SHELF_GAP, PORTRAIT_SLOT_MAX, unitsPerCss, false);
  return bandRows(width, height, MAX_LOAD, perRow, size, PORTRAIT_SHELF_GAP, unitsPerCss);
}

/** Number cards 1..count in one centred row in the items band above the passengers (same band as the cargo shelf). */
export function cardRects(width: number, height: number, count: number): LayoutRect[] {
  const gap = 8;
  const fit = Math.floor((width - 2 * SIDE_MARGIN - (count - 1) * gap) / Math.max(1, count));
  const size = Math.max(MIN_TAP, Math.min(110, fit));
  return bandRows(width, height, count, Math.max(1, count), size, gap);
}

export function computePicnicLayout(width: number, height: number, options: PicnicLayoutOptions): PicnicLayout {
  const landscape = width >= height;
  const seatCount = Math.max(1, Math.min(10, Math.round(options.seatCount)));
  const { trainTop, trainHeight, scale, seatTop } = trainBand(width, height);
  // `trainBand` applies the same minimum passenger scale as planTrainView; the pan below centres the focus seat.
  const contentWidth = trainContentWidth(seatCount, scale);
  const originX = Math.max(0, (width - contentWidth) / 2);
  const maxOffset = Math.max(0, contentWidth - width);

  // Pieces and seat centres in content coordinates.
  const pieces: TrainPieceLayout[] = [{ type: 'engine', x: 0, width: TRAIN_LAYOUT.engineWidth * scale }];
  const seatCenters: number[] = [];
  let x = TRAIN_LAYOUT.engineWidth * scale;
  for (const car of planTrainCars(seatCount)) {
    const w = (car.type === 'single' ? TRAIN_LAYOUT.carSingleWidth : TRAIN_LAYOUT.carWidth) * scale;
    pieces.push({ type: car.type, x, width: w });
    for (const fraction of SEAT_FRACTIONS[car.type].slice(0, car.seats)) seatCenters.push(x + fraction * w);
    x += w;
  }

  const focus = Math.max(0, Math.min(seatCenters.length - 1, Math.round(options.focusSeat)));
  const hitLeft = (cx: number, offset: number) => originX + cx - offset - SEAT_HIT_WIDTH / 2;
  const showsFocus = (offset: number) => {
    const left = hitLeft(seatCenters[focus], offset);
    return left >= VISIBLE_MARGIN && left + SEAT_HIT_WIDTH <= width - VISIBLE_MARGIN;
  };
  let offsetX: number;
  if (options.currentOffsetX !== undefined && showsFocus(Math.max(0, Math.min(maxOffset, options.currentOffsetX)))) {
    offsetX = Math.max(0, Math.min(maxOffset, options.currentOffsetX));
  } else {
    offsetX = maxOffset === 0 ? 0 : Math.max(0, Math.min(maxOffset, seatCenters[focus] - width / 2));
  }

  const passengerHeight = TRAIN_LAYOUT.passengerHeightAtScale1 * scale;
  const feetY = trainTop + trainHeight * SEAT_TOP_FRACTION;
  const hitHeight = passengerHeight + 2 * SEAT_HIT_PAD;
  const seats: SeatLayout[] = seatCenters.map((cx, index) => {
    const left = hitLeft(cx, offsetX);
    const hit: LayoutRect = { x: left, y: seatTop, width: SEAT_HIT_WIDTH, height: hitHeight };
    return {
      index,
      cx,
      pageCx: originX + cx - offsetX,
      feetY,
      hit,
      visible: left >= 0 && left + SEAT_HIT_WIDTH <= width,
    };
  });

  // Basket and go flag at the bottom.
  const basketSize = landscape ? 150 : 190;
  const basketCy = height - 24 - basketSize / 2;
  const basketCx = width / 2;
  const goSize = landscape ? 112 : 128;
  const goCx = basketCx + basketSize / 2 + 28 + goSize / 2;
  const goCy = basketCy + basketSize / 2 - goSize / 2;
  const basket = {
    x: basketCx,
    y: basketCy,
    width: basketSize,
    height: basketSize,
    hit: { x: basketCx - basketSize / 2, y: basketCy - basketSize / 2, width: basketSize, height: basketSize },
  };
  const go = {
    x: goCx,
    y: goCy,
    width: goSize,
    height: goSize,
    hit: { x: goCx - goSize / 2, y: goCy - goSize / 2, width: goSize, height: goSize },
  };

  // Cargo shelf: MAX_LOAD slots above the passengers (one row in landscape, two rows in portrait).
  const slots = shelfSlotRects(width, height, options.shelfCapacity ?? MAX_LOAD, options.unitsPerCss ?? 1);

  return {
    width,
    height,
    landscape,
    scale,
    passengerHeight,
    originX,
    offsetX,
    contentWidth,
    trainTop,
    trainHeight,
    pieces,
    seats,
    basket,
    go,
    shelf: { slots },
  };
}

// Pure layout of the Memory Game: the play grid of 8 to 32 square cards, and the pair-picker chrome, in both game sizes
// (1280x800 landscape, 800x1280 portrait) around the chrome kit's back button (top-left) and Bip (bottom-right). No Phaser.
import type { KitPlacement } from '../../ui/chromeKit';
import { MEMORY_PAIR_COUNTS, type MemoryPairCount } from './deck';

export { MEMORY_PAIR_COUNTS };

export interface GridRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MemoryGridLayout {
  landscape: boolean;
  cols: number;
  rows: number;
  /** Card side, game px. */
  card: number;
  gap: number;
  /** Centre and size of every card, in deck order. */
  slots: Array<{ x: number; y: number; size: number }>;
  /** The rectangle the grid had to fit in. */
  area: GridRect;
}

const SIDE = 24;
const GAP_FRACTION = 0.1;
const KIT_GAP = 12;

/** The free rectangle for the play cards: below the back button, clear of Bip's corner. */
export function memoryArea(width: number, height: number, kit: KitPlacement): GridRect {
  const landscape = width >= height;
  const top = kit.back.y + kit.back.size / 2 + 8;
  if (landscape) {
    const right = Math.min(width - SIDE, kit.bip.x - kit.bip.size / 2 - KIT_GAP);
    return { x: SIDE, y: top, width: right - SIDE, height: height - SIDE - top };
  }
  const bottom = kit.bip.y - kit.bip.size / 2 - KIT_GAP;
  return { x: SIDE, y: top, width: width - 2 * SIDE, height: bottom - top };
}

/** Picks the column count that gives the biggest square card, then centres the grid in the area. */
export function computeMemoryGrid(count: number, width: number, height: number, kit: KitPlacement): MemoryGridLayout {
  const landscape = width >= height;
  const area = memoryArea(width, height, kit);
  let best = { cols: 1, rows: count, card: 0, gap: 0 };
  for (let cols = 2; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    const byW = area.width / (cols + GAP_FRACTION * (cols - 1));
    const byH = area.height / (rows + GAP_FRACTION * (rows - 1));
    const card = Math.floor(Math.min(byW, byH, 220));
    if (card > best.card) best = { cols, rows, card, gap: Math.round(card * GAP_FRACTION) };
  }
  const { cols, rows, card, gap } = best;
  const gridH = rows * card + (rows - 1) * gap;
  const y0 = area.y + (area.height - gridH) / 2;
  const slots: MemoryGridLayout['slots'] = [];
  for (let i = 0; i < count; i++) {
    const r = Math.floor(i / cols);
    const inRow = Math.min(cols, count - r * cols);
    const rowW = inRow * card + (inRow - 1) * gap;
    const x0 = area.x + (area.width - rowW) / 2;
    const c = i - r * cols;
    slots.push({ x: x0 + c * (card + gap) + card / 2, y: y0 + r * (card + gap) + card / 2, size: card });
  }
  return { landscape, cols, rows, card, gap, slots, area };
}

export interface PickerModeSlot {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PickerChrome {
  landscape: boolean;
  /** Two Hebrew mode cards at the top of the picker: identical (right in RTL) and related (left). */
  modes: { identical: PickerModeSlot; related: PickerModeSlot };
  prompt: { x: number; y: number; font: number };
  counts: Array<{ count: MemoryPairCount; x: number; y: number; size: number }>;
  scroll: GridRect;
  surprise: { x: number; y: number; w: number; h: number };
  start: { x: number; y: number; w: number; h: number };
}

/** Pair-count row, scroll area and the two action buttons, clear of the kit. */
export function computePickerChrome(width: number, height: number, kit: KitPlacement): PickerChrome {
  const landscape = width >= height;
  const right = landscape ? Math.min(width - SIDE, kit.bip.x - kit.bip.size / 2 - KIT_GAP) : width - SIDE;
  const backBottom = kit.back.y + kit.back.size / 2;
  const promptFont = 28;
  // Compact mode row under the back button; count-chip and action-button sizes stay as they were.
  const modeGap = 16;
  const modeH = Math.min(56, Math.max(40, Math.round(Math.min(width, height) * 0.055)));
  const modeW = Math.min(300, (right - SIDE - modeGap) / 2);
  const modeY = backBottom + 8 + modeH / 2;
  const modeMid = (SIDE + right) / 2;
  const modes = {
    identical: { x: modeMid + modeGap / 2 + modeW / 2, y: modeY, w: modeW, h: modeH },
    related: { x: modeMid - modeGap / 2 - modeW / 2, y: modeY, w: modeW, h: modeH },
  };
  const promptY = modeY + modeH / 2 + 8 + promptFont / 2;
  const countSize = Math.min(64, Math.max(44, Math.floor((right - SIDE) / (MEMORY_PAIR_COUNTS.length * 1.2))));
  const countY = promptY + promptFont / 2 + 8 + countSize / 2;
  const gap = countSize * 0.18;
  const total = MEMORY_PAIR_COUNTS.length * countSize + (MEMORY_PAIR_COUNTS.length - 1) * gap;
  const x0 = SIDE + (right - SIDE - total) / 2 + countSize / 2;
  const counts = MEMORY_PAIR_COUNTS.map((count, i) => ({ count, x: x0 + i * (countSize + gap), y: countY, size: countSize }));

  const btnH = Math.min(88, Math.max(64, Math.round(Math.min(width, height) * 0.08)));
  const btnW = Math.min(280, Math.max(160, (right - SIDE - 24) / 2));
  let surprise: PickerChrome['surprise'];
  let start: PickerChrome['start'];
  let scrollBottom: number;
  if (landscape) {
    const cy = height - SIDE - btnH / 2;
    const mid = (SIDE + right) / 2;
    surprise = { x: mid - 12 - btnW / 2, y: cy, w: btnW, h: btnH };
    start = { x: mid + 12 + btnW / 2, y: cy, w: btnW, h: btnH };
    scrollBottom = cy - btnH / 2 - 12;
  } else {
    const bottom = kit.bip.y - kit.bip.size / 2 - KIT_GAP;
    const cy = bottom - btnH / 2;
    const mid = width / 2;
    surprise = { x: mid - 12 - btnW / 2, y: cy, w: btnW, h: btnH };
    start = { x: mid + 12 + btnW / 2, y: cy, w: btnW, h: btnH };
    scrollBottom = cy - btnH / 2 - 12;
  }
  const scrollTop = countY + countSize / 2 + 12;
  return {
    landscape,
    modes,
    prompt: { x: (SIDE + right) / 2, y: promptY, font: promptFont },
    counts,
    scroll: { x: SIDE, y: scrollTop, width: right - SIDE, height: Math.max(80, scrollBottom - scrollTop) },
    surprise,
    start,
  };
}

export interface PickerSlot {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Uniform cells for every pair in the scroll area (positions relative to the area's top-left). */
export function computePickerSlots(count: number, area: GridRect, landscape: boolean): { cols: number; rows: number; slot: PickerSlot[] } {
  const cols = Math.max(2, Math.min(landscape ? 5 : 3, count));
  const rows = Math.ceil(count / cols);
  const gap = 12;
  const slotW = Math.floor((area.width - gap * (cols - 1)) / cols);
  const slotH = Math.round(slotW * 0.78);
  const slots: PickerSlot[] = [];
  for (let i = 0; i < count; i++) {
    const r = Math.floor(i / cols);
    const c = i - r * cols;
    slots.push({ x: c * (slotW + gap) + slotW / 2, y: r * (slotH + gap) + slotH / 2, w: slotW, h: slotH });
  }
  return { cols, rows, slot: slots };
}

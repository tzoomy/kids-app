// Pure layout of the Memory Game card grid (docs/specs/memory-game.md): fits 8 to 32 square cards in both game sizes
// (1280x800 landscape, 800x1280 portrait) around the chrome kit's back button (top-left) and Bip (bottom-right). No Phaser.
import type { KitPlacement } from '../../ui/chromeKit';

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
  /** The level strip's centre line, game px. */
  stripY: number;
}

const SIDE = 24;
const GAP_FRACTION = 0.1;
const STRIP_H = 64;
const KIT_GAP = 12;

/** The free rectangle for the cards: below the top band (back button row and the level strip), clear of Bip's corner. */
export function memoryArea(width: number, height: number, kit: KitPlacement): { area: GridRect; stripY: number } {
  const landscape = width >= height;
  const topBand = kit.back.y + kit.back.size / 2 + 8;
  const stripY = topBand + STRIP_H / 2;
  const top = topBand + STRIP_H + 4;
  if (landscape) {
    // Bip owns the bottom-right corner: the grid leaves its column free and uses the full height.
    const right = Math.min(width - SIDE, kit.bip.x - kit.bip.size / 2 - KIT_GAP);
    return { area: { x: SIDE, y: top, width: right - SIDE, height: height - SIDE - top }, stripY };
  }
  const bottom = kit.bip.y - kit.bip.size / 2 - KIT_GAP;
  return { area: { x: SIDE, y: top, width: width - 2 * SIDE, height: bottom - top }, stripY };
}

/** Picks the column count that gives the biggest square card, then centres the grid in the area. */
export function computeMemoryGrid(count: number, width: number, height: number, kit: KitPlacement): MemoryGridLayout {
  const landscape = width >= height;
  const { area, stripY } = memoryArea(width, height, kit);
  let best = { cols: 1, rows: count, card: 0, gap: 0 };
  for (let cols = 2; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    // card*cols + gap*(cols-1) <= width with gap = GAP_FRACTION * card.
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
  return { landscape, cols, rows, card, gap, slots, area, stripY };
}

// Pure layout of the Memory Game: the play grid of 8 to 32 square cards, and the pair-picker chrome, in the landscape game
// sizes (game-shell AC-33) around the chrome kit's back button (top-left) and Bip (bottom-right). No Phaser.
import { KIT_BUTTON_PX, KIT_MARGIN_PX, type KitPlacement } from '../../ui/chromeKit';
import { MEMORY_PAIR_COUNTS, type MemoryPairCount } from './deck';

export { MEMORY_PAIR_COUNTS };

export interface GridRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MemoryGridLayout {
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

/**
 * The free rectangle for the play cards: below the back button and the DOM top bar (star pill), clear of Bip's corner.
 * `hudBottom` is the measured bottom of that bar in game px from the canvas top. The bar is CSS sized, so on a small canvas
 * scale it reaches lower than the back button; without a finite measurement only the back button counts.
 */
export function memoryArea(width: number, height: number, kit: KitPlacement, hudBottom?: number): GridRect {
  const hud = hudBottom !== undefined && Number.isFinite(hudBottom) ? hudBottom : 0;
  const top = Math.max(kit.back.y + kit.back.size / 2, hud) + 8;
  const right = Math.min(width - SIDE, kit.bip.x - kit.bip.size / 2 - KIT_GAP);
  return { x: SIDE, y: top, width: right - SIDE, height: height - SIDE - top };
}

/** Picks the column count that gives the biggest square card, then centres the grid in the area. */
export function computeMemoryGrid(
  count: number,
  width: number,
  height: number,
  kit: KitPlacement,
  hudBottom?: number,
): MemoryGridLayout {
  const area = memoryArea(width, height, kit, hudBottom);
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
  return { cols, rows, card, gap, slots, area };
}

export interface PickerModeSlot {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PickerChrome {
  /** Two Hebrew mode cards in the top row: identical (right in RTL) and related (left). */
  modes: { identical: PickerModeSlot; related: PickerModeSlot };
  prompt: { x: number; y: number; font: number };
  counts: Array<{ count: MemoryPairCount; x: number; y: number; size: number }>;
  scroll: GridRect;
  surprise: { x: number; y: number; w: number; h: number };
  start: { x: number; y: number; w: number; h: number };
}

/** How far right the DOM top bar beside the back button reaches: the star pill alone, or with the time chips too. */
export const PICKER_HUD_RIGHT = { stars: 192, time: 420 } as const;

/**
 * The top row beside the back button and its DOM chips (pair counts, then the two mode cards), the prompt, a full-width scroll
 * area and the two action buttons. When the time chips leave no room, the counts drop to a second row with the prompt beside
 * them. Only the action row has to keep out of Bip's corner.
 */
export function computePickerChrome(
  width: number,
  height: number,
  kit: KitPlacement,
  timeChips = false,
  /** CSS px per game px of the FIT-scaled canvas (`canvas box width / game width`, as in chromeKitOverlay). */
  cssScale = 1,
  /**
   * Right edge of the DOM star pill (or the whole DOM top bar when the time chips show), in game px from the canvas's left
   * edge, measured from the DOM. The pill grows with the star count, so when it is measurable the row starts after it plus
   * KIT_GAP; otherwise the fixed PICKER_HUD_RIGHT estimate is used.
   */
  measuredHudRight?: number,
): PickerChrome {
  const right = width - SIDE;
  // The DOM bar starts after the kit back button (game px, scales with the canvas) plus a 12 CSS px gap and the CSS-sized
  // pills, so below scale 1 only the part past the back button grows, by 1 / cssScale.
  const scale = cssScale > 0 ? Math.min(cssScale, 1) : 1;
  const backReach = KIT_MARGIN_PX + KIT_BUTTON_PX;
  const estimate = backReach + ((timeChips ? PICKER_HUD_RIGHT.time : PICKER_HUD_RIGHT.stars) - backReach) / scale;
  const measured = measuredHudRight !== undefined && Number.isFinite(measuredHudRight) && measuredHudRight > 0;
  const hudRight = measured ? measuredHudRight + KIT_GAP : estimate;
  const rowLeft = Math.max(kit.back.x + kit.back.size / 2 + KIT_GAP, hudRight);
  const rowY = kit.back.y;

  const countSize = 64;
  const countGap = 10;
  const countsW = MEMORY_PAIR_COUNTS.length * countSize + (MEMORY_PAIR_COUNTS.length - 1) * countGap;
  const modeGap = 12;
  const groupGap = 16;
  const modeH = 56;
  const oneRow = right - rowLeft >= countsW + groupGap + 2 * 220 + modeGap;
  const modeW = Math.min(260, (right - rowLeft - modeGap - (oneRow ? countsW + groupGap : 0)) / 2);
  // One row: centred after the chips. Two rows: the mode cards keep to the right, clear of the chips.
  const modesW = 2 * modeW + modeGap;
  const countsX = oneRow ? rowLeft + (right - rowLeft - (countsW + groupGap + modesW)) / 2 : (width - countsW) / 2;
  const countsY = oneRow ? rowY : rowY + kit.back.size / 2 + 8 + countSize / 2;
  const relatedX = (oneRow ? countsX + countsW + groupGap : right - modesW) + modeW / 2;
  const counts = MEMORY_PAIR_COUNTS.map((count, i) => ({ count, x: countsX + countSize / 2 + i * (countSize + countGap), y: countsY, size: countSize }));
  const modes = {
    identical: { x: relatedX + modeW + modeGap, y: rowY, w: modeW, h: modeH },
    related: { x: relatedX, y: rowY, w: modeW, h: modeH },
  };

  const promptFont = 28;
  const prompt = oneRow
    ? { x: width / 2, y: rowY + kit.back.size / 2 + 8 + promptFont / 2, font: promptFont }
    : { x: (countsX + countsW + right) / 2, y: countsY, font: promptFont };

  const btnH = 72;
  const btnW = 280;
  const cy = height - SIDE - btnH / 2;
  const mid = Math.min(width / 2, kit.bip.x - kit.bip.size / 2 - KIT_GAP - 12 - btnW);
  const surprise = { x: mid - 12 - btnW / 2, y: cy, w: btnW, h: btnH };
  const start = { x: mid + 12 + btnW / 2, y: cy, w: btnW, h: btnH };

  const scrollTop = (oneRow ? prompt.y + promptFont / 2 : countsY + countSize / 2) + 12;
  const scrollBottom = cy - btnH / 2 - 12;
  return {
    modes,
    prompt,
    counts,
    scroll: { x: SIDE, y: scrollTop, width: width - 2 * SIDE, height: scrollBottom - scrollTop },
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

/** Room kept inside the scroll area for the selected glow (5 px) and the card shadow (4 px), which its mask would cut. */
const PICKER_PAD = 5;
/** Picker cell height / width. */
const PICKER_CELL_ASPECT = 0.78;

/**
 * Uniform cells for every pair, with every row inside the scroll area (positions relative to the area's top-left): picks
 * the column count that gives the biggest cell for the width and the height, then centres the grid.
 */
export function computePickerSlots(count: number, area: GridRect): { cols: number; rows: number; slot: PickerSlot[] } {
  const gap = 12;
  const width = area.width - 2 * PICKER_PAD;
  const height = area.height - 2 * PICKER_PAD;
  let best = { cols: 1, rows: count, slotW: 0 };
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    const byW = Math.floor((width - gap * (cols - 1)) / cols);
    const byH = Math.floor(Math.floor((height - gap * (rows - 1)) / rows) / PICKER_CELL_ASPECT);
    const slotW = Math.min(byW, byH);
    if (slotW > best.slotW) best = { cols, rows, slotW };
  }
  const { cols, rows, slotW } = best;
  const slotH = Math.round(slotW * PICKER_CELL_ASPECT);
  const x0 = PICKER_PAD + (width - (cols * slotW + (cols - 1) * gap)) / 2;
  const y0 = PICKER_PAD + (height - (rows * slotH + (rows - 1) * gap)) / 2;
  const slots: PickerSlot[] = [];
  for (let i = 0; i < count; i++) {
    const r = Math.floor(i / cols);
    const c = i - r * cols;
    slots.push({ x: x0 + c * (slotW + gap) + slotW / 2, y: y0 + r * (slotH + gap) + slotH / 2, w: slotW, h: slotH });
  }
  return { cols, rows, slot: slots };
}

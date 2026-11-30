// Free placement: where the rotate handle sits and how big its hit area is. Pure TS, no Phaser. Spec: docs/specs/workshop-features.md (AC-13).
import { isRotatable, type PartRotation } from './rotation';
import type { Box } from './geometry';
import { BOARD_WIDTH, cssToBoard } from './scale';

/** The handle's hit side on the shortest axis (CSS px), computed from the live board scale like the grab pads. */
export const HANDLE_MIN_CSS = 48;
/** The board height the handle is clamped into (the board is 1280 x 800). */
export const BOARD_HEIGHT = 800;
/** A safety margin so rounding in the page-rect conversion never lands under 48 CSS px. */
const MARGIN_CSS = 0.5;

export interface HandleLayout {
  /** Centre, board px. */
  x: number;
  y: number;
  /** Hit size, board px (square). */
  w: number;
  h: number;
}

/**
 * The handle of a selected part: a square at the top-right corner of the part's box, at least 48 CSS px on both axes at the live
 * scale (`cssPerBoard`; 0.8 when unusable), clamped inside the board. Null for a fixed part or a part still in the tray (hidden,
 * never a locked cue).
 */
export function handleLayout(args: { rotation: PartRotation; placed: boolean; box: Box; cssPerBoard: number | undefined }): HandleLayout | null {
  if (!isRotatable(args.rotation) || !args.placed) return null;
  const side = Math.ceil(cssToBoard(HANDLE_MIN_CSS + MARGIN_CSS, args.cssPerBoard));
  const half = side / 2;
  const x = Math.min(BOARD_WIDTH - half, Math.max(half, args.box.maxX));
  const y = Math.min(BOARD_HEIGHT - half, Math.max(half, args.box.minY));
  return { x, y, w: side, h: side };
}

/** The part box of a sprite's display rectangle (a mirrored sprite reports a negative width or height). */
export function boxFromBounds(r: { x: number; y: number; width: number; height: number }): Box {
  const x2 = r.x + r.width;
  const y2 = r.y + r.height;
  return { minX: Math.min(r.x, x2), maxX: Math.max(r.x, x2), minY: Math.min(r.y, y2), maxY: Math.max(r.y, y2) };
}

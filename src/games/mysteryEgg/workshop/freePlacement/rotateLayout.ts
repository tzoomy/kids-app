// Free placement: where the rotate handle sits and how big its hit area is. Pure TS, no Phaser. Spec: docs/specs/workshop-features.md (AC-13).
import { isRotatable, type PartRotation } from './rotation';
import type { Box } from './geometry';
import { BOARD_WIDTH, cssToBoard } from './scale';

/** The drawn handle disc (CSS px). The hit matches the disc (the owner dropped the 72 CSS px rule on 2026-12-03). */
export const HANDLE_ART_CSS = 48;
/** The handle's hit side (CSS px); equals the drawn disc. */
export const HANDLE_MIN_CSS = HANDLE_ART_CSS;
/** The board height the handle is clamped into (the board is 1280 x 800). */
export const BOARD_HEIGHT = 800;
/** A safety margin so rounding in the page-rect conversion never lands under the CSS minimum. */
const MARGIN_CSS = 0.5;

export interface HandleLayout {
  /** Centre, board px. */
  x: number;
  y: number;
  /** Hit size, board px (square). */
  w: number;
  h: number;
  /** Drawn disc side, board px (the 48 CSS px visual). */
  art: number;
}

/**
 * The handle of a selected part: a square at the top-right corner of the part's box. The hit matches the 48 CSS px drawn disc
 * at the live scale (`cssPerBoard`; 0.8 when unusable) and is clamped fully inside the board. Null for a fixed part or a part
 * still in the tray (hidden, never a locked cue). `corner: 'left'` puts it on the top-LEFT corner (the rotate handle of a part that
 * also flips, so it never covers the flip handle).
 */
export function handleLayout(args: { rotation: PartRotation; placed: boolean; box: Box; cssPerBoard: number | undefined; corner?: 'left' | 'right' }): HandleLayout | null {
  if (!isRotatable(args.rotation) || !args.placed) return null;
  const side = Math.ceil(cssToBoard(HANDLE_MIN_CSS + MARGIN_CSS, args.cssPerBoard));
  const art = Math.ceil(cssToBoard(HANDLE_ART_CSS + MARGIN_CSS, args.cssPerBoard));
  const half = side / 2;
  const x = Math.min(BOARD_WIDTH - half, Math.max(half, args.corner === 'left' ? args.box.minX : args.box.maxX));
  const y = Math.min(BOARD_HEIGHT - half, Math.max(half, args.box.minY));
  return { x, y, w: side, h: side, art };
}

/** The box of a sprite of `w` x `h` (its ART size, never its enlarged hit area) centred on a point. */
export function centredBox(center: { x: number; y: number }, w: number, h: number): Box {
  return { minX: center.x - w / 2, maxX: center.x + w / 2, minY: center.y - h / 2, maxY: center.y + h / 2 };
}

/** Is `p` (board px) inside a shown handle's hit square? (Bug (c) guard: a press there belongs to the handle, whatever the hit order.) */
export function pointInHandle(layout: HandleLayout | null, p: { x: number; y: number }): boolean {
  return layout !== null && Math.abs(p.x - layout.x) <= layout.w / 2 && Math.abs(p.y - layout.y) <= layout.h / 2;
}

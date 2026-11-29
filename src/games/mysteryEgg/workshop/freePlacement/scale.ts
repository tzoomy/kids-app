// Free placement: CSS px <-> board px. The board is 1280 px wide; the canvas shows it at a real display scale.
// Spec: docs/specs/workshop-free-placement.md (AC-02).

/** CSS px per board px used when the real display scale is unknown (1280 board px shown as 1024 CSS px). */
export const DEFAULT_CSS_PER_BOARD = 0.8;
export const BOARD_WIDTH = 1280;

/** The soft magnet reaches this far (CSS px), clamped to [MAGNET_MIN_BOARD, MAGNET_MAX_BOARD] board px. */
export const MAGNET_CSS = 48;
export const MAGNET_MIN_BOARD = 40;
export const MAGNET_MAX_BOARD = 110;

function usable(cssPerBoard: number | undefined): cssPerBoard is number {
  return typeof cssPerBoard === 'number' && Number.isFinite(cssPerBoard) && cssPerBoard > 0;
}

/** CSS px per board px from the canvas' real display width (and the camera zoom); the fallback when it is unusable. */
export function displayScale(displayWidth: number | undefined, zoom = 1): number {
  if (!usable(displayWidth) || !usable(zoom)) return DEFAULT_CSS_PER_BOARD;
  return (displayWidth / BOARD_WIDTH) * zoom;
}

/** Board px = css px / (css px per board px). An unusable scale falls back to 0.8. */
export function cssToBoard(px: number, cssPerBoard: number | undefined): number {
  return px / (usable(cssPerBoard) ? cssPerBoard : DEFAULT_CSS_PER_BOARD);
}

export function magnetRadiusBoard(cssPerBoard: number | undefined): number {
  return Math.min(MAGNET_MAX_BOARD, Math.max(MAGNET_MIN_BOARD, cssToBoard(MAGNET_CSS, cssPerBoard)));
}

// Workshop L20 HUD layout (world px, 1280x800): where the buttons, the tray and the robot sit, and the in-level home button's size. Pure
// data, no Phaser, so a unit test can check the buttons against the machine's geometry (tests/unit/workshop-l20.hud.test.ts). Spec:
// docs/specs/workshop-l20.md (AC-18), docs/specs/workshop-features.md (AC-19).

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface ButtonSpot {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The box of a button centred on (x, y). */
export function buttonBox(b: ButtonSpot): Box {
  return { x0: b.x - b.w / 2, y0: b.y - b.h / 2, x1: b.x + b.w / 2, y1: b.y + b.h / 2 };
}

/** The board the scenes letterbox (FIT): one board px is `boardFitScale` CSS px. */
const BOARD = { width: 1280, height: 800 } as const;

/** CSS px per board px of the letterboxed 1280x800 board in a viewport: the smaller of the two axis ratios. */
export function boardFitScale(viewport: { width: number; height: number }): number {
  return Math.min(viewport.width / BOARD.width, viewport.height / BOARD.height);
}

/**
 * In-level HUD buttons (the home/exit button; lead decision 2026-12-02 on Maor's tablet note): a visible disc of 58 CSS px with an
 * invisible hit of at least 72 CSS px. The home-screen chrome kit's 96 CSS px rule (docs/specs/home-h2.md) is separate.
 */
export const HUD_DISC_CSS = 58;
export const HUD_HIT_CSS = 72;
/** A safety margin so rounding in the page-rect conversion never lands the hit under 72 CSS px. */
const HUD_HIT_MARGIN_CSS = 0.5;
/** The smallest supported board scale (portrait 800 wide = 0.625); the home spot covers the hit at this scale. */
const MIN_SUPPORTED_SCALE = 800 / BOARD.width;

/** The home disc and its hit, board px, for a board scale `cssPerWorld` (CSS px per board px; a broken scale reads as 1). */
export function hudButtonSize(cssPerWorld: number): { disc: number; hit: number } {
  const s = Number.isFinite(cssPerWorld) && cssPerWorld > 0 ? cssPerWorld : 1;
  const disc = HUD_DISC_CSS / s;
  return { disc, hit: Math.max(disc, Math.ceil((HUD_HIT_CSS + HUD_HIT_MARGIN_CSS) / s)) };
}

export const PLAY_BUTTON: ButtonSpot = { x: 955, y: 750, w: 210, h: 100 };
/** The home button's centre; `w`/`h` are its largest hit (the smallest supported board scale), used as the free-placement keep-out. */
const HOME_HIT_MAX = hudButtonSize(MIN_SUPPORTED_SCALE).hit;
export const HOME_BUTTON: ButtonSpot = { x: 1218, y: 68, w: HOME_HIT_MAX, h: HOME_HIT_MAX };
export const TRAY_PANEL: Box = { x0: 230, y0: 704, x1: 830, y1: 796 };
export const ROBOT_POS = { x: 1190, y: 748 } as const;
/** Bip (scale 0.55) and the box his tap target stays inside (the art is 77 x 99 world px, grown to 48 CSS px at small board scales). */
export const ROBOT_BOX: Box = { x0: ROBOT_POS.x - 55, y0: ROBOT_POS.y - 50, x1: ROBOT_POS.x + 55, y1: ROBOT_POS.y + 50 };

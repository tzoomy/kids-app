// Workshop L20 HUD layout (world px, 1280x800): where the buttons, the tray and the robot sit, and the in-level home button's size. Pure
// data, no Phaser, so a unit test can check the buttons against the machine's geometry (tests/unit/workshop-l20.hud.test.ts). Spec:
// docs/specs/workshop-l20.md (AC-18), docs/specs/workshop-features.md (AC-19).
import { minControlHitWorld } from './engine/placement/touch';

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
 * In-level HUD buttons (the home/exit button): a visible disc of 58 CSS px. The hit matches the disc (the owner dropped the
 * 72 CSS px invisible-hit rule on 2026-12-03). The home-screen chrome kit's 96 CSS px rule (docs/specs/home-h2.md) is separate.
 */
export const HUD_DISC_CSS = 58;
export const HUD_HIT_CSS = HUD_DISC_CSS;
/**
 * Live CSS px per board px of the 1280x800 workshop board in a window.
 * Landscape: the board is FIT into the window. Portrait: the game is 800x1280 (FIT into the window) and the board is
 * letterboxed in that game (`fitBoard` zoom 800/1280). This matches the live `touchScale` from `boardRectToPage`
 * (e.g. 768x1024 → 0.5, 820x1180 → 0.576), which `boardFitScale` alone does not.
 */
export function workshopBoardScale(viewport: { width: number; height: number }): number {
  if (viewport.width >= viewport.height) return boardFitScale(viewport);
  const gameFit = Math.min(viewport.width / 800, viewport.height / 1280);
  const boardInGame = Math.min(800 / BOARD.width, 1280 / BOARD.height);
  return gameFit * boardInGame;
}

export const HUD_VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 1180, height: 820 },
  { width: 820, height: 1180 },
  { width: 768, height: 1024 },
  { width: 800, height: 1280 },
] as const;

/** The smallest supported live board scale (768x1024 portrait = 0.5); the home keep-out covers the hit at this scale. */
const MIN_SUPPORTED_SCALE = workshopBoardScale({ width: 768, height: 1024 });

/** The home disc and its hit, board px, for a board scale `cssPerWorld` (CSS px per board px; a broken scale reads as 1). */
export function hudButtonSize(cssPerWorld: number): { disc: number; hit: number } {
  const s = Number.isFinite(cssPerWorld) && cssPerWorld > 0 ? cssPerWorld : 1;
  const disc = HUD_DISC_CSS / s;
  // The hit matches the disc (the owner dropped the larger invisible ring). A non-positive scale is treated as 1.
  return { disc, hit: disc };
}

const BOARD_BOUNDS = { width: BOARD.width, height: BOARD.height } as const;
/** The whole 1280x800 board as a box: in-level control hits are clamped inside it (the letterboxed canvas edge). */
export const BOARD_BOX: Box = { x0: 0, y0: 0, x1: BOARD.width, y1: BOARD.height };

/** Nudges a centred box so it stays fully inside `bounds` (a box larger than the bounds is centred in them). */
export function clampCenteredBoxIn(x: number, y: number, w: number, h: number, bounds: Box): { x: number; y: number } {
  const axis = (v: number, lo: number, hi: number, size: number): number => (hi - lo >= size ? Math.min(hi - size / 2, Math.max(lo + size / 2, v)) : (lo + hi) / 2);
  return { x: axis(x, bounds.x0, bounds.x1, w), y: axis(y, bounds.y0, bounds.y1, h) };
}

/** Nudges a centred box so it stays fully inside the 1280x800 board (so the hit is fully on the letterboxed canvas). */
export function clampCenteredBox(
  x: number,
  y: number,
  w: number,
  h: number,
  bounds: { width: number; height: number } = BOARD_BOUNDS,
): { x: number; y: number } {
  const hx = Math.min(Math.max(0, w / 2), bounds.width / 2);
  const hy = Math.min(Math.max(0, h / 2), bounds.height / 2);
  return {
    x: Math.min(bounds.width - hx, Math.max(hx, x)),
    y: Math.min(bounds.height - hy, Math.max(hy, y)),
  };
}

/** The nominal home-disc centre (board px); the live placement may nudge it so the hit stays on the board. */
export const HOME_BUTTON_CENTER = { x: 1218, y: 68 } as const;

/** The home disc, its hit (board px) and a centre clamped so the hit is fully on the board, at the live scale. */
export function hudHomePlacement(cssPerWorld: number): { disc: number; hit: number; x: number; y: number } {
  const { disc, hit } = hudButtonSize(cssPerWorld);
  const at = clampCenteredBox(HOME_BUTTON_CENTER.x, HOME_BUTTON_CENTER.y, hit, hit);
  return { disc, hit, x: at.x, y: at.y };
}

export const PLAY_BUTTON: ButtonSpot = { x: 955, y: 750, w: 210, h: 100 };
/** Source aspect of `public/art/ui/ui-play.webp` (512x302). Keep in sync with the file. */
export const PLAY_ART_ASPECT = 512 / 302;
/**
 * Smallest visible Play height in CSS px. The fixed 100 board-px plaque was only ~32 CSS px tall at
 * 412x915 portrait; 60 sits in the 56–64 target and stays 100 board px in landscape (already larger).
 */
export const PLAY_MIN_CSS = 60;
/** The home button's keep-out: the largest hit (smallest supported board scale), already clamped on the board. */
const HOME_AT_MIN = hudHomePlacement(MIN_SUPPORTED_SCALE);
export const HOME_BUTTON: ButtonSpot = { x: HOME_AT_MIN.x, y: HOME_AT_MIN.y, w: HOME_AT_MIN.hit, h: HOME_AT_MIN.hit };
export const TRAY_PANEL: Box = { x0: 230, y0: 704, x1: 790, y1: 796 };
export const ROBOT_POS = { x: 1190, y: 748 } as const;
/**
 * Where Bip's control hit may sit (board px) on the L20 and pack boards: the whole board, but kept left of the lever cord's end P0
 * (1238, 688) and its leg (at most x 1230 down to y 655), so a tap on the cord never fires Bip. Only the invisible hit is nudged to
 * fit; Bip's art stays at `ROBOT_POS`.
 */
export const BIP_HIT_BOUNDS: Box = { x0: 0, y0: 0, x1: 1224, y1: BOARD.height };
/** Bip's drawn size on the L20 and pack boards (`displaySize('robot')` 140×180 at scale 0.55). */
export const ROBOT_DRAW = { w: 140 * 0.55, h: 180 * 0.55 } as const;

/** Gap, board px, kept between Play and the tray / Bip. */
const PLAY_GAP = 10;

/** Overlap area of a box centred on (x, y) with `b`, board px squared. */
function overlapArea(x: number, y: number, w: number, h: number, b: Box): number {
  const ox = Math.min(x + w / 2, b.x1) - Math.max(x - w / 2, b.x0);
  const oy = Math.min(y + h / 2, b.y1) - Math.max(y - h / 2, b.y0);
  return ox > 0 && oy > 0 ? ox * oy : 0;
}

/**
 * Live Play placement: at least `PLAY_MIN_CSS` tall, width from the pill's aspect, bottom pinned to
 * the board edge, centred in the tray–Bip gap when the grown plaque would overlap either.
 * `avoid` (the level's sleeper, board px): when Play would cover it, Play takes the spot with the least overlap among the gap's two
 * ends and the strip left of the tray; a spot that clears it wins, and with no overlap Play stays where it is.
 */
export function playButtonPlacement(cssPerWorld: number, avoid?: Box | null): ButtonSpot {
  const s = Number.isFinite(cssPerWorld) && cssPerWorld > 0 ? cssPerWorld : 1;
  const h = Math.max(PLAY_BUTTON.h, PLAY_MIN_CSS / s);
  const w = h * PLAY_ART_ASPECT;
  const y = BOARD.height - h / 2;
  const minX = TRAY_PANEL.x1 + PLAY_GAP + w / 2;
  const maxX = ROBOT_POS.x - ROBOT_DRAW.w / 2 - PLAY_GAP - w / 2;
  const x = minX <= maxX ? Math.min(maxX, Math.max(minX, PLAY_BUTTON.x)) : (TRAY_PANEL.x1 + ROBOT_POS.x - ROBOT_DRAW.w / 2) / 2;
  const at = clampCenteredBox(x, y, w, h);
  if (!avoid || overlapArea(at.x, at.y, w, h, avoid) === 0) return { x: at.x, y: at.y, w, h };
  const candidates = [...(minX <= maxX ? [minX, maxX] : []), TRAY_PANEL.x0 - PLAY_GAP - w / 2].map((cx) => clampCenteredBox(cx, y, w, h));
  let best = at;
  let bestArea = overlapArea(at.x, at.y, w, h, avoid);
  for (const c of candidates) {
    const area = overlapArea(c.x, c.y, w, h, avoid);
    if (area < bestArea) {
      best = c;
      bestArea = area;
    }
  }
  return { x: best.x, y: best.y, w, h };
}

/** The keep-out that covers every live Bip hit (the 48 CSS px floor or the art, whichever is larger, at every supported scale), already inside `BIP_HIT_BOUNDS`. */
function robotLiveBox(cssPerWorld: number): Box {
  const floor = minControlHitWorld(cssPerWorld);
  const w = Math.max(ROBOT_DRAW.w, floor);
  const h = Math.max(ROBOT_DRAW.h, floor);
  const at = clampCenteredBoxIn(ROBOT_POS.x, ROBOT_POS.y, w, h, BIP_HIT_BOUNDS);
  return { x0: at.x - w / 2, y0: at.y - h / 2, x1: at.x + w / 2, y1: at.y + h / 2 };
}
export const ROBOT_BOX: Box = HUD_VIEWPORTS.map((v) => robotLiveBox(workshopBoardScale(v))).reduce(
  (acc, b) => ({ x0: Math.min(acc.x0, b.x0), y0: Math.min(acc.y0, b.y0), x1: Math.max(acc.x1, b.x1), y1: Math.max(acc.y1, b.y1) }),
);

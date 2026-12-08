// The game size (docs/specs/game-shell.md AC-33): always landscape, with the aspect of the device's viewport, so the
// FIT-scaled canvas fills a landscape screen with no bands. Never smaller than 1280x800 in either axis, so everything laid
// out for 1280x800 stays on screen. Pure, no Phaser; `createGame` boots with it and the resizing scenes follow it.

export interface GameSize {
  width: number;
  height: number;
}

export const LANDSCAPE_SIZE: GameSize = { width: 1280, height: 800 };
const BASE_ASPECT = LANDSCAPE_SIZE.width / LANDSCAPE_SIZE.height;

/** The game size for a viewport or screen; the two sides may come in either order (a tablet held upright gets the same size). */
export function baseSizeFor(screenWidth: number, screenHeight: number): GameSize {
  const long = Math.max(screenWidth, screenHeight);
  const short = Math.min(screenWidth, screenHeight);
  if (!(short > 0)) return { ...LANDSCAPE_SIZE };
  const aspect = long / short;
  return aspect >= BASE_ASPECT
    ? { width: Math.round(LANDSCAPE_SIZE.height * aspect), height: LANDSCAPE_SIZE.height }
    : { width: LANDSCAPE_SIZE.width, height: Math.round(LANDSCAPE_SIZE.width / aspect) };
}

/**
 * The game size for this device: the window's viewport, which is the area the canvas really has. `screen` is only the fallback
 * (a webview that reports a 0x0 window): on a foldable's inner display it can be stale or wide (about 1867x800 for a 1024x923
 * window), which would leave the FIT canvas a letterboxed band. Fullscreen/PWA has no browser bars, so the viewport is the screen there.
 */
export function currentBaseSize(): GameSize {
  const { innerWidth, innerHeight, screen } = window;
  return innerWidth > 0 && innerHeight > 0 ? baseSizeFor(innerWidth, innerHeight) : baseSizeFor(screen.width, screen.height);
}

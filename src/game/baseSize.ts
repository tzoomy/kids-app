// The game size (docs/specs/game-shell.md AC-33): always landscape, with the aspect of the device's screen, so the
// FIT-scaled canvas fills a landscape screen with no bands. Never smaller than 1280x800 in either axis, so everything laid
// out for 1280x800 stays on screen. Pure, no Phaser; `createGame` boots with it and the resizing scenes follow it.

export interface GameSize {
  width: number;
  height: number;
}

export const LANDSCAPE_SIZE: GameSize = { width: 1280, height: 800 };
export const PORTRAIT_SIZE: GameSize = { width: 800, height: 1280 };
const BASE_ASPECT = LANDSCAPE_SIZE.width / LANDSCAPE_SIZE.height;

/** The game size for a screen; the two sides may come in either order (a tablet held upright gets the same size). */
export function baseSizeFor(screenWidth: number, screenHeight: number): GameSize {
  const long = Math.max(screenWidth, screenHeight);
  const short = Math.min(screenWidth, screenHeight);
  if (!(short > 0)) return { ...LANDSCAPE_SIZE };
  const aspect = long / short;
  return aspect >= BASE_ASPECT
    ? { width: Math.round(LANDSCAPE_SIZE.height * aspect), height: LANDSCAPE_SIZE.height }
    : { width: LANDSCAPE_SIZE.width, height: Math.round(LANDSCAPE_SIZE.width / aspect) };
}

/** The game size for this device. The screen, not the window: browser bars that fullscreen hides must not shape the game. */
export function currentBaseSize(): GameSize {
  return baseSizeFor(window.screen.width, window.screen.height);
}

// Edge-to-edge fullscreen (docs/specs/game-shell.md AC-35): the first trusted tap asks the browser to hide the system bars.
// A pure decision plus a thin DOM installer. A later tap re-requests after the user left fullscreen (Android Back): intended.

export interface FullscreenEnv {
  supported: boolean;
  active: boolean;
  displayModeFullscreen: boolean;
  automated: boolean;
}

/** True only when the Fullscreen API exists, nothing is fullscreen yet, the PWA is not already in display-mode fullscreen and no test drives the page. */
export function shouldRequestFullscreen(env: FullscreenEnv): boolean {
  return env.supported && !env.active && !env.displayModeFullscreen && !env.automated;
}

/** Consecutive rejections after which the installer stops asking (reset on a success). */
export const MAX_FULLSCREEN_REJECTIONS = 3;

/** Keeps the fullscreen game landscape. Browsers without the lock, or refusing it, are fine: the portrait cover remains. */
function lockLandscape(win: Window): void {
  const orientation = win.screen?.orientation as unknown as { lock?: (to: 'landscape') => Promise<void> } | undefined;
  orientation?.lock?.('landscape').catch(() => {});
}

/** Installs the tap listener once. Returns an uninstaller (tests, hot reload). */
export function installFullscreenOnTap(doc: Document, win: Window, nav: Navigator): () => void {
  let rejections = 0;
  let pending = false;
  const automated = nav.webdriver === true || new URLSearchParams(win.location.search).get('e2e') === '1';

  const onPointerUp = (event: PointerEvent): void => {
    if (!event.isTrusted || pending || rejections >= MAX_FULLSCREEN_REJECTIONS) return;
    const root = doc.documentElement;
    const env: FullscreenEnv = {
      supported: typeof root.requestFullscreen === 'function' && doc.fullscreenEnabled !== false,
      active: doc.fullscreenElement != null,
      displayModeFullscreen: typeof win.matchMedia === 'function' && win.matchMedia('(display-mode: fullscreen)').matches,
      automated,
    };
    if (!shouldRequestFullscreen(env)) return;
    pending = true;
    let request: Promise<void>;
    try {
      request = root.requestFullscreen({ navigationUI: 'hide' });
    } catch {
      request = Promise.reject(new Error('requestFullscreen threw'));
    }
    Promise.resolve(request).then(
      () => {
        pending = false;
        rejections = 0;
        lockLandscape(win);
      },
      () => {
        pending = false;
        rejections += 1;
      },
    );
  };

  doc.addEventListener('pointerup', onPointerUp, true);
  return () => doc.removeEventListener('pointerup', onPointerUp, true);
}

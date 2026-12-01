import type { Page } from '@playwright/test';

/**
 * Waits until the current scene says it is ready (`window.__GAME_READY__`, set by every scene, no `?e2e=1` needed) and then until the
 * main thread has been quiet for `quietMs`: no animation-frame gap above `maxGapMs`. The workshop home (docs/specs/home-workshop.md)
 * loads and decodes its art and the first-visit intro slides right after it is ready; on CI that froze the main thread for ~9 s, so
 * a short press read as a cancelled hold and a 3 s hold never progressed. Press a DOM button on the workshop only after this.
 */
export async function waitForMainThreadQuiet(page: Page, opts: { quietMs?: number; maxGapMs?: number; timeout?: number } = {}): Promise<void> {
  const quietMs = opts.quietMs ?? 2_000;
  const maxGapMs = opts.maxGapMs ?? 250;
  const timeout = opts.timeout ?? 25_000;
  await page.waitForFunction(() => (window as unknown as { __GAME_READY__?: boolean }).__GAME_READY__ === true, null, { timeout });
  await page.waitForFunction(
    ([quiet, maxGap]) => {
      const w = window as unknown as { __quiet?: { last: number; since: number; raf: number } };
      const now = performance.now();
      if (!w.__quiet) {
        const state = { last: now, since: now, raf: 0 };
        const tick = (t: number): void => {
          if (t - state.last > maxGap) state.since = t;
          state.last = t;
          state.raf = requestAnimationFrame(tick);
        };
        state.raf = requestAnimationFrame(tick);
        w.__quiet = state;
        return false;
      }
      // A long gap that is still running (no frame yet) also counts as noise.
      if (now - w.__quiet.last > maxGap) return false;
      if (now - w.__quiet.since < quiet) return false;
      cancelAnimationFrame(w.__quiet.raf);
      delete w.__quiet;
      return true;
    },
    [quietMs, maxGapMs] as const,
    { timeout, polling: 100 },
  );
}

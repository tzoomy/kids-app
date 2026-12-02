// PR-H1 (docs/specs/home-workshop.md AC-08): the parent button on the workshop (home) screen. No `?e2e=1`: the real gate is active.
import { test, expect, type Page } from '@playwright/test';
import { seedIntroSeen, waitForMainThreadQuiet } from './helpers/mainThread';

const LANDSCAPE = 'landscape-1280x800';
const HOME = '[data-testid="home-chrome"]';
const GATE_BTN = `${HOME} [data-testid="parent-gate-btn"]`;
const SETTINGS_EXIT = '[data-testid="parent-exit-btn"]';
const GATE_QUESTION = /כמה זה/;
/** How long to wait, after pressing, for a 3 s hold to complete on a stalled main thread (see the AC-08 hold test). */
const HOLD_COMPLETION_BUDGET_MS = 25_000;

function skipIfNotLandscape(testInfo: { project: { name: string } }): void {
  if (testInfo.project.name !== LANDSCAPE) test.skip();
}

/** Profile select (no hooks) -> real tap on profile-a -> the workshop's top bar is up. */
async function openWorkshop(page: Page): Promise<void> {
  await page.goto('./');
  await seedIntroSeen(page, 'a');
  await page.locator('[data-testid="profile-a"]').click();
  await expect(page.locator(HOME)).toBeVisible({ timeout: 15_000 });
  // The workshop loads its art and the intro right after it appears: press only once the main thread is quiet (CI froze ~9 s).
  await waitForMainThreadQuiet(page);
}

/** Centre of the parent button once its box has stopped moving (a late layout pass must not move it under a hold). */
async function settledCentre(page: Page): Promise<{ x: number; y: number }> {
  const btn = page.locator(GATE_BTN);
  await expect(btn).toBeVisible();
  let prev = await btn.boundingBox();
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(100);
    const now = await btn.boundingBox();
    if (prev && now && Math.abs(prev.x - now.x) < 0.5 && Math.abs(prev.y - now.y) < 0.5 && now.width > 0) return { x: now.x + now.width / 2, y: now.y + now.height / 2 };
    prev = now;
  }
  throw new Error('the workshop parent button never settled');
}

test.describe('home-workshop parent button', () => {
  // The workshop home must settle first (waitForMainThreadQuiet), which can take a while on CI.
  test.describe.configure({ timeout: 75_000 });
  test('[AC-08] @single-orientation a short press on the workshop parent button shows the multiplication gate; cancel returns to the workshop', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await openWorkshop(page);
    const c = await settledCentre(page);
    // One click (down and up back to back): separate down / wait / up commands drifted past the 500 ms tap threshold under load,
    // which the long-press binder rightly treats as a cancelled hold (parent-longpress-gate AC-07).
    await page.mouse.click(c.x, c.y);
    await expect(page.getByText(GATE_QUESTION)).toBeVisible();
    await expect(page.locator(SETTINGS_EXIT)).toHaveCount(0);
    await page.getByRole('button', { name: 'ביטול' }).click();
    await expect(page.locator(HOME)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(GATE_QUESTION)).toHaveCount(0);
  });

  test('[AC-08] @single-orientation the parent button mounts only once the workshop art is decoded (a stall while it decodes cannot swallow a tap)', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    // Record whether the game was ready at the moment the top bar first entered the DOM.
    await page.addInitScript(() => {
      const w = window as unknown as { __chromeMountedReady?: boolean };
      new MutationObserver((_records, observer) => {
        if (!document.querySelector('[data-testid="home-chrome"]')) return;
        w.__chromeMountedReady = (window as unknown as { __GAME_READY__?: boolean }).__GAME_READY__ === true;
        observer.disconnect();
      }).observe(document, { childList: true, subtree: true });
    });
    await openWorkshop(page);
    expect(await page.evaluate(() => (window as unknown as { __chromeMountedReady?: boolean }).__chromeMountedReady)).toBe(true);
  });

  test('[AC-08] @single-orientation a short press on the parent button during the first-visit intro (no seeded intro) opens the gate', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await page.goto('./');
    await page.locator('[data-testid="profile-a"]').click();
    await expect(page.locator(HOME)).toBeVisible({ timeout: 15_000 });
    await waitForMainThreadQuiet(page);
    const c = await settledCentre(page);
    await page.mouse.click(c.x, c.y);
    await expect(page.getByText(GATE_QUESTION)).toBeVisible();
  });

  test('[AC-08] @single-orientation a 3-second hold on the workshop parent button opens the settings with no question; exit returns to the workshop', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await openWorkshop(page);
    const c = await settledCentre(page);
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    // The hold completes 3 s of wall clock after the press PLUS any main-thread stall: CI renders WebGL in software and the workshop's
    // main thread can freeze for several seconds at a time even when idle, which fires the 3 s timer that much late. Wait for the
    // completion with a budget that covers that (the test must still fail if it never opens); the hold's own 3 s rule is covered by unit tests.
    await expect(page.locator(SETTINGS_EXIT)).toBeVisible({ timeout: HOLD_COMPLETION_BUDGET_MS });
    await page.mouse.up();
    await expect(page.getByText(GATE_QUESTION)).toHaveCount(0);
    await page.locator(SETTINGS_EXIT).click();
    await expect(page.locator(HOME)).toBeVisible({ timeout: 15_000 });
  });
});

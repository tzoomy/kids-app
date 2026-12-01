// PR-H1 (docs/specs/home-workshop.md AC-08): the parent button on the workshop (home) screen. No `?e2e=1`: the real gate is active.
import { test, expect, type Page } from '@playwright/test';

const LANDSCAPE = 'landscape-1280x800';
const HOME = '[data-testid="home-chrome"]';
const GATE_BTN = `${HOME} [data-testid="parent-gate-btn"]`;
const SETTINGS_EXIT = '[data-testid="parent-exit-btn"]';
const GATE_QUESTION = /כמה זה/;

function skipIfNotLandscape(testInfo: { project: { name: string } }): void {
  if (testInfo.project.name !== LANDSCAPE) test.skip();
}

/** Profile select (no hooks) -> real tap on profile-a -> the workshop's top bar is up. */
async function openWorkshop(page: Page): Promise<void> {
  await page.goto('./');
  await page.locator('[data-testid="profile-a"]').click();
  await expect(page.locator(HOME)).toBeVisible({ timeout: 15_000 });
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
  test('[AC-08] @single-orientation a short press on the workshop parent button shows the multiplication gate; cancel returns to the workshop', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await openWorkshop(page);
    const c = await settledCentre(page);
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.waitForTimeout(80);
    await page.mouse.up();
    await expect(page.getByText(GATE_QUESTION)).toBeVisible();
    await expect(page.locator(SETTINGS_EXIT)).toHaveCount(0);
    await page.getByRole('button', { name: 'ביטול' }).click();
    await expect(page.locator(HOME)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(GATE_QUESTION)).toHaveCount(0);
  });

  test('[AC-08] @single-orientation a 3-second hold on the workshop parent button opens the settings with no question; exit returns to the workshop', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await openWorkshop(page);
    const c = await settledCentre(page);
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await expect(page.locator(SETTINGS_EXIT)).toBeVisible({ timeout: 6_000 });
    await page.mouse.up();
    await expect(page.getByText(GATE_QUESTION)).toHaveCount(0);
    await page.locator(SETTINGS_EXIT).click();
    await expect(page.locator(HOME)).toBeVisible({ timeout: 15_000 });
  });
});

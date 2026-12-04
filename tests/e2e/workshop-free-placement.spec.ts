// Workshop free placement (docs/specs/workshop-free-placement.md). The mission 1.1 board (the handmade Workshop L1 scene) and its
// free-placement journeys were deleted with the data-driven Workshop levels; what is left here is the parent switch, which runs
// WITHOUT ?e2e=1 (the real parent gate). Landscape tablet first: @single-orientation, landscape project only.
import { test, expect, type Page } from '@playwright/test';
import { STORAGE_KEY } from '../../src/core/storage/schema';
import { openParentSettingsThroughGate } from './helpers/parentGate';

const LANDSCAPE = 'landscape-1280x800';

function skipIfNotLandscape(testInfo: { project: { name: string } }): void {
  if (testInfo.project.name !== LANDSCAPE) test.skip();
}

// The parent switch behind the REAL parent gate: no ?e2e=1 (that bypass skips the gate), no hooks; the stored settings are read from localStorage.
test.describe('workshop-free-placement parent switch', () => {
  const stored = (page: Page): Promise<boolean | undefined> =>
    page.evaluate((key) => (JSON.parse(window.localStorage.getItem(key) ?? '{}') as { settings?: { alwaysShowMarkers?: boolean } }).settings?.alwaysShowMarkers, STORAGE_KEY);

  test('[AC-09] @single-orientation a real tap and the multiplication gate open the settings; the markers switch is off, turning it on and saving persists it across a reload', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(60_000);
    await page.goto('./');
    await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
    await openParentSettingsThroughGate(page);
    const toggle = page.locator('[data-testid="parent-always-markers"]');
    await expect(toggle).toBeVisible();
    await expect(toggle).not.toBeChecked();
    await toggle.check();
    await page.locator('[data-testid="parent-save-btn"]').click();
    await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
    expect(await stored(page)).toBe(true);

    await page.reload();
    await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
    expect(await stored(page)).toBe(true);
    await openParentSettingsThroughGate(page);
    await expect(page.locator('[data-testid="parent-always-markers"]')).toBeChecked();
    // Turning it off again persists too.
    await page.locator('[data-testid="parent-always-markers"]').uncheck();
    await page.locator('[data-testid="parent-save-btn"]').click();
    expect(await stored(page)).toBe(false);
  });
});

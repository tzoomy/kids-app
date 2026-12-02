// Parent gate (docs/specs/parent-gate.md, AC-03): a real tap on the parent button opens the multiplication gate, then the settings.
// Runs WITHOUT `?e2e=1` (that bypass skips the question) and uses no seed/read hooks.
import { test, expect, type TestInfo } from '@playwright/test';
import { GATE_QUESTION, answerParentGate } from './helpers/parentGate';

const LANDSCAPE = 'landscape-1280x800';
const GATE_BTN = '[data-testid="parent-gate-btn"]';
const SETTINGS_EXIT = '[data-testid="parent-exit-btn"]';
const PROFILE_A = '[data-testid="profile-a"]';

function skipIfNotLandscape(testInfo: TestInfo): void {
  if (testInfo.project.name !== LANDSCAPE) test.skip();
}

test.describe('parent gate (profile select)', () => {
  test('[AC-03] @single-orientation a real tap shows the multiplication gate; cancel returns; a correct answer opens the settings', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await page.goto('./');
    await expect(page.locator(PROFILE_A)).toBeVisible();

    // Tap -> multiplication gate, settings stay closed.
    await page.locator(GATE_BTN).click();
    await expect(page.getByText(GATE_QUESTION)).toBeVisible();
    await expect(page.locator(SETTINGS_EXIT)).toHaveCount(0);

    // Cancel returns to profile select.
    await page.getByRole('button', { name: 'ביטול' }).click();
    await expect(page.locator(PROFILE_A)).toBeVisible();
    await expect(page.getByText(GATE_QUESTION)).toHaveCount(0);

    // Tap again, answer correctly -> parent settings; exit returns to profile select.
    await page.locator(GATE_BTN).click();
    await answerParentGate(page);
    await page.locator(SETTINGS_EXIT).click();
    await expect(page.locator(PROFILE_A)).toBeVisible();
  });
});

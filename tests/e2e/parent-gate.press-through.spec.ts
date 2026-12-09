// Parent gate press-through (docs/specs/parent-gate.md, AC-04): a press on the multiplication gate must never reach the Phaser scene
// underneath. Phaser listens for mousedown / touchstart on `window` and treats a press on any DOM element outside the canvas as a press at
// that point of the game, so the gate's `כניסה` button over a games-room building used to tap that building too (#138 regression: the
// art studio opened over the parent settings at 1280x800). The games room has no parent button any more (2026-12-09), so this runs from
// the workshop home, the one screen with the button after a profile is picked.
//
// The home is reached by real taps under `?e2e=1`. The query is then dropped with `history.replaceState` (no reload, same game) before the parent button is tapped: the
// gate reads `?e2e=1` at tap time, so the REAL multiplication gate shows. The read hooks installed at boot stay available for the checks.
import { test, expect, type Page } from '@playwright/test';
import { enterHomeByTap, getActiveScenes } from './helpers/journey';
import { seedIntroSeen, waitForMainThreadQuiet } from './helpers/mainThread';
import { readGateAnswer } from './helpers/parentGate';

const SETTINGS_EXIT = '[data-testid="parent-exit-btn"]';
/** Time for any scene transition a leaked press could have started (iris / fade) to finish and its scene to paint its chrome. */
const LEAK_SETTLE_MS = 2_500;

/** Drops `?e2e=1` from the URL without reloading, so the next parent tap opens the real gate (see the header). */
async function dropE2eQuery(page: Page): Promise<void> {
  await page.evaluate(() => window.history.replaceState(null, '', window.location.pathname));
}

async function centreOf(page: Page, selector: string): Promise<{ x: number; y: number }> {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`${selector} has no box`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Real mouse tap on the parent button, then the correct answer typed in, then a real mouse tap on `כניסה`. Returns the tap point. */
async function answerGateWithRealTaps(page: Page, gateButton: string): Promise<{ x: number; y: number }> {
  const btn = await centreOf(page, gateButton);
  await page.mouse.click(btn.x, btn.y);
  const answer = await readGateAnswer(page);
  await page.locator('input[type="number"]').fill(String(answer));
  const enter = await centreOf(page, 'button:has-text("כניסה")');
  await page.mouse.click(enter.x, enter.y);
  return enter;
}

/** The settings are up, stay up after any transition a leaked press could have started, and the active scenes did not change. */
async function expectSettingsOverUnchangedScenes(page: Page, scenesBefore: string[]): Promise<void> {
  await expect(page.locator(SETTINGS_EXIT)).toBeVisible();
  await page.waitForTimeout(LEAK_SETTLE_MS);
  await expect(page.locator(SETTINGS_EXIT)).toBeVisible();
  expect(await getActiveScenes(page)).toEqual(scenesBefore);
}

test.describe('parent gate press-through', () => {
  test.describe.configure({ timeout: 90_000 });

  test('[AC-04] a correct answer on the workshop-home gate opens the settings and leaves the workshop scene alone', async ({ page }) => {
    await enterHomeByTap(page, 'profile-a', {
      timeEconomy: false,
      timeEarningEnabled: false,
      beforeProfileTap: () => seedIntroSeen(page, 'a'),
    });
    await expect(page.locator('[data-testid="home-chrome"]')).toBeVisible({ timeout: 15_000 });
    await waitForMainThreadQuiet(page);
    await dropE2eQuery(page);
    const scenesBefore = await getActiveScenes(page);
    expect(scenesBefore).toContain('MysteryEggScene');

    await answerGateWithRealTaps(page, '[data-testid="home-chrome"] [data-testid="parent-gate-btn"]');
    await expectSettingsOverUnchangedScenes(page, scenesBefore);
  });
});

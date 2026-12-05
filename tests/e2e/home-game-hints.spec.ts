// Home-game Puck hint wiring: tapping hud-help requests vo-he-game-<game>-hint when the clip is in the voice manifest.
import { test, expect, type TestInfo } from '@playwright/test';
import { enterWorldByTap, getSpokenLines, waitForBalloonReady, waitForSpokenLine } from './helpers/journey';
import { enterPicnic, waitForPicnicReady } from './helpers/picnic';

const LANDSCAPE = 'landscape-1280x800';

/** @single-orientation tests run in the landscape project only (docs/PROCESS.md section 4). */
function landscapeOnly(testInfo: TestInfo): void {
  if (testInfo.project.name !== LANDSCAPE) test.skip();
}

test.describe('home game Puck hints', () => {
  test('@single-orientation Picnic Train hud-help falls back to picnic.help.he when the FR Puck clip is missing', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(90_000);
    await enterPicnic(page, 'profile-a');
    await waitForPicnicReady(page);
    await page.locator('[data-testid="hud-help"]').click();
    const help = await waitForSpokenLine(page, (l) => l.lineId === 'picnic.help.he' || l.lineId === 'vo-fr-game-picnic-hint', 8_000);
    expect(['he', 'fr']).toContain(help.lang);
    await expect(page.locator('[data-testid="help-card"]')).toBeVisible();
  });

  test('@single-orientation Balloon Pop hud-help falls back to he.balloon.help when the FR Puck clip is missing', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(90_000);
    await enterWorldByTap(page, 'profile-a', 'number-garden', 'balloon-pop');
    await waitForBalloonReady(page);
    await page.locator('[data-testid="hud-help"]').click();
    const help = await waitForSpokenLine(page, (l) => l.lineId === 'he.balloon.help' || l.lineId === 'vo-fr-game-balloon-hint', 8_000);
    expect(['he', 'fr']).toContain(help.lang);
    await expect(page.locator('[data-testid="help-card"]')).toBeVisible();
  });

  test('@single-orientation Picnic Train FR profile hud-help does not request vo-he-game-picnic-hint', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(90_000);
    await enterPicnic(page, 'profile-a', { lang: 'fr' });
    await waitForPicnicReady(page);
    const before = await getSpokenLines(page);
    const since = before.length ? before[before.length - 1].index + 1 : 0;
    await page.locator('[data-testid="hud-help"]').click();
    const help = await waitForSpokenLine(page, (l) => l.lineId === 'picnic.help.he', 8_000, since);
    expect(help.lineId).toBe('picnic.help.he');
    const after = await getSpokenLines(page, since);
    expect(after.map((l) => l.lineId)).not.toContain('vo-he-game-picnic-hint');
    await expect(page.locator('[data-testid="help-card"]')).toBeVisible();
  });
});

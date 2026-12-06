// Home-game Puck hint wiring: tapping hud-help requests vo-he-game-<game>-hint when the clip is in the voice manifest.
// French-first (2026-12-05): Picnic Train and Balloon Pop speak their French help line instead (both age tracks).
import { test, expect, type TestInfo } from '@playwright/test';
import { enterWorldByTap, getSpokenLines, waitForBalloonReady, waitForSpokenLine } from './helpers/journey';
import { enterPicnic, waitForPicnicReady } from './helpers/picnic';

const LANDSCAPE = 'landscape-1280x800';

/** @single-orientation tests run in the landscape project only (docs/PROCESS.md section 4). */
function landscapeOnly(testInfo: TestInfo): void {
  if (testInfo.project.name !== LANDSCAPE) test.skip();
}

test.describe('home game Puck hints', () => {
  test('@single-orientation Picnic Train hud-help requests the French help line', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(90_000);
    await enterPicnic(page, 'profile-a');
    await waitForPicnicReady(page);
    await page.locator('[data-testid="hud-help"]').click();
    const help = await waitForSpokenLine(page, (l) => /^(picnic\.help\.fr|vo-fr-game-picnic-hint)$/.test(l.lineId), 8_000);
    expect(help.lang).toBe('fr');
    await expect(page.locator('[data-testid="help-card"]')).toBeVisible();
  });

  test('@single-orientation Balloon Pop hud-help requests the French help line', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(90_000);
    await enterWorldByTap(page, 'profile-a', 'number-garden', 'balloon-pop');
    await waitForBalloonReady(page);
    await page.locator('[data-testid="hud-help"]').click();
    // hud-help is queued behind the recorded balloon intro clip (about 9.5 s), so the window covers it.
    const help = await waitForSpokenLine(page, (l) => /^(balloon\.help\.fr|vo-fr-game-balloon-hint)$/.test(l.lineId), 16_000);
    expect(help.lang).toBe('fr');
    await expect(page.locator('[data-testid="help-card"]')).toBeVisible();
  });

  test('@single-orientation Picnic Train FR profile hud-help never requests the Hebrew Puck hint', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(90_000);
    await enterPicnic(page, 'profile-a', { lang: 'fr' });
    await waitForPicnicReady(page);
    const before = await getSpokenLines(page);
    const since = before.length ? before[before.length - 1].index + 1 : 0;
    await page.locator('[data-testid="hud-help"]').click();
    const help = await waitForSpokenLine(page, (l) => /^(picnic\.help\.fr|vo-fr-game-picnic-hint)$/.test(l.lineId), 8_000, since);
    expect(help.lang).toBe('fr');
    const after = await getSpokenLines(page, since);
    expect(after.map((l) => l.lineId)).not.toContain('vo-he-game-picnic-hint');
    await expect(page.locator('[data-testid="help-card"]')).toBeVisible();
  });
});

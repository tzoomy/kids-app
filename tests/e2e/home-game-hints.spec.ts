// Home-game help ladder: hud-help requests French help twice (vo-fr-game-<game>-hint, -hint-2), then vo-he-game-<game>-hint.
import { test, expect, type TestInfo } from '@playwright/test';
import { enterWorldByTap, getSpokenLines, waitForBalloonReady, waitForSpokenLine } from './helpers/journey';
import { enterPicnic, waitForPicnicReady } from './helpers/picnic';

const LANDSCAPE = 'landscape-1280x800';

/** @single-orientation tests run in the landscape project only (docs/PROCESS.md section 4). */
function landscapeOnly(testInfo: TestInfo): void {
  if (testInfo.project.name !== LANDSCAPE) test.skip();
}

test.describe('home game help ladder (French first)', () => {
  test('@single-orientation Picnic Train hud-help tap 1 requests the French help vo-fr-game-picnic-hint', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(90_000);
    await enterPicnic(page, 'profile-a');
    await waitForPicnicReady(page);
    await page.locator('[data-testid="hud-help"]').click();
    const help = await waitForSpokenLine(page, (l) => l.lineId === 'vo-fr-game-picnic-hint', 8_000);
    expect(help.lang).toBe('fr');
    await expect(page.locator('[data-testid="help-card"]')).toBeVisible();
  });

  test('@single-orientation Balloon Pop hud-help: French help, French help, then the Hebrew vo-he-game-balloon-hint', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(120_000);
    await enterWorldByTap(page, 'profile-a', 'number-garden', 'balloon-pop');
    await waitForBalloonReady(page);
    const expected: Array<[string, string]> = [
      ['vo-fr-game-balloon-hint', 'fr'],
      ['vo-fr-game-balloon-hint-2', 'fr'],
      ['vo-he-game-balloon-hint', 'he'],
    ];
    for (const [lineId, lang] of expected) {
      const before = await getSpokenLines(page);
      const since = before.length ? before[before.length - 1].index + 1 : 0;
      await page.locator('[data-testid="hud-help"]').click();
      const help = await waitForSpokenLine(page, (l) => l.lineId === lineId, 20_000, since);
      expect(help.lang).toBe(lang);
      await expect(page.locator('[data-testid="help-card"]')).toBeVisible();
      // Close the card (a tap on the dimmer outside it) so the next tap reaches hud-help.
      await page.locator('[data-testid="help-card-close"]').click({ position: { x: 12, y: 12 } });
      await expect(page.locator('[data-testid="help-card"]')).toHaveCount(0);
    }
  });

  test('@single-orientation Picnic Train FR profile hud-help tap 1 never requests the Hebrew vo-he-game-picnic-hint', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(90_000);
    await enterPicnic(page, 'profile-a', { lang: 'fr' });
    await waitForPicnicReady(page);
    const before = await getSpokenLines(page);
    const since = before.length ? before[before.length - 1].index + 1 : 0;
    await page.locator('[data-testid="hud-help"]').click();
    const help = await waitForSpokenLine(page, (l) => l.lineId === 'vo-fr-game-picnic-hint', 8_000, since);
    expect(help.lang).toBe('fr');
    const after = await getSpokenLines(page, since);
    expect(after.map((l) => l.lineId)).not.toContain('vo-he-game-picnic-hint');
    await expect(page.locator('[data-testid="help-card"]')).toBeVisible();
  });
});

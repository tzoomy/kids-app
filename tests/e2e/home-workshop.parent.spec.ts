// PR-H1 (docs/specs/home-workshop.md AC-08): the parent button on the workshop (home) screen. No `?e2e=1`: the real gate is active.
import { test, expect, type Page } from '@playwright/test';
import { seedIntroSeen, waitForMainThreadQuiet } from './helpers/mainThread';
import { PARENT_GATE, answerParentGate } from './helpers/parentGate';
import { enterHomeByTap, waitForScene, type PageRect } from './helpers/journey';
import { STORAGE_KEY } from '../../src/core/storage/schema';

const LANDSCAPE = 'landscape-1280x800';
const HOME = '[data-testid="home-chrome"]';
const GATE_BTN = `${HOME} [data-testid="parent-gate-btn"]`;
const SETTINGS_EXIT = '[data-testid="parent-exit-btn"]';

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

/** Centre of the parent button once its box has stopped moving (a late layout pass must not move it under the tap). */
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
    await page.mouse.click(c.x, c.y);
    await expect(page.locator(PARENT_GATE)).toBeVisible();
    await expect(page.locator(SETTINGS_EXIT)).toHaveCount(0);
    await page.getByRole('button', { name: 'ביטול' }).click();
    await expect(page.locator(HOME)).toBeVisible({ timeout: 15_000 });
    await expect(page.locator(PARENT_GATE)).toHaveCount(0);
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

  test('[AC-08] @single-orientation the parent button is hidden during the first-visit intro (no seeded intro); once the intro is skipped a short press opens the gate', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await page.goto('./');
    await page.locator('[data-testid="profile-a"]').click();
    // The bar is mounted (the art is decoded) but kept hidden so the intro slides are not covered.
    await expect(page.locator(HOME)).toBeAttached({ timeout: 15_000 });
    await expect(page.locator(HOME)).toBeHidden();
    await waitForMainThreadQuiet(page);
    await page.goBack(); // system Back during the intro = its skip button
    await expect(page.locator(HOME)).toBeVisible({ timeout: 15_000 });
    const c = await settledCentre(page);
    await page.mouse.click(c.x, c.y);
    await expect(page.locator(PARENT_GATE)).toBeVisible();
  });

  test('[AC-08] @single-orientation a tap and the correct answer open the parent settings; exit returns to the workshop', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await openWorkshop(page);
    const c = await settledCentre(page);
    await page.mouse.click(c.x, c.y);
    await answerParentGate(page);
    await page.locator(SETTINGS_EXIT).click();
    await expect(page.locator(HOME)).toBeVisible({ timeout: 15_000 });
    await expect(page.locator(PARENT_GATE)).toHaveCount(0);
  });

  test('[AC-20] @single-orientation system Back in the parent area: gate = cancel; child page -> settings; credits -> settings; settings = save, then the workshop', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await openWorkshop(page);
    const appUrl = page.url();
    const markersStored = (): Promise<boolean | undefined> =>
      page.evaluate((key) => (JSON.parse(window.localStorage.getItem(key) ?? '{}') as { settings?: { alwaysShowMarkers?: boolean } }).settings?.alwaysShowMarkers, STORAGE_KEY);
    // Gate: Back = cancel, back on the workshop.
    let c = await settledCentre(page);
    await page.mouse.click(c.x, c.y);
    await expect(page.locator(PARENT_GATE)).toBeVisible();
    await page.goBack();
    await expect(page.locator(PARENT_GATE)).toHaveCount(0);
    await expect(page.locator(HOME)).toBeVisible({ timeout: 15_000 });

    c = await settledCentre(page);
    await page.mouse.click(c.x, c.y);
    await answerParentGate(page);
    // A child's profile page: Back = its back button, the settings main page.
    await page.locator('[data-testid="parent-open-profile-a"]').click();
    await expect(page.locator('[data-testid="parent-profile-page-a"]')).toBeVisible();
    await page.goBack();
    await expect(page.locator('[data-testid="parent-profile-page-a"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="parent-save-btn"]')).toBeVisible();
    // Credits: Back = its back button, the settings.
    await page.locator('[data-testid="parent-credits-btn"]').click();
    await expect(page.locator('[data-testid="credits-back"]')).toBeVisible();
    await page.goBack();
    await expect(page.locator('[data-testid="credits-back"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="parent-save-btn"]')).toBeVisible();
    // Settings main page: Back saves the draft (owner decision Q2), then returns to the workshop.
    const toggle = page.locator('[data-testid="parent-always-markers"]');
    await expect(toggle).not.toBeChecked();
    await toggle.check();
    await page.goBack();
    await expect(page.locator(HOME)).toBeVisible({ timeout: 15_000 });
    await expect(page.locator(SETTINGS_EXIT)).toHaveCount(0);
    expect(await markersStored()).toBe(true);
    expect(page.url()).toBe(appUrl);
  });

  test('[AC-09] @single-orientation a parent reset through the math gate clears a saved Workshop level 4; the hub then opens L1 and a stale save does not restore 4', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(120_000);
    await page.goto('./');
    await page.evaluate(() => {
      window.localStorage.setItem(
        'kids-app-mystery-egg:a',
        JSON.stringify({
          v: 2,
          workshopLevel: 4,
          introSeenVersion: 1000,
          entrySeen: ['workshop'],
          worlds: { workshop: { completed: [1] } },
          pieces: ['feather'],
        }),
      );
    });
    await page.locator('[data-testid="profile-a"]').click();
    await expect(page.locator(HOME)).toBeVisible({ timeout: 15_000 });
    await waitForMainThreadQuiet(page);
    const c = await settledCentre(page);
    await page.mouse.click(c.x, c.y);
    await answerParentGate(page);
    await page.locator('[data-testid="parent-open-profile-a"]').click();
    await expect(page.locator('[data-testid="parent-profile-page-a"]')).toBeVisible();
    await page.locator('[data-testid="parent-profile-reset-progress"]').click();
    await page.locator('[data-testid="parent-profile-reset-progress-confirm"]').click();
    const afterReset = await page.evaluate(() => JSON.parse(window.localStorage.getItem('kids-app-mystery-egg:a') ?? 'null'));
    expect(afterReset?.workshopLevel).toBe(1);
    expect(afterReset?.epoch).toBeGreaterThan(0);
    expect(afterReset?.pieces ?? []).toEqual([]);
    expect(afterReset?.entrySeen ?? []).toEqual([]);
    expect(afterReset?.worlds?.workshop?.completed ?? []).toEqual([]);
    await page.locator('[data-testid="parent-profile-back"]').click();
    await page.locator(SETTINGS_EXIT).click();
    // The reset cleared the intro flags, so the workshop restarts on its intro slides: the bar is mounted but hidden.
    await expect(page.locator(HOME)).toBeAttached({ timeout: 15_000 });

    // The real save path (not a raw setItem): a stale epoch-0 workshopLevel 4 must not come back.
    await enterHomeByTap(page, 'profile-a');
    await page.evaluate(() => {
      (window as unknown as { __testHooks__: { saveMysteryEggProgress: (s: { v: 2; workshopLevel: number; epoch: number }) => void } }).__testHooks__.saveMysteryEggProgress({
        v: 2,
        workshopLevel: 4,
        epoch: 0,
      });
    });
    expect(await page.evaluate(() => JSON.parse(window.localStorage.getItem('kids-app-mystery-egg:a') ?? '{}').workshopLevel)).toBe(1);
    await enterHomeByTap(page, 'profile-a');
    const centre = (r: PageRect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
    const info = () =>
      page.evaluate(() => {
        const hooks = (window as unknown as { __testHooks__?: { getMysteryEggInfo?: () => { scene?: string; ready?: boolean; phase?: string; rects: Record<string, PageRect | undefined> } | null } }).__testHooks__;
        return hooks?.getMysteryEggInfo?.() ?? null;
      });
    const deadline = Date.now() + 60_000;
    let tapped = false;
    for (;;) {
      const i = await info();
      if (i?.scene === 'WorkshopL1Scene' && i.ready) break;
      if (i?.scene === 'MysteryEggScene' && i.rects.skipBtn && (i.phase === 'intro' || i.phase === 'entry')) {
        const s = centre(i.rects.skipBtn);
        await page.mouse.click(s.x, s.y);
      } else if (i?.scene === 'MysteryEggScene' && i.ready && i.phase === 'map' && !tapped && i.rects['world-workshop']) {
        tapped = true;
        const w = centre(i.rects['world-workshop']);
        await page.mouse.click(w.x, w.y);
      }
      if (Date.now() > deadline) throw new Error(`L1 never opened; last info: ${JSON.stringify(i)}`);
      await page.waitForTimeout(100);
    }
    await waitForScene(page, 'WorkshopL1Scene');
  });
});

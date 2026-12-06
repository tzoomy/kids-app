// PR-H2 (docs/specs/home-h2.md): the shared Workshop chrome kit, proved on Shadow Match.
// Real taps on the kit's rectangles (read from getShadowInfo().kit); hooks only read state. Every test enters through the map.
import { test, expect, type Page, type TestInfo } from '@playwright/test';
import {
  enterHomeByTap,
  enterWorldByTap,
  getActiveScenes,
  getShadowInfo,
  getSpokenLineCount,
  getSpokenLines,
  readStarCount,
  tapBuildingOnMap,
  tapGamesDoor,
  tapRect,
  tapShadow,
  tapTestId,
  waitForScene,
  waitForShadowKit,
  type PageRect,
  type ProfileTestId,
} from './helpers/journey';

const LANDSCAPE = 'landscape-1280x800';
const MIN_TAP = 96;
const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 800, height: 1280 },
  { width: 1180, height: 820 },
  { width: 820, height: 1180 },
  { width: 768, height: 1024 },
  // The phone windows of the portrait top-bar spec: the kit keeps its 96 CSS px there too.
  { width: 360, height: 800 },
  { width: 412, height: 915 },
];

function landscapeOnly(testInfo: TestInfo): void {
  if (testInfo.project.name !== LANDSCAPE) test.skip();
}

const overlaps = (a: PageRect, b: PageRect): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Collects console errors and uncaught page errors. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return errors;
}

async function enterShadow(page: Page, profile: ProfileTestId = 'profile-a', timeEarningEnabled = false) {
  await enterWorldByTap(page, profile, 'nature-lab', 'shadow-match', { timeEarningEnabled, timeEconomy: timeEarningEnabled });
  return waitForShadowKit(page);
}

for (const vp of VIEWPORTS) {
  test.describe(`home-h2 kit at ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test(`[AC-08] @single-orientation Shadow Match shows no help, ear, back-pill or parent pill; the kit buttons are >= 96 CSS px, inside the canvas and clear of every target at ${vp.width}x${vp.height}`, async ({ page }, testInfo) => {
      landscapeOnly(testInfo); // the viewport is set per describe; one project is enough
      test.setTimeout(60_000);
      const info = await enterShadow(page);
      for (const id of ['hud-help', 'help-card', 'hud-back', 'parent-gate-btn']) await expect(page.locator(`[data-testid="${id}"]`)).toHaveCount(0);
      const { back, bip } = info.kit;
      for (const r of [back, bip]) {
        expect(r.width, 'kit width').toBeGreaterThanOrEqual(MIN_TAP - 0.5);
        expect(r.height, 'kit height').toBeGreaterThanOrEqual(MIN_TAP - 0.5);
        expect(r.x).toBeGreaterThanOrEqual(-0.5);
        expect(r.y).toBeGreaterThanOrEqual(-0.5);
        expect(r.x + r.width).toBeLessThanOrEqual(vp.width + 0.5);
        expect(r.y + r.height).toBeLessThanOrEqual(vp.height + 0.5);
      }
      expect(back.x + back.width / 2, 'back is on the left').toBeLessThan(vp.width / 2);
      expect(bip.x + bip.width / 2, 'Bip is on the right').toBeGreaterThan(vp.width / 2);
      expect(bip.y + bip.height / 2, 'Bip is at the bottom').toBeGreaterThan(vp.height / 2);
      for (const s of info.shadows) {
        expect(overlaps(s.hit, bip), `silhouette ${s.animalId} overlaps Bip`).toBe(false);
        expect(overlaps(s.hit, back), `silhouette ${s.animalId} overlaps back`).toBe(false);
      }
      expect(overlaps(info.replay, bip) || overlaps(info.replay, back)).toBe(false);
      // A tap on a silhouette still answers the trial.
      await tapShadow(page, info.targetId);
      await expect.poll(() => readStarCount(page), { timeout: 10_000 }).toBe(1);
    });
  });
}

test.describe('home-h2 kit: Bip and back', () => {
  test('[AC-09] @single-orientation tap Bip three times (French-first ladder): he wiggles, French help 1, French help 2, then the Hebrew Shadow Match clip (#142) is requested and spoken, the trial is untouched, no console or page error', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(60_000);
    const errors = watchErrors(page);
    const info = await enterShadow(page);
    const spoken = await getSpokenLineCount(page);
    // Bip only wiggles while a trial is revealed or popping in; wait until the board takes taps, then tap.
    await expect.poll(async () => (await getShadowInfo(page))?.ready, { timeout: 10_000 }).toBe(true);
    const requested = async () => ((await getShadowInfo(page)) as Awaited<ReturnType<typeof waitForShadowKit>> | null)?.kit.hintRequested;
    await tapRect(page, info.kit.bip);
    await expect.poll(async () => (await getShadowInfo(page) as { kit?: { bipWiggles: number } } | null)?.kit?.bipWiggles, { timeout: 3_000 }).toBe(1);
    await expect.poll(requested, { timeout: 5_000 }).toBe('vo-fr-game-shadow-match-hint');
    await tapRect(page, info.kit.bip);
    await expect.poll(requested, { timeout: 5_000 }).toBe('vo-fr-game-shadow-match-hint-2');
    await tapRect(page, info.kit.bip);
    await expect.poll(requested, { timeout: 5_000 }).toBe('vo-he-game-shadow-match-hint');
    await expect
      .poll(async () => (await getSpokenLines(page, spoken)).map((l) => `${l.lineId}:${l.lang}`), { timeout: 5_000 })
      .toEqual(expect.arrayContaining(['vo-fr-game-shadow-match-hint:fr', 'vo-fr-game-shadow-match-hint-2:fr', 'vo-he-game-shadow-match-hint:he']));
    const after = (await getShadowInfo(page)) as (Awaited<ReturnType<typeof waitForShadowKit>>) | null;
    expect(after?.tries).toBe(0);
    expect(errors).toEqual([]);
  });

  test('[AC-10] a real tap on the kit back button opens the games room (MapScene), not the workshop and not the profile select', async ({ page }) => {
    test.setTimeout(60_000);
    const info = await enterShadow(page);
    await tapRect(page, info.kit.back);
    await waitForScene(page, 'MapScene');
    const scenes = await getActiveScenes(page);
    expect(scenes).not.toContain('ShadowScene');
    expect(scenes).not.toContain('MysteryEggScene');
    await expect(page.locator('[data-testid="profile-a"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="mystery-egg-btn"]')).toBeVisible();
  });

  test('[AC-11] full real-tap journey: profile -> workshop -> door -> games room -> Nature Lab -> Shadow Match -> tap Bip -> one correct tap -> kit back -> games room', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await enterHomeByTap(page, 'profile-a', { timeEarningEnabled: false, timeEconomy: false });
    await tapGamesDoor(page);
    await waitForScene(page, 'MapScene');
    await tapBuildingOnMap(page, 'nature-lab');
    await tapTestId(page, 'game-picker-shadow-match');
    await waitForScene(page, 'ShadowScene');
    const info = await waitForShadowKit(page);
    await tapRect(page, info.kit.bip);
    await expect.poll(async () => (await getShadowInfo(page) as { kit?: { bipWiggles: number } } | null)?.kit?.bipWiggles, { timeout: 3_000 }).toBe(1);
    await tapShadow(page, info.targetId);
    await expect.poll(() => readStarCount(page), { timeout: 10_000 }).toBe(1);
    const next = await waitForShadowKit(page, 20_000);
    await tapRect(page, next.kit.back);
    await waitForScene(page, 'MapScene');
    expect(await getActiveScenes(page)).not.toContain('ShadowScene');
    expect(errors).toEqual([]);
  });
});

test.describe('home-h2 chip and unmigrated games', () => {
  test('[AC-13] @single-orientation Shadow Match: no balance chip and no parent pill while time earning is off; the chip shows once it is on', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(60_000);
    await enterShadow(page, 'profile-a', false);
    await expect(page.locator('[data-testid="leisure-balance"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="parent-gate-btn"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="star-count"]')).toBeVisible();
  });

  test('[AC-12] @single-orientation an unmigrated game (Who\'s Hiding?) keeps hud-help and gets no kit', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(60_000);
    await enterWorldByTap(page, 'profile-a', 'nature-lab', 'who-is-hiding');
    await expect(page.locator('[data-testid="hud-help"]')).toBeVisible();
    await expect(page.locator('[data-testid="hud-back"]')).toBeVisible();
  });
});

// The chip row is inset from the letterboxed canvas, not the viewport: 820x1180 and 768x1024 letterbox the canvas horizontally.
for (const vp of [{ width: 1280, height: 800 }, { width: 820, height: 1180 }, { width: 768, height: 1024 }]) {
  test.describe(`home-h2 chip at ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test(`[AC-13] @single-orientation Shadow Match with time earning on shows the chip, clear of the kit buttons, and back still works (no parent pill) at ${vp.width}x${vp.height}`, async ({ page }, testInfo) => {
      landscapeOnly(testInfo);
      test.setTimeout(60_000);
      const info = await enterShadow(page, 'profile-a', true);
      await expect(page.locator('[data-testid="leisure-balance"]')).toBeVisible();
      await expect(page.locator('[data-testid="parent-gate-btn"]')).toHaveCount(0);
      for (const id of ['leisure-balance', 'star-count']) {
        const box = await page.locator(`[data-testid="${id}"]`).boundingBox();
        expect(box, id).not.toBeNull();
        expect(overlaps(box!, info.kit.back), `${id} overlaps the kit back button`).toBe(false);
        expect(overlaps(box!, info.kit.bip), `${id} overlaps Bip`).toBe(false);
      }
      // The letterbox shows the shared scene backdrop (game-shell AC-35): it covers the whole viewport.
      const backdrop = await page.locator('#scene-backdrop').boundingBox();
      expect(backdrop, 'scene-backdrop').not.toBeNull();
      expect(backdrop!.x).toBeLessThanOrEqual(0);
      expect(backdrop!.y).toBeLessThanOrEqual(0);
      expect(backdrop!.x + backdrop!.width).toBeGreaterThanOrEqual(vp.width);
      expect(backdrop!.y + backdrop!.height).toBeGreaterThanOrEqual(vp.height);
      // ...and it is fed by the Shadow Match scene's own art (the hook ran on scene start), not the default cover art.
      await expect(page.locator('#scene-backdrop')).toHaveAttribute('data-backdrop-source', /^(layers|solid)$/);
      await tapRect(page, info.kit.back);
      await waitForScene(page, 'MapScene');
    });
  });
}

// Time economy flag (docs/plans/time-economy-flag.md). The economy is paused by a build-time flag (src/config/features.ts), so the
// shipped build has no balance chip, no countdown, no time-up screen and no low-balance warning, even when the parent setting
// "time earning" is on. `?e2e=1&timeEconomy=1` is the e2e-only override that turns the economy on (every other spec uses it) and
// `?e2e=1&timeEconomy=0` forces it off explicitly, so these tests stay meaningful after the build const is flipped to true.
// These tests use `timeEconomy=0` (except the last one, which proves `timeEconomy=1` works). Real taps; hooks only seed or read state.
import { test, expect } from '@playwright/test';
import {
  e2eUrl,
  enterHomeByTap,
  enterWorldByTap,
  getActiveScenes,
  getColouringInfo,
  seedBalanceSec,
  seedTimeEarningEnabled,
  tapGamesDoor,
  waitForColouringReady,
  waitForScene,
} from './helpers/journey';

const BALANCE = '[data-testid="leisure-balance"]';
const COUNTDOWNS = '[data-testid="colouring-countdown"], [data-testid="bubbles-countdown"]';
// Longer than the 5 s grace period a spent balance would give (LeisureSession), so a lockout would have fired by now.
const PAST_GRACE_MS = 7_000;

test.describe('time economy flag', () => {
  test('flag off: no balance chip on profile select, home or the map, though the parent setting is on', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto(e2eUrl(false));
    await seedTimeEarningEnabled(page, true);
    await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
    await expect(page.locator('[data-testid="profile-a"]')).not.toContainText('⏳');
    await expect(page.locator('[data-testid="profile-a"] img[src*="hud-time"]')).toHaveCount(0);
    await expect(page.locator(BALANCE)).toHaveCount(0);

    await enterHomeByTap(page, 'profile-a', { timeEconomy: false });
    // Attached, not visible: a fresh profile's first-visit intro hides the bar while its slides show.
    await expect(page.locator('[data-testid="home-chrome"]')).toBeAttached();
    await expect(page.locator(BALANCE)).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText('⏳');
    await expect(page.locator('img[src*="hud-time"]')).toHaveCount(0);

    await tapGamesDoor(page);
    await waitForScene(page, 'MapScene');
    await expect(page.locator('[data-testid="mystery-egg-btn"]')).toBeVisible();
    await expect(page.locator(BALANCE)).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText('⏳');
    await expect(page.locator('img[src*="hud-time"]')).toHaveCount(0);
  });

  test('flag off: a leisure game has no countdown or time-up, and stays playable past the grace period at balance 0', async ({ page }) => {
    test.setTimeout(90_000);
    await enterWorldByTap(page, 'profile-a', 'leisure-corner', 'leisure-colouring', {
      timeEconomy: false,
      beforeEnter: async () => {
        await seedBalanceSec(page, 0);
      },
    });
    expect(await getActiveScenes(page)).toContain('ColouringScene');
    const info = await waitForColouringReady(page);
    await expect(page.locator(COUNTDOWNS)).toHaveCount(0);
    await expect(page.locator(BALANCE)).toHaveCount(0);

    await page.waitForTimeout(PAST_GRACE_MS);
    expect(await getActiveScenes(page)).toContain('ColouringScene');
    await expect(page.locator('[data-testid="colouring-end"]')).toHaveCount(0);
    await expect(page.locator(COUNTDOWNS)).toHaveCount(0);
    await expect(page.locator('.shell-countdown.low, .shell-pill.low')).toHaveCount(0);

    const region = info.regions[0];
    await page.mouse.click(region.tapPoint.x, region.tapPoint.y);
    expect(Object.keys((await getColouringInfo(page))?.fills ?? {})).toContain(region.id);
    await expect(page.locator('[data-testid="colouring-end"]')).toHaveCount(0);
  });

  test('flag off: a learning game has no balance chip and is not interrupted at balance 0', async ({ page }) => {
    test.setTimeout(90_000);
    await enterWorldByTap(page, 'profile-a', 'language-house', 'animal-restaurant', {
      timeEconomy: false,
      beforeEnter: async () => {
        await seedBalanceSec(page, 0);
      },
    });
    await expect(page.locator('[data-testid="hud-back"]')).toBeVisible();
    await expect(page.locator('[data-testid="star-count"]')).toBeVisible();
    await expect(page.locator(BALANCE)).toHaveCount(0);
    await page.waitForTimeout(PAST_GRACE_MS);
    expect(await getActiveScenes(page)).toContain('RestaurantScene');
    await expect(page.locator(BALANCE)).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText('⏳');
    await expect(page.locator('img[src*="hud-time"]')).toHaveCount(0);
  });

  test('flag on via ?e2e=1&timeEconomy=1: the balance chip and the countdown are back (the override works)', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto(e2eUrl(true));
    await seedTimeEarningEnabled(page, true);
    await expect(page.locator('[data-testid="profile-a"] img[src*="hud-time"]')).toBeVisible();

    await enterHomeByTap(page, 'profile-a', { timeEconomy: true });
    // Attached, not visible: the first-visit intro hides the home bar while its slides show.
    await expect(page.locator(BALANCE)).toBeAttached();

    await enterWorldByTap(page, 'profile-a', 'leisure-corner', 'leisure-colouring', {
      timeEconomy: true,
      beforeEnter: async () => {
        await seedBalanceSec(page, 120);
      },
    });
    await waitForColouringReady(page);
    await expect(page.locator('[data-testid="colouring-countdown"]')).toBeVisible();
  });
});

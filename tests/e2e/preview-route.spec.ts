// Preview route `?level=N` (src/game/previewRoute.ts; the route rules were workshop-l20.md AC-10, AC-11, AC-22 until the L20 preview level was deleted, and are kept as the route's contract, now on a real level, L2): the level opens directly
// from the URL, also for a device that already has saved progress, and again after a reload (what a PWA update does).
// Only READ hooks are used; the saves are seeded through localStorage before the page boots.
import { test, expect, type Page } from '@playwright/test';
import { getActiveScenes, waitForScene } from './helpers/journey';

const STATE_KEY = 'kids-app-state-v2';

/** A device with saved data: only the little girl's profile (age2, so no age5 profile exists) and Workshop progress. */
async function seedSavedDevice(page: Page): Promise<void> {
  await page.addInitScript((key) => {
    if (window.localStorage.getItem('preview-route-seeded')) return;
    window.localStorage.setItem('preview-route-seeded', '1');
    window.localStorage.setItem(
      key,
      JSON.stringify({
        schemaVersion: 2,
        settings: { learnMinutes: 10, leisureMinutes: 5, dailyEarnCapMinutes: 30, idleSeconds: 20, languages: 'both', timeEarning: { enabled: false } },
        profiles: [{ id: 'a', name: 'הקטנה', avatar: 'bunny', ageTrack: 'age2', languages: 'both', startFrenchHigher: false, difficulty: 'regular' }],
        data: {},
      }),
    );
    window.localStorage.setItem(
      'kids-app-mystery-egg:a',
      JSON.stringify({ v: 3, worlds: { workshop: { level: 1, completed: [1] } }, pieces: ['feather'], introSeen: true, entrySeen: ['workshop'] }),
    );
  }, STATE_KEY);
}

test.describe('preview route ?level=N', () => {
  test.setTimeout(90_000);

  test('[AC-10] ?level=2 on a device with saved progress opens L2 directly (not the profile screen, the map or level 1), and a reload keeps it', async ({ page }) => {
    await seedSavedDevice(page);
    await page.goto('./?level=2&e2e=1');
    await waitForScene(page, 'WorkshopL2Scene');
    expect(await getActiveScenes(page)).not.toContain('MapScene');
    expect(await getActiveScenes(page)).not.toContain('MysteryEggScene');
    await expect(page.locator('[data-testid="profile-a"]')).toHaveCount(0);
    // A PWA update reloads the page: the query string is part of the URL, so the same level opens again.
    await page.reload();
    await waitForScene(page, 'WorkshopL2Scene');
    expect(new URL(page.url()).searchParams.get('level')).toBe('2');
  });

  test('[AC-10] the query may carry other params and a stray space, and #/workshop/2 works too', async ({ page }) => {
    await seedSavedDevice(page);
    await page.goto('./?utm_source=chat&level=%202&e2e=1');
    await waitForScene(page, 'WorkshopL2Scene');
    await page.goto('./?e2e=1#/workshop/2');
    await page.reload();
    await waitForScene(page, 'WorkshopL2Scene');
  });

  test('[AC-11] a level that has no level config (?level=0, ?level=31) boots as before: the profile screen, no level scene, no page error', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await seedSavedDevice(page);
    for (const n of ['0', '31']) {
      await page.goto(`./?level=${n}&e2e=1`);
      await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
      // The game (and its scene hooks) is only created after a profile is picked: none may exist yet.
      expect(await page.evaluate(() => (window as unknown as { __testHooks__?: { getActiveScenes?: () => string[] } }).__testHooks__?.getActiveScenes?.() ?? [])).toEqual(expect.not.arrayContaining([expect.stringMatching(/^WorkshopL\d+Scene$/)]));
    }
    expect(errors).toEqual([]);
  });
});

// Launch queue (AC-22): with launch_handler focus-existing a second icon tap only focuses the open app, and a shortcut/link launch
// reaches the open page through `window.launchQueue`. The test installs a fake queue that keeps the consumer the app registers.
type LaunchWindow = Window & { __launchConsumer?: (params: { targetURL?: string }) => void; __marker?: string };

async function installFakeLaunchQueue(page: Page): Promise<void> {
  await page.addInitScript(() => {
    // Chromium may already expose a native (read-only) launchQueue: replace it explicitly.
    Object.defineProperty(window, 'launchQueue', {
      configurable: true,
      value: {
        setConsumer(fn: (params: { targetURL?: string }) => void): void {
          (window as unknown as LaunchWindow).__launchConsumer = fn;
        },
      },
    });
  });
}

test.describe('launchQueue consumer', () => {
  test.setTimeout(90_000);

  test('[AC-22] a plain start_url launch while L2 is open does nothing: same page, same scene, not reset', async ({ page }) => {
    await installFakeLaunchQueue(page);
    await page.goto('./?level=2&e2e=1');
    await waitForScene(page, 'WorkshopL2Scene');
    await page.waitForFunction(() => Boolean((window as unknown as LaunchWindow).__launchConsumer));
    await page.evaluate(() => {
      (window as unknown as LaunchWindow).__marker = 'same-page';
    });
    const before = page.url();
    await page.evaluate((u) => (window as unknown as LaunchWindow).__launchConsumer!({ targetURL: u }), new URL('./', before).href);
    await page.waitForTimeout(1500);
    expect(page.url()).toBe(before);
    expect(await page.evaluate(() => (window as unknown as LaunchWindow).__marker)).toBe('same-page');
    expect(await getActiveScenes(page)).toContain('WorkshopL2Scene');
  });

  test('[AC-22] the shortcut URL (?level=2) launched while the app is open navigates the open window to L2', async ({ page }) => {
    await installFakeLaunchQueue(page);
    await seedSavedDevice(page);
    await page.goto('./?e2e=1');
    await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
    await page.waitForFunction(() => Boolean((window as unknown as LaunchWindow).__launchConsumer));
    const target = new URL('./?level=2&e2e=1', page.url()).href;
    await page.evaluate((u) => (window as unknown as LaunchWindow).__launchConsumer!({ targetURL: u }), target);
    await page.waitForURL(/level=2/);
    await waitForScene(page, 'WorkshopL2Scene');
  });

  test('[AC-22] a cold shortcut launch delivers the page\'s own URL: no navigation, no extra reload (a window marker survives)', async ({ page }) => {
    await installFakeLaunchQueue(page);
    await page.goto('./?level=2&e2e=1');
    await waitForScene(page, 'WorkshopL2Scene');
    await page.waitForFunction(() => Boolean((window as unknown as LaunchWindow).__launchConsumer));
    await page.evaluate(() => {
      (window as unknown as LaunchWindow).__marker = 'no-reload';
    });
    const before = page.url();
    await page.evaluate((u) => (window as unknown as LaunchWindow).__launchConsumer!({ targetURL: u }), before);
    await page.waitForTimeout(1500);
    expect(page.url()).toBe(before);
    expect(await page.evaluate(() => (window as unknown as LaunchWindow).__marker)).toBe('no-reload');
    expect(await getActiveScenes(page)).toContain('WorkshopL2Scene');
  });

  test('[AC-22] a different level URL than the open page navigates (the window marker is gone after the reload)', async ({ page }) => {
    await installFakeLaunchQueue(page);
    await page.goto('./?level=2&e2e=1');
    await waitForScene(page, 'WorkshopL2Scene');
    await page.waitForFunction(() => Boolean((window as unknown as LaunchWindow).__launchConsumer));
    await page.evaluate(() => {
      (window as unknown as LaunchWindow).__marker = 'will-reload';
    });
    const target = new URL('./?e2e=1&level=2&from=shortcut', page.url()).href;
    await page.evaluate((u) => (window as unknown as LaunchWindow).__launchConsumer!({ targetURL: u }), target);
    await page.waitForURL(/from=shortcut/);
    await waitForScene(page, 'WorkshopL2Scene');
    expect(await page.evaluate(() => (window as unknown as LaunchWindow).__marker)).toBeUndefined();
  });

  test('[AC-22] a launchQueue whose setConsumer throws never breaks boot (it only warns)', async ({ page }) => {
    const errors: string[] = [];
    const warns: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'warning') warns.push(m.text());
    });
    await page.addInitScript(() => {
      Object.defineProperty(window, 'launchQueue', {
        configurable: true,
        value: {
          setConsumer(): void {
            throw new Error('launchQueue boom');
          },
        },
      });
    });
    await page.goto('./?level=2&e2e=1');
    await waitForScene(page, 'WorkshopL2Scene');
    expect(errors).toEqual([]);
    expect(warns.join('\n')).toContain('launchQueue');
  });

  test('[AC-22] a launch URL of another origin is ignored (no navigation)', async ({ page }) => {
    await installFakeLaunchQueue(page);
    await page.goto('./?level=2&e2e=1');
    await waitForScene(page, 'WorkshopL2Scene');
    await page.waitForFunction(() => Boolean((window as unknown as LaunchWindow).__launchConsumer));
    const before = page.url();
    await page.evaluate(() => (window as unknown as LaunchWindow).__launchConsumer!({ targetURL: 'https://evil.example/kids-app/?level=2' }));
    await page.waitForTimeout(1000);
    expect(page.url()).toBe(before);
  });
});

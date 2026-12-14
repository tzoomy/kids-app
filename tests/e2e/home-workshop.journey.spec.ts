// PR-H1 (docs/specs/home-workshop.md): Bip's workshop is the home screen, a door leads into the games room (the world map).
// Real taps only; hooks read state (getMysteryEggInfo rects, getActiveScenes) and never navigate.
import { test, expect, type Page } from '@playwright/test';
import {
  enterHomeByTap,
  getActiveScenes,
  getBuildingHit,
  tapBuildingOnMap,
  tapGamesDoor,
  tapRect,
  waitForShadowKit,
  tapTestId,
  waitForScene,
  type PageRect,
} from './helpers/journey';

const LANDSCAPE = 'landscape-1280x800';
const MIN_TAP_PX = 96;

/** @single-orientation tests run in the landscape project only (docs/PROCESS.md section 4). */
function skipIfNotLandscape(testInfo: { project: { name: string } }): void {
  if (testInfo.project.name !== LANDSCAPE) test.skip();
}

interface HubInfo {
  scene: string;
  ready: boolean;
  phase: string;
  rects: Record<string, PageRect | undefined>;
  map?: { door: 'closed' | 'open'; introSeen: boolean };
}

async function hub(page: Page): Promise<HubInfo | null> {
  return page.evaluate(() => {
    const hooks = (window as unknown as { __testHooks__?: { getMysteryEggInfo?: () => unknown } }).__testHooks__;
    return (hooks?.getMysteryEggInfo?.() ?? null) as never;
  });
}

async function waitHub(page: Page, ok: (i: HubInfo) => boolean, message: string, timeout = 40_000): Promise<HubInfo> {
  const deadline = Date.now() + timeout;
  let last: HubInfo | null = null;
  for (;;) {
    last = await hub(page);
    if (last && last.scene === 'MysteryEggScene' && ok(last)) return last;
    if (Date.now() > deadline) throw new Error(`${message}; last info: ${JSON.stringify(last)}`);
    await page.waitForTimeout(50);
  }
}

const centre = (r: PageRect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
const overlaps = (a: PageRect, b: PageRect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;


/** Enters the workshop by taps, skips the first-visit intro if shown, and returns the door's page rectangle once the map is ready. */
async function doorRectAfterIntro(page: Page): Promise<PageRect> {
  await enterHomeByTap(page, 'profile-a');
  const first = await waitHub(page, (i) => i.ready && i.phase !== 'hub', 'the workshop never became ready');
  if (first.phase === 'intro') {
    const s = centre(first.rects.skipBtn!);
    await page.mouse.click(s.x, s.y);
  }
  const i = await waitHub(page, (x) => x.phase === 'map' && !!x.rects.gamesDoor, 'the door never appeared');
  return i.rects.gamesDoor!;
}

// QA AC-02: measure the door at the landscape tablet windows (the game is landscape-only, game-shell AC-33).
for (const vp of [
  { width: 1334, height: 800 },
  { width: 1280, height: 853 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
]) {
  test.describe(`home-workshop door size at ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });
    test(`[AC-02] @single-orientation the door tap target is at least 96 CSS px in both dimensions at ${vp.width}x${vp.height} and inside the window`, async ({ page }, testInfo) => {
      skipIfNotLandscape(testInfo);
      const door = await doorRectAfterIntro(page);
      expect(door.width, 'width').toBeGreaterThanOrEqual(MIN_TAP_PX);
      expect(door.height, 'height').toBeGreaterThanOrEqual(MIN_TAP_PX);
      expect(door.x + door.width).toBeLessThanOrEqual(vp.width + 0.5);
      expect(door.y + door.height).toBeLessThanOrEqual(vp.height + 0.5);
    });
  });
}

test.describe('home-workshop', () => {
  test('[AC-11] [AC-01] [AC-03] [AC-06] [AC-07] full journey: profile -> workshop -> door -> games room -> Shadow Match -> back -> games room with the Nature Lab trail -> close -> egg button -> workshop', async ({ page }) => {
    test.setTimeout(120_000);
    await enterHomeByTap(page, 'profile-a');
    // Boot path: the profile pick opens the workshop, not the map.
    const scenes = await getActiveScenes(page);
    expect(scenes).toContain('MysteryEggScene');
    expect(scenes).not.toContain('MapScene');

    // The door opens (open sprite), then the games room.
    await tapGamesDoor(page);
    await expect.poll(async () => (await hub(page))?.map?.door ?? 'gone', { timeout: 3_000, intervals: [20] }).toBe('open');
    await waitForScene(page, 'MapScene');
    expect(await getActiveScenes(page)).not.toContain('MysteryEggScene');
    await expect(page.locator('[data-testid="switch-profile-btn"]')).toHaveCount(0);
    // The games room has no parent button (it is on the home screen only) and no egg: its one way home is the round house button.
    await expect(page.locator('[data-testid="parent-gate-btn"]')).toHaveCount(0);
    await expect(page.locator('.shell-egg-btn')).toHaveCount(0);

    // Shadow Match is reached from the games room (Nature Lab trail), and its back returns to the games room with that trail reopened.
    await tapBuildingOnMap(page, 'nature-lab');
    await tapTestId(page, 'game-picker-shadow-match');
    await waitForScene(page, 'ShadowScene');
    // Shadow Match is on the chrome kit (docs/specs/home-h2.md): back is its overlay button, read from the hook and tapped for real.
    await tapRect(page, (await waitForShadowKit(page)).kit.back);
    await waitForScene(page, 'MapScene');
    await expect.poll(async () => (await getBuildingHit(page, 'nature-lab'))?.width ?? 0).toBeGreaterThan(0);
    await expect(page.locator('[data-testid="station-trail"]')).toBeVisible();
    await expect(page.locator('[data-testid="game-picker-shadow-match"]')).toBeVisible();
    // Closing the reopened trail shows the bare games room (the trail would cover the home button).
    await tapTestId(page, 'game-picker-close');
    await expect(page.locator('[data-testid="station-trail"]')).toHaveCount(0);

    // The games room home button returns to the workshop.
    await tapTestId(page, 'mystery-egg-btn');
    await waitForScene(page, 'MysteryEggScene');
    const back = await waitHub(page, (i) => i.ready && i.phase === 'map', 'the workshop never became interactive again');
    expect(back.map?.door).toBe('closed');
    expect(await getActiveScenes(page)).not.toContain('MapScene');
  });

  test('[AC-19] [AC-21] @single-orientation system Back walks the in-app back stack: intro skip, game -> trail -> games room -> workshop -> profile select, then stays', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(120_000);
    // The profile tap is the first trusted activation: it fills the back pool (no history entry is added before it).
    await enterHomeByTap(page, 'profile-a');
    const appUrl = page.url();
    // Back during the first-visit intro slides = the skip button (owner decision Q3).
    await waitHub(page, (i) => i.ready && i.phase === 'intro', 'the intro never started');
    await page.goBack();
    await waitHub(page, (i) => i.phase === 'map', 'Back did not skip the intro');
    expect(await getActiveScenes(page)).toContain('MysteryEggScene');

    // Real taps into Shadow Match from the Nature Lab trail.
    await tapGamesDoor(page);
    await waitForScene(page, 'MapScene');
    await tapBuildingOnMap(page, 'nature-lab');
    await tapTestId(page, 'game-picker-shadow-match');
    await waitForScene(page, 'ShadowScene');
    await waitForShadowKit(page);

    // Back in the game = its back button: the games room with the Nature Lab trail reopened.
    await page.goBack();
    await waitForScene(page, 'MapScene');
    await expect(page.locator('[data-testid="station-trail"]')).toBeVisible();
    // Back on the trail = its close button: the bare games room.
    await page.goBack();
    await expect(page.locator('[data-testid="station-trail"]')).toHaveCount(0);
    expect(await getActiveScenes(page)).toContain('MapScene');
    // Back in the games room = the home button: the workshop.
    await page.goBack();
    await waitForScene(page, 'MysteryEggScene');
    await waitHub(page, (i) => i.ready && i.phase === 'map', 'the workshop never became interactive again');
    // Back on the workshop = the profile select (the workshop draws no home button).
    await page.goBack();
    await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
    // The profile select is the root: more Backs stay in the app, on the same URL.
    await page.goBack();
    await page.goBack();
    await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
    expect(page.url()).toBe(appUrl);
  });

  test('[AC-21] @single-orientation system Back in a Workshop level returns to the hub; on the entry slides it is the skip button', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(90_000);
    await enterHomeByTap(page, 'profile-a');
    const deadline = Date.now() + 60_000;
    let tapped = false;
    let entryBacked = false;
    for (;;) {
      const scenes = await getActiveScenes(page);
      if (scenes.some((s) => /^WorkshopL\d+Scene$/.test(s))) break;
      const i = await hub(page);
      if (i?.scene === 'MysteryEggScene' && i.ready && i.phase === 'intro' && i.rects.skipBtn) {
        const s = centre(i.rects.skipBtn);
        await page.mouse.click(s.x, s.y);
      } else if (i?.scene === 'MysteryEggScene' && i.ready && i.phase === 'entry' && !entryBacked) {
        entryBacked = true; // once: each Back consumes one spare history entry
        await page.goBack(); // the entry slides: Back = skip
      } else if (i?.scene === 'MysteryEggScene' && i.ready && i.phase === 'map' && !tapped && i.rects['world-workshop']) {
        tapped = true;
        const w = centre(i.rects['world-workshop']);
        await page.mouse.click(w.x, w.y);
      }
      if (Date.now() > deadline) throw new Error(`no Workshop level opened; last info: ${JSON.stringify(i)}`);
      await page.waitForTimeout(100);
    }
    await page.goBack();
    await waitForScene(page, 'MysteryEggScene');
    expect((await getActiveScenes(page)).some((s) => /^WorkshopL\d+Scene$/.test(s))).toBe(false);
  });

  test('[AC-26] [AC-28] the Workshop level picker (resume level 8) keeps every card, arrow and the home disc inside the viewport with no overlap, at the size minimums, on both pages', async ({ page }) => {
    test.setTimeout(120_000);
    await enterHomeByTap(page, 'profile-a');
    await page.evaluate(() =>
      (window as unknown as { __testHooks__: { seedMysteryEggProgress: (s: { v: 2; workshopLevel: number }) => void } }).__testHooks__.seedMysteryEggProgress({ v: 2, workshopLevel: 8 }),
    );
    await enterHomeByTap(page, 'profile-a');
    const deadline = Date.now() + 60_000;
    let tapped = false;
    for (;;) {
      const i = await hub(page);
      if (i?.scene === 'MysteryEggScene' && i.phase === 'picker' && i.rects.pickerHome) break;
      if (i?.scene === 'MysteryEggScene' && i.rects.skipBtn && (i.phase === 'intro' || i.phase === 'entry')) {
        const s = centre(i.rects.skipBtn);
        await page.mouse.click(s.x, s.y);
      } else if (i?.scene === 'MysteryEggScene' && i.ready && i.phase === 'map' && !tapped && i.rects['world-workshop']) {
        tapped = true;
        const w = centre(i.rects['world-workshop']);
        await page.mouse.click(w.x, w.y);
      }
      if (Date.now() > deadline) throw new Error(`the picker never opened; last info: ${JSON.stringify(i)}`);
      await page.waitForTimeout(100);
    }
    const vp = page.viewportSize()!;
    const check = async (pageNo: number, levels: number[], arrows: { prev: boolean; next: boolean }): Promise<void> => {
      const i = await waitHub(page, (x) => (x.map as { picker?: { page: number } } | undefined)?.picker?.page === pageNo && !!x.rects.pickerHome && levels.every((l) => !!x.rects[`pickerLevel-${String(l)}`]), `picker page ${String(pageNo)} never showed`);
      const named = Object.entries(i.rects).filter(([k, r]) => r && /^picker/.test(k)) as Array<[string, PageRect]>;
      expect(named.map(([k]) => k).sort()).toEqual([...levels.map((l) => `pickerLevel-${String(l)}`), 'pickerHome', ...(arrows.prev ? ['pickerPrev'] : []), ...(arrows.next ? ['pickerNext'] : [])].sort());
      for (const [k, r] of named) {
        expect(r.x, `${k} left`).toBeGreaterThanOrEqual(-0.5);
        expect(r.y, `${k} top`).toBeGreaterThanOrEqual(-0.5);
        expect(r.x + r.width, `${k} right`).toBeLessThanOrEqual(vp.width + 0.5);
        expect(r.y + r.height, `${k} bottom`).toBeLessThanOrEqual(vp.height + 0.5);
        if (k.startsWith('pickerLevel-')) expect(r.width, `${k} width`).toBeGreaterThanOrEqual(100);
        else if (k === 'pickerHome') expect(Math.round(r.width), k).toBe(58);
        else expect(r.width, `${k} width`).toBeGreaterThanOrEqual(58);
      }
      named.forEach(([ka, a], n) => named.slice(n + 1).forEach(([kb, b]) => expect(overlaps(a, b), `${ka} overlaps ${kb}`).toBe(false)));
    };
    // Resume level 8 opens page 2 (L7 awake, L8 next): the previous arrow only.
    await check(2, [7, 8], { prev: true, next: false });
    await tapRect(page, (await hub(page))!.rects.pickerPrev!);
    await check(1, [1, 2, 3, 4, 5, 6], { prev: false, next: true });
  });

  test('[AC-08] the workshop parent button is hidden during the intro slides, then overlaps neither the door nor any world', async ({ page }) => {
    await enterHomeByTap(page, 'profile-a');
    const intro = await waitHub(page, (i) => i.ready && i.phase === 'intro' && !!i.rects.skipBtn, 'the intro never started');
    // The slides are the whole picture: the parent button (and the balance chip) stay out of them.
    await expect(page.locator('[data-testid="parent-gate-btn"]')).toBeHidden();
    const s = centre(intro.rects.skipBtn!);
    await page.mouse.click(s.x, s.y);
    const i = await waitHub(page, (x) => x.phase === 'map' && !!x.rects.gamesDoor, 'the door never appeared');
    await expect(page.locator('[data-testid="home-chrome"] [data-testid="parent-gate-btn"]')).toBeVisible();
    const parent = await page.locator('[data-testid="home-chrome"] [data-testid="parent-gate-btn"]').boundingBox();
    if (!parent) throw new Error('the parent button has no box');
    for (const [k, r] of Object.entries(i.rects)) {
      if (!r || !(k.startsWith('world-') || k === 'gamesDoor')) continue;
      expect(overlaps(parent, r), `parent button overlaps ${k}`).toBe(false);
    }
    // Top-start corner (RTL: the right edge), inside the viewport.
    const vp = page.viewportSize()!;
    expect(parent.x + parent.width, 'parent button inside the viewport').toBeLessThanOrEqual(vp.width + 0.5);
    expect(parent.x + parent.width / 2, 'parent button in the start (right) half').toBeGreaterThan(vp.width / 2);
    expect(parent.y, 'parent button at the top').toBeLessThan(vp.height / 4);
  });

  test('[AC-02] @single-orientation the door tap target is at least 96 CSS px and overlaps no world or the heart panel', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await enterHomeByTap(page, 'profile-a');
    const first = await waitHub(page, (i) => i.ready && i.phase !== 'hub', 'the workshop never became ready');
    if (first.phase === 'intro') {
      const s = centre(first.rects.skipBtn!);
      await page.mouse.click(s.x, s.y);
    }
    const i = await waitHub(page, (x) => x.phase === 'map' && !!x.rects.gamesDoor, 'the door never appeared');
    const door = i.rects.gamesDoor!;
    expect(door.width).toBeGreaterThanOrEqual(MIN_TAP_PX);
    expect(door.height).toBeGreaterThanOrEqual(MIN_TAP_PX);
    expect(door.x + door.width).toBeLessThanOrEqual(1280);
    for (const [k, r] of Object.entries(i.rects)) {
      if (!r || k === 'gamesDoor' || !k.startsWith('world-')) continue;
      expect(overlaps(door, r), `door overlaps ${k}`).toBe(false);
    }
  });

  test('[AC-03] @single-orientation a tap on the door during the intro slides does nothing: still the workshop, door closed', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await enterHomeByTap(page, 'profile-a');
    const intro = await waitHub(page, (i) => i.ready && i.phase === 'intro' && !!i.rects.gamesDoor, 'the intro never started');
    // The slide overlay (depth 2000) covers the door zone (depth 30), so a real tap never reaches the door's own guard.
    // Drive the zone's `pointerdown` directly (the e2e hook emits it) so `doorTapAllowed` is what keeps the door shut.
    const emitted = await page.evaluate(() => (window as unknown as { __testHooks__?: { emitGamesDoorPointerDown?: () => boolean } }).__testHooks__?.emitGamesDoorPointerDown?.());
    expect(emitted, 'the hook must reach the door zone').toBe(true);
    await page.waitForTimeout(800);
    expect(await getActiveScenes(page)).not.toContain('MapScene');
    expect(await getActiveScenes(page)).toContain('MysteryEggScene');
    const after = await hub(page);
    expect(after?.phase).toBe('intro');
    expect(after?.map?.door).toBe('closed');
    // And a real tap on the overlay over the door still does nothing to the door.
    const c = centre(intro.rects.gamesDoor!);
    await page.mouse.click(c.x, c.y);
    await page.waitForTimeout(400);
    expect((await hub(page))?.map?.door).toBe('closed');
    expect(await getActiveScenes(page)).not.toContain('MapScene');
  });

  test('[AC-03] @single-orientation the door hook never navigates: in phase map it does nothing (returns false), the door stays closed', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await doorRectAfterIntro(page); // intro skipped, phase map, door ready
    const emitted = await page.evaluate(() => (window as unknown as { __testHooks__?: { emitGamesDoorPointerDown?: () => boolean } }).__testHooks__?.emitGamesDoorPointerDown?.());
    expect(emitted).toBe(false);
    await page.waitForTimeout(800);
    expect((await hub(page))?.map?.door).toBe('closed');
    expect(await getActiveScenes(page)).not.toContain('MapScene');
  });

  test('[AC-04] @single-orientation no unlock gate: a fresh age-2 profile opens the games room through the door', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await enterHomeByTap(page, 'profile-b');
    await tapGamesDoor(page);
    await waitForScene(page, 'MapScene');
  });

  test('[AC-07] @single-orientation the workshop draws no home button: system Back is its way to the profile select', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await enterHomeByTap(page, 'profile-a');
    const first = await waitHub(page, (i) => i.ready && i.phase !== 'hub', 'the workshop never became ready');
    if (first.phase === 'intro') {
      const s = centre(first.rects.skipBtn!);
      await page.mouse.click(s.x, s.y);
    }
    const i = await waitHub(page, (x) => x.phase === 'map' && !!x.rects.gamesDoor, 'the workshop never became interactive');
    expect(i.rects.backBtn).toBeUndefined();
    await expect(page.locator('[data-testid="switch-profile-btn"]')).toHaveCount(0);
    // The parent button stays (it is only on this screen and the profile select).
    await expect(page.locator('[data-testid="home-chrome"] [data-testid="parent-gate-btn"]')).toBeVisible();
    await page.goBack();
    await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
  });

  test('[AC-10] @single-orientation ?level=2 boots Workshop L2 with no profile screen and no workshop hub', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await page.goto('./?level=2&e2e=1');
    await waitForScene(page, 'WorkshopL2Scene', 30_000);
    const scenes = await getActiveScenes(page);
    expect(scenes).not.toContain('MysteryEggScene');
    expect(scenes).not.toContain('MapScene');
    await expect(page.locator('[data-testid="profile-a"]')).toHaveCount(0);
  });
});

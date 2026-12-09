// Mystery Egg game shell, review nits of PR #114 (docs/specs/game-shell.md AC-28, AC-30). Real taps on the page rectangles of the
// read hook only; ?e2e=1 hooks read state or seed progress. Kept apart from game-shell.journey.spec.ts on purpose.
import { test, expect, type Page } from '@playwright/test';
import type { MysteryEggInfo } from '../../src/games/mysteryEgg/types';
import { baseSizeFor } from '../../src/game/baseSize';
import { NEST, WORLDS } from '../../src/games/mysteryEgg/worlds';
import { e2eUrl, enterMapByTap, getGameSize, tapTestId, waitForScene } from './helpers/journey';

const LANDSCAPE = 'landscape-1280x800';
const MIN_TAP_PX = 96;

type Rect = { x: number; y: number; width: number; height: number };
type Seed = Parameters<NonNullable<Window['__testHooks__']>['seedMysteryEggProgress']>[0];

/** v2 seed: intro and entry already seen, so the map opens straight away. */
const SEEN: Seed = { v: 2, introSeen: true, entrySeen: ['workshop'] };

async function info(page: Page): Promise<MysteryEggInfo | null> {
  return page.evaluate(() => {
    const hooks = (window as unknown as { __testHooks__?: { getMysteryEggInfo: () => unknown } }).__testHooks__;
    return (hooks?.getMysteryEggInfo() ?? null) as never;
  });
}

async function waitInfo(page: Page, check: (i: MysteryEggInfo) => boolean, message: string, timeout = 30_000): Promise<MysteryEggInfo> {
  const deadline = Date.now() + timeout;
  let last: MysteryEggInfo | null = null;
  for (;;) {
    last = await info(page);
    if (last && check(last)) return last;
    if (Date.now() > deadline) throw new Error(`${message}; last info: ${JSON.stringify(last)}`);
    await page.waitForTimeout(80);
  }
}

async function openMapByTap(page: Page): Promise<MysteryEggInfo> {
  await enterMapByTap(page, 'profile-a');
  await page.evaluate((v) => (window as unknown as { __testHooks__: { seedMysteryEggProgress: (x: unknown) => void } }).__testHooks__.seedMysteryEggProgress(v), SEEN);
  await tapTestId(page, 'mystery-egg-btn');
  await waitForScene(page, 'MysteryEggScene');
  return waitInfo(page, (i) => i.ready && i.scene === 'MysteryEggScene' && i.phase === 'map', 'the map never became interactive');
}

/** Board px -> page px, read off the Workshop's tap rectangle (its board position is known), so it holds in any orientation. */
function boardToPage(i: MysteryEggInfo, p: { x: number; y: number }): { x: number; y: number } {
  const ws = WORLDS.find((w) => w.id === 'workshop');
  const r = i.rects['world-workshop'] as Rect;
  if (!ws) throw new Error('no workshop');
  const k = r.width / ws.hit.w;
  return { x: r.x + r.width / 2 + (p.x - ws.hit.x) * k, y: r.y + r.height / 2 + (p.y - ws.hit.y) * k };
}

// Each screen runs in one project; `game` is the expected game size where it differs from the screen (below 1280x800).
const TABLETS: { width: number; height: number; project: string; game?: { width: number; height: number } }[] = [
  { width: 1280, height: 800, project: LANDSCAPE },
  { width: 1334, height: 800, project: LANDSCAPE },
  { width: 1280, height: 853, project: LANDSCAPE },
  { width: 832, height: 750, project: 'fold-inner-832', game: { width: 1280, height: 1154 } },
  { width: 1024, height: 923, project: 'fold-inner-1024', game: { width: 1280, height: 1154 } },
  { width: 915, height: 412, project: 'fold-cover-landscape', game: { width: 1777, height: 800 } },
];

test.describe('game-shell review nits', () => {
  test('[AC-28] @single-orientation the map is re-fitted when the window is resized: the Workshop tile stays on screen, tappable and the home screen draws no home button, across 16:10 -> 4:3 -> 16:10', async ({ page }, testInfo) => {
    if (testInfo.project.name !== LANDSCAPE) test.skip();
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1280, height: 800 });
    await openMapByTap(page);

    const tileIsRight = async (viewport: { width: number; height: number }, label: string): Promise<void> => {
      await page.setViewportSize(viewport);
      await expect
        .poll(
          async () => {
            const i = await info(page);
            if (i?.rects.backBtn) return 'a home button is drawn';
            const tile = i?.rects['world-workshop'] as Rect | undefined;
            if (!tile) return 'no Workshop tile';
            const ok =
              tile.width >= MIN_TAP_PX - 0.5 &&
              tile.height >= MIN_TAP_PX - 0.5 &&
              tile.x >= 0 &&
              tile.y >= 0 &&
              tile.x + tile.width <= viewport.width &&
              tile.y + tile.height <= viewport.height;
            return ok ? 'ok' : `${Math.round(tile.width)}x${Math.round(tile.height)} at (${Math.round(tile.x)}, ${Math.round(tile.y)})`;
          },
          { message: `${label}: Workshop tile size and place`, timeout: 10_000 },
        )
        .toBe('ok');
    };
    await tileIsRight({ width: 1280, height: 800 }, 'landscape at start');
    await tileIsRight({ width: 1024, height: 768 }, 'after resizing to 4:3');
    await tileIsRight({ width: 1280, height: 800 }, 'after resizing back');
    // The system Back still leaves the map to the profile select after the resizes (the scene's Back entry survives a re-fit).
    await page.goBack();
    await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
  });

  test('[AC-30] @single-orientation friend and nest taps count on the map and do nothing while the friends walk', async ({ page }, testInfo) => {
    if (testInfo.project.name !== LANDSCAPE) test.skip();
    test.setTimeout(90_000);
    const map = await openMapByTap(page);
    expect(map.map?.friendTaps).toBe(0);
    expect(map.map?.nestTaps).toBe(0);

    // On the map a tap on a friend and on the nest counts once each.
    const capy = boardToPage(map, map.map?.friendPositions.capybara as { x: number; y: number });
    await page.mouse.click(capy.x, capy.y);
    const nest = boardToPage(map, NEST);
    await page.mouse.click(nest.x, nest.y);
    const tapped = await waitInfo(page, (i) => i.map?.friendTaps === 1 && i.map?.nestTaps === 1, 'friend and nest taps were not counted on the map');
    expect(tapped.phase).toBe('map');

    // While the friends walk (the capybara is the last to leave, so it is still at its spot) both taps are ignored.
    const ws = boardToPage(tapped, WORLDS.find((w) => w.id === 'workshop') as { x: number; y: number });
    await page.mouse.click(ws.x, ws.y);
    const walking = await waitInfo(page, (i) => i.phase === 'walking', 'the walk never started');
    const spot = boardToPage(walking, walking.map?.friendPositions.capybara as { x: number; y: number });
    await page.mouse.click(spot.x, spot.y);
    await page.mouse.click(nest.x, nest.y);
    const after = await info(page);
    if (after?.phase === 'walking') {
      expect(after.map?.friendTaps).toBe(1);
      expect(after.map?.nestTaps).toBe(1);
    }
    expect(after?.map?.friendTaps).toBe(1);
    expect(after?.map?.nestTaps).toBe(1);
  });

  for (const { project, game, ...size } of TABLETS) {
    const label = `${size.width}x${size.height}`;
    test(`[AC-33] @single-orientation at ${label} the game has the screen's size, the canvas fills it with no bands, and the Workshop tile is on screen, with no home button on the map`, async ({ page }, testInfo) => {
      if (testInfo.project.name !== project) test.skip();
      test.setTimeout(90_000);
      // A Fold project keeps its own viewport: setViewportSize would also reset its stale `screen`.
      if (project === LANDSCAPE) await page.setViewportSize(size);
      await openMapByTap(page);
      expect(await getGameSize(page), 'game size').toEqual(game ?? size);
      await expect
        .poll(async () => {
          const box = await page.locator('#game-root canvas').boundingBox();
          return box ? [Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)] : null;
        }, { message: 'the canvas box fills the viewport', timeout: 10_000 })
        .toEqual([0, 0, size.width, size.height]);
      const settled = await waitInfo(page, (i) => Boolean(i.rects['world-workshop']), 'the map never settled');
      expect(settled.rects).not.toHaveProperty('backBtn');
      for (const target of ['world-workshop'] as const) {
        const r = settled.rects[target] as Rect;
        expect(r.x, target).toBeGreaterThanOrEqual(0);
        expect(r.y, target).toBeGreaterThanOrEqual(0);
        expect(r.x + r.width, target).toBeLessThanOrEqual(size.width + 0.5);
        expect(r.y + r.height, target).toBeLessThanOrEqual(size.height + 0.5);
      }
    });
  }

  // A foldable's inner display: the window is near-square but `screen` is stale and wide (about 1867x800).
  for (const viewport of [{ width: 1024, height: 923 }, { width: 832, height: 750 }]) {
    const label = `${viewport.width}x${viewport.height}`;
    test.describe(`stale screen, window ${label}`, () => {
      test.use({ viewport, screen: { width: 1867, height: 800 } });
      test(`[AC-33] @single-orientation the game is sized from the ${label} window, not the wide screen, and the canvas fills the window`, async ({ page }, testInfo) => {
        if (testInfo.project.name !== LANDSCAPE) test.skip();
        test.setTimeout(90_000);
        await enterMapByTap(page, 'profile-a');
        expect(await getGameSize(page), 'game size').toEqual(baseSizeFor(viewport.width, viewport.height));
        await expect
          .poll(async () => {
            const box = await page.locator('#game-root canvas').boundingBox();
            return box ? [Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)] : null;
          }, { message: 'the canvas box fills the window', timeout: 10_000 })
          .toEqual([0, 0, viewport.width, viewport.height]);
      });
    });
  }

  test('[AC-33] @single-orientation a window resize re-sizes the game and restarts the games room at the new size', async ({ page }, testInfo) => {
    if (testInfo.project.name !== LANDSCAPE) test.skip();
    test.setTimeout(90_000);
    await enterMapByTap(page, 'profile-a');
    expect(await getGameSize(page), 'boot size').toEqual(baseSizeFor(1280, 800));
    // MapScene.create() sets the flag again: it only turns true if the scene really restarted.
    await page.evaluate(() => { (window as unknown as { __GAME_READY__: boolean }).__GAME_READY__ = false; });
    await page.setViewportSize({ width: 1024, height: 923 });
    await expect.poll(() => getGameSize(page), { message: 'the game follows the resize', timeout: 10_000 }).toEqual(baseSizeFor(1024, 923));
    await page.waitForFunction(() => (window as unknown as { __GAME_READY__?: boolean }).__GAME_READY__ === true, undefined, { timeout: 10_000 });
    await waitForScene(page, 'MapScene');
    await expect
      .poll(async () => {
        const box = await page.locator('#game-root canvas').boundingBox();
        return box ? [Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)] : null;
      }, { message: 'the canvas box fills the resized window', timeout: 10_000 })
      .toEqual([0, 0, 1024, 923]);
  });

  test('[AC-33] @single-orientation rotating portrait -> landscape -> portrait -> landscape keeps the canvas filling the window and hides the rotate cover', async ({ page }, testInfo) => {
    if (testInfo.project.name !== LANDSCAPE) test.skip();
    test.setTimeout(90_000);
    // The device's rotate event can reach Phaser's scale manager before it has re-read its parent (it then sizes the canvas from the
    // old parent): replay that order by firing screen.orientation `change` from inside every window `resize`, capture phase.
    await page.addInitScript(() => {
      window.addEventListener('resize', () => {
        if (screen.orientation) screen.orientation.dispatchEvent(new Event('change'));
        else window.dispatchEvent(new Event('orientationchange'));
      }, true);
    });
    const coverContent = (): Promise<string> => page.evaluate(() => getComputedStyle(document.body, '::after').content);
    const canvasBox = async (): Promise<number[] | null> => {
      const box = await page.locator('#game-root canvas').boundingBox();
      return box ? [Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)] : null;
    };
    const expectFilled = async (width: number, height: number): Promise<void> => {
      await expect
        .poll(async () => {
          const box = await canvasBox();
          return box !== null && box[0] <= 3 && box[1] <= 3 && Math.abs(box[2] - width) <= 3 && Math.abs(box[3] - height) <= 3;
        }, { message: `the canvas fills ${width}x${height}`, timeout: 10_000 })
        .toBe(true);
      expect(await coverContent(), `rotate cover at ${width}x${height}`).toBe('none');
    };
    // Boot upright (the cover is up, so the profile is picked without a pointer hit test), then turn.
    await page.setViewportSize({ width: 412, height: 915 });
    await page.goto(e2eUrl(true));
    await page.locator('[data-testid="profile-a"]').dispatchEvent('click');
    await waitForScene(page, 'MysteryEggScene');
    expect(await coverContent(), 'rotate cover upright').not.toBe('none');
    for (const [width, height] of [[915, 412], [412, 915], [915, 412]]) {
      await page.setViewportSize({ width, height });
      if (width > height) await expectFilled(width, height);
      else expect(await coverContent(), 'rotate cover upright').not.toBe('none');
    }
  });

  test('[AC-33] @single-orientation held upright the rotate cover is shown over a landscape game', async ({ page }, testInfo) => {
    // fold-cover-portrait keeps its own portrait phone viewport.
    if (testInfo.project.name === LANDSCAPE) await page.setViewportSize({ width: 800, height: 1280 });
    else if (testInfo.project.name !== 'fold-cover-portrait') test.skip();
    await page.goto('./');
    const cover = await page.evaluate(() => {
      const s = getComputedStyle(document.body, '::after');
      return { content: s.content, position: s.position };
    });
    expect(cover.position).toBe('fixed');
    expect(cover.content).not.toBe('none');
    await page.setViewportSize({ width: 1280, height: 800 });
    expect(await page.evaluate(() => getComputedStyle(document.body, '::after').content)).toBe('none');
  });
});

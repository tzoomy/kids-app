// Picnic Train Pass 1, TDD step 1: the Number Garden game picker (AC-16), in both orientations.
// The building tap opens the Number Garden station trail built from WORLD_GAMES + content; all real taps.
import { test, expect, type Page } from '@playwright/test';
import { getActiveScenes, getStableBox, tapTestId, tapWorldBuilding, waitForScene, type PageRect } from './helpers/journey';
import { stationsForWorld } from './helpers/worldStations';

const MIN_TAP = 64;
// Registry order (WORLD_GAMES + content): Sorting Beds, Balloon Pop, Picnic Train, then Number Bridge.
const GARDEN_STATIONS = stationsForWorld('number-garden');
const CARD_IDS = GARDEN_STATIONS.map((g) => g.testId);

async function openPicker(page: Page): Promise<void> {
  await tapWorldBuilding(page, 'profile-a', 'number-garden');
  await page.locator('[data-testid="game-picker-sorting-beds"]').waitFor({ state: 'visible', timeout: 10_000 });
}

const overlaps = (a: PageRect, b: PageRect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test.describe('number garden game picker', () => {
  test('[AC-16] the Number Garden building opens a trail picker with registry cards (Sorting Beds, Balloon Pop, Picnic Train, Number Bridge) and a close button, inside the screen and RTL', async ({ page }) => {
    expect(CARD_IDS).toEqual([
      'game-picker-sorting-beds',
      'game-picker-balloon-pop',
      'game-picker-picnic-train',
      'game-picker-number-bridge',
    ]);
    await openPicker(page);
    const vp = page.viewportSize()!;
    const landscape = vp.width > vp.height;
    const boxes: Record<string, PageRect> = {};
    for (const id of [...CARD_IDS, 'game-picker-close']) {
      const box = await getStableBox(page, id);
      boxes[id] = box;
      expect(box.width, `${id} width`).toBeGreaterThanOrEqual(MIN_TAP);
      expect(box.height, `${id} height`).toBeGreaterThanOrEqual(MIN_TAP);
      expect(box.x, `${id} left`).toBeGreaterThanOrEqual(0);
      expect(box.y, `${id} top`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${id} right`).toBeLessThanOrEqual(vp.width + 0.5);
      expect(box.y + box.height, `${id} bottom`).toBeLessThanOrEqual(vp.height + 0.5);
    }
    const rtl = await page.locator('[data-testid="game-picker-sorting-beds"]').evaluate((el) => el.closest('[dir="rtl"]') !== null);
    expect(rtl).toBe(true);
    await expect(page.locator('[data-testid="station-trail"] .picker-card')).toHaveCount(CARD_IDS.length);
    // Registry order under RTL: first card is right in landscape / top in portrait; later cards go left / down.
    for (let i = 0; i < CARD_IDS.length - 1; i++) {
      const a = boxes[CARD_IDS[i]];
      const b = boxes[CARD_IDS[i + 1]];
      // A near-square screen wraps the trail into rows (#228): there the next card may start the row below instead.
      const nextRow = vp.width < vp.height * 1.3 && b.y >= a.y + a.height;
      if (landscape && !nextRow) expect(a.x, `${CARD_IDS[i]} should be to the right of ${CARD_IDS[i + 1]}`).toBeGreaterThan(b.x);
      else if (!landscape) expect(a.y, `${CARD_IDS[i]} should be above ${CARD_IDS[i + 1]}`).toBeLessThan(b.y);
    }
    const items = [...CARD_IDS, 'game-picker-close'];
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        expect(overlaps(boxes[items[i]], boxes[items[j]]), `${items[i]} overlaps ${items[j]}`).toBe(false);
      }
    }
    // The picker titles itself with the Number Garden name, not the Language House one.
    await expect(page.locator('.picker-title')).toHaveText('גן המספרים');
  });

  test('[AC-16] the close button returns to the map without starting a game', async ({ page }) => {
    await openPicker(page);
    await tapTestId(page, 'game-picker-close');
    await expect(page.locator('[data-testid="game-picker-sorting-beds"]')).toHaveCount(0);
    expect(await getActiveScenes(page)).toContain('MapScene');
    expect(await getActiveScenes(page)).not.toContain('SortingScene');
    expect(await getActiveScenes(page)).not.toContain('PicnicScene');
    expect(await getActiveScenes(page)).not.toContain('NumberBridgeScene');
  });

  test('[AC-16] the Sorting Beds card opens Sorting Beds', async ({ page }) => {
    await openPicker(page);
    await tapTestId(page, 'game-picker-sorting-beds');
    await waitForScene(page, 'SortingScene');
    expect(await getActiveScenes(page)).not.toContain('PicnicScene');
  });

  test('[AC-16] the Picnic Train card opens Picnic Train', async ({ page }) => {
    await openPicker(page);
    await tapTestId(page, 'game-picker-picnic-train');
    await waitForScene(page, 'PicnicScene');
    expect(await getActiveScenes(page)).not.toContain('SortingScene');
  });
});

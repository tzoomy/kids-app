// Mystery Egg (docs/specs/mystery-egg.md), Pass 1. Real taps only; the ?e2e=1 hooks only read state (getActiveScenes, getBuildingHit).
// The mission 1.1 board (the handmade Workshop L1 scene) and its journeys were deleted with the data-driven Workshop levels; Workshop
// L1 is now a level config played by the generic level scene (tests/e2e/workshop-l2-l4.spec.ts AC-10 covers its journey).
import { test, expect } from '@playwright/test';
import { enterMapByTap, getActiveScenes, getBuildingHit } from './helpers/journey';

const LANDSCAPE = 'landscape-1280x800';
// The island home button is 64 CSS px, the owner minimum tap target (shell.css .shell-pill).
const MIN_TAP_PX = 64;
const WORLD_IDS = ['language-house', 'number-garden', 'nature-lab', 'science-world', 'art-studio', 'leisure-corner'];

function skipIfNotLandscape(testInfo: { project: { name: string } }): void {
  if (testInfo.project.name !== LANDSCAPE) test.skip();
}

type Rect = { x: number; y: number; width: number; height: number };

test.describe('mystery-egg', () => {
  test('[AC-16] @single-orientation the games room way home is the round house art in the top bar (no egg button): a real tap target, clear of every world building, and the map still works', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await enterMapByTap(page, 'profile-a');
    await expect(page.locator('.shell-egg-btn')).toHaveCount(0);
    const egg = await page.locator('[data-testid="mystery-egg-btn"]').boundingBox();
    expect(egg).not.toBeNull();
    const e = egg as Rect;
    expect(e.width).toBeGreaterThanOrEqual(MIN_TAP_PX);
    expect(e.height).toBeGreaterThanOrEqual(MIN_TAP_PX);
    for (const id of WORLD_IDS) {
      const b = await getBuildingHit(page, id);
      expect(b, id).not.toBeNull();
      const r = b as Rect;
      const overlap = e.x < r.x + r.width && e.x + e.width > r.x && e.y < r.y + r.height && e.y + e.height > r.y;
      expect(overlap, `egg button overlaps ${id}`).toBe(false);
    }
    expect(await getActiveScenes(page)).toContain('MapScene');
  });
});

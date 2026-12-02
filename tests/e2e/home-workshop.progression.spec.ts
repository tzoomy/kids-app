// PR-H1 (docs/specs/home-workshop.md AC-15, AC-16): the Workshop world resumes at the next available level per profile.
// Real taps and real pointer drags only; hooks read state (getMysteryEggInfo, getActiveScenes).
import { test, expect, type Page } from '@playwright/test';
import { PREVIEW_LEVELS } from '../../src/game/previewRoute';
import { availableWorkshopLevels, nextAvailableLevel, workshopLevelScenes } from '../../src/games/mysteryEgg/workshopLevels';
import { enterHomeByTap, getActiveScenes, waitForScene, type PageRect } from './helpers/journey';

const LANDSCAPE = 'landscape-1280x800';

// The level the Workshop resumes at after a win of level 1, and its scene: from the same registry production uses (L1 plus the
// progression levels, WORKSHOP_PACK_SCENES: L2-L4 since docs/specs/workshop-l2-l4.md), so a level pack moves these with it. Never a
// hardcoded number. L20 is a preview-only level (?level=20): never a resume level until levels 5-19 exist.
// The full chain L1 -> L2 -> L3 -> L4 by taps (with a reload after each win) is tests/e2e/workshop-l2-l4.spec.ts AC-10.
const NEXT_LEVEL = nextAvailableLevel(1, availableWorkshopLevels());
const NEXT_SCENE = workshopLevelScenes()[NEXT_LEVEL];

function skipIfNotLandscape(testInfo: { project: { name: string } }): void {
  if (testInfo.project.name !== LANDSCAPE) test.skip();
}

interface Info {
  scene: string;
  ready: boolean;
  phase: string;
  slotFilled: boolean;
  rects: Record<string, PageRect | undefined>;
  map?: { workshopLevel: number };
}

async function info(page: Page): Promise<Info | null> {
  return page.evaluate(() => {
    const hooks = (window as unknown as { __testHooks__?: { getMysteryEggInfo?: () => unknown } }).__testHooks__;
    return (hooks?.getMysteryEggInfo?.() ?? null) as never;
  });
}

async function waitInfo(page: Page, ok: (i: Info) => boolean, message: string, timeout = 40_000): Promise<Info> {
  const deadline = Date.now() + timeout;
  let last: Info | null = null;
  for (;;) {
    last = await info(page);
    if (last && ok(last)) return last;
    if (Date.now() > deadline) throw new Error(`${message}; last info: ${JSON.stringify(last)}`);
    await page.waitForTimeout(100);
  }
}

const centre = (r: PageRect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

async function tap(page: Page, target: string): Promise<void> {
  const i = await waitInfo(page, (x) => Boolean(x.rects[target]), `target ${target} never appeared`);
  const c = centre(i.rects[target] as PageRect);
  await page.mouse.click(c.x, c.y);
}

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

/** On the workshop hub: skips intro/entry slides, taps the Workshop world once and waits for `scene`. */
async function openWorkshopByTap(page: Page, scene: string): Promise<Info> {
  const deadline = Date.now() + 60_000;
  let tapped = false;
  for (;;) {
    const i = await info(page);
    if (i?.scene === scene && i.ready) return i;
    if (i?.scene === 'MysteryEggScene' && i.rects.skipBtn && (i.phase === 'intro' || i.phase === 'entry')) await tap(page, 'skipBtn');
    else if (i?.scene === 'MysteryEggScene' && i.ready && i.phase === 'map' && !tapped && i.rects['world-workshop']) {
      tapped = true;
      await tap(page, 'world-workshop');
    }
    if (Date.now() > deadline) throw new Error(`${scene} never opened; last info: ${JSON.stringify(i)}`);
    await page.waitForTimeout(100);
  }
}

async function hubReady(page: Page): Promise<Info> {
  // The first-visit intro (if any) is skipped; the interactive hub is phase `map`.
  const deadline = Date.now() + 40_000;
  for (;;) {
    const i = await info(page);
    if (i?.scene === 'MysteryEggScene' && i.ready && i.phase === 'map') return i;
    if (i?.scene === 'MysteryEggScene' && i.ready && i.phase === 'intro' && i.rects.skipBtn) await tap(page, 'skipBtn');
    if (Date.now() > deadline) throw new Error(`the hub never became interactive; last info: ${JSON.stringify(i)}`);
    await page.waitForTimeout(100);
  }
}

test.describe('home-workshop progression', () => {
  test('[AC-15] [AC-16] @single-orientation finish L1 -> Continue -> hub -> the Workshop opens the next registered level; same after a reload; the ?level=<next> preview opens it and leaves every stored resume point as it was', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.skip(NEXT_LEVEL === 1, 'no level beyond L1 is registered');
    test.setTimeout(180_000);
    await enterHomeByTap(page, 'profile-a');
    const first = await hubReady(page);
    expect(first.map?.workshopLevel).toBe(1);

    // Workshop level 1 by real taps.
    await openWorkshopByTap(page, 'MysteryEggBuildScene');
    await tap(page, 'goBtn');
    const build = await waitInfo(page, (i) => i.phase === 'build', 'build phase never started');
    await drag(page, centre(build.rects.partRamp as PageRect), centre(build.rects.slot as PageRect));
    await waitInfo(page, (i) => i.slotFilled, 'the ramp did not snap into the slot');
    await tap(page, 'playBtn');
    await waitInfo(page, (i) => i.phase === 'success' && Boolean(i.rects.continueBtn), 'the ball never rang the bell', 45_000);
    await tap(page, 'continueBtn');
    await waitForScene(page, 'MysteryEggScene');

    // Back at the hub: the resume point is the next level; the Workshop opens it.
    const after = await hubReady(page);
    expect(after.map?.workshopLevel).toBe(NEXT_LEVEL);
    await openWorkshopByTap(page, NEXT_SCENE);
    expect(await getActiveScenes(page)).not.toContain('MysteryEggBuildScene');

    // Reload, pick the profile: still the next level.
    await enterHomeByTap(page, 'profile-a');
    const reloaded = await hubReady(page);
    expect(reloaded.map?.workshopLevel).toBe(NEXT_LEVEL);
    await openWorkshopByTap(page, NEXT_SCENE);

    // The preview routes (the next level, and L20, which is preview-only) open their scene (with the age-5 profile, not necessarily
    // this one) and leave every profile's stored resume point as it was. That a WIN of a non-resume level never moves it is AC-16's unit
    // half (winning L20 by taps is out of e2e reach).
    const resumePoints = () =>
      page.evaluate(() =>
        Object.fromEntries(
          Object.keys(window.localStorage)
            .filter((k) => k.startsWith('kids-app-mystery-egg:'))
            .map((k) => [k, JSON.parse(window.localStorage.getItem(k) ?? '{}').workshopLevel ?? null]),
        ),
      );
    const beforePreview = await resumePoints();
    expect(Object.values(beforePreview)).toContain(NEXT_LEVEL);
    await page.goto(`./?level=${NEXT_LEVEL}&e2e=1`);
    await waitForScene(page, NEXT_SCENE);
    await page.waitForTimeout(1500);
    expect(await resumePoints()).toEqual(beforePreview);
    // The preview-only levels (routable, not in the progression: L20 today) never become a resume level by opening them.
    const previewOnly = Object.keys(PREVIEW_LEVELS).map(Number).filter((n) => !availableWorkshopLevels().includes(n));
    expect(previewOnly.length).toBeGreaterThan(0);
    for (const n of previewOnly) {
      await page.goto(`./?level=${String(n)}&e2e=1`);
      await waitForScene(page, PREVIEW_LEVELS[n]);
      await page.waitForTimeout(1500);
      expect(await resumePoints()).toEqual(beforePreview);
    }
  });
});

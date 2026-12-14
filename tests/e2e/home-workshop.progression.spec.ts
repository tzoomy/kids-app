// PR-H1 (docs/specs/home-workshop.md AC-15, AC-16): the Workshop world resumes at the next available level per profile.
// Real taps and real pointer drags only; hooks read state (getMysteryEggInfo, getActiveScenes).
import { readdirSync, readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { enterHomeByTap, getActiveScenes, waitForScene, type PageRect } from './helpers/journey';

const LANDSCAPE = 'landscape-1280x800';

// The level the Workshop resumes at after a win of level 1, and its scene: read from the same level configs production uses
// (src/content/workshop-levels/l<NN>.json, one generic scene `WorkshopL<n>Scene` each), so adding a level config moves these with it.
// Never a hardcoded number. (The e2e runner cannot evaluate Vite's import.meta.glob, so the files are read from disk here.)
// The full chain L1 -> L2 -> L3 -> L4 -> the end screen by taps (with a reload after each win) is tests/e2e/workshop-l2-l4.spec.ts AC-10.
const LEVELS_DIR = new URL('../../src/content/workshop-levels/', import.meta.url);
const LEVEL_IDS = readdirSync(LEVELS_DIR)
  .filter((f) => /^l\d+\.json$/.test(f))
  .map((f) => (JSON.parse(readFileSync(new URL(f, LEVELS_DIR), 'utf8')) as { id: number }).id)
  .sort((a, b) => a - b);
const NEXT_LEVEL = LEVEL_IDS.find((n) => n > 1) ?? 1;
const NEXT_SCENE = `WorkshopL${String(NEXT_LEVEL)}Scene`;

function skipIfNotLandscape(testInfo: { project: { name: string } }): void {
  if (testInfo.project.name !== LANDSCAPE) test.skip();
}

interface Info {
  scene: string;
  ready: boolean;
  phase: string;
  parts?: Array<{ id: string; socketId: string | null }>;
  rects: Record<string, PageRect | undefined>;
  map?: { workshopLevel: number; picker?: { levels: number[]; resume: number | null; page: number; pages: number } };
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

/**
 * On the workshop hub: skips intro/entry slides, taps the Workshop world once and waits for `scene`. From the first win on the Workshop
 * opens the level picker (AC-25): the helper taps the wanted level's card (a level of the first page here). `atPicker` returns at the picker.
 */
async function openWorkshopByTap(page: Page, scene: string, opts: { atPicker?: boolean } = {}): Promise<Info> {
  const deadline = Date.now() + 60_000;
  const wanted = /^WorkshopL(\d+)Scene$/.exec(scene);
  let tapped = false;
  let picked = false;
  for (;;) {
    const i = await info(page);
    if (i?.scene === scene && i.ready) return i;
    if (i?.scene === 'MysteryEggScene' && i.rects.skipBtn && (i.phase === 'intro' || i.phase === 'entry')) await tap(page, 'skipBtn');
    else if (i?.scene === 'MysteryEggScene' && i.phase === 'picker' && i.rects.pickerHome) {
      if (opts.atPicker) return i;
      if (wanted && !picked && i.rects[`pickerLevel-${wanted[1]}`]) {
        picked = true;
        await tap(page, `pickerLevel-${wanted[1]}`);
      }
    } else if (i?.scene === 'MysteryEggScene' && i.ready && i.phase === 'map' && !tapped && i.rects['world-workshop']) {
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

/** L1 by real taps from the hub (a fresh profile opens L1 directly, no picker): its ramp into S1, Play, win, Continue -> the hub. */
async function winLevel1(page: Page): Promise<void> {
  const build = await openWorkshopByTap(page, 'WorkshopL1Scene');
  await waitInfo(page, (i) => i.phase === 'build' && Boolean(i.rects['part-ramp1']) && Boolean(i.rects['socket-S1']), 'the L1 board never showed');
  await drag(page, centre(build.rects['part-ramp1'] as PageRect), centre(build.rects['socket-S1'] as PageRect));
  await waitInfo(page, (i) => i.parts?.find((p) => p.id === 'ramp1')?.socketId === 'S1', 'the ramp did not land in S1');
  await tap(page, 'playBtn');
  await waitInfo(page, (i) => i.phase === 'success' && Boolean(i.rects.continueBtn), 'the level was never won', 45_000);
  await tap(page, 'continueBtn');
  await waitForScene(page, 'MysteryEggScene');
}

test.describe('home-workshop progression', () => {
  test('[AC-25] [AC-26] [AC-27] @single-orientation after the first win the Workshop tap opens the picker (L1 and the next level), its home disc and system Back close it, a card replays L1 and the resume level stays', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.skip(NEXT_LEVEL === 1, 'no level beyond L1 is registered');
    test.setTimeout(240_000);
    await enterHomeByTap(page, 'profile-a');
    expect((await hubReady(page)).map?.workshopLevel).toBe(1);
    await winLevel1(page);
    expect((await hubReady(page)).map?.workshopLevel).toBe(NEXT_LEVEL);

    // The Workshop tap opens the picker: levels 1..resume on one page, the resume level is the next card, no arrows, parent button hidden.
    const open = await openWorkshopByTap(page, NEXT_SCENE, { atPicker: true });
    expect(open.phase).toBe('picker');
    expect(open.map?.picker).toEqual({ levels: [1, NEXT_LEVEL], resume: NEXT_LEVEL, page: 1, pages: 1 });
    expect(open.rects['pickerLevel-1'] && open.rects[`pickerLevel-${String(NEXT_LEVEL)}`] && open.rects.pickerHome).toBeTruthy();
    expect([open.rects.pickerPrev, open.rects.pickerNext]).toEqual([undefined, undefined]);
    await expect(page.getByTestId('home-chrome')).toBeHidden();

    // The home disc closes it: the map again (the parent button back, the world taps live), and the picker is gone from the hook.
    await tap(page, 'pickerHome');
    const closed = await waitInfo(page, (i) => i.phase === 'map', 'the home disc did not close the picker');
    expect(closed.map?.picker).toBeUndefined();
    expect(closed.rects['pickerLevel-1']).toBeUndefined();
    await expect(page.getByTestId('home-chrome')).toBeVisible();

    // System Back closes it too (and stays on the map, never the profile select).
    await openWorkshopByTap(page, NEXT_SCENE, { atPicker: true });
    await page.goBack();
    await waitInfo(page, (i) => i.phase === 'map' && i.map?.picker === undefined, 'system Back did not close the picker');
    expect(await getActiveScenes(page)).toContain('MysteryEggScene');
    await expect(page.locator('[data-testid="profile-a"]')).toBeHidden();

    // A card replays L1: it opens as from the hub, its win never moves the resume level, and Continue is the normal flow (the hub).
    await openWorkshopByTap(page, 'WorkshopL1Scene');
    await waitInfo(page, (i) => i.phase === 'build' && Boolean(i.rects['part-ramp1']) && Boolean(i.rects['socket-S1']), 'the replayed L1 board never showed');
    const board = await info(page);
    await drag(page, centre(board?.rects['part-ramp1'] as PageRect), centre(board?.rects['socket-S1'] as PageRect));
    await waitInfo(page, (i) => i.parts?.find((p) => p.id === 'ramp1')?.socketId === 'S1', 'the ramp did not land in S1');
    await tap(page, 'playBtn');
    await waitInfo(page, (i) => i.phase === 'success' && Boolean(i.rects.continueBtn), 'the replay was never won', 45_000);
    await tap(page, 'continueBtn');
    await waitForScene(page, 'MysteryEggScene');
    expect((await hubReady(page)).map?.workshopLevel, 'a replay never moves the resume level').toBe(NEXT_LEVEL);
  });

  test('[AC-15] [AC-16] @single-orientation finish L1 -> Continue -> hub -> the Workshop opens the next registered level; same after a reload; the ?level=<next> preview opens it and leaves every stored resume point as it was', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.skip(NEXT_LEVEL === 1, 'no level beyond L1 is registered');
    test.setTimeout(180_000);
    await enterHomeByTap(page, 'profile-a');
    const first = await hubReady(page);
    expect(first.map?.workshopLevel).toBe(1);

    // Workshop level 1 by real taps.
    const build = await openWorkshopByTap(page, 'WorkshopL1Scene');
    await waitInfo(page, (i) => i.phase === 'build' && Boolean(i.rects['part-ramp1']) && Boolean(i.rects['socket-S1']), 'the L1 board never showed');
    await drag(page, centre(build.rects['part-ramp1'] as PageRect), centre(build.rects['socket-S1'] as PageRect));
    await waitInfo(page, (i) => i.parts?.find((p) => p.id === 'ramp1')?.socketId === 'S1', 'the ramp did not land in S1');
    await tap(page, 'playBtn');
    await waitInfo(page, (i) => i.phase === 'success' && Boolean(i.rects.continueBtn), 'the level was never won', 45_000);
    await tap(page, 'continueBtn');
    await waitForScene(page, 'MysteryEggScene');

    // Back at the hub: the resume point is the next level; the Workshop opens it.
    const after = await hubReady(page);
    expect(after.map?.workshopLevel).toBe(NEXT_LEVEL);
    await openWorkshopByTap(page, NEXT_SCENE);
    expect(await getActiveScenes(page)).not.toContain('WorkshopL1Scene');

    // Reload, pick the profile: still the next level.
    await enterHomeByTap(page, 'profile-a');
    const reloaded = await hubReady(page);
    expect(reloaded.map?.workshopLevel).toBe(NEXT_LEVEL);
    await openWorkshopByTap(page, NEXT_SCENE);

    // The preview route of the next level opens its scene (with the age-5 profile, not necessarily this one) and leaves every
    // profile's stored resume point as it was. That a WIN of a non-resume level never moves it is AC-16's unit half.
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
  });
});

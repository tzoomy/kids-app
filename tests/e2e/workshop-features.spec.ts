// Workshop features (docs/specs/workshop-features.md): the parent switches (snap magnet, game speed), the hash launches, the in-level
// HUD and the part names. Real taps and real pointer drags only; the ?e2e=1 hooks only READ state (getMysteryEggInfo, getActiveScenes).
// The persisted settings are SEEDED in localStorage before load (state seeding), and the parent journey runs WITHOUT ?e2e=1 (the real
// parent gate). Landscape first: @single-orientation tests run in the landscape project.
// The tests that ran on the handmade L1 board and on the L20 preview level were deleted with those levels (data-driven Workshop
// levels); the level tests here run on L2, a level config played by the generic level scene.
import { test, expect, type Page } from '@playwright/test';
import type { WorkshopLevelInfo } from '../../src/games/mysteryEgg/types';
import { STORAGE_KEY } from '../../src/core/storage/schema';
import { enterHomeByTap, getSpokenLines, enterMapByTap } from './helpers/journey';
import { openParentSettingsThroughGate } from './helpers/parentGate';

const LANDSCAPE = 'landscape-1280x800';

function landscapeOnly(testInfo: { project: { name: string } }): void {
  if (testInfo.project.name !== LANDSCAPE) test.skip();
}

type Rect = { x: number; y: number; width: number; height: number };
type Pt = { x: number; y: number };
const centre = (r: Rect): Pt => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

async function infoOf<T>(page: Page): Promise<T | null> {
  return page.evaluate(() => {
    const hooks = (window as unknown as { __testHooks__?: { getMysteryEggInfo: () => unknown } }).__testHooks__;
    return (hooks?.getMysteryEggInfo() ?? null) as never;
  });
}
async function waitFor<T>(page: Page, check: (i: T) => boolean, message: string, timeout = 40_000): Promise<T> {
  const deadline = Date.now() + timeout;
  let last: T | null = null;
  for (;;) {
    last = await infoOf<T>(page);
    if (last && check(last)) return last;
    if (Date.now() > deadline) throw new Error(`${message}; last: ${JSON.stringify(last && { ...(last as object), rects: undefined, sockets: undefined })}`);
    await page.waitForTimeout(100);
  }
}

async function drag(page: Page, from: Pt, to: Pt): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

// ------------------------------------------------------------------ L2 helpers (the level config's ramp1 and its hint socket S1)
const l2 = (page: Page, check: (i: WorkshopLevelInfo) => boolean, message: string, timeout?: number): Promise<WorkshopLevelInfo> =>
  waitFor<WorkshopLevelInfo>(page, (i) => i.scene === 'WorkshopL2Scene' && check(i), message, timeout);
async function openL2(page: Page): Promise<WorkshopLevelInfo> {
  await page.goto('./?level=2&e2e=1');
  await page.waitForFunction(() => (window as unknown as { __testHooks__?: { getActiveScenes?: () => string[] } }).__testHooks__?.getActiveScenes?.().includes('WorkshopL2Scene') === true, undefined, { timeout: 30_000 });
  return l2(page, (i) => i.ready && Boolean(i.rects.playBtn) && Boolean(i.rects['part-ramp1']), 'L2 never became ready');
}

test.describe('workshop-features: parent area', () => {
  const stored = (page: Page): Promise<{ snapMagnet?: boolean; gameSpeed?: string }> =>
    page.evaluate((key) => (JSON.parse(window.localStorage.getItem(key) ?? '{}') as { settings?: { snapMagnet?: boolean; gameSpeed?: string } }).settings ?? {}, STORAGE_KEY);

  test('[AC-02] [AC-05] @single-orientation the real parent gate (tap, then the multiplication answer): the magnet is on and the speed is normal by default; turning the magnet off and choosing fast persists across a reload', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(90_000);
    await page.goto('./');
    await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
    await openParentSettingsThroughGate(page);
    const magnet = page.locator('[data-testid="parent-snap-magnet"]');
    await expect(magnet).toBeVisible();
    await expect(magnet).toBeChecked();
    await expect(page.locator('[data-testid="parent-game-speed-normal"]')).toBeChecked();
    for (const id of ['slow', 'normal', 'fast']) {
      const box = await page.locator(`[data-testid="parent-game-speed-${id}"]`).locator('xpath=ancestor::label').boundingBox();
      expect(Math.min(box!.width, box!.height), `${id} option is at least 48 px`).toBeGreaterThanOrEqual(48);
    }
    await magnet.uncheck();
    await page.locator('[data-testid="parent-game-speed-fast"]').locator('xpath=ancestor::label').click();
    await expect(page.locator('[data-testid="parent-game-speed-fast"]')).toBeChecked();
    await page.locator('[data-testid="parent-save-btn"]').click();
    await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
    expect(await stored(page)).toMatchObject({ snapMagnet: false, gameSpeed: 'fast' });

    await page.reload();
    await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
    expect(await stored(page)).toMatchObject({ snapMagnet: false, gameSpeed: 'fast' });
    await openParentSettingsThroughGate(page);
    await expect(page.locator('[data-testid="parent-snap-magnet"]')).not.toBeChecked();
    await expect(page.locator('[data-testid="parent-game-speed-fast"]')).toBeChecked();
  });
});

const activeScenes = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { __testHooks__?: { getActiveScenes?: () => string[] } }).__testHooks__?.getActiveScenes?.() ?? []);

test.describe('workshop-features: hash launches keep the right scene and profile', () => {
  test.setTimeout(120_000);

  test('[AC-16] @single-orientation a hash launch while the first boot is still preloading ends on L2, never on the map', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    await page.goto('./?e2e=1');
    await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
    // The profile tap creates the game; the launch arrives while its first scene (PreloadScene) has not finished booting. A real tap,
    // then the hash change in the very next call (no waiting for any scene).
    await page.locator('[data-testid="profile-a"]').click();
    await page.evaluate(() => window.location.assign('#/workshop/2'));
    await page.waitForFunction(() => (window as unknown as { __testHooks__?: { getActiveScenes?: () => string[] } }).__testHooks__?.getActiveScenes?.().includes('WorkshopL2Scene') === true, undefined, { timeout: 30_000 });
    // No fixed wait: the launched level is ready, and the preload's gate settled without leaving art behind (a launch must neither let
    // the preload start the map later nor cut the art load short: the whole art manifest ends up loaded).
    await l2(page, (i) => i.ready, 'L2 never became ready');
    const preload = async (): Promise<{ gate: string; queued: number; missing: number } | null | undefined> =>
      page.evaluate(() => (window as unknown as { __testHooks__?: { getPreloadInfo?: () => { gate: string; queued: number; missing: number } | null } }).__testHooks__?.getPreloadInfo?.());
    await expect.poll(async () => (await preload())?.gate, { timeout: 30_000 }).toBe('started');
    const info = await preload();
    expect(info?.queued, 'the preload queued the art manifest').toBeGreaterThan(0);
    expect(info?.missing, `art left unloaded by the launch: ${JSON.stringify(info)}`).toBe(0);
    const scenes = await activeScenes(page);
    expect(scenes).toContain('WorkshopL2Scene');
    expect(scenes).not.toContain('MapScene');
    expect(scenes).not.toContain('PreloadScene');
    await expect(page.locator('.shell-map-pin')).toHaveCount(0);
  });

  test('[AC-17] @single-orientation a hash launch from the map with profile-b selected keeps profile-b', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    await enterMapByTap(page, 'profile-b');
    await expect(page.locator('.shell-map-pin').first()).toBeVisible();
    await page.evaluate(() => window.location.assign('#/workshop/2'));
    await page.waitForFunction(() => (window as unknown as { __testHooks__?: { getActiveScenes?: () => string[] } }).__testHooks__?.getActiveScenes?.().includes('WorkshopL2Scene') === true, undefined, { timeout: 30_000 });
    const i = await l2(page, (x) => x.ready, 'L2 never became ready after the hash launch');
    expect(i.profileId).toBe('b');
    expect(await activeScenes(page)).not.toContain('MapScene');
  });
});

// ------------------------------------------------------------------ in-level HUD size (AC-20; lead decision 2026-12-02)
const activeScenesNow = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { __testHooks__: { getActiveScenes: () => string[] } }).__testHooks__.getActiveScenes());

/** The home button: its hit (rects.backBtn) matches the drawn disc (drawnRects.backBtn, 56-60 CSS px), both on one centre, and stays on screen. */
function onScreenSize(r: Rect, vp: { width: number; height: number }): { w: number; h: number } {
  const x0 = Math.max(0, r.x);
  const y0 = Math.max(0, r.y);
  const x1 = Math.min(vp.width, r.x + r.width);
  const y1 = Math.min(vp.height, r.y + r.height);
  return { w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
}

function expectHitOnScreen(hit: Rect | undefined, vp: { width: number; height: number }, where: string): void {
  expect(hit, `${where}: missing hit`).toBeTruthy();
  const on = onScreenSize(hit!, vp);
  expect(Math.min(hit!.width, hit!.height), `${where} hit`).toBeGreaterThanOrEqual(48);
  expect(Math.min(on.w, on.h), `${where} on-screen hit ${JSON.stringify(hit)} in ${JSON.stringify(vp)}`).toBeGreaterThanOrEqual(48);
}

function expectHudHome(hit: Rect | undefined, drawn: Rect | undefined, where: string, vp?: { width: number; height: number }): void {
  expect(hit, `${where}: rects.backBtn`).toBeTruthy();
  expect(drawn, `${where}: drawnRects.backBtn`).toBeTruthy();
  expect(Math.min(hit!.width, hit!.height), `${where} hit`).toBeGreaterThanOrEqual(48);
  for (const side of [drawn!.width, drawn!.height]) {
    expect(side, `${where} drawn`).toBeGreaterThanOrEqual(56);
    expect(side, `${where} drawn`).toBeLessThanOrEqual(60);
  }
  // The hit matches the drawn disc (no oversized invisible ring).
  expect(Math.abs(hit!.width - drawn!.width), `${where} hit width vs disc`).toBeLessThanOrEqual(4);
  expect(Math.abs(hit!.height - drawn!.height), `${where} hit height vs disc`).toBeLessThanOrEqual(4);
  expect(Math.abs(centre(hit!).x - centre(drawn!).x)).toBeLessThan(1);
  expect(Math.abs(centre(hit!).y - centre(drawn!).y)).toBeLessThan(1);
  if (vp) expectHitOnScreen(hit, vp, `${where} home`);
}

/** A real tap on the home disc (its centre): the hit now matches the disc, so the old "corner off the disc" press is gone. */
async function tapHomeDisc(page: Page, hit: Rect): Promise<void> {
  await page.mouse.click(hit.x + hit.width / 2, hit.y + hit.height / 2);
}

test.describe('workshop-features: in-level HUD size', () => {
  test('[AC-20] L2: the home button draws a 56-60 CSS px disc whose hit matches the disc, and a tap on the disc leaves the level', async ({ page }) => {
    const i = await openL2(page);
    expectHudHome(i.rects.backBtn as Rect | undefined, i.drawnRects?.backBtn as Rect | undefined, 'L2');
    await tapHomeDisc(page, i.rects.backBtn as Rect);
    await expect.poll(() => activeScenesNow(page), { timeout: 15_000 }).toContain('MysteryEggScene');
  });
});

// ------------------------------------------------------------------ part names on pickup (AC-21)
test.describe('workshop-features: part names on pickup', () => {
  test('[AC-21] @single-orientation L2: picking the ramp up says its name in French, once; a quick second pickup says nothing', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    const spokenIds = async (): Promise<string[]> =>
      page.evaluate(() => (window as unknown as { __testHooks__: { getSpokenLines: () => { lineId: string }[] } }).__testHooks__.getSpokenLines().map((l) => l.lineId));
    const i = await openL2(page);
    const s1 = i.sockets.find((s) => s.id === 'S1')!;
    await drag(page, centre(i.rects['part-ramp1'] as Rect), centre(s1.rect));
    await expect.poll(spokenIds, { timeout: 10_000 }).toContain('vo-fr-part-ramp');
    // Lift it again at once (within the debounce): no second name.
    const placed = await l2(page, (x) => x.parts.find((p) => p.id === 'ramp1')?.socketId === 'S1', 'the ramp never landed in S1');
    await drag(page, centre(placed.rects['part-ramp1'] as Rect), { x: centre(s1.rect).x, y: centre(s1.rect).y + 120 });
    await page.waitForTimeout(800);
    expect((await spokenIds()).filter((id) => /^vo-(en|fr|he)-part-/.test(id))).toEqual(['vo-fr-part-ramp']);
  });
});

// ------------------------------------------------------------------ in-level control hits fully on screen (AC-20) and part-name drop on Play (AC-21)
function expectControlsOnScreen(i: WorkshopLevelInfo, vp: { width: number; height: number }, where: string): void {
  expectHitOnScreen(i.rects.backBtn as Rect | undefined, vp, `${where} home`);
  expectHitOnScreen(i.rects.playBtn as Rect | undefined, vp, `${where} Play`);
  expectHitOnScreen(i.rects.robot as Rect | undefined, vp, `${where} Bip`);
  expectHudHome(i.rects.backBtn as Rect | undefined, i.drawnRects?.backBtn as Rect | undefined, where, vp);
}

for (const vp of [
  { width: 1280, height: 800 },
  { width: 1334, height: 800 },
  { width: 1280, height: 853 },
]) {
  test.describe(`workshop-features: in-level control hits at ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test(`[AC-20] @single-orientation L2 Play, Bip and home have a >= 48 CSS px hit fully on screen at ${vp.width}x${vp.height}`, async ({ page }, testInfo) => {
      landscapeOnly(testInfo);
      test.setTimeout(90_000);
      const i = await openL2(page);
      expectControlsOnScreen(i, vp, `L2 ${vp.width}x${vp.height}`);
    });
  });
}

test.describe('workshop-features: part-name queue dropped on Play', () => {
  test('[AC-21] @single-orientation L4 fr: tap Bip, drag the plank while the hint is playing, tap Play, and no part-name plays after Play', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(120_000);
    await enterHomeByTap(page, 'profile-a');
    await page.evaluate(() => {
      const hooks = (window as unknown as { __testHooks__: { seedMysteryEggProgress: (s: { v: 2; workshopLevel: number }) => void; seedLanguageSetting: (lang: 'en' | 'fr' | 'both') => void } }).__testHooks__;
      hooks.seedLanguageSetting('fr');
      hooks.seedMysteryEggProgress({ v: 2, workshopLevel: 4 });
    });
    await enterHomeByTap(page, 'profile-a');
    const deadline = Date.now() + 60_000;
    let tapped = false;
    type PackInfo = { scene?: string; ready?: boolean; phase?: string; rects: Record<string, Rect | undefined> };
    for (;;) {
      const i = await infoOf<PackInfo>(page);
      if (i?.scene === 'WorkshopL4Scene' && i.ready && i.phase === 'build' && Boolean(i.rects['part-plank']) && Boolean(i.rects.playBtn) && Boolean(i.rects.robot)) break;
      if (i?.scene === 'MysteryEggScene' && i.rects.skipBtn && (i.phase === 'intro' || i.phase === 'entry')) {
        await page.mouse.click(centre(i.rects.skipBtn as Rect).x, centre(i.rects.skipBtn as Rect).y);
      } else if (i?.scene === 'MysteryEggScene' && i.ready && i.phase === 'map' && !tapped && i.rects['world-workshop']) {
        tapped = true;
        await page.mouse.click(centre(i.rects['world-workshop'] as Rect).x, centre(i.rects['world-workshop'] as Rect).y);
      } else if (i?.scene === 'MysteryEggScene' && i.phase === 'picker' && i.rects['pickerLevel-4']) {
        // Resume level 4: the Workshop opens the level picker (home-workshop AC-25); the L4 card opens the level.
        await page.mouse.click(centre(i.rects['pickerLevel-4'] as Rect).x, centre(i.rects['pickerLevel-4'] as Rect).y);
      }
      if (Date.now() > deadline) throw new Error(`L4 never opened; last info: ${JSON.stringify(i)}`);
      await page.waitForTimeout(100);
    }
    const ready = (await infoOf<PackInfo>(page))!;
    await page.mouse.click(centre(ready.rects.robot as Rect).x, centre(ready.rects.robot as Rect).y);
    // Bip's first L4 help line is ~2.5s at the in-game rate 1.2 (~2.1s). Wait until it has started, then drag and tap Play at
    // once so the part-name is still queued. The old fixed 350ms + 200ms + "Play within 1.2s" window often overran the
    // hint on CI, so the name started before Play and the assertion failed as a flake.
    const isPartName = (l: { lineId: string }) => /^vo-(en|fr|he)-part-/.test(l.lineId);
    await expect.poll(async () => (await getSpokenLines(page)).some((l) => l.lineId === 'vo-fr-ws-l04-hint')).toBe(true);
    const now = (await infoOf<PackInfo>(page))!;
    const plank = now.rects['part-plank'] as Rect;
    const p1 = now.rects['socket-P1'] as Rect | undefined;
    const dest = p1 ? centre(p1) : { x: centre(plank).x + 80, y: centre(plank).y - 200 };
    await drag(page, centre(plank), dest);
    const beforePlay = await getSpokenLines(page);
    expect(beforePlay.filter(isPartName), `the part-name started before Play (hint already ended): ${JSON.stringify(beforePlay)}`).toEqual([]);
    const playAt = await page.evaluate(() => Date.now());
    await page.mouse.click(centre((await infoOf<PackInfo>(page))!.rects.playBtn as Rect).x, centre((await infoOf<PackInfo>(page))!.rects.playBtn as Rect).y);
    await page.waitForTimeout(1500);
    const after = await getSpokenLines(page, beforePlay.length);
    expect(after.filter((l) => isPartName(l) && l.at >= playAt), `part-name after Play: ${JSON.stringify(after)}`).toEqual([]);
  });
});

// ------------------------------------------------------------------ free rotation (docs/specs/workshop-engine.md AC-31; shipped on L14-L17, L21-L24 since PR #237)
test.describe('workshop-features: free rotation handle', () => {
  test('(workshop-engine AC-31) @single-orientation L14 (free, no magnet, spring arrives at 12): placed as S1 the spring shows the rotate handle; a tap on its centre turns it 15 degrees clockwise and the Placement carries it', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(120_000);
    await enterMapByTap(page, 'profile-a');
    // L14 ships a rotatable spring (PR #237), so no seed is needed for the rotate handle.
    await page.evaluate(() => window.location.assign('#/workshop/14'));
    await page.waitForFunction(() => (window as unknown as { __testHooks__?: { getActiveScenes?: () => string[] } }).__testHooks__?.getActiveScenes?.().includes('WorkshopL14Scene') === true, undefined, { timeout: 30_000 });
    const l14 = (check: (x: WorkshopLevelInfo) => boolean, message: string): Promise<WorkshopLevelInfo> =>
      waitFor<WorkshopLevelInfo>(page, (x) => x.scene === 'WorkshopL14Scene' && check(x), message);
    const i = await l14((x) => x.ready && x.phase === 'build' && Boolean(x.rects['part-spring']), 'L14 never became ready');
    expect(i.rotateHandle.visible, 'no handle while the spring waits in the tray').toBe(false);
    const s1 = i.sockets.find((s) => s.id === 'S1')!;
    await drag(page, centre(i.rects['part-spring'] as Rect), centre(s1.rect));
    // No magnet (PR #237): the spring stays where it was dropped, on a free socket that counts as S1.
    const placed = await l14((x) => Boolean(x.parts.find((p) => p.id === 'spring')?.socketId) && x.placement.S1 !== undefined && x.rotateHandle.visible, 'the spring never landed as S1 with its rotate handle');
    const springSocket = placed.parts.find((p) => p.id === 'spring')?.socketId;
    // It arrives at the first snap angle (the designed tilt), written into the Placement.
    expect(placed.placement.S1?.angle).toBe(12);
    expect(placed.flipHandle.visible, 'L14 springs do not flip').toBe(false);
    const handle = placed.rotateHandle.rect!;
    expect(Math.min(handle.width, handle.height)).toBeGreaterThanOrEqual(48);
    // Tap the handle's CENTRE (the handle-first press guard of PR #258): a free part turns 15 degrees clockwise per tap.
    await page.mouse.click(handle.x + handle.width / 2, handle.y + handle.height / 2);
    const turned = await l14((x) => x.placement.S1?.angle === 27 && Math.abs((x.parts.find((p) => p.id === 'spring')?.angle ?? 0) - 27) < 1, 'a tap on the rotate handle never turned the spring to 27 degrees');
    expect(turned.parts.find((p) => p.id === 'spring')?.socketId, 'the tap turns, it never lifts the part').toBe(springSocket);
    expect(turned.rotateHandle.visible).toBe(true);
    // B1 (#251 QA review): the delivered ui-rotate-handle art is drawn, not the code-drawn cream disc.
    expect(turned.rotateHandle.artInUse, 'the rotate handle draws the delivered ui-rotate-handle art').toBe(true);

    // L15's ramp flips (tap) and turns freely (PR #237 data): the placed ramp shows the flip handle (top-right) and the rotate handle (top-left). Both use delivered art.
    await page.evaluate(() => window.location.assign('#/workshop/15'));
    await page.waitForFunction(() => (window as unknown as { __testHooks__?: { getActiveScenes?: () => string[] } }).__testHooks__?.getActiveScenes?.().includes('WorkshopL15Scene') === true, undefined, { timeout: 30_000 });
    const l15 = (check: (x: WorkshopLevelInfo) => boolean, message: string): Promise<WorkshopLevelInfo> =>
      waitFor<WorkshopLevelInfo>(page, (x) => x.scene === 'WorkshopL15Scene' && check(x), message);
    const j = await l15((x) => x.ready && x.phase === 'build' && Boolean(x.rects['part-ramp']), 'L15 never became ready');
    const a = j.sockets.find((s) => s.id === 'A')!;
    await drag(page, centre(j.rects['part-ramp'] as Rect), centre(a.rect));
    const both = await l15((x) => x.placement.A !== undefined && x.rotateHandle.visible && x.flipHandle.visible, 'L15 never showed both handles on the placed ramp');
    expect(both.rotateHandle.artInUse, 'L15: the rotate handle draws the delivered art').toBe(true);
    expect(both.flipHandle.artInUse, 'L15: the flip handle draws the delivered ui-flip-handle art').toBe(true);
  });
});

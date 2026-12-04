// Workshop features (docs/specs/workshop-features.md): the parent switches (snap magnet, game speed), the rotate handle and the #125
// follow-ups. Real taps and real pointer drags only; the ?e2e=1 hooks only READ state (getMysteryEggInfo, getActiveScenes) except
// the config-only seed `seedRotatableRamp`. The persisted settings are SEEDED in localStorage before load (state seeding), and the
// parent journey runs WITHOUT ?e2e=1 (the real parent gate). Landscape first: @single-orientation tests run in the landscape project.
import { test, expect, type Browser, type Page } from '@playwright/test';
import type { MysteryEggInfo, WorkshopL20Info } from '../../src/games/mysteryEgg/types';
import { DEFAULT_SETTINGS, STORAGE_KEY, defaultAppState, type LeisureSettings } from '../../src/core/storage/schema';
import { enterHomeByTap, getSpokenLines, enterMapByTap, tapTestId, waitForScene } from './helpers/journey';
import { openParentSettingsThroughGate } from './helpers/parentGate';

const LANDSCAPE = 'landscape-1280x800';
const SLOT = { x: 440, y: 430 };

function landscapeOnly(testInfo: { project: { name: string } }): void {
  if (testInfo.project.name !== LANDSCAPE) test.skip();
}

type Rect = { x: number; y: number; width: number; height: number };
type Pt = { x: number; y: number };
const centre = (r: Rect): Pt => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

/** Seeds the persisted settings before the app loads (only when nothing is stored yet, so a reload keeps the user's saved state). */
async function seedSettings(page: Page, patch: Partial<LeisureSettings>): Promise<void> {
  const blob = JSON.stringify({ ...defaultAppState(), settings: { ...DEFAULT_SETTINGS, ...patch } });
  await page.addInitScript(([key, value]) => {
    if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, value);
  }, [STORAGE_KEY, blob] as const);
}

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

// ------------------------------------------------------------------ L1 (mission 1.1) helpers
const l1 = (page: Page, check: (i: MysteryEggInfo) => boolean, message: string, timeout?: number): Promise<MysteryEggInfo> => waitFor<MysteryEggInfo>(page, check, message, timeout);
async function rectOf(page: Page, target: keyof MysteryEggInfo['rects']): Promise<Rect> {
  const i = await l1(page, (x) => Boolean(x.rects[target]), `target ${target} never appeared`);
  return i.rects[target] as Rect;
}
async function tap(page: Page, target: keyof MysteryEggInfo['rects']): Promise<void> {
  const c = centre(await rectOf(page, target));
  await page.mouse.click(c.x, c.y);
}
async function boardToPage(page: Page, board: Pt): Promise<Pt> {
  const slot = await rectOf(page, 'slot');
  const k = slot.width / 240;
  const c = centre(slot);
  return { x: c.x + (board.x - SLOT.x) * k, y: c.y + (board.y - SLOT.y) * k };
}
/** Profile -> map -> egg button -> hub -> Workshop building -> intro -> go (the real journey to L1). */
async function reachL1(page: Page): Promise<MysteryEggInfo> {
  await enterMapByTap(page, 'profile-a');
  await tapTestId(page, 'mystery-egg-btn');
  await waitForScene(page, 'MysteryEggScene');
  const first = await l1(page, (i) => i.ready && i.scene === 'MysteryEggScene' && i.phase !== 'hub', 'hub never became ready');
  if (first.phase === 'intro') await tap(page, 'skipBtn');
  await l1(page, (i) => i.scene === 'MysteryEggScene' && i.phase === 'map', 'the map never became interactive');
  await tap(page, 'world-workshop');
  const deadline = Date.now() + 40_000;
  for (;;) {
    const i = await infoOf<MysteryEggInfo>(page);
    if (i?.scene === 'MysteryEggBuildScene' && i.ready && i.phase === 'intro') break;
    if (i?.scene === 'MysteryEggScene' && i.phase === 'entry' && i.rects.skipBtn) await tap(page, 'skipBtn');
    if (Date.now() > deadline) throw new Error(`the Workshop never opened; last: ${JSON.stringify(i && { scene: i.scene, phase: i.phase })}`);
    await page.waitForTimeout(100);
  }
  await tap(page, 'goBtn');
  return l1(page, (i) => i.phase === 'build', 'build phase never started');
}
async function dragRampTo(page: Page, board: Pt): Promise<void> {
  await drag(page, centre(await rectOf(page, 'partRamp')), await boardToPage(page, board));
}

// ------------------------------------------------------------------ L20 helpers
const l20 = (page: Page, check: (i: WorkshopL20Info) => boolean, message: string, timeout?: number): Promise<WorkshopL20Info> =>
  waitFor<WorkshopL20Info>(page, (i) => i.scene === 'WorkshopL20Scene' && check(i), message, timeout);
async function openL20(page: Page): Promise<WorkshopL20Info> {
  await page.goto('./?level=20&e2e=1');
  await waitForScene(page, 'WorkshopL20Scene');
  return l20(page, (i) => i.ready && Boolean(i.rects.playBtn) && Boolean(i.rects.partRamp), 'L20 never became ready');
}
async function dragRampNear(page: Page, dx: number): Promise<WorkshopL20Info> {
  const i = await l20(page, (x) => Boolean(x.rects.partRamp), 'ramp missing');
  const r1 = i.sockets.find((s) => s.id === 'R1')!;
  await drag(page, centre(i.rects.partRamp as Rect), { x: centre(r1.rect).x + dx, y: centre(r1.rect).y });
  return l20(page, (x) => x.lastDrop?.part === 'ramp', 'no drop was recorded');
}
async function dragPartToSocket(page: Page, part: 'ramp' | 'domino1' | 'domino2' | 'scissors', socketId: string): Promise<void> {
  const key = { ramp: 'partRamp', domino1: 'partDomino1', domino2: 'partDomino2', scissors: 'partScissors' }[part] as keyof WorkshopL20Info['rects'];
  const i = await l20(page, (x) => Boolean(x.rects[key]) && x.sockets.some((s) => s.id === socketId), 'part or socket missing');
  await drag(page, centre(i.rects[key] as Rect), centre(i.sockets.find((s) => s.id === socketId)!.rect));
  await l20(page, (x) => x.parts.find((p) => p.id === part)?.socketId === socketId, `${part} never snapped to ${socketId}`);
}

test.describe('workshop-features: snap magnet (L1)', () => {
  test('[AC-03] @single-orientation magnet ON (default): a release about 40 CSS px from the slot snaps into it', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(120_000);
    await reachL1(page);
    const start = await l1(page, (i) => i.phase === 'build', 'no build');
    expect(start.snapMagnet).toBe(true);
    await dragRampTo(page, { x: SLOT.x + 28, y: SLOT.y + 28 });
    const snapped = await l1(page, (i) => i.slotFilled, 'a drop 40 CSS px from the slot did not snap with the magnet on');
    expect(snapped.ramp).toEqual({ x: SLOT.x, y: SLOT.y, snapped: true });
  });

  test('[AC-03] @single-orientation magnet OFF: a release about 40 CSS px from the slot stays exactly there; placed exactly on the slot Play still wins', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(150_000);
    await seedSettings(page, { snapMagnet: false });
    await reachL1(page);
    const start = await l1(page, (i) => i.phase === 'build', 'no build');
    expect(start.snapMagnet).toBe(false);
    const drop = { x: SLOT.x + 28, y: SLOT.y + 28 };
    await dragRampTo(page, drop);
    const stayed = await l1(page, (i) => i.ramp !== null && i.ramp !== undefined, 'the ramp was not placed');
    expect(stayed.ramp?.snapped).toBe(false);
    expect(stayed.slotFilled).toBe(false);
    expect(stayed.ramp?.x).toBeCloseTo(drop.x, 0);
    expect(stayed.ramp?.y).toBeCloseTo(drop.y, 0);
    // Re-grab it at its centre and put it exactly on the slot by hand: it is placed there (not "snapped": no magnet), and Play wins.
    await drag(page, await boardToPage(page, drop), await boardToPage(page, SLOT));
    const exact = await l1(page, (i) => Boolean(i.ramp) && Math.abs((i.ramp?.x ?? 0) - SLOT.x) < 1.5 && Math.abs((i.ramp?.y ?? 0) - SLOT.y) < 1.5, 'the ramp did not stay on the slot');
    expect(exact.ramp?.snapped).toBe(false);
    await tap(page, 'playBtn');
    await l1(page, (i) => i.phase === 'success', 'the ball never rang the bell', 45_000);
  });
});

test.describe('workshop-features: snap magnet (L20)', () => {
  test.setTimeout(90_000);

  test('[AC-04] @single-orientation magnet ON (default): a ramp released about 60 CSS px from R1 snaps into it', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    await openL20(page);
    const drop = await dragRampNear(page, 60);
    expect(drop.snapMagnet).toBe(true);
    expect(drop.lastDrop).toMatchObject({ part: 'ramp', accepted: true, socketId: 'R1' });
  });

  test('[AC-04] @single-orientation magnet OFF: the same drop springs back to the tray (too-far); released on R1 it is placed', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    await seedSettings(page, { snapMagnet: false });
    await openL20(page);
    const far = await dragRampNear(page, 60);
    expect(far.snapMagnet).toBe(false);
    expect(far.lastDrop).toMatchObject({ part: 'ramp', accepted: false, reason: 'too-far' });
    const tray = await l20(page, (i) => i.parts.find((p) => p.id === 'ramp')?.inTray === true, 'the ramp did not return to the tray');
    expect(tray.config.ramp).toBe('none');
    const near = await dragRampNear(page, 6);
    expect(near.lastDrop).toMatchObject({ part: 'ramp', accepted: true, socketId: 'R1' });
  });
});

test.describe('workshop-features: game speed', () => {
  /** One full L1 win at a speed in its own browser context: the speed the scene reports and the real time of the Play. */
  async function playL1(browser: Browser, baseURL: string | undefined, gameSpeed: 'slow' | 'fast'): Promise<{ speed: MysteryEggInfo['speed']; ms: number; win: boolean }> {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, baseURL });
    try {
      const page = await context.newPage();
      await seedSettings(page, { gameSpeed });
      const start = await reachL1(page);
      await dragRampTo(page, { x: SLOT.x + 28, y: SLOT.y + 28 }); // the magnet puts it in the slot
      await l1(page, (i) => i.slotFilled, 'the ramp did not snap into the slot');
      await tap(page, 'playBtn');
      const started = Date.now();
      await l1(page, (i) => i.phase === 'playing', 'Play never started');
      const end = await l1(page, (i) => i.phase !== 'playing', 'the run never ended', 60_000);
      return { speed: start.speed, ms: Date.now() - started, win: end.phase === 'success' };
    } finally {
      await context.close();
    }
  }

  test('[AC-10] @single-orientation L1 at slow and at fast: the scene reports the rate over the unchanged timeScale, the same placement wins at both, and fast is clearly faster in real time', async ({ browser, baseURL }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(240_000);
    const slow = await playL1(browser, baseURL, 'slow');
    const fast = await playL1(browser, baseURL, 'fast');
    expect(slow.speed).toEqual({ gameSpeed: 'slow', stepRate: 0.75, timeScale: 1.25 });
    expect(fast.speed).toEqual({ gameSpeed: 'fast', stepRate: 1.5, timeScale: 1.25 });
    expect(slow.win && fast.win, `slow ${JSON.stringify(slow)} / fast ${JSON.stringify(fast)}`).toBe(true);
    // Expected ratio 2.0 (0.75 vs 1.5); a generous floor keeps a slow CI frame clock (the 100 ms frame clamp) from flaking it.
    expect(slow.ms / fast.ms, `slow ${slow.ms} ms, fast ${fast.ms} ms`).toBeGreaterThan(1.3);
  });

  /** One full L20 solution at a speed in its own browser context: the speed the scene reports and the real time of the Play. */
  async function playL20(browser: Browser, baseURL: string | undefined, gameSpeed: 'slow' | 'fast'): Promise<{ speed: WorkshopL20Info['speed']; ms: number; win: boolean; events: string[] }> {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, baseURL });
    try {
      const page = await context.newPage();
      await seedSettings(page, { gameSpeed });
      await openL20(page);
      await dragPartToSocket(page, 'ramp', 'R1');
      await dragPartToSocket(page, 'domino1', 'slot-460');
      await dragPartToSocket(page, 'domino2', 'slot-620');
      await dragPartToSocket(page, 'scissors', 'string-A');
      const before = await l20(page, (i) => i.phase === 'build' && Boolean(i.rects.playBtn), 'no Play');
      await page.mouse.click(centre(before.rects.playBtn as Rect).x, centre(before.rects.playBtn as Rect).y);
      const started = Date.now();
      await l20(page, (i) => i.phase === 'playing', 'Play never started');
      const end = await l20(page, (i) => i.phase !== 'playing', 'the run never ended', 60_000);
      const ms = Date.now() - started;
      const done = await l20(page, (i) => i.run.state === 'ended', 'the run never ended');
      return { speed: before.speed, ms, win: done.run.result === 'win' && end.phase !== 'feedback', events: done.events.map((e) => e.id) };
    } finally {
      await context.close();
    }
  }

  test('[AC-10] @single-orientation L20 at slow and at fast: the same solution wins with the same events; slow takes clearly longer in real time', async ({ browser, baseURL }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(240_000);
    const slow = await playL20(browser, baseURL, 'slow');
    const fast = await playL20(browser, baseURL, 'fast');
    expect(slow.speed).toEqual({ gameSpeed: 'slow', stepRate: 0.75, timeScale: 1.25 });
    expect(fast.speed).toEqual({ gameSpeed: 'fast', stepRate: 1.5, timeScale: 1.25 });
    expect(slow.win && fast.win, `slow ${slow.events} / fast ${fast.events}`).toBe(true);
    expect(fast.events.filter((e) => e.startsWith('goal') || e.startsWith('snip') || e.startsWith('lever'))).toEqual(slow.events.filter((e) => e.startsWith('goal') || e.startsWith('snip') || e.startsWith('lever')));
    // Expected ratio 2.0 (0.75 vs 1.5); a generous floor keeps a slow CI frame clock (the 100 ms frame clamp) from flaking it.
    expect(slow.ms / fast.ms, `slow ${slow.ms} ms, fast ${fast.ms} ms`).toBeGreaterThan(1.3);
  });
});

// The parent switches behind the REAL parent gate: no ?e2e=1 (that bypass skips the gate); the stored settings are read from localStorage.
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

// ------------------------------------------------------------------ rotation (AC-14, AC-15): both orientations
const ANGLES = [0, 30, 60, 90];
const seedRampAngles = (page: Page, angles: number[] | null): Promise<void> =>
  page.evaluate((a) => (window as unknown as { __testHooks__: { seedRotatableRamp: (x: number[] | null) => void } }).__testHooks__.seedRotatableRamp(a), angles);
const rotateInfo = async (page: Page): Promise<NonNullable<MysteryEggInfo['rotate']>> => (await l1(page, (i) => Boolean(i.rotate), 'no rotate info')).rotate!;

test.describe('workshop-features: rotate handle (L1 fixture)', () => {
  test('[AC-14] a fixed ramp (plain L1) never shows a handle, placed or not', async ({ page }) => {
    test.setTimeout(120_000);
    await reachL1(page);
    expect((await rotateInfo(page)).handle).toBeNull();
    await dragRampTo(page, { x: 640, y: 250 });
    await l1(page, (i) => Boolean(i.ramp), 'ramp not placed');
    const r = await rotateInfo(page);
    expect(r).toMatchObject({ visible: false, handle: null, angles: [0] });
  });

  test('[AC-14] a rotatable ramp: hidden in the tray, a 48 px handle hit after placing (hint pulse once), tap steps and wraps, drag snaps, an illegal step is rejected with the cue', async ({ page }) => {
    test.setTimeout(180_000);
    await reachL1(page);
    await seedRampAngles(page, ANGLES);
    let r = await rotateInfo(page);
    expect(r).toMatchObject({ visible: false, handle: null, angles: ANGLES, angle: 0 });
    await dragRampTo(page, { x: 640, y: 250 });
    await l1(page, (i) => Boolean(i.rotate?.visible), 'the handle never appeared after placing the rotatable ramp');
    r = await rotateInfo(page);
    expect(Math.min(r.handle!.width, r.handle!.height), 'handle hit side in CSS px').toBeGreaterThanOrEqual(48);
    expect(r.hintShown).toBe(true);
    expect(r.artInUse, "Gemini's ui-rotate-handle texture is drawn (not the code-drawn fallback)").toBe(true);
    // The hint is exactly 3 pulses (the handle breathes three times), once per visit.
    await expect.poll(async () => (await rotateInfo(page)).pulses, { timeout: 5_000 }).toBe(3);

    const tapHandle = async (): Promise<void> => {
      // The handle follows the turned part on the next frames: click once its rectangle has stopped moving.
      let h = (await rotateInfo(page)).handle!;
      for (let n = 0; n < 20; n++) {
        await page.waitForTimeout(120);
        const next = (await rotateInfo(page)).handle!;
        const still = Math.abs(next.x - h.x) < 0.5 && Math.abs(next.y - h.y) < 0.5;
        h = next;
        if (still) break;
      }
      await page.mouse.click(centre(h).x, centre(h).y);
      await page.waitForTimeout(250); // the handle follows the turned part on the next frames
    };
    for (const expected of [30, 60, 90, 0]) {
      await tapHandle();
      await l1(page, (i) => i.rotate?.angle === expected, `a tap did not step to ${expected}`);
    }
    // drag the handle clockwise about the part centre by 60 degrees: the nearest snap angle is 60
    const ramp = centre(await rectOf(page, 'partRamp'));
    const h0 = centre((await rotateInfo(page)).handle!);
    const radius = Math.hypot(h0.x - ramp.x, h0.y - ramp.y);
    const a0 = Math.atan2(h0.x - ramp.x, -(h0.y - ramp.y));
    const a1 = a0 + (60 * Math.PI) / 180;
    await drag(page, h0, { x: ramp.x + radius * Math.sin(a1), y: ramp.y - radius * Math.cos(a1) });
    await l1(page, (i) => i.rotate?.angle === 60, 'a handle drag did not snap to 60');
    await tapHandle();
    await l1(page, (i) => i.rotate?.angle === 90, 'a tap after the drag did not step to 90');
    await tapHandle();
    await l1(page, (i) => i.rotate?.angle === 0, 'a tap at 90 did not wrap back to 0');

    // Near the top edge a 60 degree turn would leave the board: it is rejected, the angle stays, the cue plays once.
    await drag(page, centre(await rectOf(page, 'partRamp')), await boardToPage(page, { x: 640, y: 140 }));
    await l1(page, (i) => Math.abs((i.ramp?.y ?? 0) - 140) < 1.5, 'the ramp did not stay at y 140');
    const before = await l1(page, (i) => i.rotate?.visible === true, 'no handle');
    expect((await rotateInfo(page)).pulses, 'the hint does not repeat when the handle comes back').toBe(3);
    await tapHandle();
    await l1(page, (i) => i.rotate?.angle === 30, 'the legal 30 degree step did not happen');
    await tapHandle();
    const rejected = await l1(page, (i) => (i.fx?.puffs ?? 0) === (before.fx?.puffs ?? 0) + 1, 'the illegal step did not play the rejected-drop cue');
    expect(rejected.rotate?.angle).toBe(30);
    expect(rejected.ramp?.y).toBeCloseTo(140, 0);
    // A tap right after a rejection moves on to the entry after the illegal one (never stuck on it): 90 is illegal too, then 0 is legal.
    await tapHandle();
    await l1(page, (i) => (i.fx?.puffs ?? 0) === (before.fx?.puffs ?? 0) + 2, 'the second illegal step did not play the cue');
    await tapHandle();
    const moved = await l1(page, (i) => i.rotate?.angle === 0, 'repeated taps stayed stuck on an illegal angle');
    expect(moved.fx?.puffs).toBe((before.fx?.puffs ?? 0) + 2);
  });
});

test.describe('workshop-features: handle art fallback', () => {
  test('[AC-14] @single-orientation if the handle texture fails to load the code-drawn handle takes its place and works the same', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(150_000);
    await page.route('**/art/mystery-egg/ui-rotate-handle.webp', (route) => route.abort());
    await reachL1(page);
    await seedRampAngles(page, ANGLES);
    await dragRampTo(page, { x: 640, y: 250 });
    await l1(page, (i) => i.rotate?.visible === true, 'the handle never appeared without its texture');
    const r = await rotateInfo(page);
    expect(r.artInUse, 'the texture is missing: the code-drawn handle is used').toBe(false);
    expect(Math.min(r.handle!.width, r.handle!.height)).toBeGreaterThanOrEqual(48);
    await page.waitForTimeout(400);
    const h = centre((await rotateInfo(page)).handle!);
    await page.mouse.click(h.x, h.y);
    await l1(page, (i) => i.rotate?.angle === 30, 'the fallback handle did not step to 30');
  });

  test('[AC-15] @single-orientation the L20 flip handle uses the delivered texture, and the code-drawn one if it fails to load', async ({ page, browser, baseURL }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(120_000);
    await openL20(page);
    await dragPartToSocket(page, 'ramp', 'R1');
    const withArt = await l20(page, (x) => x.flipHandle.visible, 'no flip handle');
    expect(withArt.flipHandle.artInUse).toBe(true);
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, baseURL });
    try {
      const p2 = await context.newPage();
      await p2.route('**/art/mystery-egg/ui-flip-handle.webp', (route) => route.abort());
      await openL20(p2);
      await dragPartToSocket(p2, 'ramp', 'R1');
      const without = await l20(p2, (x) => x.flipHandle.visible, 'no flip handle without its texture');
      expect(without.flipHandle.artInUse).toBe(false);
      const c = centre(without.flipHandle.rect!);
      await p2.mouse.click(c.x, c.y);
      await l20(p2, (x) => x.config.ramp === 'down-left', 'the fallback flip handle did not flip');
    } finally {
      await context.close();
    }
  });
});

test.describe('workshop-features: rotate drag leaving the canvas', () => {
  test('[AC-14] @single-orientation leaving the canvas in the middle of a handle drag keeps the last LEGAL snap angle, not the start angle', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(150_000);
    await reachL1(page);
    await seedRampAngles(page, ANGLES);
    // Near the top edge angles 0 and 30 are legal, 60 and 90 would leave the board.
    await dragRampTo(page, { x: 640, y: 140 });
    await l1(page, (i) => i.rotate?.visible === true && Math.abs((i.ramp?.y ?? 0) - 140) < 1.5, 'the ramp is not at y 140 with a handle');
    await page.waitForTimeout(400);
    const ramp = centre(await rectOf(page, 'partRamp'));
    const h0 = centre((await rotateInfo(page)).handle!);
    const radius = Math.hypot(h0.x - ramp.x, h0.y - ramp.y);
    const a0 = Math.atan2(h0.x - ramp.x, -(h0.y - ramp.y));
    const at = (deg: number): Pt => ({ x: ramp.x + radius * Math.sin(a0 + (deg * Math.PI) / 180), y: ramp.y - radius * Math.cos(a0 + (deg * Math.PI) / 180) });
    await page.mouse.move(h0.x, h0.y);
    await page.mouse.down();
    await page.mouse.move(at(15).x, at(15).y, { steps: 4 });
    await page.mouse.move(at(30).x, at(30).y, { steps: 4 }); // 30: legal
    await page.mouse.move(at(60).x, at(60).y, { steps: 4 }); // 60: illegal (leaves the board)
    await page.locator('canvas').dispatchEvent('mouseout'); // the pointer leaves the canvas with the button still down
    await page.mouse.up();
    const after = await l1(page, (i) => i.rotate?.angle === 30, 'leaving the canvas did not keep the last legal angle (30)');
    expect(after.ramp?.y).toBeCloseTo(140, 0);
  });
});

test.describe('workshop-features: L20 flip handle', () => {
  test.setTimeout(90_000);
  test('[AC-15] the placed ramp shows a 48 px flip-handle hit that flips it down-right / down-left; none for a ramp in the tray, the dominoes or the scissors', async ({ page }) => {
    await openL20(page);
    let i = await l20(page, (x) => Boolean(x.rects.partRamp), 'ramp');
    expect(i.flipHandle).toMatchObject({ visible: false, rect: null });
    await dragPartToSocket(page, 'ramp', 'R1');
    await dragPartToSocket(page, 'domino1', 'slot-460');
    await dragPartToSocket(page, 'scissors', 'string-A');
    i = await l20(page, (x) => x.flipHandle.visible, 'the flip handle never appeared');
    expect(Math.min(i.flipHandle.rect!.width, i.flipHandle.rect!.height)).toBeGreaterThanOrEqual(48);
    expect(i.config.ramp).toBe('down-right');
    // The handle sits on the corner of the ramp sprite's own bounds (not a fixed 240 x 140 box): its centre is the top-right corner of
    // the ramp's page rectangle, and the box follows the sprite when the ramp is flipped.
    const corner = async (): Promise<{ dx: number; dy: number }> => {
      const cur = await l20(page, (x) => x.flipHandle.visible && Boolean(x.rects.partRamp), 'handle and ramp rect');
      const r = cur.rects.partRamp as Rect;
      const h = centre(cur.flipHandle.rect!);
      return { dx: h.x - (r.x + r.width), dy: h.y - r.y };
    };
    expect(Math.abs((await corner()).dx), 'handle x vs the sprite corner').toBeLessThan(2);
    expect(Math.abs((await corner()).dy), 'handle y vs the sprite corner').toBeLessThan(2);
    const tapFlip = async (): Promise<void> => {
      const r = (await l20(page, (x) => x.flipHandle.visible, 'no handle')).flipHandle.rect!;
      await page.mouse.click(centre(r).x, centre(r).y);
    };
    await tapFlip();
    await l20(page, (x) => x.config.ramp === 'down-left', 'the handle did not flip the ramp');
    await tapFlip();
    await l20(page, (x) => x.config.ramp === 'down-right', 'the handle did not flip it back');
    // A DRAG that starts on the handle lifts the ramp (the normal part drag) and never flips it; only a tap flips.
    const handle = centre((await l20(page, (x) => x.flipHandle.visible, 'no handle')).flipHandle.rect!);
    await page.mouse.move(handle.x, handle.y);
    await page.mouse.down();
    await page.mouse.move(handle.x + 30, handle.y + 30, { steps: 6 });
    await page.mouse.move(handle.x + 60, handle.y + 60, { steps: 6 });
    const lifted = await l20(page, (x) => x.parts.find((p) => p.id === 'ramp')?.socketId === null, 'a drag from the handle did not lift the ramp');
    expect(lifted.config.ramp).toBe('none');
    expect(lifted.flipHandle.visible, 'the handle is hidden while the ramp is held').toBe(false);
    await page.mouse.up();
    const back = await l20(page, (x) => x.parts.find((p) => p.id === 'ramp')?.socketId === 'R1', 'the lifted ramp did not snap back into R1');
    expect(back.config.ramp, 'a drag never flips').toBe('down-right');
    expect(back.parts.find((p) => p.id === 'ramp')?.flipped).toBe(false);
    // lifting the ramp to the tray hides it
    const out = await l20(page, (x) => Boolean(x.rects.partRamp), 'ramp rect');
    await drag(page, centre(out.rects.partRamp as Rect), { x: 40, y: 40 });
    await l20(page, (x) => x.parts.find((p) => p.id === 'ramp')?.socketId === null, 'the ramp was not lifted');
    expect((await l20(page, () => true, 'info')).flipHandle.visible).toBe(false);
  });
});

// ------------------------------------------------------------------ #125 follow-ups (AC-16, AC-17)
const activeScenes = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { __testHooks__?: { getActiveScenes?: () => string[] } }).__testHooks__?.getActiveScenes?.() ?? []);

test.describe('workshop-features: hash launches keep the right scene and profile', () => {
  test.setTimeout(120_000);

  test('[AC-16] @single-orientation a hash launch while the first boot is still preloading ends on L20, never on the map', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    await page.goto('./?e2e=1');
    await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
    // The profile tap creates the game; the launch arrives while its first scene (PreloadScene) has not finished booting. A real tap,
    // then the hash change in the very next call (no waiting for any scene).
    await page.locator('[data-testid="profile-a"]').click();
    await page.evaluate(() => window.location.assign('#/workshop/20'));
    await page.waitForFunction(() => (window as unknown as { __testHooks__?: { getActiveScenes?: () => string[] } }).__testHooks__?.getActiveScenes?.().includes('WorkshopL20Scene') === true, undefined, { timeout: 30_000 });
    // No fixed wait: the launched level is ready, and the preload's gate settled without leaving art behind (a launch must neither let
    // the preload start the map later nor cut the art load short: the whole art manifest ends up loaded).
    await l20(page, (i) => i.ready, 'L20 never became ready');
    const preload = async (): Promise<{ gate: string; queued: number; missing: number } | null | undefined> =>
      page.evaluate(() => (window as unknown as { __testHooks__?: { getPreloadInfo?: () => { gate: string; queued: number; missing: number } | null } }).__testHooks__?.getPreloadInfo?.());
    await expect.poll(async () => (await preload())?.gate, { timeout: 30_000 }).toBe('started');
    const info = await preload();
    expect(info?.queued, 'the preload queued the art manifest').toBeGreaterThan(0);
    expect(info?.missing, `art left unloaded by the launch: ${JSON.stringify(info)}`).toBe(0);
    const scenes = await activeScenes(page);
    expect(scenes).toContain('WorkshopL20Scene');
    expect(scenes).not.toContain('MapScene');
    expect(scenes).not.toContain('PreloadScene');
    await expect(page.locator('.shell-map-pin')).toHaveCount(0);
  });

  test('[AC-17] @single-orientation a hash launch from the map with profile-b selected keeps profile-b', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    await enterMapByTap(page, 'profile-b');
    await expect(page.locator('.shell-map-pin').first()).toBeVisible();
    await page.evaluate(() => window.location.assign('#/workshop/20'));
    await page.waitForFunction(() => (window as unknown as { __testHooks__?: { getActiveScenes?: () => string[] } }).__testHooks__?.getActiveScenes?.().includes('WorkshopL20Scene') === true, undefined, { timeout: 30_000 });
    const i = await l20(page, (x) => x.ready, 'L20 never became ready after the hash launch');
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
  test('[AC-20] L20: the home button draws a 56-60 CSS px disc whose hit matches the disc, and a tap on the disc leaves the level', async ({ page }) => {
    const i = await openL20(page);
    expectHudHome(i.rects.backBtn as Rect | undefined, i.drawnRects?.backBtn as Rect | undefined, 'L20');
    await tapHomeDisc(page, i.rects.backBtn as Rect);
    await expect.poll(() => activeScenesNow(page), { timeout: 15_000 }).toContain('MysteryEggScene');
  });

  test('[AC-20] L1 (reached through the map): the same home button sizes, and a tap on the disc leaves the level', async ({ page }) => {
    test.setTimeout(90_000);
    const i = await reachL1(page);
    expectHudHome(i.rects.backBtn as Rect | undefined, i.drawnRects?.backBtn as Rect | undefined, 'L1');
    await tapHomeDisc(page, i.rects.backBtn as Rect);
    await expect.poll(async () => (await infoOf<MysteryEggInfo>(page))?.scene, { timeout: 15_000 }).toBe('MysteryEggScene');
  });
});

// ------------------------------------------------------------------ part names on pickup (AC-21)
test.describe('workshop-features: part names on pickup', () => {
  test('[AC-21] @single-orientation L20: picking the ramp up says its name in the profile language (both -> English first), once; a quick second pickup says nothing', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    const spokenIds = async (): Promise<string[]> =>
      page.evaluate(() => (window as unknown as { __testHooks__: { getSpokenLines: () => { lineId: string }[] } }).__testHooks__.getSpokenLines().map((l) => l.lineId));
    const i = await openL20(page);
    const r1 = i.sockets.find((s) => s.id === 'R1')!;
    await drag(page, centre(i.rects.partRamp as Rect), centre(r1.rect));
    await expect.poll(spokenIds, { timeout: 10_000 }).toContain('vo-en-part-ramp');
    // Lift it again at once (within the debounce): no second name.
    const placed = await l20(page, (x) => x.parts.find((p) => p.id === 'ramp')?.socketId === 'R1', 'the ramp never snapped');
    await drag(page, centre(placed.rects.partRamp as Rect), { x: centre(r1.rect).x, y: centre(r1.rect).y + 120 });
    await page.waitForTimeout(800);
    expect((await spokenIds()).filter((id) => /^vo-(en|fr|he)-part-/.test(id))).toEqual(['vo-en-part-ramp']);
  });
});

// ------------------------------------------------------------------ in-level control hits fully on screen (AC-20) and part-name drop on Play (AC-21)
function expectControlsOnScreen(i: WorkshopL20Info, vp: { width: number; height: number }, where: string): void {
  expectHitOnScreen(i.rects.backBtn as Rect | undefined, vp, `${where} home`);
  expectHitOnScreen(i.rects.playBtn as Rect | undefined, vp, `${where} Play`);
  expectHitOnScreen(i.rects.robot as Rect | undefined, vp, `${where} Bip`);
  expectHudHome(i.rects.backBtn as Rect | undefined, i.drawnRects?.backBtn as Rect | undefined, where, vp);
}

for (const vp of [
  { width: 1280, height: 800 },
  { width: 768, height: 1024 },
]) {
  test.describe(`workshop-features: in-level control hits at ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test(`[AC-20] @single-orientation L20 Play, Bip, home and the flip handle have a >= 48 CSS px hit fully on screen at ${vp.width}x${vp.height}`, async ({ page }, testInfo) => {
      landscapeOnly(testInfo);
      test.setTimeout(90_000);
      const i = await openL20(page);
      expectControlsOnScreen(i, vp, `L20 ${vp.width}x${vp.height}`);
      await dragPartToSocket(page, 'ramp', 'R1');
      const placed = await l20(page, (x) => x.flipHandle.visible && Boolean(x.flipHandle.rect), 'flip handle never appeared');
      expectHitOnScreen(placed.flipHandle.rect!, vp, `L20 ${vp.width}x${vp.height} flip handle`);
    });
  });
}

test.describe('workshop-features: Play yields to a part under its grown hit (768x1024)', () => {
  test.use({ viewport: { width: 768, height: 1024 } });
  test('[AC-19] @single-orientation L1: a ramp lying under the grown Play hit is picked up by a press there and Play starts no run', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(120_000);
    await reachL1(page);
    await l1(page, (i) => i.phase === 'build', 'no build');
    // Legal floor spot right of the right wall (y 700 sits inside Play and is rejected). The ramp is 140 board px tall,
    // so its lower edge (y 700) overlaps Play's art-sized hit (top y 665 at PLAY_POS). Press inside that overlap.
    const drop = { x: 1050, y: 630 };
    await dragRampTo(page, drop);
    const placed = await l1(page, (i) => i.ramp !== null && i.ramp !== undefined && i.ramp.snapped === false, 'the ramp was not placed');
    const play = await rectOf(page, 'playBtn');
    const press = await boardToPage(page, { x: drop.x, y: 680 });
    expect(press.y, 'the press is inside the Play hit').toBeGreaterThan(play.y);
    expect(press.x).toBeGreaterThan(play.x);
    expect(press.x).toBeLessThan(play.x + play.width);
    await drag(page, press, await boardToPage(page, { x: 700, y: 330 }));
    const after = await l1(page, (i) => i.ramp === null || i.ramp === undefined || Math.abs(i.ramp.x - (placed.ramp?.x ?? 0)) > 20 || Math.abs(i.ramp.y - (placed.ramp?.y ?? 0)) > 20, 'the press on the ramp did not move it (Play stole it?)');
    expect(after.phase, 'Play must not have started a run').toBe('build');
  });
});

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
      }
      if (Date.now() > deadline) throw new Error(`L4 never opened; last info: ${JSON.stringify(i)}`);
      await page.waitForTimeout(100);
    }
    const ready = (await infoOf<PackInfo>(page))!;
    await page.mouse.click(centre(ready.rects.robot as Rect).x, centre(ready.rects.robot as Rect).y);
    // Bip's L4 hint is 1.088s at the in-game rate 1.2 (~0.91s). Wait until it has started, then drag and tap Play at
    // once so the part-name is still queued. The old fixed 350ms + 200ms + "Play within 1.2s" window often overran the
    // hint on CI, so the name started before Play and the assertion failed as a flake.
    const isPartName = (l: { lineId: string }) => /^vo-(en|fr|he)-part-/.test(l.lineId);
    await expect.poll(async () => (await getSpokenLines(page)).some((l) => l.lineId === 'vo-he-ws-l04-hint')).toBe(true);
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

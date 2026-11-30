// Workshop free placement (docs/specs/workshop-free-placement.md), mission 1.1 = Workshop L1. Real taps and real pointer drags only;
// the ?e2e=1 hooks only read state (getMysteryEggInfo). The parent-switch journey runs WITHOUT ?e2e=1 (the real parent gate).
// Landscape tablet first: every test is @single-orientation and runs in the landscape project only (1 CSS px = 1 board px).
import { test, expect, type Page } from '@playwright/test';
import type { MysteryEggInfo } from '../../src/games/mysteryEgg/types';
import { STORAGE_KEY } from '../../src/core/storage/schema';
import { enterMapByTap, getStableBox, tapTestId, waitForScene } from './helpers/journey';

const LANDSCAPE = 'landscape-1280x800';
// Board coordinates (src/games/mysteryEgg/layout.ts): the slot (hint, magnet target) and a few places on the board.
const SLOT = { x: 440, y: 430 };
const FREE_A = { x: 640, y: 250 }; // legal, nowhere near the winning band
const FREE_B = { x: 300, y: 560 }; // legal, a different spot
const SHELF = { x: 210, y: 320 };
const TABLE = { x: 750, y: 540 };

function skipIfNotLandscape(testInfo: { project: { name: string } }): void {
  if (testInfo.project.name !== LANDSCAPE) test.skip();
}

type Target = keyof MysteryEggInfo['rects'];
type Rect = { x: number; y: number; width: number; height: number };
type Pt = { x: number; y: number };
const centre = (r: Rect): Pt => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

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
    await page.waitForTimeout(100);
  }
}

async function rectOf(page: Page, target: Target): Promise<Rect> {
  const i = await waitInfo(page, (x) => Boolean(x.rects[target]), `target ${target} never appeared`);
  return i.rects[target] as Rect;
}

async function tap(page: Page, target: Target): Promise<void> {
  const c = centre(await rectOf(page, target));
  await page.mouse.click(c.x, c.y);
}

/** A real pointer drag between two page points. */
async function dragBetween(page: Page, from: Pt, to: Pt): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

/** Board point -> page point, from the slot rectangle the hook reports (the slot's board position is known). */
async function boardToPage(page: Page, board: Pt): Promise<Pt> {
  const slot = await rectOf(page, 'slot');
  const k = slot.width / 240; // the hook reports the slot as 240 board px wide
  const c = centre(slot);
  return { x: c.x + (board.x - SLOT.x) * k, y: c.y + (board.y - SLOT.y) * k };
}

async function openWorkshopByTap(page: Page): Promise<MysteryEggInfo> {
  await tap(page, 'world-workshop');
  const deadline = Date.now() + 40_000;
  for (;;) {
    const i = await info(page);
    if (i?.scene === 'MysteryEggBuildScene' && i.ready && i.phase === 'intro') return i;
    if (i?.scene === 'MysteryEggScene' && i.phase === 'entry' && i.rects.skipBtn) await tap(page, 'skipBtn');
    if (Date.now() > deadline) throw new Error(`the Workshop never opened; last info: ${JSON.stringify(i)}`);
    await page.waitForTimeout(100);
  }
}

/** Profile -> map -> egg button -> hub -> Workshop -> intro -> go. */
async function reachBuild(page: Page): Promise<MysteryEggInfo> {
  await enterMapByTap(page, 'profile-a');
  await tapTestId(page, 'mystery-egg-btn');
  await waitForScene(page, 'MysteryEggScene');
  const first = await waitInfo(page, (i) => i.ready && i.scene === 'MysteryEggScene' && i.phase !== 'hub', 'hub never became ready');
  if (first.phase === 'intro') await tap(page, 'skipBtn');
  await waitInfo(page, (i) => i.scene === 'MysteryEggScene' && i.phase === 'map', 'the map never became interactive');
  await openWorkshopByTap(page);
  await tap(page, 'goBtn');
  return waitInfo(page, (i) => i.phase === 'build', 'build phase never started');
}

/** Grabs the ramp in the tray at its centre and releases it at a board point. */
async function dragRampTo(page: Page, board: Pt): Promise<void> {
  await dragBetween(page, centre(await rectOf(page, 'partRamp')), await boardToPage(page, board));
}

test.describe('workshop-free-placement (L1)', () => {
  test('[AC-01] @single-orientation a legal release away from the slot leaves the ramp exactly where it was dropped', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(90_000);
    await reachBuild(page);
    await dragRampTo(page, FREE_A);
    const placed = await waitInfo(page, (i) => i.ramp !== null && i.ramp !== undefined, 'the ramp was not placed');
    expect(placed.ramp?.snapped).toBe(false);
    expect(placed.ramp?.x).toBeCloseTo(FREE_A.x, 0);
    expect(placed.ramp?.y).toBeCloseTo(FREE_A.y, 0);
    expect(placed.slotFilled).toBe(false);
    expect(placed.partsInTray.sort()).toEqual(['ball', 'bell']);
    // The view agrees (the ramp's rectangle is centred on the drop point once the 160 ms ease is over).
    await expect.poll(async () => centre(await rectOf(page, 'partRamp')).x, { timeout: 3000 }).toBeCloseTo((await boardToPage(page, FREE_A)).x, 0);
  });

  test('[AC-03] @single-orientation a real drag released about 40 CSS px from the slot snaps in, and Play wins', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(120_000);
    await reachBuild(page);
    await dragRampTo(page, { x: SLOT.x + 28, y: SLOT.y + 28 }); // 39.6 px away
    const snapped = await waitInfo(page, (i) => i.slotFilled, 'a drop 40 CSS px from the slot did not snap');
    expect(snapped.ramp).toEqual({ x: SLOT.x, y: SLOT.y, snapped: true });
    await tap(page, 'playBtn');
    await waitInfo(page, (i) => i.phase === 'success', 'the ball never rang the bell', 45_000);
  });

  test('[AC-04] @single-orientation a release on the shelf or on the table returns the ramp to the tray and the board is unchanged', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(90_000);
    const start = await reachBuild(page);
    for (const where of [SHELF, TABLE]) {
      await dragRampTo(page, where);
      const back = await waitInfo(page, (i) => i.partsInTray.includes('ramp'), `a drop at ${JSON.stringify(where)} did not return the ramp`);
      expect(back.ramp ?? null).toBeNull();
      expect(back.slotFilled).toBe(false);
      expect(back.ballAtStart).toBe(true);
      expect(back.partsInTray.sort()).toEqual(['ball', 'bell', 'ramp']);
    }
    expect(start.slotFilled).toBe(false);
  });

  test('[AC-04] @single-orientation the delivered media is wired: the halo art shows while the ramp is held over a rejected spot, one puff per rejected drop (none for a legal drop or a snap), the shadow art is under a floating ramp and hidden while held and at the slot', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(120_000);
    await reachBuild(page);
    const start = await info(page);
    expect(start?.fx).toMatchObject({ haloVisible: false, shadowVisible: false, puffs: 0, haloArt: true, shadowArt: true });

    // Held over the shelf (a rejected spot): the halo shows; released: one puff, the ramp is back in the tray, no shadow.
    const from = centre(await rectOf(page, 'partRamp'));
    const shelf = await boardToPage(page, SHELF);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(shelf.x, shelf.y, { steps: 10 });
    await waitInfo(page, (i) => i.fx?.haloVisible === true, 'the halo did not show over a rejected spot');
    await page.mouse.up();
    const rejected = await waitInfo(page, (i) => i.partsInTray.includes('ramp') && i.fx?.puffs === 1, 'the rejected drop did not request exactly one puff');
    expect(rejected.fx?.haloVisible).toBe(false);
    expect(rejected.fx?.shadowVisible).toBe(false);

    // A legal free drop: the shadow shows, no new puff. Held again: the shadow is hidden and the halo stays off over a legal spot.
    await dragRampTo(page, FREE_A);
    const free = await waitInfo(page, (i) => i.ramp !== null && i.ramp !== undefined && i.fx?.shadowVisible === true, 'no shadow under the floating ramp');
    expect(free.fx?.puffs).toBe(1);
    const held = await boardToPage(page, FREE_A);
    await page.mouse.move(held.x, held.y);
    await page.mouse.down();
    await page.mouse.move(held.x + 30, held.y + 20, { steps: 4 });
    const lifted = await waitInfo(page, (i) => i.fx?.shadowVisible === false, 'the shadow stayed while the ramp was held');
    expect(lifted.fx?.haloVisible).toBe(false);
    // Released near the slot: it snaps, the shadow stays hidden (the ramp is at the slot), still one puff.
    const slotAt = await boardToPage(page, SLOT);
    await page.mouse.move(slotAt.x + 20, slotAt.y + 10, { steps: 8 });
    await page.mouse.up();
    const snapped = await waitInfo(page, (i) => i.slotFilled, 'the ramp did not snap');
    expect(snapped.fx).toMatchObject({ shadowVisible: false, haloVisible: false, puffs: 1 });
  });

  test('[AC-15] @single-orientation an illegal drop, an immediate re-grab and a second illegal drop leave the ramp at its last legal spot, not in the tray', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(90_000);
    await reachBuild(page);
    await dragRampTo(page, FREE_A);
    await waitInfo(page, (i) => i.ramp !== null && i.ramp !== undefined, 'the ramp was not placed');
    // Lift it from the legal spot, drop it on the table (illegal), and grab it again at once (inside the ~120 ms shake).
    const held = await boardToPage(page, FREE_A);
    const table = await boardToPage(page, TABLE);
    await dragBetween(page, held, table);
    await page.mouse.move(table.x, table.y);
    await page.mouse.down();
    const shelf = await boardToPage(page, SHELF);
    await page.mouse.move(shelf.x, shelf.y, { steps: 8 });
    await page.mouse.up();
    const back = await waitInfo(page, (i) => i.ramp !== null && i.ramp !== undefined && !i.partsInTray.includes('ramp'), 'the ramp left its last legal spot (it went to the tray)');
    expect(back.ramp?.x).toBeCloseTo(FREE_A.x, 0);
    expect(back.ramp?.y).toBeCloseTo(FREE_A.y, 0);
    expect(back.partsInTray.sort()).toEqual(['ball', 'bell']);
  });

  test('[AC-15] @single-orientation Play tapped right after an illegal drop runs with the ramp at its last legal spot (the ramp is not added after launch)', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(120_000);
    await reachBuild(page);
    await dragRampTo(page, { x: SLOT.x + 28, y: SLOT.y + 28 }); // snaps into the winning slot
    await waitInfo(page, (i) => i.slotFilled, 'the ramp did not snap');
    // Lift it and drop it on the table (illegal), then tap Play inside the shake window.
    await dragBetween(page, await boardToPage(page, SLOT), await boardToPage(page, TABLE));
    await tap(page, 'playBtn');
    const playing = await info(page);
    expect(playing?.phase).toBe('playing');
    expect(playing?.slotFilled).toBe(true);
    expect(playing?.ramp).toEqual({ x: SLOT.x, y: SLOT.y, snapped: true });
    await waitInfo(page, (i) => i.phase === 'success', 'the ball never rang the bell: the run did not use the restored ramp', 45_000);
  });

  test('[AC-17] @single-orientation the halo pulse runs only while the halo is shown (held over a rejected spot), never while it is hidden', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(90_000);
    await reachBuild(page);
    expect((await info(page))?.fx).toMatchObject({ haloVisible: false, haloPulsing: false });
    const from = centre(await rectOf(page, 'partRamp'));
    const shelf = await boardToPage(page, SHELF);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await waitInfo(page, (i) => i.fx?.haloVisible === false && i.fx?.haloPulsing === false, 'the halo pulsed while hidden (held in the tray)');
    await page.mouse.move(shelf.x, shelf.y, { steps: 10 });
    await waitInfo(page, (i) => i.fx?.haloVisible === true && i.fx?.haloPulsing === true, 'the halo did not pulse while shown');
    await page.mouse.move(from.x, from.y, { steps: 10 }); // back over a legal (tray) spot: hidden again
    await waitInfo(page, (i) => i.fx?.haloVisible === false && i.fx?.haloPulsing === false, 'the halo kept pulsing after it was hidden');
    await page.mouse.up();
  });

  test('[AC-05] @single-orientation a grab 20 CSS px outside the ramp edge still drags it; one 60 px outside every part drags nothing', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(90_000);
    await reachBuild(page);
    const ramp = await rectOf(page, 'partRamp');
    const target = await boardToPage(page, SLOT);
    // Far outside every grab pad: nothing moves.
    await dragBetween(page, { x: ramp.x + ramp.width / 2, y: ramp.y - 60 }, target);
    const idle = await info(page);
    expect(idle?.partsInTray.sort()).toEqual(['ball', 'bell', 'ramp']);
    // 20 CSS px above the sprite's top edge (the sides are shared with the neighbouring parts' pads: the next test covers them).
    // The part keeps its offset from the pointer, so release that much above the slot to put its centre in the slot.
    await dragBetween(page, { x: ramp.x + ramp.width / 2, y: ramp.y - 20 }, { x: target.x, y: target.y - ramp.height / 2 - 20 });
    const dragged = await waitInfo(page, (i) => i.ramp !== null && i.ramp !== undefined, 'a grab 20 CSS px outside the sprite did not drag it');
    expect(dragged.ramp?.snapped).toBe(true);
  });

  test('[AC-05] @single-orientation a grab at the ramp left or right edge (inside it, or 10 CSS px outside) drags the RAMP, not the ball or the bell next to it', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(90_000);
    await reachBuild(page);
    const ramp = await rectOf(page, 'partRamp');
    const target = await boardToPage(page, FREE_A);
    const y = ramp.y + ramp.height / 2;
    // A fresh tray for each grab (the placed ramp cannot go back to the tray): reload and re-enter.
    for (const x of [ramp.x + 2, ramp.x + ramp.width + 10]) {
      await dragBetween(page, { x, y }, { x: target.x + (x - (ramp.x + ramp.width / 2)), y: target.y });
      const got = await waitInfo(page, (i) => i.ramp !== null && i.ramp !== undefined, `a grab at x ${x} did not drag the ramp`);
      expect(got.partsInTray.sort(), `x ${x}`).toEqual(['ball', 'bell']);
      await page.reload();
      await reachBuild(page);
    }
  });

  test('[AC-08] @single-orientation L1 shows its slot marker from the first frame and after failures; failed attempts count and reset when the kid leaves to the hub and comes back', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(240_000);
    const first = await reachBuild(page);
    expect(first.markersVisible).toBe(true);
    expect(first.failedAttempts).toBe(0);

    // Play with an empty board is not an attempt; two real failed Plays with the ramp somewhere else are.
    await tap(page, 'playBtn');
    await waitInfo(page, (i) => i.phase === 'build' && i.ballAtStart && Boolean(i.rects.playBtn), 'the empty run never ended', 45_000);
    expect((await info(page))?.failedAttempts).toBe(0);
    for (const [n, where] of [[1, FREE_A], [2, FREE_B]] as const) {
      await dragRampTo(page, where);
      await waitInfo(page, (i) => i.ramp !== null && i.ramp !== undefined, 'the ramp was not placed');
      await tap(page, 'playBtn');
      const after = await waitInfo(page, (i) => i.phase === 'build' && i.failedAttempts === n && i.ballAtStart, `failed attempt ${n} never counted`, 60_000);
      expect(after.markersVisible).toBe(true);
    }

    // Leave to the map and come back: a fresh visit starts at 0.
    await tap(page, 'backBtn');
    await waitInfo(page, (i) => i.scene === 'MysteryEggScene' && i.phase === 'map', 'the map never came back');
    await openWorkshopByTap(page);
    await tap(page, 'goBtn');
    const again = await waitInfo(page, (i) => i.phase === 'build', 'the second visit never started');
    expect(again.failedAttempts).toBe(0);
    expect(again.markersVisible).toBe(true);
  });
});

// The parent switch behind the REAL parent gate: no ?e2e=1 (that bypass skips the gate), no hooks; the stored settings are read from localStorage.
test.describe('workshop-free-placement parent switch', () => {
  async function holdParentButton(page: Page): Promise<void> {
    const box = await getStableBox(page, 'parent-gate-btn');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect(page.locator('[data-testid="parent-exit-btn"]')).toBeVisible({ timeout: 6_000 });
    await page.mouse.up();
  }
  const stored = (page: Page): Promise<boolean | undefined> =>
    page.evaluate((key) => (JSON.parse(window.localStorage.getItem(key) ?? '{}') as { settings?: { alwaysShowMarkers?: boolean } }).settings?.alwaysShowMarkers, STORAGE_KEY);

  test('[AC-09] @single-orientation the real 3 s parent hold opens the settings; the markers switch is off, turning it on and saving persists it across a reload', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(60_000);
    await page.goto('./');
    await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
    await holdParentButton(page);
    const toggle = page.locator('[data-testid="parent-always-markers"]');
    await expect(toggle).toBeVisible();
    await expect(toggle).not.toBeChecked();
    await toggle.check();
    await page.locator('[data-testid="parent-save-btn"]').click();
    await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
    expect(await stored(page)).toBe(true);

    await page.reload();
    await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
    expect(await stored(page)).toBe(true);
    await holdParentButton(page);
    await expect(page.locator('[data-testid="parent-always-markers"]')).toBeChecked();
    // Turning it off again persists too.
    await page.locator('[data-testid="parent-always-markers"]').uncheck();
    await page.locator('[data-testid="parent-save-btn"]').click();
    expect(await stored(page)).toBe(false);
  });
});

// Mystery Egg (docs/specs/mystery-egg.md), Pass 1. Real taps and real pointer drags only; the ?e2e=1 hooks only read state
// (getMysteryEggInfo, getSpokenLines, getActiveScenes, getBuildingHit) or seed persisted progress (seedMysteryEggProgress).
// Landscape tablet first: every test is @single-orientation and runs in the landscape project only.
import { test, expect, type Page } from '@playwright/test';
import type { MysteryEggInfo } from '../../src/games/mysteryEgg/types';
import { enterMapByTap, getActiveScenes, getBuildingHit, getSpokenLines, tapTestId, waitForScene } from './helpers/journey';

const LANDSCAPE = 'landscape-1280x800';
const MIN_TAP_PX = 96;
const WORLD_IDS = ['language-house', 'number-garden', 'nature-lab', 'science-world', 'art-studio', 'leisure-corner'];

function skipIfNotLandscape(testInfo: { project: { name: string } }): void {
  if (testInfo.project.name !== LANDSCAPE) test.skip();
}

type Target = keyof MysteryEggInfo['rects'];
type Rect = { x: number; y: number; width: number; height: number };

const centre = (r: Rect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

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

/** A real pointer drag from the centre of one point to another. */
async function dragBetween(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

async function dragPartToSlot(page: Page, part: 'partRamp' | 'partBall' | 'partBell'): Promise<void> {
  const from = centre(await rectOf(page, part));
  const to = centre(await rectOf(page, 'slot'));
  await dragBetween(page, from, to);
}

/** Egg button -> the world map (docs/specs/game-shell.md). The first-visit intro slides are skipped with the skip button. */
async function openHubByTap(page: Page): Promise<MysteryEggInfo> {
  await tapTestId(page, 'mystery-egg-btn');
  await waitForScene(page, 'MysteryEggScene');
  const first = await waitInfo(page, (i) => i.ready && i.scene === 'MysteryEggScene' && i.phase !== 'hub', 'hub never became ready');
  if (first.phase === 'intro') await tap(page, 'skipBtn');
  return waitInfo(page, (i) => i.scene === 'MysteryEggScene' && i.phase === 'map', 'the map never became interactive');
}

/** Tap the Workshop on the map (the friends walk there); the first-arrival entry slides are skipped. */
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

async function startBuildByTap(page: Page): Promise<MysteryEggInfo> {
  await tap(page, 'goBtn');
  return waitInfo(page, (i) => i.phase === 'build', 'build phase never started');
}

/** Profile -> map -> egg button -> hub -> Workshop -> intro -> go. */
async function reachBuild(page: Page): Promise<MysteryEggInfo> {
  await enterMapByTap(page, 'profile-a');
  await openHubByTap(page);
  await openWorkshopByTap(page);
  return startBuildByTap(page);
}

async function playToSuccess(page: Page): Promise<void> {
  await dragPartToSlot(page, 'partRamp');
  await waitInfo(page, (i) => i.slotFilled, 'the ramp did not snap into the slot');
  await tap(page, 'playBtn');
  await waitInfo(page, (i) => i.phase === 'success', 'the ball never rang the bell', 45_000);
}

test.describe('mystery-egg', () => {
  test('[AC-01] @single-orientation full real-tap journey: map egg button -> hub -> Workshop -> intro -> drag the ramp -> Play -> success -> hub with 1 lit heart, brighter egg and feather; still there after a reload', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(120_000);
    await enterMapByTap(page, 'profile-a');

    // Map: the egg in its nest, 5 empty heart slots, the Workshop as a big world on the map (no Workshop button).
    const hub = await openHubByTap(page);
    expect(hub.heartsLit).toEqual([]);
    expect(hub.eggLevel).toBe(0);
    expect(hub.featherInNest).toBe(false);
    for (const t of ['world-workshop', 'backBtn'] as const) {
      const r = hub.rects[t] as Rect;
      expect(r.width, t).toBeGreaterThanOrEqual(MIN_TAP_PX);
      expect(r.height, t).toBeGreaterThanOrEqual(MIN_TAP_PX);
    }

    // Intro: the French request plays and the goal card is up; the go button is big.
    const intro = await openWorkshopByTap(page);
    const goBtn = intro.rects.goBtn as Rect;
    expect(goBtn.width).toBeGreaterThanOrEqual(MIN_TAP_PX);
    // The story line first, then the request (the second follows the first once it ends, so poll).
    await expect.poll(async () => (await getSpokenLines(page)).map((s) => [s.lineId, s.lang]), { timeout: 10_000 }).toContainEqual(['vo-fr-instruction', 'fr']);
    const spokenIds = (await getSpokenLines(page)).map((s) => s.lineId);
    expect(spokenIds.indexOf('vo-fr-story')).toBeGreaterThanOrEqual(0);
    expect(spokenIds.indexOf('vo-fr-story')).toBeLessThan(spokenIds.indexOf('vo-fr-instruction'));

    // Build: ONE glowing slot, three big parts in the tray, a big Play button.
    const build = await startBuildByTap(page);
    expect(build.partsInTray.sort()).toEqual(['ball', 'bell', 'ramp']);
    expect(build.slotFilled).toBe(false);
    for (const t of ['playBtn', 'robot', 'partBall', 'partRamp', 'partBell'] as const) {
      const r = build.rects[t] as Rect;
      expect(r.width, t).toBeGreaterThanOrEqual(MIN_TAP_PX);
      expect(r.height, t).toBeGreaterThanOrEqual(MIN_TAP_PX);
    }

    // Drag the ramp into the slot, press Play, the ball rings the bell.
    await playToSuccess(page);
    const won = await rectOf(page, 'continueBtn');
    expect(won.width).toBeGreaterThanOrEqual(MIN_TAP_PX);
    const afterWin = await waitInfo(page, (i) => i.featherInNest && Boolean(i.rects.continueBtn), 'the success view never finished');
    expect(afterWin.heartsLit).toEqual([0]);
    expect(afterWin.eggLevel).toBe(1);
    // The Bravo line (the shared Hebrew bravo `vo-he-win-bravo` since 2026-12-02) queues behind the cat line (AC-21), so it is requested once the cat line has played out.
    await expect
      .poll(async () => (await getSpokenLines(page)).map((s) => s.lineId), { timeout: 20_000 })
      .toEqual(expect.arrayContaining(['vo-fr-cat-croissants', 'vo-he-win-bravo']));

    // Back to the hub: 1 lit heart, the brighter egg, the feather in the nest.
    await tap(page, 'continueBtn');
    await waitForScene(page, 'MysteryEggScene');
    const hubAfter = await waitInfo(page, (i) => i.scene === 'MysteryEggScene' && i.phase === 'map', 'hub never came back');
    expect(hubAfter.heartsLit).toEqual([0]);
    expect(hubAfter.eggLevel).toBe(1);
    expect(hubAfter.featherInNest).toBe(true);

    // Persisted: a reload and the egg button again show the same hub.
    await enterMapByTap(page, 'profile-a');
    const reloaded = await openHubByTap(page);
    expect(reloaded.heartsLit).toEqual([0]);
    expect(reloaded.eggLevel).toBe(1);
    expect(reloaded.featherInNest).toBe(true);

    // And the home button on the hub goes back to the profile select.
    await tap(page, 'backBtn');
    await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
  });

  test('[AC-21] [AC-23] @single-orientation the cat wakes: the cat line and the success line never play at once (the success line waits for the cat line to end), and in-game lines are requested at 1.2x', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(150_000);
    // Passive spy on the real audio elements: every voice clip's start and how it ended ('ended' = played out, 'cut' = stopped early).
    await page.addInitScript(() => {
      const clips: { src: string; start: number; end: number | null; how: string }[] = [];
      (window as unknown as { __voiceClips: typeof clips }).__voiceClips = clips;
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
        const src = (this.currentSrc || this.src || '').split('/').pop() ?? '';
        if (src.startsWith('vo-')) {
          const rec = { src, start: performance.now(), end: null as number | null, how: '' };
          clips.push(rec);
          const done = (how: string) => () => {
            if (rec.end === null) Object.assign(rec, { end: performance.now(), how });
          };
          // A clip that plays out fires `pause` and then `ended`; a cut one fires `pause` while still before its end.
          this.addEventListener('ended', done('ended'));
          this.addEventListener('pause', (e) => done((e.target as HTMLMediaElement).ended ? 'ended' : 'cut')());
        }
        // eslint-disable-next-line prefer-rest-params
        return play.apply(this, arguments as unknown as []);
      };
    });
    await reachBuild(page);
    await playToSuccess(page);
    await expect
      .poll(async () => (await getSpokenLines(page)).map((s) => s.lineId), { timeout: 30_000 })
      .toEqual(expect.arrayContaining(['vo-fr-cat-croissants', 'vo-he-win-bravo']));
    const lines = await getSpokenLines(page);
    const cat = lines.find((s) => s.lineId === 'vo-fr-cat-croissants');
    const success = lines.find((s) => s.lineId === 'vo-he-win-bravo');
    expect(cat && success && cat.index < success.index).toBe(true);
    // In-game speech is requested at 1.2x.
    for (const l of lines.filter((x) => !x.lineId.startsWith('vo-shell-'))) expect(l.rate, l.lineId).toBe(1.2);
    // The clips themselves: let the success line finish, then no two voice clips overlapped and the cat clip was not cut.
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __voiceClips: { src: string; end: number | null }[] }).__voiceClips.find((c) => c.src.startsWith('vo-he-win-bravo'))?.end ?? null), { timeout: 30_000 })
      .not.toBeNull();
    const clips = await page.evaluate(() => (window as unknown as { __voiceClips: { src: string; start: number; end: number | null; how: string }[] }).__voiceClips);
    // (A cut clip's `pause` event is dispatched a few tens of ms after the next clip's play(): 250 ms of slack, far below any real overlap.)
    for (let a = 0; a < clips.length; a++) {
      for (let b = a + 1; b < clips.length; b++) {
        const overlap = Math.min(clips[a].end ?? Infinity, clips[b].end ?? Infinity) - Math.max(clips[a].start, clips[b].start);
        expect(overlap, `${clips[a].src} and ${clips[b].src} overlap`).toBeLessThanOrEqual(250);
      }
    }
    const catClip = clips.find((c) => c.src.startsWith('vo-fr-cat-croissants'));
    expect(catClip?.how).toBe('ended');
  });

  test('[AC-10] @single-orientation a failed run resets the ball and touches no part; the help ladder: 2nd failed run = Hebrew goal hint (help-1), next failed run = glowing-slot hint (help-2) with the slot pointer, which goes away once the ramp is placed', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(150_000);
    await reachBuild(page);
    const linesBefore = (await getSpokenLines(page)).length;
    const hebrew = async () => (await getSpokenLines(page, linesBefore)).filter((s) => s.lang === 'he').map((s) => s.lineId);

    await tap(page, 'playBtn');
    await waitInfo(page, (i) => i.phase === 'playing', 'the run never started');
    const first = await waitInfo(page, (i) => i.failedRuns === 1 && i.ballAtStart && i.phase === 'build', 'the first failed run never reset', 45_000);
    expect(first.hintsGiven).toBe(0);
    expect(first.hintVisible).toBe(false);
    expect(first.partsInTray.sort()).toEqual(['ball', 'bell', 'ramp']);
    expect(first.slotFilled).toBe(false);
    expect(await hebrew()).toEqual([]);

    // Rung 1: the goal hint (explains the request). No pointer yet.
    await tap(page, 'playBtn');
    const second = await waitInfo(page, (i) => i.failedRuns === 2 && i.ballAtStart && i.phase === 'build', 'the second failed run never reset', 45_000);
    expect(second.hintsGiven).toBe(1);
    expect(second.hintVisible).toBe(false);
    expect(second.partsInTray.sort()).toEqual(['ball', 'bell', 'ramp']);
    expect(await hebrew()).toEqual(['vo-he-robot-help-1']);

    // Rung 2: the glowing-slot hint, together with the pulsing pointer at the empty slot.
    await tap(page, 'playBtn');
    const third = await waitInfo(page, (i) => i.failedRuns === 3 && i.ballAtStart && i.phase === 'build', 'the third failed run never reset', 45_000);
    expect(third.hintsGiven).toBe(2);
    expect(third.hintVisible).toBe(true);
    expect(await hebrew()).toEqual(['vo-he-robot-help-1', 'vo-he-robot-help-2']);

    await dragPartToSlot(page, 'partRamp');
    const placed = await waitInfo(page, (i) => i.slotFilled && !i.hintVisible, 'the hint pointer stayed after the ramp was placed');
    expect(placed.failedRuns).toBe(3);
  });

  test('[AC-11] @single-orientation tapping the robot in the intro and in the build view gives HEBREW help (vo-he-robot-help-1), not the French request; no ear button is rendered', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(60_000);
    await enterMapByTap(page, 'profile-a');
    await openHubByTap(page);
    const intro = await openWorkshopByTap(page);
    const robot = intro.rects.robot as Rect;
    expect(robot.width).toBeGreaterThanOrEqual(MIN_TAP_PX);
    expect(intro.rects, 'no ear button rect in the intro').not.toHaveProperty('earBtn');
    // Let the intro's own automatic French lines (story, then request) settle before the first tap.
    await expect.poll(async () => (await getSpokenLines(page)).some((s) => s.lineId === 'vo-fr-instruction'), { timeout: 15_000 }).toBe(true);

    let since = (await getSpokenLines(page)).length;
    await tap(page, 'robot');
    await expect.poll(async () => (await getSpokenLines(page, since)).map((s) => [s.lineId, s.lang]), { timeout: 5000 }).toContainEqual(['vo-he-robot-help-1', 'he']);
    expect((await getSpokenLines(page, since)).map((s) => s.lineId)).not.toContain('vo-fr-instruction');

    await startBuildByTap(page);
    since = (await getSpokenLines(page)).length;
    await tap(page, 'robot');
    await expect.poll(async () => (await getSpokenLines(page, since)).map((s) => [s.lineId, s.lang]), { timeout: 5000 }).toContainEqual(['vo-he-robot-help-1', 'he']);
    expect((await getSpokenLines(page, since)).map((s) => s.lineId)).not.toContain('vo-fr-instruction');
    // Tapping the robot is not a ladder step: it leaves the failed-run counter and the pointer alone.
    const after = await info(page);
    expect(after?.rects, 'no ear button rect in the build view').not.toHaveProperty('earBtn');
    expect(after?.failedRuns).toBe(0);
    expect(after?.hintVisible).toBe(false);
  });

  test('[AC-18] @single-orientation Go tapped right away (before the story line ends) cuts the story and requests vo-fr-instruction at build start, once', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(60_000);
    await enterMapByTap(page, 'profile-a');
    await openHubByTap(page);
    await openWorkshopByTap(page);
    const ids = async () => (await getSpokenLines(page)).map((s) => s.lineId);
    // The story has just been requested; do not wait for it to end.
    await tap(page, 'goBtn');
    await waitInfo(page, (i) => i.phase === 'build', 'build phase never started');
    await expect.poll(ids, { timeout: 5000 }).toContain('vo-fr-instruction');
    // Give any late chained callback time to fire a duplicate, then count.
    await page.waitForTimeout(4000);
    const all = await ids();
    expect(all.filter((id) => id === 'vo-fr-instruction')).toHaveLength(1);
    expect(all.filter((id) => id === 'vo-fr-story')).toHaveLength(1);
    expect(all.indexOf('vo-fr-story')).toBeLessThan(all.indexOf('vo-fr-instruction'));
  });

  test('[AC-19] @single-orientation the bunny replays vo-fr-instruction in the intro and in the build view; the robot tap stays Hebrew', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(60_000);
    await enterMapByTap(page, 'profile-a');
    await openHubByTap(page);
    const intro = await openWorkshopByTap(page);
    const bunny = intro.rects.bunny as Rect;
    expect(bunny.width).toBeGreaterThanOrEqual(MIN_TAP_PX);
    expect(bunny.height).toBeGreaterThanOrEqual(MIN_TAP_PX);

    let since = (await getSpokenLines(page)).length;
    await tap(page, 'bunny');
    await expect.poll(async () => (await getSpokenLines(page, since)).map((s) => [s.lineId, s.lang]), { timeout: 5000 }).toContainEqual(['vo-fr-instruction', 'fr']);

    await startBuildByTap(page);
    since = (await getSpokenLines(page)).length;
    await tap(page, 'bunny');
    await expect.poll(async () => (await getSpokenLines(page, since)).map((s) => s.lineId), { timeout: 5000 }).toContain('vo-fr-instruction');

    since = (await getSpokenLines(page)).length;
    await tap(page, 'robot');
    await expect.poll(async () => (await getSpokenLines(page, since)).map((s) => s.lineId), { timeout: 5000 }).toContain('vo-he-robot-help-1');
    expect((await getSpokenLines(page, since)).map((s) => s.lineId)).not.toContain('vo-fr-instruction');
  });

  test('[AC-11] @single-orientation a ramp dropped on Bip can still be picked up (the part wins the press, no hint is spoken); a tap on Bip beside it still gives vo-he-robot-help-1', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(60_000);
    const build = await reachBuild(page);
    const bipRect = build.rects.robot as Rect;
    // Bip's centre is not a legal ramp spot (floor and right wall); the top-left part of his rect is (board px = page px at 1280x800).
    const target = { x: 1120, y: 590 };
    expect(target.x > bipRect.x && target.x < bipRect.x + bipRect.width && target.y > bipRect.y && target.y < bipRect.y + bipRect.height, 'the drop point is inside Bip\'s tap rect').toBe(true);
    await dragBetween(page, centre(await rectOf(page, 'partRamp')), target);
    const onBip = await waitInfo(page, (i) => i.ramp !== null && i.ramp !== undefined, 'the ramp did not stay on the board where it was dropped');
    const dropped = onBip.ramp as { x: number; y: number };
    const since = (await getSpokenLines(page)).length;

    // A press on the ramp where it covers Bip lifts the ramp: it moves with the pointer and Bip says nothing.
    const slot = centre(await rectOf(page, 'slot'));
    await dragBetween(page, centre(await rectOf(page, 'partRamp')), { x: slot.x + 200, y: slot.y - 180 });
    const moved = await waitInfo(page, (i) => i.ramp !== null && i.ramp !== undefined && Math.hypot(i.ramp.x - dropped.x, i.ramp.y - dropped.y) > 100, 'the ramp could not be lifted from Bip');
    expect(moved.partsInTray.sort()).toEqual(['ball', 'bell']);
    await page.waitForTimeout(500);
    expect((await getSpokenLines(page, since)).map((s) => s.lineId), 'a press on the ramp over Bip played his hint').not.toContain('vo-he-robot-help-1');

    // Bip beside the ramp (nothing over him now) still answers a tap.
    await tap(page, 'robot');
    await expect.poll(async () => (await getSpokenLines(page, since)).map((s) => s.lineId), { timeout: 5000 }).toContain('vo-he-robot-help-1');
  });

  test('[AC-12] @single-orientation the ball or bell dropped anywhere (even on the slot) goes back to the tray; the ramp dropped far away STAYS where it is (free placement), an illegal drop slides back, and a lifted ramp dropped near the slot snaps again', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(60_000);
    await reachBuild(page);
    const slot = centre(await rectOf(page, 'slot'));

    // The ball and the bell are decoys in mission 1.1: they return to the tray, the board is unchanged.
    for (const part of ['partBall', 'partBell'] as const) {
      await dragPartToSlot(page, part);
      const back = await waitInfo(page, (i) => i.partsInTray.length === 3, `${part} did not return to the tray`);
      expect(back.slotFilled).toBe(false);
    }

    // Free placement (docs/specs/workshop-free-placement.md): the ramp dropped far from the slot, legally, stays there.
    await dragBetween(page, centre(await rectOf(page, 'partRamp')), { x: slot.x + 200, y: slot.y - 180 });
    const far = await waitInfo(page, (i) => i.ramp !== null && i.ramp !== undefined, 'a legal far drop did not leave the ramp on the board');
    expect(far.slotFilled).toBe(false);
    expect(far.partsInTray.sort()).toEqual(['ball', 'bell']);

    // Lifted and dropped on the shelf (illegal): it slides back to its last legal spot, not to the tray.
    const farRamp = far.ramp as { x: number; y: number };
    await dragBetween(page, centre(await rectOf(page, 'partRamp')), { x: slot.x - 230, y: slot.y - 110 });
    await page.waitForTimeout(400);
    const slid = await waitInfo(page, (i) => i.ramp !== null && i.ramp !== undefined, 'the rejected ramp did not slide back to its last legal spot');
    expect(slid.ramp?.x).toBeCloseTo(farRamp.x, 0);
    expect(slid.ramp?.y).toBeCloseTo(farRamp.y, 0);

    // Lifted and dropped 40 px from the slot: the soft magnet snaps it in; lifting it again and dropping it far away opens the slot.
    await dragBetween(page, centre(await rectOf(page, 'partRamp')), { x: slot.x + 30, y: slot.y + 25 });
    const snapped = await waitInfo(page, (i) => i.slotFilled, 'a near drop did not snap');
    expect(snapped.partsInTray.sort()).toEqual(['ball', 'bell']);
    await dragBetween(page, centre(await rectOf(page, 'partRamp')), { x: slot.x + 200, y: slot.y - 180 });
    const lifted = await waitInfo(page, (i) => !i.slotFilled && i.ramp !== null && i.ramp !== undefined, 'the lifted ramp did not leave the slot');
    expect(lifted.partsInTray.sort()).toEqual(['ball', 'bell']);
  });

  test('[AC-13] @single-orientation replay: seeded progress shows 1 lit heart, the brighter egg and the feather on the hub, and winning again keeps exactly 1 heart', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(120_000);
    await enterMapByTap(page, 'profile-a');
    await page.evaluate(() => {
      (window as unknown as { __testHooks__: { seedMysteryEggProgress: (s: { completed: string[] }) => void } }).__testHooks__.seedMysteryEggProgress({ completed: ['1.1'] });
    });
    const hub = await openHubByTap(page);
    expect(hub.heartsLit).toEqual([0]);
    expect(hub.eggLevel).toBe(1);
    expect(hub.featherInNest).toBe(true);

    await openWorkshopByTap(page);
    await startBuildByTap(page);
    await playToSuccess(page);
    const again = await waitInfo(page, (i) => Boolean(i.rects.continueBtn), 'the success view never finished');
    expect(again.heartsLit).toEqual([0]);
    expect(again.eggLevel).toBe(1);
    await tap(page, 'continueBtn');
    await waitForScene(page, 'MysteryEggScene');
    const hubAfter = await waitInfo(page, (i) => i.scene === 'MysteryEggScene' && i.phase === 'map', 'hub never came back');
    expect(hubAfter.heartsLit).toEqual([0]);
    expect(hubAfter.eggLevel).toBe(1);
  });

  test('[AC-16] @single-orientation the egg button is additive: big, clear of every world building, and the map still works', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await enterMapByTap(page, 'profile-a');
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

test.describe('mystery-egg success Continue timing', () => {
  test('[AC-26] @single-orientation Continue is not there while the Bravo line plays and appears right after it ends', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(150_000);
    // Passive spy on the real audio elements: when the Bravo clip starts and ends.
    await page.addInitScript(() => {
      const clips: { src: string; start: number; end: number | null }[] = [];
      (window as unknown as { __bravo: typeof clips }).__bravo = clips;
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
        const src = (this.currentSrc || this.src || '').split('/').pop() ?? '';
        if (src.startsWith('vo-he-win-bravo')) {
          const rec = { src, start: performance.now(), end: null as number | null };
          clips.push(rec);
          const done = () => {
            if (rec.end === null) rec.end = performance.now();
          };
          this.addEventListener('ended', done);
          this.addEventListener('pause', done);
        }
        // eslint-disable-next-line prefer-rest-params
        return play.apply(this, arguments as unknown as []);
      };
    });
    const bravo = () => page.evaluate(() => (window as unknown as { __bravo: { start: number; end: number | null }[] }).__bravo[0] ?? null);
    await reachBuild(page);
    await playToSuccess(page);
    // Poll fast: the default 100/250/500/1000 ms backoff can notice the start up to ~1 s late, which put the check past the ~1.31 s clip under load.
    await expect.poll(bravo, { timeout: 30_000, intervals: [25], message: 'the Bravo clip never started' }).not.toBeNull();
    // While the line plays there is no Continue button to skip it.
    expect((await info(page))?.rects.continueBtn).toBeUndefined();
    // No fixed wait inside the clip: it lasts only ~1.3-1.5 s at 1.2x, so any fixed window can land after it ended. Sample the button
    // against the clip's own state instead: read the button FIRST, the clip's end AFTER; a button seen while the clip had still not
    // ended afterwards was shown under the line.
    for (;;) {
      const continueShown = Boolean((await info(page))?.rects.continueBtn);
      const ended = (await bravo())?.end != null;
      expect(continueShown && !ended, 'Continue showed while the Bravo line was still playing').toBe(false);
      if (ended || continueShown) break;
      await page.waitForTimeout(25);
    }
    // It ends, and Continue follows within moments (margin 250 ms, bounded at 2 s).
    await expect.poll(async () => (await bravo())?.end ?? null, { timeout: 15_000, message: 'the Bravo clip never ended' }).not.toBeNull();
    await waitInfo(page, (i) => Boolean(i.rects.continueBtn), 'Continue never appeared after the Bravo line', 2_000);
  });

  test.describe('without the voice files', () => {
    // The service worker would serve the cached clips: block it so the 404 below is what the page sees.
    test.use({ serviceWorkers: 'block' });

    test('[AC-26] [AC-25] @single-orientation a missing Bravo file chimes (spy source "chime") and Continue still appears quickly, long before the 8 s cap', async ({ page }, testInfo) => {
      skipIfNotLandscape(testInfo);
      test.setTimeout(150_000);
      await page.route('**/audio/mystery-egg/vo-*.ogg', (route) => route.fulfill({ status: 404, body: '' }));
      await reachBuild(page);
      await playToSuccess(page);
      // The panel shows ~3.3 s after the win and the placeholder path adds 0.7 s: well under the 8 s cap.
      await waitInfo(page, (i) => Boolean(i.rects.continueBtn), 'Continue never appeared with the voice files missing', 7_000);
      const bravo = (await getSpokenLines(page)).find((l) => l.lineId === 'vo-he-win-bravo');
      expect(bravo?.source).toBe('chime');
    });
  });
});

test.describe('mystery-egg success Continue readiness', () => {
  test('[AC-28] @single-orientation Continue is reported only once it is really tappable: a tap fired in the same task as its first report leaves the success view', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(150_000);
    await reachBuild(page);
    await playToSuccess(page);
    // A CDP click always arrives some milliseconds after the read, which hides the race this guards against (Phaser lists a new
    // interactive object only at the scene's next frame). So this one tap is dispatched in the SAME task that first sees the
    // rectangle, as a mouse event on the canvas (the events Phaser listens to); every other tap in the suite is a real click.
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const hooks = (window as unknown as { __testHooks__: { getMysteryEggInfo: () => { rects: Record<string, { x: number; y: number; width: number; height: number }> } | null } }).__testHooks__;
          const canvas = document.querySelector('canvas') as HTMLCanvasElement;
          const tick = (): void => {
            const r = hooks.getMysteryEggInfo()?.rects.continueBtn;
            if (!r) {
              setTimeout(tick, 0);
              return;
            }
            const at = { clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, bubbles: true, button: 0 };
            canvas.dispatchEvent(new MouseEvent('mousemove', at));
            canvas.dispatchEvent(new MouseEvent('mousedown', { ...at, buttons: 1 }));
            canvas.dispatchEvent(new MouseEvent('mouseup', at));
            resolve();
          };
          tick();
        }),
    );
    await waitForScene(page, 'MysteryEggScene');
    await waitInfo(page, (i) => i.scene === 'MysteryEggScene' && i.phase === 'map', 'the map never came back after the Continue tap');
  });
});

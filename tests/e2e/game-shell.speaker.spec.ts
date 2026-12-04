// Mystery Egg speaker animation (docs/specs/game-shell.md AC-31): while a character's voice line plays, that character gently moves (no
// speech bubble); it stops when the line ends. It runs on Workshop L1 (a level config played by the generic level scene). Real taps on the page rectangles of the read hook only; `getMysteryEggInfo().speaking`
// only reads state. The speaker is Bip (the robot): his tap rectangle must not resize or shift sideways while he speaks (hit area untouched;
// the unit tests pin that the container itself is never written).
import { test, expect, type Page } from '@playwright/test';
import type { MysteryEggInfo } from '../../src/games/mysteryEgg/types';
import { enterMapByTap, tapTestId, waitForScene } from './helpers/journey';

const LANDSCAPE = 'landscape-1280x800';

type Target = keyof MysteryEggInfo['rects'];
type Rect = { x: number; y: number; width: number; height: number };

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
    await page.waitForTimeout(60);
  }
}

async function tap(page: Page, target: Target): Promise<void> {
  const i = await waitInfo(page, (x) => Boolean(x.rects[target]), `target ${target} never appeared`);
  const r = i.rects[target] as Rect;
  await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
}

async function reachBuild(page: Page): Promise<void> {
  await enterMapByTap(page, 'profile-a');
  await tapTestId(page, 'mystery-egg-btn');
  await waitForScene(page, 'MysteryEggScene');
  const first = await waitInfo(page, (i) => i.ready && i.scene === 'MysteryEggScene' && i.phase !== 'hub', 'hub never became ready');
  if (first.phase === 'intro') await tap(page, 'skipBtn');
  await waitInfo(page, (i) => i.scene === 'MysteryEggScene' && i.phase === 'map', 'the map never became interactive');
  await tap(page, 'world-workshop');
  const deadline = Date.now() + 40_000;
  for (;;) {
    const i = await info(page);
    if ((i?.scene as string | undefined) === 'WorkshopL1Scene' && i?.ready && i.phase === 'build') break;
    if (i?.scene === 'MysteryEggScene' && i.phase === 'entry' && i.rects.skipBtn) await tap(page, 'skipBtn');
    if (Date.now() > deadline) throw new Error(`the Workshop never opened; last info: ${JSON.stringify(i)}`);
    await page.waitForTimeout(100);
  }
}

test.describe('game-shell speaker animation', () => {
  test('[AC-31] @single-orientation Bip is the speaker while his Hebrew hint plays (his tap rectangle keeps its size and place), and nothing speaks when the line is over', async ({ page }, testInfo) => {
    if (testInfo.project.name !== LANDSCAPE) test.skip();
    test.setTimeout(90_000);
    await reachBuild(page);
    // Let the build-start request settle: nothing is speaking before the first tap.
    await waitInfo(page, (i) => i.speaking === null, 'a line was still speaking after the build started', 40_000);
    const before = (await info(page))?.rects.robot as Rect;
    expect(before).toBeTruthy();

    await tap(page, 'robot');
    const speaking = await waitInfo(page, (i) => i.speaking?.character === 'bip', "Bip never became the speaker after a tap on him", 8000);
    expect(speaking.speaking?.lineId).toBe('vo-he-hint-look'); // L1's hint key `l1-hint`: interim stand-in clip until `vo-he-ws-l01-hint` is recorded (band-1.md)
    // The motion is on his art only: the tap rectangle the hook reports (the container's hit area) stays put while he speaks.
    for (let n = 0; n < 8; n++) {
      const now = (await info(page))?.rects.robot as Rect | undefined;
      if (now) {
        expect(Math.abs(now.x - before.x), 'Bip tap rect x').toBeLessThanOrEqual(0.5);
        // Bip may float up and down by his own idle tween up and down by his own idle tween (6 board px) on his container: only that may move him, never the speaker motion.
        expect(Math.abs(now.y - before.y), 'Bip tap rect y').toBeLessThanOrEqual(8);
        expect(Math.abs(now.width - before.width), 'Bip tap rect width').toBeLessThanOrEqual(0.5);
        expect(Math.abs(now.height - before.height), 'Bip tap rect height').toBeLessThanOrEqual(0.5);
      }
      await page.waitForTimeout(60);
    }
    await waitInfo(page, (i) => i.speaking === null, 'Bip kept speaking after his line ended', 30_000);
    // (The bunny's French request was a line of the deleted handmade L1 board; the level configs have no bunny.)
  });
});

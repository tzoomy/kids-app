// Games-room replay control (docs/specs/game-shell.md AC-34): the DOM request bubble is gone; tapping the per-game
// replay button repeats the current request VO. Covers Animal Restaurant and Who's Hiding? (two games, real taps).
import { test, expect, type Page } from '@playwright/test';
import {
  clickGame,
  enterWorldByTap,
  getReplayInfo,
  getRoundInfo,
  getSpokenLines,
  seedHidingLevel,
  tapReplay,
  waitForReplay,
  waitForRoundReady,
  waitForSpokenLine,
  type ReplayInfo,
} from './helpers/journey';

const LANDSCAPE = 'landscape-1280x800';

async function noPromptBubble(page: Page): Promise<void> {
  await expect(page.locator('[data-testid="prompt-bubble"]')).toHaveCount(0);
  await expect(page.locator('.shell-prompt-bubble')).toHaveCount(0);
}

async function waitReadyHiding(page: Page) {
  await page.waitForFunction(() => {
    const i = (window as unknown as { __testHooks__?: { getRoundInfo?: () => { ready?: boolean } | null } }).__testHooks__?.getRoundInfo?.();
    return i !== null && i !== undefined && i.ready === true;
  }, undefined, { timeout: 20_000 });
}

test.describe('games-room replay control', () => {
  test('[AC-34] @single-orientation Animal Restaurant: no request bubble; tapping replay repeats the food request and is not a try', async ({ page }, testInfo) => {
    if (testInfo.project.name !== LANDSCAPE) test.skip();
    test.setTimeout(60_000);
    await enterWorldByTap(page, 'profile-a', 'language-house', 'animal-restaurant');
    const info = await waitForRoundReady(page);
    await noPromptBubble(page);
    const replay = await waitForReplay(page);
    expect(replay.game).toBe('restaurant');
    expect(replay.hasArt).toBe(true);
    expect(replay.rect.width).toBeGreaterThan(20);
    expect(replay.rect.height).toBeGreaterThan(20);

    const request = await waitForSpokenLine(page, (l) => l.lineId.startsWith('food.') && l.lang === info.language, 25_000);
    const before = (await getSpokenLines(page)).filter((l) => l.lineId === request.lineId).length;
    const tapsBefore = replay.taps;
    await tapReplay(page);
    await expect.poll(async () => (await getReplayInfo(page))?.taps ?? 0, { timeout: 8_000 }).toBeGreaterThan(tapsBefore);
    await waitForSpokenLine(page, (l) => l.lineId === request.lineId && l.index > request.index, 15_000);
    expect((await getSpokenLines(page)).filter((l) => l.lineId === request.lineId).length).toBeGreaterThan(before);
    const after = await getRoundInfo(page);
    expect(after?.tries).toBe(0);
    expect(after?.correctCount).toBe(0);
    await noPromptBubble(page);
  });

  test('[AC-34] @single-orientation Who\'s Hiding?: no request bubble; tapping replay repeats the request and is not a try or a hint', async ({ page }, testInfo) => {
    if (testInfo.project.name !== LANDSCAPE) test.skip();
    test.setTimeout(60_000);
    await enterWorldByTap(page, 'profile-a', 'nature-lab', 'who-is-hiding', { beforeEnter: () => seedHidingLevel(page, 2) });
    await waitReadyHiding(page);
    await noPromptBubble(page);
    const replay: ReplayInfo = await waitForReplay(page);
    expect(replay.game).toBe('hiding');
    expect(replay.hasArt).toBe(true);

    const request = await waitForSpokenLine(page, (l) => l.lineId.startsWith('hiding.') && !l.lineId.includes('found') && !l.lineId.includes('help') && !l.lineId.includes('hint'), 25_000);
    const lineId = request.lineId;
    const beforeCount = (await getSpokenLines(page)).filter((l) => l.lineId === lineId).length;
    const beforeInfo = await getRoundInfo(page);
    await tapReplay(page);
    await waitForSpokenLine(page, (l) => l.lineId === lineId && l.index > request.index, 15_000);
    expect((await getSpokenLines(page)).filter((l) => l.lineId === lineId).length).toBeGreaterThan(beforeCount);
    const after = await getRoundInfo(page);
    expect(after?.tries).toBe(0);
    expect(after?.hinted ?? false).toBe(false);
    expect(after?.correctCount).toBe(beforeInfo?.correctCount ?? 0);
    await noPromptBubble(page);
    // The replay control is not a bush: a replay must not complete a trial.
    if (after?.choiceCenters && after.correctIndex !== undefined && after.choiceCenters[after.correctIndex]) {
      const c = after.choiceCenters[after.correctIndex];
      await clickGame(page, c.x, c.y);
      await expect(page.locator('[data-testid="star-count"]')).toHaveText(/⭐ 1/, { timeout: 8_000 });
    }
  });
});

// Workshop level 20 "Bonjour, Ville des Surprises !" (docs/specs/workshop-l20.md). Real pointer drags and taps only; the
// ?e2e=1 hooks only READ state (getMysteryEggInfo -> WorkshopL20Info, getSpokenLines, getActiveScenes). The level is entered by
// the preview route `?level=20` (no map building exists for it yet).
import { test, expect, type Page } from '@playwright/test';
import type { WorkshopL20Info } from '../../src/games/mysteryEgg/types';
import { enterMapByTap, getActiveScenes, getSpokenLines, waitForScene } from './helpers/journey';

const LANDSCAPE = 'landscape-1280x800';
type Rect = { x: number; y: number; width: number; height: number };
const centre = (r: Rect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

function landscapeOnly(testInfo: { project: { name: string } }): void {
  if (testInfo.project.name !== LANDSCAPE) test.skip();
}

async function info(page: Page): Promise<WorkshopL20Info | null> {
  return page.evaluate(() => {
    const hooks = (window as unknown as { __testHooks__?: { getMysteryEggInfo: () => unknown } }).__testHooks__;
    const i = hooks?.getMysteryEggInfo() as { scene?: string } | null;
    return (i && i.scene === 'WorkshopL20Scene' ? i : null) as never;
  });
}

async function waitInfo(page: Page, check: (i: WorkshopL20Info) => boolean, message: string, timeout = 40_000): Promise<WorkshopL20Info> {
  const deadline = Date.now() + timeout;
  let last: WorkshopL20Info | null = null;
  for (;;) {
    last = await info(page);
    if (last && check(last)) return last;
    if (Date.now() > deadline) throw new Error(`${message}; last: ${JSON.stringify(last && { phase: last.phase, run: last.run, events: last.events.map((e) => e.id), config: last.config })}`);
    await page.waitForTimeout(100);
  }
}

async function openL20(page: Page): Promise<WorkshopL20Info> {
  await page.goto('./?level=20&e2e=1');
  await waitForScene(page, 'WorkshopL20Scene');
  return waitInfo(page, (i) => i.ready && Boolean(i.rects.playBtn) && Boolean(i.rects.partRamp), 'L20 never became ready');
}

/** A real pointer drag between two page points. */
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

type PartId = 'ramp' | 'domino1' | 'domino2' | 'scissors';
const PART_RECT = { ramp: 'partRamp', domino1: 'partDomino1', domino2: 'partDomino2', scissors: 'partScissors' } as const;

/** Drags a part from where it is onto a socket (both positions read from the hook), then waits until the hook agrees. */
async function dragPartToSocket(page: Page, part: PartId, socketId: string): Promise<WorkshopL20Info> {
  const i = await waitInfo(page, (x) => Boolean(x.rects[PART_RECT[part]]) && x.sockets.some((s) => s.id === socketId), 'part or socket missing');
  const from = centre(i.rects[PART_RECT[part]] as Rect);
  const to = centre(i.sockets.find((s) => s.id === socketId)!.rect);
  await drag(page, from, to);
  // Snapped AND settled: the snap tween (160 ms) has put the part on the socket centre.
  return waitInfo(
    page,
    (x) => {
      const p = x.parts.find((q) => q.id === part);
      const s = x.sockets.find((q) => q.id === socketId);
      return p?.socketId === socketId && Math.abs(p.x - s!.x) < 2 && Math.abs(p.y - s!.y) < 2;
    },
    `${part} never snapped to ${socketId}`,
  );
}

async function tapRect(page: Page, rect: Rect): Promise<void> {
  const c = centre(rect);
  await page.mouse.click(c.x, c.y);
}

async function tapPlay(page: Page): Promise<void> {
  const i = await waitInfo(page, (x) => x.phase === 'build' && Boolean(x.rects.playBtn), 'Play never became tappable');
  await tapRect(page, i.rects.playBtn as Rect);
}

async function placeSolution(page: Page): Promise<void> {
  await dragPartToSocket(page, 'ramp', 'R1');
  await dragPartToSocket(page, 'domino1', 'slot-460');
  await dragPartToSocket(page, 'domino2', 'slot-620');
  await dragPartToSocket(page, 'scissors', 'string-A');
}

const spoken = async (page: Page): Promise<string[]> => (await getSpokenLines(page)).map((l) => l.lineId);

/**
 * AC-09 "which string" beat: right after a lever-tripped-without-goal failure, `vo-he-ws-scissors-which` is requested while the phase
 * is still 'feedback' (before Play comes back at FEEDBACK_MS), and the one-bell / presque line is requested after it.
 */
async function expectWhichStringAtFailBeat(page: Page): Promise<void> {
  // Spoken is read BEFORE the phase: a line already logged and a phase still 'feedback' afterwards means it was logged during feedback.
  let lines: string[] = [];
  await expect.poll(async () => (lines = await spoken(page)).includes('vo-he-ws-scissors-which'), { timeout: 10_000 }).toBe(true);
  expect((await info(page))?.phase, 'the hint was requested only after Play came back').toBe('feedback');
  await expect.poll(async () => (lines = await spoken(page)).filter((id) => id === 'vo-fr-ws-l20-one-bell' || id === 'vo-fr-presque').length, { timeout: 30_000 }).toBeGreaterThan(0);
  const which = lines.indexOf('vo-he-ws-scissors-which');
  const bell = lines.findIndex((id) => id === 'vo-fr-ws-l20-one-bell' || id === 'vo-fr-presque');
  expect(which).toBeGreaterThanOrEqual(0);
  expect(bell).toBeGreaterThan(which);
}

/** [AC-18] Bip's hit is at least 48 CSS px and clears the lever (swing, post, stops), its cord, every part, socket, button and the bunny, at the current viewport. */
async function expectBipClearsMachine(page: Page): Promise<void> {
  const i = await openL20(page);
  const ear = i.rects.robot as Rect;
  expect(Math.min(ear.width, ear.height)).toBeGreaterThanOrEqual(48);
  const overlap = (a: Rect, b: Rect): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  for (const [name, r] of Object.entries(i.rects)) {
    if (name === 'robot' || !r) continue;
    expect(overlap(ear, r as Rect), `robot vs ${name}`).toBe(false);
  }
  // World -> page: the board is a uniform scale plus an offset (letterboxed in portrait), read off two sockets.
  const a = i.sockets.find((s) => s.id === 'R1')!;
  const b = i.sockets.find((s) => s.id === 'string-A')!;
  const k = (centre(b.rect).x - centre(a.rect).x) / (b.x - a.x);
  const toPage = (p: { x: number; y: number }) => ({ x: centre(a.rect).x + (p.x - a.x) * k, y: centre(a.rect).y + (p.y - a.y) * k });
  const hits = (p: { x: number; y: number }): boolean => p.x >= ear.x && p.x <= ear.x + ear.width && p.y >= ear.y && p.y <= ear.y + ear.height;
  const segment = (p: { x: number; y: number }, q: { x: number; y: number }): boolean => {
    for (let t = 0; t <= 100; t++) if (hits(toPage({ x: p.x + ((q.x - p.x) * t) / 100, y: p.y + ((q.y - p.y) * t) / 100 }))) return true;
    return false;
  };
  // The lever: pivot (1125,548), arms 80 long; the right arm swings from 11 deg down to 19 deg up, the left arm mirrors it. Stops and post as in lever.ts.
  const pivot = { x: 1125, y: 548 };
  const rad = (d: number): number => (d * Math.PI) / 180;
  const P0 = { x: 1238, y: 688 };
  for (let d = 11; d >= -19; d -= 1) {
    const tip = { x: pivot.x + 80 * Math.cos(rad(d)), y: pivot.y + 80 * Math.sin(rad(d)) };
    expect(segment(pivot, tip), `right arm at ${d} deg`).toBe(false);
    expect(segment(pivot, { x: pivot.x - (tip.x - pivot.x), y: pivot.y - (tip.y - pivot.y) }), `left arm at ${d} deg`).toBe(false);
    expect(segment(tip, P0), `cord leg at ${d} deg`).toBe(false);
  }
  const tip = { x: pivot.x + 80 * Math.cos(rad(11)), y: pivot.y + 80 * Math.sin(rad(11)) };
  const stop = [tip.x - 11, tip.y + 5, tip.x + 11, tip.y + 15];
  for (const c of [{ x: stop[0], y: stop[1] }, { x: stop[2], y: stop[1] }, { x: stop[0], y: stop[3] }, { x: stop[2], y: stop[3] }]) expect(hits(toPage(c)), 'right stop corner').toBe(false);
  // The cord: P0 -> P1 -> P2 -> the scissors handle.
  const cord = [P0, { x: 1244, y: 72 }, { x: 896, y: 72 }, { x: 880, y: 98 }];
  for (let n = 0; n < cord.length - 1; n++) expect(segment(cord[n], cord[n + 1]), `cord segment ${n}`).toBe(false);
}

test.describe('workshop L20', () => {
  test.setTimeout(90_000);

  test('[AC-10] ?level=20 boots straight into the L20 board: no profile screen, no map, six sleepers, seven typed sockets, four tray parts', async ({ page }) => {
    const i = await openL20(page);
    expect(await getActiveScenes(page)).toContain('WorkshopL20Scene');
    expect(await getActiveScenes(page)).not.toContain('MapScene');
    expect(i.level).toBe(20);
    expect(i.phase).toBe('build');
    expect(i.background).toBe('dawn');
    expect(Object.keys(i.sleepers).sort()).toEqual(['bruno', 'cocopom', 'grandpere', 'moustache', 'pip', 'plume']);
    expect(Object.values(i.sleepers).every((s) => s.state === 'asleep')).toBe(true);
    expect(i.sockets.map((s) => s.id)).toEqual(['R1', 'slot-460', 'slot-500', 'slot-580', 'slot-620', 'string-A', 'string-B']);
    expect(i.partsInTrayCount).toBe(4);
    expect(i.config).toEqual({ ramp: 'none', slots: [], scissors: 'none' });
    expect(i.leverTripped).toBe(false);
    expect(i.scissorsClosed).toBe(false);
    await expect(page.locator('[data-testid="profile-a"]')).toHaveCount(0);
    // The story line is requested at the start.
    await expect.poll(async () => spoken(page)).toContain('vo-fr-ws-l20-story');
  });

  test('[AC-10] slow assets (2.5 s per webp): the board still builds, with no page error (the touch refresh waits for the bunny)', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.route('**/*.webp', async (route) => {
      await new Promise((r) => setTimeout(r, 2500));
      await route.continue().catch(() => undefined);
    });
    await page.goto('./?level=20&e2e=1');
    await waitForScene(page, 'WorkshopL20Scene');
    const i = await waitInfo(page, (x) => x.ready && x.sockets.length === 7 && x.partsInTrayCount === 4, 'slow-asset L20 board never rendered', 60_000);
    expect(i.phase).toBe('build');
    expect(pageErrors).toEqual([]);
  });

  test('[AC-10] the e2e read hook never throws before build(): during a slow load it returns a partial snapshot (not ready, no bunny rect), then the full one', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.route('**/*.webp', async (route) => {
      await new Promise((r) => setTimeout(r, 2500));
      await route.continue().catch(() => undefined);
    });
    await page.goto('./?level=20&e2e=1');
    await waitForScene(page, 'WorkshopL20Scene');
    let partial: WorkshopL20Info | null = null;
    let thrown: string | null = null;
    const deadline = Date.now() + 60_000;
    for (;;) {
      try {
        const i = await info(page);
        if (i && !i.ready && !partial) partial = i;
        if (i?.ready) break;
      } catch (e) {
        thrown = String(e);
      }
      if (Date.now() > deadline) throw new Error('slow-asset L20 board never became ready');
      await page.waitForTimeout(50);
    }
    expect(thrown).toBeNull();
    expect(partial, 'a partial snapshot while the board was still loading').not.toBeNull();
    expect(partial!.ready).toBe(false);
    expect(partial!.rects.bunny).toBeUndefined();
    await waitInfo(page, (x) => x.ready && x.sockets.length === 7 && Boolean(x.rects.bunny), 'full snapshot after the build', 60_000);
    expect(pageErrors).toEqual([]);
  });

  test('[AC-04] @single-orientation the dragged scissors already face left (the board facing), not only after the drop; a dragged unflipped ramp keeps facing right', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    await openL20(page);
    const start = await waitInfo(page, (x) => Boolean(x.rects.partScissors) && Boolean(x.rects.partRamp), 'parts missing');
    const scissorsAt = centre(start.rects.partScissors as Rect);
    await page.mouse.move(scissorsAt.x, scissorsAt.y);
    await page.mouse.down();
    await page.mouse.move(scissorsAt.x + 40, scissorsAt.y - 200, { steps: 8 });
    const mid = await waitInfo(page, (x) => x.parts.find((p) => p.id === 'scissors')!.y < 650, 'the scissors never left the tray');
    expect(mid.parts.find((p) => p.id === 'scissors')!.scaleX, 'scissors scaleX while dragging').toBeLessThan(0);
    await page.mouse.up();
    await waitInfo(page, (x) => x.parts.find((p) => p.id === 'scissors')!.inTray, 'the wrong drop never returned the scissors');
    const rampAt = centre(start.rects.partRamp as Rect);
    await page.mouse.move(rampAt.x, rampAt.y);
    await page.mouse.down();
    await page.mouse.move(rampAt.x + 40, rampAt.y - 200, { steps: 8 });
    const rampMid = await waitInfo(page, (x) => x.parts.find((p) => p.id === 'ramp')!.y < 650, 'the ramp never left the tray');
    expect(rampMid.parts.find((p) => p.id === 'ramp')!.scaleX, 'ramp scaleX while dragging').toBeGreaterThan(0);
    await page.mouse.up();
  });

  test('[AC-18] the Bip tap target clears the lever (plank swing, post, stops), its cord, every part, socket, button and the bunny, and stays at least a 48 CSS px target (both orientations)', async ({ page }) => {
    await expectBipClearsMachine(page);
  });

  test('[AC-22] @single-orientation a real tap on Bip plays the Hebrew goal hint at any time (in the intro and after a part drag); there is no ear button; it is not a ladder step', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    const start = await openL20(page);
    expect(start.rects, 'no ear button rect').not.toHaveProperty('earBtn');
    const robot = start.rects.robot as Rect;
    expect(Math.min(robot.width, robot.height)).toBeGreaterThanOrEqual(48);

    let since = (await getSpokenLines(page)).length;
    await tapRect(page, robot);
    await expect.poll(async () => (await getSpokenLines(page, since)).map((l) => [l.lineId, l.lang]), { timeout: 5000 }).toContainEqual(['vo-he-ws-l20-goal', 'he']);
    // Not a ladder step: nothing counted, no hint appeared.
    const after = (await info(page))!;
    expect(after.failedRuns).toBe(0);
    expect(after.hintsGiven).toBe(0);
    expect(after.hintRung).toBe(0);
    expect(after.hintGlow).toBeNull();

    // Again after a part drag.
    await dragPartToSocket(page, 'ramp', 'R1');
    since = (await getSpokenLines(page)).length;
    await tapRect(page, robot);
    await expect.poll(async () => (await spoken(page)).slice(since), { timeout: 5000 }).toContain('vo-he-ws-l20-goal');
    // The part is still where the child put it (a tap on Bip never picks anything up).
    expect((await info(page))!.parts.find((p) => p.id === 'ramp')!.socketId).toBe('R1');
  });

  test('[AC-08] @single-orientation the intro story line is the real recorded file: the .ogg answers HTTP 200 and the spy logs it as a clip (no chime, no device TTS)', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    const ogg = page.waitForResponse((r) => r.url().endsWith('/audio/mystery-egg/vo-fr-ws-l20-story.ogg'), { timeout: 30_000 });
    await openL20(page);
    const res = await ogg;
    // An <audio> element asks with a Range header, so a healthy static server answers 206 (Partial Content); 200 when it does not.
    expect([200, 206], `HTTP ${res.status()}`).toContain(res.status());
    expect(res.url()).toContain('/kids-app/audio/mystery-egg/vo-fr-ws-l20-story.ogg');
    await expect.poll(async () => (await getSpokenLines(page)).filter((l) => l.lineId === 'vo-fr-ws-l20-story').length).toBeGreaterThan(0);
    const story = (await getSpokenLines(page)).filter((l) => l.lineId === 'vo-fr-ws-l20-story');
    expect(story.every((l) => l.source === 'clip'), JSON.stringify(story)).toBe(true);
    // No placeholder anywhere in the intro so far.
    expect((await getSpokenLines(page)).filter((l) => l.source !== 'clip')).toEqual([]);
  });

  /** The shell of the hash-only launch: what `window.location.assign(<same page>#/workshop/20)` does for the launchQueue consumer. */
  async function launchByHash(page: Page): Promise<void> {
    await page.evaluate(() => { (window as unknown as { __sameDocument?: boolean }).__sameDocument = true; });
    await page.evaluate(() => window.location.assign('#/workshop/20'));
    // The game may not exist yet (profile screen): poll the hook defensively.
    await page.waitForFunction(() => (window as unknown as { __testHooks__?: { getActiveScenes?: () => string[] } }).__testHooks__?.getActiveScenes?.().includes('WorkshopL20Scene') === true, undefined, { timeout: 20_000 });
    await waitInfo(page, (i) => i.ready && Boolean(i.rects.playBtn), 'L20 never became ready after a hash-only launch');
    expect(await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument), 'the page reloaded').toBe(true);
  }

  /** The child sees a clean L20: no profile overlay, no map scene, and a resize brings no world pins back. Both viewports. */
  async function expectCleanL20(page: Page): Promise<void> {
    await expect(page.locator('[data-testid="profile-a"]')).toHaveCount(0);
    await expect(page.locator('.shell-overlay > *')).toHaveCount(0);
    await expect(page.locator('.shell-fullscreen')).toHaveCount(0);
    const scenes = await page.evaluate(() => (window as unknown as { __testHooks__?: { getActiveScenes?: () => string[] } }).__testHooks__?.getActiveScenes?.() ?? []);
    expect(scenes).toContain('WorkshopL20Scene');
    expect(scenes).not.toContain('MapScene');
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await page.waitForTimeout(400);
    await expect(page.locator('.shell-map-pin')).toHaveCount(0);
  }

  test('[AC-23] a hash-only launch target (same page, only the #hash changes) opens L20 from the profile screen: no reload, the profile overlay is gone, no map scene, no pins after a resize', async ({ page }) => {
    await page.goto('./?e2e=1');
    await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
    await launchByHash(page);
    await expectCleanL20(page);
  });

  test('[AC-23] a hash-only launch target opens L20 from the running map: the map scene is stopped, its pins never come back on the L20 board after a resize', async ({ page }) => {
    await enterMapByTap(page, 'profile-a');
    await expect(page.locator('.shell-map-pin').first()).toBeVisible();
    await launchByHash(page);
    await expectCleanL20(page);
  });

  test('[AC-11] @single-orientation without ?level the app boots exactly as before: the profile screen, no L20 scene', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    await page.goto('./?e2e=1');
    await expect(page.locator('[data-testid="profile-a"]')).toBeVisible();
    await expect(page.locator('[data-testid="profile-b"]')).toBeVisible();
    // No game exists yet on the profile screen (the hook is only installed with the Phaser game).
    const scenes = await page.evaluate(() => (window as unknown as { __testHooks__?: { getActiveScenes?: () => string[] } }).__testHooks__?.getActiveScenes?.() ?? []);
    expect(scenes).not.toContain('WorkshopL20Scene');
    expect(scenes).not.toContain('MapScene');
  });

  test('[AC-04] [AC-12] @single-orientation typed sockets: a wrong part springs back with {accepted:false, reason}; the ramp flips by tap; a placed part can be dragged off', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    await openL20(page);
    // A domino on the ramp socket and the scissors on a strip slot spring back to the tray.
    let i = (await info(page))!;
    await drag(page, centre(i.rects.partDomino1 as Rect), centre(i.sockets.find((s) => s.id === 'R1')!.rect));
    i = await waitInfo(page, (x) => x.lastDrop?.part === 'domino1', 'no drop recorded');
    expect(i.lastDrop).toMatchObject({ accepted: false, reason: 'wrong-part' });
    i = await waitInfo(page, (x) => x.parts.find((p) => p.id === 'domino1')!.inTray, 'domino1 never returned to the tray');
    await drag(page, centre(i.rects.partScissors as Rect), centre(i.sockets.find((s) => s.id === 'slot-500')!.rect));
    i = await waitInfo(page, (x) => x.lastDrop?.part === 'scissors', 'no drop recorded');
    expect(i.lastDrop).toMatchObject({ accepted: false, reason: 'wrong-part' });
    await waitInfo(page, (x) => x.parts.find((p) => p.id === 'scissors')!.inTray, 'scissors never returned to the tray');
    // The ramp arrives down-right; a tap on the placed ramp flips it.
    i = await dragPartToSocket(page, 'ramp', 'R1');
    expect(i.lastDrop).toMatchObject({ accepted: true, socketId: 'R1' });
    expect(i.config.ramp).toBe('down-right');
    await tapRect(page, i.rects.partRamp as Rect);
    i = await waitInfo(page, (x) => x.config.ramp === 'down-left', 'the tap never flipped the ramp');
    await tapRect(page, i.rects.partRamp as Rect);
    await waitInfo(page, (x) => x.config.ramp === 'down-right', 'the second tap never flipped it back');
    // A placed part can be dragged back off the board: it returns to the tray and the socket is free again.
    i = (await info(page))!;
    await drag(page, centre(i.rects.partRamp as Rect), { x: 640, y: 600 });
    i = await waitInfo(page, (x) => x.config.ramp === 'none' && x.parts.find((p) => p.id === 'ramp')!.inTray, 'the ramp never returned to the tray');
    expect(i.sockets.find((s) => s.id === 'R1')!.occupiedBy).toBeNull();
  });

  test('[AC-05] [AC-06] [AC-12] [AC-19] the one chain by real drags: ramp down-right, dominoes {460,620}, scissors on A, tap Play -> bell:coco, lever:tripped, snip:A, goal:morning, the town wakes, the egg piece completes the egg', async ({ page }) => {
    await openL20(page);
    await placeSolution(page);
    let i = (await info(page))!;
    expect(i.config).toEqual({ ramp: 'down-right', slots: [460, 620], scissors: 'A' });
    // [AC-05] the scissors sit on the TOP of string A (y 110), under the ceiling, never over the sack, and stay open until the cord pulls them.
    const scissors = i.parts.find((p) => p.id === 'scissors')!;
    expect(scissors.socketId).toBe('string-A');
    expect(Math.abs(scissors.y - 110)).toBeLessThan(2);
    expect(Math.abs(scissors.x - 860)).toBeLessThan(2);
    expect(i.scissorsClosed).toBe(false);
    await tapPlay(page);
    i = await waitInfo(page, (x) => x.run.state !== 'idle', 'the run never started');
    // [AC-05] no snip at Play: nothing is cut while the chain has not reached the lever.
    expect(i.events.map((e) => e.id)).not.toContain('snip:A');
    expect(i.leverTripped).toBe(false);
    expect(i.scissorsClosed).toBe(false);
    // The chain: the small bell stirs the friends (cosmetic), the domino hits the lever, the cord closes the scissors on A.
    i = await waitInfo(page, (x) => x.events.some((e) => e.id === 'snip:A'), 'no snip event', 60_000);
    expect(i.leverTripped).toBe(true);
    await waitInfo(page, (x) => x.scissorsClosed, 'the scissors never closed');
    // [AC-01] one goal, by the right bodies, in the AC time (1.5 x the sim p95 6.5 s, rounded up to 0.5 s = 10 s).
    i = await waitInfo(page, (x) => x.run.state === 'ended', 'the run never ended', 60_000);
    const ids = i.events.map((e) => e.id);
    expect(ids.some((id) => /^bell:coco:dom\d+$/.test(id))).toBe(true);
    expect(ids.filter((id) => id.startsWith('goal:'))).toEqual(['goal:morning']);
    // The order check: bell:coco -> lever:tripped -> snip:A -> goal:morning.
    const at = ['bell:coco:', 'lever:tripped', 'snip:A', 'goal:morning'].map((p) => ids.findIndex((id) => id.startsWith(p)));
    expect(at.every((n) => n >= 0), JSON.stringify(ids)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    const goalStep = i.events.find((e) => e.id === 'goal:morning')!.step;
    expect(goalStep).toBeLessThanOrEqual(10 * 60);
    expect(i.run).toMatchObject({ result: 'win', reason: 'goal' });
    // [AC-06] the finale: everyone awake, the morning background, the egg piece in the nest, Continue.
    i = await waitInfo(page, (x) => x.phase === 'success' && x.eggPieceInNest, 'the finale never reached the nest', 30_000);
    expect(Object.values(i.sleepers).every((s) => s.state === 'awake')).toBe(true);
    expect(i.background).toBe('morning');
    expect(i.eggPiece).toBe(true);
    expect(i.eggLevel).toBe(5);
    expect(i.capybara === 'cheer' || i.capybara === 'idle').toBe(true);
    // The chorus starts once the finale sounds have ended (about 3.3 s after the bell, after the piece landed: AC-25).
    await expect.poll(async () => spoken(page), { timeout: 20_000 }).toContain('vo-fr-ws-l20-bonjour');
    // [AC-26] ONE bravo (the shared Hebrew bravo); the old French success line and the egg-piece line are gone.
    await expect.poll(async () => spoken(page), { timeout: 20_000 }).toContain('vo-he-win-bravo');
    // [AC-19] the win screen: the tray Play button is gone (hidden, not just dimmed) and nothing can start another run.
    i = (await info(page))!;
    expect(i.phase).toBe('success');
    expect(i.rects.playBtn).toBeUndefined();
    i = await waitInfo(page, (x) => Boolean(x.rects.continueBtn), 'Continue never appeared', 20_000);
    expect(i.rects.playBtn).toBeUndefined();
    expect(i.rects.continueBtn).toBeTruthy();
    expect(Math.min((i.rects.continueBtn as Rect).width, (i.rects.continueBtn as Rect).height)).toBeGreaterThanOrEqual(48);
    // Persisted once: the profile's save holds the egg piece.
    const saved = await page.evaluate(() => Object.entries(window.localStorage).filter(([k]) => k.startsWith('kids-app-mystery-egg:')).map(([, v]) => JSON.parse(v)));
    expect(saved.some((s) => s.eggPiece === true)).toBe(true);
  });

  test('[AC-24] [AC-25] [AC-26] the win lands on the morning bell: the town is awake within 2.5 s of the bell, every finale sound has ended before the first line, and the chorus and ONE bravo never overlap', async ({ page }) => {
    // Passive spy on the real audio elements (it never changes playback): every sfx and voice clip's start and end, page time.
    await page.addInitScript(() => {
      const clips: { src: string; start: number; end: number | null }[] = [];
      (window as unknown as { __clips: typeof clips }).__clips = clips;
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
        const src = (this.currentSrc || this.src || '').split('/').pop() ?? '';
        if (src.startsWith('vo-') || src.startsWith('sfx-')) {
          const rec = { src: src.replace(/\.[a-z0-9]+(\?.*)?$/, ''), start: performance.now(), end: null as number | null };
          clips.push(rec);
          const done = (): void => {
            if (rec.end === null) rec.end = performance.now();
          };
          this.addEventListener('ended', done);
          this.addEventListener('pause', done);
        }
        // eslint-disable-next-line prefer-rest-params
        return play.apply(this, arguments as unknown as []);
      };
    });
    await openL20(page);
    await placeSolution(page);
    // Read-only watcher, every frame: when the morning bell rang, the win (phase), every friend awake, Continue.
    await page.evaluate(() => {
      const hooks = (window as unknown as { __testHooks__: { getMysteryEggInfo: () => WorkshopL20Info } }).__testHooks__;
      const at: Record<string, number> = {};
      (window as unknown as { __finale: typeof at }).__finale = at;
      const tick = (): void => {
        const i = hooks.getMysteryEggInfo();
        const now = performance.now();
        if (i) {
          if (at.bell === undefined && i.events.some((e) => e.id.startsWith('bell:morning:'))) at.bell = now;
          if (at.win === undefined && i.phase === 'success') at.win = now;
          if (at.awake === undefined && Object.values(i.sleepers).every((s) => s.state === 'awake')) at.awake = now;
          if (at.continue === undefined && i.rects.continueBtn) at.continue = now;
        }
        if (at.continue === undefined) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const before = (await getSpokenLines(page)).length;
    await tapPlay(page);
    await page.waitForFunction(() => (window as unknown as { __finale: { continue?: number } }).__finale.continue !== undefined, null, { timeout: 60_000 });
    const at = await page.evaluate(() => (window as unknown as { __finale: Record<string, number> }).__finale);
    const i = (await info(page))!;
    // [AC-24] the run ends on the bell step: the win and the wake follow the bell at once (measured 0 s / about 0.9 s at 1180x820; bound 2.5 s).
    expect(i.run).toMatchObject({ result: 'win', reason: 'goal', endStep: i.events.find((e) => e.id === 'goal:morning')!.step });
    expect(at.win - at.bell).toBeLessThanOrEqual(1_000);
    expect(at.awake - at.bell).toBeLessThanOrEqual(2_500);
    // [AC-26] the finale's lines: the chorus, then ONE bravo.
    const finale = (await getSpokenLines(page)).slice(before).map((l) => l.lineId);
    expect(finale).toEqual(['vo-fr-ws-l20-bonjour', 'vo-he-win-bravo']);
    // [AC-25] the clips: no sound is playing when a line starts, no sound starts under a line, and the two lines never overlap.
    await expect.poll(() => page.evaluate(() => (window as unknown as { __clips: { src: string; end: number | null }[] }).__clips.find((c) => c.src === 'vo-he-win-bravo')?.end ?? null), { timeout: 15_000 }).not.toBeNull();
    const clips = (await page.evaluate(() => (window as unknown as { __clips: { src: string; start: number; end: number | null }[] }).__clips)).filter((c) => c.start >= at.bell - 50);
    const lines = clips.filter((c) => c.src.startsWith('vo-'));
    expect(lines.map((c) => c.src)).toEqual(['vo-fr-ws-l20-bonjour', 'vo-he-win-bravo']);
    expect(lines[1].start).toBeGreaterThanOrEqual(lines[0].end!);
    const townWake = clips.find((c) => c.src === 'sfx-ws-town-wake');
    expect(townWake, JSON.stringify(clips.map((c) => c.src))).toBeDefined();
    // (A clip's `ended` event can arrive a few tens of ms after its last sample: 100 ms of slack, far below the 2.4 s sound.)
    for (const line of lines) {
      for (const sfx of clips.filter((c) => c.src.startsWith('sfx-'))) {
        const under = sfx.start < line.end! && (sfx.end ?? Infinity) > line.start + 100;
        expect(under, `${sfx.src} [${Math.round(sfx.start - at.bell)}, ${Math.round((sfx.end ?? NaN) - at.bell)}] plays under ${line.src} [${Math.round(line.start - at.bell)}, ${Math.round(line.end! - at.bell)}] (ms after the bell)`).toBe(false);
      }
    }
  });

  test('[AC-02] @single-orientation scissors on B (the wrong string): the lever trips, the lantern string is cut and the lantern drops, no goal, the "wrong string" marker sits on string B', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    await openL20(page);
    await dragPartToSocket(page, 'ramp', 'R1');
    await dragPartToSocket(page, 'domino1', 'slot-460');
    await dragPartToSocket(page, 'domino2', 'slot-620');
    await dragPartToSocket(page, 'scissors', 'string-B');
    expect((await info(page))!.config).toEqual({ ramp: 'down-right', slots: [460, 620], scissors: 'B' });
    await tapPlay(page);
    const i = await waitInfo(page, (x) => x.run.state === 'ended', 'the run never ended', 60_000);
    const ids = i.events.map((e) => e.id);
    expect(ids).toContain('lever:tripped');
    expect(ids).toContain('snip:B');
    expect(ids).toContain('lantern:floor');
    expect(ids.some((id) => id.startsWith('goal:'))).toBe(false);
    expect(i.run).toMatchObject({ result: 'fail', reason: 'wrong-string' });
    const after = await waitInfo(page, (x) => x.phase === 'feedback', 'no failure feedback', 20_000);
    expect(after.scissorsClosed).toBe(true);
    expect(after.breakPoint).toMatchObject({ kind: 'wrong-string', x: 640, y: 110 });
    await expectWhichStringAtFailBeat(page);
    expect(after.eggPiece).toBe(false);
    expect(after.phase).not.toBe('success');
  });

  test('[AC-09] @single-orientation tapping Bip while a failure chain plays cuts the chain: the goal line follows and NO further fail line is requested', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    await openL20(page);
    await dragPartToSocket(page, 'ramp', 'R1');
    await dragPartToSocket(page, 'domino1', 'slot-460');
    await dragPartToSocket(page, 'domino2', 'slot-620');
    await dragPartToSocket(page, 'scissors', 'string-B');
    await tapPlay(page);
    // The failure chain is [which-string, one-bell]: tap Bip the moment the first line is requested (it is still playing).
    await expect.poll(async () => (await spoken(page)).includes('vo-he-ws-scissors-which'), { timeout: 60_000 }).toBe(true);
    const robot = (await info(page))!.rects.robot as Rect;
    await tapRect(page, robot);
    await expect.poll(async () => (await spoken(page)).lastIndexOf('vo-he-ws-l20-goal') > (await spoken(page)).indexOf('vo-he-ws-scissors-which')).toBe(true);
    // Give a stale chain every chance to ask for its next line (the cut clip settles within a few ms).
    await page.waitForTimeout(2000);
    const lines = await spoken(page);
    const afterTap = lines.slice(lines.lastIndexOf('vo-he-ws-l20-goal') + 1);
    expect(afterTap, 'a stale fail chain asked for another line after the robot tap').toEqual([]);
    expect(lines).not.toContain('vo-fr-ws-l20-one-bell');
    expect(lines).not.toContain('vo-fr-presque');
  });

  // Live regression (QA 2026-11-27): the listed-wrong set {500,580} + ramp down-right + scissors on A won live because Phaser's Matter
  // plugin changed the global resolver constants and the fixed domino stood exactly where the fallen 580 reaches. Real drags only.
  // v5.1: the row stops, so the lever is never hit: no small bell, no cord, no snip, no goal ("lever not hit").
  for (const slots of [[500, 580], [460, 580]]) {
    test(`[AC-02] @single-orientation the distractor set {${slots.join(',')}} + ramp down-right + scissors on A: the row stops, the lever is not hit, nothing is cut, no goal (fail, no win)`, async ({ page }, testInfo) => {
      landscapeOnly(testInfo);
      await openL20(page);
      await dragPartToSocket(page, 'ramp', 'R1');
      await dragPartToSocket(page, 'domino1', `slot-${slots[0]}`);
      await dragPartToSocket(page, 'domino2', `slot-${slots[1]}`);
      await dragPartToSocket(page, 'scissors', 'string-A');
      expect((await info(page))!.config).toEqual({ ramp: 'down-right', slots, scissors: 'A' });
      await tapPlay(page);
      const i = await waitInfo(page, (x) => x.run.state === 'ended', 'the run never ended', 60_000);
      const ids = i.events.map((e) => e.id);
      expect(ids.some((id) => id.startsWith('bell:coco:'))).toBe(false);
      expect(ids).not.toContain('lever:tripped');
      expect(ids.some((id) => id.startsWith('snip:'))).toBe(false);
      expect(ids.some((id) => id.startsWith('goal:'))).toBe(false);
      expect(ids).not.toContain('domino:710:fallen');
      expect(i.run).toMatchObject({ result: 'fail', reason: 'lever-not-hit' });
      const after = await waitInfo(page, (x) => x.phase === 'feedback' || x.phase === 'build', 'no failure feedback', 20_000);
      expect(after.scissorsClosed).toBe(false);
      expect(after.eggPiece).toBe(false);
      expect(after.phase).not.toBe('success');
    });
  }

  // [AC-18] touch targets: every interactive hit rect (the hook's `rects` ARE the hit rects) is at least 48 CSS px on its shortest
  // side at every supported viewport; the viewport is set BEFORE navigation (the board is letterboxed in portrait).
  const VIEWPORTS = [
    { name: 'landscape 1280x800', width: 1280, height: 800 },
    { name: 'landscape 1180x820', width: 1180, height: 820 },
    { name: 'portrait 820x1180', width: 820, height: 1180 },
    { name: 'portrait 800x1280', width: 800, height: 1280 },
  ];
  const shortest = (i: WorkshopL20Info): Array<[string, number]> =>
    Object.entries(i.rects)
      .filter(([, r]) => Boolean(r))
      .map(([k, r]) => [k, Math.min((r as Rect).width, (r as Rect).height)] as [string, number]);
  const expectAllHitsBig = (i: WorkshopL20Info, label: string): number => {
    const sizes = shortest(i);
    expect(sizes.length, `${label}: rects reported`).toBeGreaterThanOrEqual(15);
    const small = sizes.filter(([, v]) => v < 48);
    expect(small, `${label}: hit rects under 48 CSS px`).toEqual([]);
    return Math.min(...sizes.map(([, v]) => v));
  };

  test('[AC-18] every interactive hit rect is at least 48 CSS px in the project viewport, at the start and with the parts placed', async ({ page }, testInfo) => {
    let i = await openL20(page);
    const start = expectAllHitsBig(i, 'start');
    for (const k of ['playBtn', 'robot', 'backBtn', 'bunny', 'partRamp', 'partDomino1', 'partDomino2', 'partScissors', 'socket-R1', 'socket-slot-460', 'socket-string-A']) expect(i.rects[k as keyof typeof i.rects], k).toBeTruthy();
    await placeSolution(page);
    i = (await info(page))!;
    const placed = expectAllHitsBig(i, 'placed');
    testInfo.annotations.push({ type: 'min-hit-css-px', description: `${page.viewportSize()?.width}x${page.viewportSize()?.height}: start ${start.toFixed(1)}, placed ${placed.toFixed(1)}` });
  });

  for (const vp of VIEWPORTS) {
    test(`[AC-18] hit rects at the explicit viewport ${vp.name}: all at least 48 CSS px, also after the parts are placed`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      let i = await openL20(page);
      const start = expectAllHitsBig(i, `${vp.name} start`);
      await placeSolution(page);
      i = (await info(page))!;
      const placed = expectAllHitsBig(i, `${vp.name} placed`);
      // A rotation (or a resize) re-applies the sizes: the next viewport's minimum holds without a reload.
      await page.setViewportSize({ width: vp.height, height: vp.width });
      i = await waitInfo(page, (x) => shortest(x).every(([, v]) => v >= 48) && x.ready, `${vp.name} rotated: hit rects did not grow back to 48 CSS px`, 10_000);
      const rotated = expectAllHitsBig(i, `${vp.name} rotated`);
      testInfo.annotations.push({ type: 'min-hit-css-px', description: `${vp.name}: start ${start.toFixed(1)}, placed ${placed.toFixed(1)}, rotated ${rotated.toFixed(1)}` });
    });
  }

  test('[AC-18] @single-orientation portrait 820x1180: dropping a domino on each strip slot centre lands in that slot, and a press on a placed domino picks the NEAREST centre (slots are 40 px apart)', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    await page.setViewportSize({ width: 820, height: 1180 });
    await openL20(page);
    const slotCentre = async (id: string) => centre((await info(page))!.sockets.find((s) => s.id === id)!.rect);
    // Both dominoes next to each other first (the worst overlap): 500 then 460.
    await dragPartToSocket(page, 'domino2', 'slot-500');
    await dragPartToSocket(page, 'domino1', 'slot-460');
    // A press exactly on the placed 500 picks domino2, a press on 460 picks domino1 (not the neighbour with the overlapping hit).
    await drag(page, centre((await info(page))!.rects.partDomino2 as Rect), await slotCentre('slot-580'));
    let i = await waitInfo(page, (x) => x.parts.find((p) => p.id === 'domino2')?.socketId === 'slot-580', 'domino2 was not the one picked from slot 500');
    expect(i.parts.find((p) => p.id === 'domino1')?.socketId).toBe('slot-460');
    // Every slot centre, one after another, with the other domino standing beside it.
    for (const slot of ['slot-500', 'slot-620', 'slot-500', 'slot-460']) {
      await drag(page, centre((await info(page))!.rects.partDomino1 as Rect), await slotCentre(slot));
      i = await waitInfo(page, (x) => x.parts.find((p) => p.id === 'domino1')?.socketId === slot && x.lastDrop?.accepted === true, `a domino dropped on the centre of ${slot} did not land there`);
      expect(i.lastDrop).toMatchObject({ part: 'domino1', accepted: true, socketId: slot });
      expect(i.parts.find((p) => p.id === 'domino2')?.socketId).toBe('slot-580');
    }
  });

  test('[AC-07] @single-orientation an empty board: Play fails with no win, no buzzer; the capybara mimes and Bip hints; the board resets', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    await openL20(page);
    await tapPlay(page);
    let i = await waitInfo(page, (x) => x.phase === 'feedback', 'no failure feedback', 60_000);
    expect(i.run).toMatchObject({ state: 'ended', result: 'fail', reason: 'lever-not-hit' });
    expect(i.failedRuns).toBe(1);
    expect(i.feedback).toMatchObject({ kind: 'no-bell', capybara: 'facepalm', sfx: null, sleepersFallAsleep: [] });
    expect(i.eggPiece).toBe(false);
    expect(Object.values(i.sleepers).every((s) => s.state === 'asleep')).toBe(true);
    // Nothing reached the lever: no targeted hint on the first failure (the scissors line is for a tripped lever without the goal).
    expect(await spoken(page)).not.toContain('vo-he-ws-scissors-which');
    // Never a win and never a buzzer-like line; the board resets for another try.
    expect(await spoken(page)).not.toEqual(expect.arrayContaining([expect.stringMatching(/buzz|wrong|error/i)]));
    i = await waitInfo(page, (x) => x.phase === 'build', 'the board never reset', 15_000);
    expect(i.eggPiece).toBe(false);
    expect(i.background).toBe('dawn');
  });

  test('[AC-07] [AC-09] @single-orientation no scissors: the cord pulls an empty hook; the small bell had stirred the friends, they fall asleep again, the capybara rings an imaginary bell, the gag and the "which string" hint play', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    await openL20(page);
    await dragPartToSocket(page, 'ramp', 'R1');
    await dragPartToSocket(page, 'domino1', 'slot-460');
    await dragPartToSocket(page, 'domino2', 'slot-620');
    await tapPlay(page);
    let i = await waitInfo(page, (x) => x.phase === 'feedback', 'no failure feedback', 60_000);
    expect(i.run).toMatchObject({ result: 'fail', reason: 'empty-hook' });
    const ids = i.events.map((e) => e.id);
    expect(ids).toContain('lever:tripped');
    expect(ids.some((id) => id.startsWith('snip:'))).toBe(false);
    expect(i.leverTripped).toBe(true);
    expect(i.scissorsClosed).toBe(false);
    expect(i.breakPoint).toMatchObject({ kind: 'empty-hook', x: 860, y: 110 });
    expect(i.feedback).toMatchObject({ kind: 'one-bell', capybara: 'ring', sfx: null });
    expect(i.feedback?.sleepersFallAsleep).toEqual(['moustache', 'bruno', 'cocopom']);
    // The hint starts at the fail beat (while the phase is still 'feedback'), and the one-bell line chains after it.
    await expectWhichStringAtFailBeat(page);
    // They woke, then fell asleep again: asleep -> awake -> asleep.
    i = await waitInfo(page, (x) => x.sleepers.cocopom.history.join('>') === 'asleep>awake>asleep', 'the friends never fell asleep again', 15_000);
    expect(i.sleepers.pip.history).toEqual(['asleep']);
    expect(i.eggPiece).toBe(false);
    expect(i.background).toBe('dawn');
  });

  test('[AC-13] [AC-14] [AC-15] [AC-17] @single-orientation empty board, real Play taps: break-point marker after each failure, the 4th shows the trajectory, the 5th the ramp ghost, the 6th has Bip place the ramp (only)', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(300_000);
    await openL20(page);
    const failOnce = async (n: number): Promise<WorkshopL20Info> => {
      await tapPlay(page);
      // [AC-15] hidden the moment Play is tapped, shown again after the failed run.
      await waitInfo(page, (x) => x.phase === 'playing', 'the run never started');
      const playing = (await info(page))!;
      expect(playing.breakPoint).toBeNull();
      // [AC-17] the trajectory is hidden while a run plays.
      if (n > 4) expect(playing.trajectory?.visible).toBe(false);
      const i = await waitInfo(page, (x) => x.phase === 'feedback' && x.failedRuns === n, `failure ${n} never came`, 90_000);
      expect(i.run).toMatchObject({ result: 'fail', reason: 'lever-not-hit' });
      return i;
    };
    for (const n of [1, 2, 3]) {
      const i = await failOnce(n);
      // [AC-15] the empty board never reached the ramp: the pulsing circle sits on the R1 socket.
      expect(i.breakPoint).toMatchObject({ kind: 'ramp', x: 200, y: 440 });
      expect(i.ghost).toBeNull();
      expect(i.bipPlaced).toEqual([]);
      expect(i.hintRung).toBe(n);
      // [AC-17] no trajectory before the 4th failure.
      expect(i.trajectory).toBeNull();
      await waitInfo(page, (x) => x.phase === 'build', 'the board never reset', 15_000);
    }
    // [AC-17] 4th failure: the dotted trajectory of the empty board (the ball drops straight down from the chute); no ghost yet.
    let i = await failOnce(4);
    expect(i.hintRung).toBe(4);
    expect(i.ghost).toBeNull();
    expect(i.bipPlaced).toEqual([]);
    i = await waitInfo(page, (x) => x.phase === 'build' && x.trajectory?.visible === true, 'the trajectory never showed after the 4th failure', 15_000);
    expect(i.trajectory!.points).toBeGreaterThan(5);
    expect(Math.abs(i.trajectory!.first.x - 200)).toBeLessThan(10);
    expect(i.trajectory!.last.y).toBeGreaterThan(600);
    expect(Math.abs(i.trajectory!.last.x - 200)).toBeLessThan(42);
    const emptyLast = i.trajectory!.last;
    expect(await spoken(page)).not.toContain('vo-he-hint-look');
    // [AC-17] placing the ramp in R1 by a real drag changes the path: its last point moves right (into the cup).
    i = await dragPartToSocket(page, 'ramp', 'R1');
    i = await waitInfo(page, (x) => x.trajectory?.visible === true && x.trajectory.last.x > 280, 'the trajectory never followed the ramp', 10_000);
    expect(i.trajectory!.last.x).toBeGreaterThan(emptyLast.x + 80);
    // Dragging the ramp off puts the empty-board path back.
    await drag(page, centre(i.rects.partRamp as Rect), { x: 640, y: 600 });
    i = await waitInfo(page, (x) => x.config.ramp === 'none' && x.trajectory?.visible === true && Math.abs(x.trajectory.last.x - 200) < 42, 'the trajectory never went back to the empty board', 10_000);
    // [AC-13] 5th failure: the ghost of the ramp (down-right) in R1, the look line (vo-he-hint-look); the trajectory stays on; nothing is placed for her.
    // [AC-15] touching the board hides the marker (a tap on a tray part is enough).
    await tapRect(page, i.rects.partDomino1 as Rect);
    await waitInfo(page, (x) => x.breakPoint === null, 'the marker stayed after a touch');
    i = await failOnce(5);
    expect(i.hintRung).toBe(5);
    expect(i.ghost).toEqual({ part: 'ramp', socketId: 'R1', orientation: 'down-right' });
    expect(i.breakPoint).toMatchObject({ kind: 'ramp' });
    await expect.poll(async () => spoken(page), { timeout: 15_000 }).toContain('vo-he-hint-look');
    i = await waitInfo(page, (x) => x.phase === 'build' && x.trajectory?.visible === true, 'the trajectory did not come back after the run', 15_000);
    expect(i.ghost).not.toBeNull();
    expect(i.bipPlaced).toEqual([]);
    expect(i.partsInTrayCount).toBe(4);
    // [AC-14] 6th failure: Bip places the ramp into R1 (the ONLY part), with its voice; she never pressed Play for it.
    i = await failOnce(6);
    expect(i.hintRung).toBe(6);
    i = await waitInfo(page, (x) => x.bipPlaced.length === 1, 'Bip never placed a part', 15_000);
    expect(i.bipPlaced[0]).toMatchObject({ part: 'ramp', socketId: 'R1', run: 6 });
    i = await waitInfo(page, (x) => x.parts.find((p) => p.id === 'ramp')?.socketId === 'R1' && Math.abs(x.parts.find((p) => p.id === 'ramp')!.x - 200) < 2, 'the ramp never landed in R1');
    expect(i.config).toEqual({ ramp: 'down-right', slots: [], scissors: 'none' });
    expect(i.ghost).toBeNull();
    expect(i.breakPoint).toBeNull();
    expect(i.parts.find((p) => p.id === 'ramp')!.inTray).toBe(false);
    for (const id of ['domino1', 'domino2', 'scissors']) expect(i.parts.find((p) => p.id === id)!.inTray).toBe(true);
    expect(i.partsInTrayCount).toBe(3);
    expect(i.run.state).toBe('ended');
    await expect.poll(async () => spoken(page), { timeout: 15_000 }).toContain('vo-fr-robot-aide');
    // [AC-17] the trajectory stays on with Bip's ramp and follows it.
    i = await waitInfo(page, (x) => x.trajectory?.visible === true && x.trajectory.last.x > 280, 'the trajectory did not follow Bip\'s ramp', 10_000);
  });

  test('[AC-14] @single-orientation Play tapped while Bip\'s part is still sliding in: the slide stops at once, the part sits in its socket and nothing moves after Play', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    test.setTimeout(300_000);
    await openL20(page);
    for (let n = 1; n <= 6; n++) {
      await tapPlay(page);
      await waitInfo(page, (x) => x.phase === 'playing', 'the run never started');
      await waitInfo(page, (x) => x.phase === 'feedback' && x.failedRuns === n, `failure ${n} never came`, 90_000);
      if (n < 6) await waitInfo(page, (x) => x.phase === 'build', `the board never reset after failure ${n}`, 15_000);
    }
    // A tight poll (no sleep): the moment the 700 ms slide starts, tap Play.
    let i: WorkshopL20Info | null = null;
    const deadline = Date.now() + 15_000;
    while (!(i = await info(page)) || i.bipPlaced.length !== 1 || i.phase !== 'build') {
      if (Date.now() > deadline) throw new Error('Bip never started placing a part');
    }
    await tapRect(page, i.rects.playBtn as Rect);
    const after = await waitInfo(page, (x) => x.phase === 'playing', 'Play never started');
    const socket = after.sockets.find((s) => s.id === 'R1')!;
    const ramp = after.parts.find((p) => p.id === 'ramp')!;
    expect(ramp.socketId).toBe('R1');
    expect(Math.abs(ramp.x - socket.x), 'ramp x right after Play').toBeLessThan(2);
    expect(Math.abs(ramp.y - socket.y), 'ramp y right after Play').toBeLessThan(2);
    // And it stays there while the 700 ms slide would still have been running.
    await page.waitForTimeout(800);
    const later = (await info(page))!.parts.find((p) => p.id === 'ramp')!;
    expect(later.x).toBe(ramp.x);
    expect(later.y).toBe(ramp.y);
  });
});

// In-level controls at 768x1024 (workshop-features AC-19): the Bip hit (the 48 CSS px floor, nudged inside the board) still clears the lever and cord.
test.describe('workshop L20: Bip hit clearance at 768x1024', () => {
  test.use({ viewport: { width: 768, height: 1024 } });
  test('[AC-18] @single-orientation at 768x1024 the Bip tap target (at least 48 CSS px) clears the lever (plank swing, post, stops), its cord, every part, socket, button and the bunny', async ({ page }, testInfo) => {
    landscapeOnly(testInfo);
    await expectBipClearsMachine(page);
  });
});

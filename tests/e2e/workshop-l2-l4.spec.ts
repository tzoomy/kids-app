// Workshop levels, data-driven (docs/specs/workshop-l2-l4.md AC-10..AC-14). Real taps and real pointer drags only; the ?e2e=1 hooks read state
// (getMysteryEggInfo, getSpokenLines, getActiveScenes) or seed the persisted resume level (seedMysteryEggProgress) before the hub is
// entered again by taps. Every level is entered from the Workshop hub, never through goToScreen; ?level=N is only checked as a preview.
import { readdirSync, readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { enterHomeByTap, getActiveScenes, getSpokenLines, waitForScene, type PageRect } from './helpers/journey';

const LANDSCAPE = 'landscape-1280x800';

// Every registered level, read from the configs on disk (the e2e runner cannot evaluate Vite's import.meta.glob).
interface LevelConfig {
  id: number;
  placement: { mode: string };
  solutions: Array<Record<string, { part: string; variant?: string }>>;
  decor: { scene: { tray: Array<{ id: string; kind: string; startFlipped?: boolean }>; reward?: { art: string } } };
}
const LEVELS_DIR = new URL('../../src/content/workshop-levels/', import.meta.url);
const LEVEL_CONFIGS = readdirSync(LEVELS_DIR)
  .filter((f) => /^l\d+\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(new URL(f, LEVELS_DIR), 'utf8')) as LevelConfig)
  .sort((a, b) => a.id - b.id);
const LAST_LEVEL = LEVEL_CONFIGS[LEVEL_CONFIGS.length - 1].id;
/** The levels after the hand-written L1-L4 steps of the journey: played from their own config. */
const LATER_LEVELS = LEVEL_CONFIGS.filter((c) => c.id > 4);
/** The levels whose finale flies a gift to Bip (L3's whisk and the group gifts at L6/12/18/24/30). */
const GIFT_LEVELS = new Set(LEVEL_CONFIGS.filter((c) => c.decor.scene.reward).map((c) => c.id));

function skipIfNotLandscape(testInfo: { project: { name: string } }): void {
  if (testInfo.project.name !== LANDSCAPE) test.skip();
}

interface Info {
  scene: string;
  ready: boolean;
  phase: string;
  slotFilled?: boolean;
  failedRuns?: number;
  markersVisible?: boolean;
  hintRung?: number;
  hintGlow?: string | null;
  ghost?: { part: string; socketId: string; orientation: string } | null;
  sockets?: Array<{ id: string; type: string; markerVisible: boolean; occupiedBy: string | null; glowing: boolean }>;
  parts?: Array<{ id: string; kind: string; x: number; y: number; angle: number; socketId: string | null; flipped: boolean }>;
  placement?: Record<string, { part: string; variant?: string; at?: { x: number; y: number } }>;
  run?: { state: string; result: string | null; reason: string | null };
  events?: Array<{ id: string }>;
  sleeper?: string;
  level?: number;
  /** The gift has landed on Bip (true only after the real landing). */
  reward?: boolean;
  rects: Record<string, PageRect | undefined>;
  map?: { workshopLevel: number; picker?: PickerState };
  /** The end screen's picker (Play opened it). */
  picker?: PickerState;
}

interface PickerState {
  levels: number[];
  resume: number | null;
  page: number;
  pages: number;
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

/** Page px of a board point (the board is 1280x800, letterboxed in the canvas): from two socket rects of the snapshot. */
async function boardToPage(page: Page, board: { x: number; y: number }): Promise<{ x: number; y: number }> {
  return page.evaluate(({ x, y }) => {
    const canvas = document.querySelector('#game-root canvas') as HTMLCanvasElement;
    const r = canvas.getBoundingClientRect();
    const s = Math.min(r.width / 1280, r.height / 800);
    return { x: r.left + (r.width - 1280 * s) / 2 + x * s, y: r.top + (r.height - 800 * s) / 2 + y * s };
  }, board);
}

/** Drags a tray part (by its rect) to a socket's drop-zone centre. */
async function dragPartToSocket(page: Page, partId: string, socketId: string): Promise<Info> {
  const i = await waitInfo(page, (x) => x.phase === 'build' && Boolean(x.rects[`part-${partId}`]) && Boolean(x.rects[`socket-${socketId}`]), `part-${partId} / socket-${socketId} never appeared`);
  await drag(page, centre(i.rects[`part-${partId}`] as PageRect), centre(i.rects[`socket-${socketId}`] as PageRect));
  // L1-L13 snap to the slot (the magnet is on); L14-L30 have no magnet (PR #237): the part stays on a free socket and counts as the slot.
  return waitInfo(page, (x) => Boolean(x.parts?.find((p) => p.id === partId)?.socketId) && x.placement?.[socketId] !== undefined, `${partId} did not land in ${socketId}`);
}

/** Places a level's first official solution by drags, with a flip tap when the part arrives the other way. Socket placements only. */
async function placeSolution(page: Page, level: LevelConfig): Promise<void> {
  const used = new Set<string>();
  for (const [socketId, want] of Object.entries(level.solutions[0])) {
    const free = level.decor.scene.tray.filter((t) => t.kind === want.part && !used.has(t.id));
    const part = free.find((t) => Boolean(t.startFlipped) === (want.variant === 'down-left')) ?? free[0];
    expect(part, `L${String(level.id)}: no tray part for ${want.part} in ${socketId}`).toBeDefined();
    used.add(part.id);
    // In `sockets` mode a part can only rest on a socket, so the child must be able to see it before the first drop (L13 sprang every drop back with hidden markers).
    if (level.placement.mode === 'sockets') {
      const seen = await waitInfo(page, (x) => x.phase === 'build' && Boolean(x.sockets?.some((s) => s.id === socketId)), `socket ${socketId} never appeared`);
      expect(seen.sockets?.find((s) => s.id === socketId)?.markerVisible, `L${String(level.id)}: socket ${socketId} marker must be visible before the first drop`).toBe(true);
    }
    const placed = await dragPartToSocket(page, part.id, socketId);
    if (want.variant && placed.placement?.[socketId]?.variant !== want.variant) {
      await tap(page, `part-${part.id}`);
      await waitInfo(page, (i) => i.placement?.[socketId]?.variant === want.variant, `the tap did not flip ${part.id}`);
    }
  }
}

async function hubReady(page: Page): Promise<Info> {
  const deadline = Date.now() + 40_000;
  for (;;) {
    const i = await info(page);
    if (i?.scene === 'MysteryEggScene' && i.ready && i.phase === 'map') return i;
    if (i?.scene === 'MysteryEggScene' && i.ready && (i.phase === 'intro' || i.phase === 'entry') && i.rects.skipBtn) await tap(page, 'skipBtn');
    if (Date.now() > deadline) throw new Error(`the hub never became interactive; last info: ${JSON.stringify(i)}`);
    await page.waitForTimeout(100);
  }
}

/** The picker's state from either screen's snapshot (the map's `map.picker`, the end screen's `picker`). */
const pickerOf = (i: Info): PickerState | undefined => i.map?.picker ?? i.picker;

/** In the open picker: pages to the card of `level` by real taps on the arrows (6 levels per page), then taps the card. */
async function pickLevelInPicker(page: Page, level: number): Promise<void> {
  const want = Math.ceil(level / 6);
  for (let step = 0; step < 8; step++) {
    const i = await waitInfo(page, (x) => Boolean(x.rects.pickerHome) && pickerOf(x) !== undefined, 'the level picker never showed');
    const p = pickerOf(i) as PickerState;
    if (p.page === want) {
      await tap(page, `pickerLevel-${String(level)}`);
      return;
    }
    await tap(page, p.page < want ? 'pickerNext' : 'pickerPrev');
    await waitInfo(page, (x) => pickerOf(x)?.page !== p.page && Boolean(x.rects.pickerHome), 'the picker page never turned');
  }
  throw new Error(`never reached the picker page of level ${String(level)}`);
}

/**
 * On the hub: skips the intro / entry slides, taps the Workshop world once and waits for `scene` to be ready. From the first win on the
 * Workshop opens the level picker (home-workshop AC-25): the helper taps the wanted level's card (the resume level's page opens first).
 * `atPicker` returns as soon as the picker shows, without picking.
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
      if (wanted && !picked) {
        picked = true;
        await pickLevelInPicker(page, Number(wanted[1]));
      }
    } else if (i?.scene === 'MysteryEggScene' && i.ready && i.phase === 'map' && !tapped && i.rects['world-workshop']) {
      tapped = true;
      await tap(page, 'world-workshop');
    }
    if (Date.now() > deadline) throw new Error(`${scene} never opened; last info: ${JSON.stringify(i)}`);
    await page.waitForTimeout(100);
  }
}

/** Enters the hub by taps with the Workshop resume level seeded, then opens the Workshop (the pack level) by a tap. */
async function enterLevelByTap(page: Page, level: number): Promise<Info> {
  await enterHomeByTap(page, 'profile-a');
  await page.evaluate((workshopLevel) => {
    (window as unknown as { __testHooks__: { seedMysteryEggProgress: (s: { v: 2; workshopLevel: number }) => void } }).__testHooks__.seedMysteryEggProgress({ v: 2, workshopLevel });
  }, level);
  await enterHomeByTap(page, 'profile-a');
  return openWorkshopByTap(page, `WorkshopL${String(level)}Scene`);
}

/**
 * After Continue: the hub shows the new resume level, and so does a reload (the stored per-profile level), from which the Workshop
 * opens `scene` by a tap.
 */
async function resumeAfterWin(page: Page, level: number, scene: string): Promise<Info> {
  await tap(page, 'continueBtn');
  await waitForScene(page, 'MysteryEggScene');
  expect((await hubReady(page)).map?.workshopLevel, 'the hub after Continue').toBe(level);
  await enterHomeByTap(page, 'profile-a');
  expect((await hubReady(page)).map?.workshopLevel, 'the hub after a reload').toBe(level);
  return openWorkshopByTap(page, scene);
}

async function playAndWin(page: Page): Promise<void> {
  await tap(page, 'playBtn');
  const won = await waitInfo(page, (i) => i.phase === 'success' && Boolean(i.rects.continueBtn), 'the level was never won', 45_000);
  // [AC-18] On a gift level Continue appears only after the gift has landed on Bip (real clip lengths, real tween): `reward` never goes back
  // to false, so it must already be true in the first snapshot that shows Continue.
  if (won.level !== undefined) expect(won.reward, `L${String(won.level)}: reward before Continue`).toBe(GIFT_LEVELS.has(won.level));
}

async function playAndFail(page: Page, failedRuns: number): Promise<Info> {
  await tap(page, 'playBtn');
  return waitInfo(page, (i) => i.phase === 'build' && i.failedRuns === failedRuns, `failed run ${String(failedRuns)} never came back to build`, 45_000);
}

const spoken = async (page: Page): Promise<string[]> => (await getSpokenLines(page)).map((l) => l.lineId);

test.describe('workshop level pack', () => {
  test('[AC-10] [AC-18] @single-orientation journey by taps (gift levels L3, L6, L12, L18, L24, L30: the gift has landed on Bip before Continue shows): L1 (ramp to S1) -> L2 (↘ ramp to S1) -> L3 (ramp to A, flipped by a tap) -> L4 (plank on P1) -> every later level (its config solution) -> the end screen; each win moves the resume level and a reload resumes there', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(300_000 + 60_000 * LATER_LEVELS.length);
    await enterHomeByTap(page, 'profile-a');
    expect((await hubReady(page)).map?.workshopLevel).toBe(1);

    // L1 (the data-driven placeholder config) by real taps: its one ↘ ramp into S1.
    await openWorkshopByTap(page, 'WorkshopL1Scene');
    await dragPartToSocket(page, 'ramp1', 'S1');
    await playAndWin(page);

    // L2 (resume level 2, also after a reload): the ↘ ramp (ramp1) into S1.
    await resumeAfterWin(page, 2, 'WorkshopL2Scene');
    expect(await getActiveScenes(page)).not.toContain('WorkshopL1Scene');
    const l2 = await dragPartToSocket(page, 'ramp1', 'S1');
    expect(l2.placement?.S1).toMatchObject({ part: 'ramp', variant: 'down-right' });
    await playAndWin(page);
    await waitInfo(page, (i) => i.sleeper === 'awake', 'Monsieur Moustache never woke');
    await expect.poll(() => spoken(page), { timeout: 15_000 }).toContain('vo-fr-ws-l02-farine');

    // L3 (resume level 3): the ramp arrives ↙; into A, then a tap flips it to ↘.
    await resumeAfterWin(page, 3, 'WorkshopL3Scene');
    const placed = await dragPartToSocket(page, 'ramp', 'A');
    expect(placed.placement?.A).toMatchObject({ part: 'ramp', variant: 'down-left' });
    await tap(page, 'part-ramp');
    await waitInfo(page, (i) => i.placement?.A?.variant === 'down-right', 'the tap did not flip the ramp');
    await playAndWin(page);
    await expect.poll(() => spoken(page), { timeout: 15_000 }).toContain('vo-fr-ws-l03-debout');

    // L4 (resume level 4): the plank stands on P1.
    await resumeAfterWin(page, 4, 'WorkshopL4Scene');
    await dragPartToSocket(page, 'plank', 'P1');
    // The plank turns upright in the place() tween (160 ms).
    await waitInfo(page, (i) => i.parts?.find((p) => p.id === 'plank')?.angle === 90, 'the plank never stood up on P1');
    await playAndWin(page);
    await expect.poll(() => spoken(page), { timeout: 15_000 }).toContain('vo-fr-ws-l04-colis');

    // Any level registered after L4, in order.
    for (const level of LATER_LEVELS) {
      await resumeAfterWin(page, level.id, `WorkshopL${String(level.id)}Scene`);
      await placeSolution(page, level);
      await playAndWin(page);
    }

    // A win of the last level finishes the Workshop: the hub (also after a reload) opens the "you finished" end screen, never that
    // level again; its home button goes back to the hub, and its Play opens the level picker over every level, where the last level's
    // card replays it (win: nothing moves, Continue: the hub).
    await resumeAfterWin(page, LAST_LEVEL, 'WorkshopFinishedScene');
    expect(await getActiveScenes(page)).not.toContain(`WorkshopL${String(LAST_LEVEL)}Scene`);
    // The end screen keeps the HUD-sized home (58 CSS px, not a big top-centre disc) and shows a Play pill (>= 60 CSS px tall) to replay.
    const fin = await waitInfo(page, (i) => Boolean(i.rects.homeBtn && i.rects.playBtn), 'the end screen shows no home and Play');
    expect([Math.round(fin.rects.homeBtn?.width ?? 0), (fin.rects.playBtn?.height ?? 0) >= 59]).toEqual([58, true]);
    // Play opens the picker over every level (page 1, no glowing card); Home and Play are off meanwhile; its home disc closes it again.
    await tap(page, 'playBtn');
    const open = await waitInfo(page, (i) => Boolean(i.rects.pickerHome && i.picker), 'Play did not open the level picker');
    expect(open.picker).toMatchObject({ levels: LEVEL_CONFIGS.map((c) => c.id), resume: null, page: 1 });
    expect([open.rects.homeBtn, open.rects.playBtn], 'Home and Play stay off while the picker shows').toEqual([undefined, undefined]);
    await tap(page, 'pickerHome');
    await waitInfo(page, (i) => Boolean(i.rects.homeBtn && i.rects.playBtn) && i.picker === undefined, 'the picker did not close');
    // The picker's last card replays the level just finished (not level 1): its win changes nothing, and its Continue goes to the hub.
    await tap(page, 'playBtn');
    await pickLevelInPicker(page, LAST_LEVEL);
    await waitForScene(page, `WorkshopL${String(LAST_LEVEL)}Scene`);
    await placeSolution(page, LEVEL_CONFIGS[LEVEL_CONFIGS.length - 1]);
    await playAndWin(page);
    await tap(page, 'continueBtn');
    await waitForScene(page, 'MysteryEggScene');
    expect((await hubReady(page)).map?.workshopLevel).toBe(LAST_LEVEL);
    await openWorkshopByTap(page, 'WorkshopFinishedScene');
    await tap(page, 'homeBtn');
    await waitForScene(page, 'MysteryEggScene');
  });

  test('[AC-10] @single-orientation a fresh load with the saved resume level 4 opens the picker on the hub tap (levels 1-4, L4 the next card) and its L4 card opens L4 (never L2)', async ({ page }) => {
    test.setTimeout(120_000);
    // Learn the profile's storage key (the seed hook writes it), then store the exact shape a returning child's phone holds.
    await enterHomeByTap(page, 'profile-a');
    await page.evaluate(() => (window as unknown as { __testHooks__: { seedMysteryEggProgress: (s: { v: 2; workshopLevel: number }) => void } }).__testHooks__.seedMysteryEggProgress({ v: 2, workshopLevel: 2 }));
    const keys = await page.evaluate(() => Object.keys(window.localStorage).filter((k) => k.startsWith('kids-app-mystery-egg:')));
    expect(keys).toHaveLength(1);
    await page.evaluate((k) => window.localStorage.setItem(k, JSON.stringify({ v: 2, workshopLevel: 4 })), keys[0]);
    await enterHomeByTap(page, 'profile-a');
    expect((await hubReady(page)).map?.workshopLevel).toBe(4);
    const open = await openWorkshopByTap(page, 'WorkshopL4Scene', { atPicker: true });
    expect(open.phase).toBe('picker');
    expect(open.map?.picker).toEqual({ levels: [1, 2, 3, 4], resume: 4, page: 1, pages: 1 });
    expect(open.rects['pickerPrev'], 'one page: no arrows').toBeUndefined();
    expect(open.rects['pickerNext']).toBeUndefined();
    await tap(page, 'pickerLevel-4');
    await waitForScene(page, 'WorkshopL4Scene');
    expect(await getActiveScenes(page)).not.toContain('WorkshopL2Scene');
  });

  test('[AC-10] @single-orientation ?level=2 / ?level=3 previews won on the profile at the resume level never move it: the resume level stays 2 and the plain URL opens L2 (the older girl\'s profile is the preview profile)', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(240_000);
    // L1 by real taps on profile-b (age 5, the profile the preview routes play with): the resume level is now 2.
    await enterHomeByTap(page, 'profile-b');
    await openWorkshopByTap(page, 'WorkshopL1Scene');
    await dragPartToSocket(page, 'ramp1', 'S1');
    await playAndWin(page);
    const resume = () =>
      page.evaluate(() => Object.values(Object.fromEntries(Object.keys(window.localStorage).filter((k) => k.startsWith('kids-app-mystery-egg:')).map((k) => [k, JSON.parse(window.localStorage.getItem(k) ?? '{}').workshopLevel ?? null]))));
    await expect.poll(resume).toEqual([2]);

    // The preview of the resume level, won by taps: nothing is saved. Then the preview of L3 (the next one), also won.
    await page.goto('./?level=2&e2e=1');
    await waitInfo(page, (i) => i.scene === 'WorkshopL2Scene' && i.phase === 'build', 'the L2 preview never opened');
    await dragPartToSocket(page, 'ramp1', 'S1');
    await playAndWin(page);
    await page.waitForTimeout(500);
    expect(await resume(), 'a won ?level=2 preview must not move the resume level').toEqual([2]);
    await page.goto('./?level=3&e2e=1');
    await waitInfo(page, (i) => i.scene === 'WorkshopL3Scene' && i.phase === 'build', 'the L3 preview never opened');
    await dragPartToSocket(page, 'ramp', 'A');
    await tap(page, 'part-ramp');
    await waitInfo(page, (i) => i.placement?.A?.variant === 'down-right', 'the tap did not flip the ramp');
    await playAndWin(page);
    await page.waitForTimeout(500);
    expect(await resume(), 'a won ?level=3 preview must not move the resume level').toEqual([2]);

    // The plain URL: the hub's resume level is still 2 and the Workshop opens L2.
    await enterHomeByTap(page, 'profile-b');
    expect((await hubReady(page)).map?.workshopLevel).toBe(2);
    await openWorkshopByTap(page, 'WorkshopL2Scene');
  });

  test('[AC-11] @single-orientation L2 wrong placement and hints by taps: ↙ in S1 -> the pot and the hint line; 2nd failure -> glow + ghost; a tap on Bip speaks the hint; markers from the first frame', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(180_000);
    const start = await enterLevelByTap(page, 2);
    expect(start.markersVisible).toBe(true);
    expect(start.sockets?.filter((s) => s.type === 'ramp').map((s) => [s.id, s.markerVisible])).toEqual([['S1', true], ['S2', true]]);

    await dragPartToSocket(page, 'ramp2', 'S1');
    const first = await playAndFail(page, 1);
    expect(first.run?.reason).toBe('pot');
    expect(first.events?.some((e) => e.id.startsWith('basket:pot:'))).toBe(true);
    expect(first.hintRung).toBe(1);
    expect(first.hintGlow).toBeNull();
    await expect.poll(() => spoken(page), { timeout: 15_000 }).toContain('vo-fr-ws-l02-hint');

    const second = await playAndFail(page, 2);
    expect(second.hintRung).toBe(2);
    expect(second.hintGlow).toBe('S1');
    expect(second.ghost).toEqual({ part: 'ramp1', socketId: 'S1', orientation: 'down-right' });
    await expect.poll(() => spoken(page), { timeout: 15_000 }).toContain('vo-fr-robot-regarde');

    const before = (await getSpokenLines(page)).length;
    await tap(page, 'robot');
    await expect.poll(async () => (await getSpokenLines(page, before)).map((l) => l.lineId), { timeout: 10_000 }).toContain('vo-fr-ws-l02-hint');
    // The help ladder: French, French, then Hebrew from the 3rd tap on.
    for (const id of ['vo-fr-robot-help-slot', 'vo-he-ws-l02-hint']) {
      const mark = (await getSpokenLines(page)).length;
      await tap(page, 'robot');
      await expect.poll(async () => (await getSpokenLines(page, mark)).map((l) => l.lineId), { timeout: 10_000 }).toContain(id);
    }
  });

  test('[AC-11] @single-orientation L4 the plank on P2 fails; the ramp is never P3\'s part', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(150_000);
    await enterLevelByTap(page, 4);
    const i = await waitInfo(page, (x) => x.phase === 'build' && Boolean(x.rects['part-ramp']) && Boolean(x.rects['socket-P3']), 'L4 build never ready');
    await drag(page, centre(i.rects['part-ramp'] as PageRect), centre(i.rects['socket-P3'] as PageRect));
    // L4 has the far-drop shape (free mode, PR #237): P3 takes the plank only, so the ramp is not P3's part; it stays where it was dropped.
    await waitInfo(page, (x) => (x.parts?.find((p) => p.id === 'ramp')?.socketId ?? '').startsWith('ramp-free') && x.placement?.P3 === undefined, 'the ramp became P3\'s part');
    await dragPartToSocket(page, 'plank', 'P2');
    const failed = await playAndFail(page, 1);
    expect(failed.run?.result).toBe('fail');
    await expect.poll(() => spoken(page), { timeout: 15_000 }).toContain('vo-fr-ws-l04-hint');
  });

  test('[AC-12] @single-orientation L15 (free since PR #237; L1-L3 are sockets levels) free drop by taps: away from the slot the ramp stays where it was dropped; near A it stays too (no magnet)', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(150_000);
    const i = await enterLevelByTap(page, 15);
    const freeSpot = { x: 640, y: 200 };
    await drag(page, centre(i.rects['part-ramp'] as PageRect), await boardToPage(page, freeSpot));
    const free = await waitInfo(page, (x) => Boolean(x.parts?.find((p) => p.id === 'ramp')?.socketId), 'the free drop was refused');
    const sock = free.parts?.find((p) => p.id === 'ramp')?.socketId as string;
    expect(sock.startsWith('ramp-')).toBe(true);
    const at = free.placement?.A?.at; // the free socket counts as the typed slot A (canonicalFreePlacement, AC-31)
    expect(Math.abs((at?.x ?? 0) - freeSpot.x)).toBeLessThan(6);
    expect(Math.abs((at?.y ?? 0) - freeSpot.y)).toBeLessThan(6);

    const j = await waitInfo(page, (x) => Boolean(x.rects['part-ramp']), 'the placed ramp is not tappable');
    await drag(page, centre(j.rects['part-ramp'] as PageRect), await boardToPage(page, { x: 175, y: 270 }));
    // No magnet on L14-L30 (PR #237): a drop near A stays where it was dropped too, and still counts as A.
    const near = await waitInfo(page, (x) => Math.abs((x.placement?.A?.at?.x ?? 0) - 175) < 6 && Math.abs((x.placement?.A?.at?.y ?? 0) - 270) < 6, 'the drop near A did not stay where it was dropped');
    expect((near.parts?.find((p) => p.id === 'ramp')?.socketId ?? '').startsWith('ramp-')).toBe(true);
  });

  test('[AC-13] @single-orientation ?level=2, 3, 4 open the matching scene and leave every stored resume level unchanged', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(120_000);
    await enterHomeByTap(page, 'profile-a');
    await hubReady(page);
    const resumePoints = () =>
      page.evaluate(() =>
        Object.fromEntries(
          Object.keys(window.localStorage)
            .filter((k) => k.startsWith('kids-app-mystery-egg:'))
            .map((k) => [k, JSON.parse(window.localStorage.getItem(k) ?? '{}').workshopLevel ?? null]),
        ),
      );
    const before = await resumePoints();
    for (const n of [2, 3, 4]) {
      await page.goto(`./?level=${String(n)}&e2e=1`);
      await waitForScene(page, `WorkshopL${String(n)}Scene`, 30_000);
      await waitInfo(page, (i) => i.scene === `WorkshopL${String(n)}Scene` && i.ready, `L${String(n)} preview never got ready`);
      expect(await getActiveScenes(page)).not.toContain('MysteryEggScene');
    }
    expect(await resumePoints()).toEqual(before);
  });

  test('[AC-14] L2 loads and is playable in this orientation: the ↘ ramp to S1, Play, win', async ({ page }) => {
    test.setTimeout(150_000);
    await enterLevelByTap(page, 2);
    await dragPartToSocket(page, 'ramp1', 'S1');
    await playAndWin(page);
  });
});

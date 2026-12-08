// Shared Playwright helpers for real-tap journeys (docs/PROCESS.md section 4).
// Not a test file: Playwright only runs *.spec.ts / *.test.ts, so this folder is never collected.
// Hooks are used only to READ state (hit rectangles, round info, speech log) or to seed it.
import { test, type Page } from '@playwright/test';
import type { SortingInfo } from '../../../src/games/sorting/types';
import type { WordTrainInfo } from '../../../src/games/wordTrain/wordTrainTypes';
import type { ShadowInfo } from '../../../src/games/hiding/shadowTypes';
import type { SuitcaseInfo } from '../../../src/games/travelSuitcase/suitcaseTypes';
import type { PotionInfo } from '../../../src/games/potionLab/potionTypes';
import type { SinkFloatInfo } from '../../../src/games/sinkFloat/sinkFloatTypes';
import type { MagnetInfo } from '../../../src/games/magicMagnet/magnetTypes';
import type { LetterMonsterInfo } from '../../../src/games/letterMonster/letterMonsterTypes';
import type { BalloonInfo } from '../../../src/games/balloon/types';
import type { NumberBridgeInfo } from '../../../src/games/numberBridge/numberBridgeTypes';
import type { SeedFlowerInfo } from '../../../src/games/seedFlower/seedFlowerTypes';
import type { HabitatInfo } from '../../../src/games/habitat/types';
import type { WardrobeInfo, WardrobeSeed } from '../../../src/games/wardrobe/wardrobeTypes';

/**
 * Marks the running test expected-fail in the given Fold projects: expected until the screen-vs-viewport layout fix PR merges
 * (the game is sized from the Fold's stale `window.screen`). Once it merges these tests pass, which Playwright reports as a
 * failure: delete this helper and every call.
 */
export function failsUntilViewportFix(...projects: string[]): void {
  test.fail(projects.includes(test.info().project.name), 'expected until the screen-vs-viewport layout fix PR merges');
}

export type { SortingInfo, WordTrainInfo, ShadowInfo, PotionInfo, SinkFloatInfo, MagnetInfo, LetterMonsterInfo, BalloonInfo, NumberBridgeInfo, SeedFlowerInfo, HabitatInfo, SuitcaseInfo, WardrobeInfo, WardrobeSeed };

export type ProfileTestId = 'profile-a' | 'profile-b';

/** Game scenes by game id (see src/games and src/worlds/MapScene.ts). */
export const GAME_SCENE: Record<string, string> = {
  'animal-restaurant': 'RestaurantScene',
  'kitchen-orchestra': 'OrchestraScene',
  'letter-monster': 'LetterMonsterScene',
  'travel-suitcase': 'SuitcaseScene',
  bubbles: 'BubblesScene',
  // Nature Lab opens a picker: Who's Hiding?, Seed to Flower, Who Lives Here?, then Shadow Match.
  'who-is-hiding': 'HidingScene',
  'seed-to-flower': 'SeedFlowerScene',
  'who-lives-here': 'HabitatScene',
  'shadow-match': 'ShadowScene',
  'leisure-colouring': 'ColouringScene',
  // Number Garden opens a station trail (Sorting Beds, Balloon Pop, Picnic Train, Number Bridge); Sorting Beds is its default card.
  'sorting-beds': 'SortingScene',
  'word-train': 'WordTrainScene',
  // Sticker Board is the only Art Studio game, so the building opens it directly (worldEntry kind "direct").
  'sticker-board': 'StickerBoardScene',
  'memory-game': 'MemoryScene',
  'balloon-pop': 'BalloonScene',
  'picnic-train': 'PicnicScene',
  'number-bridge': 'NumberBridgeScene',
  'potion-lab': 'PotionScene',
  'sink-or-float': 'SinkFloatScene',
  'magic-magnet': 'MagnetScene',
};

/**
 * Entry game of each direct-entry world: a world with exactly one registered game opens it directly
 * (docs/specs/station-trail.md AC-10, pending Maor decision). Art Studio is open and its only game is
 * Sticker Board. Leisure Corner is listed here so a default tap still opens Bubbles; Colouring Time is an extra picker card.
 * Mirrors WORLD_GAMES + content; tests/unit/station-trail.model.test.ts checks it against the registry.
 */
export const WORLD_ENTRY_GAME: Record<string, string> = {
  'leisure-corner': 'bubbles',
  'art-studio': 'sticker-board',
  'memory-world': 'memory-game',
};

/** Worlds whose building opens the station-trail picker (2+ games); the value is the default (first) game to pick. */
export const PICKER_WORLD_DEFAULT_GAME: Record<string, string> = {
  'language-house': 'animal-restaurant',
  'number-garden': 'sorting-beds',
  'nature-lab': 'who-is-hiding',
  'science-world': 'potion-lab',
};

/** Extra picker-card games on a world that still defaults to a direct entry game (or whose default lives in another list).
 * Leisure Corner keeps opening Bubbles when no gameId is passed, so existing tests stay green.
 * Passing 'leisure-colouring' taps `game-picker-leisure-colouring` after the building.
 * Science World is a trail world (`PICKER_WORLD_DEFAULT_GAME`); Sink or Float and Magic Magnet are reached by passing their gameId. */
export const PICKER_WORLD_EXTRA_GAMES: Record<string, string[]> = {
  'leisure-corner': ['leisure-colouring'],
};

export interface PageRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SpokenLine {
  index: number;
  lineId: string;
  lang: string;
  source: 'clip' | 'tts' | 'chime';
  text?: string;
  /** Requested playback rate (1 = recorded speed). */
  rate?: number;
  at: number;
}

export interface RoundInfo {
  correctIndex: number;
  correctIndices: number[];
  choiceCount: number;
  choiceCenters: Array<{ x: number; y: number }>;
  animalCenter: { x: number; y: number };
  animalHit: { left: number; top: number; right: number; bottom: number };
  language: string;
  promptText: string;
  tries: number;
  level: number;
  request: string;
  visualCue: boolean;
  correctCount: number;
  characterState: string;
  ready: boolean;
  /** Who's Hiding? speaker button centre, in game coordinates. */
  replayCenter?: { x: number; y: number };
  hinted?: boolean;
  targetId?: string;
  choiceIds?: string[];
  correctFrontScale?: number;
  correctPeek?: number;
  shortSound?: boolean;
  speak?: string;
  /** Restaurant `sequence` requests: plates must be served in the spoken order. */
  ordered?: boolean;
  /** Restaurant: requested plates not served yet, in request order. */
  requestedIndices?: number[];
  /** Who's Hiding? "Who is missing?" rounds: peek -> gone -> back -> answer. */
  phase?: 'peek' | 'gone' | 'back' | 'answer';
  /** Who's Hiding? "Who is missing?" rounds: the animals of the line-up. */
  lineupIds?: string[];
}

export interface ReplayInfo {
  game: string;
  taps: number;
  hasArt: boolean;
  rect: PageRect;
}

export interface OrchestraInfo {
  sequence: string[];
  /** The taps to make, in order (`sequence` reversed on a reverse level). */
  answer: string[];
  reverse: boolean;
  litDots: number;
  expectedIndex: number;
  instrumentCenters: Array<{ x: number; y: number; id: string }>;
  level: number;
  support: string;
  language: string;
  ready: boolean;
  phase: 'listen' | 'echo' | 'celebrate';
}

export interface ColouringSeed {
  pageId: string;
  fills?: Record<string, string>;
}

export interface ColouringInfo {
  pageId: string;
  pageIndex: number;
  selectedColor: string;
  fills: Record<string, string>;
  undoCount: number;
  ageTrack: 'age2' | 'age5';
  balanceSec: number;
  inGrace: boolean;
  ended: boolean;
  pageRect: PageRect;
  pageSide: number;
  regions: Array<{ id: string; hit: PageRect; tapPoint: { x: number; y: number } }>;
  /** Additive: background craft-prop groups (axis-aligned bbox, page CSS px). Desk planks and grain are excluded. */
  decorations?: Array<{ id: string; rect: PageRect }>;
  /** Additive: chrome/tool/swatch buttons (page CSS px). */
  chromeButtons?: Array<{ id: string; rect: PageRect }>;
}

type Hooks = {
  getOrchestraInfo: () => OrchestraInfo | null;
  getActiveScenes: () => string[];
  getBuildingHit: (worldId: string) => PageRect | null;
  getSpokenLines: (since?: number) => SpokenLine[];
  getSpokenLineCount: () => number;
  getReplayInfo: () => ReplayInfo | null;
  getRoundInfo: () => RoundInfo | null;
  getGameSize: () => { width: number; height: number };
  /** Whether the current learning session is reporting listening. Read-only, ?e2e=1 only. */
  isListening: () => boolean;
  seedHidingLevel: (level: number) => void;
  seedRestaurantLevel: (level: number) => void;
  seedOrchestraLevel: (level: number) => void;
  seedBalanceSec: (sec: number) => void;
  seedColouringState: (seed: ColouringSeed) => void;
  getColouringInfo: () => ColouringInfo | null;
  getShadowInfo: () => ShadowInfo | null;
  seedShadowLevel: (level: number) => void;
  getSortingInfo: () => SortingInfo | null;
  seedSortingLevel: (level: number) => void;
  seedLanguageSetting: (lang: 'en' | 'fr' | 'both') => void;
  seedTimeEarningEnabled: (enabled: boolean) => void;
  seedWordTrainLevel: (level: number) => void;
  getWordTrainInfo: () => WordTrainInfo | null;
  seedLetterMonsterLevel: (level: number) => void;
  getLetterMonsterInfo: () => LetterMonsterInfo | null;
  getBalloonInfo: () => BalloonInfo | null;
  seedBalloonLevel: (level: number) => void;
  seedNumberBridgeLevel: (level: number) => void;
  getNumberBridgeInfo: () => NumberBridgeInfo | null;
  seedSuitcaseLevel: (level: number) => void;
  getSuitcaseInfo: () => SuitcaseInfo | null;
  seedSeedFlowerLevel: (level: number) => void;
  getSeedFlowerInfo: () => SeedFlowerInfo | null;
  seedPotionLevel: (level: number) => void;
  getPotionInfo: () => PotionInfo | null;
  seedWardrobeState: (seed: WardrobeSeed) => void;
  seedWardrobeStateForProfile: (profileId: string, seed: WardrobeSeed) => void;
  getVisibleBearOutfits: () => VisibleBearOutfit[];
  seedRestaurantKind: (kind: string) => void;
  getWardrobeInfo: () => WardrobeInfo | null;
  recordCompletedRound: (worldId: string, gameId: string) => string[];
  seedSinkFloatLevel: (level: number) => void;
  getSinkFloatInfo: () => SinkFloatInfo | null;
  seedMagnetLevel: (level: number) => void;
  getMagnetInfo: () => MagnetInfo | null;
  seedHabitatLevel: (level: number) => void;
  getHabitatInfo: () => HabitatInfo | null;
};

type HookName = keyof Hooks;

/** Calls a read-only hook in the page. */
async function callHook<T>(page: Page, name: HookName, args: unknown[] = []): Promise<T> {
  return page.evaluate(
    ([hookName, hookArgs]) => {
      const hooks = (window as unknown as { __testHooks__: Record<string, (...a: unknown[]) => unknown> }).__testHooks__;
      return hooks[hookName as string](...(hookArgs as unknown[]));
    },
    [name, args] as const,
  ) as Promise<T>;
}

export function getActiveScenes(page: Page): Promise<string[]> {
  return callHook<string[]>(page, 'getActiveScenes');
}

export async function waitForScene(page: Page, sceneKey: string, timeout = 15_000): Promise<void> {
  await page.waitForFunction(
    (key) => (window as unknown as { __testHooks__?: Hooks }).__testHooks__?.getActiveScenes().includes(key) === true,
    sceneKey,
    { timeout },
  );
}

export function getBuildingHit(page: Page, worldId: string): Promise<PageRect | null> {
  return callHook<PageRect | null>(page, 'getBuildingHit', [worldId]);
}

export function getSpokenLines(page: Page, since?: number): Promise<SpokenLine[]> {
  return callHook<SpokenLine[]>(page, 'getSpokenLines', [since]);
}

export function getReplayInfo(page: Page): Promise<ReplayInfo | null> {
  return callHook<ReplayInfo | null>(page, 'getReplayInfo');
}

/** Waits until the games-room replay button is on screen. */
export async function waitForReplay(page: Page, timeout = 15_000): Promise<ReplayInfo> {
  await page.waitForFunction(() => {
    const hooks = (window as unknown as { __testHooks__?: { getReplayInfo?: () => unknown } }).__testHooks__;
    return hooks?.getReplayInfo?.() != null;
  }, undefined, { timeout });
  const info = await getReplayInfo(page);
  if (!info) throw new Error('no games-room replay button');
  return info;
}

/** Real pointer click at the centre of the games-room replay button. */
export async function tapReplay(page: Page): Promise<void> {
  const info = await waitForReplay(page);
  const r = info.rect;
  await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
}

/** Current LearningSession listening flag. Read-only; only present under ?e2e=1. */
export function isListening(page: Page): Promise<boolean> {
  return callHook<boolean>(page, 'isListening');
}

export function getGameSize(page: Page): Promise<{ width: number; height: number }> {
  return callHook<{ width: number; height: number }>(page, 'getGameSize');
}

/** Seeds the Animal Restaurant adaptive level (seed-only hook; call it on the map, before the building tap). */
export async function seedRestaurantLevel(page: Page, level: number): Promise<void> {
  await callHook<void>(page, 'seedRestaurantLevel', [level]);
}

/** Seeds the Kitchen Orchestra adaptive level (seed-only hook; call it on the map, before the building tap). */
export async function seedOrchestraLevel(page: Page, level: number): Promise<void> {
  await callHook<void>(page, 'seedOrchestraLevel', [level]);
}

/** Seeds the Who's Hiding? adaptive level (seed-only hook; call it on the map, before the building tap). */
export async function seedHidingLevel(page: Page, level: number): Promise<void> {
  await callHook<void>(page, 'seedHidingLevel', [level]);
}

/** Optional steps for a journey: `beforeEnter` runs on the map (after the profile tap), before the building tap. */
export interface JourneyOptions {
  /** Runs on the profile-select screen, before the profile tap (seeds that must exist when MapScene is created). */
  beforeProfileTap?: () => Promise<void>;
  beforeEnter?: () => Promise<void>;
  /** Seeds settings.timeEarning.enabled before the profile tap (default true: existing tests exercise the earning UI). */
  timeEarningEnabled?: boolean;
  /**
   * Forces the build-time time-economy flag for the run, e2e only: `&timeEconomy=1` (on, the default, so the existing
   * earning/leisure specs keep exercising the economy) or `&timeEconomy=0` (explicitly off, for the flag-off spec).
   */
  timeEconomy?: boolean;
}

/** App URL (relative to baseURL) with the e2e hooks on; `timeEconomy` (default true) appends the e2e-only override: `timeEconomy=1` forces the economy on, `timeEconomy=0` forces it off. */
export function e2eUrl(timeEconomy = true): string {
  return timeEconomy ? './?e2e=1&timeEconomy=1' : './?e2e=1&timeEconomy=0';
}

/** Resolves with the first recorded spoken line matching the predicate (polling the speech log). */
export async function waitForSpokenLine(
  page: Page,
  predicate: (line: SpokenLine) => boolean,
  timeout = 10_000,
  since?: number,
): Promise<SpokenLine> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const found = (await getSpokenLines(page, since)).find(predicate);
    if (found) return found;
    if (Date.now() > deadline) {
      const seen = (await getSpokenLines(page, since)).map((l) => `${l.lineId}(${l.lang},${l.source})`).join(', ');
      throw new Error(`waitForSpokenLine timed out after ${timeout} ms; recorded lines: [${seen}]`);
    }
    await page.waitForTimeout(50);
  }
}

/** Opens the app with ?e2e=1, taps the profile with a real click and waits for the workshop hub (MysteryEggScene). Does not skip the first-visit intro. */
export async function enterHomeByTap(page: Page, profile: ProfileTestId, opts?: JourneyOptions): Promise<void> {
  // Relative to baseURL (.../kids-app/): stays inside the service worker scope, so it also works offline.
  await page.goto(e2eUrl(opts?.timeEconomy ?? true));
  await seedTimeEarningEnabled(page, opts?.timeEarningEnabled ?? true);
  if (opts?.beforeProfileTap) await opts.beforeProfileTap();
  await page.locator(`[data-testid="${profile}"]`).click();
  await waitForScene(page, 'MysteryEggScene');
}

interface HubDoorInfo {
  scene?: string;
  ready?: boolean;
  phase?: string;
  rects: { gamesDoor?: PageRect; skipBtn?: PageRect };
}

async function hubInfo(page: Page): Promise<HubDoorInfo | null> {
  return page.evaluate(() => {
    const hooks = (window as unknown as { __testHooks__?: { getMysteryEggInfo?: () => unknown } }).__testHooks__;
    return (hooks?.getMysteryEggInfo?.() ?? null) as never;
  });
}

/** On the workshop hub: skips the first-visit intro if it plays, waits for the interactive hub, then really taps the games-room door. */
export async function tapGamesDoor(page: Page): Promise<void> {
  const deadline = Date.now() + 40_000;
  let last: HubDoorInfo | null = null;
  for (;;) {
    last = await hubInfo(page);
    if (last?.scene === 'MysteryEggScene' && last.ready && last.phase === 'intro' && last.rects.skipBtn) {
      const r = last.rects.skipBtn;
      await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
    } else if (last?.scene === 'MysteryEggScene' && last.phase === 'map' && last.rects.gamesDoor) {
      const r = last.rects.gamesDoor;
      await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
      return;
    }
    if (Date.now() > deadline) throw new Error(`the games-room door never became tappable; last info: ${JSON.stringify(last)}`);
    await page.waitForTimeout(100);
  }
}

/**
 * From the games room (map): egg button -> workshop hub -> its home button -> profile select -> real tap on `profile`
 * -> the new profile's workshop hub. Call `tapGamesDoor` afterwards to get back into the games room.
 */
export async function switchProfileByTap(page: Page, profile: ProfileTestId): Promise<void> {
  await tapTestId(page, 'mystery-egg-btn');
  await waitForScene(page, 'MysteryEggScene');
  const deadline = Date.now() + 40_000;
  for (;;) {
    const i = (await hubInfo(page)) as (HubDoorInfo & { rects: { backBtn?: PageRect } }) | null;
    if (i?.scene === 'MysteryEggScene' && i.ready && i.phase === 'intro' && i.rects.skipBtn) {
      await page.mouse.click(i.rects.skipBtn.x + i.rects.skipBtn.width / 2, i.rects.skipBtn.y + i.rects.skipBtn.height / 2);
    } else if (i?.scene === 'MysteryEggScene' && i.phase === 'map' && i.rects.backBtn) {
      await page.mouse.click(i.rects.backBtn.x + i.rects.backBtn.width / 2, i.rects.backBtn.y + i.rects.backBtn.height / 2);
      break;
    }
    if (Date.now() > deadline) throw new Error(`the hub home button never became tappable; last info: ${JSON.stringify(i)}`);
    await page.waitForTimeout(100);
  }
  await page.locator(`[data-testid="${profile}"]`).click();
  await waitForScene(page, 'MysteryEggScene');
}

/**
 * Profile tap -> workshop hub -> games-room door -> map. Runs `opts.beforeEnter` (seed hooks) on the map.
 * Shared by the building taps and the Wardrobe HUD button.
 */
export async function enterMapByTap(page: Page, profile: ProfileTestId, opts?: JourneyOptions): Promise<void> {
  await enterHomeByTap(page, profile, opts);
  await tapGamesDoor(page);
  await waitForScene(page, 'MapScene');
  if (opts?.beforeEnter) await opts.beforeEnter();
}

/**
 * Opens the app with ?e2e=1, taps the profile with a real click, waits for the map, then taps the
 * world's building (real pointer click at the centre of its hit rectangle). Returns right after the tap.
 */
export async function tapWorldBuilding(
  page: Page,
  profile: ProfileTestId,
  worldId: string,
  opts?: JourneyOptions,
): Promise<void> {
  await enterMapByTap(page, profile, opts);
  await tapBuildingOnMap(page, worldId);
}

/** Taps a world's building while the map is already showing (real pointer click at the centre of its hit rectangle). */
export async function tapBuildingOnMap(page: Page, worldId: string): Promise<void> {
  // Wait for the building's pop-in to finish (its size stops changing), then tap its centre.
  let previous: PageRect | null = null;
  let rect: PageRect | null = null;
  await expectPoll(async () => {
    const current = await getBuildingHit(page, worldId);
    // Width 0 means the pop-in has not started yet (scale 0): never treat that as settled.
    const settled =
      current !== null && previous !== null && current.width > 0 && Math.abs(current.width - previous.width) < 0.5;
    previous = current;
    rect = current;
    return settled;
  }, `building "${worldId}" hit rectangle never became available and stable`);

  const hit = rect as PageRect | null;
  if (!hit) throw new Error(`building "${worldId}" has no hit rectangle`);
  // Re-read right before the click: the idle float moves the building a few pixels.
  const fresh = (await getBuildingHit(page, worldId)) ?? hit;
  await page.mouse.click(fresh.x + fresh.width / 2, fresh.y + fresh.height / 2);
}

/** Bounding box (page CSS px) of a DOM element by testid, once it is visible and has stopped moving. */
export async function getStableBox(page: Page, testId: string, timeout = 10_000): Promise<PageRect> {
  const locator = page.locator(`[data-testid="${testId}"]`);
  await locator.waitFor({ state: 'visible', timeout });
  let previous: PageRect | null = null;
  let box: PageRect | null = null;
  await expectPoll(
    async () => {
      box = await locator.boundingBox();
      const settled =
        box !== null &&
        previous !== null &&
        Math.abs(box.x - previous.x) < 0.5 &&
        Math.abs(box.y - previous.y) < 0.5 &&
        Math.abs(box.width - previous.width) < 0.5;
      previous = box;
      return settled;
    },
    `element "${testId}" never became stable`,
    timeout,
  );
  return box as unknown as PageRect;
}

/** Real pointer click at the centre of a DOM element found by testid. */
export async function tapTestId(page: Page, testId: string): Promise<void> {
  const box = await getStableBox(page, testId);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

/**
 * Taps the world's building and returns when the world's game scene is active.
 * Language House, Number Garden and Nature Lab open a game picker first: then `game-picker-<gameId>` is tapped
 * (defaults: animal-restaurant, sorting-beds, who-is-hiding).
 * Single-game worlds take their entry game; passing another game id for them is an error.
 */
export async function enterWorldByTap(
  page: Page,
  profile: ProfileTestId,
  worldId: string,
  gameId?: string,
  opts?: JourneyOptions,
): Promise<void> {
  const pickerDefault = PICKER_WORLD_DEFAULT_GAME[worldId];
  const game = gameId ?? pickerDefault ?? WORLD_ENTRY_GAME[worldId];
  const targetScene = game ? GAME_SCENE[game] : undefined;
  const extraPicker = Boolean(gameId && PICKER_WORLD_EXTRA_GAMES[worldId]?.includes(gameId));
  if (!game || !targetScene) throw new Error(`enterWorldByTap: no game scene known for world "${worldId}"`);
  if (!pickerDefault && WORLD_ENTRY_GAME[worldId] !== game && !extraPicker) {
    throw new Error(`enterWorldByTap: world "${worldId}" has no game "${game}"`);
  }

  await tapWorldBuilding(page, profile, worldId, opts);
  if (pickerDefault || extraPicker) await tapTestId(page, `game-picker-${game}`);
  await waitForScene(page, targetScene);
}

async function expectPoll(check: () => Promise<boolean>, message: string, timeout = 15_000): Promise<void> {
  const deadline = Date.now() + timeout;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error(message);
    await new Promise((r) => setTimeout(r, 100));
  }
}

export function getRoundInfo(page: Page): Promise<RoundInfo | null> {
  return callHook<RoundInfo | null>(page, 'getRoundInfo');
}

/** Waits until the animal has hopped in and the plates have popped in. */
export async function waitForRoundReady(page: Page): Promise<RoundInfo> {
  await page.waitForFunction(() => {
    const info = (window as unknown as { __testHooks__: Hooks }).__testHooks__.getRoundInfo();
    return info !== null && info.ready;
  });
  const info = await getRoundInfo(page);
  if (!info) throw new Error('no active restaurant round');
  return info;
}

/** Converts a game-coordinate point to a page (client) pixel position using the canvas bounding box. */
export async function gameClientPoint(page: Page, x: number, y: number): Promise<{ cx: number; cy: number }> {
  const size = await callHook<{ width: number; height: number }>(page, 'getGameSize');
  const box = await page.locator('#game-root canvas').boundingBox();
  if (!box) throw new Error('no canvas');
  return { cx: box.x + (x / size.width) * box.width, cy: box.y + (y / size.height) * box.height };
}

/** Real pointer click at a point given in game coordinates. */
export async function clickGame(page: Page, x: number, y: number): Promise<void> {
  const { cx, cy } = await gameClientPoint(page, x, y);
  await page.mouse.click(cx, cy);
}

export function getOrchestraInfo(page: Page): Promise<OrchestraInfo | null> {
  return callHook<OrchestraInfo | null>(page, 'getOrchestraInfo');
}

/** Waits until the chef has finished the pattern and the child may echo it from the first note. */
export async function waitForOrchestraEcho(page: Page): Promise<OrchestraInfo> {
  await page.waitForFunction(
    () => {
      const info = (window as unknown as { __testHooks__: Hooks }).__testHooks__.getOrchestraInfo();
      return info !== null && info.ready && info.phase === 'echo' && info.expectedIndex === 0;
    },
    undefined,
    { timeout: 30_000 },
  );
  const info = await getOrchestraInfo(page);
  if (!info) throw new Error('no active orchestra trial');
  return info;
}

export function getSpokenLineCount(page: Page): Promise<number> {
  return callHook<number>(page, 'getSpokenLineCount');
}

export async function seedBalanceSec(page: Page, sec: number): Promise<void> {
  await callHook<void>(page, 'seedBalanceSec', [sec]);
}

export async function seedColouringState(page: Page, seed: ColouringSeed): Promise<void> {
  await callHook<void>(page, 'seedColouringState', [seed]);
}

export function getColouringInfo(page: Page): Promise<ColouringInfo | null> {
  return callHook<ColouringInfo | null>(page, 'getColouringInfo');
}

/** Waits until ColouringScene is active and getColouringInfo() is non-null. */
export async function waitForColouringReady(page: Page, timeout = 15_000): Promise<ColouringInfo> {
  await page.waitForFunction(() => {
    const hooks = (window as unknown as { __testHooks__?: Hooks }).__testHooks__;
    return hooks?.getColouringInfo() !== null && hooks?.getColouringInfo() !== undefined;
  }, undefined, { timeout });
  const info = await getColouringInfo(page);
  if (!info) throw new Error('ColouringScene is active but getColouringInfo() is null');
  return info;
}

/** Real click at a region's tapPoint (page CSS px). */
export async function tapColouringRegion(page: Page, regionId: string): Promise<void> {
  const info = await getColouringInfo(page);
  const region = info?.regions.find((r) => r.id === regionId);
  if (!region) throw new Error(`no hit-testable region "${regionId}" (info ${info ? 'present' : 'null'})`);
  await page.mouse.click(region.tapPoint.x, region.tapPoint.y);
}


// ---------------------------------------------------------------------------------------------
// Sorting Beds (docs/specs/sorting-beds.md, docs/contracts/sorting-beds.md)
// Hit rectangles from getSortingInfo are already in page CSS px: tap them with page.mouse.click (not clickGame).
// ---------------------------------------------------------------------------------------------

export type ReadySortingInfo = SortingInfo & { currentItem: NonNullable<SortingInfo['currentItem']> };


/** Seeds the active profile's persisted Sorting Beds level. Call from `enterWorldByTap(page, profile, worldId, undefined, { beforeEnter })`. */
export async function seedSortingLevel(page: Page, level: number): Promise<void> {
  await callHook<void>(page, 'seedSortingLevel', [level]);
}


/** Seeds the active profile's language setting (and the deprecated global one) so a test knows which language a round uses. Call from `beforeEnter`. */
export async function seedLanguageSetting(page: Page, lang: 'en' | 'fr' | 'both'): Promise<void> {
  await callHook<void>(page, 'seedLanguageSetting', [lang]);
}

/** Seeds settings.timeEarning.enabled (seed only; waits for the hooks, no profile needed). Call right after `goto('?e2e=1')`. Reloads once so profile-select and later HUDs render with the persisted flag. */
export async function seedTimeEarningEnabled(page: Page, enabled: boolean): Promise<void> {
  await page.waitForFunction(
    () => (window as unknown as { __testHooks__?: Hooks }).__testHooks__?.seedTimeEarningEnabled !== undefined,
  );
  await callHook<void>(page, 'seedTimeEarningEnabled', [enabled]);
  await page.reload();
}

export function getSortingInfo(page: Page): Promise<SortingInfo | null> {
  return callHook<SortingInfo | null>(page, 'getSortingInfo');
}

/** Waits until the current flower is in the basket and bed taps are accepted (kept tight: about 12 s). */
export async function waitForSortingReady(page: Page, timeout = 12_000): Promise<ReadySortingInfo> {
  await page.waitForFunction(
    () => {
      const info = (window as unknown as { __testHooks__: Hooks }).__testHooks__.getSortingInfo();
      return info !== null && info.ready && info.currentItem !== null;
    },
    undefined,
    { timeout },
  );
  const info = await getSortingInfo(page);
  if (!info || !info.currentItem) throw new Error('no active Sorting Beds round');
  return info as ReadySortingInfo;
}

/** Flowers placed so far in the round, summed over the beds (examples excluded). */
export function placedCount(info: SortingInfo): number {
  return info.beds.reduce((sum, bed) => sum + bed.count, 0);
}

/** Real pointer click at the centre of a page-px rectangle. */
export async function tapRect(page: Page, hit: PageRect): Promise<void> {
  await page.mouse.click(hit.x + hit.width / 2, hit.y + hit.height / 2);
}

/** Real tap on a bed, using a fresh read of its hit rectangle. */
export async function tapBed(page: Page, bedId: string): Promise<void> {
  const info = await getSortingInfo(page);
  const bed = info?.beds.find((b) => b.id === bedId);
  if (!bed) throw new Error(`no bed "${bedId}" in the active round`);
  await tapRect(page, bed.hit);
}

/** Id of a bed that does NOT accept the current flower. */
export function wrongBedId(info: ReadySortingInfo): string {
  const bed = info.beds.find((b) => b.id !== info.currentItem.targetBedId);
  if (!bed) throw new Error('the round has no second bed');
  return bed.id;
}

/** Polls until the state differs from `before` (a flower was consumed, the round moved on, or the level changed). */
async function waitForStateChange(page: Page, before: ReadySortingInfo, timeout: number): Promise<void> {
  const beforeCount = placedCount(before);
  const deadline = Date.now() + timeout;
  for (;;) {
    const info = await getSortingInfo(page);
    const changed =
      info === null ||
      info.currentItem === null ||
      !info.ready ||
      placedCount(info) !== beforeCount ||
      info.currentItem.id !== before.currentItem.id ||
      info.level !== before.level;
    if (changed) return;
    if (Date.now() > deadline) throw new Error('the tap on the matching bed did not change the Sorting Beds state');
    await page.waitForTimeout(50);
  }
}

/** Waits for the current flower, taps its matching bed for real, waits until it is consumed. Returns the info read before the tap. */
export async function placeCurrentCorrectly(page: Page, timeout = 12_000): Promise<ReadySortingInfo> {
  const before = await waitForSortingReady(page, timeout);
  const target = before.beds.find((b) => b.id === before.currentItem.targetBedId);
  if (!target) throw new Error(`target bed "${before.currentItem.targetBedId}" is not among the beds`);
  await tapRect(page, target.hit);
  await waitForStateChange(page, before, timeout);
  return before;
}

/** Reads the HUD star counter (a star emoji followed by the number). */
export async function readStarCount(page: Page): Promise<number> {
  const text = (await page.locator('[data-testid="star-count"]').textContent()) ?? '';
  const match = text.match(/(\d+)/);
  if (!match) throw new Error(`unreadable star count: "${text}"`);
  return Number(match[1]);
}

/** Reads the HUD leisure balance ("m:ss") in seconds. */
export async function readBalanceSec(page: Page): Promise<number> {
  const text = (await page.locator('[data-testid="leisure-balance"]').first().textContent()) ?? '';
  const match = text.match(/(\d+):(\d{2})/);
  if (!match) throw new Error(`unreadable leisure balance: "${text}"`);
  return Number(match[1]) * 60 + Number(match[2]);
}

export interface StoredSkill {
  level: number;
  recent: string[];
  items: Record<string, unknown>;
}

/** The persisted adaptive skill of a profile (read-only localStorage read), e.g. to prove "one placement is one recorded trial". */
export async function readStoredSkill(page: Page, profile: ProfileTestId, lang: string): Promise<StoredSkill | null> {
  const profileId = profile === 'profile-a' ? 'a' : 'b';
  return page.evaluate(
    ([id, skill]) => {
      const raw = window.localStorage.getItem(`kids-app-adaptive:${id}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { skills?: Record<string, StoredSkill> };
      return parsed.skills?.[skill] ?? null;
    },
    [profileId, `number-garden.sorting-beds.${lang}`] as const,
  );
}

/** Seeds the persisted Word Train level for English (seed only). Call on the map, before entering. */
export async function seedWordTrainLevel(page: Page, level: number): Promise<void> {
  await callHook<void>(page, 'seedWordTrainLevel', [level]);
}

export function getWordTrainInfo(page: Page): Promise<WordTrainInfo | null> {
  return callHook<WordTrainInfo | null>(page, 'getWordTrainInfo');
}

/** Waits until Word Train accepts input and returns its state. */
export async function waitForWordTrainReady(page: Page, timeout = 15_000): Promise<WordTrainInfo> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const info = await getWordTrainInfo(page);
    if (info?.ready) return info;
    if (Date.now() > deadline) throw new Error(`Word Train never became ready: ${JSON.stringify(info)}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** Seeds the persisted Letter Monster level for the active profile. Call before entering. */
export async function seedLetterMonsterLevel(page: Page, level: number): Promise<void> {
  await callHook<void>(page, 'seedLetterMonsterLevel', [level]);
}

/** Reads the live Letter Monster round snapshot (null when LetterMonsterScene is not active). */
export async function getLetterMonsterInfo(page: Page): Promise<LetterMonsterInfo | null> {
  return callHook<LetterMonsterInfo | null>(page, 'getLetterMonsterInfo');
}

/** Waits until Letter Monster is asking and ready for taps with all offered foods measured. */
export async function waitForLetterMonsterReady(page: Page, timeout = 12_000): Promise<LetterMonsterInfo> {
  const handle = await page.waitForFunction(
    () => {
      const hooks = (window as unknown as {
        __testHooks__?: { getLetterMonsterInfo?: () => LetterMonsterInfo | null };
      }).__testHooks__;
      const info = hooks?.getLetterMonsterInfo?.();
      if (!info || !info.ready || info.phase !== 'asking') return null;
      if (info.offeredIds.length === 0 || Object.keys(info.foods).length !== info.offeredIds.length) return null;
      return info;
    },
    undefined,
    { timeout },
  );
  return (await handle.jsonValue()) as LetterMonsterInfo;
}

// ---------------------------------------------------------------------------------------------
// Balloon Pop (docs/specs/balloon-pop.md). Hit rectangles from getBalloonInfo are page CSS px.
// ---------------------------------------------------------------------------------------------

/** Seeds the active profile's persisted Balloon Pop level for every language. Call from `beforeEnter` (on the map). */
export async function seedBalloonLevel(page: Page, level: number): Promise<void> {
  await callHook<void>(page, 'seedBalloonLevel', [level]);
}

export function getBalloonInfo(page: Page): Promise<BalloonInfo | null> {
  return callHook<BalloonInfo | null>(page, 'getBalloonInfo');
}

/** Waits until every balloon has risen into place and taps are accepted. */
export async function waitForBalloonReady(page: Page, timeout = 12_000): Promise<BalloonInfo> {
  await page.waitForFunction(
    () => {
      const info = (window as unknown as { __testHooks__: Hooks }).__testHooks__.getBalloonInfo();
      return info !== null && info.ready;
    },
    undefined,
    { timeout },
  );
  const info = await getBalloonInfo(page);
  if (!info) throw new Error('no active Balloon Pop trial');
  return info;
}

/** Real tap on the balloon holding `itemId`, using a fresh read of its hit rectangle. */
export async function tapBalloon(page: Page, itemId: string): Promise<void> {
  const info = await getBalloonInfo(page);
  const balloon = info?.balloons.find((b) => b.itemId === itemId);
  if (!balloon) throw new Error(`no balloon "${itemId}" in the active trial`);
  await tapRect(page, balloon.hit);
}

/** Waits for a ready trial, taps the requested balloon for real, and waits until the next trial is ready. Returns the info read before the tap. */
export async function popCorrectBalloon(page: Page, timeout = 15_000): Promise<BalloonInfo> {
  const before = await waitForBalloonReady(page, timeout);
  await tapBalloon(page, before.targetItemId);
  const deadline = Date.now() + timeout;
  for (;;) {
    const info = await getBalloonInfo(page);
    if (info && info.ready && info.correctCount > before.correctCount) return before;
    if (Date.now() > deadline) throw new Error('the tap on the requested balloon did not start the next trial');
    await page.waitForTimeout(50);
  }
}

// ---------------------------------------------------------------------------------------------
// Number Bridge (docs/specs/number-bridge.md). Hit rectangles from getNumberBridgeInfo are page CSS px.
// ---------------------------------------------------------------------------------------------

/** Seeds the persisted Number Bridge level for every language (seed only). Call on the map, before entering. */
export async function seedNumberBridgeLevel(page: Page, level: number): Promise<void> {
  await callHook<void>(page, 'seedNumberBridgeLevel', [level]);
}

export function getNumberBridgeInfo(page: Page): Promise<NumberBridgeInfo | null> {
  return callHook<NumberBridgeInfo | null>(page, 'getNumberBridgeInfo');
}

/** Waits until Number Bridge stones have popped in and taps are accepted. */
export async function waitForNumberBridgeReady(page: Page, timeout = 15_000): Promise<NumberBridgeInfo> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const info = await getNumberBridgeInfo(page);
    if (info?.ready) return info;
    if (Date.now() > deadline) throw new Error(`Number Bridge never became ready: ${JSON.stringify(info)}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** The persisted Balloon Pop skill of a profile (read-only localStorage read). */
export async function readBalloonSkill(page: Page, profile: ProfileTestId, lang: string): Promise<StoredSkill | null> {
  const profileId = profile === 'profile-a' ? 'a' : 'b';
  return page.evaluate(
    ([id, skill]) => {
      const raw = window.localStorage.getItem(`kids-app-adaptive:${id}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { skills?: Record<string, StoredSkill> };
      return parsed.skills?.[skill] ?? null;
    },
    [profileId, `number-garden.balloon-pop.${lang}`] as const,
  );
}

/** Seeds the persisted Potion Lab level for every language (seed only). Call on the map, before entering. */
export async function seedPotionLevel(page: Page, level: number): Promise<void> {
  await callHook<void>(page, 'seedPotionLevel', [level]);
}

export function getPotionInfo(page: Page): Promise<PotionInfo | null> {
  return callHook<PotionInfo | null>(page, 'getPotionInfo');
}

/** Waits until Potion Lab accepts pot taps and returns its state. */
export async function waitForPotionReady(page: Page, timeout = 15_000): Promise<PotionInfo> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const info = await getPotionInfo(page);
    if (info?.ready) return info;
    if (Date.now() > deadline) throw new Error(`Potion Lab never became ready: ${JSON.stringify(info)}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** Seeds the persisted Sink or Float level for every language (seed only). Call on the map, before entering. */
export async function seedSinkFloatLevel(page: Page, level: number): Promise<void> {
  await callHook<void>(page, 'seedSinkFloatLevel', [level]);
}

export function getSinkFloatInfo(page: Page): Promise<SinkFloatInfo | null> {
  return callHook<SinkFloatInfo | null>(page, 'getSinkFloatInfo');
}

/** Waits until Sink or Float accepts taps and returns its state. */
export async function waitForSinkFloatReady(page: Page, timeout = 15_000): Promise<SinkFloatInfo> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const info = await getSinkFloatInfo(page);
    if (info?.ready) return info;
    if (Date.now() > deadline) throw new Error(`Sink or Float never became ready: ${JSON.stringify(info)}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** Seeds the persisted Travel Suitcase level for every content language (seed only). Call on the map, before entering. */
export async function seedSuitcaseLevel(page: Page, level: number): Promise<void> {
  await callHook<void>(page, 'seedSuitcaseLevel', [level]);
}

export function getSuitcaseInfo(page: Page): Promise<SuitcaseInfo | null> {
  return callHook<SuitcaseInfo | null>(page, 'getSuitcaseInfo');
}

/** Waits until Travel Suitcase accepts input and returns its state. */
export async function waitForSuitcaseReady(page: Page, timeout = 15_000): Promise<SuitcaseInfo> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const info = await getSuitcaseInfo(page);
    if (info?.ready) return info;
    if (Date.now() > deadline) throw new Error(`Travel Suitcase never became ready: ${JSON.stringify(info)}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** Real pointer drag from the centre of `from` to the centre of `to` in page CSS px. */
export async function dragRectTo(page: Page, from: PageRect, to: PageRect): Promise<void> {
  const startX = from.x + from.width / 2;
  const startY = from.y + from.height / 2;
  const endX = to.x + to.width / 2;
  const endY = to.y + to.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(endX, endY, { steps: 12 });
  await page.mouse.up();
}

/** Seeds the persisted Seed to Flower level for every language (seed only). Call on the map, before entering. */
export async function seedSeedFlowerLevel(page: Page, level: number): Promise<void> {
  await callHook<void>(page, 'seedSeedFlowerLevel', [level]);
}

export function getSeedFlowerInfo(page: Page): Promise<SeedFlowerInfo | null> {
  return callHook<SeedFlowerInfo | null>(page, 'getSeedFlowerInfo');
}

/** Waits until the plant accepts tool taps and returns its state. */
export async function waitForSeedFlowerReady(page: Page, timeout = 15_000): Promise<SeedFlowerInfo> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const info = await getSeedFlowerInfo(page);
    if (info?.ready) return info;
    if (Date.now() > deadline) throw new Error(`Seed to Flower never became ready: ${JSON.stringify(info)}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

// ---------------------------------------------------------------------------------------------
// Wardrobe (docs/specs/wardrobe.md). Entered from the map HUD button; item buttons are DOM.
// ---------------------------------------------------------------------------------------------

/** Seeds the active profile's wardrobe state (seed only). Call on the map, before opening the Wardrobe. */
export async function seedWardrobeState(page: Page, seed: WardrobeSeed): Promise<void> {
  await callHook<void>(page, 'seedWardrobeState', [seed]);
}

/** Wardrobe snapshot; works on the map (saved state only) and in the scene. */
export function getWardrobeInfo(page: Page): Promise<WardrobeInfo | null> {
  return callHook<WardrobeInfo | null>(page, 'getWardrobeInfo');
}

/**
 * One visible bear Character (Wardrobe Pass 2): the scene it lives in, the accessory item ids actually
 * mounted on it in draw order (read from the Character, not from the saved state), and its page bounds.
 * A bear with no outfit still gets an entry with `items: []`, so "the bear exists" is observable.
 */
export interface VisibleBearOutfit {
  scene: string;
  items: string[];
  rect: PageRect | null;
}

/**
 * Seeds a named profile's wardrobe state (seed only). Unlike `seedWardrobeState` it works on the
 * profile-select screen, so the outfit is saved before MapScene is created.
 */
export async function seedWardrobeStateForProfile(page: Page, profileId: 'a' | 'b', seed: WardrobeSeed): Promise<void> {
  await callHook<void>(page, 'seedWardrobeStateForProfile', [profileId, seed]);
}

/** Accessories actually mounted on the bear Characters of the active scenes (read only). */
export function getVisibleBearOutfits(page: Page): Promise<VisibleBearOutfit[]> {
  return callHook<VisibleBearOutfit[]>(page, 'getVisibleBearOutfits');
}

/** Seeds the kind the next Animal Restaurant round picks, once (seed only; call it on the map). */
export async function seedRestaurantKind(page: Page, kind: string): Promise<void> {
  await callHook<void>(page, 'seedRestaurantKind', [kind]);
}

/** Polls until the bear in `scene` shows exactly `items` (art loads lazily, so the accessories appear a moment later). */
export async function waitForBearOutfit(
  page: Page,
  scene: string,
  items: readonly string[],
  timeout = 15_000,
): Promise<VisibleBearOutfit> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const bears = await getVisibleBearOutfits(page);
    const found = bears.find(
      (b) => b.scene === scene && b.items.length === items.length && b.items.every((id, n) => id === items[n]),
    );
    if (found) return found;
    if (Date.now() > deadline) {
      throw new Error(`no bear in ${scene} wears ${JSON.stringify(items)}; visible bears: ${JSON.stringify(bears)}`);
    }
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** Records a completed round through the public AppContext.recordCompletedRound; returns the newly unlocked ids. */
export function recordCompletedRound(page: Page, worldId: string, gameId: string): Promise<string[]> {
  return callHook<string[]>(page, 'recordCompletedRound', [worldId, gameId]);
}

/**
 * Profile tap -> map -> real tap on the `wardrobe-btn` HUD button -> WardrobeScene active.
 * `beforeEnter` runs on the map (seed hooks).
 */
export async function openWardrobeByTap(page: Page, profile: ProfileTestId, opts?: JourneyOptions): Promise<WardrobeInfo> {
  await enterMapByTap(page, profile, opts);
  return tapWardrobeButton(page);
}

/** Real tap on `wardrobe-btn` while on the map; waits for the Wardrobe scene and its info. */
export async function tapWardrobeButton(page: Page): Promise<WardrobeInfo> {
  await tapTestId(page, 'wardrobe-btn');
  await waitForScene(page, 'WardrobeScene');
  return waitForWardrobeReady(page);
}

/** Waits until the Wardrobe scene is active and its info is readable. */
export async function waitForWardrobeReady(page: Page, timeout = 15_000): Promise<WardrobeInfo> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const info = await getWardrobeInfo(page);
    if (info?.sceneActive) return info;
    if (Date.now() > deadline) throw new Error(`Wardrobe never became ready: ${JSON.stringify(info)}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** Real tap on an item button. */
export async function tapWardrobeItem(page: Page, itemId: string): Promise<void> {
  await tapTestId(page, `wardrobe-item-${itemId}`);
}

/** Polls until the Wardrobe info satisfies `check`. */
export async function waitForWardrobe(
  page: Page,
  check: (info: WardrobeInfo) => boolean,
  what: string,
  timeout = 10_000,
): Promise<WardrobeInfo> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const info = await getWardrobeInfo(page);
    if (info && check(info)) return info;
    if (Date.now() > deadline) throw new Error(`${what}: ${JSON.stringify(info)}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** Seeds the persisted Magic Magnet level for every language (seed only). Call on the map, before entering. */
export async function seedMagnetLevel(page: Page, level: number): Promise<void> {
  await callHook<void>(page, 'seedMagnetLevel', [level]);
}

export function getMagnetInfo(page: Page): Promise<MagnetInfo | null> {
  return callHook<MagnetInfo | null>(page, 'getMagnetInfo');
}

/** Waits until Magic Magnet accepts input and returns its state. */
export async function waitForMagnetReady(page: Page, timeout = 15_000): Promise<MagnetInfo> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const info = await getMagnetInfo(page);
    if (info?.ready) return info;
    if (Date.now() > deadline) throw new Error(`Magic Magnet never became ready: ${JSON.stringify(info)}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

/**
 * Drags the magnet from its centre to `(x, y)` in page CSS px, offset so the magnet touch point
 * (pole tips) lands on `(x, y)`.
 */
export async function dragMagnetTo(page: Page, info: MagnetInfo, x: number, y: number): Promise<void> {
  const startX = info.magnet.x + info.magnet.width / 2;
  const startY = info.magnet.y + info.magnet.height / 2;
  const tipOffsetX = info.tips.x - startX;
  const tipOffsetY = info.tips.y - startY;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(x - tipOffsetX, y - tipOffsetY, { steps: 12 });
  await page.mouse.up();
}

// ---------------------------------------------------------------------------------------------
// Shadow Match (docs/specs/shadow-match.md). Hit rectangles from getShadowInfo are page CSS px.
// ---------------------------------------------------------------------------------------------

/** Seeds the active profile's persisted Shadow Match level for every language. Call from `beforeEnter` (on the map). */
export async function seedShadowLevel(page: Page, level: number): Promise<void> {
  await callHook<void>(page, 'seedShadowLevel', [level]);
}

export function getShadowInfo(page: Page): Promise<ShadowInfo | null> {
  return callHook<ShadowInfo | null>(page, 'getShadowInfo');
}

/** Waits until every silhouette has popped in and taps are accepted. */
export async function waitForShadowReady(page: Page, timeout = 12_000): Promise<ShadowInfo> {
  await page.waitForFunction(
    () => {
      const info = (window as unknown as { __testHooks__: Hooks }).__testHooks__.getShadowInfo();
      return info !== null && info.ready && !info.done;
    },
    undefined,
    { timeout },
  );
  const info = await getShadowInfo(page);
  if (!info) throw new Error('no active Shadow Match trial');
  return info;
}

/** Real tap on the silhouette of `animalId`, using a fresh read of its hit rectangle. */
export async function tapShadow(page: Page, animalId: string): Promise<void> {
  const info = await getShadowInfo(page);
  const shadow = info?.shadows.find((s) => s.animalId === animalId);
  if (!shadow) throw new Error(`no silhouette "${animalId}" in the active trial`);
  await page.mouse.click(shadow.hit.x + shadow.hit.width / 2, shadow.hit.y + shadow.hit.height / 2);
}

/** Waits for a ready trial, taps the requested silhouette for real, and waits until the next trial is ready. Returns the info read before the tap. */
export async function matchCorrectShadow(page: Page, timeout = 20_000): Promise<ShadowInfo> {
  const before = await waitForShadowReady(page, timeout);
  await tapShadow(page, before.targetId);
  const deadline = Date.now() + timeout;
  for (;;) {
    const info = await getShadowInfo(page);
    if (info && info.ready && !info.done && info.correctCount > before.correctCount) return before;
    if (Date.now() > deadline) throw new Error('the tap on the requested silhouette did not start the next trial');
    await page.waitForTimeout(50);
  }
}

/** The persisted Shadow Match skill of a profile (read-only localStorage read). */
export async function readShadowSkill(page: Page, profile: ProfileTestId, lang: string): Promise<StoredSkill | null> {
  const profileId = profile === 'profile-a' ? 'a' : 'b';
  return page.evaluate(
    ([id, skill]) => {
      const raw = window.localStorage.getItem(`kids-app-adaptive:${id}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { skills?: Record<string, StoredSkill> };
      return parsed.skills?.[skill] ?? null;
    },
    [profileId, `nature-lab.shadow-match.${lang}`] as const,
  );
}

// Who Lives Here? (docs/specs/who-lives-here.md). Hit rectangles from getHabitatInfo are page CSS px.
// ---------------------------------------------------------------------------------------------

export type ReadyHabitatInfo = HabitatInfo & { currentAnimal: NonNullable<HabitatInfo['currentAnimal']> };

/** Seeds the active profile's persisted Who Lives Here? level. Call from `beforeEnter`. */
export async function seedHabitatLevel(page: Page, level: number): Promise<void> {
  await callHook<void>(page, 'seedHabitatLevel', [level]);
}

export function getHabitatInfo(page: Page): Promise<HabitatInfo | null> {
  return callHook<HabitatInfo | null>(page, 'getHabitatInfo');
}

/** Waits until the current animal is on the path and home taps are accepted. */
export async function waitForHabitatReady(page: Page, timeout = 12_000): Promise<ReadyHabitatInfo> {
  await page.waitForFunction(
    () => {
      const info = (window as unknown as { __testHooks__: Hooks }).__testHooks__.getHabitatInfo();
      return info !== null && info.ready && info.currentAnimal !== null;
    },
    undefined,
    { timeout },
  );
  const info = await getHabitatInfo(page);
  if (!info || !info.currentAnimal) throw new Error('no active Who Lives Here? round');
  return info as ReadyHabitatInfo;
}

/** Real tap on a home, using a fresh read of its hit rectangle. */
export async function tapHome(page: Page, homeId: string): Promise<void> {
  const info = await getHabitatInfo(page);
  const home = info?.homes.find((h) => h.id === homeId);
  if (!home) throw new Error(`no home "${homeId}" in the active round`);
  await tapRect(page, home.hit);
}

/** Id of a home that is NOT the current animal's home. */
export function wrongHomeId(info: ReadyHabitatInfo): string {
  const home = info.homes.find((h) => h.id !== info.currentAnimal.homeId);
  if (!home) throw new Error('the round has no second home');
  return home.id;
}

/** Waits for the current animal, taps its home for real, waits until the animal is consumed. Returns the info read before the tap. */
export async function placeCurrentAnimalCorrectly(page: Page, timeout = 12_000): Promise<ReadyHabitatInfo> {
  const before = await waitForHabitatReady(page, timeout);
  await tapHome(page, before.currentAnimal.homeId);
  const deadline = Date.now() + timeout;
  for (;;) {
    const info = await getHabitatInfo(page);
    const changed =
      info === null ||
      info.currentAnimal === null ||
      !info.ready ||
      info.currentAnimal.id !== before.currentAnimal.id ||
      info.round.index !== before.round.index;
    if (changed) return before;
    if (Date.now() > deadline) throw new Error('the tap on the matching home did not change the Who Lives Here? state');
    await page.waitForTimeout(50);
  }
}

/** The chrome kit's read state in Shadow Match (docs/specs/home-h2.md): page CSS rectangles of back and Bip, wiggles, last hint request. */
export interface ShadowKitInfo {
  ready: boolean;
  back: PageRect;
  bip: PageRect;
  bipWiggles: number;
  hintRequested: string | null;
}

/** Waits until Shadow Match is ready and the kit's two buttons exist and can be tapped; returns the trial info with the kit. */
export async function waitForShadowKit(page: Page, timeout = 20_000): Promise<ShadowInfo & { kit: ShadowKitInfo }> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const info = (await getShadowInfo(page)) as (ShadowInfo & { kit?: ShadowKitInfo | null }) | null;
    if (info && info.ready && info.kit?.ready) return info as ShadowInfo & { kit: ShadowKitInfo };
    if (Date.now() > deadline) throw new Error(`the Shadow Match kit never became ready; last info: ${JSON.stringify(info)}`);
    await page.waitForTimeout(50);
  }
}

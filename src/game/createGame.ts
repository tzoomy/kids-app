import { isLeaving } from '../anim/transitions';
import { currentBaseSize } from './baseSize';
import Phaser from 'phaser';
import { MapScene } from '../worlds/MapScene';
import { RestaurantScene, seedRestaurantKind, type RoundInfo } from '../games/restaurant/RestaurantScene';
import { HidingScene, type HidingRoundInfo } from '../games/hiding/HidingScene';
import { BubblesScene } from '../games/bubbles/BubblesScene';
import { OrchestraScene, type OrchestraRoundInfo } from '../games/orchestra/OrchestraScene';
import { SortingScene } from '../games/sorting/SortingScene';
import type { SortingInfo } from '../games/sorting/types';
import { seedAdaptiveLevel } from '../games/sorting/seedLevel';
import { PicnicScene } from '../games/picnic/PicnicScene';
import type { PicnicInfo } from '../games/picnic/types';
import { seedPicnicBuild as setPicnicBuildSeed, type PicnicBuildSeed } from '../games/picnic/picnicLogic';
import { HabitatScene } from '../games/habitat/HabitatScene';
import type { HabitatInfo } from '../games/habitat/types';
import { ColouringScene } from '../games/colouring/ColouringScene';
import { WordTrainScene } from '../games/wordTrain/WordTrainScene';
import type { WordTrainInfo } from '../games/wordTrain/wordTrainTypes';
import { loadWordTrain } from '../content/loadContent';
import { ShadowScene } from '../games/hiding/ShadowScene';
import type { ShadowInfo } from '../games/hiding/shadowTypes';
import { BalloonScene } from '../games/balloon/BalloonScene';
import type { BalloonInfo } from '../games/balloon/types';
import { NumberBridgeScene } from '../games/numberBridge/NumberBridgeScene';
import type { NumberBridgeInfo } from '../games/numberBridge/numberBridgeTypes';
import { loadNumberBridge } from '../content/loadContent';
import { SuitcaseScene } from '../games/travelSuitcase/SuitcaseScene';
import type { SuitcaseInfo } from '../games/travelSuitcase/suitcaseTypes';
import { loadTravelSuitcase } from '../content/loadContent';
import { SeedFlowerScene } from '../games/seedFlower/SeedFlowerScene';
import type { SeedFlowerInfo } from '../games/seedFlower/seedFlowerTypes';
import { loadSeedToFlower } from '../content/loadContent';
import { PotionScene } from '../games/potionLab/PotionScene';
import type { PotionInfo } from '../games/potionLab/potionTypes';
import { loadPotionLab } from '../content/loadContent';
import { SinkFloatScene } from '../games/sinkFloat/SinkFloatScene';
import type { SinkFloatInfo } from '../games/sinkFloat/sinkFloatTypes';
import { loadSinkOrFloat } from '../content/loadContent';
import { MagnetScene } from '../games/magicMagnet/MagnetScene';
import { MemoryScene } from '../games/memory/MemoryScene';
import type { MemoryInfo } from '../games/memory/memoryTypes';
import { seedMemoryProgress, type MemoryMode } from '../games/memory/progress';
import type { MagnetInfo } from '../games/magicMagnet/magnetTypes';
import { loadMagicMagnet } from '../content/loadContent';
import type { ColouringInfo, ColouringSeed } from '../games/colouring/types';
import { writeColouringSeed } from '../core/colouring/seed';
import { StickerBoardScene } from '../games/stickers/StickerBoardScene';
import type { StickerBoardInfo, StickerBoardSeed } from '../games/stickers/types';
import { writeStickerBoardSeed } from '../core/stickers/seed';
import { LetterMonsterScene } from '../games/letterMonster/LetterMonsterScene';
import type { LetterMonsterInfo } from '../games/letterMonster/letterMonsterTypes';
import { loadLetterMonster } from '../content/loadContent';
import { WardrobeScene } from '../games/wardrobe/WardrobeScene';
import type { VisibleBearOutfit, WardrobeInfo, WardrobeSeed } from '../games/wardrobe/wardrobeTypes';
import { listDressedBears } from '../core/wardrobe/dress';
import { applyWardrobeSeed, buildWardrobeInfo } from '../games/wardrobe/wardrobeInfo';
import { loadWardrobeState, saveWardrobeState } from '../core/wardrobe/store';
import { MysteryEggScene } from '../games/mysteryEgg/MysteryEggScene';
import { WorkshopFinishedScene } from '../games/mysteryEgg/workshop/WorkshopFinishedScene';
import { WorkshopLevelScene } from '../games/mysteryEgg/workshop/WorkshopLevelScene';
import { WORKSHOP_LEVEL_SCENES } from './previewRoute';
import { LEVELS as WORKSHOP_LEVELS } from '../games/mysteryEgg/workshop/levels';
import type { MysteryEggInfo, MysteryEggSeed, WorkshopFinishedInfo, WorkshopLevelInfo } from '../games/mysteryEgg/types';
import { seedToSave, mysteryEggKey, saveProgress, repairProgress } from '../games/mysteryEgg/progress';
import type { AppContext } from './appContext';
import { getAppScreen } from '../pwa';
import { installWorkshopLearningClock } from './learningTime';
import type { Store } from '../core/storage/store';
import { seedProfileLanguage } from '../core/storage/schema';
import { PreloadScene } from '../anim/PreloadScene';
import { registerProjectArt } from '../anim/registerArt';
import { skillKey } from '../core/adaptive';
import { localDayKey } from '../core/storage/dayKey';
import { SpeechRecorder, type SpokenLine } from '../core/audio';
import { gameRectToPageRect, type Rect } from '../testing/pageRect';
import { activeReplayButton } from '../ui/gameReplayButton';
import { installSceneBackdropHook } from './sceneBackdropHook';

declare global {
  interface Window {
    __GAME_READY__?: boolean;
    __testHooks__?: {
      goToScreen: (screen: 'map' | 'restaurant' | 'hiding' | 'bubbles' | 'orchestra' | 'sorting' | 'picnic' | 'habitat' | 'colouring' | 'stickers' | 'shadow' | 'letter-monster' | 'balloon' | 'potion-lab' | 'sink-or-float' | 'magic-magnet' | 'travel-suitcase' | 'word-train' | 'number-bridge' | 'seed-flower') => void;
      seedBalanceSec: (sec: number) => void;
      /** Sets the stored restaurant level (1-based, clamped to the track) for every language. Call before entering the restaurant. */
      seedRestaurantLevel: (level: number) => void;
      /** Current restaurant or Who's Hiding? round (null when neither is active); centers are in game coordinates. */
      getRoundInfo: () => RoundInfo | HidingRoundInfo | null;
      /** Current orchestra trial (null when the kitchen is not active). */
      getOrchestraInfo: () => OrchestraRoundInfo | null;
      seedOrchestraLevel: (level: number) => void;
      /** Seeds the active profile's persisted Sorting Beds level (level, cleanStreak 0, recent []) for every language. Call before entering. */
      seedSortingLevel: (level: number) => void;
      /** Seeds the active profile's language (and the deprecated global settings.languages) and persists. Seed only: no navigation, no game action. */
      seedLanguageSetting: (lang: 'en' | 'fr' | 'both') => void;
      /** Writes settings.timeEarning = { enabled } and persists. Seed only: no navigation, no game action, no profile needed. */
      seedTimeEarningEnabled: (enabled: boolean) => void;
      /** Seeds the active profile's persisted Picnic Train level (level, cleanStreak 0, recent []) for every language. Call before entering. */
      seedPicnicLevel: (level: number) => void;
      /** One-shot seed for the next train's size id and (for a missing task) missing count. Call before entering. */
      seedPicnicBuild: (seed: PicnicBuildSeed) => void;
      /** Current Picnic Train (null when PicnicScene is not active or has no train); rectangles are page CSS px. */
      getPicnicInfo: () => PicnicInfo | null;
      /** Current Sorting Beds round (null when SortingScene is not active or has no round); rectangles are page CSS px. */
      getSortingInfo: () => SortingInfo | null;
      /** Seeds the active profile's persisted Who Lives Here? level (level, cleanStreak 0, recent []) for every language. Call before entering. */
      seedHabitatLevel: (level: number) => void;
      /** Current Who Lives Here? round (null when HabitatScene is not active or has no round); rectangles are page CSS px. */
      getHabitatInfo: () => HabitatInfo | null;
      /** Writes the Colouring Time autosave key only. Call on the map, before entering. */
      seedColouringState: (seed: ColouringSeed) => void;
      /** Current Colouring Time page (null when ColouringScene is not active or has no page); rectangles are page CSS px. */
      getColouringInfo: () => ColouringInfo | null;
      /** Writes the Sticker Board autosave key only. Call on the map, before entering. */
      seedStickerBoardState: (seed: StickerBoardSeed) => void;
      /** Current Sticker Board snapshot (null when StickerBoardScene is not active or not ready); rectangles are page CSS px. */
      getStickerBoardInfo: () => StickerBoardInfo | null;
      /** Seeds the active profile's persisted Shadow Match level (cleanStreak 0, recent []) for every language. Call on the map, before entering. */
      seedShadowLevel: (level: number) => void;
      /** Current Shadow Match trial (null when ShadowScene is not active or between trials); rectangles are page CSS px. */
      getShadowInfo: () => ShadowInfo | null;
      /** Seeds the active profile's persisted Letter Monster level. Call before entering. */
      seedLetterMonsterLevel: (level: number) => void;
      /** Current Letter Monster round (null when LetterMonsterScene is not active); rectangles are page CSS px. */
      getLetterMonsterInfo: () => LetterMonsterInfo | null;
      /** Seeds the active profile's persisted Balloon Pop level (cleanStreak 0, recent []) for every language. Call on the map, before entering. */
      seedBalloonLevel: (level: number) => void;
      /** Current Balloon Pop trial (null when BalloonScene is not active or between trials); rectangles are page CSS px. */
      getBalloonInfo: () => BalloonInfo | null;
      /** Seeds the persisted Number Bridge level (cleanStreak 0, recent []) for every language. Call on the map, before entering. */
      seedNumberBridgeLevel: (level: number) => void;
      /** Current Number Bridge state (null when NumberBridgeScene is not active); rectangles are page CSS px. */
      getNumberBridgeInfo: () => NumberBridgeInfo | null;
      /** Same for Who's Hiding?. Call before entering it. */
      seedHidingLevel: (level: number) => void;
      /** Seeds the persisted Word Train level (cleanStreak 0, recent []) for English. Call on the map, before entering. */
      seedWordTrainLevel: (level: number) => void;
      /** Current Word Train state (null when WordTrainScene is not active); rectangles are page CSS px. */
      getWordTrainInfo: () => WordTrainInfo | null;
      /** Seeds the persisted Travel Suitcase level (cleanStreak 0, recent []) for every content language. Call on the map, before entering. */
      seedSuitcaseLevel: (level: number) => void;
      /** Current Travel Suitcase state (null when SuitcaseScene is not active); rectangles are page CSS px. */
      getSuitcaseInfo: () => SuitcaseInfo | null;
      /** Seeds the persisted Seed to Flower level (cleanStreak 0, recent []) for every language. Call on the map, before entering. */
      seedSeedFlowerLevel: (level: number) => void;
      /** Current Seed to Flower plant (null when SeedFlowerScene is not active); rectangles are page CSS px. */
      getSeedFlowerInfo: () => SeedFlowerInfo | null;
      /** Seeds the persisted Potion Lab level (cleanStreak 0, recent []) for every language. Call on the map, before entering. */
      seedPotionLevel: (level: number) => void;
      /** Current Potion Lab state (null when PotionScene is not active); rectangles are page CSS px. */
      getPotionInfo: () => PotionInfo | null;
      /** Writes the active profile's wardrobe state (seed only; merged over the defaults, the starter is kept). Call on the map. */
      seedWardrobeState: (seed: WardrobeSeed) => void;
      /** Writes a named profile's wardrobe state (seed only). Also installed on the profile-select screen, before the game exists. */
      seedWardrobeStateForProfile: (profileId: string, seed: WardrobeSeed) => void;
      /** Accessories actually mounted on the visible bear Characters of the active scenes (a bear with no outfit has `items: []`); rect is page CSS px. */
      getVisibleBearOutfits: () => VisibleBearOutfit[];
      /** The next Animal Restaurant customer is this kind, once (seed only; call on the map). */
      seedRestaurantKind: (kind: string) => void;
      /** Wardrobe snapshot of the current profile; works on the map and in WardrobeScene (null before a profile is picked). */
      getWardrobeInfo: () => WardrobeInfo | null;
      /** Records a completed round through the same AppContext call the games use; returns the newly unlocked item ids. */
      recordCompletedRound: (worldId: string, gameId: string) => string[];
      /** Seeds the persisted Sink or Float level (cleanStreak 0, recent []) for every language. Call on the map, before entering. */
      seedSinkFloatLevel: (level: number) => void;
      /** Current Sink or Float state (null when SinkFloatScene is not active); rectangles are page CSS px. */
      getSinkFloatInfo: () => SinkFloatInfo | null;
      /** Seeds the persisted Magic Magnet level (cleanStreak 0, recent []) for every language. Call on the map, before entering. */
      seedMagnetLevel: (level: number) => void;
      /** Current Magic Magnet state (null when MagnetScene is not active); rectangles are page CSS px. */
      getMagnetInfo: () => MagnetInfo | null;
      /** Writes the active profile's Memory Game progress key only (last mode, pair count and selection; seed only, no navigation). `mode` defaults to `identical`. */
      seedMemoryProgress: (pairCount: number, selected: string[], mode?: MemoryMode) => void;
      /** Current Memory Game state (null when MemoryScene is not active); rectangles are page CSS px. */
      getMemoryInfo: () => MemoryInfo | null;
      /** Writes the active profile's Mystery Egg progress key only (seed only; no navigation, no game action). Call on the map. */
      seedMysteryEggProgress: (seed: MysteryEggSeed) => void;
      /**
       * Free rotation e2e seed (docs/specs/workshop-engine.md AC-31): gives tray part `kind` of Workshop level `level` (a free-placement
       * level) the snap angles `snapAngles`, in memory, until the page reloads. Seed only: no navigation; open the level afterwards. ?e2e=1 only.
       */
      seedWorkshopTrayRotation: (level: number, kind: string, snapAngles: number[]) => void;
      /** Goes through saveProgress (the stale-tab merge), unlike seedMysteryEggProgress which writes raw. */
      saveMysteryEggProgress: (seed: MysteryEggSeed | Record<string, unknown>) => void;
      /** Read-only snapshot of the active Mystery Egg scene (hub or mission); null when neither is active. Rectangles are page CSS px. */
      getMysteryEggInfo: () => MysteryEggInfo | WorkshopLevelInfo | WorkshopFinishedInfo | null;
      /** Emits the workshop door zone's `pointerdown` past input hit-testing (the guard under test); a no-op returning false in phase `map` (it never navigates) or when the workshop hub or its door is not there. ?e2e=1 only. */
      emitGamesDoorPointerDown: () => boolean;
      /** Read-only: the first boot's PreloadScene gate (`idle` | `armed` | `started` | `cancelled`); null before the scene exists. */
      getPreloadInfo: () => { gate: string; queued: number; missing: number } | null;
      /** Whether the current learning session is reporting listening. Read-only, ?e2e=1 only. */
      isListening: () => boolean;
      /** Names of the currently active scenes. */
      getActiveScenes: () => string[];
      /** Game canvas size in game coordinates. */
      getGameSize: () => { width: number; height: number };
      /** Building hit rectangle of a world in page CSS pixels (top-left + size); null when the map is not active or the world has no building. */
      getBuildingHit: (worldId: string) => Rect | null;
      /** Spoken lines requested so far, optionally only those with index >= sinceIndex. */
      getSpokenLines: (sinceIndex?: number) => SpokenLine[];
      getSpokenLineCount: () => number;
      /** The games-room replay button of the scene on screen, or null (page CSS px rect). ?e2e=1 only. */
      getReplayInfo: () => { game: string; taps: number; hasArt: boolean; rect: Rect } | null;
    };
  }
}

export function isE2e(): boolean {
  return new URLSearchParams(window.location.search).get('e2e') === '1';
}

/** ?e2e=1 only. Installs seedTimeEarningEnabled before the Phaser game exists (profile-select). */
export function installEarlyTimeEarningHook(store: Store): void {
  if (!isE2e()) return;
  const current = window.__testHooks__;
  const seedTimeEarningEnabled = (enabled: boolean): void => {
    store.getState().settings.timeEarning = { enabled };
    store.persist();
  };
  window.__testHooks__ = {
    ...(current ?? {}),
    seedTimeEarningEnabled,
    seedWardrobeStateForProfile,
  } as NonNullable<Window['__testHooks__']>;
}

/** ?e2e=1 only: writes a named profile's wardrobe state; needs no active profile (works on the profile-select screen). */
function seedWardrobeStateForProfile(profileId: string, seed: WardrobeSeed): void {
  saveWardrobeState(window.localStorage, profileId, applyWardrobeSeed(seed));
}

const VIEWPORT_DEBOUNCE_MS = 200;
/** Ignore a window change that moves the aspect less than this (browser bars, a toast): the FIT canvas just letterboxes it. */
const MIN_ASPECT_CHANGE = 0.03;
const OVERLAY_RETRY_MS = 300;

/** Scenes a viewport change must not restart: they re-fit on the scale manager's own `resize` event (restarting would only lose a round), or are loading. */
const REFITS_ITSELF: ReadonlySet<string> = new Set([
  'PreloadScene', 'MysteryEggScene', 'WorkshopFinishedScene', 'MemoryScene', 'ColouringScene', 'StickerBoardScene',
  ...Object.values(WORKSHOP_LEVEL_SCENES),
]);

/** A shell DOM screen (a game picker, the Bubbles end screen) sits over the active scene; restarting the scene would wipe it. */
function shellOverlayOpen(): boolean {
  return document.querySelector('.shell-overlay > *, .shell-picker-root > *') !== null;
}

/**
 * Keeps the game size following the window (game-shell AC-33): after the resize settles it re-sizes the game to the viewport's
 * base size (when the aspect really changed) and restarts the active scenes that lay themselves out once in `create`.
 * Kept out of the restart: scenes in REFITS_ITSELF (the workshop levels refit the board on `resize`, so a round survives),
 * a scene that is leaving (its next scene is created at the new size; a restart would drop the launch and its pending map
 * return), the parent screens (`returnFromParent` restarts on exit), and, until it closes, a DOM overlay over the scene.
 */
function followViewport(game: Phaser.Game): void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;
  const restartActive = (): void => {
    if (retry !== null) clearTimeout(retry);
    retry = null;
    if (getAppScreen() === 'parent') return;
    if (shellOverlayOpen()) {
      retry = setTimeout(restartActive, OVERLAY_RETRY_MS);
      return;
    }
    for (const scene of game.scene.getScenes(true)) {
      if (!REFITS_ITSELF.has(scene.scene.key) && !isLeaving(scene)) scene.scene.restart();
    }
  };
  const onViewportChange = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      refitCanvas(game);
      const want = currentBaseSize();
      const { width, height } = game.scale;
      if (width === want.width && height === want.height) return;
      if (Math.abs(want.width / want.height / (width / height) - 1) < MIN_ASPECT_CHANGE) return;
      game.scale.setGameSize(want.width, want.height);
      restartActive();
    }, VIEWPORT_DEBOUNCE_MS);
  };
  window.addEventListener('resize', onViewportChange);
  // A rotate can reach the scale manager before the window's `resize` does; both settle through the same debounce.
  window.addEventListener('orientationchange', onViewportChange);
}

/**
 * Re-fits the FIT canvas to its parent once the window has settled. Phaser's `refresh()` (its own `orientationchange` and
 * `screen.orientation` handler, `setGameSize`) sizes the canvas from the parent size it cached on its last step, then stores the
 * parent's current size; if the rotate had already changed the parent by then, the step sees no change and never re-fits
 * (a 915x412 phone showed the portrait-sized canvas, 412x185, pinned to the right). So re-read the parent first, and refresh
 * when the canvas is not the FIT size of it. The rotate cover is CSS only (`body::after`), it does not touch the canvas.
 */
function refitCanvas(game: Phaser.Game): void {
  const { scale, canvas } = game;
  scale.getParentBounds();
  const k = Math.min(scale.parentSize.width / scale.gameSize.width, scale.parentSize.height / scale.gameSize.height);
  const box = canvas.getBoundingClientRect();
  if (Math.abs(box.width - scale.gameSize.width * k) > 1.5 || Math.abs(box.height - scale.gameSize.height * k) > 1.5) scale.refresh();
}

/** `startScene` boots straight into a scene after preload (the `?level=N` preview route); the default is the workshop home (PR-H1). */
export function createGame(parent: HTMLElement, context: AppContext, startScene?: string): Phaser.Game {
  const { width, height } = currentBaseSize();
  registerProjectArt();

  const game = new Phaser.Game({
    type: isE2e() ? Phaser.CANVAS : Phaser.AUTO,
    parent,
    width,
    height,
    backgroundColor: '#fde9d9',
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    // Only PreloadScene auto-starts (it loads registered art, then starts the workshop home, MysteryEggScene).
    // Map/Restaurant/Bubbles are added inactive and started explicitly on navigation,
    // so their create() doesn't fire until entered.
    scene: [PreloadScene],
    callbacks: { preBoot: (g) => g.registry.set('startScene', startScene ?? null) },
  });

  game.scene.add('MapScene', MapScene, false);
  game.scene.add('RestaurantScene', RestaurantScene, false);
  game.scene.add('HidingScene', HidingScene, false);
  game.scene.add('BubblesScene', BubblesScene, false);
  game.scene.add('OrchestraScene', OrchestraScene, false);
  game.scene.add('SortingScene', SortingScene, false);
  game.scene.add('PicnicScene', PicnicScene, false);
  game.scene.add('HabitatScene', HabitatScene, false);
  game.scene.add('ColouringScene', ColouringScene, false);
  game.scene.add('WordTrainScene', WordTrainScene, false);
  game.scene.add('StickerBoardScene', StickerBoardScene, false);
  game.scene.add('ShadowScene', ShadowScene, false);
  game.scene.add('LetterMonsterScene', LetterMonsterScene, false);
  game.scene.add('BalloonScene', BalloonScene, false);
  game.scene.add('NumberBridgeScene', NumberBridgeScene, false);
  game.scene.add('SuitcaseScene', SuitcaseScene, false);
  game.scene.add('SeedFlowerScene', SeedFlowerScene, false);
  game.scene.add('PotionScene', PotionScene, false);
  game.scene.add('WardrobeScene', WardrobeScene, false);
  game.scene.add('SinkFloatScene', SinkFloatScene, false);
  game.scene.add('MagnetScene', MagnetScene, false);
  game.scene.add('MemoryScene', MemoryScene, false);
  game.scene.add('MysteryEggScene', MysteryEggScene, false);
  // One generic level scene per Workshop level config (src/content/workshop-levels/lNN.json), then the "you finished" end screen.
  for (const [level, key] of Object.entries(WORKSHOP_LEVEL_SCENES)) game.scene.add(key, new WorkshopLevelScene(Number(level)), false);
  game.scene.add('WorkshopFinishedScene', WorkshopFinishedScene, false);
  installSceneBackdropHook(game);
  followViewport(game);

  game.registry.set('appContext', context);
  installWorkshopLearningClock(game, context, getAppScreen);

  // Test/recording hooks exist only with ?e2e=1 (they expose the correct answer).
  const speechRecorder = new SpeechRecorder();
  if (isE2e()) context.audio.setObserver(speechRecorder);
  if (isE2e()) window.__testHooks__ = {
    goToScreen(screen) {
      window.__GAME_READY__ = false;
      const sceneKey =
        screen === 'map' ? 'MapScene'
        : screen === 'restaurant' ? 'RestaurantScene'
        : screen === 'hiding' ? 'HidingScene'
        : screen === 'orchestra' ? 'OrchestraScene'
        : screen === 'sorting' ? 'SortingScene'
        : screen === 'picnic' ? 'PicnicScene'
        : screen === 'habitat' ? 'HabitatScene'
        : screen === 'colouring' ? 'ColouringScene'
        : screen === 'word-train' ? 'WordTrainScene'
        : screen === 'stickers' ? 'StickerBoardScene'
        : screen === 'shadow' ? 'ShadowScene'
        : screen === 'letter-monster' ? 'LetterMonsterScene'
        : screen === 'balloon' ? 'BalloonScene'
        : screen === 'potion-lab' ? 'PotionScene'
        : screen === 'sink-or-float' ? 'SinkFloatScene'
        : screen === 'magic-magnet' ? 'MagnetScene'
        : screen === 'travel-suitcase' ? 'SuitcaseScene'
        : screen === 'number-bridge' ? 'NumberBridgeScene'
        : screen === 'seed-flower' ? 'SeedFlowerScene'
        : 'BubblesScene';
      game.scene.stop('PreloadScene');
      game.scene.stop('MapScene');
      // The workshop is the boot scene since PR-H1: it must not keep running (and taking taps) under the requested screen.
      game.scene.stop('MysteryEggScene');
      game.scene.stop('WorkshopFinishedScene');
      for (const key of Object.values(WORKSHOP_LEVEL_SCENES)) game.scene.stop(key);
      game.scene.stop('RestaurantScene');
      game.scene.stop('HidingScene');
      game.scene.stop('BubblesScene');
      game.scene.stop('OrchestraScene');
      game.scene.stop('WordTrainScene');
      game.scene.stop('SeedFlowerScene');
      game.scene.stop('SortingScene');
      game.scene.stop('PicnicScene');
      game.scene.stop('HabitatScene');
      game.scene.stop('ColouringScene');
      game.scene.stop('StickerBoardScene');
      game.scene.stop('ShadowScene');
      game.scene.stop('LetterMonsterScene');
      game.scene.stop('BalloonScene');
      game.scene.stop('PotionScene');
      game.scene.stop('SinkFloatScene');
      game.scene.stop('WardrobeScene');
      game.scene.stop('MagnetScene');
      game.scene.stop('MemoryScene');
      game.scene.stop('SuitcaseScene');
      game.scene.stop('NumberBridgeScene');
      game.scene.start(sceneKey);
    },
    seedBalanceSec(sec) {
      const state = context.store.getProfileState(context.requireProfileId(), new Date(context.nowMs()));
      state.balanceSec = sec;
      context.store.persist();
    },
    seedRestaurantLevel(level) {
      const profileId = context.requireProfileId();
      const { world, id, languages } = context.content.restaurant;
      for (const lang of languages) {
        const key = skillKey(world, id, lang);
        const stored = context.adaptive.getSkill(profileId, key);
        context.adaptive.setSkill(profileId, key, {
          ...(stored ?? { cleanStreak: 0, recent: [], afterDrop: false, lastPlayedDay: localDayKey(new Date(context.nowMs())), items: {} }),
          level,
          cleanStreak: 0,
          recent: [],
        });
      }
      context.adaptive.persist(profileId);
    },
    seedOrchestraLevel(level) {
      const profileId = context.requireProfileId();
      const { world, id, languages } = context.content.orchestra;
      for (const lang of languages) {
        const key = skillKey(world, id, lang);
        const stored = context.adaptive.getSkill(profileId, key);
        context.adaptive.setSkill(profileId, key, {
          ...(stored ?? { cleanStreak: 0, recent: [], afterDrop: false, lastPlayedDay: localDayKey(new Date(context.nowMs())), items: {} }),
          level,
          cleanStreak: 0,
          recent: [],
        });
      }
      context.adaptive.persist(profileId);
    },
    seedSortingLevel(level) {
      seedAdaptiveLevel(
        context.adaptive,
        context.requireProfileId(),
        context.content.sorting,
        level,
        localDayKey(new Date(context.nowMs())),
      );
    },
    seedHabitatLevel(level) {
      seedAdaptiveLevel(
        context.adaptive,
        context.requireProfileId(),
        context.content.habitat,
        level,
        localDayKey(new Date(context.nowMs())),
      );
    },
    getHabitatInfo() {
      const scene = game.scene.getScene('HabitatScene') as HabitatScene | null;
      return scene && game.scene.isActive('HabitatScene') ? scene.getHabitatInfo() : null;
    },
    seedLanguageSetting(lang) {
      seedProfileLanguage(context.store.getState(), context.currentProfileId, lang);
      context.store.persist();
    },
    seedTimeEarningEnabled(enabled) {
      context.store.getState().settings.timeEarning = { enabled };
      context.store.persist();
    },
    getSortingInfo() {
      const scene = game.scene.getScene('SortingScene') as SortingScene | null;
      return scene && game.scene.isActive('SortingScene') ? scene.getSortingInfo() : null;
    },
    seedPicnicLevel(level) {
      seedAdaptiveLevel(
        context.adaptive,
        context.requireProfileId(),
        context.content.picnic,
        level,
        localDayKey(new Date(context.nowMs())),
      );
    },
    seedPicnicBuild(seed) {
      setPicnicBuildSeed(seed);
    },
    getPicnicInfo() {
      const scene = game.scene.getScene('PicnicScene') as PicnicScene | null;
      return scene && game.scene.isActive('PicnicScene') ? scene.getPicnicInfo() : null;
    },
    seedColouringState(seed) {
      writeColouringSeed(window.localStorage, context.requireProfileId(), seed);
    },
    getColouringInfo() {
      const scene = game.scene.getScene('ColouringScene') as ColouringScene | null;
      return scene && game.scene.isActive('ColouringScene') ? scene.getColouringInfo() : null;
    },
    seedStickerBoardState(seed) {
      writeStickerBoardSeed(window.localStorage, context.requireProfileId(), seed);
    },
    getStickerBoardInfo() {
      const scene = game.scene.getScene('StickerBoardScene') as StickerBoardScene | null;
      return scene && game.scene.isActive('StickerBoardScene') ? scene.getStickerBoardInfo() : null;
    },
    seedShadowLevel(level) {
      const profileId = context.requireProfileId();
      const { world, id, languages } = context.content.shadow;
      for (const lang of languages) {
        const key = skillKey(world, id, lang);
        const stored = context.adaptive.getSkill(profileId, key);
        context.adaptive.setSkill(profileId, key, {
          ...(stored ?? { cleanStreak: 0, recent: [], afterDrop: false, lastPlayedDay: localDayKey(new Date(context.nowMs())), items: {} }),
          level,
          cleanStreak: 0,
          recent: [],
        });
      }
      context.adaptive.persist(profileId);
    },
    getShadowInfo() {
      const scene = game.scene.getScene('ShadowScene') as ShadowScene | null;
      return scene && game.scene.isActive('ShadowScene') ? scene.getShadowInfo() : null;
    },
    seedLetterMonsterLevel(level) {
      seedAdaptiveLevel(
        context.adaptive,
        context.requireProfileId(),
        loadLetterMonster(),
        level,
        localDayKey(new Date(context.nowMs())),
      );
    },
    getLetterMonsterInfo() {
      const scene = game.scene.getScene('LetterMonsterScene') as LetterMonsterScene | null;
      return scene && game.scene.isActive('LetterMonsterScene') ? scene.getLetterMonsterInfo() : null;
    },
    seedBalloonLevel(level) {
      const profileId = context.requireProfileId();
      const { world, id, languages } = context.content.balloon;
      for (const lang of languages) {
        const key = skillKey(world, id, lang);
        const stored = context.adaptive.getSkill(profileId, key);
        context.adaptive.setSkill(profileId, key, {
          ...(stored ?? { cleanStreak: 0, recent: [], afterDrop: false, lastPlayedDay: localDayKey(new Date(context.nowMs())), items: {} }),
          level,
          cleanStreak: 0,
          recent: [],
        });
      }
      context.adaptive.persist(profileId);
    },
    getBalloonInfo() {
      const scene = game.scene.getScene('BalloonScene') as BalloonScene | null;
      return scene && game.scene.isActive('BalloonScene') ? scene.getBalloonInfo() : null;
    },
    seedNumberBridgeLevel(level) {
      seedAdaptiveLevel(context.adaptive, context.requireProfileId(), loadNumberBridge(), level, localDayKey(new Date(context.nowMs())));
    },
    getNumberBridgeInfo() {
      const scene = game.scene.getScene('NumberBridgeScene') as NumberBridgeScene | null;
      return scene && game.scene.isActive('NumberBridgeScene') ? scene.getNumberBridgeInfo() : null;
    },
    seedHidingLevel(level) {
      const profileId = context.requireProfileId();
      const { world, id, languages } = context.content.hiding;
      for (const lang of languages) {
        const key = skillKey(world, id, lang);
        const stored = context.adaptive.getSkill(profileId, key);
        context.adaptive.setSkill(profileId, key, {
          ...(stored ?? { cleanStreak: 0, recent: [], afterDrop: false, lastPlayedDay: localDayKey(new Date(context.nowMs())), items: {} }),
          level,
          cleanStreak: 0,
          recent: [],
        });
      }
      context.adaptive.persist(profileId);
    },
    seedWordTrainLevel(level) {
      seedAdaptiveLevel(context.adaptive, context.requireProfileId(), loadWordTrain(), level, localDayKey(new Date(context.nowMs())));
    },
    getWordTrainInfo() {
      const scene = game.scene.getScene('WordTrainScene') as WordTrainScene | null;
      return scene && game.scene.isActive('WordTrainScene') ? scene.getWordTrainInfo() : null;
    },
    seedPotionLevel(level) {
      seedAdaptiveLevel(context.adaptive, context.requireProfileId(), loadPotionLab(), level, localDayKey(new Date(context.nowMs())));
    },
    getPotionInfo() {
      const scene = game.scene.getScene('PotionScene') as PotionScene | null;
      return scene && game.scene.isActive('PotionScene') ? scene.getPotionInfo() : null;
    },
    seedSinkFloatLevel(level) {
      seedAdaptiveLevel(context.adaptive, context.requireProfileId(), loadSinkOrFloat(), level, localDayKey(new Date(context.nowMs())));
    },
    getSinkFloatInfo() {
      const scene = game.scene.getScene('SinkFloatScene') as SinkFloatScene | null;
      return scene && game.scene.isActive('SinkFloatScene') ? scene.getSinkFloatInfo() : null;
    },
    seedSuitcaseLevel(level) {
      seedAdaptiveLevel(context.adaptive, context.requireProfileId(), loadTravelSuitcase(), level, localDayKey(new Date(context.nowMs())));
    },
    getSuitcaseInfo() {
      const scene = game.scene.getScene('SuitcaseScene') as SuitcaseScene | null;
      return scene && game.scene.isActive('SuitcaseScene') ? scene.getSuitcaseInfo() : null;
    },
    seedSeedFlowerLevel(level) {
      seedAdaptiveLevel(context.adaptive, context.requireProfileId(), loadSeedToFlower(), level, localDayKey(new Date(context.nowMs())));
    },
    getSeedFlowerInfo() {
      const scene = game.scene.getScene('SeedFlowerScene') as SeedFlowerScene | null;
      return scene && game.scene.isActive('SeedFlowerScene') ? scene.getSeedFlowerInfo() : null;
    },
    seedWardrobeState(seed) {
      saveWardrobeState(window.localStorage, context.requireProfileId(), applyWardrobeSeed(seed));
    },
    seedWardrobeStateForProfile,
    seedRestaurantKind,
    getVisibleBearOutfits() {
      const box = game.canvas.getBoundingClientRect();
      const canvasRect = { x: box.left, y: box.top, width: box.width, height: box.height };
      const gameSize = { width: game.scale.width, height: game.scale.height };
      return listDressedBears()
        .filter((bear) => game.scene.isActive(bear.sceneKey))
        .map((bear) => {
          const bounds = bear.bounds();
          return {
            scene: bear.sceneKey,
            items: [...bear.items],
            rect: bounds ? gameRectToPageRect(bounds, canvasRect, gameSize) : null,
          };
        });
    },
    getWardrobeInfo() {
      const profileId = context.currentProfileId;
      if (!profileId) return null;
      return buildWardrobeInfo(
        loadWardrobeState(window.localStorage, profileId),
        context.currentAgeTrack(),
        context.lastWardrobeUnlock,
        game.scene.isActive('WardrobeScene'),
      );
    },
    recordCompletedRound(worldId, gameId) {
      return context.recordCompletedRound(worldId, gameId);
    },
    seedMagnetLevel(level) {
      seedAdaptiveLevel(context.adaptive, context.requireProfileId(), loadMagicMagnet(), level, localDayKey(new Date(context.nowMs())));
    },
    getMagnetInfo() {
      const scene = game.scene.getScene('MagnetScene') as MagnetScene | null;
      return scene && game.scene.isActive('MagnetScene') ? scene.getMagnetInfo() : null;
    },
    seedMemoryProgress(pairCount, selected, mode = 'identical') {
      seedMemoryProgress(window.localStorage, context.requireProfileId(), pairCount, selected, mode);
    },
    getMemoryInfo() {
      const scene = game.scene.getScene('MemoryScene') as MemoryScene | null;
      return scene && game.scene.isActive('MemoryScene') ? scene.getMemoryInfo() : null;
    },
    seedWorkshopTrayRotation(level, kind, snapAngles) {
      const def = WORKSHOP_LEVELS[level];
      const item = def?.tray.find((t) => t.part === kind);
      if (!def || def.placement.mode !== 'free' || !item) throw new Error(`seedWorkshopTrayRotation: level ${String(level)} has no free tray part "${kind}"`);
      item.rotation = { snapAngles: [...snapAngles] };
    },
    seedMysteryEggProgress(seed) {
      window.localStorage.setItem(mysteryEggKey(context.requireProfileId()), JSON.stringify(seedToSave(seed)));
    },
    saveMysteryEggProgress(seed) {
      saveProgress(window.localStorage, context.requireProfileId(), repairProgress(seed));
    },
    getPreloadInfo() {
      const scene = game.scene.getScene('PreloadScene') as PreloadScene | null;
      return scene ? scene.getPreloadInfo() : null;
    },
    getMysteryEggInfo() {
      // The Workshop levels: null until the scene has drawn, never a throw mid-load.
      for (const key of Object.values(WORKSHOP_LEVEL_SCENES)) {
        if (!game.scene.isActive(key)) continue;
        try {
          return (game.scene.getScene(key) as WorkshopLevelScene).getWorkshopLevelInfo();
        } catch {
          return null;
        }
      }
      if (game.scene.isActive('WorkshopFinishedScene')) return (game.scene.getScene('WorkshopFinishedScene') as WorkshopFinishedScene).getWorkshopFinishedInfo();
      if (game.scene.isActive('MysteryEggScene')) return (game.scene.getScene('MysteryEggScene') as MysteryEggScene).getMysteryEggInfo();
      return null;
    },
    emitGamesDoorPointerDown() {
      return game.scene.isActive('MysteryEggScene') ? (game.scene.getScene('MysteryEggScene') as MysteryEggScene).emitDoorPointerDown() : false;
    },
    getOrchestraInfo() {
      const scene = game.scene.getScene('OrchestraScene') as OrchestraScene | null;
      return scene && game.scene.isActive('OrchestraScene') ? scene.getRoundInfo() : null;
    },
    getRoundInfo() {
      if (game.scene.isActive('HidingScene')) return (game.scene.getScene('HidingScene') as HidingScene).getRoundInfo();
      const scene = game.scene.getScene('RestaurantScene') as RestaurantScene | null;
      return scene && game.scene.isActive('RestaurantScene') ? scene.getRoundInfo() : null;
    },
    getActiveScenes() {
      return game.scene.getScenes(true).map((s) => s.scene.key);
    },
    getGameSize() {
      return { width: game.scale.width, height: game.scale.height };
    },
    getBuildingHit(worldId) {
      if (!game.scene.isActive('MapScene')) return null;
      const scene = game.scene.getScene('MapScene') as MapScene | null;
      const gameRect = scene?.getBuildingRect(worldId);
      if (!gameRect) return null;
      const box = game.canvas.getBoundingClientRect();
      return gameRectToPageRect(
        gameRect,
        { x: box.left, y: box.top, width: box.width, height: box.height },
        { width: game.scale.width, height: game.scale.height },
      );
    },
    getSpokenLines(sinceIndex) {
      return speechRecorder.getLines(sinceIndex);
    },
    getSpokenLineCount() {
      return speechRecorder.getCount();
    },
    getReplayInfo() {
      const button = activeReplayButton();
      if (!button) return null;
      return { game: button.game, taps: button.taps, hasArt: button.hasArt, rect: button.pageRect() };
    },
    isListening() {
      return context.isListening();
    },
  };

  return game;
}

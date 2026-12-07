import creditsJson from './content/credits.json';
import { creditsFileSchema } from './content/credits';
import '@fontsource/noto-sans-hebrew/hebrew-400.css';
import '@fontsource/noto-sans-hebrew/hebrew-700.css';
import '@fontsource/noto-sans/latin-400.css';
import '@fontsource/noto-sans/latin-700.css';
import './styles/shell.css';
import type Phaser from 'phaser';
import { Store } from './core/storage/store';
import { AudioManager, DeviceTtsProvider, StaticFileProvider, SfxPlayer } from './core/audio';
import { MysteryEggVoiceProvider } from './games/mysteryEgg/voiceProvider';
import { AppShell } from './ui/shell';
import { AppContext } from './game/appContext';
import { createGame, installEarlyTimeEarningHook, isE2e } from './game/createGame';
import { LAUNCH_STOP_SCENES, launchPlan } from './game/launchScenes';
import { bootScene, parentReturnScene } from './game/homeRoutes';
import type { PreloadScene } from './anim/PreloadScene';
import { WORKSHOP_LEVEL_SCENES, hashRoute, launchNavigation, launchProfileId, parsePreviewRoute, resolveLaunchUrl } from './game/previewRoute';
import { installBackNav } from './game/backNav';
import { setPendingWorldReturn } from './worlds/pendingWorldReturn';
import { initPwa, setAppScreen, setPersistBeforePwaUpdate } from './pwa';
import { loadWorlds, loadAnimalRestaurant, loadKitchenOrchestra, loadSortingBeds, loadPicnicTrain, loadWhosHiding, loadWhoLivesHere, loadLeisureColouring, loadStickerBoard, loadShadowMatch, loadBalloonPop, loadLetterMonster, loadTravelSuitcase, loadWordTrain, loadNumberBridge, loadSeedToFlower, loadPotionLab, loadSinkOrFloat, loadMagicMagnet, loadMemoryGame, loadHeStrings, loadAudioManifest } from './content/loadContent';
import { heLine } from './content/voiceLines';
import { isTimeEarningEnabled } from './core/storage/schema';
import { collectParentLevelGames } from './ui/parentLevels';
import { buildSkillMetaIndex } from './core/adaptive';
import { applyProfileEdit, commitProfileEdit, resetProfileProgress } from './ui/parentProfileEdits';
import { applyE2eTimeEconomyOverride } from './config/features';
import { installFullscreenOnTap } from './ui/fullscreen';
import { mountSceneBackdrop } from './ui/sceneBackdrop';

applyE2eTimeEconomyOverride(window.location.search); // e2e-only ?timeEconomy=1; must run before the Store/AppContext

const shellRoot = document.getElementById('shell-root');
if (!shellRoot) throw new Error('#shell-root missing from web/index.html');

const store = new Store();
installEarlyTimeEarningHook(store);
const audioManager = new AudioManager([
  new StaticFileProvider(loadAudioManifest(), import.meta.env.BASE_URL),
  // Mystery Egg voice ids only; a missing file plays a chime and counts as handled (no device TTS).
  new MysteryEggVoiceProvider(import.meta.env.BASE_URL),
  new DeviceTtsProvider(),
]);
const sfx = new SfxPlayer();
const shell = new AppShell(shellRoot);

const context = new AppContext(store, audioManager, sfx, {
  worlds: loadWorlds(),
  restaurant: loadAnimalRestaurant(),
  orchestra: loadKitchenOrchestra(),
  letterMonster: loadLetterMonster(),
  suitcase: loadTravelSuitcase(),
  wordTrain: loadWordTrain(),
  sorting: loadSortingBeds(),
  picnic: loadPicnicTrain(),
  balloon: loadBalloonPop(),
  numberBridge: loadNumberBridge(),
  hiding: loadWhosHiding(),
  habitat: loadWhoLivesHere(),
  seedToFlower: loadSeedToFlower(),
  potionLab: loadPotionLab(),
  sinkOrFloat: loadSinkOrFloat(),
  magicMagnet: loadMagicMagnet(),
  memory: loadMemoryGame(),
  colouring: loadLeisureColouring(),
  stickers: loadStickerBoard(),
  shadow: loadShadowMatch(),
  he: loadHeStrings(),
}, shell);

let game: Phaser.Game | null = null;
let warmedUp = false;
function warmupAudioOnce(): void {
  if (warmedUp) return;
  warmedUp = true;
  audioManager.warmup();
  sfx.warmup();
}
document.addEventListener('pointerdown', warmupAudioOnce, { once: true });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) store.persist();
});
setPersistBeforePwaUpdate(() => store.persist());
setAppScreen('profile');
initPwa();
// Edge to edge (docs/specs/game-shell.md AC-35): the scene backdrop fills the letterbox; the first tap hides the system bars.
mountSceneBackdrop();
installFullscreenOnTap(document, window, navigator);

function openParentGate(onDone: () => void): void {
  setAppScreen('parent');
  // Test-only bypass behind ?e2e=1 so Playwright can reach the settings screen
  // deterministically. The real multiplication gate stays intact in production.
  if (isE2e()) {
    openParentSettings(onDone);
    return;
  }
  shell.showParentGate(
    () => openParentSettings(onDone),
    () => onDone(),
  );
}

const skillIndex = buildSkillMetaIndex(collectParentLevelGames(context.content as unknown as Record<string, unknown>));

/** `openProfileId` re-opens that child's profile page (after reset balance / +5 minutes). */
function openParentSettings(onDone: () => void, openProfileId?: string): void {
  shell.showParentSettings(
    store.getState(),
    {
      onSave: (settings, edits) => {
        store.getState().settings = settings;
        for (const edit of edits) applyProfileEdit(store.getState().profiles, edit);
        store.persist();
        onDone();
      },
      onProfileChange: (edit) => {
        commitProfileEdit(store.getState(), edit, context.adaptive, skillIndex);
        store.persist();
      },
      onExit: onDone,
      onOpenCredits: () => shell.showCredits(creditsFileSchema.parse(creditsJson).items, () => openParentSettings(onDone)),
      onResetBalance: (profileId) => {
        const s = store.getProfileState(profileId, new Date());
        s.balanceSec = 0;
        s.earnedTodaySec = 0;
        s.carry = 0;
        store.persist();
        openParentSettings(onDone, profileId);
      },
      onResetProgress: (profileId) => {
        resetProfileProgress(context.adaptive, profileId, window.localStorage);
        reloadRunningMysteryEggProgress(profileId);
        openParentSettings(onDone, profileId);
      },
      onPlusFive: (profileId) => {
        const s = store.getProfileState(profileId, new Date());
        s.balanceSec += 300;
        store.persist();
        openParentSettings(onDone, profileId);
      },
    },
    { openProfileId, currentProfileId: context.currentProfileId },
  );
}

let welcomed = false;
/**
 * Plays the Hebrew welcome once. Autoplay may be blocked before the first gesture: then it
 * fails silently and we retry on the first tap on the profile screen (unless that tap picks
 * a profile, which stops the audio).
 */
function welcomeOnce(): void {
  if (welcomed) return;
  const tryPlay = (): void => {
    if (welcomed) return;
    welcomed = true;
    audioManager.play(heLine('welcome')).then(
      (played) => {
        if (!played) armWelcomeOnGesture();
      },
      () => armWelcomeOnGesture(),
    );
  };
  const armWelcomeOnGesture = (): void => {
    welcomed = false;
    document.addEventListener(
      'pointerdown',
      () => {
        if (context.currentProfileId === null && !welcomed) tryPlay();
      },
      { once: true },
    );
  };
  tryPlay();
}

function showProfileSelectScreen(): void {
  setAppScreen('profile');
  const state = store.getState();
  const entries = state.profiles.map((profile) => ({
    profile,
    state: store.getProfileState(profile.id, new Date()),
    showTime: isTimeEarningEnabled(state.settings),
  }));
  shell.showProfileSelect(
    entries,
    (id) => pickProfile(id),
    () => openParentGate(() => showProfileSelectScreen()),
  );
  welcomeOnce();
}

function returnToProfileSelect(): void {
  // Leaving the games-room flow for the profile select: no trail or leisure picker may reopen on the next games room visit.
  setPendingWorldReturn(null);
  store.persist();
  audioManager.stopAll();
  game?.scene.stop('RestaurantScene');
  game?.scene.stop('HidingScene');
  game?.scene.stop('SortingScene');
  game?.scene.stop('PicnicScene');
  game?.scene.stop('HabitatScene');
  game?.scene.stop('ColouringScene');
  game?.scene.stop('NumberBridgeScene');
  game?.scene.stop('WordTrainScene');
  game?.scene.stop('StickerBoardScene');
  game?.scene.stop('ShadowScene');
  game?.scene.stop('MagnetScene');
  game?.scene.stop('MemoryScene');
  game?.scene.stop('LetterMonsterScene');
  game?.scene.stop('SuitcaseScene');
  game?.scene.stop('SeedFlowerScene');
  game?.scene.stop('PotionScene');
  game?.scene.stop('SinkFloatScene');
  game?.scene.stop('BubblesScene');
  game?.scene.stop('BalloonScene');
  game?.scene.stop('MysteryEggScene');
  game?.scene.stop('WorkshopFinishedScene');
  for (const key of Object.values(WORKSHOP_LEVEL_SCENES)) game?.scene.stop(key);
  game?.scene.stop('MapScene');
  context.currentProfileId = null;
  shell.clearChrome();
  showProfileSelectScreen();
}

/**
 * The parent area was opened from the workshop home or the games room (their top bars hold the parent button): restart the one that
 * is showing so it repaints its chrome (time earning may have changed), else start home (docs/specs/home-workshop.md AC-08).
 */
function reloadRunningMysteryEggProgress(profileId: string): void {
  if (!game) return;
  for (const scene of game.scene.getScenes(false)) {
    const s = scene as Phaser.Scene & { profileId?: string; reloadProgressFromStorage?: () => void };
    if (s.profileId === profileId) s.reloadProgressFromStorage?.();
  }
}

function returnFromParent(): void {
  if (!game) return;
  const active = game.scene.getScenes(true).map((s) => s.sys.settings.key);
  const target = parentReturnScene(active);
  if (active.includes(target)) game.scene.getScene(target)?.scene.restart();
  else game.scene.start(target);
}

function pickProfile(profileId: string, startScene?: string): void {
  // A profile pick or a launch route enters the workshop afresh: a trail return left by an earlier game launch is stale.
  setPendingWorldReturn(null);
  setAppScreen('loading');
  context.currentProfileId = profileId;
  audioManager.stopAll();
  warmupAudioOnce();
  // Whatever overlay is on top (the profile select, a parent screen) goes away: a scene started here (a level launch) never clears it.
  shell.clearOverlay();

  if (!game) {
    context.onRequestParent = () =>
      openParentGate(() => {
        shell.clearOverlay();
        returnFromParent();
      });
    context.onExitToProfileSelect = returnToProfileSelect;
    game = createGame(document.getElementById('game-root')!, context, startScene);
  } else {
    // A launch during the first boot's preload is handed to the preload (it starts the requested scene when the art is loaded): starting
    // it here would let the preload start the map over it, and stopping the preload would drop most of the art manifest (AC-16).
    // (No PreloadScene yet means the game was just created and has not booted: `startScene` is read by the preload's init; a launch in that
    // sub-frame gap falls to the direct start below, the same as before the first scene exists.)
    const preload = game.scene.getScene('PreloadScene') as PreloadScene | null;
    if (preload && launchPlan(preload.getPreloadInfo().gate) === 'redirect-preload') {
      preload.redirect(bootScene(startScene));
      return;
    }
    // Every scene that can be running (or about to start) behind a launch, the first boot's PreloadScene included: only the requested
    // scene may run (a resize would otherwise re-inject the map pins onto it, and a finishing preload would start the map over it).
    for (const key of LAUNCH_STOP_SCENES) game.scene.stop(key);
    game.scene.start(bootScene(startScene));
  }
}

// System Back (src/game/backNav.ts): stamps the base history entry before the first screen; the pool refills only on trusted taps.
installBackNav({ win: window, history: window.history, nav: navigator, slots: shell.back });

// Preview route (`?level=N` / `#/workshop/N`): straight into Workshop level N with the age-5 profile (else the first), no profile screen,
// intro or map. Without it the app starts on the profile select exactly as before.
const previewRoute = parsePreviewRoute(window.location.search, window.location.hash);
const previewProfile = launchProfileId(null, store.getState().profiles);
if (previewRoute && previewProfile) pickProfile(previewProfile, previewRoute.scene);
else showProfileSelectScreen();

// A hash-only change (`#/workshop/2`; the launchQueue consumer below routes such a URL in place through `openHashRoute`) opens the
// level in the running app. Any other hash is ignored.
function openHashRoute(): void {
  const route = hashRoute(window.location.hash);
  // The profile that is already selected keeps playing; only the profile screen falls back to the preview profile.
  const profile = launchProfileId(context.currentProfileId, store.getState().profiles);
  if (route && profile) pickProfile(profile, route.scene);
}
window.addEventListener('hashchange', openHashRoute);

// Launch queue (manifest `launch_handler` focus-existing): an icon tap only focuses the open app; a shortcut or link that asks for a
// level (`?level=2`) is delivered here and navigates the open window to it. A plain start_url launch does nothing. Feature-detected.
const launchQueue = (window as unknown as { launchQueue?: { setConsumer(fn: (params: { targetURL?: string }) => void): void } }).launchQueue;
// A cold shortcut launch delivers the page's own URL: no navigation then (it would be one extra reload). Never breaks boot.
try {
  launchQueue?.setConsumer((params) => {
    // Resolved against the page's own URL once: the URL that is checked is the URL that is opened.
    const url = resolveLaunchUrl(params.targetURL, window.location.href);
    if (!url) return;
    // No new history entry without a user activation (it would mark the back pool skippable; docs/specs/home-workshop.md AC-22):
    // a hash-only target replaces the URL in place and routes in the running app, any other URL replaces the page.
    if (launchNavigation(url, window.location.href).kind === 'hash') {
      window.history.replaceState(window.history.state, '', url);
      openHashRoute();
    } else {
      window.location.replace(url);
    }
  });
} catch (err) {
  console.warn('launchQueue.setConsumer failed', err);
}

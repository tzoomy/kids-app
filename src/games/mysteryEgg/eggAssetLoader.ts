// Queues the Mystery Egg art on a scene's Phaser loader and TOLERATES missing files: a failed file is marked missing
// (drawn placeholder) and never throws. Voice and sfx files are played with audio elements (voiceProvider.ts, eggSound.ts).
// The Gemini PR adds the files at the manifest paths; nothing here changes when they land.
import Phaser from 'phaser';
import { GAME_SHELL_ASSET_IDS, WORKSHOP_ASSET_IDS, allAssetsManifest, assetUrl, mysteryEggManifest, planAssetLoads, workshopLibraryManifest } from './assets';
import { UI_BUTTON_IDS, isDeliveredUiButton, uiButtonUrl } from './buttonArt';
import { eggAvailability } from './voiceProvider';

/** Longest the scene waits for the loader before it draws with what it has. */
const LOAD_TIMEOUT_MS = 4000;

const SHELL = new Set<string>(GAME_SHELL_ASSET_IDS);
const WORKSHOP = new Set<string>(WORKSHOP_ASSET_IDS);

/** Art the map needs: the prototype's art and the shell's map, tiles and friends (the `shell-*` slide images load on demand). */
export function mapArtIds(): string[] {
  return Object.entries(mysteryEggManifest())
    .filter(([id, e]) => e.kind !== 'vo' && e.kind !== 'sfx' && !id.startsWith('shell-'))
    .map(([id]) => id);
}

/**
 * Queues art of the manifest (not the audio). By default only the prototype's art is queued (the Workshop game never
 * needs the shell's map, tiles or slides, nor the Workshop L20 art, nor any art-library id); with `ids`, exactly those art ids
 * are queued (the map, the slide player, the L20 scene and a library pack's scene). An alias in `ids` loads once under its
 * canonical texture key; an unknown id throws (`planAssetLoads`).
 */
export function loadEggAssets(scene: Phaser.Scene, base: string, done: () => void, ids?: readonly string[]): void {
  let queued = 0;
  const defaultSkip = new Set<string>([...SHELL, ...WORKSHOP, ...Object.keys(workshopLibraryManifest())]);
  for (const id of planAssetLoads(allAssetsManifest(), defaultSkip, ids)) {
    if (eggAvailability.isMissing(id)) continue;
    if (scene.textures.exists(id)) {
      eggAvailability.markLoaded(id);
      continue;
    }
    scene.load.image(id, assetUrl(id, base));
    queued++;
  }
  // Button faces live under art/ui/ and are not in the pinned egg manifest (that path rule only allows
  // art/mystery-egg and art/game-shell). Queue only ids whose WebP is already in the repo — skip
  // undelivered UI_BUTTON_IDS so the preload does not 404 (home-h2 AC-09 / AC-11 watchErrors) until the art lands.
  for (const id of UI_BUTTON_IDS) {
    if (!isDeliveredUiButton(id)) continue;
    if (eggAvailability.isMissing(id)) continue;
    if (scene.textures.exists(id)) {
      eggAvailability.markLoaded(id);
      continue;
    }
    scene.load.image(id, uiButtonUrl(id, base));
    queued++;
  }
  if (queued === 0) {
    done();
    return;
  }
  let finished = false;
  const onFileComplete = (key: string): void => eggAvailability.markLoaded(key);
  const onError = (file: { key: string }): void => eggAvailability.markMissing(file.key);
  const finish = (): void => {
    if (finished) return;
    finished = true;
    window.clearTimeout(timer);
    scene.load.off(Phaser.Loader.Events.FILE_COMPLETE, onFileComplete);
    scene.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
    scene.load.off(Phaser.Loader.Events.COMPLETE, finish);
    done();
  };
  const timer = window.setTimeout(finish, LOAD_TIMEOUT_MS);
  scene.load.on(Phaser.Loader.Events.FILE_COMPLETE, onFileComplete);
  scene.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
  scene.load.once(Phaser.Loader.Events.COMPLETE, finish);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    finished = true;
    window.clearTimeout(timer);
  });
  scene.load.start();
}

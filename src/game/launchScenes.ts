import { WORKSHOP_PACK_SCENES } from './previewRoute';

// The scenes a launch (profile pick or level hash launch) stops before it starts the requested scene. Spec: docs/specs/workshop-features.md (AC-16).
export const LAUNCH_STOP_SCENES: readonly string[] = [
  'RestaurantScene', 'HidingScene', 'SortingScene', 'PicnicScene', 'HabitatScene', 'ColouringScene', 'NumberBridgeScene', 'WordTrainScene',
  'StickerBoardScene', 'ShadowScene', 'MagnetScene', 'LetterMonsterScene', 'MemoryScene', 'SuitcaseScene', 'SeedFlowerScene', 'PotionScene', 'SinkFloatScene',
  'BubblesScene', 'BalloonScene', 'MysteryEggScene', 'MysteryEggBuildScene', 'WorkshopL20Scene', ...Object.values(WORKSHOP_PACK_SCENES), 'MapScene', 'WardrobeScene', 'OrchestraScene',
];

/**
 * A launch that arrives while the first boot is still preloading must not start its scene over the loader (the preload's own
 * `goNext` would then start the map on top of it), and must not stop the preload either: a stopped loader drops the rest of the art
 * manifest (192 of 309 textures in the e2e). So the launch is handed to the preload as its next scene. Once the preload finished
 * (or there is none) the scene is started directly. Spec: docs/specs/workshop-features.md (AC-16).
 */
export function launchPlan(preloadGate: 'idle' | 'armed' | 'started' | 'cancelled' | null): 'redirect-preload' | 'start-scene' {
  return preloadGate === 'idle' || preloadGate === 'armed' ? 'redirect-preload' : 'start-scene';
}

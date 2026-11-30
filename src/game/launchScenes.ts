// The scenes a launch (profile pick or level hash launch) stops before it starts the requested scene. Spec: docs/specs/workshop-features.md (AC-16).
export const LAUNCH_STOP_SCENES: readonly string[] = [
  // The first boot's preload: its pending `goNext` would start the map on top of the launched scene (AC-16).
  'PreloadScene',
  'RestaurantScene', 'HidingScene', 'SortingScene', 'PicnicScene', 'HabitatScene', 'ColouringScene', 'NumberBridgeScene', 'WordTrainScene',
  'StickerBoardScene', 'ShadowScene', 'MagnetScene', 'LetterMonsterScene', 'SuitcaseScene', 'SeedFlowerScene', 'PotionScene', 'SinkFloatScene',
  'BubblesScene', 'BalloonScene', 'MysteryEggScene', 'MysteryEggBuildScene', 'WorkshopL20Scene', 'MapScene', 'WardrobeScene', 'OrchestraScene',
];

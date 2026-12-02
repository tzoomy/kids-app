// Home navigation (docs/specs/home-workshop.md, PR-H1): Bip's workshop (the Mystery Egg hub) is the home screen after the
// profile pick; the world map is the games room behind the workshop's door. Pure, no Phaser.

/** The home screen: the workshop hub. */
export const HOME_SCENE = 'MysteryEggScene';
/** The games room: the existing world map, re-skinned. */
export const GAMES_ROOM_SCENE = 'MapScene';

/** The scene a profile pick (or the first preload) starts: a launch scene (`?level=20`) when given, else home. */
export function bootScene(startScene?: string | null): string {
  return startScene ? startScene : HOME_SCENE;
}

/** Where closing the parent area returns: the games room when it is showing, else the workshop. */
export function parentReturnScene(activeScenes: readonly string[]): string {
  return activeScenes.includes(GAMES_ROOM_SCENE) ? GAMES_ROOM_SCENE : HOME_SCENE;
}

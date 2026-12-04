// Workshop levels: the HUD every level scene shares, and the tray views and board poses read from each level config. Pure TS, no Phaser.
import type { TrayPartDef, WorkshopLayout } from './WorkshopScene';
import { rectShape, type Placed } from './freePlacement/geometry';
import { BIP_HIT_BOUNDS, HOME_BUTTON, ROBOT_POS, playButtonPlacement } from './hud';
import { LEVELS } from './levels';
import { boardPoseOf, trayViewsOf } from './levelScene';

/** The shared HUD: the L20 tray panel, Play, home and Bip spots (board 1280x800, the tray under the floor line y 700). */
export const PACK_LAYOUT: WorkshopLayout = { tray: { x: 483, y: 750, w: 506, h: 92 }, play: playButtonPlacement(1), home: HOME_BUTTON, robot: ROBOT_POS, robotHitBounds: BIP_HIT_BOUNDS };

/** Free mode: nothing rests under the home button (a part there would sit under the HUD and steal its taps). Tray, Play and Bip are below the board's free area (y > 700). */
export const PACK_KEEP_OUTS: readonly Placed[] = [{ shape: rectShape(HOME_BUTTON.w, HOME_BUTTON.h), at: { x: HOME_BUTTON.x, y: HOME_BUTTON.y } }];

/** One view per def tray copy, from each level config (`decor.scene.tray`), by level number. */
export const PACK_TRAYS: Readonly<Record<number, readonly TrayPartDef[]>> = Object.fromEntries(Object.values(LEVELS).map((def) => [def.id, trayViewsOf(def)]));

/** Where a part sits on the board once placed in `socketId` (dropped at `at`): the level config's pose for it (`decor.scene.poses`), else the drop pose, unturned. */
export function packBoardPose(level: number, kind: string, socketId: string, at: { x: number; y: number }): { x: number; y: number; angle: number } {
  const def = LEVELS[level];
  return def ? boardPoseOf(def, kind, socketId, at) : { x: at.x, y: at.y, angle: 0 };
}

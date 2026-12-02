// Workshop pack levels L2-L4 (docs/specs/workshop-l2-l4.md): the tray views, HUD and board poses the pack scenes share. Pure TS, no Phaser.
import type { TrayPartDef, WorkshopLayout } from './WorkshopScene';
import { rectShape, type Placed } from './freePlacement/geometry';
import { BIP_HIT_BOUNDS, HOME_BUTTON, PLAY_BUTTON, ROBOT_POS } from './l20Hud';
import { L4 } from './levels/l4';

export type PackLevel = 2 | 3 | 4;

const TRAY_Y = 752;
/** The shared HUD: the L20 tray panel, Play, home and Bip spots (board 1280x800, the tray under the floor line y 700). */
export const PACK_LAYOUT: WorkshopLayout = { tray: { x: 530, y: 750, w: 600, h: 92 }, play: PLAY_BUTTON, home: HOME_BUTTON, robot: ROBOT_POS, robotHitBounds: BIP_HIT_BOUNDS };

/** Free mode: nothing rests under the home button (a part there would sit under the HUD and steal its taps). Tray, Play and Bip are below the board's free area (y > 700). */
export const PACK_KEEP_OUTS: readonly Placed[] = [{ shape: rectShape(HOME_BUTTON.w, HOME_BUTTON.h), at: { x: HOME_BUTTON.x, y: HOME_BUTTON.y } }];

const ramp = (id: string, x: number, startFlipped: boolean): TrayPartDef => ({ id, kind: 'ramp', art: 'part-ramp', home: { x, y: TRAY_Y }, trayScale: 0.5, minHit: 80, startFlipped });

/**
 * One view per def tray copy. L2: the ↘ ramp and the ↙ ramp (mirror copies, never flipped). L3: one ramp that arrives ↙ (a tap flips
 * it once placed). L4: the plank, and the decoy ramp, which faces ↙ (its only variant).
 */
export const PACK_TRAYS: Readonly<Record<PackLevel, readonly TrayPartDef[]>> = {
  2: [ramp('ramp1', 410, false), ramp('ramp2', 600, true)],
  3: [ramp('ramp', 500, true)],
  4: [{ id: 'plank', kind: 'plank', art: 'prop-plank', home: { x: 410, y: TRAY_Y }, trayScale: 0.8, minHit: 70 }, ramp('ramp', 620, true)],
};

/**
 * Where a part sits on the board once placed in `socketId` (dropped at `at`), and its angle in degrees clockwise. L4: the plank
 * stands at 90° centred on its spot (its foot on the floor), the decoy ramp sits where the world builds it in P1 (the sim's (812, 580));
 * every other part rests at its drop pose, unturned.
 */
export function packBoardPose(level: number, kind: string, socketId: string, at: { x: number; y: number }): { x: number; y: number; angle: number } {
  if (level === 4 && kind === 'plank') return { x: at.x, y: at.y, angle: 90 };
  if (level === 4 && kind === 'ramp' && socketId === 'P1') return { x: L4.rampP1.x, y: L4.rampP1.y, angle: 0 };
  return { x: at.x, y: at.y, angle: 0 };
}

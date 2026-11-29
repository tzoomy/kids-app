// Free placement: the sound a released part makes. Pure TS, no Phaser. Spec: docs/specs/workshop-free-placement.md (AC-04, "Sound").
import { TRAY } from '../../layout';
import type { Point } from './geometry';
import type { L1DropResult } from './l1Board';

export type DropSfx = 'sfx-pop' | 'sfx-ws-nope';

/**
 * A snap or a legal free drop pops (as before); a rejected drop on the board makes the soft "no" once. A part released inside
 * the tray panel is just put back: no sound (nobody is scolded for tidying up).
 */
export function dropSfx(result: L1DropResult, at: Point): DropSfx | null {
  if (result.kind !== 'return') return 'sfx-pop';
  const inTray = Math.abs(at.x - TRAY.x) <= TRAY.w / 2 && Math.abs(at.y - TRAY.y) <= TRAY.h / 2;
  return inTray ? null : 'sfx-ws-nope';
}

// Free placement: the feedback of a released part: its sound and, for a rejected drop, the non-colour cues (a halo, a puff at
// the rejection point, a short shake). Pure TS, no Phaser. Spec: docs/specs/workshop-free-placement.md (AC-04, "Sound", "Rejected drop").
import { TRAY } from '../../layout';
import type { Point } from './geometry';
import type { L1DropResult } from './l1Board';

export type DropSfx = 'sfx-pop' | 'sfx-ws-nope';

/** Gemini's `fx-reject-halo.webp` (delivered; display 260 x 160: a soft halo around the 240 x 140 ramp art); code-drawn while missing. */
export const REJECT_HALO = { id: 'fx-reject-halo', w: 260, h: 160 } as const;
/** Gemini's `fx-reject-puff` strip (delivered): 3 frames of display 96 x 96 at 6 fps, played once at the rejection point; code-drawn while missing. */
export const REJECT_PUFF = { id: 'fx-reject-puff', w: 96, h: 96, frames: 3, fps: 6 } as const;
/** A short sideways shake of the part at the rejection point before it slides back. */
export const REJECT_SHAKE = { ms: 120, px: 7 } as const;

export interface RejectCue {
  halo: { id: string; x: number; y: number; w: number; h: number };
  puff: { id: string; x: number; y: number; w: number; h: number; frames: number; fps: number };
  shakeMs: number;
}

export interface DropFeedback {
  sfx: DropSfx | null;
  /** Present only for a rejected drop on the board. */
  reject: RejectCue | null;
}

/**
 * A snap or a legal free drop pops (as before) and shows nothing else. A rejected drop on the board plays the soft "no"
 * (`sfx-ws-nope`) once and shows the halo and the puff at the release point plus a short shake, so the refusal is not told by
 * colour or sound alone. A part released inside the tray panel is just put back: no feedback (nobody is scolded for tidying up).
 */
export function dropFeedback(result: L1DropResult, at: Point): DropFeedback {
  if (result.kind !== 'return') return { sfx: 'sfx-pop', reject: null };
  const inTray = Math.abs(at.x - TRAY.x) <= TRAY.w / 2 && Math.abs(at.y - TRAY.y) <= TRAY.h / 2;
  if (inTray) return { sfx: null, reject: null };
  return {
    sfx: 'sfx-ws-nope',
    reject: {
      halo: { ...REJECT_HALO, x: at.x, y: at.y },
      puff: { ...REJECT_PUFF, x: at.x, y: at.y },
      shakeMs: REJECT_SHAKE.ms,
    },
  };
}

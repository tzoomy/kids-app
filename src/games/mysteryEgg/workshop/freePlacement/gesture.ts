// Free placement: tap or drag? A handle that sits on a part must hand a DRAG to the part (lift it) and keep only a TAP for itself.
// Pure TS, no Phaser. Spec: docs/specs/workshop-features.md (AC-15).
import type { Point } from './geometry';

/** Movement (board px) past which a press is a drag: the same threshold the L20 part drag uses. */
export const TAP_DRAG_THRESHOLD = 8;

/** `tap` while the pointer stayed within the threshold of where it went down (inclusive), else `drag`. A non-finite point is a drag. */
export function classifyGesture(down: Point, now: Point, threshold: number = TAP_DRAG_THRESHOLD): 'tap' | 'drag' {
  const d = Math.hypot(now.x - down.x, now.y - down.y);
  return Number.isFinite(d) && d <= threshold ? 'tap' : 'drag';
}

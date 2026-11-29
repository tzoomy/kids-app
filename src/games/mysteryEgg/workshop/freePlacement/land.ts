// Free placement: settle at place. A standing part (a domino) drops to the surface below when it is placed and never
// falls at Play. Pure TS, no Phaser. Spec: docs/specs/workshop-free-placement.md (AC-11). Not wired in PR-A (no domino in L1).
import type { Shape } from './geometry';
import { checkPlacement, type IllegalReason, type LegalityContext } from './legality';

/** A flat top surface: x range and the y of its top edge (board px, y down). */
export interface Surface {
  x1: number;
  x2: number;
  y: number;
}

/** A part dropped more than this far above a surface has no surface to land on. */
export const MAX_LAND_DROP = 120;

export type LandResult = { ok: true; x: number; y: number } | { ok: false; reason: 'no-surface' } | { ok: false; reason: 'illegal'; detail: IllegalReason };

function bottomOffset(shape: Shape): number {
  return shape.kind === 'circle' ? shape.r : Math.max(...shape.points.map((p) => p.y));
}

export function landOnSurface(args: { part: Shape; x: number; y: number; surfaces: readonly Surface[]; context: LegalityContext; maxDrop?: number }): LandResult {
  const { part, x, y, surfaces, context, maxDrop = MAX_LAND_DROP } = args;
  const bottom = y + bottomOffset(part);
  let best: Surface | null = null;
  for (const s of surfaces) {
    if (x < s.x1 || x > s.x2 || s.y < bottom) continue;
    if (!best || s.y < best.y) best = s;
  }
  if (!best || best.y - bottom > maxDrop) return { ok: false, reason: 'no-surface' };
  const landing = { x, y: best.y - bottomOffset(part) };
  const legal = checkPlacement(context, landing);
  if (!legal.ok) return { ok: false, reason: 'illegal', detail: legal.reason };
  return { ok: true, ...landing };
}

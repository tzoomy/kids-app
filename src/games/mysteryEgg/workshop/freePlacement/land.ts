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

/** A footprint may overhang the surface's edge by this much (px) and still count as supported. */
export const OVERHANG_TOLERANCE = 2;

/** `no-surface`: nothing under the part within the drop limit; `overhang`: the first surface under it does not carry its whole width; `illegal`: the landing spot is not legal. */
export type LandResult = { ok: true; x: number; y: number } | { ok: false; reason: 'no-surface' | 'overhang' } | { ok: false; reason: 'illegal'; detail: IllegalReason };

function bottomOffset(shape: Shape): number {
  return shape.kind === 'circle' ? shape.r : Math.max(...shape.points.map((p) => p.y));
}

/** The part's horizontal extent relative to its position. */
function footprint(shape: Shape): { left: number; right: number } {
  if (shape.kind === 'circle') return { left: -shape.r, right: shape.r };
  const xs = shape.points.map((p) => p.x);
  return { left: Math.min(...xs), right: Math.max(...xs) };
}

/**
 * Drops the part straight down onto the HIGHEST surface under its whole footprint (the first thing it would hit). That surface
 * must carry the full width (an overhang of at most `OVERHANG_TOLERANCE` px is allowed), otherwise the part would hang in the
 * air and the drop is rejected with `overhang`. No surface within `maxDrop` is `no-surface`; the landing spot must be legal.
 */
export function landOnSurface(args: { part: Shape; x: number; y: number; surfaces: readonly Surface[]; context: LegalityContext; maxDrop?: number }): LandResult {
  const { part, x, y, surfaces, context, maxDrop = MAX_LAND_DROP } = args;
  if (![x, y].every(Number.isFinite)) return { ok: false, reason: 'illegal', detail: 'invalid' };
  const bottom = y + bottomOffset(part);
  const { left, right } = footprint(part);
  const footLeft = x + left;
  const footRight = x + right;
  let best: Surface | null = null;
  for (const s of surfaces) {
    // Only surfaces below the part that share some width with its footprint can be hit.
    if (s.y < bottom || s.x2 <= footLeft || s.x1 >= footRight) continue;
    if (!best || s.y < best.y) best = s;
  }
  if (!best || best.y - bottom > maxDrop) return { ok: false, reason: 'no-surface' };
  if (footLeft < best.x1 - OVERHANG_TOLERANCE || footRight > best.x2 + OVERHANG_TOLERANCE) return { ok: false, reason: 'overhang' };
  const landing = { x, y: best.y - bottomOffset(part) };
  const legal = checkPlacement(context, landing);
  if (!legal.ok) return { ok: false, reason: 'illegal', detail: legal.reason };
  return { ok: true, ...landing };
}

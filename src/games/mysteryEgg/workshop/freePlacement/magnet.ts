// Free placement: where does a released part end up? Soft magnet to the nearest slot, else it stays if legal, else it
// goes back. Pure TS, no Phaser. Spec: docs/specs/workshop-free-placement.md (AC-01, AC-02, AC-04).
import type { PartKind, SlotDef } from '../../snap';
import type { Point } from './geometry';
import { checkPlacement, type IllegalReason, type LegalityContext } from './legality';

export type FreeDropResult =
  | { kind: 'snap'; slotId: string; x: number; y: number }
  | { kind: 'free'; x: number; y: number }
  | { kind: 'return'; reason: IllegalReason };

/**
 * - The NEAREST slot within `radiusBoard` (Voronoi between slots: a farther slot never wins) attracts the part when it
 *   accepts it, is free, and the part is legal at the slot centre: the part snaps there.
 * - Otherwise the part stays where it was dropped if that is legal.
 * - Otherwise it returns, with the reason. Nothing is ever nudged; only the magnet moves a part, and only to a slot.
 * `occupied` holds the ids of slots that already hold a part (callers remove the part being moved first).
 * `opts.magnet === false` (the parent's snap switch, docs/specs/workshop-features.md AC-01) removes the first rule: nothing ever
 * snaps, a legal drop stays exactly where it was released; the legality checks are unchanged.
 * `opts.slotCtx` (own-slot snap, #259): the context the nearest slot is checked with, per slot; the drop itself always uses `ctx`.
 */
export function resolveFreeDrop(
  part: PartKind,
  drop: Point,
  slots: readonly SlotDef[],
  occupied: ReadonlySet<string>,
  radiusBoard: number,
  ctx: LegalityContext,
  opts: { magnet?: boolean; slotCtx?: (slot: SlotDef) => LegalityContext } = {},
): FreeDropResult {
  let nearest: { slot: SlotDef; d: number } | null = null;
  for (const slot of opts.magnet === false ? [] : slots) {
    const d = Math.hypot(drop.x - slot.x, drop.y - slot.y);
    if (d <= radiusBoard && (!nearest || d < nearest.d)) nearest = { slot, d };
  }
  if (nearest && nearest.slot.accepts.includes(part) && !occupied.has(nearest.slot.id)) {
    const { slot } = nearest;
    if (checkPlacement(opts.slotCtx?.(slot) ?? ctx, slot).ok) return { kind: 'snap', slotId: slot.id, x: slot.x, y: slot.y };
  }
  const legal = checkPlacement(ctx, drop);
  if (legal.ok) return { kind: 'free', x: drop.x, y: drop.y };
  return { kind: 'return', reason: legal.reason };
}

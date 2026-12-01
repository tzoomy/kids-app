// The x facing of a part on the board and the owner of the flip handle, as pure functions (no Phaser) so they are unit-testable.
// Spec: docs/specs/workshop-engine.md (AC-17).

/**
 * The sign of a part's x scale on the board: its fixed facing (`boardScaleX`, e.g. the L20 scissors face left) ignores the flip;
 * otherwise a flipped part is mirrored (-1), an unflipped one is not (1; a flipped L20 ramp points down-left).
 */
export function facingOf(def: { boardScaleX?: number }, flipped: boolean): number {
  if (def.boardScaleX !== undefined) return def.boardScaleX;
  return flipped ? -1 : 1;
}

/** One flip tap: the toggled `flipped` and the x scale to tween to. A fixed-facing part (`boardScaleX`) toggles but keeps its facing. */
export function flipToggle(def: { boardScaleX?: number }, flipped: boolean): { flipped: boolean; scaleX: number } {
  const next = !flipped;
  return { flipped: next, scaleX: facingOf(def, next) };
}

/**
 * The part the (single) flip handle serves among the placed flippable parts: the one the child last pointed at or placed
 * (`ownerId`), else the first. With one flippable part this is always that part.
 */
export function pickFlipPart<T>(placedFlippable: readonly T[], idOf: (item: T) => string, ownerId: string | null): T | undefined {
  return placedFlippable.find((p) => idOf(p) === ownerId) ?? placedFlippable[0];
}

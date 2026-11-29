// Free placement: is a part legal at a spot? Pure TS, no Phaser. Spec: docs/specs/workshop-free-placement.md (AC-04).
import { boundingBox, isValidPlaced, overlapDepth, thinnestDimension, type Box, type Placed, type Point, type Shape } from './geometry';

/** Resting contact (up to this deep) is legal, so a ramp can sit on a bench. For a thin obstacle the tolerance is at most half its thinnest dimension (see `toleranceFor`). */
export const MAX_PENETRATION = 2.5;
/** A bell is a sensor of radius 44; the keep-out around it is the sensor plus this margin. */
export const BELL_KEEPOUT_MARGIN = 8;
/** The playfield: the part's bounding box must lie inside it (the tray is outside). */
export const BOUNDS: Box = { minX: 20, maxX: 1260, minY: 50, maxY: 700 };

/** `invalid`: a NaN or infinite coordinate, or an empty or degenerate shape. */
export type IllegalReason = 'bounds' | 'fixture' | 'bell' | 'keepout' | 'part' | 'invalid';

export interface LegalityContext {
  /** The part's own shape, relative to its position. */
  part: Shape;
  /** Static solids (shelf, table, walls, floor). */
  fixtures: readonly Placed[];
  /** Bells: circles at (x, y) of radius r (the sensor radius; the keep-out adds the margin). */
  sensors: readonly { x: number; y: number; r: number }[];
  /** Zones where nothing may rest (start object, bed, mechanism envelopes). */
  keepOuts: readonly Placed[];
  /** Other kid parts already on the board. */
  others: readonly Placed[];
  bounds: Box;
}

export type Legality = { ok: true } | { ok: false; reason: IllegalReason };

/** 2.5 px, but never more than half of the obstacle's thinnest dimension: a part crossing a thin fixture's full thickness is an overlap. */
function toleranceFor(obstacle: Placed): number {
  return Math.min(MAX_PENETRATION, 0.5 * thinnestDimension(obstacle.shape));
}
const deeper = (a: Placed, b: Placed): boolean => overlapDepth(a, b) > toleranceFor(b);

export function checkPlacement(ctx: LegalityContext, at: Point): Legality {
  const me: Placed = { shape: ctx.part, at };
  const everything = [...ctx.fixtures, ...ctx.keepOuts, ...ctx.others];
  if (!isValidPlaced(me) || !everything.every(isValidPlaced) || !ctx.sensors.every((s) => [s.x, s.y, s.r].every(Number.isFinite))) return { ok: false, reason: 'invalid' };
  const box = boundingBox(me);
  const { bounds } = ctx;
  if (box.minX < bounds.minX || box.maxX > bounds.maxX || box.minY < bounds.minY || box.maxY > bounds.maxY) return { ok: false, reason: 'bounds' };
  if (ctx.fixtures.some((f) => deeper(me, f))) return { ok: false, reason: 'fixture' };
  if (ctx.sensors.some((s) => deeper(me, { shape: { kind: 'circle', r: s.r + BELL_KEEPOUT_MARGIN }, at: { x: s.x, y: s.y } }))) return { ok: false, reason: 'bell' };
  if (ctx.keepOuts.some((k) => deeper(me, k))) return { ok: false, reason: 'keepout' };
  if (ctx.others.some((o) => deeper(me, o))) return { ok: false, reason: 'part' };
  return { ok: true };
}

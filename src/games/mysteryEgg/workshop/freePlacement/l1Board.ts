// Free placement: the mission-1.1 (Workshop L1) board as legality data. Built from layout.ts, so the rules and the physics
// bodies cannot drift apart. Pure TS, no Phaser. Spec: docs/specs/workshop-free-placement.md (AC-04, AC-10).
import { BALL, BED, BELL, FLOOR, PIT_WALL, RAMP_POLY, RAMP_SLOT, RIGHT_WALL, SHELF, SLOTS, TABLE } from '../../layout';
import type { PartKind, SlotDef } from '../../snap';
import { rectShape, rotatedRectShape, type Placed, type Point, type Shape } from './geometry';
import { BOUNDS, type LegalityContext } from './legality';
import { resolveFreeDrop, type FreeDropResult } from './magnet';
import { rotatePolygonShape } from './rotation';
import { floatingShadow, type ShadowEllipse } from './shadow';

/** The ramp piece: the convex silhouette wedge, relative to the part's art centre. */
export const RAMP_SHAPE: Shape = { kind: 'poly', points: RAMP_POLY.map((p) => ({ x: p.x, y: p.y })) };

/** The start object (the ball on the shelf) keeps 60 px of clear space around it (workshop notes §8.2.3). */
export const START_KEEPOUT_MARGIN = 60;
/** The hook the bell hangs from (drawn at (856, 372), 124 x 14). */
const BELL_BRACKET = { x: 856, y: 372, w: 124, h: 14 } as const;

const rect = (r: { x: number; y: number; w: number; h: number }): Placed => ({ shape: rectShape(r.w, r.h), at: { x: r.x, y: r.y } });

export const L1_FIXTURES: readonly Placed[] = [
  { shape: rotatedRectShape(SHELF.w, SHELF.h, SHELF.angle), at: { x: SHELF.x, y: SHELF.y } },
  rect(TABLE),
  rect(RIGHT_WALL),
  rect(FLOOR),
  rect(PIT_WALL),
];

export const L1_KEEP_OUTS: readonly Placed[] = [
  { shape: { kind: 'circle', r: BALL.radius + START_KEEPOUT_MARGIN }, at: { x: BALL.x, y: BALL.y } },
  rect(BED),
  rect(BELL_BRACKET),
];

/** The bell is a sensor: the keep-out is its radius + 8 (legality.ts). */
export const L1_SENSORS = [{ x: BELL.x, y: BELL.y, r: BELL.radius }] as const;

/** Legality context for the ramp on the L1 board, turned by `angleDeg` (the rotate handle); `others` is empty (the ramp is the only part that can be placed). */
export function l1RampContext(others: readonly Placed[] = [], angleDeg = 0): LegalityContext {
  return { part: angleDeg === 0 ? RAMP_SHAPE : rotatePolygonShape(RAMP_SHAPE, angleDeg), fixtures: L1_FIXTURES, sensors: L1_SENSORS, keepOuts: L1_KEEP_OUTS, others, bounds: BOUNDS };
}

/**
 * The intent region of the L1 ramp: the convex hull of the cells where the ramp makes the ball ring the bell in at least
 * 48 of 50 jittered runs, measured on the app's own physics (`tests/unit/workshop-free-placement.sim.test.ts`, 10 px grid,
 * art centre in board px). It is a tilted band; the hint slot sits at its centre. Re-measure when the ramp, the shelf, the
 * bell or the physics config change.
 */
export const RAMP_INTENT_REGION: readonly { x: number; y: number }[] = [
  { x: 410, y: 400 },
  { x: 410, y: 420 },
  { x: 450, y: 500 },
  { x: 460, y: 500 },
  { x: 460, y: 380 },
];

/** The one slot of L1. */
const L1_SLOTS: readonly SlotDef[] = SLOTS;

export type L1DropResult = FreeDropResult | { kind: 'return'; reason: 'wrong-part' };

/**
 * What happens when a tray part is released in mission 1.1. The ramp is free-placed (stays if legal, soft magnet to the slot,
 * rejected on overlap); the ball and the bell are decoys that always return to the tray (AC-12 of `mystery-egg`).
 * `radiusBoard` comes from `magnetRadiusBoard(cssPerBoard)`; `opts.magnet: false` is the parent's snap switch (never snaps).
 */
export function resolveL1Drop(kind: PartKind, drop: Point, radiusBoard: number, opts: { magnet?: boolean; angle?: number } = {}): L1DropResult {
  if (kind !== 'ramp') return { kind: 'return', reason: 'wrong-part' };
  return resolveFreeDrop(kind, drop, L1_SLOTS, new Set(), radiusBoard, l1RampContext([], opts.angle ?? 0), opts);
}

/** The placeholder shadow of a ramp placed away from the slot (a ramp at the slot has none); null when it sits at the slot. */
export function floatingRampShadow(pose: Point): ShadowEllipse | null {
  if (pose.x === RAMP_SLOT.x && pose.y === RAMP_SLOT.y) return null;
  return floatingShadow({ x: pose.x, y: pose.y, w: RAMP_SLOT.w, h: RAMP_SLOT.h });
}

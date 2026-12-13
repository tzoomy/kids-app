// Free placement: part rotation. Snap angles per part (data), stepping, drag-to-angle and the legality of a rotation. Pure TS, no
// Phaser. Spec: docs/specs/workshop-features.md (AC-11, AC-12).
import type { Point, Shape } from './geometry';
import { landOnSurface, type Surface } from './land';
import { checkPlacement, type IllegalReason, type LegalityContext } from './legality';

/**
 * How a part may turn. `fixed`: the spec fixes the angle, no handle is shown (hidden, not locked: a locked cue invites taps that do
 * nothing). `angles`: the child steps through `snapAngles` (degrees, clockwise, the first entry is the arrival angle). `flip`: two
 * mirrored orientations toggled by one tap (the L20 ramp, down-right / down-left). `free` (AC-33): the child turns the part to any whole
 * degree by dragging the handle, a tap turns it `FREE_TAP_STEP` clockwise; `snapAngles[0]` is the arrival angle.
 */
export type PartRotation = { mode: 'fixed' } | { mode: 'angles'; snapAngles: readonly number[] } | { mode: 'flip' } | { mode: 'free'; snapAngles: readonly number[] };

/** A tap on a free rotate handle turns the part this many degrees clockwise (lead decision 2026-12-13). */
export const FREE_TAP_STEP = 15;

/** A list of fewer than 2 finite angles is fixed; with `free` any non-empty finite list is free (one entry = the arrival angle). */
export function rotationOf(snapAngles?: readonly number[], free?: boolean): PartRotation {
  if (!snapAngles || snapAngles.length === 0 || !snapAngles.every(Number.isFinite)) return { mode: 'fixed' };
  if (free === true) return { mode: 'free', snapAngles: [...snapAngles] };
  if (snapAngles.length < 2) return { mode: 'fixed' };
  return { mode: 'angles', snapAngles: [...snapAngles] };
}

export function isRotatable(r: PartRotation): boolean {
  return r.mode !== 'fixed';
}

/** The tray data a rotation is read from (a LevelDef's `tray`). */
type TrayOf = { tray: ReadonlyArray<{ part: string; flip?: 'tap' | 'none'; rotation?: { snapAngles: readonly number[]; free?: boolean } }> };

/**
 * How a tray part kind turns in a level, from the level data (replaces the hard-coded per-level table): `tray[].rotation.snapAngles`
 * with 2+ entries = `angles`; `rotation.free` with 1+ entries = `free` (over the flip: a free ramp keeps its tap flip, the scene's
 * `isFlippable`); else `flip: 'tap'` = `flip`; else `fixed`. A level without `rotation` behaves exactly as before.
 */
export function trayRotation(def: TrayOf, kind: string): PartRotation {
  const item = def.tray.find((t) => t.part === kind);
  if (!item) return { mode: 'fixed' };
  const r = rotationOf(item.rotation?.snapAngles, item.rotation?.free);
  if (r.mode !== 'fixed') return r;
  return item.flip === 'tap' ? { mode: 'flip' } : { mode: 'fixed' };
}

/** The angle a part of `kind` arrives with when placed (the first `snapAngles` entry), or undefined when the level gives none. */
export function arrivalAngle(def: TrayOf, kind: string): number | undefined {
  return def.tray.find((t) => t.part === kind)?.rotation?.snapAngles[0];
}

/**
 * The angle a rotatable part has when it is placed: the angle it already carries (a part the child lifted off the board and puts down
 * again KEEPS it), else the first snap angle (its arrival angle). A part Bip places carries none (designed angle); one that went back to the tray keeps its angle (N2).
 */
export function angleWhenPlaced(carried: number | undefined, snapAngles: readonly number[]): number {
  return carried ?? snapAngles[0];
}

/**
 * The pose a part carries back to the tray (lead decision, follow-ups to the #251 QA review): its current flip and its current child
 * angle, both kept, so the next placement arrives with the same angle and flip. A part that never turned has no carried angle and waits
 * at 0. Bip's own placement does not use this: it sets the designed flip and drops the carried angle.
 */
export function poseKeptOnTrayReturn(current: { readonly flipped: boolean; readonly angle: number | undefined }): { flipped: boolean; angle: number } {
  return { flipped: current.flipped, angle: current.angle ?? 0 };
}

const norm = (deg: number): number => ((deg % 360) + 360) % 360;
/** Circular distance between two angles, 0..180. */
const gap = (a: number, b: number): number => {
  const d = Math.abs(norm(a) - norm(b));
  return Math.min(d, 360 - d);
};

/** The list entry nearest to `deg` (circular distance; the first entry wins a tie). */
export function nearestAngle(angles: readonly number[], deg: number): number {
  let best = angles[0] ?? deg;
  for (const a of angles) if (gap(a, deg) < gap(best, deg)) best = a;
  return best;
}

/** The next snap angle (`dir` -1: the previous), wrapping at the ends. A current angle that is not in the list goes to the nearest entry first. */
export function nextAngle(angles: readonly number[], current: number, dir: 1 | -1 = 1): number {
  if (angles.length < 2) return angles[0] ?? current;
  const here = angles.findIndex((a) => gap(a, nearestAngle(angles, current)) < 1e-9);
  return angles[(here + dir + angles.length) % angles.length];
}

/** An angle in degrees normalised to (-180, 180]. */
export function normaliseAngle(deg: number): number {
  const n = norm(deg);
  return n > 180 ? n - 360 : n;
}

/** A tap on a free rotate handle: `step` degrees clockwise from the current angle, normalised to (-180, 180] (never `nextAngle`: a `[0]` list would never move). */
export function freeStepAngle(current: number, step = FREE_TAP_STEP): number {
  return normaliseAngle(current + step);
}

/** The pointer's angle about a centre: 0 = straight up, 90 = right (clockwise), 0..360. */
export function angleFromPointer(center: Point, pointer: Point): number {
  return norm((Math.atan2(pointer.x - center.x, -(pointer.y - center.y)) * 180) / Math.PI);
}

/**
 * Dragging the handle: the snap angle nearest to the part's start angle plus the sweep of the pointer about the centre; with `free`
 * (AC-33) the start angle plus the sweep itself, rounded to a whole degree and normalised to (-180, 180].
 */
export function dragAngle(angles: readonly number[], startAngle: number, center: Point, startPointer: Point, pointer: Point, free = false): number {
  const sweep = angleFromPointer(center, pointer) - angleFromPointer(center, startPointer);
  if (free) return normaliseAngle(Math.round(startAngle + sweep));
  return nearestAngle(angles, startAngle + sweep);
}

/** A polygon turned clockwise (y down) about its own centre; a circle is unchanged. */
export function rotatePolygonShape(shape: Shape, deg: number): Shape {
  if (shape.kind === 'circle') return shape;
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { kind: 'poly', points: shape.points.map((p) => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c })) };
}

export type RotateResult = { ok: true; angle: number; y?: number } | { ok: false; reason: IllegalReason | 'no-surface' | 'overhang' };

/**
 * Is the part legal at `at` turned to `angle`? `ctx.part` is the UNROTATED shape and `ctx.others` must not contain the part itself.
 * The rotated shape goes through `checkPlacement`; with `surfaces` (a standing part) it re-lands on the surface with the rotated
 * footprint and the result carries the new y. Pure: nothing is changed, a rejection never nudges.
 */
export function rotateTo(args: { ctx: LegalityContext; at: Point; angle: number; surfaces?: readonly Surface[] }): RotateResult {
  const { ctx, at, angle, surfaces } = args;
  if (!Number.isFinite(angle)) return { ok: false, reason: 'invalid' };
  const part = rotatePolygonShape(ctx.part, angle);
  const context = { ...ctx, part };
  if (surfaces) {
    const landed = landOnSurface({ part, x: at.x, y: at.y, surfaces, context });
    if (landed.ok) return { ok: true, angle, y: landed.y };
    return { ok: false, reason: landed.reason === 'illegal' ? landed.detail : landed.reason };
  }
  const legal = checkPlacement(context, at);
  return legal.ok ? { ok: true, angle } : { ok: false, reason: legal.reason };
}

/** The live state of one rotate-handle drag: the preview angle follows the pointer, the last LEGAL angle is what leaving the canvas commits. */
export interface DragAngleTracker {
  /** Feeds the pointer; returns the snap angle the preview shows now (legal or not). */
  move(pointer: Point): number;
  /** The last snap angle reached that was legal (the start angle when none was: the part is where it began). */
  lastLegal(): number;
}

export function createDragAngleTracker(args: {
  angles: readonly number[];
  startAngle: number;
  center: Point;
  startPointer: Point;
  isLegal: (angle: number) => boolean;
  /** Free rotation (AC-33): whole degrees instead of the snap list. */
  free?: boolean;
}): DragAngleTracker {
  const { angles, startAngle, center, startPointer, isLegal, free = false } = args;
  let legal = startAngle;
  return {
    move(pointer) {
      const angle = dragAngle(angles, startAngle, center, startPointer, pointer, free);
      if (angle === startAngle || isLegal(angle)) legal = angle;
      return angle;
    },
    lastLegal: () => legal,
  };
}

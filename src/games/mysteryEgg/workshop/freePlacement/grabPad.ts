// Free placement: invisible grab pads (>= 48 CSS px on both axes) and the pick: own box first, then the nearest box edge, then
// the nearer centre as the tie-break.
// Pure TS, no Phaser. Spec: docs/specs/workshop-free-placement.md (AC-05).
import { cssToBoard } from './scale';

/** The floor of a pad on every axis (decided by the owner), in CSS px. */
export const GRAB_FLOOR_CSS = 48;
/** The default pad is at least this square (CSS px). */
export const GRAB_DEFAULT_CSS = 96;
/** A pad reaches this far beyond the part's box on each side (CSS px), so a grab just outside the sprite still works. */
export const GRAB_SLOP_CSS = 24;

export interface Size {
  w: number;
  h: number;
}

/** Pad size in board px for a part's display box: per axis the larger of box + slop on both sides and the 96 CSS px square (never below the 48 CSS px floor). */
export function grabPadSize(box: Size, cssPerBoard: number): Size {
  const axis = (v: number): number =>
    Math.max(v + 2 * cssToBoard(GRAB_SLOP_CSS, cssPerBoard), cssToBoard(GRAB_DEFAULT_CSS, cssPerBoard), cssToBoard(GRAB_FLOOR_CSS, cssPerBoard));
  return { w: axis(box.w), h: axis(box.h) };
}

export interface GrabPart extends Size {
  id: string;
  /** Centre of the part's display box, board px; `w` and `h` are the display box. */
  x: number;
  y: number;
}

/** A part's grab pad: `w` and `h` are the PAD, `box` is the part's own display box (same centre). */
export interface GrabPad extends GrabPart {
  box: Size;
}

export function padsFor(parts: readonly GrabPart[], cssPerBoard: number): GrabPad[] {
  return parts.map((p) => ({ id: p.id, x: p.x, y: p.y, box: { w: p.w, h: p.h }, ...grabPadSize(p, cssPerBoard) }));
}

/** Distance from a point to the part's own display box (0 inside it). */
function edgeDistance(point: { x: number; y: number }, pad: GrabPad): number {
  const dx = Math.max(0, Math.abs(point.x - pad.x) - pad.box.w / 2);
  const dy = Math.max(0, Math.abs(point.y - pad.y) - pad.box.h / 2);
  return Math.hypot(dx, dy);
}

/**
 * Which part does a touch grab? (1) A touch inside a part's OWN display box goes to that part. (2) Otherwise, among the pads
 * that contain the point, the part whose box EDGE is nearest. (3) Ties: the nearer centre. (A nearest-centre rule let the small
 * decoys steal the wide ramp's own edges, PR #123 review B1.) Fixtures never have pads.
 */
export function pickPart(point: { x: number; y: number }, pads: readonly GrabPad[]): GrabPad | null {
  let best: { pad: GrabPad; edge: number; centre: number } | null = null;
  for (const pad of pads) {
    if (Math.abs(point.x - pad.x) > pad.w / 2 || Math.abs(point.y - pad.y) > pad.h / 2) continue;
    const edge = edgeDistance(point, pad);
    const centre = Math.hypot(point.x - pad.x, point.y - pad.y);
    if (!best || edge < best.edge || (edge === best.edge && centre < best.centre)) best = { pad, edge, centre };
  }
  return best?.pad ?? null;
}

/**
 * A press that lands on both Bip (the tappable robot) and a part's grab pad belongs to the part: the child sees the part drawn above
 * or beside him and expects to pick it up (final review 2: a ramp dropped on Bip could never be lifted again). Bip's tap yields only
 * when a part would really be picked (`canPick`: the build phase with no drag going); otherwise he answers as usual.
 */
export function robotTapYieldsToPart(pressedPartId: string | null, canPick: boolean): boolean {
  return canPick && pressedPartId !== null;
}

/**
 * L1: what a press on Bip does. A part lying under the press is dragged (the press is Bip's, since a press over any object skips the global
 * pointerdown) and Bip says nothing; with a drag already going (a second finger), or outside the build phase, or with no part under him, he
 * answers with the goal hint. Pure, so the order in which Phaser fires the object and scene handlers cannot change the outcome.
 */
export function robotPressAction(input: { phase: string; dragging: boolean; partUnderId: string | null }): 'drag' | 'hint' {
  return robotTapYieldsToPart(input.partUnderId, input.phase === 'build' && !input.dragging) ? 'drag' : 'hint';
}

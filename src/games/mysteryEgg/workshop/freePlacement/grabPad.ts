// Free placement: invisible grab pads (>= 48 CSS px on both axes) and the nearest-centre pick.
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
  /** Centre of the part's display box, board px. */
  x: number;
  y: number;
}

export type GrabPad = GrabPart;

export function padsFor(parts: readonly GrabPart[], cssPerBoard: number): GrabPad[] {
  return parts.map((p) => ({ id: p.id, x: p.x, y: p.y, ...grabPadSize(p, cssPerBoard) }));
}

/** The pad that contains the point; when several do, the one whose centre is nearest. Fixtures have no pads. */
export function pickPart(point: { x: number; y: number }, pads: readonly GrabPad[]): GrabPad | null {
  let best: { pad: GrabPad; d: number } | null = null;
  for (const pad of pads) {
    if (Math.abs(point.x - pad.x) > pad.w / 2 || Math.abs(point.y - pad.y) > pad.h / 2) continue;
    const d = Math.hypot(point.x - pad.x, point.y - pad.y);
    if (!best || d < best.d) best = { pad, d };
  }
  return best?.pad ?? null;
}

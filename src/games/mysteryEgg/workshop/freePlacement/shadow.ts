// Free placement: the soft shadow under a part that floats (an unsupported ramp or plank). Placeholder: a flat ellipse.
// Gemini's real art comes later. Pure TS. Spec: docs/specs/workshop-free-placement.md (AC-12).

export interface PartBox {
  /** Centre of the part's display box, board px. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ShadowEllipse {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  alpha: number;
}

export function floatingShadow(box: PartBox): ShadowEllipse {
  const rx = box.w * 0.4;
  return { cx: box.x, cy: box.y + box.h / 2 + 18, rx, ry: Math.min(rx / 4, Math.max(6, box.h * 0.08)), alpha: 0.22 };
}

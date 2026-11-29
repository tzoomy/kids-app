// Free placement: the soft shadow under a part that floats (an unsupported ramp or plank). Placeholder: a flat ellipse of the
// display size of Gemini's `shadow-ramp-float` (200 x 40 for the 240 px ramp); the real art comes later. Pure TS.
// Spec: docs/specs/workshop-free-placement.md (AC-12).

export interface PartBox {
  /** Centre of the part's display box, board px. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** TODO(Gemini art): `shadow-ramp-float.webp`, display 200 x 40 for a 240 px wide ramp (a separate asset per part width class). */
export const SHADOW_RAMP_FLOAT = { id: 'shadow-ramp-float', w: 200, h: 40, forPartWidth: 240 } as const;

export interface ShadowEllipse {
  id: string;
  cx: number;
  cy: number;
  /** Display size of the ellipse's box (= 2 rx, 2 ry). */
  w: number;
  h: number;
  rx: number;
  ry: number;
  alpha: number;
}

export function floatingShadow(box: PartBox): ShadowEllipse {
  const w = (box.w * SHADOW_RAMP_FLOAT.w) / SHADOW_RAMP_FLOAT.forPartWidth;
  const h = w * (SHADOW_RAMP_FLOAT.h / SHADOW_RAMP_FLOAT.w);
  return { id: SHADOW_RAMP_FLOAT.id, cx: box.x, cy: box.y + box.h / 2 + 18, w, h, rx: w / 2, ry: h / 2, alpha: 0.22 };
}

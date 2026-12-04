// Workshop touch targets (formerly l20Touch.ts; L20 spec AC-18, workshop-features AC-19, used by the generic WorkshopScene): parts, grab
// pads and sockets have a hit of at least 48 CSS px on the shortest side; in-level controls (home, Play, Bip, Continue, rotate/flip
// handles) use the same 48 CSS px floor (the owner dropped the 72 CSS px rule on 2026-12-03). Hits stay fully on screen. Both at every supported viewport (landscape 1280x800 and 1180x820, portrait 820x1180,
// 800x1280 and 768x1024). The board is letterboxed, so one world px is fewer CSS px in portrait: the hit size in WORLD px is computed
// from the live board scale and re-applied on resize. The art keeps its size and place; only the invisible hit areas grow (and, for
// the controls, are nudged on the board). Pure TS, no Phaser.

/** The minimum touch target for a 5-year-old's finger on parts, CSS px (grab pads, sockets, tray pieces). */
export const MIN_TOUCH_CSS = 48;
/**
 * In-level *controls* (Play, Bip, home, rotate/flip handles, Continue): the same 48 CSS px floor as parts (the owner dropped
 * the 72 CSS px rule on 2026-12-03). The home-screen chrome kit's 96 CSS px rule is separate. A control whose art is already
 * larger than 48 CSS px keeps its art-sized hit.
 */
export const CONTROL_HIT_CSS = 48;
/** A safety margin so rounding in the page-rect conversion never lands under the CSS minimum. */
const MARGIN_CSS = 0.5;
/** Board scales below this are treated as broken (a zero-size canvas while the page lays out) and clamped. */
const MIN_SCALE = 0.2;

/** The hit side in world px for a board scale `cssPerWorld` (CSS px per world px). */
export function minHitWorld(cssPerWorld: number): number {
  const s = Number.isFinite(cssPerWorld) && cssPerWorld > 0 ? Math.max(MIN_SCALE, cssPerWorld) : 1;
  return Math.ceil((MIN_TOUCH_CSS + MARGIN_CSS) / s);
}

/** The in-level control hit side in world px (the 48 CSS px floor plus the rounding margin) at the live board scale. */
export function minControlHitWorld(cssPerWorld: number): number {
  const s = Number.isFinite(cssPerWorld) && cssPerWorld > 0 ? Math.max(MIN_SCALE, cssPerWorld) : 1;
  return Math.ceil((CONTROL_HIT_CSS + MARGIN_CSS) / s);
}

/** A hit side: the art, the part's own floor (board px) and the 48 CSS px minimum, whichever is largest. */
export function hitSide(art: number, floor: number, minWorld: number): number {
  return Math.max(art, floor, minWorld);
}

/**
 * The tap target of a scaled picture (Bip, the robot): the size to give its container (local px, before the container's own scale) so the
 * hit is at least `minWorld` world px per side (the 48 CSS px floor for Bip, via `minControlHitWorld`, at the live board scale) and never smaller than the art. The art keeps its
 * size; the hit is invisible. A non-positive or non-finite scale is treated as 1.
 */
export function robotHitSize(artW: number, artH: number, scale: number, minWorld: number): { w: number; h: number } {
  const k = Number.isFinite(scale) && scale > 0 ? scale : 1;
  return { w: hitSide(artW, 0, minWorld / k), h: hitSide(artH, 0, minWorld / k) };
}

export interface HitCandidate {
  id: string;
  /** Centre, world px. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Overlapping hit rects (placed dominoes are 40 px apart, their hit areas are wider): among the rects that contain the point,
 * the one whose CENTRE is nearest wins (the first in the list on an exact tie). Null when none contains it.
 */
export function nearestHit(candidates: readonly HitCandidate[], at: { x: number; y: number }): string | null {
  let best: { id: string; d: number } | null = null;
  for (const c of candidates) {
    if (Math.abs(at.x - c.x) > c.w / 2 || Math.abs(at.y - c.y) > c.h / 2) continue;
    const d = Math.hypot(at.x - c.x, at.y - c.y);
    if (!best || d < best.d) best = { id: c.id, d };
  }
  return best ? best.id : null;
}

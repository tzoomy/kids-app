// Button faces: Gemini's painted WebP at `public/art/ui/<id>.webp` (docs/specs/workshop-features.md AC-19).
// Until that file lands, the fallback is a cream plaque with a brown outline and ONE plain glyph in the button's role (play
// triangle, arrows, house), so a missing file never leaves a blank, unrecognisable disc. The glyph is a temporary stand-in,
// not art: Gemini's WebP replaces the whole face. Continue's fallback uses a violet outline and glyph so it cannot be read as
// Play. Rotate / flip handles keep their existing generated textures under art/mystery-egg/.
import type Phaser from 'phaser';

type G = Phaser.GameObjects.Graphics;

export const BUTTON_ART = {
  plate: 0xfff2d6,
  shade: 0xe4c897,
  outline: 0x8a5a33,
  ink: 0x3b2a22,
  /** Goal-card violet: Continue's fallback outline, so a missing file still does not look like Play. */
  door: 0x8e5bd6,
} as const;

export type PlaqueKind = 'round' | 'rect';

/** Every in-game / chrome-kit button face Gemini must paint. Path: `art/ui/<id>.webp` (2x, <= 60 KB). */
export const UI_BUTTON_IDS = ['ui-play', 'ui-go', 'ui-back', 'ui-skip', 'ui-home', 'ui-continue'] as const;
export type UiButtonId = (typeof UI_BUTTON_IDS)[number];

export type ButtonFace = { id: UiButtonId; kind: PlaqueKind };

export const BUTTON = {
  play: { id: 'ui-play', kind: 'rect' },
  go: { id: 'ui-go', kind: 'round' },
  back: { id: 'ui-back', kind: 'round' },
  skip: { id: 'ui-skip', kind: 'round' },
  home: { id: 'ui-home', kind: 'round' },
  continue: { id: 'ui-continue', kind: 'rect' },
} as const satisfies Record<string, ButtonFace>;

export function uiButtonPath(id: UiButtonId): string {
  return `art/ui/${id}.webp`;
}

export function uiButtonUrl(id: UiButtonId, base: string): string {
  const b = base.endsWith('/') ? base : `${base}/`;
  return `${b}${uiButtonPath(id)}`;
}

/** Build-time presence of `public/art/ui/<id>.webp`. Empty until Gemini lands the files; a rebuild then queues them. */
const UI_BUTTON_WEBP = import.meta.glob('../../../public/art/ui/ui-*.webp');

/** True when that button's WebP is in the repo, so the preload can queue it without a 404. */
export function isDeliveredUiButton(id: UiButtonId): boolean {
  return Object.keys(UI_BUTTON_WEBP).some((path) => path.endsWith(`/${id}.webp`));
}

/**
 * Display size of a button face, keeping the source aspect (pills stay pills, never squashed into the
 * requested box). Sizes by height when that fits the box, otherwise by width.
 */
export function fitArtDisplaySize(boxW: number, boxH: number, texW: number, texH: number): { w: number; h: number } {
  if (!(texW > 0 && texH > 0 && boxW > 0 && boxH > 0)) return { w: boxW, h: boxH };
  const aspect = texW / texH;
  const byHeight = { w: boxH * aspect, h: boxH };
  if (byHeight.w <= boxW + 0.01) return byHeight;
  return { w: boxW, h: boxW / aspect };
}

export type PlaqueColours = { plate: number; outline: number };

/** Plain rounded plaque, centred on (0, 0): fill, a soft bottom shade, and an outline. The plate only; callers add the role glyph. */
export function drawPlaque(g: G, w: number, h: number, kind: PlaqueKind = 'rect', colours: PlaqueColours = BUTTON_ART): void {
  const r = Math.min(w, h) / 2;
  const radius = Math.min(30, r * 0.45);
  const stroke = Math.max(4, Math.min(w, h) * 0.055);
  g.fillStyle(colours.plate, 1);
  if (kind === 'round') g.fillCircle(0, 0, r);
  else g.fillRoundedRect(-w / 2, -h / 2, w, h, radius);
  g.fillStyle(BUTTON_ART.shade, 0.4);
  if (kind === 'round') g.fillEllipse(0, r * 0.32, r * 1.5, r * 0.7);
  else g.fillRoundedRect(-w / 2 + stroke, h * 0.12, w - stroke * 2, h * 0.32, radius * 0.7);
  g.lineStyle(stroke, colours.outline, 1);
  if (kind === 'round') g.strokeCircle(0, 0, r);
  else g.strokeRoundedRect(-w / 2, -h / 2, w, h, radius);
}

/** The glyph, centred on (0, 0), in `ink`; `s` is half the glyph's box in px. A temporary stand-in for the missing WebP. */
function drawGlyph(g: G, id: UiButtonId, size: number, ink: number): void {
  const s = size / 2;
  g.fillStyle(ink, 1);
  switch (id) {
    case 'ui-play':
      // Play triangle, nudged right so it looks optically centred.
      g.fillTriangle(-s * 0.5 + s * 0.12, -s * 0.7, -s * 0.5 + s * 0.12, s * 0.7, s * 0.8 + s * 0.12, 0);
      return;
    case 'ui-go':
    case 'ui-continue':
      // Right arrow: shaft and head.
      g.fillRoundedRect(-s * 0.8, -s * 0.16, s * 1.1, s * 0.32, s * 0.1);
      g.fillTriangle(s * 0.1, -s * 0.62, s * 0.1, s * 0.62, s * 0.85, 0);
      return;
    case 'ui-back':
      // Left arrow: shaft and head.
      g.fillRoundedRect(-s * 0.3, -s * 0.16, s * 1.1, s * 0.32, s * 0.1);
      g.fillTriangle(-s * 0.1, -s * 0.62, -s * 0.1, s * 0.62, -s * 0.85, 0);
      return;
    case 'ui-skip':
      // Skip: a triangle running into a bar.
      g.fillTriangle(-s * 0.6, -s * 0.65, -s * 0.6, s * 0.65, s * 0.45, 0);
      g.fillRoundedRect(s * 0.5, -s * 0.65, s * 0.22, s * 1.3, s * 0.06);
      return;
    case 'ui-home':
      // House: roof, body and a door cut in the plate colour.
      g.fillTriangle(-s * 0.9, -s * 0.05, s * 0.9, -s * 0.05, 0, -s * 0.85);
      g.fillRect(-s * 0.6, -s * 0.05, s * 1.2, s * 0.85);
      g.fillStyle(BUTTON_ART.plate, 1);
      g.fillRect(-s * 0.16, s * 0.28, s * 0.32, s * 0.52);
      return;
  }
}

/** Plaque plus the button's glyph, sized to the plaque's shorter side. */
function fallback(g: G, w: number, h: number, face: ButtonFace, colours?: PlaqueColours): void {
  drawPlaque(g, w, h, face.kind, colours);
  drawGlyph(g, face.id, Math.min(w, h) * 0.52, face.id === 'ui-continue' ? BUTTON_ART.door : BUTTON_ART.ink);
}

/** Fallback faces (plaque and glyph). The live button shows Gemini's WebP when that file has loaded. */
export function drawPlayIcon(g: G, w: number, h: number): void {
  fallback(g, w, h, BUTTON.play);
}
export function drawArrowIcon(g: G, w: number, h: number): void {
  fallback(g, w, h, BUTTON.go);
}
export function drawBackIcon(g: G, w: number, h: number): void {
  fallback(g, w, h, BUTTON.back);
}
export function drawSkipIcon(g: G, w: number, h: number): void {
  fallback(g, w, h, BUTTON.skip);
}
export function drawHomeIcon(g: G, w: number, h: number): void {
  fallback(g, w, h, BUTTON.home);
}
export function drawContinueIcon(g: G, w: number, h: number): void {
  fallback(g, w, h, BUTTON.continue, { plate: BUTTON_ART.plate, outline: BUTTON_ART.door });
}

/** Missing-file fallback for the rotate / flip handle: a plain cream disc (Gemini's texture wins when it loaded). */
export function drawHandleIcon(g: G, side: number, _mode: 'rotate' | 'flip'): void {
  drawPlaque(g, side, side, 'round');
}

export function drawButtonFallback(g: G, w: number, h: number, face: ButtonFace): void {
  fallback(g, w, h, face, face.id === 'ui-continue' ? { plate: BUTTON_ART.plate, outline: BUTTON_ART.door } : undefined);
}

/** Back-compat alias used by the L20 Continue colour test. The plate is cream; the outline is violet. */
export const CONTINUE_COLOURS = {
  base: BUTTON_ART.plate,
  edge: BUTTON_ART.door,
  door: BUTTON_ART.door,
} as const;

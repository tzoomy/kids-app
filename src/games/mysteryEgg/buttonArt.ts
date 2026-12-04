// Button faces: Gemini's painted WebP at `public/art/ui/<id>.webp` (docs/specs/workshop-features.md AC-19).
// Until that file lands, the fallback is a plain cream plaque with a brown outline (palette + rounded shape only —
// no code-drawn arrows, doors, houses or other illustration). Continue's fallback uses a violet outline so it cannot
// be read as Play. Rotate / flip handles keep their existing generated textures under art/mystery-egg/.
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

export type PlaqueColours = { plate: number; outline: number };

/** Plain rounded plaque, centred on (0, 0): fill, a soft bottom shade, and an outline. No icon. */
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

function fallback(g: G, w: number, h: number, kind: PlaqueKind, colours?: PlaqueColours): void {
  drawPlaque(g, w, h, kind, colours);
}

/** Fallback faces (plain plaque only). The live button shows Gemini's WebP when that file has loaded. */
export function drawPlayIcon(g: G, w: number, h: number): void {
  fallback(g, w, h, 'rect');
}
export function drawArrowIcon(g: G, w: number, h: number): void {
  fallback(g, w, h, 'round');
}
export function drawBackIcon(g: G, w: number, h: number): void {
  fallback(g, w, h, 'round');
}
export function drawSkipIcon(g: G, w: number, h: number): void {
  fallback(g, w, h, 'round');
}
export function drawHomeIcon(g: G, w: number, h: number): void {
  fallback(g, w, h, 'round');
}
export function drawContinueIcon(g: G, w: number, h: number): void {
  fallback(g, w, h, 'rect', { plate: BUTTON_ART.plate, outline: BUTTON_ART.door });
}

/** Missing-file fallback for the rotate / flip handle: a plain cream disc (Gemini's texture wins when it loaded). */
export function drawHandleIcon(g: G, side: number, _mode: 'rotate' | 'flip'): void {
  fallback(g, side, side, 'round');
}

export function drawButtonFallback(g: G, w: number, h: number, face: ButtonFace): void {
  if (face.id === 'ui-continue') drawContinueIcon(g, w, h);
  else fallback(g, w, h, face.kind);
}

/** Back-compat alias used by the L20 Continue colour test. The plate is cream; the outline is violet. */
export const CONTINUE_COLOURS = {
  base: BUTTON_ART.plate,
  edge: BUTTON_ART.door,
  door: BUTTON_ART.door,
} as const;

// Shared wooden plaque for every Workshop / chrome-kit / slide button (docs/specs/workshop-features.md AC-19).
// Palette and shading match the Mystery Egg panels and character outlines (`art.ts` panel(): cream fill, brown rim, a darker band
// at the bottom and a light highlight at the top). Icons are painted on the plaque; the plate itself is never the old flat
// Material green, which sat poorly on the painted scenery.
import type Phaser from 'phaser';

type G = Phaser.GameObjects.Graphics;

export const BUTTON_ART = {
  plate: 0xfff2d6,
  shade: 0xe4c897,
  light: 0xfffaf0,
  outline: 0x8a5a33,
  ink: 0x3b2a22,
  /** Painted leaf on the Play / Go / Skip / Back icons (not Material 0x4caf50). */
  play: 0x5a9e4a,
  playInk: 0x2f5c2c,
  /** Goal-card violet: only the Continue door, so it never reads as "play again". */
  door: 0x8e5bd6,
  doorway: 0x3f2a7a,
  doorFrame: 0xffffff,
  roof: 0xc0504d,
} as const;

export type PlaqueKind = 'round' | 'rect';

/** Cream plaque with a soft shade, a highlight and a brown outline, centred on (0, 0). */
export function drawPlaque(g: G, w: number, h: number, kind: PlaqueKind = 'rect'): void {
  const r = Math.min(w, h) / 2;
  const radius = Math.min(30, r * 0.45);
  const stroke = Math.max(4, Math.min(w, h) * 0.055);
  // A soft drop, like the panel's thickness.
  g.fillStyle(0x8a5a33, 0.22);
  if (kind === 'round') g.fillCircle(0, stroke * 0.35, r * 0.98);
  else g.fillRoundedRect(-w / 2, -h / 2 + stroke * 0.4, w, h - stroke * 0.4, radius);
  g.fillStyle(BUTTON_ART.plate, 1);
  if (kind === 'round') g.fillCircle(0, 0, r);
  else g.fillRoundedRect(-w / 2, -h / 2, w, h, radius);
  // Bottom shade and a top highlight (the same language as the cream panels).
  g.fillStyle(BUTTON_ART.shade, 0.45);
  if (kind === 'round') g.fillEllipse(0, r * 0.28, r * 1.55, r * 0.85);
  else g.fillRoundedRect(-w / 2 + stroke, h * 0.08, w - stroke * 2, h * 0.38, radius * 0.7);
  g.fillStyle(BUTTON_ART.light, 0.7);
  if (kind === 'round') g.fillEllipse(0, -r * 0.38, r * 1.15, r * 0.55);
  else g.fillRoundedRect(-w / 2 + stroke * 1.2, -h / 2 + stroke * 0.6, w - stroke * 2.4, h * 0.28, radius * 0.6);
  g.lineStyle(stroke, BUTTON_ART.outline, 1);
  if (kind === 'round') g.strokeCircle(0, 0, r);
  else g.strokeRoundedRect(-w / 2, -h / 2, w, h, radius);
}

function playArrow(g: G, s: number, dir: 1 | -1): void {
  g.fillStyle(BUTTON_ART.play, 1);
  g.lineStyle(Math.max(2, s * 0.08), BUTTON_ART.playInk, 1);
  if (dir === 1) g.fillTriangle(-s * 0.7, -s, -s * 0.7, s, s * 1.1, 0);
  else g.fillTriangle(s * 0.7, -s, s * 0.7, s, -s * 1.1, 0);
  if (dir === 1) g.strokeTriangle(-s * 0.7, -s, -s * 0.7, s, s * 1.1, 0);
  else g.strokeTriangle(s * 0.7, -s, s * 0.7, s, -s * 1.1, 0);
}

export function drawPlayIcon(g: G, w: number, h: number): void {
  drawPlaque(g, w, h, 'rect');
  playArrow(g, Math.min(w, h) * 0.28, 1);
}

export function drawArrowIcon(g: G, w: number, h: number): void {
  drawPlaque(g, w, h, 'round');
  playArrow(g, Math.min(w, h) * 0.22, 1);
}

export function drawBackIcon(g: G, w: number, h: number): void {
  drawPlaque(g, w, h, 'round');
  playArrow(g, Math.min(w, h) * 0.22, -1);
}

export function drawSkipIcon(g: G, w: number, h: number): void {
  drawPlaque(g, w, h, 'round');
  const r = Math.min(w, h) / 2;
  const s = r * 0.28;
  g.fillStyle(BUTTON_ART.play, 1);
  for (const dx of [-s * 0.9, s * 0.7]) g.fillTriangle(dx - s * 0.7, -s, dx - s * 0.7, s, dx + s * 0.8, 0);
}

export function drawHomeIcon(g: G, w: number, h: number): void {
  drawPlaque(g, w, h, 'round');
  const k = Math.min(w, h) / 96;
  g.fillStyle(BUTTON_ART.roof, 1);
  g.fillTriangle(-24 * k, -2 * k, 24 * k, -2 * k, 0, -26 * k);
  g.fillStyle(BUTTON_ART.ink, 1);
  g.fillRect(-16 * k, -2 * k, 32 * k, 26 * k);
  g.fillStyle(BUTTON_ART.plate, 1);
  g.fillRect(-5 * k, 8 * k, 10 * k, 16 * k);
}

/**
 * Continue: the same cream plaque as Play, with a violet door and an arrow walking into it (docs/specs/workshop-l20.md AC-19).
 * Not a play triangle and not a green plate, so a child cannot read it as "run again".
 */
export function drawContinueIcon(g: G, w: number, h: number): void {
  drawPlaque(g, w, h, 'rect');
  const u = Math.min(w, h);
  const dx = 0.1 * u;
  g.fillStyle(BUTTON_ART.doorFrame, 1);
  g.fillRoundedRect(dx, -0.36 * u, 0.3 * u, 0.72 * u, 6);
  g.fillStyle(BUTTON_ART.doorway, 1);
  g.fillRoundedRect(dx + 0.05 * u, -0.3 * u, 0.2 * u, 0.6 * u, 4);
  g.fillStyle(BUTTON_ART.door, 1);
  g.fillRoundedRect(dx + 0.05 * u, -0.3 * u, 0.2 * u, 0.6 * u, 4);
  g.fillStyle(BUTTON_ART.doorFrame, 0.35);
  g.fillRoundedRect(dx + 0.05 * u, -0.3 * u, 0.08 * u, 0.6 * u, 3);
  g.fillStyle(BUTTON_ART.door, 1);
  g.fillCircle(dx + 0.2 * u, 0.02 * u, 0.025 * u);
  g.fillStyle(BUTTON_ART.ink, 1);
  g.fillRect(-0.44 * u, -0.07 * u, 0.36 * u, 0.14 * u);
  g.fillTriangle(-0.12 * u, -0.22 * u, -0.12 * u, 0.22 * u, 0.1 * u, 0);
}

/** Gear (unused in the live HUD today; kept in the same language). */
export function drawGearIcon(g: G, w: number, h: number): void {
  drawPlaque(g, w, h, 'rect');
  g.fillStyle(0xf2b632, 1);
  g.fillCircle(0, 0, 34);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.fillCircle(Math.cos(a) * 40, Math.sin(a) * 40, 9);
  }
  g.fillStyle(BUTTON_ART.outline, 1);
  g.fillCircle(0, 0, 34);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.fillCircle(Math.cos(a) * 40, Math.sin(a) * 40, 9);
  }
  g.fillStyle(0xf2b632, 1);
  g.fillCircle(0, 0, 14);
}

/** Code-drawn rotate / flip handle: the same cream disc and brown ink as the other buttons (Gemini's texture wins when it loaded). */
export function drawHandleIcon(g: G, side: number, mode: 'rotate' | 'flip'): void {
  drawPlaque(g, side, side, 'round');
  const r = side * 0.46;
  const a = r * 0.55;
  const ink = BUTTON_ART.ink;
  g.lineStyle(Math.max(4, side * 0.09), ink, 1);
  g.fillStyle(ink, 1);
  if (mode === 'rotate') {
    // Phaser.Math is used by the view; a plain arc is enough here (the view already imported Phaser).
    g.beginPath();
    g.arc(0, 0, a, (-60 * Math.PI) / 180, (230 * Math.PI) / 180, false);
    g.strokePath();
    const tip = (230 * Math.PI) / 180;
    const cx = Math.cos(tip) * a;
    const cy = Math.sin(tip) * a;
    g.fillTriangle(cx - a * 0.55, cy - a * 0.1, cx + a * 0.2, cy + a * 0.55, cx + a * 0.45, cy - a * 0.35);
  } else {
    g.lineBetween(-a, 0, a, 0);
    g.fillTriangle(-a - a * 0.35, 0, -a + a * 0.25, -a * 0.45, -a + a * 0.25, a * 0.45);
    g.fillTriangle(a + a * 0.35, 0, a - a * 0.25, -a * 0.45, a - a * 0.25, a * 0.45);
  }
}

/** Back-compat alias used by the L20 Continue colour test. The plate is cream; the door is violet. */
export const CONTINUE_COLOURS = {
  base: BUTTON_ART.plate,
  edge: BUTTON_ART.outline,
  door: BUTTON_ART.doorFrame,
  doorway: BUTTON_ART.doorway,
  arrow: BUTTON_ART.ink,
} as const;

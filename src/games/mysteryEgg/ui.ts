// Mystery Egg: big picture-only buttons (no text, no reading), the goal card and the speech cue. Phaser-drawn.
import Phaser from 'phaser';
import { eggArt, panel } from './art';

/** Minimum tap target in board px (the brief asks for about 96). */
export const MIN_TAP = 96;

export interface EggButton {
  container: Phaser.GameObjects.Container;
  /** The drawn (art) size, board px. */
  readonly width: number;
  readonly height: number;
  /** The tappable size, board px: the art size, grown by `fitHit` (invisible; the art keeps its size). */
  readonly hitWidth: number;
  readonly hitHeight: number;
  /** Where the hit's centre sits relative to the container (board px): 0 unless `fitHit` clamped it. The art never moves for it. */
  readonly hitOffsetX: number;
  readonly hitOffsetY: number;
  /**
   * Grows the hit area to at least `minWorld` board px per side (the touch minimum at the current board scale). With `bounds`
   * (board px) the hit's centre is nudged so the whole hit stays inside them; only the invisible hit moves, the art stays put.
   */
  fitHit(minWorld: number, bounds?: { x0: number; y0: number; x1: number; y1: number }): void;
  /** A guard run on every press before the tap: returning true means the press belongs to something else (a part under the hit) and the tap is skipped. */
  setTapGuard(guard: ((pointer: Phaser.Input.Pointer) => boolean) | null): void;
  /** Redraws the art at `w` x `h` board px (the HUD disc follows the live board scale); the hit stays at least the art. */
  setArtSize(w: number, h: number): void;
  /**
   * False until the scene's next frame after creation: Phaser lists a new interactive object (for hit tests) only at the next
   * pre-update, so a tap in the same frame is lost. The e2e read hook reports a button only once this is true.
   */
  readonly ready: boolean;
  setEnabled(on: boolean): void;
}

type Drawer = (g: Phaser.GameObjects.Graphics, w: number, h: number) => void;

export function drawPlayIcon(g: Phaser.GameObjects.Graphics, w: number, h: number): void {
  g.fillStyle(0x4caf50, 1);
  g.fillRoundedRect(-w / 2, -h / 2, w, h, 30);
  g.lineStyle(6, 0x2e7d32, 1);
  g.strokeRoundedRect(-w / 2, -h / 2, w, h, 30);
  g.fillStyle(0xffffff, 1);
  const s = Math.min(w, h) * 0.3;
  g.fillTriangle(-s * 0.7, -s, -s * 0.7, s, s * 1.1, 0);
}

export function drawArrowIcon(g: Phaser.GameObjects.Graphics, w: number, h: number): void {
  g.fillStyle(0x4caf50, 1);
  g.fillCircle(0, 0, Math.min(w, h) / 2);
  g.lineStyle(6, 0x2e7d32, 1);
  g.strokeCircle(0, 0, Math.min(w, h) / 2);
  g.fillStyle(0xffffff, 1);
  const s = Math.min(w, h) * 0.22;
  g.fillTriangle(-s * 0.6, -s, -s * 0.6, s, s * 1.2, 0);
}

export function drawHomeIcon(g: Phaser.GameObjects.Graphics, w: number, h: number): void {
  // Drawn for a 96 px button; a bigger button (portrait, where the board is scaled down) scales the whole icon.
  const k = Math.min(w, h) / MIN_TAP;
  g.fillStyle(0xfff3d6, 0.95);
  g.fillCircle(0, 0, Math.min(w, h) / 2);
  g.lineStyle(5 * k, 0x8a5a33, 1);
  g.strokeCircle(0, 0, Math.min(w, h) / 2);
  g.fillStyle(0xc0504d, 1);
  g.fillTriangle(-24 * k, -2 * k, 24 * k, -2 * k, 0, -26 * k);
  g.fillStyle(0x8a5a33, 1);
  g.fillRect(-16 * k, -2 * k, 32 * k, 26 * k);
  g.fillStyle(0xfff3d6, 1);
  g.fillRect(-5 * k, 8 * k, 10 * k, 16 * k);
}

/** Picture-only skip icon (code UI, no art id): a green round button with a double "next" arrow. */
export function drawSkipIcon(g: Phaser.GameObjects.Graphics, w: number, h: number): void {
  const r = Math.min(w, h) / 2;
  g.fillStyle(0x4caf50, 1);
  g.fillCircle(0, 0, r);
  g.lineStyle(6, 0x2e7d32, 1);
  g.strokeCircle(0, 0, r);
  g.fillStyle(0xffffff, 1);
  const s = r * 0.32;
  for (const dx of [-s * 0.9, s * 0.7]) g.fillTriangle(dx - s * 0.7, -s, dx - s * 0.7, s, dx + s * 0.8, 0);
}

export function drawGearIcon(g: Phaser.GameObjects.Graphics, w: number, h: number): void {
  g.fillStyle(0xf2b632, 1);
  g.fillRoundedRect(-w / 2, -h / 2, w, h, 34);
  g.lineStyle(6, 0x8a5a33, 1);
  g.strokeRoundedRect(-w / 2, -h / 2, w, h, 34);
  g.fillStyle(0x8a5a33, 1);
  g.fillCircle(0, 0, 34);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.fillCircle(Math.cos(a) * 40, Math.sin(a) * 40, 9);
  }
  g.fillStyle(0xf2b632, 1);
  g.fillCircle(0, 0, 14);
}

/**
 * A big tappable button drawn from `draw`; `onTap` fires on pointer-up inside after a press, with a squash for feedback. The art is at
 * least `minSide` board px (default `MIN_TAP`); the Workshop in-level HUD passes 0 and sizes its disc itself (`hudButtonSize`).
 */
export function makeButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  draw: Drawer,
  onTap: () => void,
  minSide = MIN_TAP,
): EggButton {
  let width = Math.max(w, minSide);
  let height = Math.max(h, minSide);
  const container = scene.add.container(x, y);
  const g = scene.add.graphics();
  draw(g, width, height);
  container.add(g);
  container.setSize(width, height);
  container.setInteractive({ useHandCursor: true });
  let hitW = width;
  let hitH = height;
  let offX = 0;
  let offY = 0;
  let hitBounds: { x0: number; y0: number; x1: number; y1: number } | undefined;
  let guard: ((pointer: Phaser.Input.Pointer) => boolean) | null = null;
  let enabled = true;
  let ready = false;
  // 'update' follows the input plugin's pre-update, which is what adds the new object to the hit-test list.
  scene.events.once(Phaser.Scenes.Events.UPDATE, () => {
    ready = true;
  });
  container.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
    if (!enabled) return;
    if (guard?.(pointer)) return;
    scene.tweens.add({ targets: container, scaleX: 0.92, scaleY: 0.92, duration: 70, yoyo: true });
    onTap();
  });
  return {
    container,
    get width() {
      return width;
    },
    get height() {
      return height;
    },
    get hitWidth() {
      return hitW;
    },
    get hitHeight() {
      return hitH;
    },
    get hitOffsetX() {
      return offX;
    },
    get hitOffsetY() {
      return offY;
    },
    fitHit(minWorld: number, bounds?: { x0: number; y0: number; x1: number; y1: number }) {
      hitW = Math.max(width, minWorld);
      hitH = Math.max(height, minWorld);
      if (bounds) hitBounds = bounds;
      offX = 0;
      offY = 0;
      if (hitBounds) {
        // Nudge the hit centre (not the container) so the whole hit stays inside the bounds; a hit larger than them is centred.
        const lo = (a: number, b: number, size: number): number => (b - a >= size ? a + size / 2 : (a + b) / 2);
        const hi = (a: number, b: number, size: number): number => (b - a >= size ? b - size / 2 : (a + b) / 2);
        const cx = Math.min(hi(hitBounds.x0, hitBounds.x1, hitW), Math.max(lo(hitBounds.x0, hitBounds.x1, hitW), container.x));
        const cy = Math.min(hi(hitBounds.y0, hitBounds.y1, hitH), Math.max(lo(hitBounds.y0, hitBounds.y1, hitH), container.y));
        offX = cx - container.x;
        offY = cy - container.y;
      }
      container.setSize(hitW, hitH);
      // Resize the existing hit area in place (a removeInteractive + setInteractive in one frame loses the interactive). The rectangle's
      // x/y is the offset of the hit's centre from the container's centre (a container's hit test is centred on its display origin).
      if (container.input?.hitArea) {
        const sx = Math.abs(container.scaleX) || 1;
        const sy = Math.abs(container.scaleY) || 1;
        (container.input.hitArea as Phaser.Geom.Rectangle).setTo(offX / sx, offY / sy, hitW, hitH);
      }
    },
    setTapGuard(next: ((pointer: Phaser.Input.Pointer) => boolean) | null) {
      guard = next;
    },
    setArtSize(w: number, h: number) {
      width = w;
      height = h;
      g.clear();
      draw(g, width, height);
      this.fitHit(Math.min(hitW, hitH));
    },
    get ready() {
      return ready;
    },
    setEnabled(on: boolean) {
      enabled = on;
      container.setAlpha(on ? 1 : 0.45);
    },
  };
}

/** Dotted arrow from (x1,y) to (x2,y) with a head, as on the picture-only goal card. */
function dottedArrow(scene: Phaser.Scene, container: Phaser.GameObjects.Container, x1: number, x2: number, y: number): void {
  const g = scene.add.graphics();
  g.fillStyle(0x8e5bd6, 1);
  for (let x = x1; x < x2 - 14; x += 14) g.fillCircle(x, y, 4);
  g.fillTriangle(x2 - 16, y - 12, x2 - 16, y + 12, x2 + 2, y);
  container.add(g);
}

/** Picture-only goal card: ball -> dotted arrow -> bell -> dotted arrow -> awake cat. Centre (x, y), 560 x 130 at scale 1. */
export function goalCard(scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Container {
  const card = scene.add.container(x, y);
  card.add(panel(scene, 0, 0, 560, 130));
  card.add(eggArt(scene, 'part-ball', -210, 0).setScale(1.2));
  dottedArrow(scene, card, -150, -72, 0);
  card.add(eggArt(scene, 'part-bell', -30, 0).setScale(0.85));
  dottedArrow(scene, card, 30, 100, 0);
  card.add(eggArt(scene, 'cat-awake', 200, 4).setScale(0.36));
  card.setSize(560, 130);
  return card;
}

/** A small speech-bubble cue above (x, y): shows that a voice line is playing (also when its file is missing). */
export function speechCue(scene: Phaser.Scene, x: number, y: number, durationMs = 1800): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y).setDepth(900);
  const g = scene.add.graphics();
  g.fillStyle(0xffffff, 0.95);
  g.fillRoundedRect(-34, -26, 68, 48, 16);
  g.fillTriangle(-6, 20, 10, 20, 0, 36);
  g.lineStyle(4, 0x3b2a22, 1);
  g.strokeRoundedRect(-34, -26, 68, 48, 16);
  g.fillStyle(0x3b2a22, 1);
  for (const dx of [-16, 0, 16]) g.fillCircle(dx, -2, 5);
  c.add(g);
  c.setScale(0);
  scene.tweens.add({ targets: c, scale: 1, duration: 140, ease: 'Back.easeOut' });
  // `Infinity`: the caller keeps the bubble up for as long as its line plays and calls `dismissCue` at the end.
  if (Number.isFinite(durationMs)) fadeCue(scene, c, durationMs);
  return c;
}

function fadeCue(scene: Phaser.Scene, c: Phaser.GameObjects.Container, delay: number): void {
  scene.tweens.add({ targets: c, alpha: 0, delay, duration: 250, onComplete: () => c.destroy() });
}

/** Fades a bubble made with an endless duration out and removes it. */
export function dismissCue(scene: Phaser.Scene, c: Phaser.GameObjects.Container): void {
  if (c.scene) fadeCue(scene, c, 0);
}

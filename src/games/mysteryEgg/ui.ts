// Mystery Egg: big picture-only buttons (no text, no reading), the goal card and the speech cue. Phaser-drawn.
import Phaser from 'phaser';
import { eggArt, panel } from './art';
import { drawButtonFallback, fitArtDisplaySize, type ButtonFace } from './buttonArt';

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
type ButtonLook = Drawer | ButtonFace;

function isFace(look: ButtonLook): look is ButtonFace {
  return typeof look !== 'function';
}

export { BUTTON, drawPlayIcon, drawArrowIcon, drawHomeIcon, drawSkipIcon } from './buttonArt';
export type { ButtonFace, UiButtonId } from './buttonArt';

/**
 * A big tappable button. `look` is a Gemini art slot (`BUTTON.play` etc., WebP at `art/ui/<id>.webp`) or a leftover drawer.
 * When the WebP is loaded it fills the button, keeping the file's aspect (a pill is never squashed into a circle).
 * Otherwise the plaque-and-glyph fallback is drawn.
 * `onTap` fires on pointer-down after a press, with a squash for feedback. The art is at least `minSide` board px
 * (default `MIN_TAP`); the Workshop in-level HUD passes 0 and sizes its disc itself (`hudButtonSize`).
 */
export function makeButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  look: ButtonLook,
  onTap: () => void,
  minSide = MIN_TAP,
): EggButton {
  let width = Math.max(w, minSide);
  let height = Math.max(h, minSide);
  const container = scene.add.container(x, y);
  const g = scene.add.graphics();
  container.add(g);
  let image: Phaser.GameObjects.Image | null = null;
  const artId = isFace(look) ? look.id : null;
  const paint = (): void => {
    g.clear();
    // The texture itself is the source of truth: a chrome-kit Back is created before loadEggAssets
    // finishes, so `eggAvailability.isReady` may still be false when the WebP later lands.
    const ready = Boolean(artId && scene.textures.exists(artId));
    if (ready && artId) {
      if (!image) {
        image = scene.add.image(0, 0, artId);
        container.add(image);
      } else {
        image.setTexture(artId);
      }
      const src = scene.textures.get(artId).getSourceImage() as { width?: number; height?: number };
      const sized = fitArtDisplaySize(width, height, src.width ?? width, src.height ?? height);
      image.setVisible(true).setDisplaySize(sized.w, sized.h);
      g.setVisible(false);
      return;
    }
    image?.setVisible(false);
    g.setVisible(true);
    if (isFace(look)) drawButtonFallback(g, width, height, look);
    else look(g, width, height);
  };
  paint();
  const onFileComplete = (key: string): void => {
    if (artId && key === artId) paint();
  };
  const onLoadComplete = (): void => {
    if (artId && scene.textures.exists(artId)) paint();
  };
  const stopWatching = (): void => {
    scene.load.off(Phaser.Loader.Events.FILE_COMPLETE, onFileComplete);
    scene.load.off(Phaser.Loader.Events.COMPLETE, onLoadComplete);
    // If the button is destroyed first (resize remakes Back, Skip in an overlay), also
    // drop the once(SHUTDOWN) registration so it cannot accumulate on a long-lived scene.
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, stopWatching);
  };
  if (artId) {
    scene.load.on(Phaser.Loader.Events.FILE_COMPLETE, onFileComplete);
    scene.load.on(Phaser.Loader.Events.COMPLETE, onLoadComplete);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, stopWatching);
    container.once(Phaser.GameObjects.Events.DESTROY, stopWatching);
  }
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
      paint();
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

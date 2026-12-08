// Mystery Egg: a 1280x800 "board" drawn in world coordinates and fitted into whatever canvas the app has
// (1280x800 = zoom 1; a wider or taller canvas keeps the whole board and cover-scales its background into the rest).
// Also maps board rectangles to page CSS px for the e2e hook.
import type Phaser from 'phaser';
import { gameRectToPageRect } from '../../testing/pageRect';
import { BOARD } from './layout';
import type { EggPageRect } from './types';

export const BOARD_CENTER = { x: BOARD.width / 2, y: BOARD.height / 2 } as const;

export function fitBoard(scene: Phaser.Scene, background: string): number {
  const cam = scene.cameras.main;
  const zoom = Math.min(scene.scale.width / BOARD.width, scene.scale.height / BOARD.height);
  cam.setZoom(zoom);
  cam.centerOn(BOARD_CENTER.x, BOARD_CENTER.y);
  cam.setBackgroundColor(background);
  followBackdrops(scene);
  return zoom;
}

/** How much bigger than the board its background must be to cover the canvas around the fitted board. */
export function backdropCoverScale(gameWidth: number, gameHeight: number): number {
  const x = gameWidth / BOARD.width;
  const y = gameHeight / BOARD.height;
  return Math.max(x, y) / Math.min(x, y);
}

type Backdrop = Phaser.GameObjects.GameObject & {
  x: number;
  y: number;
  width: number;
  height: number;
  scaleX: number;
  scaleY: number;
  setScale(x: number, y: number): unknown;
};

const following = new WeakSet<Phaser.Scene>();
/** The scale each background had before covering, so a refit never compounds. */
const baseScales = new WeakMap<Backdrop, { x: number; y: number }>();

/**
 * A background is whatever is centred on the board and at least as big as it (art layers, slide pictures, full-board dims).
 * Overlays keep theirs in a container at the origin, whose children are in board coordinates too.
 */
function coverBackdrops(children: readonly unknown[], cover: number): void {
  for (const child of children) {
    const o = child as Backdrop & { list?: unknown[] };
    if (o.list && o.x === 0 && o.y === 0 && o.scaleX === 1 && o.scaleY === 1) coverBackdrops(o.list, cover);
    if (o.x !== BOARD_CENTER.x || o.y !== BOARD_CENTER.y) continue;
    const base = baseScales.get(o) ?? { x: o.scaleX, y: o.scaleY };
    if (!(o.width * base.x >= BOARD.width - 1 && o.height * base.y >= BOARD.height - 1)) continue;
    if (cover === 1 && !baseScales.has(o)) continue;
    baseScales.set(o, base);
    o.setScale(base.x * cover, base.y * cover);
  }
}

/** Scenes add their art after `fitBoard`, so the backgrounds are covered before each render until the scene shuts down. */
function followBackdrops(scene: Phaser.Scene): void {
  if (following.has(scene) || !scene.events) return;
  following.add(scene);
  const cover = (): void => coverBackdrops(scene.children.list, backdropCoverScale(scene.scale.width, scene.scale.height));
  scene.events.on('prerender', cover);
  scene.events.once('shutdown', () => {
    scene.events.off('prerender', cover);
    following.delete(scene);
  });
}

/** Board-space rectangle given by its centre and size -> page CSS px. */
export function boardRectToPage(scene: Phaser.Scene, cx: number, cy: number, w: number, h: number): EggPageRect {
  const zoom = scene.cameras.main.zoom;
  const gw = scene.scale.width;
  const gh = scene.scale.height;
  const gameRect = {
    x: (cx - w / 2 - BOARD_CENTER.x) * zoom + gw / 2,
    y: (cy - h / 2 - BOARD_CENTER.y) * zoom + gh / 2,
    width: w * zoom,
    height: h * zoom,
  };
  const box = scene.game.canvas.getBoundingClientRect();
  return gameRectToPageRect(gameRect, { x: box.left, y: box.top, width: box.width, height: box.height }, { width: gw, height: gh });
}

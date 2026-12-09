// Games-room replay button (docs/specs/game-shell.md AC-34). The face is Gemini's WebP (`ui-replay-<game>` from
// `public/art/ui/replay-<game>.webp`), queued in the preload. When the file is missing, a plain disc in the game's
// colour is shown — no code-drawn icon or vector art. The tap calls `onTap` (the scene decides, through `canReplay`,
// whether the request may be repeated now).
import Phaser from 'phaser';
import { assetUrl } from '../anim/assetLoader';
import { pressSquash } from '../anim/tweens';
import { gameRectToPageRect, type Rect } from '../testing/pageRect';
import { REPLAY_ART_DISPLAY_PX, REPLAY_ART_TO_QUEUE, replayArtKey } from './gameReplayArt';
import { GAME_INK, REPLAY_STYLES, fitReplaySpot, topBarBottomCss, type ReplayGameId, type ReplaySpot } from './gameReplayStyle';

const OUTLINE = 5;

export interface ReplayButtonOptions {
  game: ReplayGameId;
  spot: ReplaySpot;
  depth: number;
  onTap: () => void;
}

export interface ReplayButtonHandle {
  readonly container: Phaser.GameObjects.Container;
  readonly game: ReplayGameId;
  /** Fitted spot in game units after clamping for the current CSS scale and DOM top bar. */
  readonly spot: ReplaySpot;
  /** True when Gemini's WebP is on the button; false when the plain disc fallback is showing. */
  readonly hasArt: boolean;
  /** Taps received so far (read by the e2e hook). */
  readonly taps: number;
  /** The tap rectangle in page CSS px (what a real finger hits). */
  pageRect(): Rect;
  destroy(): void;
}

let active: ReplayButtonHandle | null = null;

/** The replay button of the scene on screen, or null. Read by the ?e2e=1 hook `getReplayInfo`. */
export function activeReplayButton(): ReplayButtonHandle | null {
  return active && active.container.scene ? active : null;
}

/** Queues the eight replay WebP files on a Phaser loader. Missing files only warn; the button uses the plain fallback. */
export function queueReplayArt(scene: Phaser.Scene, base: string): number {
  let queued = 0;
  for (const slot of REPLAY_ART_TO_QUEUE) {
    if (scene.textures.exists(slot.key)) continue;
    scene.load.image(slot.key, assetUrl(base, slot.path));
    queued++;
  }
  return queued;
}

function addFallbackDisc(scene: Phaser.Scene, game: ReplayGameId): Phaser.GameObjects.Graphics {
  const style = REPLAY_STYLES[game];
  const radius = REPLAY_ART_DISPLAY_PX / 2;
  const g = scene.add.graphics();
  g.fillStyle(style.body, 1).fillCircle(0, 0, radius);
  g.lineStyle(OUTLINE, GAME_INK, 1).strokeCircle(0, 0, radius);
  return g;
}

/**
 * `env(safe-area-inset-top)` in CSS px, read through a hidden probe (0 where the browser has no inset). Some games create the
 * replay button before their DOM top bar exists, so the bar itself cannot be measured here.
 */
function safeAreaInsetTopCss(): number {
  if (typeof document === 'undefined' || !document.body) return 0;
  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top, 0px)';
  document.body.appendChild(probe);
  const value = parseFloat(getComputedStyle(probe).paddingTop) || 0;
  probe.remove();
  return value;
}

/** Draws the replay button of `game` at the fitted `spot` and wires `onTap`. The tap circle is the spot's radius at least. */
export function createReplayButton(scene: Phaser.Scene, opts: ReplayButtonOptions): ReplayButtonHandle {
  const canvasRect = scene.game.canvas?.getBoundingClientRect();
  const unitsPerCss = canvasRect && canvasRect.width > 0 ? scene.scale.width / canvasRect.width : 1;
  const barBottomCss = topBarBottomCss(window.innerWidth, window.innerHeight, safeAreaInsetTopCss());
  const topBarBottomUnits = (barBottomCss - (canvasRect?.top ?? 0)) * unitsPerCss;
  const spot = fitReplaySpot(opts.spot, scene.scale.width, unitsPerCss, topBarBottomUnits);
  const { x, y, radius } = spot;
  const key = replayArtKey(opts.game);
  const hasArt = scene.textures.exists(key);
  const face = hasArt
    ? scene.add.image(0, 0, key).setDisplaySize(REPLAY_ART_DISPLAY_PX, REPLAY_ART_DISPLAY_PX)
    : addFallbackDisc(scene, opts.game);
  const container = scene.add.container(x, y, [face]).setDepth(opts.depth);
  container.setScale(radius / (REPLAY_ART_DISPLAY_PX / 2));
  container.setInteractive(new Phaser.Geom.Circle(0, 0, REPLAY_ART_DISPLAY_PX / 2), Phaser.Geom.Circle.Contains);
  if (container.input) container.input.cursor = 'pointer';
  const handle: ReplayButtonHandle = {
    container,
    game: opts.game,
    spot,
    hasArt,
    taps: 0,
    pageRect() {
      const c = scene.game.canvas.getBoundingClientRect();
      return gameRectToPageRect(
        { x: x - radius, y: y - radius, width: radius * 2, height: radius * 2 },
        { x: c.left, y: c.top, width: c.width, height: c.height },
        { width: scene.scale.width, height: scene.scale.height },
      );
    },
    destroy() {
      scene.tweens.killTweensOf(container);
      container.destroy();
      if (active === handle) active = null;
    },
  };
  container.on('pointerdown', () => {
    (handle as { taps: number }).taps++;
    void pressSquash(scene, container, container.scaleX, container.scaleY);
    opts.onTap();
  });
  container.once(Phaser.GameObjects.Events.DESTROY, () => {
    if (active === handle) active = null;
  });
  active = handle;
  return handle;
}

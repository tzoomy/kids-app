// The chrome kit's Phaser overlay (docs/specs/home-h2.md): a back button and Bip, drawn with the Workshop's own helpers and robot art.
// No new art. Bip's art loads through the egg loader and tolerates being missing (a drawn placeholder).
import Phaser from 'phaser';
import { gameHelpFr, gameHelpHe, gameHintFrLineId, gameHintLineId, isGameHintDelivered } from '../content/gameHints';
import { allAssetsManifest, displaySize } from '../games/mysteryEgg/assets';
import { createRobot, type RobotView } from '../games/mysteryEgg/art';
import { loadEggAssets } from '../games/mysteryEgg/eggAssetLoader';
import { BUTTON, makeButton, type EggButton } from '../games/mysteryEgg/ui';
import type { PickerGameId } from './picker/pickerModel';
import { gameRectToPageRect, type Rect as PageRect } from '../testing/pageRect';
import { KIT_MARGIN_PX, Wiggler, bipHelp, createHelpLadder, kitPlacement, type KitPlacement, type BipHelpDeps } from './chromeKit';
import { bindSceneBack } from '../game/backNav';
import type { AppContext } from '../game/appContext';

const DEPTH = 700;
/** The letterboxed canvas's left page offset, read by `.shell-top-bar.is-kit` (shell.css) so the DOM bar clears the back button. */
export const KIT_CANVAS_LEFT_VAR = '--kit-canvas-left';
/** The back button's right edge measured from the canvas edge, CSS px; read by the same shell.css rule. */
export const KIT_BACK_REACH_VAR = '--kit-back-reach';
const BIP_ART_FRACTION = 0.92;

export interface ChromeKitOptions {
  /** Catalog game id: the Hebrew hint key is `vo-he-game-<gameId>-hint`, the French ones `vo-fr-game-<gameId>-hint` and `-hint-2`. */
  gameId: string;
  audio: BipHelpDeps['audio'];
  onBack: () => void;
  /** Runs on every tap on Bip before the help (the game's own bookkeeping, e.g. reporting an interaction). */
  onBipTap?: () => void;
  /** A help line takes the floor / is done (every ladder step that plays audio): the game stops and later resumes its own speech. */
  onHintStart?: () => void;
  onHintEnd?: () => void;
  /** False while the game must not be interrupted (a trial being revealed, the pop-in): Bip only wiggles. Defaults to always allowed. */
  hintAllowed?: () => boolean;
}

export interface KitInfo {
  ready: boolean;
  /** Page CSS rectangles of the two tap targets. */
  back: PageRect;
  bip: PageRect;
  bipWiggles: number;
  /** The hint line id last requested from the audio manager, or null (a Bip tap that only wiggles never requests one). */
  hintRequested: string | null;
}

export interface ChromeKitHandle {
  /** Null until Bip's art has loaded and the buttons exist. */
  info(): KitInfo | null;
  destroy(): void;
}

/** The kit's placement for the scene's current game size. */
export function sceneKitPlacement(scene: Phaser.Scene): KitPlacement {
  return kitPlacement({ gameWidth: scene.scale.width, gameHeight: scene.scale.height });
}

/** Mounts the kit over `scene`; the buttons appear once Bip's art is loaded (or known missing). */
export function mountChromeKit(scene: Phaser.Scene, opts: ChromeKitOptions): ChromeKitHandle {
  let alive = true;
  let back: EggButton | null = null;
  let robot: RobotView | null = null;
  let wiggler: Wiggler | null = null;
  let hintRequested: string | null = null;
  let built = false;
  let placement = sceneKitPlacement(scene);

  const lineId = gameHintLineId(opts.gameId);
  const ladder = createHelpLadder();
  const game = opts.gameId as PickerGameId;

  const syncCanvasInset = (): void => {
    const box = scene.game.canvas.getBoundingClientRect();
    const root = document.documentElement.style;
    root.setProperty(KIT_CANVAS_LEFT_VAR, `${Math.max(0, box.left)}px`);
    // How far the back button reaches from the canvas edge, in CSS px (it scales with the canvas).
    const css = box.width > 0 && scene.scale.width > 0 ? box.width / scene.scale.width : 1;
    root.setProperty(KIT_BACK_REACH_VAR, `${(KIT_MARGIN_PX + placement.back.size) * css}px`);
  };

  const fit = (): void => {
    placement = sceneKitPlacement(scene);
    syncCanvasInset();
    if (back) {
      back.container.setPosition(placement.back.x, placement.back.y);
      back.fitHit(placement.back.size);
    }
    if (!robot) return;
    robot.container.setPosition(placement.bip.x, placement.bip.y);
    const art = displaySize('robot');
    const scale = (placement.bip.size * BIP_ART_FRACTION) / Math.max(art.w, art.h);
    robot.container.setScale(scale);
    const side = placement.bip.size / scale;
    robot.container.setSize(side, side);
    (robot.container.input?.hitArea as Phaser.Geom.Rectangle | undefined)?.setSize(side, side);
  };

  syncCanvasInset();

  // The way out never waits for Bip's art.
  {
    const b = placement.back.size;
    back = makeButton(scene, placement.back.x, placement.back.y, b, b, BUTTON.back, () => opts.onBack(), b);
    back.container.setDepth(DEPTH);
  }
  // System Back runs the kit back's callback (docs/specs/home-workshop.md AC-21); a scene without the app context has none.
  const backSlots = (scene.game.registry?.get('appContext') as AppContext | undefined)?.shell.back;
  if (backSlots) bindSceneBack(scene, backSlots, 'kit-back', () => opts.onBack());

  const build = (): void => {
    if (!alive || built) return;
    built = true;
    robot = createRobot(scene, placement.bip.x, placement.bip.y);
    robot.container.setDepth(DEPTH);
    robot.startIdleBlinks();
    wiggler = new Wiggler(scene, robot.container);
    robot.container.setInteractive({ useHandCursor: true });
    robot.container.on('pointerdown', () => {
      opts.onBipTap?.();
      // Help text is read on the tap, not at mount (the catalog is parsed once and cached).
      const [fr1, fr2] = gameHelpFr(game);
      void bipHelp({
        lineId,
        // The Hebrew step (3rd help and later): the clip's transcript, else the catalog's Hebrew help text (device he-IL TTS).
        text: allAssetsManifest()[lineId]?.transcript ?? gameHelpHe(game) ?? '',
        fr: [
          { lineId: gameHintFrLineId(opts.gameId, 1), text: fr1 },
          { lineId: gameHintFrLineId(opts.gameId, 2), text: fr2 },
        ],
        ladder,
        ladderKey: opts.gameId,
        isDelivered: isGameHintDelivered,
        allowed: opts.hintAllowed,
        audio: opts.audio,
        wiggle: () => void wiggler?.wiggle(),
        onStart: opts.onHintStart,
        onEnd: opts.onHintEnd,
        onRequested: (id) => {
          hintRequested = id;
        },
      });
    });
    fit();
  };

  const onResize = (): void => fit();
  scene.scale.on(Phaser.Scale.Events.RESIZE, onResize);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => handle.destroy());
  loadEggAssets(scene, import.meta.env.BASE_URL, build, ['robot', 'robot-blink']);

  const handle: ChromeKitHandle = {
    info() {
      if (!built || !back || !back.ready || !robot || !wiggler) return null;
      const canvas = scene.game.canvas.getBoundingClientRect();
      const toPage = (s: { x: number; y: number; size: number }): PageRect =>
        gameRectToPageRect({ x: s.x - s.size / 2, y: s.y - s.size / 2, width: s.size, height: s.size }, { x: canvas.left, y: canvas.top, width: canvas.width, height: canvas.height }, { width: scene.scale.width, height: scene.scale.height });
      return { ready: true, back: toPage(placement.back), bip: toPage(placement.bip), bipWiggles: wiggler.count, hintRequested };
    },
    destroy() {
      if (!alive) return;
      alive = false;
      scene.scale.off(Phaser.Scale.Events.RESIZE, onResize);
      document.documentElement.style.removeProperty(KIT_CANVAS_LEFT_VAR);
      if (robot) {
        scene.tweens.killTweensOf(robot.container);
        robot.container.destroy();
        robot = null;
      }
      back?.container.destroy();
      back = null;
      wiggler = null;
    },
  };
  return handle;
}

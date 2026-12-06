// Feeds the shared scene backdrop (src/ui/sceneBackdrop.ts, docs/specs/game-shell.md AC-35) with the background art of the scene
// on screen: its full-size bottom Images (found in the display list, Containers included), else its camera colour, else the default art.
import Phaser from 'phaser';
import { getSceneBackdrop, pickBackdropLayers, type BackdropLayer, type BackdropNode, type BackdropSource } from '../ui/sceneBackdrop';

const REFRESH_LATE_MS = [300, 1200]; // some scenes load or swap their background art asynchronously
const RESIZE_REFRESH_MS = 150;
const BASE_CANVAS_BG = 0xfde9d9; // the game's own backgroundColor: not a scene colour

const overrides = new WeakMap<Phaser.Scene, string>();

/** Optional: a scene that wants a specific texture as its backdrop (not needed by any scene yet). */
export function registerSceneBackdrop(scene: Phaser.Scene, textureKey: string): void {
  overrides.set(scene, textureKey);
  refreshSceneBackdrop(scene);
}

function frameLayer(frame: Phaser.Textures.Frame | undefined | null): BackdropLayer | null {
  const image = frame?.source?.image as CanvasImageSource | undefined;
  if (!frame || !image) return null;
  return { image, sx: frame.cutX, sy: frame.cutY, sw: frame.cutWidth, sh: frame.cutHeight };
}

function collectNodes(
  list: Phaser.GameObjects.GameObject[],
  out: BackdropNode<BackdropLayer>[],
  scaleX: number,
  scaleY: number,
  depth: number | null,
): void {
  for (const obj of list) {
    const o = obj as Phaser.GameObjects.GameObject & { visible?: boolean; alpha?: number; depth?: number };
    if (o.visible === false) continue;
    const nodeDepth = depth ?? o.depth ?? 0;
    if (obj instanceof Phaser.GameObjects.Container) {
      collectNodes(obj.list, out, scaleX * obj.scaleX, scaleY * obj.scaleY, nodeDepth);
      continue;
    }
    if (!(obj instanceof Phaser.GameObjects.Image) || !(obj.alpha > 0.5)) continue;
    const layer = frameLayer(obj.frame);
    if (!layer) continue;
    out.push({ depth: nodeDepth, width: Math.abs(obj.displayWidth * scaleX), height: Math.abs(obj.displayHeight * scaleY), ref: layer });
  }
}

/** The backdrop source of `scene`, or null for the default art. */
function sourceFor(scene: Phaser.Scene): BackdropSource | null {
  const key = overrides.get(scene);
  if (key && scene.textures.exists(key)) {
    const layer = frameLayer(scene.textures.getFrame(key));
    if (layer) return { kind: 'layers', layers: [layer] };
  }
  const nodes: BackdropNode<BackdropLayer>[] = [];
  collectNodes(scene.children.list, nodes, 1, 1, null);
  const layers = pickBackdropLayers(nodes, scene.scale.width, scene.scale.height);
  if (layers.length > 0) return { kind: 'layers', layers };
  const cam = scene.cameras?.main;
  const bg = cam?.backgroundColor;
  if (cam && !cam.transparent && bg && bg.alpha > 0 && bg.color !== BASE_CANVAS_BG) {
    return { kind: 'solid', css: `rgba(${bg.red},${bg.green},${bg.blue},${bg.alpha / 255})` };
  }
  return null;
}

function refreshSceneBackdrop(scene: Phaser.Scene): void {
  const backdrop = getSceneBackdrop();
  if (!backdrop) return;
  try {
    backdrop.setScene(scene, sourceFor(scene));
  } catch (err) {
    console.warn('scene backdrop refresh failed', err);
  }
}

function attach(scene: Phaser.Scene): void {
  const late = (): void => {
    const backdrop = getSceneBackdrop();
    if (!backdrop || !scene.sys.isActive()) return;
    const owner = backdrop.currentOwner();
    if (owner === scene || owner === null) refreshSceneBackdrop(scene);
  };
  scene.events.on(Phaser.Scenes.Events.CREATE, () => {
    refreshSceneBackdrop(scene);
    for (const ms of REFRESH_LATE_MS) setTimeout(late, ms);
  });
  scene.events.on(Phaser.Scenes.Events.SHUTDOWN, () => getSceneBackdrop()?.release(scene));
}

/** Call once from createGame(), after the last `game.scene.add`. */
export function installSceneBackdropHook(game: Phaser.Game): void {
  const install = (): void => {
    for (const scene of game.scene.scenes) {
      attach(scene);
      // A scene that already created itself before the hook attached (it missed its CREATE event) still feeds the backdrop.
      if (scene.sys.isActive()) refreshSceneBackdrop(scene);
    }
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    game.scale.on(Phaser.Scale.Events.RESIZE, () => {
      if (resizeTimer !== null) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        resizeTimer = null;
        const backdrop = getSceneBackdrop();
        const owner = backdrop?.currentOwner();
        if (owner instanceof Phaser.Scene && owner.sys.isActive()) refreshSceneBackdrop(owner);
        else backdrop?.redraw();
      }, RESIZE_REFRESH_MS);
    });
  };
  // `game.isBooted` is not enough: Game.boot() sets it as soon as the DOM is ready, but the scenes only join `game.scene.scenes`
  // (SceneManager.bootQueue) on the later READY event, after the texture manager is ready. Gate on the scene manager.
  if (game.scene.isBooted) install();
  else game.events.once(Phaser.Core.Events.READY, install);
}

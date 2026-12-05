// Shared scene backdrop (docs/specs/game-shell.md AC-35): a blurred canvas behind the app that fills the letterbox around the Phaser
// canvas with the current scene's background art, so the screen is edge to edge with no flat colour band.
// ANCHORED mode: a game scene is on screen; its background layers are drawn into the game canvas rect and mirror-tiled outward, so
// the seam at the canvas edge is continuous. COVER mode: a `.shell-fullscreen` screen (profile select, parent area, end screens) is
// shown, there is no game canvas, or no scene art is known: the art is cover-scaled over the viewport. The body gradient stays as a
// fallback (shown while the default art loads, or without a 2D context).

export interface Size {
  width: number;
  height: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MirrorTile {
  x: number;
  y: number;
  flipX: boolean;
  flipY: boolean;
}

/**
 * The tiles of `rect` mirrored outward (tile (i, j) sits at rect.x + i*width, rect.y + j*height and is flipped on an axis whose index
 * is odd), limited to those that intersect the viewport. Tile (0, 0) is the rect itself.
 */
export function mirrorTiles(viewport: Size, rect: Rect): MirrorTile[] {
  const { width: w, height: h } = rect;
  if (!(w > 0) || !(h > 0) || !(viewport.width > 0) || !(viewport.height > 0)) return [];
  const iMin = Math.floor(-rect.x / w);
  const iMax = Math.ceil((viewport.width - rect.x) / w) - 1;
  const jMin = Math.floor(-rect.y / h);
  const jMax = Math.ceil((viewport.height - rect.y) / h) - 1;
  const tiles: MirrorTile[] = [];
  for (let j = jMin; j <= jMax; j++) {
    for (let i = iMin; i <= iMax; i++) {
      tiles.push({ x: rect.x + i * w, y: rect.y + j * h, flipX: Math.abs(i) % 2 === 1, flipY: Math.abs(j) % 2 === 1 });
    }
  }
  return tiles;
}

/** The rect of an `imgW` x `imgH` image scaled to cover the viewport, centred. */
export function coverRect(viewport: Size, imgW: number, imgH: number): Rect {
  if (!(imgW > 0) || !(imgH > 0)) return { x: 0, y: 0, width: viewport.width, height: viewport.height };
  const scale = Math.max(viewport.width / imgW, viewport.height / imgH);
  const width = imgW * scale;
  const height = imgH * scale;
  return { x: (viewport.width - width) / 2, y: (viewport.height - height) / 2, width, height };
}

export interface BackdropNode<T> {
  depth: number;
  width: number;
  height: number;
  ref: T;
}

/**
 * The background layers of a scene: nodes covering at least 90% of the game size in both dimensions, sorted by depth (stable), keeping
 * only those whose depth is below the lowest depth + 1 (the bottom layer and any same-depth overlays, never a full-screen dimmer above).
 */
export function pickBackdropLayers<T>(nodes: BackdropNode<T>[], gameW: number, gameH: number): T[] {
  const big = nodes
    .map((node, index) => ({ node, index }))
    .filter(({ node }) => node.width >= gameW * 0.9 && node.height >= gameH * 0.9)
    .sort((a, b) => a.node.depth - b.node.depth || a.index - b.index);
  if (big.length === 0) return [];
  const minDepth = big[0].node.depth;
  return big.filter(({ node }) => node.depth < minDepth + 1).map(({ node }) => node.ref);
}

export interface BackdropLayer {
  image: CanvasImageSource;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export type BackdropSource = { kind: 'layers'; layers: BackdropLayer[] } | { kind: 'solid'; css: string };

/** Backing-store scale of the backdrop canvas (it is blurred anyway). */
const BACKING_SCALE = 0.5;
const REDRAW_SOON_MS = 300;

export class SceneBackdrop {
  private owner: unknown = null;
  private source: BackdropSource | null = null;
  private defaultArt: HTMLImageElement | null = null;
  private soonTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly doc: Document,
    private readonly win: Window,
    private readonly defaultArtUrl: string,
  ) {}

  /** The current owner's art (a Phaser scene, usually). */
  setScene(owner: unknown, source: BackdropSource | null): void {
    this.owner = owner;
    this.source = source;
    this.redraw();
  }

  /** Back to the default art, only if `owner` is still the one shown (a later scene may already have taken over). */
  release(owner: unknown): void {
    if (this.owner !== owner) return;
    this.owner = null;
    this.source = null;
    this.redraw();
  }

  currentOwner(): unknown {
    return this.owner;
  }

  redrawSoon(): void {
    if (this.soonTimer !== null) clearTimeout(this.soonTimer);
    this.soonTimer = setTimeout(() => {
      this.soonTimer = null;
      this.redraw();
    }, REDRAW_SOON_MS);
  }

  redraw(): void {
    const viewport = { width: this.win.innerWidth, height: this.win.innerHeight };
    const backingW = Math.max(1, Math.round(viewport.width * BACKING_SCALE));
    const backingH = Math.max(1, Math.round(viewport.height * BACKING_SCALE));
    if (this.canvas.width !== backingW) this.canvas.width = backingW;
    if (this.canvas.height !== backingH) this.canvas.height = backingH;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = this.canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, backingW, backingH);
    ctx.setTransform(backingW / viewport.width, 0, 0, backingH / viewport.height, 0, 0);

    const source = this.source;
    if (source?.kind === 'solid') {
      ctx.fillStyle = source.css;
      ctx.fillRect(0, 0, viewport.width, viewport.height);
      return;
    }
    const layers = source?.kind === 'layers' && source.layers.length > 0 ? source.layers : this.defaultLayers();
    if (!layers) return; // default art still loading: the body gradient shows
    const gameRect = source ? this.anchorRect() : null;
    if (gameRect) {
      for (const tile of mirrorTiles(viewport, gameRect)) {
        ctx.save();
        ctx.translate(tile.x + (tile.flipX ? gameRect.width : 0), tile.y + (tile.flipY ? gameRect.height : 0));
        ctx.scale(tile.flipX ? -1 : 1, tile.flipY ? -1 : 1);
        drawLayers(ctx, layers, { x: 0, y: 0, width: gameRect.width, height: gameRect.height });
        ctx.restore();
      }
      return;
    }
    drawLayers(ctx, layers, coverRect(viewport, layers[0].sw, layers[0].sh));
  }

  /** The game canvas rect when a game scene is on screen and no `.shell-fullscreen` screen covers it; else null (COVER mode). */
  private anchorRect(): Rect | null {
    if (this.doc.querySelector('#shell-root .shell-fullscreen')) return null;
    const gameCanvas = this.doc.querySelector<HTMLCanvasElement>('#game-root canvas');
    if (!gameCanvas) return null;
    const r = gameCanvas.getBoundingClientRect();
    if (!(r.width > 0) || !(r.height > 0)) return null;
    return { x: r.left, y: r.top, width: r.width, height: r.height };
  }

  private defaultLayers(): BackdropLayer[] | null {
    if (!this.defaultArt) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => this.redraw();
      img.src = this.defaultArtUrl;
      this.defaultArt = img;
    }
    const img = this.defaultArt;
    if (!img.complete || !(img.naturalWidth > 0)) return null;
    return [{ image: img, sx: 0, sy: 0, sw: img.naturalWidth, sh: img.naturalHeight }];
  }
}

function drawLayers(ctx: CanvasRenderingContext2D, layers: BackdropLayer[], dest: Rect): void {
  for (const layer of layers) {
    try {
      ctx.drawImage(layer.image, layer.sx, layer.sy, layer.sw, layer.sh, dest.x, dest.y, dest.width, dest.height);
    } catch {
      // A source that is not drawable (yet) is skipped; the next redraw retries.
    }
  }
}

let instance: SceneBackdrop | null = null;

/** The mounted backdrop, or null before `mountSceneBackdrop()` (unit tests, no DOM). */
export function getSceneBackdrop(): SceneBackdrop | null {
  return instance;
}

/** Mounts the backdrop on `#scene-backdrop` (created as the body's first child if missing) and wires its redraw triggers. Idempotent. */
export function mountSceneBackdrop(doc: Document = document, win: Window = window): SceneBackdrop {
  if (instance) return instance;
  let canvas = doc.getElementById('scene-backdrop') as HTMLCanvasElement | null;
  if (!canvas) {
    canvas = doc.createElement('canvas');
    canvas.id = 'scene-backdrop';
    canvas.setAttribute('aria-hidden', 'true');
    doc.body.prepend(canvas);
  }
  const backdrop = new SceneBackdrop(canvas, doc, win, `${import.meta.env.BASE_URL}art/game-shell/map-bg.webp`);
  instance = backdrop;
  const onViewportChange = (): void => {
    backdrop.redraw();
    backdrop.redrawSoon();
  };
  win.addEventListener('resize', onViewportChange);
  win.addEventListener('orientationchange', onViewportChange);
  doc.addEventListener('fullscreenchange', onViewportChange);
  const shellRoot = doc.getElementById('shell-root');
  // `.shell-fullscreen` screens live inside the shell's overlay/chrome roots: watch the subtree so they switch the mode.
  // Redraw only when that presence flips (chrome text updates, such as the timer chip, also mutate the subtree).
  if (shellRoot && typeof MutationObserver !== 'undefined') {
    const hasFullscreen = (): boolean => shellRoot.querySelector('.shell-fullscreen') !== null;
    let covered = hasFullscreen();
    new MutationObserver(() => {
      const now = hasFullscreen();
      if (now === covered) return;
      covered = now;
      backdrop.redraw();
    }).observe(shellRoot, { childList: true, subtree: true });
  }
  backdrop.redraw();
  return backdrop;
}

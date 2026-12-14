// Game shell map rules (docs/specs/game-shell.md): the map-phase tap guard and the non-stacking wiggle. Pure modules only.
import { describe, expect, it, vi } from 'vitest';
import { WiggleGuard, mapTapAllowed, worldTapAllowed } from '../../src/games/mysteryEgg/mapRules';
import { backButtonPlacement, backButtonPlacementForView, BACK_BUTTON_CSS_PX } from '../../src/games/mysteryEgg/backButton';
import { facingFor, friendRoute, polylineLength, pointAtDistance } from '../../src/games/mysteryEgg/walk';
import { FRIEND_HOMES, MAP_FRIENDS, WORLDS } from '../../src/games/mysteryEgg/worlds';
import type { EggPhase } from '../../src/games/mysteryEgg/types';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { coverRect, mirrorTiles, pickBackdropLayers } from '../../src/ui/sceneBackdrop';
import { installFullscreenOnTap, shouldRequestFullscreen } from '../../src/ui/fullscreen';
import { baseSizeFor } from '../../src/game/baseSize';
import { backdropCoverScale, fitBoard } from '../../src/games/mysteryEgg/boardView';
import { installSceneBackdropHook } from '../../src/game/sceneBackdropHook';
import { SceneBackdrop, mountSceneBackdrop } from '../../src/ui/sceneBackdrop';

// The backdrop hook only needs these Phaser names; the real module needs a canvas the unit environment does not have.
vi.mock('phaser', () => {
  class Container {}
  class Image {}
  return {
    default: {
      GameObjects: { Container, Image },
      Scenes: { Events: { CREATE: 'create', SHUTDOWN: 'shutdown' } },
      Scale: { Events: { RESIZE: 'resize' } },
      Core: { Events: { READY: 'ready' } },
    },
  };
});

describe('game-shell map tap guard', () => {
  it('[AC-20] a world tap (open or closed) is only allowed on a live, ready map in phase `map`', () => {
    const phases: EggPhase[] = ['hub', 'intro', 'map', 'walking', 'entry', 'picker', 'build', 'success'];
    for (const phase of phases) {
      expect(worldTapAllowed({ alive: true, ready: true, phase }), phase).toBe(phase === 'map');
    }
    expect(worldTapAllowed({ alive: false, ready: true, phase: 'map' })).toBe(false);
    expect(worldTapAllowed({ alive: true, ready: false, phase: 'map' })).toBe(false);
  });

  it('[AC-30] friend, nest and world taps share one guard: all of them count only on a live, ready map in phase `map`', () => {
    const phases: EggPhase[] = ['hub', 'intro', 'map', 'walking', 'entry', 'picker', 'build', 'success'];
    for (const phase of phases) {
      expect(mapTapAllowed({ alive: true, ready: true, phase }), phase).toBe(phase === 'map');
      expect(mapTapAllowed({ alive: true, ready: true, phase }), phase).toBe(worldTapAllowed({ alive: true, ready: true, phase }));
    }
    expect(mapTapAllowed({ alive: false, ready: true, phase: 'map' })).toBe(false);
    expect(mapTapAllowed({ alive: true, ready: false, phase: 'map' })).toBe(false);
  });
});

interface FakeTween {
  stopped: boolean;
  stop(): void;
}

describe('game-shell wiggle guard', () => {
  const setup = () => {
    const target = { angle: 0 };
    const log: string[] = [];
    const guard = new WiggleGuard<{ angle: number }>((t) => {
      t.angle = 0;
      log.push('restore');
    });
    const tweens: FakeTween[] = [];
    const run = () => {
      const tween: FakeTween = { stopped: false, stop() { this.stopped = true; } };
      tweens.push(tween);
      log.push('start');
      return tween;
    };
    return { target, log, guard, tweens, run };
  };

  it('[AC-19] a second tap stops the running wiggle and restores the rest angle before it starts the new one', () => {
    const { target, log, guard, tweens, run } = setup();
    guard.start(target, run);
    target.angle = 4; // mid-wiggle
    guard.start(target, run);
    expect(tweens[0].stopped).toBe(true);
    expect(tweens[1].stopped).toBe(false);
    expect(log).toEqual(['restore', 'start', 'restore', 'start']);
    expect(target.angle).toBe(0);
  });

  it('[AC-19] many quick taps leave exactly one running wiggle; finishing it clears the guard', () => {
    const { target, guard, tweens, run } = setup();
    for (let i = 0; i < 6; i++) guard.start(target, run);
    expect(tweens.filter((t) => !t.stopped)).toHaveLength(1);
    expect(guard.isRunning(target)).toBe(true);
    guard.finish(target);
    expect(guard.isRunning(target)).toBe(false);
  });

  it('[AC-19] wiggles of different targets do not stop each other', () => {
    const a = { angle: 0 };
    const b = { angle: 0 };
    const guard = new WiggleGuard<{ angle: number }>((t) => { t.angle = 0; });
    const tweens: FakeTween[] = [];
    const run = () => {
      const tween: FakeTween = { stopped: false, stop() { this.stopped = true; } };
      tweens.push(tween);
      return tween;
    };
    guard.start(a, run);
    guard.start(b, run);
    expect(tweens.map((t) => t.stopped)).toEqual([false, false]);
  });

  it('[AC-19] `size` counts the running wiggles (the e2e read hook\'s `wiggling`): one per target however often it restarts, 0 after finish and clear', () => {
    const a = { angle: 0 };
    const b = { angle: 0 };
    const guard = new WiggleGuard<{ angle: number }>((t) => { t.angle = 0; });
    const run = (): FakeTween => ({ stopped: false, stop() { this.stopped = true; } });
    expect(guard.size).toBe(0);
    guard.start(a, run);
    guard.start(a, run);
    guard.start(a, run);
    expect(guard.size).toBe(1);
    guard.start(b, run);
    expect(guard.size).toBe(2);
    guard.finish(a);
    expect(guard.size).toBe(1);
    guard.clear();
    expect(guard.size).toBe(0);
  });
});

describe('game-shell friend facing', () => {
  it('[AC-21] a walking friend faces its heading (left flips, right and up or down keep the current side)', () => {
    expect(facingFor({ moving: true, angle: 0, current: 1 })).toBe(1);
    expect(facingFor({ moving: true, angle: Math.PI, current: 1 })).toBe(-1);
    expect(facingFor({ moving: true, angle: Math.PI * 0.9, current: 1 })).toBe(-1);
    // Walking straight up or down does not flip the friend back and forth.
    expect(facingFor({ moving: true, angle: -Math.PI / 2, current: -1 })).toBe(-1);
    expect(facingFor({ moving: true, angle: Math.PI / 2, current: 1 })).toBe(1);
    expect(facingFor({ moving: true, angle: 0.1, current: -1 })).toBe(1);
  });

  it('[AC-21] a friend that is not walking always faces the default side again, whatever it did before', () => {
    expect(facingFor({ moving: false, angle: Math.PI, current: -1 })).toBe(1);
    expect(facingFor({ moving: false, angle: 0, current: -1 })).toBe(1);
    expect(facingFor({ moving: false, angle: Math.PI, current: 1 })).toBe(1);
  });

  it('[AC-21] the walks to the left-hand worlds do flip a friend on the way, so the reset on arrival matters', () => {
    const w = WORLDS.find((x) => x.id === 'workshop');
    if (!w) throw new Error('no workshop');
    let facing: 1 | -1 = 1;
    let flipped = false;
    const route = friendRoute(FRIEND_HOMES[MAP_FRIENDS[0]], w);
    for (let d = 0; d <= polylineLength(route); d += 4) {
      facing = facingFor({ moving: true, angle: pointAtDistance(route, d).angle, current: facing });
      if (facing === -1) flipped = true;
    }
    expect(flipped).toBe(true);
    expect(facingFor({ moving: false, angle: 0, current: facing })).toBe(1);
  });
});

describe('game-shell back button', () => {
  const css = (gw: number, gh: number, r = 1) => {
    const zoom = Math.min(gw / 1280, gh / 800);
    const b = backButtonPlacement({ gameWidth: gw, gameHeight: gh, zoom, cssPerGamePx: r });
    const scale = zoom * r;
    const left = (640 - gw / (2 * zoom)) ;
    const top = (400 - gh / (2 * zoom));
    return { b, size: b.size * scale, x: (b.x - b.size / 2 - left) * scale, y: (b.y - b.size / 2 - top) * scale };
  };

  it('[AC-22] on the 1280x800 landscape board the button is where it always was: 96 px at (70, 70)', () => {
    expect(backButtonPlacement({ gameWidth: 1280, gameHeight: 800, zoom: 1, cssPerGamePx: 1 })).toEqual({ x: 70, y: 70, size: 96 });
  });

  it('[AC-22] the button is at least 96 CSS px in landscape, portrait and odd tablets, and sits inside the visible canvas corner', () => {
    expect(BACK_BUTTON_CSS_PX).toBe(96);
    for (const [gw, gh, r] of [[800, 1280, 1], [800, 1280, 0.9], [1280, 800, 1], [1366, 768, 1], [1920, 1200, 0.667], [600, 1024, 1]] as const) {
      const c = css(gw, gh, r);
      expect(c.size, `${gw}x${gh}`).toBeGreaterThanOrEqual(96 - 0.01);
      expect(c.x, `${gw}x${gh}`).toBeGreaterThanOrEqual(16);
      expect(c.y, `${gw}x${gh}`).toBeGreaterThanOrEqual(16);
    }
  });

  it('[AC-22] in portrait the board is scaled down by 0.625, so the button grows by the inverse to stay 96 CSS px', () => {
    const c = css(800, 1280);
    expect(c.b.size).toBeCloseTo(96 / 0.625, 5);
    expect(c.size).toBeCloseTo(96, 5);
  });
});

describe('game-shell back button on rotate', () => {
  /** The button in page CSS px for a canvas of `gw x gh` game px shown `cssW` CSS px wide (FIT: the same aspect ratio). */
  const shown = (gw: number, gh: number, cssW: number) => {
    const b = backButtonPlacementForView({ gameWidth: gw, gameHeight: gh, canvasCssWidth: cssW });
    const zoom = Math.min(gw / 1280, gh / 800);
    const k = zoom * (cssW / gw); // CSS px per board px
    const left = 640 - gw / (2 * zoom);
    const top = 400 - gh / (2 * zoom);
    return { b, size: b.size * k, x: (b.x - b.size / 2 - left) * k, y: (b.y - b.size / 2 - top) * k, canvasH: (cssW / gw) * gh };
  };

  it('[AC-28] a landscape game (1280x800) rotated into an 800x1280 window is drawn 800 CSS px wide: the button must be re-placed to stay 96 CSS px and in the corner', () => {
    const rotated = shown(1280, 800, 800);
    expect(rotated.size).toBeCloseTo(96, 3);
    expect(rotated.x).toBeGreaterThanOrEqual(16);
    expect(rotated.y).toBeGreaterThanOrEqual(16);
    // The creation-time placement of the landscape view (what the scene used to keep) would be 60 CSS px here.
    const stale = backButtonPlacement({ gameWidth: 1280, gameHeight: 800, zoom: 1, cssPerGamePx: 1 });
    expect(stale.size * (800 / 1280)).toBeLessThan(96 - 30);
  });

  it('[AC-28] a portrait game (800x1280) rotated into a 1280x800 window is drawn 500 CSS px wide: 96 CSS px, inside the canvas corner', () => {
    const rotated = shown(800, 1280, 500);
    expect(rotated.size).toBeCloseTo(96, 3);
    expect(rotated.x).toBeGreaterThanOrEqual(16);
    expect(rotated.y).toBeGreaterThanOrEqual(16);
    expect(rotated.x + rotated.size).toBeLessThanOrEqual(500);
    expect(rotated.y + rotated.size).toBeLessThanOrEqual(800);
  });

  it('[AC-28] the view-based placement equals the explicit one for the unrotated views, and an unmeasured canvas (width 0) falls back to 1 CSS px per game px', () => {
    expect(backButtonPlacementForView({ gameWidth: 1280, gameHeight: 800, canvasCssWidth: 1280 })).toEqual({ x: 70, y: 70, size: 96 });
    expect(backButtonPlacementForView({ gameWidth: 800, gameHeight: 1280, canvasCssWidth: 800 })).toEqual(
      backButtonPlacement({ gameWidth: 800, gameHeight: 1280, zoom: 0.625, cssPerGamePx: 1 }),
    );
    expect(backButtonPlacementForView({ gameWidth: 1280, gameHeight: 800, canvasCssWidth: 0 })).toEqual({ x: 70, y: 70, size: 96 });
  });
});

describe('game-shell edge-to-edge backdrop and fullscreen', () => {
  it('[AC-35] mirrorTiles: the game rect plus its mirrored neighbours that intersect the viewport, flipped on odd indexes', () => {
    // Portrait letterbox: a 1280x800 canvas fitted into 800x1280 -> 800x500 at y 390; tiles above and below, none at the sides.
    const tiles = mirrorTiles({ width: 800, height: 1280 }, { x: 0, y: 390, width: 800, height: 500 });
    expect(tiles).toEqual([
      { x: 0, y: -110, flipX: false, flipY: true },
      { x: 0, y: 390, flipX: false, flipY: false },
      { x: 0, y: 890, flipX: false, flipY: true },
    ]);
    // Pillarbox on both sides, a second column on the left (index -2 is not flipped).
    const side = mirrorTiles({ width: 1000, height: 400 }, { x: 450, y: 0, width: 300, height: 400 });
    expect(side.map((t) => [t.x, t.flipX])).toEqual([[-150, false], [150, true], [450, false], [750, true]]);
    expect(side.every((t) => t.y === 0 && !t.flipY)).toBe(true);
    // An exact fit is the rect alone; a degenerate rect yields nothing.
    expect(mirrorTiles({ width: 800, height: 500 }, { x: 0, y: 0, width: 800, height: 500 })).toEqual([{ x: 0, y: 0, flipX: false, flipY: false }]);
    expect(mirrorTiles({ width: 800, height: 500 }, { x: 0, y: 0, width: 0, height: 500 })).toEqual([]);
  });

  it('[AC-35] coverRect: the image scaled to cover the viewport, centred', () => {
    expect(coverRect({ width: 800, height: 1280 }, 1280, 800)).toEqual({ x: -624, y: 0, width: 2048, height: 1280 });
    expect(coverRect({ width: 1280, height: 800 }, 1280, 800)).toEqual({ x: 0, y: 0, width: 1280, height: 800 });
    expect(coverRect({ width: 1000, height: 1000 }, 500, 250)).toEqual({ x: -500, y: 0, width: 2000, height: 1000 });
  });

  it('[AC-35] pickBackdropLayers: full-size nodes (>= 90% both ways) at the lowest depth band, sorted by depth, stable', () => {
    const nodes = [
      { depth: 5, width: 1280, height: 800, ref: 'dimmer' },
      { depth: 0.5, width: 1280, height: 800, ref: 'overlay' },
      { depth: 0, width: 1200, height: 760, ref: 'bg' },
      { depth: 0, width: 1280, height: 700, ref: 'short' },
      { depth: -1, width: 200, height: 200, ref: 'sprite' },
      { depth: 0, width: 1280, height: 800, ref: 'bg2' },
    ];
    expect(pickBackdropLayers(nodes, 1280, 800)).toEqual(['bg', 'bg2', 'overlay']);
    expect(pickBackdropLayers([{ depth: 0, width: 10, height: 10, ref: 'x' }], 1280, 800)).toEqual([]);
  });

  it('[AC-35] shouldRequestFullscreen: only when supported, not active, not display-mode fullscreen and not automated', () => {
    const base = { supported: true, active: false, displayModeFullscreen: false, automated: false };
    expect(shouldRequestFullscreen(base)).toBe(true);
    expect(shouldRequestFullscreen({ ...base, supported: false })).toBe(false);
    expect(shouldRequestFullscreen({ ...base, active: true })).toBe(false);
    expect(shouldRequestFullscreen({ ...base, displayModeFullscreen: true })).toBe(false);
    expect(shouldRequestFullscreen({ ...base, automated: true })).toBe(false);
  });

  it('[AC-35] the manifest asks for fullscreen with scene-tone colours and the page covers the cutouts', () => {
    const root = path.resolve(__dirname, '../..');
    const manifest = JSON.parse(readFileSync(path.join(root, 'public/manifest.json'), 'utf8')) as Record<string, unknown>;
    expect(manifest.display).toBe('fullscreen');
    expect((manifest.display_override as string[])[0]).toBe('fullscreen');
    expect(manifest.display_override).toContain('standalone');
    expect(manifest.theme_color).not.toBe('#ff9f43');
    expect(manifest.background_color).toBe('#fde9d9');
    const html = readFileSync(path.join(root, 'web/index.html'), 'utf8');
    expect(html).toContain('viewport-fit=cover');
    expect(html).toContain(`<meta name="theme-color" content="${manifest.theme_color as string}" />`);
    expect(html).toMatch(/<body>\s*<canvas id="scene-backdrop" aria-hidden="true"><\/canvas>/);
  });

  it('[AC-33] baseSizeFor is always landscape and has the aspect of the screen, never smaller than 1280x800', () => {
    for (const [w, h, want] of [
      [1280, 800, { width: 1280, height: 800 }],
      [1334, 800, { width: 1334, height: 800 }],
      [1280, 853, { width: 1280, height: 853 }],
      [1920, 1080, { width: 1422, height: 800 }],
      [1024, 768, { width: 1280, height: 960 }],
    ] as const) {
      expect(baseSizeFor(w, h), `${w}x${h}`).toEqual(want);
      expect(baseSizeFor(h, w), `${h}x${w} (held upright)`).toEqual(want);
    }
    expect(baseSizeFor(0, 0)).toEqual({ width: 1280, height: 800 });
  });

  it('[AC-33] the manifest asks for landscape, the canvas root is edge to edge and portrait shows the rotate overlay', () => {
    const root = path.resolve(__dirname, '../..');
    const manifest = JSON.parse(readFileSync(path.join(root, 'public/manifest.json'), 'utf8')) as Record<string, unknown>;
    expect(manifest.orientation).toBe('landscape');
    const css = readFileSync(path.join(root, 'src/styles/shell.css'), 'utf8');
    expect(css).toMatch(/#game-root \{\s*position: absolute;\s*inset: 0;\s*\}/);
    expect(css).toMatch(/@media \(orientation: portrait\) \{\s*body::after \{/);
  });

  it('[AC-33] after fullscreen succeeds the orientation is locked to landscape; a refused lock is swallowed', async () => {
    const listeners: Array<(e: unknown) => void> = [];
    const lock = vi.fn(() => Promise.reject(new Error('not supported')));
    const doc = {
      documentElement: { requestFullscreen: () => Promise.resolve() },
      fullscreenElement: null,
      addEventListener: (_: string, fn: (e: unknown) => void) => listeners.push(fn),
      removeEventListener: () => {},
    };
    const win = { location: { search: '' }, screen: { orientation: { lock } } };
    installFullscreenOnTap(doc as never, win as never, { webdriver: false } as never);
    listeners[0]!({ isTrusted: true });
    expect(lock).not.toHaveBeenCalled();
    await new Promise((r) => setTimeout(r, 0));
    expect(lock).toHaveBeenCalledWith('landscape');
  });

  it('[AC-35] a board background is cover-scaled by how much the canvas is wider or taller than the board', () => {
    expect(backdropCoverScale(1280, 800)).toBe(1);
    expect(backdropCoverScale(1334, 800)).toBeCloseTo(1334 / 1280, 6);
    expect(backdropCoverScale(1280, 853)).toBeCloseTo(853 / 800, 6);
  });

  it('[AC-35] fitBoard covers board backgrounds, also inside an overlay container, and leaves smaller art alone', () => {
    const node = (x: number, y: number, width: number, height: number) => ({
      x, y, width, height, scaleX: 1, scaleY: 1,
      setScale(sx: number, sy: number) { this.scaleX = sx; this.scaleY = sy; },
    });
    const bg = node(640, 400, 1280, 800);
    const slide = node(640, 400, 1280, 800);
    const prop = node(640, 400, 200, 200);
    const overlay = { ...node(0, 0, 0, 0), list: [slide] };
    const handlers: Record<string, () => void> = {};
    const scene = {
      cameras: { main: { setZoom() {}, centerOn() {}, setBackgroundColor() {} } },
      scale: { width: 1334, height: 800 },
      children: { list: [bg, prop, overlay] },
      events: { on: (e: string, fn: () => void) => (handlers[e] = fn), once() {}, off() {} },
    };
    fitBoard(scene as never, '#000000');
    handlers.prerender!();
    handlers.prerender!(); // never compounds
    const cover = 1334 / 1280;
    expect(bg.scaleX).toBeCloseTo(cover, 6);
    expect(slide.scaleX).toBeCloseTo(cover, 6);
    expect(prop.scaleX).toBe(1);
    expect(overlay.scaleX).toBe(1);
  });

  it('[AC-35] the backdrop hook waits for the scene manager (not the DOM boot) and then feeds the backdrop from scene start', () => {
    HTMLCanvasElement.prototype.getContext = (() => null) as never; // jsdom has no 2D context: the redraw is a no-op
    mountSceneBackdrop(document, window);
    const setScene = vi.spyOn(SceneBackdrop.prototype, 'setScene').mockImplementation(() => {});
    const handlers = new Map<string, Array<() => void>>();
    const on = (map: Map<string, Array<() => void>>) => (event: string, fn: () => void) => {
      map.set(event, [...(map.get(event) ?? []), fn]);
    };
    const sceneEvents = new Map<string, Array<() => void>>();
    const scene = {
      events: { on: on(sceneEvents) },
      sys: { isActive: () => true },
      scale: { width: 1280, height: 800 },
      textures: { exists: () => false },
      children: { list: [] },
      cameras: { main: undefined },
    };
    // Game.boot() has run (isBooted is true) but SceneManager.bootQueue has not: the scene list is still empty.
    const game = { isBooted: true, scene: { isBooted: false, scenes: [] as unknown[] }, events: { once: on(handlers) }, scale: { on: () => {} } };
    installSceneBackdropHook(game as never);
    expect(handlers.get('ready'), 'waits for READY').toHaveLength(1);
    expect(setScene).not.toHaveBeenCalled();
    // READY: the scenes are now registered (one is already running, one starts later).
    game.scene.scenes.push(scene);
    handlers.get('ready')![0]();
    expect(setScene, 'a scene that already created itself').toHaveBeenCalledTimes(1);
    for (const fn of sceneEvents.get('create') ?? []) fn();
    expect(setScene, 'its CREATE event').toHaveBeenCalledTimes(2);
    setScene.mockRestore();
  });
});

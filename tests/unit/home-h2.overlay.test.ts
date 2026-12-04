// PR-H2 chrome kit overlay teardown (docs/specs/home-h2.md AC-01): destroy() removes both buttons and the canvas inset.
import { describe, expect, test, vi } from 'vitest';

const made = vi.hoisted(() => ({ containers: [] as Array<{ destroyed: boolean }> }));

function fakeContainer() {
  const c = {
    destroyed: false,
    input: null,
    setPosition: () => c,
    setDepth: () => c,
    setScale: () => c,
    setSize: () => c,
    setInteractive: () => c,
    on: () => c,
    destroy: () => {
      c.destroyed = true;
    },
  };
  made.containers.push(c);
  return c;
}

vi.mock('phaser', () => ({ default: { Scale: { Events: { RESIZE: 'resize' } }, Scenes: { Events: { SHUTDOWN: 'shutdown' } } } }));
vi.mock('../../src/games/mysteryEgg/ui', () => ({
  BUTTON: { back: { id: 'ui-back', kind: 'round' } },
  makeButton: () => ({ container: fakeContainer(), ready: true, fitHit: () => {} }),
}));
vi.mock('../../src/games/mysteryEgg/art', () => ({
  createRobot: () => ({ container: fakeContainer(), startIdleBlinks: () => {}, blink: () => {}, cheer: () => {} }),
}));
vi.mock('../../src/games/mysteryEgg/eggAssetLoader', () => ({ loadEggAssets: (_s: unknown, _b: string, done: () => void) => done() }));

import { KIT_CANVAS_LEFT_VAR, mountChromeKit } from '../../src/ui/chromeKitOverlay';

function fakeScene() {
  const rect = { left: 41.25, top: 0, width: 737.5, height: 1180 };
  return {
    scale: { width: 800, height: 1280, on: vi.fn(), off: vi.fn() },
    game: { canvas: { getBoundingClientRect: () => rect } },
    events: { once: vi.fn() },
    tweens: { killTweensOf: vi.fn(), add: vi.fn() },
  };
}

describe('[AC-01] chrome kit overlay teardown', () => {
  test('[AC-01] destroy() destroys the back button and Bip containers and clears the canvas inset', () => {
    made.containers.length = 0;
    const scene = fakeScene();
    const kit = mountChromeKit(scene as never, { gameId: 'shadow-match', audio: { play: vi.fn() } as never, onBack: () => {} });
    expect(made.containers).toHaveLength(2);
    expect(document.documentElement.style.getPropertyValue(KIT_CANVAS_LEFT_VAR)).toBe('41.25px');
    kit.destroy();
    expect(made.containers.map((c) => c.destroyed)).toEqual([true, true]);
    expect(document.documentElement.style.getPropertyValue(KIT_CANVAS_LEFT_VAR)).toBe('');
    expect(scene.scale.off).toHaveBeenCalled();
  });
});

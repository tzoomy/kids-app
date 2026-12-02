// PR-H2 chrome kit, pure parts (docs/specs/home-h2.md AC-01, AC-03, AC-04, AC-05).
import { afterEach, describe, expect, test, vi } from 'vitest';
import { baseSizeFor } from '../../src/game/baseSize';
import { gameHintLineId, isGameHintDelivered } from '../../src/content/gameHints';
import { KIT_BUTTON_CSS_PX, KIT_MARGIN_CSS_PX, Wiggler, bipHelp, createHintFloor, kitPlacement } from '../../src/ui/chromeKit';

const VIEWPORTS: ReadonlyArray<[number, number]> = [
  [1280, 800],
  [800, 1280],
  [1180, 820],
  [820, 1180],
  [768, 1024],
];

/** The canvas CSS width Phaser's FIT mode gives a window. */
function canvasCssWidth(vw: number, vh: number): { gameWidth: number; gameHeight: number; canvasCssWidth: number } {
  const g = baseSizeFor(vw, vh);
  const k = Math.min(vw / g.width, vh / g.height);
  return { gameWidth: g.width, gameHeight: g.height, canvasCssWidth: g.width * k };
}

describe('[AC-01] kitPlacement', () => {
  for (const [vw, vh] of VIEWPORTS) test(`[AC-01] ${vw}x${vh}: back top-left, Bip bottom-right, both >= 96 CSS px, inside, apart`, () => {
    const view = canvasCssWidth(vw, vh);
    const css = view.canvasCssWidth / view.gameWidth; // CSS px per game px
    const { back, bip } = kitPlacement(view);
    for (const b of [back, bip]) {
      expect(b.size * css).toBeGreaterThanOrEqual(KIT_BUTTON_CSS_PX - 0.01);
      expect(b.x - b.size / 2).toBeGreaterThanOrEqual(0);
      expect(b.y - b.size / 2).toBeGreaterThanOrEqual(0);
      expect(b.x + b.size / 2).toBeLessThanOrEqual(view.gameWidth + 0.01);
      expect(b.y + b.size / 2).toBeLessThanOrEqual(view.gameHeight + 0.01);
    }
    // 22 CSS px from the edges: back top-left, Bip bottom-right.
    expect((back.x - back.size / 2) * css).toBeCloseTo(KIT_MARGIN_CSS_PX, 1);
    expect((back.y - back.size / 2) * css).toBeCloseTo(KIT_MARGIN_CSS_PX, 1);
    expect((view.gameWidth - (bip.x + bip.size / 2)) * css).toBeCloseTo(KIT_MARGIN_CSS_PX, 1);
    expect((view.gameHeight - (bip.y + bip.size / 2)) * css).toBeCloseTo(KIT_MARGIN_CSS_PX, 1);
    expect(back.x).toBeLessThan(view.gameWidth / 2);
    expect(bip.x).toBeGreaterThan(view.gameWidth / 2);
    expect(bip.y).toBeGreaterThan(view.gameHeight / 2);
    // no overlap
    const apart = Math.abs(back.x - bip.x) >= (back.size + bip.size) / 2 || Math.abs(back.y - bip.y) >= (back.size + bip.size) / 2;
    expect(apart).toBe(true);
  });
});

describe('[AC-01] kitPlacement on a window wider than the 1280 board', () => {
  test('[AC-01] at 1920x1200 (1.5 CSS px per game px) both targets are still >= 96 CSS px and inside the canvas', () => {
    const view = canvasCssWidth(1920, 1200);
    const css = view.canvasCssWidth / view.gameWidth;
    expect(css).toBeGreaterThan(1);
    const { back, bip } = kitPlacement(view);
    for (const b of [back, bip]) {
      expect(b.size * css).toBeGreaterThanOrEqual(KIT_BUTTON_CSS_PX);
      expect(b.x - b.size / 2).toBeGreaterThanOrEqual(0);
      expect(b.x + b.size / 2).toBeLessThanOrEqual(view.gameWidth);
      expect(b.y + b.size / 2).toBeLessThanOrEqual(view.gameHeight);
    }
  });
});

describe('[AC-03] createHintFloor', () => {
  test('[AC-03] the game resumes only when the LAST overlapping hint ends; a stray end is ignored', () => {
    const log: string[] = [];
    const floor = createHintFloor({ onDuck: () => log.push('duck'), onResume: () => log.push('resume') });
    floor.end(); // stray
    floor.start();
    floor.start(); // a second tap interrupts the first clip
    floor.end(); // the interrupted clip's late end
    expect(log).toEqual(['duck']);
    expect(floor.active).toBe(true);
    floor.end();
    expect(log).toEqual(['duck', 'resume']);
    expect(floor.active).toBe(false);
  });
});

describe('[AC-05] Wiggler', () => {
  function fakeHost() {
    const calls: Array<Record<string, unknown>> = [];
    let playing = false;
    const host = {
      tweens: {
        add(cfg: Record<string, unknown>) {
          calls.push(cfg);
          playing = true;
          return { isPlaying: () => playing };
        },
      },
    };
    return { host, calls, finish: () => { playing = false; (calls[calls.length - 1]!.onComplete as () => void)(); } };
  }

  test('[AC-05] one +-5 degree yoyo tween of three swings; a running wiggle is not stacked; ends at angle 0', () => {
    const { host, calls, finish } = fakeHost();
    const target = { setAngle: vi.fn() };
    const w = new Wiggler(host, target);
    expect(w.wiggle()).toBe(true);
    expect(w.wiggle()).toBe(false);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ targets: target, angle: { from: -5, to: 5 }, duration: 90, yoyo: true, repeat: 2 });
    expect(w.count).toBe(1);
    finish();
    expect(target.setAngle).toHaveBeenLastCalledWith(0);
    expect(w.wiggle()).toBe(true);
    expect(w.count).toBe(2);
  });
});

describe('[AC-03] bipHelp, delivered clip', () => {
  test('[AC-03] wiggles and plays the game hint in Hebrew; the same request for age 2 and age 5', async () => {
    const play = vi.fn().mockResolvedValue(true);
    const wiggle = vi.fn();
    const lineId = 'vo-he-game-shadow-match-hint';
    await bipHelp({ lineId, text: 'x', isDelivered: () => true, audio: { play }, wiggle });
    await bipHelp({ lineId, text: 'x', isDelivered: () => true, audio: { play }, wiggle });
    expect(wiggle).toHaveBeenCalledTimes(2);
    expect(play).toHaveBeenNthCalledWith(1, { lineId, lang: 'he', text: 'x' });
    expect(play.mock.calls[0]).toEqual(play.mock.calls[1]);
  });
});

describe('[AC-03] bipHelp, the game is told when the hint takes the floor', () => {
  test('[AC-03] onStart runs before the request and onEnd after it, also when playback rejects; neither runs for a missing clip', async () => {
    const order: string[] = [];
    const mk = (delivered: boolean, reject: boolean) => ({
      lineId: 'vo-he-game-shadow-match-hint',
      text: '',
      isDelivered: () => delivered,
      audio: { play: async () => { order.push('play'); if (reject) throw new Error('x'); } },
      wiggle: () => order.push('wiggle'),
      onStart: () => order.push('start'),
      onEnd: () => order.push('end'),
    });
    await bipHelp(mk(true, false));
    expect(order).toEqual(['wiggle', 'start', 'play', 'end']);
    order.length = 0;
    await bipHelp(mk(true, true));
    expect(order).toEqual(['wiggle', 'start', 'play', 'end']);
    order.length = 0;
    await bipHelp(mk(false, false));
    expect(order).toEqual(['wiggle']);
  });
});

describe('[AC-04] bipHelp, missing clip', () => {
  afterEach(() => vi.restoreAllMocks());

  test('[AC-04] not delivered: wiggle only, no audio request at all, nothing thrown or logged', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const play = vi.fn();
    const wiggle = vi.fn();
    await expect(bipHelp({ lineId: 'vo-he-game-shadow-match-hint', text: '', isDelivered: () => false, audio: { play }, wiggle })).resolves.toBeUndefined();
    expect(wiggle).toHaveBeenCalledTimes(1);
    expect(play).not.toHaveBeenCalled();
    expect(err).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  test('[AC-04] a real catalog key the manifest does not deliver (animal-restaurant) takes the missing-clip path: wiggle only, no request', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const play = vi.fn();
    const wiggle = vi.fn();
    const lineId = gameHintLineId('animal-restaurant');
    await bipHelp({ lineId, text: '', isDelivered: isGameHintDelivered, audio: { play }, wiggle });
    expect(wiggle).toHaveBeenCalledTimes(1);
    expect(play).not.toHaveBeenCalled();
    expect(err).not.toHaveBeenCalled();
  });

  test('[AC-04] delivered but playback rejects or throws: swallowed, still only the wiggle, no console output', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const wiggle = vi.fn();
    for (const play of [vi.fn().mockRejectedValue(new Error('404')), vi.fn(() => { throw new Error('sync'); })]) {
      await expect(bipHelp({ lineId: 'vo-he-game-shadow-match-hint', text: '', isDelivered: () => true, audio: { play }, wiggle })).resolves.toBeUndefined();
    }
    expect(wiggle).toHaveBeenCalledTimes(2);
    expect(err).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
});

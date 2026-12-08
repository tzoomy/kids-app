// PR-H2 chrome kit, pure parts (docs/specs/home-h2.md AC-01, AC-03, AC-04, AC-05).
import { afterEach, describe, expect, test, vi } from 'vitest';
import { baseSizeFor } from '../../src/game/baseSize';
import { gameHintLineId, isGameHintDelivered } from '../../src/content/gameHints';
import type { SpeechRequest } from '../../src/core/audio/types';
import { KIT_BUTTON_PX, KIT_MARGIN_PX, Wiggler, bipHelp, createHelpLadder, createHintFloor, kitPlacement, type BipHelpDeps } from '../../src/ui/chromeKit';

const SCREENS: ReadonlyArray<[number, number]> = [
  [1280, 800],
  [1334, 800],
  [1280, 853],
  [1920, 1200],
  [1024, 768],
];

describe('[AC-01] kitPlacement', () => {
  for (const [vw, vh] of SCREENS) test(`[AC-01] ${vw}x${vh}: back top-left, Bip bottom-right, a fixed 72 game px with a 16 px margin whatever the canvas scale`, () => {
    const g = baseSizeFor(vw, vh);
    const { back, bip } = kitPlacement({ gameWidth: g.width, gameHeight: g.height });
    expect([KIT_BUTTON_PX, KIT_MARGIN_PX]).toEqual([72, 16]);
    expect(back).toEqual({ x: 52, y: 52, size: 72 });
    expect(bip).toEqual({ x: g.width - 52, y: g.height - 52, size: 72 });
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

/** Deps for a Bip with the French-first ladder; `third` advances the ladder to step 3 (Hebrew) first. */
function ladderDeps(over: Partial<BipHelpDeps> & Pick<BipHelpDeps, 'audio' | 'wiggle'>, third = false): BipHelpDeps {
  const ladder = createHelpLadder();
  if (third) {
    ladder.next('g');
    ladder.next('g');
  }
  return {
    lineId: 'vo-he-game-shadow-match-hint',
    text: 'he text',
    fr: [
      { lineId: 'vo-fr-game-shadow-match-hint', text: 'fr 1' },
      { lineId: 'vo-fr-game-shadow-match-hint-2', text: 'fr 2' },
    ],
    ladder,
    ladderKey: 'g',
    isDelivered: () => true,
    ...over,
  };
}

describe('[AC-16] help ladder', () => {
  test('[AC-16] createHelpLadder: steps 1, 2, 3, 3; another key or a pause of idleMs starts over; reset starts over', () => {
    let t = 0;
    const l = createHelpLadder({ idleMs: 1000, now: () => t });
    expect([l.next('a'), l.next('a'), l.next('a'), l.next('a')]).toEqual([1, 2, 3, 3]);
    expect(l.next('b')).toBe(1);
    expect(l.next('b')).toBe(2);
    t += 1500;
    expect(l.next('b')).toBe(1);
    l.next('b');
    l.reset();
    expect(l.next('b')).toBe(1);
  });
});

describe('[AC-03] bipHelp, the French-first ladder', () => {
  test('[AC-03] wiggles each tap; tap 1 and 2 play French help (fr-FR), tap 3 and later the Hebrew clip; the same for age 2 and age 5', async () => {
    const play = vi.fn().mockResolvedValue(true);
    const wiggle = vi.fn();
    const d = ladderDeps({ audio: { play }, wiggle });
    for (let i = 0; i < 4; i++) await bipHelp(d);
    expect(wiggle).toHaveBeenCalledTimes(4);
    expect(play).toHaveBeenNthCalledWith(1, { lineId: 'vo-fr-game-shadow-match-hint', lang: 'fr', text: 'fr 1' });
    expect(play).toHaveBeenNthCalledWith(2, { lineId: 'vo-fr-game-shadow-match-hint-2', lang: 'fr', text: 'fr 2' });
    expect(play).toHaveBeenNthCalledWith(3, { lineId: 'vo-he-game-shadow-match-hint', lang: 'he', text: 'he text' });
    expect(play.mock.calls[2]).toEqual(play.mock.calls[3]);
  });
});

describe('[AC-03] bipHelp, the game is told when the hint takes the floor', () => {
  test('[AC-03] onStart runs before the request and onEnd after it, also when playback rejects; neither runs while the game does not allow help', async () => {
    const order: string[] = [];
    const mk = (allowed: boolean, reject: boolean) =>
      ladderDeps({
        allowed: () => allowed,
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

  test('[AC-03] a tap the game does not allow does not advance the ladder', async () => {
    const play = vi.fn().mockResolvedValue(true);
    let allowed = false;
    const d = ladderDeps({ allowed: () => allowed, audio: { play }, wiggle: () => {} });
    await bipHelp(d);
    await bipHelp(d);
    expect(play).not.toHaveBeenCalled();
    allowed = true;
    await bipHelp(d);
    expect(play.mock.calls[0]![0]).toMatchObject({ lineId: 'vo-fr-game-shadow-match-hint', lang: 'fr' });
  });
});

describe('[AC-04] bipHelp, missing Hebrew clip', () => {
  afterEach(() => vi.restoreAllMocks());

  test('[AC-04] French help needs no clip: tap 1 and 2 always request French (device fr-FR TTS plays it)', async () => {
    const play = vi.fn().mockResolvedValue(true);
    const d = ladderDeps({ isDelivered: () => false, audio: { play }, wiggle: () => {} });
    await bipHelp(d);
    await bipHelp(d);
    expect(play.mock.calls.map((c) => (c[0] as SpeechRequest).lang)).toEqual(['fr', 'fr']);
  });

  test('[AC-04] tap 3, Hebrew clip not delivered: the Hebrew text plays as device TTS', async () => {
    const play = vi.fn().mockResolvedValue(true);
    await bipHelp(ladderDeps({ isDelivered: () => false, audio: { play }, wiggle: () => {} }, true));
    expect(play).toHaveBeenCalledWith({ lineId: 'vo-he-game-shadow-match-hint', lang: 'he', text: 'he text' });
  });

  test('[AC-04] tap 3, no Hebrew clip and no Hebrew text: wiggle only, no audio request, nothing thrown or logged', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const play = vi.fn();
    const wiggle = vi.fn();
    await expect(bipHelp(ladderDeps({ text: '', isDelivered: () => false, audio: { play }, wiggle }, true))).resolves.toBeUndefined();
    expect(wiggle).toHaveBeenCalledTimes(1);
    expect(play).not.toHaveBeenCalled();
    expect(err).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  test('[AC-04] a real catalog key the manifest does not deliver (animal-restaurant) takes the same path on tap 3: wiggle only without Hebrew text', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const play = vi.fn();
    const wiggle = vi.fn();
    const lineId = gameHintLineId('animal-restaurant');
    await bipHelp(ladderDeps({ lineId, text: '', isDelivered: isGameHintDelivered, audio: { play }, wiggle }, true));
    expect(wiggle).toHaveBeenCalledTimes(1);
    expect(play).not.toHaveBeenCalled();
    expect(err).not.toHaveBeenCalled();
  });

  test('[AC-04] playback rejects or throws: swallowed, no console output', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const wiggle = vi.fn();
    for (const play of [vi.fn().mockRejectedValue(new Error('404')), vi.fn(() => { throw new Error('sync'); })]) {
      await expect(bipHelp(ladderDeps({ audio: { play }, wiggle }))).resolves.toBeUndefined();
    }
    expect(wiggle).toHaveBeenCalledTimes(2);
    expect(err).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
});

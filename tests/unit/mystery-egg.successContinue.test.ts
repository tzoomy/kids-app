// Mission 1.1 success flow: the Continue button appears only after the Bravo line (`vo-he-win-bravo`) has finished, with a safe
// fallback when the clip never ends (docs/specs/mystery-egg.md AC-26). Pure timing helper, fake timers.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONTINUE_AFTER_VO_MS,
  CONTINUE_MIN_DELAY_MS,
  SUCCESS_VO_CAP_MS,
  showContinueAfterVoice,
} from '../../src/games/mysteryEgg/successTiming';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function start(voice: Promise<unknown>) {
  const show = vi.fn();
  showContinueAfterVoice(voice, show);
  return show;
}
const deferred = () => {
  let resolve!: (v: boolean) => void;
  const promise = new Promise<boolean>((r) => (resolve = r));
  return { promise, resolve };
};

describe('mystery-egg success Continue timing', () => {
  it('[AC-26] the constants: a quick minimum (0.7 s), a short margin after the line ends, and a fixed cap of 8 s', () => {
    expect(CONTINUE_MIN_DELAY_MS).toBe(700);
    expect(CONTINUE_AFTER_VO_MS).toBeGreaterThan(0);
    expect(CONTINUE_AFTER_VO_MS).toBeLessThan(700);
    expect(SUCCESS_VO_CAP_MS).toBe(8000);
  });

  it('[AC-26] Continue is not shown while the Bravo line is still playing, however long the minimum delay has passed', async () => {
    const v = deferred();
    const show = start(v.promise);
    await vi.advanceTimersByTimeAsync(CONTINUE_MIN_DELAY_MS + 3000);
    expect(show).not.toHaveBeenCalled();
  });

  it('[AC-26] it appears a short margin after the line ends (and never before the minimum delay)', async () => {
    const v = deferred();
    const show = start(v.promise);
    await vi.advanceTimersByTimeAsync(3000);
    v.resolve(true);
    await vi.advanceTimersByTimeAsync(CONTINUE_AFTER_VO_MS - 1);
    expect(show).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2);
    expect(show).toHaveBeenCalledTimes(1);
  });

  it('[AC-26] a SHORT Bravo line (the shared vo-he-win-bravo: 1.567 s, about 1.31 s at the in-game 1.2x): Continue is held until it ends, then shows 250 ms later', async () => {
    // The old success line was 3.4 s; the shorter bravo (2026-12-02) ends before a fixed 1 s wait plus polling slack has passed, so the
    // e2e cannot assert "still playing" after a fixed wait (the cause of the AC-26 e2e failing on main after #145). The product rule is
    // unchanged: nothing is shown while the clip plays, whatever its length.
    const BRAVO_MS = Math.ceil(1567 / 1.2);
    const show = vi.fn();
    let end!: () => void;
    const voice = new Promise<boolean>((resolve) => {
      end = () => resolve(true);
      setTimeout(end, BRAVO_MS);
    });
    showContinueAfterVoice(voice, show);
    await vi.advanceTimersByTimeAsync(BRAVO_MS - 1);
    expect(show).not.toHaveBeenCalled(); // past the 0.7 s minimum, but the line is still playing
    await vi.advanceTimersByTimeAsync(CONTINUE_AFTER_VO_MS - 1);
    expect(show).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2);
    expect(show).toHaveBeenCalledTimes(1);
  });

  it('[AC-26] the chime / placeholder path stays quick: a line that settles at once shows Continue at the minimum delay', async () => {
    const show = start(Promise.resolve(true));
    await vi.advanceTimersByTimeAsync(CONTINUE_MIN_DELAY_MS - 1);
    expect(show).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2);
    expect(show).toHaveBeenCalledTimes(1);
  });

  it('[AC-26] a line that fails (rejected) counts as finished', async () => {
    const show = start(Promise.reject(new Error('boom')));
    await vi.advanceTimersByTimeAsync(CONTINUE_MIN_DELAY_MS + 2);
    expect(show).toHaveBeenCalledTimes(1);
  });

  it('[AC-26] a line that never ends cannot trap the child: Continue appears at the 8 s cap, exactly once', async () => {
    const v = deferred();
    const show = start(v.promise);
    await vi.advanceTimersByTimeAsync(SUCCESS_VO_CAP_MS - 1);
    expect(show).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2);
    expect(show).toHaveBeenCalledTimes(1);
    v.resolve(true); // a late end changes nothing
    await vi.advanceTimersByTimeAsync(5000);
    expect(show).toHaveBeenCalledTimes(1);
  });

  it('[AC-27] when the cap wins, the voice-end timer that was already waiting is cleared: show runs once and no timer is left', async () => {
    const v = deferred();
    const show = start(v.promise);
    await vi.advanceTimersByTimeAsync(SUCCESS_VO_CAP_MS - CONTINUE_AFTER_VO_MS / 2); // the line ends 125 ms before the cap...
    v.resolve(true); // ...so its 250 ms timer is still pending when the cap fires
    await vi.advanceTimersByTimeAsync(1);
    expect(vi.getTimerCount()).toBe(2);
    await vi.advanceTimersByTimeAsync(CONTINUE_AFTER_VO_MS / 2 + 1); // the cap fires; the voice-end timer (due 125 ms later) must be gone
    expect(show).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('[AC-27] when the voice end wins, the cap timer is cleared: show runs once and no timer is left', async () => {
    const v = deferred();
    const show = start(v.promise);
    await vi.advanceTimersByTimeAsync(3000);
    v.resolve(true);
    await vi.advanceTimersByTimeAsync(CONTINUE_AFTER_VO_MS + 1);
    expect(show).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('[AC-27] a line that settles after the cap already fired schedules nothing', async () => {
    const v = deferred();
    const show = start(v.promise);
    await vi.advanceTimersByTimeAsync(SUCCESS_VO_CAP_MS + 1);
    expect(show).toHaveBeenCalledTimes(1);
    v.resolve(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('[AC-27] cancelling (the scene shut down) clears both timers and show never runs, even if the line ends later', async () => {
    const v = deferred();
    const show = vi.fn();
    const cancel = showContinueAfterVoice(v.promise, show);
    await vi.advanceTimersByTimeAsync(2000);
    v.resolve(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(2);
    cancel();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(SUCCESS_VO_CAP_MS * 2);
    expect(show).not.toHaveBeenCalled();
  });

  it('[AC-26] the Workshop finale passes voices AND the gift landing: Continue waits for the later of the two, then shows 250 ms after it', async () => {
    const voice = deferred();
    const gift = deferred();
    const show = start(Promise.all([voice.promise, gift.promise]));
    voice.resolve(true); // the short Bravo ends first
    await vi.advanceTimersByTimeAsync(CONTINUE_MIN_DELAY_MS + 600);
    expect(show).not.toHaveBeenCalled(); // the gift is still in the air
    gift.resolve(true); // landed (or cancelled / capped: any settle counts)
    await vi.advanceTimersByTimeAsync(CONTINUE_AFTER_VO_MS - 1);
    expect(show).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2);
    expect(show).toHaveBeenCalledTimes(1);
  });

  it('[AC-26] a gift whose landing never settles cannot trap the child: the 8 s cap still shows Continue once', async () => {
    const gift = deferred();
    const show = start(Promise.all([Promise.resolve(true), gift.promise]));
    await vi.advanceTimersByTimeAsync(SUCCESS_VO_CAP_MS + 1);
    expect(show).toHaveBeenCalledTimes(1);
  });

  it('[AC-27] cancelling before the line ends: a late end schedules nothing', async () => {
    const v = deferred();
    const show = vi.fn();
    const cancel = showContinueAfterVoice(v.promise, show);
    cancel();
    v.resolve(true);
    await vi.advanceTimersByTimeAsync(SUCCESS_VO_CAP_MS * 2);
    expect(show).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});

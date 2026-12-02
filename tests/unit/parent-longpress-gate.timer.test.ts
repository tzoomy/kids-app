// Hold-timer state machine for the 3-second parent long-press (docs/specs/parent-longpress-gate.md).
// Pure module: no DOM, fake timers only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHoldTimer, HOLD_DURATION_MS, type HoldCancelReason } from '../../src/ui/longPress';

function setup() {
  const onProgress = vi.fn<(fraction: number) => void>();
  const onComplete = vi.fn<() => void>();
  const onCancel = vi.fn<(info: { reason: HoldCancelReason; heldMs: number }) => void>();
  const timer = createHoldTimer({
    durationMs: 3000,
    onProgress,
    onComplete,
    onCancel,
    now: () => Date.now(),
  });
  const lastProgress = (): number => onProgress.mock.calls[onProgress.mock.calls.length - 1]?.[0] ?? Number.NaN;
  return { timer, onProgress, onComplete, onCancel, lastProgress };
}

describe('parent long-press hold timer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('the default hold duration is 3 seconds', () => {
    expect(HOLD_DURATION_MS).toBe(3000);
  });

  it('[AC-01] start(pointerId) begins a hold: holding, not completed, progress 0, nothing fired', () => {
    const { timer, onComplete, onCancel, lastProgress } = setup();
    expect(timer.isHolding).toBe(false);
    expect(timer.completed).toBe(false);

    expect(timer.start(1)).toBe(true);

    expect(timer.isHolding).toBe(true);
    expect(timer.completed).toBe(false);
    expect(lastProgress()).toBe(0);
    expect(onComplete).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('[AC-01] progress rises with time: about half way at 1500 ms and never goes backwards', () => {
    const { timer, onProgress, lastProgress } = setup();
    timer.start(1);

    vi.advanceTimersByTime(1500);
    expect(lastProgress()).toBeCloseTo(0.5, 1);

    vi.advanceTimersByTime(900); // 2400 ms
    expect(lastProgress()).toBeGreaterThan(0.5);
    expect(lastProgress()).toBeLessThan(1);

    const values = onProgress.mock.calls.map(([f]) => f);
    expect(values.length).toBeGreaterThan(5); // reports several times, not only at the ends
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThanOrEqual(values[i - 1]);
    for (const v of values) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('[AC-02] an early release cancels with no completion and resets progress to 0', () => {
    const { timer, onComplete, onCancel, lastProgress } = setup();
    const press = 1_700_000_000_000;
    timer.start(1, press);
    vi.advanceTimersByTime(1500);

    timer.cancel('release', press + 1500);

    expect(timer.isHolding).toBe(false);
    expect(timer.completed).toBe(false);
    expect(lastProgress()).toBe(0);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledWith({ reason: 'release', heldMs: 1500 });

    vi.advanceTimersByTime(10_000); // the old hold must not complete later
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('[AC-02] there is no lockout: a new hold can start right after a cancel and completes on its own clock', () => {
    const { timer, onComplete } = setup();
    timer.start(1);
    vi.advanceTimersByTime(2000);
    timer.cancel('release');

    expect(timer.start(2)).toBe(true);
    expect(timer.isHolding).toBe(true);

    vi.advanceTimersByTime(2999); // 2999 ms since the NEW start, 4999 ms since the first
    expect(onComplete).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('[AC-02] cancel() while idle is a harmless no-op', () => {
    const { timer, onCancel } = setup();
    expect(() => timer.cancel('release')).not.toThrow();
    expect(onCancel).not.toHaveBeenCalled();
    expect(timer.isHolding).toBe(false);
  });

  it.each<HoldCancelReason>(['pointercancel', 'pointerleave', 'lostpointercapture', 'blur'])(
    '[AC-03] %s cancels the hold: no completion, progress reset, reason reported',
    (reason) => {
      const { timer, onComplete, onCancel, lastProgress } = setup();
      timer.start(1);
      vi.advanceTimersByTime(1000);

      timer.cancel(reason);

      expect(timer.isHolding).toBe(false);
      expect(lastProgress()).toBe(0);
      expect(onCancel).toHaveBeenCalledWith({ reason, heldMs: 1000 });
      vi.advanceTimersByTime(10_000);
      expect(onComplete).not.toHaveBeenCalled();
      expect(timer.completed).toBe(false);
    },
  );

  it('[AC-04] completes at exactly 3000 ms and not at 2999 ms', () => {
    const { timer, onComplete } = setup();
    timer.start(1);

    vi.advanceTimersByTime(2999);
    expect(onComplete).not.toHaveBeenCalled();
    expect(timer.isHolding).toBe(true);
    expect(timer.completed).toBe(false);

    vi.advanceTimersByTime(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(timer.isHolding).toBe(false);
    expect(timer.completed).toBe(true);
  });

  it('[AC-04] onComplete fires once: no repeat while time keeps passing, none from a late cancel', () => {
    const { timer, onComplete, onCancel, lastProgress } = setup();
    timer.start(1);
    vi.advanceTimersByTime(3000);
    expect(lastProgress()).toBe(1);

    vi.advanceTimersByTime(30_000);
    timer.cancel('release'); // the finger lifts after the hold already completed

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
    expect(timer.completed).toBe(true);
  });

  it('[AC-04] after a completion a new hold works and resets completed', () => {
    const { timer, onComplete } = setup();
    timer.start(1);
    vi.advanceTimersByTime(3000);
    expect(timer.completed).toBe(true);

    expect(timer.start(1)).toBe(true);
    expect(timer.completed).toBe(false);
    expect(timer.isHolding).toBe(true);
    vi.advanceTimersByTime(3000);
    expect(onComplete).toHaveBeenCalledTimes(2);
  });

  it('[AC-04] honours a custom duration', () => {
    const onComplete = vi.fn();
    const timer = createHoldTimer({ durationMs: 1000, onComplete, now: () => Date.now() });
    timer.start(1);
    vi.advanceTimersByTime(999);
    expect(onComplete).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('[AC-05] a second pointer cancels the hold: start() returns false and nothing ever completes', () => {
    const { timer, onComplete, onCancel, lastProgress } = setup();
    timer.start(1);
    vi.advanceTimersByTime(1000);

    expect(timer.start(2)).toBe(false);

    expect(timer.isHolding).toBe(false);
    expect(lastProgress()).toBe(0);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledWith({ reason: 'multi-touch', heldMs: 1000 });
    vi.advanceTimersByTime(10_000);
    expect(onComplete).not.toHaveBeenCalled();
    expect(timer.completed).toBe(false);
  });

  it('[AC-05] a repeated start() of the same pointer is not multi-touch and does not restart the clock', () => {
    const { timer, onComplete, onCancel } = setup();
    timer.start(7);
    vi.advanceTimersByTime(2000);

    expect(timer.start(7)).toBe(true);
    expect(onCancel).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1000); // 3000 ms since the first start
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  describe('a timer task that runs before the queued release (main-thread stall)', () => {
    const EPOCH = 1_700_000_000_000;

    /** Manual scheduler: nothing runs until the test fires it, so the order of the timeout, the follow-up task and the release is explicit. */
    function manual() {
      /** A non-zero clock the test can advance: `now: () => 0` would hide a wall-clock fallback. */
      const clock = { t: 10_000 };
      const timeouts = new Map<number, () => void>();
      /** Every task ever scheduled, cleared or not: a test can run one that was cleared, to prove a stale task is harmless. */
      const everScheduled: Array<() => void> = [];
      let nextId = 1;
      const schedule = {
        setTimeout: (fn: () => void) => {
          const id = nextId++;
          timeouts.set(id, fn);
          everScheduled.push(fn);
          return id;
        },
        clearTimeout: (h: unknown) => void timeouts.delete(h as number),
        setInterval: () => 0,
        clearInterval: () => undefined,
      };
      const onComplete = vi.fn<() => void>();
      const onCancel = vi.fn<(info: { reason: HoldCancelReason; heldMs: number }) => void>();
      const onProgress = vi.fn<(fraction: number) => void>();
      const lastProgress = (): number => onProgress.mock.calls[onProgress.mock.calls.length - 1]?.[0] ?? Number.NaN;
      const timer = createHoldTimer({ durationMs: 3000, onProgress, onComplete, onCancel, now: () => clock.t, schedule });
      /** Runs the oldest pending timeout (the hold timeout first, then the follow-up task it scheduled). */
      const fireNext = (): void => {
        const [id, fn] = [...timeouts.entries()][0] ?? [];
        if (id === undefined || !fn) throw new Error('no pending timeout');
        timeouts.delete(id);
        fn();
      };
      return { timer, onComplete, onCancel, fireNext, pending: () => timeouts.size, everScheduled, lastProgress, clock };
    }

    it('[AC-04] the hold timeout alone does not complete: the completion is committed by a follow-up task', () => {
      const { timer, onComplete, fireNext } = manual();
      timer.start(1, EPOCH);

      fireNext(); // the 3 s timeout
      expect(onComplete).not.toHaveBeenCalled();
      expect(timer.isHolding).toBe(true);

      fireNext(); // the follow-up task
      expect(onComplete).toHaveBeenCalledTimes(1);
      expect(timer.completed).toBe(true);
      expect(timer.isHolding).toBe(false);
    });

    it('[AC-02] a release stamped 120 ms after the press, handled after the timeout fired, cancels as a tap: no completion, ever', () => {
      const { timer, onComplete, onCancel, fireNext, pending } = manual();
      timer.start(1, EPOCH);
      fireNext();

      timer.cancel('release', EPOCH + 120);

      expect(onCancel).toHaveBeenCalledWith({ reason: 'release', heldMs: 120 });
      expect(timer.completed).toBe(false);
      expect(pending()).toBe(0); // the follow-up task was cleared
      expect(onComplete).not.toHaveBeenCalled();
    });

    it('[AC-04] a release stamped >= 3 s after the press, handled after the timeout fired, completes exactly once', () => {
      const { timer, onComplete, onCancel, fireNext, pending } = manual();
      timer.start(1, EPOCH);
      fireNext();
      expect(onComplete).not.toHaveBeenCalled(); // the due task alone never commits: only the release (or the later commit task) does

      timer.cancel('release', EPOCH + 3000);

      expect(onComplete).toHaveBeenCalledTimes(1);
      expect(onCancel).not.toHaveBeenCalled();
      expect(timer.completed).toBe(true);
      expect(timer.isHolding).toBe(false);
      expect(pending()).toBe(0); // no second completion from the follow-up task
    });

    it('[AC-04] a release stamped >= 3 s after the press, handled BEFORE the timeout task ran, completes exactly once (the late-timer hole)', () => {
      const { timer, onComplete, onCancel, lastProgress, everScheduled, pending } = manual();
      timer.start(1, EPOCH);

      timer.cancel('release', EPOCH + 3100); // the stalled timer tasks have not run yet

      expect(onComplete).toHaveBeenCalledTimes(1);
      expect(onCancel).not.toHaveBeenCalled();
      expect(timer.completed).toBe(true);
      expect(timer.isHolding).toBe(false);
      expect(lastProgress()).toBe(1);
      expect(pending()).toBe(0); // both timer tasks were cleared

      for (const task of everScheduled) task(); // even if the timeout and the follow-up task still ran (second timer task included)
      expect(onComplete).toHaveBeenCalledTimes(1);
      expect(onCancel).not.toHaveBeenCalled();
      expect(lastProgress()).toBe(1);
    });

    it('[AC-04] the due task does not draw the full bar: progress reaches 1 only when the hold commits', () => {
      const { timer, fireNext, lastProgress } = manual();
      timer.start(1, EPOCH);

      fireNext(); // due, not committed
      expect(lastProgress()).toBe(0);

      fireNext(); // commit
      expect(lastProgress()).toBe(1);
    });

    it.each([
      ['no stamps', undefined],
      ['a negative stamp delta', EPOCH - 50],
      ['a NaN stamp', Number.NaN],
    ])('[AC-02] a release with %s is a tap even when the wall clock says >= 3 s: heldMs 0, never a completion', (_name, releaseStamp) => {
      for (const timeoutFired of [false, true]) {
        const { timer, onComplete, onCancel, fireNext, clock, pending } = manual();
        timer.start(1, EPOCH);
        if (timeoutFired) fireNext();
        clock.t += 3500; // the wall clock moved >= 3 s: no fallback may read it

        timer.cancel('release', releaseStamp);

        expect(onCancel).toHaveBeenCalledWith({ reason: 'release', heldMs: 0 });
        expect(onComplete).not.toHaveBeenCalled();
        expect(timer.completed).toBe(false);
        expect(pending()).toBe(0);
      }
    });

    it('[AC-02] a start stamp of 0 is missing: a release stamped 3500 is a tap (heldMs 0), never a completion', () => {
      for (const timeoutFired of [false, true]) {
        const { timer, onComplete, onCancel, fireNext, pending } = manual();
        timer.start(1, 0);
        if (timeoutFired) fireNext();

        timer.cancel('release', 3500);

        expect(onCancel).toHaveBeenCalledWith({ reason: 'release', heldMs: 0 });
        expect(onComplete).not.toHaveBeenCalled();
        expect(timer.completed).toBe(false);
        expect(pending()).toBe(0);
      }
    });

    it('[AC-04] boundary by event stamps, timeout not run yet: 3000 ms completes, 2999 ms does not', () => {
      const full = manual();
      full.timer.start(1, EPOCH);
      full.timer.cancel('release', EPOCH + 3000);
      expect(full.onComplete).toHaveBeenCalledTimes(1);
      expect(full.timer.completed).toBe(true);

      const almost = manual();
      almost.timer.start(1, EPOCH);
      almost.timer.cancel('release', EPOCH + 2999);
      expect(almost.onComplete).not.toHaveBeenCalled();
      expect(almost.timer.completed).toBe(false);
      expect(almost.onCancel).toHaveBeenCalledWith({ reason: 'release', heldMs: 2999 });
    });

    it.each([false, true])(
      '[AC-07] release stamps decide the class whether or not the timeout fired (due=%s): 2.9 s is a cancelled hold, 120 ms is a tap',
      (timeoutFired) => {
        const held = manual();
        held.timer.start(1, EPOCH);
        if (timeoutFired) held.fireNext();
        held.timer.cancel('release', EPOCH + 2900);
        expect(held.onComplete).not.toHaveBeenCalled();
        expect(held.timer.completed).toBe(false);
        expect(held.onCancel).toHaveBeenCalledWith({ reason: 'release', heldMs: 2900 });
        expect(held.pending()).toBe(0);

        const tap = manual();
        tap.timer.start(1, EPOCH);
        if (timeoutFired) tap.fireNext();
        tap.timer.cancel('release', EPOCH + 120);
        expect(tap.onComplete).not.toHaveBeenCalled();
        expect(tap.onCancel).toHaveBeenCalledWith({ reason: 'release', heldMs: 120 });
      },
    );

    it('[AC-04] a timer task that runs after a committed release (both the timeout and the follow-up) never completes a second time', () => {
      const { timer, onComplete, fireNext, everScheduled } = manual();
      timer.start(1, EPOCH);
      fireNext(); // the timeout ran, the follow-up has not
      timer.cancel('release', EPOCH + 3200);
      expect(onComplete).toHaveBeenCalledTimes(1);

      for (const task of everScheduled) task();
      expect(onComplete).toHaveBeenCalledTimes(1);
    });

    it('[AC-02] a release without usable stamps while the timeout is due is not trusted as a full hold: it cancels', () => {
      const { timer, onComplete, onCancel, fireNext } = manual();
      timer.start(1, EPOCH);
      fireNext();

      timer.cancel('release');

      expect(onComplete).not.toHaveBeenCalled();
      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(timer.completed).toBe(false);
    });

    it.each<HoldCancelReason>(['pointercancel', 'pointerleave', 'lostpointercapture', 'blur', 'multi-touch', 'moved', 'cancel'])(
      '[AC-03] %s while the timeout is due cancels instead of completing',
      (reason) => {
        const { timer, onComplete, onCancel, fireNext, pending } = manual();
        timer.start(1, EPOCH);
        fireNext();

        timer.cancel(reason, EPOCH + 3500); // a late stamp does not matter: only a release can confirm a full hold

        expect(onComplete).not.toHaveBeenCalled();
        expect(onCancel).toHaveBeenCalledTimes(1);
        expect(onCancel.mock.calls[0]?.[0].reason).toBe(reason);
        expect(timer.completed).toBe(false);
        expect(pending()).toBe(0);
      },
    );
  });
});

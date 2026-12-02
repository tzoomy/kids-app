// @vitest-environment jsdom
// DOM binder of the 3-second parent long-press (docs/specs/parent-longpress-gate.md): pointer events on a
// real button, the progress element, and trailing-click suppression. Fake timers drive the clock.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attachLongPress } from '../../src/ui/longPress';

type PointerInit = { pointerId?: number; isPrimary?: boolean; button?: number; clientX?: number; clientY?: number; timeStamp?: number };

/** Dispatches a pointer event; falls back to a MouseEvent carrying pointer fields if PointerEvent is missing. */
function firePointer(target: EventTarget, type: string, init: PointerInit = {}): void {
  const { pointerId = 1, isPrimary = true, button = 0, clientX = 100, clientY = 100 } = init;
  const base = { bubbles: true, cancelable: true, button, clientX, clientY };
  let event: Event;
  if (typeof PointerEvent !== 'undefined') {
    event = new PointerEvent(type, { ...base, pointerId, isPrimary, pointerType: 'touch' });
  } else {
    event = new MouseEvent(type, base);
    Object.defineProperty(event, 'pointerId', { value: pointerId });
    Object.defineProperty(event, 'isPrimary', { value: isPrimary });
    Object.defineProperty(event, 'pointerType', { value: 'touch' });
  }
  // Browsers stamp every input event with the time it was received, before any handler runs. Default to the fake wall clock
  // so a test that only advances timers sees consistent stamps; a stall test passes explicit ones.
  Object.defineProperty(event, 'timeStamp', { value: init.timeStamp ?? Date.now() });
  target.dispatchEvent(event);
}

/** Event stamps far from the fake wall clock: a classification that mixes the two clocks cannot pass by accident. */
const STAMP_EPOCH = 1_700_000_000_000;

function fireClick(button: HTMLElement): void {
  button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

function setup() {
  const button = document.createElement('button');
  button.dataset.testid = 'parent-gate-btn';
  document.body.appendChild(button);
  const onTap = vi.fn();
  const revoke = vi.fn();
  // Like main.ts: opening the parent settings returns the function that swaps them for the multiplication gate.
  const onLongPress = vi.fn(() => revoke);
  const detach = attachLongPress(button, { onTap, onLongPress });
  const progress = (): HTMLElement | null => button.querySelector('[data-testid="parent-gate-progress"]');
  return { button, onTap, onLongPress, revoke, detach, progress };
}

describe('attachLongPress (DOM binder)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it('[AC-01] shows a progress bar on the button only while held, and its value rises with the hold', () => {
    const { button, progress } = setup();
    expect(progress()).toBeNull();

    firePointer(button, 'pointerdown');
    const bar = progress();
    expect(bar).not.toBeNull();
    expect(bar!.getAttribute('role')).toBe('progressbar');
    expect(Number(bar!.getAttribute('aria-valuenow'))).toBe(0);

    vi.advanceTimersByTime(1500);
    const half = Number(progress()!.getAttribute('aria-valuenow'));
    expect(half).toBeGreaterThanOrEqual(40);
    expect(half).toBeLessThanOrEqual(60);

    vi.advanceTimersByTime(900);
    expect(Number(progress()!.getAttribute('aria-valuenow'))).toBeGreaterThan(half);

    firePointer(button, 'pointerup');
    expect(progress()).toBeNull();
  });

  it('[AC-04] a continuous 3 s hold calls onLongPress once (not at 2999 ms) and removes the progress bar', () => {
    const { button, onLongPress, onTap, progress } = setup();
    firePointer(button, 'pointerdown');

    vi.advanceTimersByTime(2999);
    expect(onLongPress).not.toHaveBeenCalled();
    expect(progress()).not.toBeNull();

    vi.advanceTimersByTime(1);
    expect(onLongPress).toHaveBeenCalledTimes(1);
    expect(progress()).toBeNull();

    vi.advanceTimersByTime(10_000);
    expect(onLongPress).toHaveBeenCalledTimes(1);
    expect(onTap).not.toHaveBeenCalled();
  });

  it.each(['pointerleave', 'pointercancel', 'lostpointercapture'])(
    '[AC-03] %s on the button cancels the hold: no long-press, progress removed, no click action',
    (type) => {
      const { button, onLongPress, onTap, progress } = setup();
      firePointer(button, 'pointerdown');
      vi.advanceTimersByTime(1000);

      firePointer(button, type);

      expect(progress()).toBeNull();
      // If the pointer comes back and is released on the button, the browser may still send a click right away
      // (inside the 300 ms suppression window): it must not open anything.
      fireClick(button);
      expect(onTap).not.toHaveBeenCalled();
      vi.advanceTimersByTime(10_000);
      expect(onLongPress).not.toHaveBeenCalled();
    },
  );

  it('[AC-03] window blur cancels the hold', () => {
    const { button, onLongPress, progress } = setup();
    firePointer(button, 'pointerdown');
    vi.advanceTimersByTime(1000);

    window.dispatchEvent(new Event('blur'));

    expect(progress()).toBeNull();
    vi.advanceTimersByTime(10_000);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('[AC-03] blur on the button cancels the hold', () => {
    const { button, onLongPress, progress } = setup();
    firePointer(button, 'pointerdown');
    vi.advanceTimersByTime(1000);

    button.dispatchEvent(new Event('blur')); // focus moves away; blur does not bubble

    expect(progress()).toBeNull();
    vi.advanceTimersByTime(10_000);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('[AC-03] after pointercancel with every pointer up, a keyboard or assistive click 400 ms later is a plain tap', () => {
    const { button, onTap, onLongPress } = setup();
    firePointer(button, 'pointerdown');
    vi.advanceTimersByTime(1000);
    firePointer(button, 'pointercancel');

    vi.advanceTimersByTime(400);
    fireClick(button);

    expect(onTap).toHaveBeenCalledTimes(1);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('[AC-03] the context menu is blocked on the button while a pointer is down', () => {
    const { button } = setup();
    firePointer(button, 'pointerdown');
    const event = new Event('contextmenu', { bubbles: true, cancelable: true });
    button.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('[AC-05] a second pointer going down cancels the hold and it never completes', () => {
    const { button, onLongPress, onTap, progress } = setup();
    firePointer(button, 'pointerdown', { pointerId: 1 });
    vi.advanceTimersByTime(1000);

    firePointer(button, 'pointerdown', { pointerId: 2, isPrimary: false });

    expect(progress()).toBeNull();
    vi.advanceTimersByTime(10_000);
    expect(onLongPress).not.toHaveBeenCalled();

    firePointer(button, 'pointerup', { pointerId: 2, isPrimary: false });
    firePointer(button, 'pointerup', { pointerId: 1 });
    fireClick(button);
    expect(onTap).not.toHaveBeenCalled(); // a two-finger grab is not a tap
  });

  it('[AC-05] the first finger staying down does not restart the hold; a fresh press after all pointers are up does', () => {
    const { button, onLongPress, progress } = setup();
    firePointer(button, 'pointerdown', { pointerId: 1 });
    firePointer(button, 'pointerdown', { pointerId: 2, isPrimary: false });
    firePointer(button, 'pointerup', { pointerId: 2, isPrimary: false });

    // Pointer 1 is still down: nothing restarts, even if a third pointer lands and lifts.
    firePointer(button, 'pointerdown', { pointerId: 3, isPrimary: false });
    firePointer(button, 'pointerup', { pointerId: 3, isPrimary: false });
    expect(progress()).toBeNull();
    vi.advanceTimersByTime(5000);
    expect(onLongPress).not.toHaveBeenCalled();

    firePointer(button, 'pointerup', { pointerId: 1 });
    vi.advanceTimersByTime(400); // let click suppression expire

    firePointer(button, 'pointerdown', { pointerId: 4 });
    expect(progress()).not.toBeNull();
    vi.advanceTimersByTime(3000);
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it('[AC-05] a second pointer going down OFF the button cancels the hold: it never completes and the trailing click is not a tap', () => {
    const { button, onLongPress, onTap, progress } = setup();
    firePointer(button, 'pointerdown', { pointerId: 1 });
    vi.advanceTimersByTime(1000);

    // A resting palm / second finger lands on the canvas, not on the button.
    firePointer(document.body, 'pointerdown', { pointerId: 2, isPrimary: false });

    expect(progress()).toBeNull();
    vi.advanceTimersByTime(10_000);
    expect(onLongPress).not.toHaveBeenCalled();

    firePointer(document.body, 'pointerup', { pointerId: 2, isPrimary: false });
    firePointer(button, 'pointerup', { pointerId: 1 });
    fireClick(button);
    expect(onTap).not.toHaveBeenCalled();
  });

  it('[AC-05] a pointer already down elsewhere (a resting palm) means a non-primary finger on the button never starts a hold', () => {
    const { button, onLongPress, progress } = setup();
    firePointer(document.body, 'pointerdown', { pointerId: 1 });
    firePointer(button, 'pointerdown', { pointerId: 2, isPrimary: false });

    expect(progress()).toBeNull();
    vi.advanceTimersByTime(10_000);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('[AC-05] a pointerdown with isPrimary false never starts a hold, even when it is the only pointer', () => {
    const { button, onLongPress, progress } = setup();
    firePointer(button, 'pointerdown', { pointerId: 1, isPrimary: false });

    expect(progress()).toBeNull();
    vi.advanceTimersByTime(10_000);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it.each(['pointerup', 'pointercancel'])(
    '[AC-05] hardening: an off-button %s whose bubble is stopped still untracks its pointer, so a later tap and a fresh 3 s hold both work',
    (endType) => {
      const { button, onTap, onLongPress, progress } = setup();

      // Some element between the target and window swallows the end event's bubble (stopPropagation).
      const swallowBubble = (e: Event): void => e.stopPropagation();
      document.body.addEventListener(endType, swallowBubble);
      try {
        // A touch lands off the button: the capture-phase window tracker records its pointerId in `down`.
        firePointer(document.body, 'pointerdown', { pointerId: 2 });
        // It lifts (or is cancelled) off the button, but the bubble stops at body and never reaches window.
        // Only a capture-phase window listener can still see this event and untrack pointer 2.
        firePointer(document.body, endType, { pointerId: 2 });
        vi.advanceTimersByTime(400); // let any click suppression expire

        // Touch pointer ids are never reused. If id 2 is stuck in `down`, every later press looks like multi-touch.
        firePointer(button, 'pointerdown', { pointerId: 3 });
        vi.advanceTimersByTime(100);
        firePointer(button, 'pointerup', { pointerId: 3 });
        fireClick(button);
        expect(onTap).toHaveBeenCalledTimes(1);
        expect(onLongPress).not.toHaveBeenCalled();
        vi.advanceTimersByTime(400); // let click suppression expire

        firePointer(button, 'pointerdown', { pointerId: 4 });
        expect(progress()).not.toBeNull();
        vi.advanceTimersByTime(3000);
        expect(onLongPress).toHaveBeenCalledTimes(1);
      } finally {
        document.body.removeEventListener(endType, swallowBubble);
      }
    },
  );

  it('[AC-05] two-finger press: the trailing click is not a tap even when finger 1 lifts more than 300 ms after finger 2', () => {
    const { button, onTap, onLongPress } = setup();
    firePointer(button, 'pointerdown', { pointerId: 1 });
    vi.advanceTimersByTime(1000);
    firePointer(button, 'pointerdown', { pointerId: 2, isPrimary: false }); // cancels the hold and suppresses the click
    firePointer(button, 'pointerup', { pointerId: 2, isPrimary: false });

    vi.advanceTimersByTime(400); // finger 1 is still down: the suppression must outlive this delay
    firePointer(button, 'pointerup', { pointerId: 1 });
    fireClick(button);

    expect(onTap).not.toHaveBeenCalled();
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('[AC-03] removing the button mid-hold (detach not called) cancels the hold: onLongPress never fires', () => {
    const { button, onLongPress } = setup();
    firePointer(button, 'pointerdown');
    vi.advanceTimersByTime(1000);

    button.remove(); // a re-render or screen change drops the button without calling detach()

    vi.advanceTimersByTime(10_000);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('[AC-06] after a completed hold the trailing click does not open the multiplication gate', () => {
    const { button, onTap, onLongPress } = setup();
    firePointer(button, 'pointerdown');
    vi.advanceTimersByTime(3000);
    expect(onLongPress).toHaveBeenCalledTimes(1);

    firePointer(button, 'pointerup'); // the finger lifts after the hold completed
    fireClick(button); // ...and the browser fires its click

    expect(onTap).not.toHaveBeenCalled();
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it('[AC-06] a completed hold does not break the next press: a fresh short tap still reaches onTap', () => {
    const { button, onTap } = setup();
    firePointer(button, 'pointerdown');
    vi.advanceTimersByTime(3000);
    firePointer(button, 'pointerup');
    fireClick(button);
    expect(onTap).not.toHaveBeenCalled();

    firePointer(button, 'pointerdown');
    vi.advanceTimersByTime(100);
    firePointer(button, 'pointerup');
    fireClick(button);
    expect(onTap).toHaveBeenCalledTimes(1);
  });

  it('[AC-07] a quick tap (under 500 ms) lets the click through to onTap and never starts a long-press', () => {
    const { button, onTap, onLongPress, progress } = setup();
    firePointer(button, 'pointerdown');
    vi.advanceTimersByTime(120);
    firePointer(button, 'pointerup');
    fireClick(button);

    expect(onTap).toHaveBeenCalledTimes(1);
    expect(onLongPress).not.toHaveBeenCalled();
    expect(progress()).toBeNull();
    vi.advanceTimersByTime(10_000);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('[AC-07] a main-thread stall between the handlers does not turn a short tap into a cancelled hold: the tap is classified from the events\' own timestamps', () => {
    const { button, onTap, onLongPress } = setup();
    // The browser received the press at S and the release at S+120 (a 120 ms tap), but the page was frozen, so the
    // handlers ran 800 ms apart by the wall clock (Date.now), which used to read as a >= 500 ms cancelled hold.
    // The stamps use an epoch far from the fake clock, so only a stamp-minus-stamp delta can classify this.
    firePointer(button, 'pointerdown', { timeStamp: STAMP_EPOCH });
    vi.advanceTimersByTime(800);
    firePointer(button, 'pointerup', { timeStamp: STAMP_EPOCH + 120 });
    fireClick(button);
    expect(onTap).toHaveBeenCalledTimes(1);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  /**
   * Holds back the hold's own 3000 ms timers (the timeout that marks it due, then the one that commits it) so a test can run them in
   * order and dispatch the queued pointerup between the two, or after both, exactly as a stalled page does. Fake timers cannot separate
   * two timers with the same deadline (`advanceTimersToNextTimer` runs all of them). Everything else keeps using the fake clock.
   * Each held timer has its own handle and `clearTimeout` drops it, like a real timer; `runStale` runs even the cleared ones.
   */
  function holdBackHoldTimers() {
    const held = new Map<object, () => void>();
    const everHeld: Array<() => void> = [];
    const fakeSetTimeout = globalThis.setTimeout;
    const fakeClearTimeout = globalThis.clearTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) => {
      if (ms === 3000) {
        const handle = {};
        held.set(handle, fn);
        everHeld.push(fn);
        return handle;
      }
      return fakeSetTimeout(fn, ms);
    }) as unknown as typeof setTimeout);
    vi.spyOn(globalThis, 'clearTimeout').mockImplementation(((handle: unknown) => {
      if (typeof handle === 'object' && handle !== null && held.has(handle)) held.delete(handle);
      else fakeClearTimeout(handle as Parameters<typeof clearTimeout>[0]);
    }) as typeof clearTimeout);
    return {
      /** Runs the oldest still-pending hold-timer task. */
      runNext: (): void => {
        const [handle, task] = [...held.entries()][0] ?? [];
        if (!handle || !task) throw new Error('no held hold-timer task');
        held.delete(handle);
        task();
      },
      pending: (): number => held.size,
      /** Runs every task that was ever held, cleared or not: a stale timer task must be harmless. */
      runStale: (): void => {
        for (const task of everHeld) task();
      },
    };
  }

  it('[AC-07] a hold timer task that runs BEFORE a queued, short release does not open the settings: the release (stamped 120 ms after the press) is a tap', () => {
    const { button, onTap, onLongPress } = setup();
    const hold = holdBackHoldTimers();
    // The page froze for >= 3 s right after the press: the timer tasks run first, the queued pointerup (really sent 120 ms after
    // the press) only afterwards. The first task marks the hold due; the commit is a later one.
    firePointer(button, 'pointerdown', { timeStamp: STAMP_EPOCH });
    hold.runNext();
    expect(onLongPress).not.toHaveBeenCalled();

    firePointer(button, 'pointerup', { timeStamp: STAMP_EPOCH + 120 });
    fireClick(button);
    expect(hold.pending()).toBe(0); // the release cleared the commit task
    hold.runStale(); // even a commit task that still ran after the release must not open anything
    vi.advanceTimersByTime(10_000);

    expect(onLongPress).not.toHaveBeenCalled();
    expect(onTap).toHaveBeenCalledTimes(1);
  });

  it('[AC-07] the complement: a genuine hold (release stamped >= 3 s after the press) released while the hold is due still completes exactly once', () => {
    const { button, onTap, onLongPress } = setup();
    const hold = holdBackHoldTimers();
    firePointer(button, 'pointerdown', { timeStamp: STAMP_EPOCH });
    hold.runNext();
    expect(onLongPress).not.toHaveBeenCalled();

    firePointer(button, 'pointerup', { timeStamp: STAMP_EPOCH + 3000 });
    fireClick(button);
    vi.advanceTimersByTime(10_000);

    expect(onLongPress).toHaveBeenCalledTimes(1);
    expect(onTap).not.toHaveBeenCalled(); // the trailing click of a completed hold is suppressed
  });

  it('[AC-07] a release stamped >= 3 s after the press, handled BEFORE the stalled hold timer ran, opens the settings once and swallows the click', () => {
    const { button, onTap, onLongPress } = setup();
    // The page stalled: by the wall clock only 800 ms passed and no hold timer task ran, but the browser stamped the release 3.1 s after the press.
    firePointer(button, 'pointerdown', { timeStamp: STAMP_EPOCH });
    vi.advanceTimersByTime(800);
    firePointer(button, 'pointerup', { timeStamp: STAMP_EPOCH + 3100 });
    expect(onLongPress).toHaveBeenCalledTimes(1);

    fireClick(button);
    expect(onTap).not.toHaveBeenCalled();

    vi.advanceTimersByTime(10_000); // the late timer tasks must not open it a second time
    expect(onLongPress).toHaveBeenCalledTimes(1);
    expect(onTap).not.toHaveBeenCalled();
  });

  describe('a late release after the hold committed (both timer tasks ran before the queued pointerup)', () => {
    /** Press at STAMP_EPOCH, then the due task and the commit task: onLongPress has run and the settings are open. */
    function committedHold() {
      const ctx = setup();
      const hold = holdBackHoldTimers();
      vi.advanceTimersByTime(5000); // non-zero, advancing wall clock before the press
      firePointer(ctx.button, 'pointerdown', { timeStamp: STAMP_EPOCH });
      hold.runNext(); // due
      expect(ctx.onLongPress).not.toHaveBeenCalled();
      hold.runNext(); // commit
      expect(ctx.onLongPress).toHaveBeenCalledTimes(1);
      return { ...ctx, hold };
    }

    it('[AC-07] a pointerup stamped 120 ms after the press revokes the long press, exactly once', () => {
      const { button, onLongPress, revoke } = committedHold();
      expect(revoke).not.toHaveBeenCalled();

      firePointer(button, 'pointerup', { timeStamp: STAMP_EPOCH + 120 });

      expect(onLongPress).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledTimes(1);

      firePointer(button, 'pointercancel', { timeStamp: STAMP_EPOCH + 130 }); // the watcher is gone after its first matching event
      firePointer(button, 'pointerup', { timeStamp: STAMP_EPOCH + 140 });
      vi.advanceTimersByTime(10_000);
      expect(revoke).toHaveBeenCalledTimes(1);
    });

    it.each([3000, 3100, 5000])('[AC-07] a pointerup stamped %i ms after the press is a real hold: the settings stay', (delta) => {
      const { button, revoke } = committedHold();

      firePointer(button, 'pointerup', { timeStamp: STAMP_EPOCH + delta });
      firePointer(button, 'pointerup', { timeStamp: STAMP_EPOCH + 100 }); // the watcher already ended on the first one
      vi.advanceTimersByTime(10_000);

      expect(revoke).not.toHaveBeenCalled();
    });

    it.each([
      ['a negative stamp delta', STAMP_EPOCH - 10],
      ['a NaN stamp', Number.NaN],
    ])('[AC-07] a pointerup with %s is unusable: it fails closed and revokes', (_name, stamp) => {
      const { button, revoke } = committedHold();

      firePointer(button, 'pointerup', { timeStamp: stamp });

      expect(revoke).toHaveBeenCalledTimes(1);
    });

    it('[AC-07] no pointerup within 300 ms means the finger is still down: the watcher expires and a much later short-stamped pointerup does not revoke', () => {
      const { button, revoke } = committedHold();

      vi.advanceTimersByTime(299);
      expect(revoke).not.toHaveBeenCalled();
      vi.advanceTimersByTime(2); // 301 ms after the commit

      firePointer(button, 'pointerup', { timeStamp: STAMP_EPOCH + 120 });
      vi.advanceTimersByTime(10_000);

      expect(revoke).not.toHaveBeenCalled();
    });

    it('[AC-07] a pointercancel stamped 120 ms after the press revokes; one stamped >= 3 s does not', () => {
      const short = committedHold();
      firePointer(short.button, 'pointercancel', { timeStamp: STAMP_EPOCH + 120 });
      expect(short.revoke).toHaveBeenCalledTimes(1);
      document.body.replaceChildren();

      const long = committedHold();
      firePointer(long.button, 'pointercancel', { timeStamp: STAMP_EPOCH + 3200 });
      expect(long.revoke).not.toHaveBeenCalled();
    });

    it('[AC-07] the watcher survives the button being removed (the settings screen replaces the chrome): a window-level short pointerup still revokes', () => {
      const { button, revoke } = committedHold();
      button.remove(); // what showParentSettings does to the chrome

      firePointer(document.body, 'pointerup', { timeStamp: STAMP_EPOCH + 120 });

      expect(revoke).toHaveBeenCalledTimes(1);
    });

    it('[AC-07] the watcher is keyed by pointerId: another pointer\'s short pointerup is ignored', () => {
      const { button, revoke } = committedHold();

      firePointer(document.body, 'pointerup', { pointerId: 2, timeStamp: STAMP_EPOCH + 120 });
      expect(revoke).not.toHaveBeenCalled();

      firePointer(button, 'pointerup', { pointerId: 1, timeStamp: STAMP_EPOCH + 130 });
      expect(revoke).toHaveBeenCalledTimes(1);
    });

    it('[AC-07] a different pointer\'s pointerdown inside the window does not end the watch: the original 120 ms pointerup still revokes once', () => {
      const { button, revoke } = committedHold();

      firePointer(document.body, 'pointerdown', { pointerId: 2, isPrimary: false, timeStamp: STAMP_EPOCH + 100 }); // palm / extra finger, queued ahead
      expect(revoke).not.toHaveBeenCalled();
      firePointer(button, 'pointerup', { pointerId: 1, timeStamp: STAMP_EPOCH + 120 });

      expect(revoke).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledWith('tap');
    });

    it('[AC-07] a second finger lands on the button, then the original short pointerup: revoke -> gate', () => {
      const { button, revoke } = committedHold();

      firePointer(button, 'pointerdown', { pointerId: 2, isPrimary: false, timeStamp: STAMP_EPOCH + 90 });
      firePointer(button, 'pointerup', { pointerId: 1, timeStamp: STAMP_EPOCH + 120 });

      expect(revoke).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledWith('tap');
    });

    it('[AC-07] a different pointer\'s pointerup and pointercancel neither revoke nor end the watch', () => {
      const { button, revoke } = committedHold();

      firePointer(document.body, 'pointerup', { pointerId: 2, timeStamp: STAMP_EPOCH + 110 });
      firePointer(document.body, 'pointercancel', { pointerId: 3, timeStamp: STAMP_EPOCH + 115 });
      expect(revoke).not.toHaveBeenCalled();

      firePointer(button, 'pointercancel', { pointerId: 1, timeStamp: STAMP_EPOCH + 120 });
      expect(revoke).toHaveBeenCalledTimes(1);
    });

    // A mouse is one pointerId for every button, so a same-id pointerdown queued ahead of the original short release (a right-click
    // chord, or a stall flushing the queue) is part of the original gesture: those +100 / +220 stamps are < 3 s after the OLD press.
    // It must not end the watch or drop the queued release.
    it('[AC-07] a same-id pointerdown on the button (mouse right button) does not end the watch: the original +220 pointerup revokes once with tap', () => {
      const { button, revoke } = committedHold();

      firePointer(button, 'pointerdown', { pointerId: 1, button: 2, timeStamp: STAMP_EPOCH + 100 });
      expect(revoke).not.toHaveBeenCalled();
      firePointer(button, 'pointerup', { pointerId: 1, timeStamp: STAMP_EPOCH + 220 });
      vi.advanceTimersByTime(10_000);

      expect(revoke).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledWith('tap');
    });

    it('[AC-07] a same-id pointerdown off the button (window level) does not end the watch either: the original +220 pointerup revokes once with tap', () => {
      const { revoke } = committedHold();

      firePointer(document.body, 'pointerdown', { pointerId: 1, timeStamp: STAMP_EPOCH + 100 });
      expect(revoke).not.toHaveBeenCalled();
      firePointer(document.body, 'pointerup', { pointerId: 1, timeStamp: STAMP_EPOCH + 220 });
      vi.advanceTimersByTime(10_000);

      expect(revoke).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledWith('tap');
    });

    it('[AC-07] a real new click of the same pointer inside the window is stamped >= 3 s after the old press: it does not revoke', () => {
      const { revoke } = committedHold();

      firePointer(document.body, 'pointerdown', { pointerId: 1, timeStamp: STAMP_EPOCH + 3150 });
      firePointer(document.body, 'pointerup', { pointerId: 1, timeStamp: STAMP_EPOCH + 3250 });
      vi.advanceTimersByTime(10_000);

      expect(revoke).not.toHaveBeenCalled();
    });

    it.each([
      [120, 'tap'],
      [499, 'tap'],
      [500, 'cancelled'],
      [1200, 'cancelled'],
      [2999, 'cancelled'],
    ])('[AC-07] a late release stamped %i ms after the press revokes with outcome %s', (delta, outcome) => {
      const { button, revoke } = committedHold();

      firePointer(button, 'pointerup', { timeStamp: STAMP_EPOCH + delta });

      expect(revoke).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledWith(outcome);
    });

    it.each([
      ['a negative stamp delta', STAMP_EPOCH - 10],
      ['a NaN stamp', Number.NaN],
    ])('[AC-07] an unusable delta (%s) revokes with outcome tap', (_name, stamp) => {
      const { button, revoke } = committedHold();
      firePointer(button, 'pointerup', { timeStamp: stamp });
      expect(revoke).toHaveBeenCalledWith('tap');
    });

    it('[AC-07] a start stamp of 0 (synthetic event, old WebView) is not a usable stamp: a committed press released at stamp 3500 revokes as a tap', () => {
      const ctx = setup();
      const hold = holdBackHoldTimers();
      firePointer(ctx.button, 'pointerdown', { timeStamp: 0 });
      hold.runNext();
      hold.runNext();
      expect(ctx.onLongPress).toHaveBeenCalledTimes(1);

      firePointer(ctx.button, 'pointerup', { timeStamp: 3500 });

      expect(ctx.revoke).toHaveBeenCalledTimes(1);
      expect(ctx.revoke).toHaveBeenCalledWith('tap');
    });

    it('[AC-07] a release stamped >= 3 s that committed the hold itself arms no watcher: nothing revokes afterwards', () => {
      const { button, onLongPress, revoke } = setup();
      firePointer(button, 'pointerdown', { timeStamp: STAMP_EPOCH });
      firePointer(button, 'pointerup', { timeStamp: STAMP_EPOCH + 3100 });
      expect(onLongPress).toHaveBeenCalledTimes(1);

      firePointer(document.body, 'pointercancel', { timeStamp: STAMP_EPOCH + 50 });
      firePointer(document.body, 'pointerup', { timeStamp: STAMP_EPOCH + 60 });

      expect(revoke).not.toHaveBeenCalled();
    });

    it('[AC-07] a long press whose onLongPress returns nothing (no revoke) just stays open, with no error', () => {
      const button = document.createElement('button');
      document.body.appendChild(button);
      const onLongPress = vi.fn();
      attachLongPress(button, { onTap: vi.fn(), onLongPress });
      const hold = holdBackHoldTimers();
      firePointer(button, 'pointerdown', { timeStamp: STAMP_EPOCH });
      hold.runNext();
      hold.runNext();
      expect(onLongPress).toHaveBeenCalledTimes(1);

      expect(() => firePointer(button, 'pointerup', { timeStamp: STAMP_EPOCH + 120 })).not.toThrow();
    });
  });

  it('[AC-07] a start stamp of 0 is missing, not a real time: a release stamped 3500 does NOT commit, it is a tap (click goes through)', () => {
    const { button, onTap, onLongPress } = setup();
    firePointer(button, 'pointerdown', { timeStamp: 0 });
    vi.advanceTimersByTime(800);
    firePointer(button, 'pointerup', { timeStamp: 3500 });
    fireClick(button);

    expect(onLongPress).not.toHaveBeenCalled();
    expect(onTap).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10_000);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('[AC-07] the same stalled release stamped 2.9 s after the press never opens the settings (a cancelled hold, click swallowed)', () => {
    const { button, onTap, onLongPress } = setup();
    firePointer(button, 'pointerdown', { timeStamp: STAMP_EPOCH });
    vi.advanceTimersByTime(800);
    firePointer(button, 'pointerup', { timeStamp: STAMP_EPOCH + 2900 });
    fireClick(button);
    vi.advanceTimersByTime(10_000);

    expect(onLongPress).not.toHaveBeenCalled();
    expect(onTap).not.toHaveBeenCalled();
  });

  it('[AC-07] the reverse: events stamped >= 500 ms apart are a cancelled hold even if the handlers ran back to back', () => {
    const { button, onTap } = setup();
    firePointer(button, 'pointerdown', { timeStamp: STAMP_EPOCH });
    firePointer(button, 'pointerup', { timeStamp: STAMP_EPOCH + 600 });
    fireClick(button);
    expect(onTap).not.toHaveBeenCalled();
  });

  it('[AC-07] the tap boundary: released at 499 ms is a tap, at 500 ms is a cancelled hold', () => {
    const tap = setup();
    firePointer(tap.button, 'pointerdown');
    vi.advanceTimersByTime(499);
    firePointer(tap.button, 'pointerup');
    fireClick(tap.button);
    expect(tap.onTap).toHaveBeenCalledTimes(1);
    document.body.replaceChildren();

    const hold = setup();
    firePointer(hold.button, 'pointerdown');
    vi.advanceTimersByTime(500);
    firePointer(hold.button, 'pointerup');
    fireClick(hold.button);
    expect(hold.onTap).not.toHaveBeenCalled();
    expect(hold.onLongPress).not.toHaveBeenCalled();
  });

  it('[AC-07] releasing between 500 ms and 3 s is a cancelled hold: the click opens nothing, and there is no lockout', () => {
    const { button, onTap, onLongPress } = setup();
    firePointer(button, 'pointerdown');
    vi.advanceTimersByTime(1500);
    firePointer(button, 'pointerup');
    fireClick(button);
    expect(onTap).not.toHaveBeenCalled();
    expect(onLongPress).not.toHaveBeenCalled();

    // Immediately afterwards a short tap works as normal.
    firePointer(button, 'pointerdown');
    vi.advanceTimersByTime(100);
    firePointer(button, 'pointerup');
    fireClick(button);
    expect(onTap).toHaveBeenCalledTimes(1);
  });

  it('[AC-07] a keyboard or assistive click with no pointer sequence is a plain tap', () => {
    const { button, onTap } = setup();
    fireClick(button);
    expect(onTap).toHaveBeenCalledTimes(1);
  });

  it('[AC-07] click suppression expires: a stray keyboard click 300 ms after a cancelled hold is not swallowed', () => {
    const { button, onTap } = setup();
    firePointer(button, 'pointerdown');
    vi.advanceTimersByTime(1500);
    firePointer(button, 'pointerup'); // no click follows (for example the pointer was released elsewhere)

    vi.advanceTimersByTime(400);
    fireClick(button);
    expect(onTap).toHaveBeenCalledTimes(1);
  });

  it('[AC-08] moving more than 12 px from the press point cancels the hold', () => {
    const { button, onLongPress, progress } = setup();
    firePointer(button, 'pointerdown', { clientX: 100, clientY: 100 });
    vi.advanceTimersByTime(1000);

    firePointer(button, 'pointermove', { clientX: 100, clientY: 114 });

    expect(progress()).toBeNull();
    vi.advanceTimersByTime(10_000);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('[AC-08] move tolerance boundary: exactly 12 px does not cancel the hold', () => {
    const { button, onLongPress, progress } = setup();
    firePointer(button, 'pointerdown', { clientX: 100, clientY: 100 });
    vi.advanceTimersByTime(1000);

    firePointer(button, 'pointermove', { clientX: 100, clientY: 112 });

    expect(progress()).not.toBeNull();
    vi.advanceTimersByTime(2000);
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it('[AC-08] move tolerance boundary: 13 px cancels the hold', () => {
    const { button, onLongPress, progress } = setup();
    firePointer(button, 'pointerdown', { clientX: 100, clientY: 100 });
    vi.advanceTimersByTime(1000);

    firePointer(button, 'pointermove', { clientX: 100, clientY: 113 });

    expect(progress()).toBeNull();
    vi.advanceTimersByTime(10_000);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('[AC-08] small finger jitter (within 12 px) does not cancel the hold', () => {
    const { button, onLongPress } = setup();
    firePointer(button, 'pointerdown', { clientX: 100, clientY: 100 });
    vi.advanceTimersByTime(1000);
    firePointer(button, 'pointermove', { clientX: 105, clientY: 96 });
    vi.advanceTimersByTime(1000);
    firePointer(button, 'pointermove', { clientX: 94, clientY: 104 });
    vi.advanceTimersByTime(1000);

    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it('[AC-08] a right or middle mouse button never starts a hold', () => {
    const { button, onLongPress, progress } = setup();
    firePointer(button, 'pointerdown', { button: 2 });
    expect(progress()).toBeNull();
    firePointer(button, 'pointerup', { button: 2 });
    firePointer(button, 'pointerdown', { button: 1 });
    expect(progress()).toBeNull();
    vi.advanceTimersByTime(10_000);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('[AC-08] detach() removes every listener and any progress bar', () => {
    const { button, onTap, onLongPress, detach, progress } = setup();
    firePointer(button, 'pointerdown');
    expect(progress()).not.toBeNull();

    detach();

    expect(progress()).toBeNull();
    vi.advanceTimersByTime(10_000);
    expect(onLongPress).not.toHaveBeenCalled();
    fireClick(button);
    expect(onTap).not.toHaveBeenCalled();
  });
});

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
  const onLongPress = vi.fn();
  const detach = attachLongPress(button, { onTap, onLongPress });
  const progress = (): HTMLElement | null => button.querySelector('[data-testid="parent-gate-progress"]');
  return { button, onTap, onLongPress, detach, progress };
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
   * order and dispatch the queued pointerup between the two, exactly as a stalled page does. Fake timers cannot separate two timers
   * with the same deadline (`advanceTimersToNextTimer` runs all of them). Everything else keeps using the fake clock.
   */
  function holdBackHoldTimers() {
    const heldTasks: Array<() => void> = [];
    const fakeSetTimeout = globalThis.setTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) => {
      if (ms === 3000) {
        heldTasks.push(fn);
        return 0;
      }
      return fakeSetTimeout(fn, ms);
    }) as typeof setTimeout);
    return {
      /** Runs the next held hold-timer task. */
      runNext: (): void => {
        const task = heldTasks.shift();
        if (!task) throw new Error('no held hold-timer task');
        task();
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

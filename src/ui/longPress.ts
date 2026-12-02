// 3-second long-press for the parent-area button (docs/specs/parent-longpress-gate.md).
// `createHoldTimer` is DOM-free (a hold state machine); `attachLongPress` binds it to a real button.
import heStrings from '../content/i18n/he.json';

export const HOLD_DURATION_MS = 3000;
export const TAP_MAX_MS = 500;
export const MOVE_TOLERANCE_PX = 12;
/** How long the click that trails a cancelled or completed hold stays suppressed after the pointer is released. */
const CLICK_SUPPRESS_MS = 300;
/**
 * After a committed long press, how long a release of that pointer is still judged by its stamps. A release stamped under
 * `durationMs` after the press means the commit was a stall artefact (the pointerup was still queued): the long press is revoked.
 */
export const LATE_RELEASE_WINDOW_MS = 300;
const DEFAULT_TICK_MS = 50;

/**
 * A usable event start stamp. `0` (synthetic events, some old WebViews) and anything non-finite mean "no stamp": the delta to a
 * release is then unusable and the release fails closed (a tap), never a completion.
 */
function usableStartStamp(stamp: number | undefined): number | undefined {
  return stamp !== undefined && Number.isFinite(stamp) && stamp > 0 ? stamp : undefined;
}

export type HoldCancelReason =
  | 'release'
  | 'pointercancel'
  | 'pointerleave'
  | 'lostpointercapture'
  | 'blur'
  | 'multi-touch'
  | 'moved'
  | 'cancel';

export interface HoldSchedule {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
  setInterval: (fn: () => void, ms: number) => unknown;
  clearInterval: (handle: unknown) => void;
}

export interface HoldTimerOptions {
  durationMs?: number;
  /** Progress resolution. */
  tickMs?: number;
  /** 0..1; called with 0 on start, 1 only when the hold commits, 0 on cancel. */
  onProgress?: (fraction: number) => void;
  /**
   * Fires once, from a second timer task created right after the one at `durationMs` (best-effort ordering only: it does not guarantee
   * that a release still queued in the browser is handled first; `attachLongPress` rolls such a case back). A release stamped
   * >= `durationMs` after the press commits at once, even before either timer ran.
   */
  onComplete: () => void;
  onCancel?: (info: { reason: HoldCancelReason; heldMs: number }) => void;
  now?: () => number;
  schedule?: HoldSchedule;
}

export interface HoldTimer {
  /**
   * Returns false when it cancels instead (a second pointer while holding). `eventStamp` is the press event's own
   * `timeStamp`; with a matching stamp on `cancel`, `heldMs` is measured between the two events and not between
   * the moments their handlers ran (a main-thread stall in between would otherwise inflate it).
   */
  start(pointerId: number, eventStamp?: number): boolean;
  cancel(reason?: HoldCancelReason, eventStamp?: number): void;
  readonly isHolding: boolean;
  /** True after a completion, reset by the next `start()`. */
  readonly completed: boolean;
}

// Resolve the globals at call time so fake timers installed after import still apply.
const globalSchedule: HoldSchedule = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
  setInterval: (fn, ms) => globalThis.setInterval(fn, ms),
  clearInterval: (handle) => globalThis.clearInterval(handle as ReturnType<typeof setInterval>),
};

export function createHoldTimer(options: HoldTimerOptions): HoldTimer {
  const durationMs = options.durationMs ?? HOLD_DURATION_MS;
  const tickMs = options.tickMs ?? DEFAULT_TICK_MS;
  const now = options.now ?? (() => Date.now());
  const schedule = options.schedule ?? globalSchedule;

  let holding = false;
  let completed = false;
  let pointerId: number | null = null;
  let startedAt = 0;
  let startStamp: number | undefined;
  let timeoutHandle: unknown = null;
  let commitHandle: unknown = null;
  let intervalHandle: unknown = null;

  const clearHandles = (): void => {
    if (timeoutHandle !== null) schedule.clearTimeout(timeoutHandle);
    if (commitHandle !== null) schedule.clearTimeout(commitHandle);
    if (intervalHandle !== null) schedule.clearInterval(intervalHandle);
    timeoutHandle = null;
    commitHandle = null;
    intervalHandle = null;
  };

  const fraction = (): number => Math.min(1, Math.max(0, (now() - startedAt) / durationMs));

  const commit = (): void => {
    if (!holding) return; // a stale timer task after a cancel or an earlier commit
    clearHandles();
    holding = false;
    pointerId = null;
    completed = true;
    options.onProgress?.(1);
    options.onComplete();
  };

  // Progress stays on the wall clock, but a `release` is judged only by its own event stamps (never by `now()`: after a stall the
  // wall-clock gap is always large), whether or not the timers already ran: stamps >= `durationMs` apart always commit the long
  // press, once (`commit` clears both timers). Below that the stamps classify it: a press under `tapMaxMs` is a plain tap,
  // anything longer a cancelled hold. A release with an unusable delta (missing, NaN, negative) fails closed as a tap (heldMs 0),
  // never a completion. Only a release can confirm a full hold; every other cancel reason just cancels.
  const cancel = (reason: HoldCancelReason = 'cancel', eventStamp?: number): void => {
    if (!holding) return;
    const byEvents = eventStamp !== undefined && startStamp !== undefined ? eventStamp - startStamp : NaN;
    const usable = Number.isFinite(byEvents) && byEvents >= 0;
    if (reason === 'release' && usable && byEvents >= durationMs) return commit();
    const heldMs = usable ? byEvents : reason === 'release' ? 0 : now() - startedAt;
    clearHandles();
    holding = false;
    pointerId = null;
    options.onProgress?.(0);
    options.onCancel?.({ reason, heldMs });
  };

  return {
    start(id: number, eventStamp?: number): boolean {
      if (holding) {
        if (id === pointerId) return true;
        cancel('multi-touch');
        return false;
      }
      holding = true;
      completed = false;
      pointerId = id;
      startedAt = now();
      startStamp = usableStartStamp(eventStamp);
      options.onProgress?.(0);
      intervalHandle = schedule.setInterval(() => {
        if (holding) options.onProgress?.(fraction());
      }, tickMs);
      // The hold is "due" here, but nothing commits from this task.
      timeoutHandle = schedule.setTimeout(() => {
        timeoutHandle = null;
      }, durationMs);
      // Same deadline, created second: a separate, later timer task that commits. Only a best-effort ordering (see `onComplete`):
      // the real guard against a release still queued behind a stall is the rollback in `attachLongPress`.
      commitHandle = schedule.setTimeout(commit, durationMs);
      return true;
    },
    cancel,
    get isHolding() {
      return holding;
    },
    get completed() {
      return completed;
    },
  };
}

/**
 * What a late release says about a press that had already committed: `tap` (stamped under `tapMaxMs`, or no usable delta) must show
 * what a tap shows; `cancelled` (`tapMaxMs` <= delta < `durationMs`) is a cancelled hold, which opens nothing: the long press is undone.
 */
export type LongPressOutcome = 'tap' | 'cancelled';
export type LongPressRevoke = (outcome: LongPressOutcome) => void;

export interface LongPressOptions {
  /** A short tap, or a keyboard / assistive click: opens the multiplication gate. */
  onTap: () => void;
  /**
   * A continuous hold of `durationMs`. May return a revoke function: if the release of that same press turns out to be stamped under
   * `durationMs` after it (its pointerup was still queued behind a stall), `revoke(outcome)` is called once, within
   * `LATE_RELEASE_WINDOW_MS` of the commit, and must undo the long press: a `tap` outcome shows what a tap shows, `cancelled` just leaves.
   */
  onLongPress: () => void | LongPressRevoke;
  durationMs?: number;
  tapMaxMs?: number;
  moveTolerancePx?: number;
}

/** Binds the long-press to a button. It owns the button's `click` listener. Returns a detach function. */
export function attachLongPress(button: HTMLElement, options: LongPressOptions): () => void {
  const tapMaxMs = options.tapMaxMs ?? TAP_MAX_MS;
  const durationMs = options.durationMs ?? HOLD_DURATION_MS;
  const tolerance = options.moveTolerancePx ?? MOVE_TOLERANCE_PX;

  const down = new Set<number>();
  let holdPointerId: number | null = null;
  let startX = 0;
  let startY = 0;
  let suppressClick = false;
  let suppressTimer: ReturnType<typeof setTimeout> | null = null;
  let progressEl: HTMLElement | null = null;
  let fillEl: HTMLElement | null = null;
  let detached = false;
  let pressStamp: number | undefined;
  // Watches for the late release of a committed press. It owns its own window listeners and is deliberately NOT tied to `detach`:
  // the settings screen replaces the chrome (clearChrome / renderParentSettings only swap DOM, `releaseLongPress` is not called there),
  // so `detach` only runs later, when a window pointerup / pointerdown / blur sees `!button.isConnected`. Do not clean the watch up from
  // `detach`: it must outlive the button for its own 300 ms window.
  let stopLateWatch: (() => void) | null = null;

  const removeProgress = (): void => {
    progressEl?.remove();
    progressEl = null;
    fillEl = null;
  };

  const showProgress = (fraction: number): void => {
    if (!progressEl) {
      progressEl = document.createElement('div');
      progressEl.className = 'shell-hold-progress';
      progressEl.dataset.testid = 'parent-gate-progress';
      progressEl.setAttribute('role', 'progressbar');
      progressEl.setAttribute('aria-label', heStrings.parentArea);
      progressEl.setAttribute('aria-valuemin', '0');
      progressEl.setAttribute('aria-valuemax', '100');
      fillEl = document.createElement('div');
      progressEl.appendChild(fillEl);
      button.appendChild(progressEl);
    }
    const percent = Math.round(fraction * 100);
    progressEl.setAttribute('aria-valuenow', String(percent));
    if (fillEl) fillEl.style.width = `${percent}%`;
  };

  const clearSuppressTimer = (): void => {
    if (suppressTimer !== null) clearTimeout(suppressTimer);
    suppressTimer = null;
  };

  const suppress = (): void => {
    suppressClick = true;
    clearSuppressTimer(); // the expiry starts when the pointer is released
  };

  const armSuppressExpiry = (): void => {
    if (!suppressClick) return;
    clearSuppressTimer();
    suppressTimer = setTimeout(() => {
      suppressClick = false;
      suppressTimer = null;
    }, CLICK_SUPPRESS_MS);
  };

  const clearSuppress = (): void => {
    suppressClick = false;
    clearSuppressTimer();
  };

  // The watch ends ONLY on (a) a pointerup / pointercancel of the original pointerId, (b) a pointerdown that reuses that id (a mouse is
  // always pointer 1: the id no longer names the old press, so it ends WITHOUT a revoke), or (c) the expiry. A different pointer's
  // events (palm, extra finger) never end it: its pointerdown may well be queued ahead of the original short release.
  const watchLateRelease = (pointerId: number, startStamp: number | undefined, revoke: LongPressRevoke): void => {
    stopLateWatch?.();
    const onEnd = (e: PointerEvent): void => {
      if (e.pointerId !== pointerId) return;
      stopLateWatch?.();
      const delta = startStamp !== undefined ? e.timeStamp - startStamp : NaN;
      if (!Number.isFinite(delta) || delta < 0) return revoke('tap'); // unusable: fail closed to the gate
      if (delta >= durationMs) return; // a real hold: the settings stay
      revoke(delta < tapMaxMs ? 'tap' : 'cancelled');
    };
    const onSameIdPress = (e: PointerEvent): void => {
      if (e.pointerId === pointerId) stopLateWatch?.();
    };
    const expiry = setTimeout(() => stopLateWatch?.(), LATE_RELEASE_WINDOW_MS);
    window.addEventListener('pointerup', onEnd, true);
    window.addEventListener('pointercancel', onEnd, true);
    window.addEventListener('pointerdown', onSameIdPress, true);
    stopLateWatch = () => {
      clearTimeout(expiry);
      window.removeEventListener('pointerup', onEnd, true);
      window.removeEventListener('pointercancel', onEnd, true);
      window.removeEventListener('pointerdown', onSameIdPress, true);
      stopLateWatch = null;
    };
  };

  const timer = createHoldTimer({
    durationMs: options.durationMs,
    onProgress: (fraction) => {
      // The button was removed mid-hold (re-render, screen change): stop. `detach` is idempotent, so the
      // `onProgress(0)` it triggers through `timer.cancel` returns here without looping.
      if (!button.isConnected) return detach();
      if (fraction > 0 || timer.isHolding) showProgress(fraction);
    },
    onComplete: () => {
      if (!button.isConnected) return detach(); // never open the parent settings from a button that is gone
      removeProgress();
      suppress(); // the click that follows the release must not open the multiplication gate
      const pointerId = holdPointerId;
      const revoke = options.onLongPress();
      if (typeof revoke === 'function' && pointerId !== null) watchLateRelease(pointerId, pressStamp, revoke);
    },
    onCancel: ({ reason, heldMs }) => {
      removeProgress();
      holdPointerId = null;
      // A quick release is a tap: let its click through. Every other cancel swallows the trailing click.
      if (!(reason === 'release' && heldMs < tapMaxMs)) suppress();
    },
  });

  const onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    clearSuppress();
    if (down.has(e.pointerId)) {
      // Stale entry (its pointerup went elsewhere): this is a fresh press of the same pointer.
      timer.cancel('cancel');
      down.delete(e.pointerId);
    }
    if (down.size > 0 || !e.isPrimary) {
      // Another pointer is already down (on or off the button), or this is not a primary pointer: never start,
      // and cancel the hold in progress.
      down.add(e.pointerId);
      timer.cancel('multi-touch');
      suppress();
      return;
    }
    down.add(e.pointerId);
    holdPointerId = e.pointerId;
    pressStamp = usableStartStamp(e.timeStamp);
    startX = e.clientX;
    startY = e.clientY;
    timer.start(e.pointerId, e.timeStamp);
  };

  const onPointerMove = (e: PointerEvent): void => {
    if (!timer.isHolding || e.pointerId !== holdPointerId) return;
    if (Math.hypot(e.clientX - startX, e.clientY - startY) > tolerance) timer.cancel('moved');
  };

  // Touch pointers are implicitly captured by the element they start on, so a second finger or a resting palm
  // that lands elsewhere never reaches the button's own listeners. Watch the whole window in the capture phase.
  const onWindowPointerDownCapture = (e: PointerEvent): void => {
    if (!button.isConnected) return detach();
    // A pointerdown on the button itself is owned by the button handler (it runs after this one).
    if (e.target instanceof Node && button.contains(e.target)) return;
    // Extra mouse buttons (right click) are not a second finger: do not track them, but they still end a hold.
    if (e.button === 0) down.add(e.pointerId);
    timer.cancel('multi-touch'); // no-op unless holding; a cancel also suppresses the trailing click
  };

  const onPointerUp = (e: PointerEvent): void => {
    if (!down.delete(e.pointerId)) return;
    if (e.pointerId === holdPointerId) {
      timer.cancel('release', e.timeStamp); // the tap is classified from the events' own stamps, not the handlers' wall-clock times
      holdPointerId = null;
      stopLateWatch?.(); // this release itself committed the press (stamped >= durationMs): nothing is left to watch
    }
    // Another finger is still down: the click (if any) comes only after the last one lifts.
    if (down.size === 0) armSuppressExpiry();
  };

  const cancelWith = (reason: HoldCancelReason) => (): void => {
    timer.cancel(reason);
  };

  const onPointerCancel = (e: PointerEvent): void => {
    timer.cancel('pointercancel');
    if (e.pointerId === holdPointerId) holdPointerId = null;
    // A cancelled pointer sends no click. Once every pointer is up, a later keyboard or assistive click is a tap.
    if (down.delete(e.pointerId) && down.size === 0) armSuppressExpiry();
  };

  const onContextMenu = (e: Event): void => {
    if (down.size > 0 || timer.isHolding) e.preventDefault();
  };

  const onClick = (e: Event): void => {
    if (suppressClick) {
      clearSuppress();
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    options.onTap();
  };

  // The release may land outside the button (mouse) or the window may lose focus: clean up from the window.
  const onWindowPointerEnd = (e: PointerEvent): void => {
    if (!button.isConnected) return detach();
    // Now that this runs in the capture phase it fires BEFORE the button's own pointerup / pointercancel handler.
    // Leave events on the button to that handler: it needs to find the pointer still in `down` to end the hold.
    if (e.target instanceof Node && button.contains(e.target)) return;
    if (down.delete(e.pointerId) && down.size === 0) armSuppressExpiry();
  };

  const onWindowBlur = (): void => {
    if (!button.isConnected) return detach();
    timer.cancel('blur');
    down.clear();
    armSuppressExpiry();
  };

  const onButtonBlur = (): void => {
    timer.cancel('blur');
  };

  const onPointerLeave = cancelWith('pointerleave');
  const onLostCapture = cancelWith('lostpointercapture');

  button.classList.add('shell-holdable');
  button.addEventListener('pointerdown', onPointerDown);
  button.addEventListener('pointermove', onPointerMove);
  button.addEventListener('pointerup', onPointerUp);
  button.addEventListener('pointercancel', onPointerCancel);
  button.addEventListener('pointerleave', onPointerLeave);
  button.addEventListener('lostpointercapture', onLostCapture);
  button.addEventListener('blur', onButtonBlur);
  button.addEventListener('contextmenu', onContextMenu);
  button.addEventListener('click', onClick);
  window.addEventListener('pointerdown', onWindowPointerDownCapture, true);
  // Capture phase, like pointerdown: if any element calls stopPropagation() on a pointerup / pointercancel, a
  // bubble-phase window listener never sees it and the pointerId would stay stuck in `down` (touch ids are not reused).
  window.addEventListener('pointerup', onWindowPointerEnd, true);
  window.addEventListener('pointercancel', onWindowPointerEnd, true);
  window.addEventListener('blur', onWindowBlur);

  function detach(): void {
    if (detached) return;
    detached = true;
    timer.cancel('cancel');
    clearSuppress();
    removeProgress();
    button.removeEventListener('pointerdown', onPointerDown);
    button.removeEventListener('pointermove', onPointerMove);
    button.removeEventListener('pointerup', onPointerUp);
    button.removeEventListener('pointercancel', onPointerCancel);
    button.removeEventListener('pointerleave', onPointerLeave);
    button.removeEventListener('lostpointercapture', onLostCapture);
    button.removeEventListener('blur', onButtonBlur);
    button.removeEventListener('contextmenu', onContextMenu);
    button.removeEventListener('click', onClick);
    window.removeEventListener('pointerdown', onWindowPointerDownCapture, true);
    window.removeEventListener('pointerup', onWindowPointerEnd, true);
    window.removeEventListener('pointercancel', onWindowPointerEnd, true);
    window.removeEventListener('blur', onWindowBlur);
    button.classList.remove('shell-holdable');
  }

  return detach;
}

export interface DirectSettingsRevokeOptions {
  /** Leaves the parent area, restoring the screen the press started on. */
  onDone: () => void;
  /** Shows the multiplication gate; its cancel (and the settings it opens) must use the `onDone` it is given. */
  showGate: (onDone: () => void) => void;
}

/**
 * The revoke of a long press that opened the parent settings directly (main.ts `openParentSettingsDirect`), kept DOM-free so it is
 * unit-testable. `done` is the `onDone` to hand to the settings and the gate: it records that the parent area was left. The revoke is
 * one-shot and a no-op once `done` ran (a second finger hit Exit / Save before the original short release arrived). In-settings
 * re-renders (reset balance, +5 minutes, credits back) pass `done` along without calling it, so they keep the revoke live.
 * `tap` swaps the settings for the gate; `cancelled` (a hold released under `durationMs`) closes the parent area like a cancelled hold.
 */
export function createDirectSettingsRevoke(options: DirectSettingsRevokeOptions): { done: () => void; revoke: LongPressRevoke } {
  let left = false;
  let revoked = false;
  const done = (): void => {
    left = true;
    options.onDone();
  };
  const revoke: LongPressRevoke = (outcome) => {
    if (left || revoked) return;
    revoked = true;
    if (outcome === 'tap') options.showGate(done);
    else done();
  };
  return { done, revoke };
}

// Screens that rebuild their chrome (resize, profile switch) drop the parent button without keeping the
// `detach` that `attachLongPress` returns. Track it per render root so the next render can release it.
const detachByRoot = new WeakMap<HTMLElement, () => void>();

/** Detaches the long-press bound by the previous render into `root`, if any. Call before clearing `root`. */
export function releaseLongPress(root: HTMLElement): void {
  const previous = detachByRoot.get(root);
  detachByRoot.delete(root);
  previous?.();
}

/** `attachLongPress` for a button rendered into `root`; the next `releaseLongPress(root)` detaches it. */
export function attachLongPressInRoot(root: HTMLElement, button: HTMLElement, options: LongPressOptions): void {
  releaseLongPress(root);
  detachByRoot.set(root, attachLongPress(button, options));
}

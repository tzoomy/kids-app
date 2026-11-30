// The preload's "start the next scene" gate: it starts the next scene at most once (the loader finished, or the hard timeout fired),
// and a gate that was cancelled (the scene was stopped by a level launch) never starts anything, not even from its safety timer.
// Pure TS. Spec: docs/specs/workshop-features.md (AC-16).
export type PreloadGateState = 'idle' | 'armed' | 'started' | 'cancelled';

export interface PreloadGate {
  /** Read by the e2e hook: `cancelled` once the scene was stopped by a launch. */
  readonly state: PreloadGateState;
  /** Starts the next scene unless it already started or the gate was cancelled; clears the safety timer. */
  go(): void;
  /** Arms the hard timeout that calls `go()`. */
  arm(ms: number): void;
  /** The scene was stopped: nothing may start from here on. */
  cancel(): void;
}

export function createPreloadGate(start: () => void): PreloadGate {
  let done = false;
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clear = (): void => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  const gate: PreloadGate = {
    get state() {
      return cancelled ? 'cancelled' : done ? 'started' : timer !== undefined ? 'armed' : 'idle';
    },
    go() {
      if (done) return;
      done = true;
      clear();
      start();
    },
    arm(ms) {
      clear();
      if (!done) timer = setTimeout(() => gate.go(), ms);
    },
    cancel() {
      // After the gate started the next scene (whose start() shuts this scene down) there is nothing left to cancel.
      if (!done) cancelled = true;
      done = true;
      clear();
    },
  };
  return gate;
}

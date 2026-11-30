// The Build scene's ready hook (`window.__GAME_READY__`). Pure TS, no Phaser. Spec: docs/specs/workshop-free-placement.md (AC-16).

/** The slice of Phaser's EventEmitter used here; `off(event, fn)` also removes a `once` listener registered for `fn`. */
export interface ReadyEvents {
  once(event: string, fn: () => void): unknown;
  off(event: string, fn: () => void): unknown;
}

/** `create()` starts not ready: a stale `true` left by the previous scene must not read as "this scene is tappable". */
export function resetReadyFlag(target: { __GAME_READY__?: boolean }): void {
  target.__GAME_READY__ = false;
}

/**
 * Calls `onReady` on the first `update` event, and removes that listener when the scene shuts down or is destroyed first, so it
 * can never flag a dead scene ready. Every listener is removed once any of the three events has fired.
 */
export function armReadyFlag(events: ReadyEvents, names: { update: string; shutdown: string; destroy: string }, onReady: () => void): void {
  const cleanup = (): void => {
    events.off(names.update, fire);
    events.off(names.shutdown, cleanup);
    events.off(names.destroy, cleanup);
  };
  const fire = (): void => {
    cleanup();
    onReady();
  };
  events.once(names.update, fire);
  events.once(names.shutdown, cleanup);
  events.once(names.destroy, cleanup);
}

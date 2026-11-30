// Free placement AC-16: the Build scene's ready hook. The "next update" listener is removed when the scene shuts down or is
// destroyed first (so it can never flag a dead scene ready), and `__GAME_READY__` starts false on every create().
import { describe, expect, it } from 'vitest';
import { armReadyFlag, resetReadyFlag, type ReadyEvents } from '../../src/games/mysteryEgg/readyFlag';

/** A minimal event emitter with Phaser's `once` / `off` / `emit` semantics (`off(event, fn)` also removes a `once` listener of `fn`). */
function fakeEvents(): ReadyEvents & { emit(e: string): void; count(e: string): number } {
  const map = new Map<string, Array<{ fn: () => void; once: boolean }>>();
  const list = (e: string) => map.get(e) ?? map.set(e, []).get(e)!;
  return {
    once(e, fn) { list(e).push({ fn, once: true }); },
    off(e, fn) { map.set(e, list(e).filter((l) => l.fn !== fn)); },
    emit(e) { for (const l of [...list(e)]) { if (l.once) this.off(e, l.fn); l.fn(); } },
    count: (e) => list(e).length,
  };
}
const NAMES = { update: 'update', shutdown: 'shutdown', destroy: 'destroy' };

describe('Build scene ready flag', () => {
  it('[AC-16] the flag is raised on the first update after arming, once', () => {
    const events = fakeEvents();
    let raised = 0;
    armReadyFlag(events, NAMES, () => raised++);
    expect(raised).toBe(0);
    events.emit('update');
    events.emit('update');
    expect(raised).toBe(1);
    expect(events.count('shutdown') + events.count('destroy') + events.count('update')).toBe(0); // nothing left behind
  });

  it('[AC-16] a SHUTDOWN before the first update removes the listener: a later update never raises the flag', () => {
    const events = fakeEvents();
    let raised = 0;
    armReadyFlag(events, NAMES, () => raised++);
    events.emit('shutdown');
    expect(events.count('update')).toBe(0);
    events.emit('update');
    expect(raised).toBe(0);
  });

  it('[AC-16] a DESTROY before the first update removes the listener too', () => {
    const events = fakeEvents();
    let raised = 0;
    armReadyFlag(events, NAMES, () => raised++);
    events.emit('destroy');
    expect(events.count('update')).toBe(0);
    events.emit('update');
    expect(raised).toBe(0);
  });

  it('[AC-16] create() resets the global flag to false (a stale true from the previous scene never reads as ready)', () => {
    const target: { __GAME_READY__?: boolean } = { __GAME_READY__: true };
    resetReadyFlag(target);
    expect(target.__GAME_READY__).toBe(false);
  });
});

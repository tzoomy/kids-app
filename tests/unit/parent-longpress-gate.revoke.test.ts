// Pure helper behind main.ts's openParentSettingsDirect (docs/specs/parent-longpress-gate.md): the revoke of a committed long press.
import { describe, expect, it, vi } from 'vitest';
import { createDirectSettingsRevoke } from '../../src/ui/longPress';

function setup() {
  const onDone = vi.fn();
  const gateCancels: Array<() => void> = [];
  const showGate = vi.fn((done: () => void) => {
    gateCancels.push(done);
  });
  const { done, revoke } = createDirectSettingsRevoke({ onDone, showGate });
  return { onDone, showGate, gateCancels, done, revoke };
}

describe('createDirectSettingsRevoke', () => {
  it('[AC-07] revoke("tap") before the settings were left shows the gate, wired with the wrapped done', () => {
    const { revoke, showGate, onDone, done } = setup();
    revoke('tap');
    expect(showGate).toHaveBeenCalledTimes(1);
    expect(showGate).toHaveBeenCalledWith(done);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('[AC-07] revoke("cancelled") closes the settings: the wrapped done runs once, the gate never shows', () => {
    const { revoke, showGate, onDone } = setup();
    revoke('cancelled');
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(showGate).not.toHaveBeenCalled();
  });

  it('[AC-07] after done ran (Exit / Save from a second finger) the revoke is a no-op for both outcomes', () => {
    for (const outcome of ['tap', 'cancelled'] as const) {
      const { revoke, showGate, onDone, done } = setup();
      done();
      expect(onDone).toHaveBeenCalledTimes(1);
      revoke(outcome);
      expect(showGate).not.toHaveBeenCalled();
      expect(onDone).toHaveBeenCalledTimes(1);
    }
  });

  it('[AC-07] a gate shown by the revoke, then its cancel: onDone runs once', () => {
    const { revoke, gateCancels, onDone } = setup();
    revoke('tap');
    gateCancels[0]();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('[AC-07] the revoke is one-shot: a second call does nothing', () => {
    const tap = setup();
    tap.revoke('tap');
    tap.revoke('tap');
    tap.revoke('cancelled');
    expect(tap.showGate).toHaveBeenCalledTimes(1);
    expect(tap.onDone).not.toHaveBeenCalled();

    const cancelled = setup();
    cancelled.revoke('cancelled');
    cancelled.revoke('cancelled');
    cancelled.revoke('tap');
    expect(cancelled.onDone).toHaveBeenCalledTimes(1);
    expect(cancelled.showGate).not.toHaveBeenCalled();
  });

  it('[AC-07] the wrapped done passes through to onDone each time it is called (in-settings re-renders reuse the same function without leaving)', () => {
    const { done, onDone, revoke, showGate } = setup();
    // Re-renders inside settings only pass `done` along; they do not call it. The revoke stays live until done really runs.
    revoke('tap');
    expect(showGate).toHaveBeenCalledTimes(1);
    done();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('[AC-07] an in-settings re-render that only closes over done (never calls it) leaves a later revoke live: the gate shows once', () => {
    const { done, onDone, revoke, showGate } = setup();
    // Like main.ts reset balance / reset progress / +5 minutes / credits: re-render the settings with the same done passed through.
    const rerenders: Array<() => void> = [];
    const rerenderSettings = (onExit: () => void): void => {
      rerenders.push(onExit);
    };
    rerenderSettings(done);
    rerenderSettings(done);

    revoke('tap');

    expect(showGate).toHaveBeenCalledTimes(1);
    expect(showGate).toHaveBeenCalledWith(done);
    expect(onDone).not.toHaveBeenCalled();
    expect(rerenders).toEqual([done, done]);
  });
});

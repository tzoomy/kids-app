import { describe, expect, it } from 'vitest';
import { HINT_AFTER_FAILS, ROBOT_TAP_LINE_ID, ROBOT_TAP_LINE_IDS, HINT_LADDER, isNearMiss, createRunTracker, recordRun } from '../../src/games/mysteryEgg/run';

describe('mystery-egg run tracker', () => {
  it('[AC-07] ladder step 1: the French goal hint (no pointer) is due on the 2nd failed run, not before', () => {
    expect(HINT_AFTER_FAILS).toBe(2);
    let t = createRunTracker();
    const first = recordRun(t, 'fail');
    expect(first.state.failedRuns).toBe(1);
    expect(first.hint).toBeNull();
    t = first.state;
    const second = recordRun(t, 'fail');
    expect(second.state.failedRuns).toBe(2);
    expect(second.hint).toEqual({ lineId: 'vo-fr-robot-help-goal', step: 'goal', pointer: false });
  });

  it('[AC-07] ladder step 2: the next failed run gives the French glowing-slot hint with the slot pointer, and it repeats on every later failed run', () => {
    let t = createRunTracker();
    const steps: Array<[string | null, boolean | null]> = [];
    for (let i = 0; i < 5; i++) {
      const r = recordRun(t, 'fail');
      t = r.state;
      steps.push([r.hint?.lineId ?? null, r.hint?.pointer ?? null]);
    }
    expect(steps).toEqual([
      [null, null],
      ['vo-fr-robot-help-goal', false],
      ['vo-fr-robot-help-slot', true],
      ['vo-fr-robot-help-slot', true],
      ['vo-fr-robot-help-slot', true],
    ]);
    expect(t.hintsGiven).toBe(4);
  });

  it('[AC-07] the ladder is explicit: two rungs, goal then slot, in order', () => {
    expect(HINT_LADDER.map((r) => [r.afterFailedRuns, r.lineId, r.pointer])).toEqual([
      [2, 'vo-fr-robot-help-goal', false],
      [3, 'vo-fr-robot-help-slot', true],
    ]);
  });

  it('[AC-07] a success never counts as a failure and never asks for a hint', () => {
    const afterFail = recordRun(createRunTracker(), 'fail').state;
    const win = recordRun(afterFail, 'success');
    expect(win.state.failedRuns).toBe(1);
    expect(win.state.won).toBe(true);
    expect(win.hint).toBeNull();
  });

  it('[AC-07] recordRun is pure: the input state is not mutated', () => {
    const t = createRunTracker();
    recordRun(t, 'fail');
    expect(t.failedRuns).toBe(0);
  });
});

describe('mystery-egg run outcome', () => {
  // The old RunWatcher is gone (P2): the run outcome is decided by the engine (`WorkshopWorld`, def.run + failReasons of levels/l1.ts).
  // The per-reason cases (out-of-bounds, at-rest, timeout, success) are the frozen golden rows of workshop-engine.l1-def.test.ts (AC-23).
  it('[AC-08] a near miss (the ball passed within twice the bell reach) is told apart from a clear miss', () => {
    expect(isNearMiss(150, 100)).toBe(true);
    expect(isNearMiss(400, 100)).toBe(false);
  });

  it('[AC-11] tapping the robot follows the French, French, then Hebrew help ladder (no ear button); a tap is not a failed run', () => {
    expect(ROBOT_TAP_LINE_IDS).toEqual(['vo-fr-robot-help-goal', 'vo-fr-robot-help-slot', 'vo-he-robot-help-1']);
    expect(ROBOT_TAP_LINE_ID).toBe(ROBOT_TAP_LINE_IDS[0]);
    expect(ROBOT_TAP_LINE_ID).toBe(HINT_LADDER[0].lineId);
    // Hebrew is only the third rung: the failed-run ladder itself is French.
    expect(HINT_LADDER.every((r) => r.lineId.startsWith('vo-fr-'))).toBe(true);
    // Tapping the robot is not a failed run: recordRun is never involved, so the ladder cannot advance from it.
  });
});

// Mystery Egg: run outcome and failed-run tracking. Pure TS, no Phaser. Spec: docs/specs/mystery-egg.md (AC-07, AC-08).

/**
 * The help ladder (GDD section 8; the order is pending Maor's decision). Failed runs never cost anything.
 *  - 2nd failed run: `vo-he-robot-help-1`, the GOAL hint (explains the request, never the solution). No pointer.
 *  - 3rd failed run and every later one: `vo-he-robot-help-2`, the GLOWING-SLOT hint (GDD hint step 3), together with
 *    the pulsing pointer at the empty slot.
 * A tap on the robot is separate: it plays help-1 at any time (`ROBOT_TAP_LINE_ID`) and is not a ladder step.
 */
export const HINT_LADDER = [
  { afterFailedRuns: 2, lineId: 'vo-he-robot-help-1', step: 'goal', pointer: false },
  { afterFailedRuns: 3, lineId: 'vo-he-robot-help-2', step: 'slot', pointer: true },
] as const;
export const HINT_AFTER_FAILS = HINT_LADDER[0].afterFailedRuns;
export type HintLineId = (typeof HINT_LADDER)[number]['lineId'];
export type HintStep = (typeof HINT_LADDER)[number]['step'];

/**
 * A tap on the robot gives HEBREW help at any time (intro and build): it plays the goal hint, `vo-he-robot-help-1`
 * (decided by Maor via the team lead, 2026-11-25; the ear button became a tap on the robot, decided by Maor 2026-12-01). It is
 * not a ladder step: it never counts as a failed run and never shows the pointer; `vo-he-robot-help-2` stays the last automatic rung.
 */
export const ROBOT_TAP_LINE_ID: HintLineId = HINT_LADDER[0].lineId;

/** Fixed simulation step (60 Hz). Outcomes depend on step counts, never on frame times. */
export const STEP_MS = 1000 / 60;
/** 10 s of simulated time. */
export const RUN_TIMEOUT_STEPS = 600;

export interface RunTrackerState {
  failedRuns: number;
  hintsGiven: number;
  won: boolean;
}

export function createRunTracker(): RunTrackerState {
  return { failedRuns: 0, hintsGiven: 0, won: false };
}

export interface HintDue {
  lineId: HintLineId;
  step: HintStep;
  /** Show the pulsing pointer at the empty slot with this hint. */
  pointer: boolean;
}

/**
 * Records one finished run. Pure: returns the next state and, when a ladder rung is reached, which hint to give.
 * Rung 1 on the 2nd failed run, rung 2 on the 3rd and on every failed run after it.
 */
export function recordRun(state: RunTrackerState, outcome: 'success' | 'fail'): { state: RunTrackerState; hint: HintDue | null } {
  if (outcome === 'success') return { state: { ...state, won: true }, hint: null };
  const failedRuns = state.failedRuns + 1;
  const rung = [...HINT_LADDER].reverse().find((r) => failedRuns >= r.afterFailedRuns);
  if (!rung) return { state: { ...state, failedRuns }, hint: null };
  return {
    state: { ...state, failedRuns, hintsGiven: state.hintsGiven + 1 },
    hint: { lineId: rung.lineId, step: rung.step, pointer: rung.pointer },
  };
}

/** A failed run that still passed within twice the bell's reach earns the gentle "Presque !" line. */
export function isNearMiss(minBellDistance: number, reach: number): boolean {
  return minBellDistance < reach * 2;
}

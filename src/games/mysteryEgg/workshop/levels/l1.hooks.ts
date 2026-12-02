// Workshop L1 (Mystery Egg mission 1.1) hooks: the fail plan, the intro lines, the win finale script and the read-hook parts (P2 Task 5).
// Pure TS, no Phaser. Spec: docs/specs/workshop-engine.md (AC-27). The ladder itself stays in run.ts (HINT_LADDER / recordRun): this module
// only maps its answer onto the generic fail-plan shape, so the numbers live in one place.
import { createRunTracker, recordRun } from '../../run';
import type { BaseFailInput, FailPlanHook, IntroHook, SceneFailPlan, WinFinaleHook } from '../engine/hooks/sceneHooks';
import { lookup, register } from '../engine/hooks/registry';

/** The socket that glows with the 3rd-and-later hint (the empty ramp slot). */
export const L1_SLOT_GLOW = 'ramp-slot';

export type L1FailInput = BaseFailInput;
export type L1FailPlan = SceneFailPlan;

/**
 * The failure plan of a run: the ladder hint of `recordRun` (2nd failure = goal hint, 3rd and later = slot hint with the glow), a beep when a
 * hint is due, nothing else (no ghost, no Bip placement, no trajectory). The scene plays the hint through its own `showHint` path, so
 * `voices` is empty. "Presque !" is a scene call (`isNearMiss`), not part of the plan.
 */
export const l1FailPlan: FailPlanHook<L1FailInput, L1FailPlan> = {
  planFailure(input: L1FailInput): L1FailPlan {
    // Replay the run tracker up to this failure (the ladder depends on the count only), so the ladder numbers are never duplicated here.
    let run = recordRun(createRunTracker(), 'fail');
    for (let n = 1; n < input.failedRuns; n++) run = recordRun(run.state, 'fail');
    const hint = input.failedRuns < 1 ? null : run.hint;
    return {
      feedback: { sfx: hint ? 'sfx-robot-beep-1' : null },
      hint: hint ? { lineId: hint.lineId, glow: hint.pointer ? L1_SLOT_GLOW : null } : null,
      rung: hint ? (hint.step === 'goal' ? 1 : 2) : 0,
      trajectory: false,
      trajectorySfx: null,
      ghost: null,
      bip: null,
      bipSfx: null,
      voices: [],
    };
  },
};

/** The intro (`hooks.intro`), consumed by the existing pure `IntroVoice` (introVoice.ts). */
export const l1Intro: IntroHook = { story: 'vo-fr-story', request: 'vo-fr-instruction' };

/**
 * The L1 finale (`hooks.onWin`), today's `onSuccess` timings: the bell rings at once and `sfx-success` follows at 600 ms, the cat's cheer line
 * starts at the win, the success panel opens at 2200 ms and Bip's bravo plays on it (Continue appears when it ends). The bravo is the shared
 * Hebrew `win-bravo-he` (docs/specs/workshop-l2-l4.md), as in L2-L4 and L20 (tablet feedback 2026-12-02).
 */
export interface L1WinFinale extends WinFinaleHook {
  cheerLine: 'vo-fr-cat-croissants';
  bravoLine: 'vo-he-win-bravo';
  panelAtMs: number;
  bellSfxMs: number;
}
export const l1WinFinale: L1WinFinale = {
  voices: ['vo-fr-cat-croissants', 'vo-he-win-bravo'],
  voiceGapMs: 0,
  cheerLine: 'vo-fr-cat-croissants',
  bravoLine: 'vo-he-win-bravo',
  panelAtMs: 2200,
  bellSfxMs: 600,
};

/** The `l1-info` read-hook adapter's fixed parts (`hooks.info`; the scene assembles the `MysteryEggInfo` snapshot). */
export const l1Info = {
  scene: 'MysteryEggBuildScene',
  level: 1,
  missionId: '1.1',
  /** The `rects` key of each target. */
  partTargets: { ball: 'partBall', ramp: 'partRamp', bell: 'partBell' },
} as const;
export type L1InfoHook = typeof l1Info;

// Registered on import; a second evaluation of this module (a duplicate import path) must not throw on the registry's re-register guard.
if (lookup('l1-fail-plan') === undefined) register('l1-fail-plan', l1FailPlan);
if (lookup('l1-intro') === undefined) register('l1-intro', l1Intro);
if (lookup('l1-win-finale') === undefined) register('l1-win-finale', l1WinFinale);
if (lookup('l1-info') === undefined) register('l1-info', l1Info);

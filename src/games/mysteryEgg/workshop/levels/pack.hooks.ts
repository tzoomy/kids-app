// Workshop pack levels (L2-L4, docs/specs/workshop-l2-l4.md): the shared fail plan `pack-fail-plan`. Pure TS, no Phaser.
// Placeholder until the hint ladder slice (AC-08) lands: no hint, no glow.
import { lookup, register } from '../engine/hooks/registry';
import type { BaseFailInput, FailPlanHook, SceneFailPlan } from '../engine/hooks/sceneHooks';

export type PackFailInput = BaseFailInput;

export const packFailPlan: FailPlanHook<PackFailInput, SceneFailPlan> = {
  planFailure(): SceneFailPlan {
    return { feedback: { sfx: null }, hint: null, rung: 0, trajectory: false, trajectorySfx: null, ghost: null, bip: null, bipSfx: null, voices: [] };
  },
};

if (lookup('pack-fail-plan') === undefined) register('pack-fail-plan', packFailPlan);

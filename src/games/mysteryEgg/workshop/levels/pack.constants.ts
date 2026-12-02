// Shared run settings of the pack levels (docs/specs/workshop-l2-l4.md): the notes sim's lib4 `run(steps, stopAtRest)` — rest = every
// dynamic body slower than 0.05 px/step (angular 0.005) for 60 steps, counted after the first 60 — with no settle, no default jitter,
// and the run ending on the goal. Each level sets its own `timeoutSteps` (the sim's step budget: L2 600, L3/L4 720).
export const PACK_RUN = {
  settleSteps: 0,
  restSteps: 60,
  restSpeed: 0.05,
  restAngular: 0.005,
  restGraceSteps: 60,
  jitterDefault: 0,
  endOnGoal: true,
} as const;

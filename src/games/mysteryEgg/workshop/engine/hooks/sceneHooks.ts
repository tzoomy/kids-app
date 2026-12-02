// Contracts of the hook modules the generic WorkshopScene resolves through engine/hooks/registry.ts (design §6.7). Pure types, no Phaser.
// A level def names its hooks by id (`hooks.failPlan`, `hooks.onWin`, `hooks.info`); the level module registers the implementations.
import type { PartState } from '../hints';

/** A part and the socket it belongs in (the ghost of rung 5, the part Bip places on rung 6). */
export interface GhostTarget {
  partId: string;
  socketId: string;
  orientation: string;
}

/** What the generic scene reads from a fail plan; a level's plan may carry more (its feedback record, its own ghost shape). */
export interface SceneFailPlan {
  feedback: { sfx: string | null };
  /** The hint of this failure: its line and the socket that glows (rung 3), or null. */
  hint: { lineId: string; glow: string | null } | null;
  rung: number;
  trajectory: boolean;
  trajectorySfx: string | null;
  ghost: GhostTarget | null;
  bip: GhostTarget | null;
  bipSfx: string | null;
  /** Manifest voice ids, played one after another (id-based chain). */
  voices: string[];
}

/** The fail-plan input fields the generic scene knows; a level adds its own (scene `failInput`). */
export interface BaseFailInput {
  /** Failed runs so far, counting this one. */
  failedRuns: number;
  reason: string;
  /** Every tray part with its variant (the engine's next-needed compares variants). */
  parts: PartState[];
}

/** `hooks.failPlan`: the level's failure feedback and hint ladder plan. */
export interface FailPlanHook<I, P extends SceneFailPlan> {
  planFailure(input: I): P;
}

/** `hooks.onWin`: the finale's voice lines (manifest ids, in order) and the pause between them; a level adds its own timings. */
export interface WinFinaleHook {
  voices: readonly string[];
  voiceGapMs: number;
}

/** `hooks.intro` (optional): the intro's two French lines as manifest ids; the story plays first, the request follows (or is cut in by Go). */
export interface IntroHook {
  story: string;
  request: string;
}

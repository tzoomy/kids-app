// Workshop generic full hint ladder `full6-fail-plan` (curve.md "Hint ladder": `full-6`, Bands 3-5). Pure TS, no Phaser.
// A port of the old L20 `l20-fail-plan` (tests/unit/fixtures/workshop-l20/l20.hooks.ts) driven only by the level config: the rungs
// follow engine/hints.ts `rungFor` (failed-run count):
//   1  the reason's lines (`vo.failByReason[reason]`), else the level's hint line (`vo.ear`)
//   2  the hint line (`vo.ear`, the goal hint)
//   3  the next needed socket glows, « תראי לכאן! » + Bip's breathe (once)
//   4  + the dotted trajectory of the current setup (a beep, no new line)          RUNG_TRAJECTORY
//   5  + a ghost of the next needed part in its socket and facing, « תראי לכאן! » RUNG_GHOST
//   6  Bip places ONE part, the next needed, with « Je t'aide ! »                   RUNG_BIP
// Bip places at most one part per visit, and NEVER the last one: when placing it would complete every glowOrder entry (or Bip already
// placed one), rung 6 stays on the ghost + glow, so the child always finishes the machine. The break-point marker is the scene's own
// (`hints.breakPoint`, every failed run, as in L20). No buzzer, ever. The hook stays def-free: the scene hands it the level's facts via
// `full6FailInputFor`, once per failure, so the next needed part follows the current setup.
import { lookup, register } from '../engine/hooks/registry';
import type { BaseFailInput, FailPlanHook, GhostTarget, SceneFailPlan } from '../engine/hooks/sceneHooks';
import { rungFor, RUNG_BIP, RUNG_GHOST, RUNG_TRAJECTORY, type NextNeeded, type PartState } from '../engine/hints';
import type { LevelDef } from '../engine/levelDef';
import { firstHintSocket, ghostOf, nextNeededOf, ownLineOf, PACK_BREATHE_LINE, PACK_LOOK_LINE } from './pack.hooks';

export const FULL6_BIP_LINE = 'vo-fr-robot-aide';
export const FULL6_BEEP = 'sfx-robot-beep-1';

export interface Full6FailInput extends BaseFailInput {
  /** Manifest id of the level's hint line (the own-language slot of `def.vo.ear`). */
  hintLine: string;
  /** Manifest ids of `def.vo.failByReason[reason]` (rung 1), possibly empty. */
  reasonLines: string[];
  /** The next needed part in its socket and facing (glow, ghost, Bip); null when every glowOrder entry already sits right. */
  next: GhostTarget | null;
  /** Placing `next` would leave nothing wrong or missing: it is the last part, and Bip never places it. */
  nextIsLast: boolean;
  /** Bip already placed a part in this visit of the level (he places at most one). */
  bipUsed: boolean;
}

/** The parts after `next` is put in place (the part it moves, in the needed variant; whatever sat in that socket goes back to the tray). */
function withPlaced(parts: readonly PartState[], next: NextNeeded): PartState[] {
  return parts.map((p): PartState => {
    if (p.id === next.partId) return next.variant === undefined ? { ...p, socketId: next.socketId } : { ...p, socketId: next.socketId, variant: next.variant };
    return p.socketId === next.socketId ? { ...p, socketId: null } : p;
  });
}

/** The level facts the ladder needs, read from the def and this failure's parts (the scene's `failInput`, called per failure). */
export function full6FailInputFor(def: LevelDef, base: BaseFailInput, bipUsed = false): Full6FailInput {
  firstHintSocket(def, 'full6-fail-plan'); // a glowOrder that hints nothing is an authoring error
  const next = nextNeededOf(def, base.parts);
  return {
    ...base,
    hintLine: ownLineOf(def.vo.ear, 'full6-fail-plan'),
    reasonLines: (def.vo.failByReason[base.reason] ?? []).map((key) => ownLineOf(key, 'full6-fail-plan')),
    next: ghostOf(next),
    nextIsLast: next !== null && nextNeededOf(def, withPlaced(base.parts, next)) === null,
    bipUsed,
  };
}

export function planFull6Failure(input: Full6FailInput): SceneFailPlan {
  const rung = Math.max(1, rungFor(input.failedRuns));
  const { next } = input;
  const bip = rung >= RUNG_BIP && next && !input.nextIsLast && !input.bipUsed ? next : null;
  const ghost = rung >= RUNG_GHOST && !bip ? next : null;
  const trajectory = rung >= RUNG_TRAJECTORY;
  const base = { feedback: { sfx: null }, rung, trajectory, trajectorySfx: rung === RUNG_TRAJECTORY ? FULL6_BEEP : null, ghost, bip, bipSfx: bip ? FULL6_BEEP : null };
  if (rung === 1) {
    const voices = input.reasonLines.length > 0 ? [...input.reasonLines] : [input.hintLine];
    return { ...base, hint: { lineId: voices[0], glow: null }, voices };
  }
  if (rung === 2) return { ...base, hint: { lineId: input.hintLine, glow: null }, voices: [input.hintLine] };
  const hint = next ? { lineId: PACK_LOOK_LINE, glow: next.socketId } : { lineId: input.hintLine, glow: null };
  const breathe = input.failedRuns === 3 ? [PACK_BREATHE_LINE] : [];
  // The glow line is spoken on the 3rd failure; the trajectory only beeps; the ghost and Bip speak their own line.
  const voices = rung < RUNG_TRAJECTORY ? [hint.lineId, ...breathe] : bip ? [FULL6_BIP_LINE] : ghost ? [PACK_LOOK_LINE] : [];
  return { ...base, hint, voices };
}

export const full6FailPlan: FailPlanHook<Full6FailInput, SceneFailPlan> = { planFailure: planFull6Failure };

if (lookup('full6-fail-plan') === undefined) register('full6-fail-plan', full6FailPlan);

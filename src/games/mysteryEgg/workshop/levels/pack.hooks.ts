// Workshop pack levels (L2-L4, docs/specs/workshop-l2-l4.md): the shared short hint ladder `pack-fail-plan`. Pure TS, no Phaser.
// 1st failure: the level's Hebrew hint line (rung 1). 2nd and later: the solution socket glows and a ghost of the solution part, in its
// facing, pulses there until it is placed, with « תראי לכאן! » (rung 2); the 3rd failure adds Bip's breathe once. Never a trajectory,
// never a Bip placement (notes §1.8: Bip places parts only in L15 and L18-L20), never a buzzer.
// The hook stays def-free (levels/index.ts imports it before the defs): the scene hands it the level's facts via `packFailInputFor`.
import { lookup, register } from '../engine/hooks/registry';
import type { BaseFailInput, FailPlanHook, GhostTarget, SceneFailPlan } from '../engine/hooks/sceneHooks';
import type { PartState } from '../engine/hints';
import type { LevelDef } from '../engine/levelDef';
import { VO_REGISTRY } from '../voice/voRegistry';

export const PACK_LOOK_LINE = 'vo-he-hint-look';
export const PACK_BREATHE_LINE = 'vo-he-robot-breathe';
/** The ladder's last step: glow + ghost. */
export const PACK_RUNG_GHOST = 2;

export interface PackFailInput extends BaseFailInput {
  /** Manifest id of the level's hint line (the own-language slot of `def.vo.ear`). */
  hintLine: string;
  /** The solution socket (`def.hints.glowOrder[0]`) and what the first solution puts there. */
  target: { socketId: string; part: string; variant?: string };
  /** The target part's facing cannot be changed by a tap (tray `flip: 'none'`): the ghost must name a copy that already faces right. */
  fixedFacing: boolean;
}

/** The level facts the ladder needs, read from the def (the scene's `failInput`). */
export function packFailInputFor(def: LevelDef, base: BaseFailInput): PackFailInput {
  const socketId = def.hints.glowOrder[0];
  const need = def.solutions.map((sol) => sol[socketId]).find((n) => n !== undefined);
  if (!socketId || !need) throw new Error(`pack-fail-plan: level ${String(def.id)} has no solution for glowOrder[0]`);
  const line = VO_REGISTRY.lines.get(def.vo.ear);
  const own = line?.slots[line.lang];
  if (!own || !('assetId' in own)) throw new Error(`pack-fail-plan: vo key "${def.vo.ear}" has no delivered line`);
  const tray = def.tray.find((t) => t.part === need.part);
  return {
    ...base,
    hintLine: own.assetId,
    target: need.variant === undefined ? { socketId, part: need.part } : { socketId, part: need.part, variant: need.variant },
    fixedFacing: tray?.flip !== 'tap',
  };
}

const sitsRight = (p: PartState, t: PackFailInput['target']): boolean => p.socketId === t.socketId && (t.variant === undefined || p.variant === t.variant);

/** The part the ghost shows: null when the target already sits right; a copy that already faces right when the facing is fixed. */
function ghostOf(input: PackFailInput): GhostTarget | null {
  const { target } = input;
  const ofKind = input.parts.filter((p) => p.kind === target.part);
  if (ofKind.some((p) => sitsRight(p, target))) return null;
  const usable = input.fixedFacing && target.variant !== undefined ? ofKind.filter((p) => p.variant === target.variant) : ofKind;
  const mover = usable.find((p) => p.socketId === target.socketId) ?? usable.find((p) => p.socketId === null) ?? usable[0];
  if (!mover) return null;
  return { partId: mover.id, socketId: target.socketId, orientation: target.variant ?? 'upright' };
}

export function planPackFailure(input: PackFailInput): SceneFailPlan {
  const rung = Math.min(PACK_RUNG_GHOST, Math.max(1, Math.floor(input.failedRuns)));
  const base = { feedback: { sfx: null }, trajectory: false, trajectorySfx: null, bip: null, bipSfx: null, rung };
  if (rung === 1) return { ...base, hint: { lineId: input.hintLine, glow: null }, ghost: null, voices: [input.hintLine] };
  const voices = input.failedRuns === 3 ? [PACK_LOOK_LINE, PACK_BREATHE_LINE] : [PACK_LOOK_LINE];
  return { ...base, hint: { lineId: PACK_LOOK_LINE, glow: input.target.socketId }, ghost: ghostOf(input), voices };
}

export const packFailPlan: FailPlanHook<PackFailInput, SceneFailPlan> = { planFailure: planPackFailure };

if (lookup('pack-fail-plan') === undefined) register('pack-fail-plan', packFailPlan);

// Workshop pack levels (L2-L4, docs/specs/workshop-l2-l4.md): the shared short hint ladder `pack-fail-plan`. Pure TS, no Phaser.
// 1st failure: the level's first French help line (rung 1). 2nd and later: the NEXT NEEDED socket glows and a ghost of the part it needs, in
// its facing, pulses there until it is placed, with « Regarde ici ! » (rung 2); the 3rd failure adds Bip's breathe once. Never a
// trajectory, never a Bip placement (that is the full ladder, levels/full6.hooks.ts), never a buzzer.
// "Next needed" is engine/hints.ts `nextNeeded` over every `hints.glowOrder` entry, computed from the parts of THIS failure: on a
// two-part chain (Band 2) the second socket is hinted once the first part sits right. A one-entry glowOrder (L1-L4) hints that socket.
// The hook stays def-free (levels/index.ts imports it before the defs): the scene hands it the level's facts via `packFailInputFor`.
import { lookup, register } from '../engine/hooks/registry';
import type { BaseFailInput, FailPlanHook, GhostTarget, SceneFailPlan } from '../engine/hooks/sceneHooks';
import { nextNeeded, type NextNeeded, type PartState } from '../engine/hints';
import type { LevelDef } from '../engine/levelDef';
import { VO_REGISTRY } from '../voice/voRegistry';

export const PACK_LOOK_LINE = 'vo-fr-robot-regarde';
export const PACK_BREATHE_LINE = 'vo-fr-hint-breathe';
/** The ladder's last step: glow + ghost. */
export const PACK_RUNG_GHOST = 2;

export interface PackFailInput extends BaseFailInput {
  /** Manifest id of the level's first French help line (`def.vo.help[0]`; the own-language slot of `def.vo.ear` when the level has none). */
  hintLine: string;
  /** Manifest id of the level's second, more explicit help line (`def.vo.help[1]`; the first one when the level has only one). */
  hintLine2?: string;
  /** The socket that glows from rung 2: the next needed one, or the level's first hinted socket when nothing is wrong or missing. */
  glow: string;
  /** The next needed part in its socket and facing (the ghost); null when every glowOrder entry already sits right. */
  next: GhostTarget | null;
}

/** The manifest id of a VO key's own-language line; throws when the line is not delivered (`hook` names the caller). */
export function ownLineOf(key: string, hook: string): string {
  const line = VO_REGISTRY.lines.get(key);
  const own = line?.slots[line.lang];
  if (!own || !('assetId' in own)) throw new Error(`${hook}: vo key "${key}" has no delivered line`);
  return own.assetId;
}

/** The manifest ids of a level's French help rungs (`def.vo.help`), else its `ear` line alone (a level written before French-first). Never empty. */
export function helpLinesOf(def: LevelDef, hook: string): string[] {
  return (def.vo.help.length > 0 ? def.vo.help : [def.vo.ear]).map((key) => ownLineOf(key, hook));
}

/** The first socket a glowOrder entry (a socket id, or a socket type naming a group) points at that some solution fills. */
export function firstHintSocket(def: LevelDef, hook: string): string {
  const named = (id: string): boolean => def.solutions.some((sol) => sol[id] !== undefined);
  for (const entry of def.hints.glowOrder) {
    const ids = def.placement.sockets.some((s) => s.id === entry) ? [entry] : def.placement.sockets.filter((s) => s.type === entry).map((s) => s.id);
    const hit = ids.find(named);
    if (hit) return hit;
  }
  throw new Error(`${hook}: level ${String(def.id)} has no solution for any hints.glowOrder entry`);
}

/** engine/hints.ts `nextNeeded` with the level's facing rule: a part whose facing cannot be changed by a tap (tray `flip` other than
 * 'tap') is only chosen when it already faces right (L2: the ↘ ramp, never the ↙ decoy). */
export function nextNeededOf(def: LevelDef, parts: readonly PartState[]): NextNeeded | null {
  return nextNeeded(def, parts, { fixedFacing: (kind) => def.tray.find((t) => t.part === kind)?.flip !== 'tap' });
}

/** A next-needed answer as a ghost / Bip target: orientation = the solution's variant, else 'upright'. */
export function ghostOf(next: NextNeeded | null): GhostTarget | null {
  return next ? { partId: next.partId, socketId: next.socketId, orientation: next.variant ?? 'upright' } : null;
}

/** The level facts the ladder needs, read from the def and this failure's parts (the scene's `failInput`, called per failure). */
export function packFailInputFor(def: LevelDef, base: BaseFailInput): PackFailInput {
  const anchor = firstHintSocket(def, 'pack-fail-plan');
  const next = ghostOf(nextNeededOf(def, base.parts));
  const help = helpLinesOf(def, 'pack-fail-plan');
  return { ...base, hintLine: help[0], hintLine2: help[1] ?? help[0], glow: next?.socketId ?? anchor, next };
}

export function planPackFailure(input: PackFailInput): SceneFailPlan {
  const rung = Math.min(PACK_RUNG_GHOST, Math.max(1, Math.floor(input.failedRuns)));
  const base = { feedback: { sfx: null }, trajectory: false, trajectorySfx: null, bip: null, bipSfx: null, rung };
  if (rung === 1) return { ...base, hint: { lineId: input.hintLine, glow: null }, ghost: null, voices: [input.hintLine] };
  const voices = input.failedRuns === 3 ? [PACK_LOOK_LINE, PACK_BREATHE_LINE] : [PACK_LOOK_LINE];
  return { ...base, hint: { lineId: PACK_LOOK_LINE, glow: input.glow }, ghost: input.next, voices };
}

export const packFailPlan: FailPlanHook<PackFailInput, SceneFailPlan> = { planFailure: planPackFailure };

if (lookup('pack-fail-plan') === undefined) register('pack-fail-plan', packFailPlan);

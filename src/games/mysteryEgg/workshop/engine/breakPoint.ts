// Workshop engine break-point marker (v4 §1.5/§1.8): where the chain first stopped after a failed run. Pure TS, no Phaser, cosmetic.
// Port of the former l20BreakPoint.ts @ fc03542 (deleted in Task 14), driven by the def: `def.hints.breakPoint = { resolver, params }`
// names an entry of BREAK_RESOLVERS, which
// reads positions from the def itself (sockets, sensors, the domino row and lever parts) instead of L20 constants.
// Spec: docs/specs/workshop-l20.md (AC-15).
import { z } from 'zod';
import { leverGeometry } from '../lever';
import { dominoRowFactory, dominoOrder } from '../parts/dominoRow';
import type { LevelDef, Placement } from './levelDef';
import type { WorldEvent } from './partTypes';

export type BreakKind = 'ramp' | 'domino-gap' | 'coco-bell' | 'lever' | 'empty-hook' | 'wrong-string' | 'morning-bell';
export interface BreakPoint {
  x: number;
  y: number;
  kind: BreakKind;
}

export interface BreakInput {
  /** The run's end reason: a def fail reason, or 'goal' for a win (no break point). */
  reason: string;
  events: readonly WorldEvent[];
  placement: Placement;
}

export type BreakResolver = (def: LevelDef, params: Record<string, unknown>, input: BreakInput) => BreakPoint | null;

const rampThenDominoRowParams = z.object({
  /** The socket the kid's ramp goes in, and the variant that points at the domino row. */
  rampSocket: z.string(),
  want: z.string(),
  /** Part ids (def.build) of the domino row and of the lever the row trips. */
  row: z.string(),
  lever: z.string(),
  /** String sockets: `empty` is where the scissors would sit (reason 'empty-hook'), `wrong` the one that must not be cut ('wrong-string'). */
  strings: z.object({ empty: z.string(), wrong: z.string() }),
  /** The sensor id of the goal bell (reason 'no-goal'). */
  goalSensor: z.string(),
});

function socketAt(def: LevelDef, id: string): { x: number; y: number } {
  const s = def.placement.sockets.find((k) => k.id === id);
  if (!s) throw new Error(`break point: level ${String(def.id)} has no socket "${id}"`);
  return s.at;
}

function partParams(def: LevelDef, id: string): Record<string, unknown> {
  for (const e of def.build) if ('part' in e && e.part.id === id) return e.part.params;
  throw new Error(`break point: level ${String(def.id)} has no build part "${id}"`);
}

/**
 * Where the chain first stopped (v5.1). Lever not hit: the low machine comes first (no ramp, a ramp pointing the wrong way, or no domino
 * ever tipped -> the ramp socket; a row that tipped and stopped -> the centre of the strip gap between the last fallen domino of the
 * leading run and the first one still standing; the whole row fell but the lever did not trip -> the lever's left arm). The lever
 * tripped: no scissors -> the empty hook; scissors on the wrong string -> that string (the lantern dropped); anything else -> the
 * goal bell. A win has none.
 */
const rampThenDominoRow: BreakResolver = (def, rawParams, input) => {
  const { reason, events, placement } = input;
  if (reason === 'goal') return null;
  const p = rampThenDominoRowParams.parse(rawParams);
  if (reason === 'empty-hook') return { ...socketAt(def, p.strings.empty), kind: 'empty-hook' };
  if (reason === 'wrong-string') return { ...socketAt(def, p.strings.wrong), kind: 'wrong-string' };
  if (reason === 'no-goal') {
    const bell = def.sensors.find((s) => s.id === p.goalSensor);
    if (!bell) throw new Error(`break point: level ${String(def.id)} has no sensor "${p.goalSensor}"`);
    return { x: bell.at.x, y: bell.at.y, kind: 'morning-bell' };
  }
  const row = dominoRowFactory.params.parse(partParams(def, p.row));
  const fallen = new Set(events.map((e) => /^domino:(\d+):fallen$/.exec(e.id)).filter((m): m is RegExpExecArray => m !== null).map((m) => Number(m[1])));
  // Fixed dominoes plus the placed slots, ascending (the break test reads positions, not the creation order).
  const xs = dominoOrder(row, (x) => placement[`slot-${String(x)}`] !== undefined).sort((a, b) => a - b);
  const firstStanding = xs.findIndex((x) => !fallen.has(x));
  if (placement[p.rampSocket]?.variant !== p.want || firstStanding === 0 || fallen.size === 0) return { ...socketAt(def, p.rampSocket), kind: 'ramp' };
  if (firstStanding === -1) {
    const lever = z.object({ pivot: z.object({ x: z.number(), y: z.number() }) }).passthrough().parse(partParams(def, p.lever));
    const tip = leverGeometry(lever.pivot).leftTip;
    return { x: tip.x, y: tip.y, kind: 'lever' };
  }
  return { x: (xs[firstStanding - 1] + xs[firstStanding]) / 2, y: row.tableTop - row.h / 2, kind: 'domino-gap' };
};

/** Resolver registry: the ids a def's `hints.breakPoint.resolver` may name. */
export const BREAK_RESOLVERS: Record<string, BreakResolver> = {
  'ramp-then-domino-row': rampThenDominoRow,
};

/**
 * The break point of a failed run, or null (a win, or a def with no `hints.breakPoint`). A def naming a resolver that is not in
 * BREAK_RESOLVERS throws: that is an authoring error in the def, and a silent null would just hide the marker.
 */
export function chooseBreakPoint(def: LevelDef, input: BreakInput): BreakPoint | null {
  const bp = def.hints.breakPoint;
  if (!bp) return null;
  const resolver = Object.hasOwn(BREAK_RESOLVERS, bp.resolver) ? BREAK_RESOLVERS[bp.resolver] : undefined;
  if (!resolver) throw new Error(`break point: level ${String(def.id)} names unknown resolver "${bp.resolver}" (known: ${Object.keys(BREAK_RESOLVERS).join(', ')})`);
  return resolver(def, bp.params, input);
}

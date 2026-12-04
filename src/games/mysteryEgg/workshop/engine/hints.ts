// Workshop engine hint ladder: the failed-run -> rung map and the generic "next needed part" driven by a LevelDef's
// hints.glowOrder and solutions (design §4.2). Pure TS, no Phaser. Its users: the short ladder `pack-fail-plan` and the full ladder `full6-fail-plan` (levels/).
import type { LevelDef, Placement } from './levelDef';

/** Ladder steps (the failed-run count that reaches them). v4 §1.8 numbers the trajectory "rung 2"; the team lead moved it after the glow. */
export const RUNG_TRAJECTORY = 4;
export const RUNG_GHOST = 5;
export const RUNG_BIP = 6;

/** The ladder step a failure count reaches: 3 glowing socket, 4 trajectory, 5 ghost part, 6 Bip places one part (the hook's `hintRung`). */
export function rungFor(failedRuns: number): number {
  return Math.max(0, Math.min(RUNG_BIP, Math.floor(failedRuns)));
}

/** One tray part as the ladder sees it: its id, tray kind, the socket that holds it (null = in the tray) and its variant (a ramp's direction). */
export interface PartState {
  id: string;
  kind: string;
  socketId: string | null;
  variant?: string;
}

/** The next part that is wrong or missing: where it should go, how it should sit (variant, when the solution names one), and where it is now (null = the tray). */
export interface NextNeeded {
  partId: string;
  kind: string;
  socketId: string;
  variant?: string;
  fromSocketId: string | null;
}

type Need = Placement[string];

/** Tray part ids of a def: `<kind>` for a single part, `<kind><i+1>` for several (L20: ramp, domino1, domino2, scissors). */
function trayIds(def: LevelDef): { kind: string; id: string }[] {
  return def.tray.flatMap((item) => Array.from({ length: item.count }, (_, i) => ({ kind: item.part, id: item.count === 1 ? item.part : `${item.part}${String(i + 1)}` })));
}

/** The parts a placement implies: each tray part takes the next placed socket of its kind, in the placement's key order; the rest stay in the tray. */
export function partsFromPlacement(def: LevelDef, placement: Placement): PartState[] {
  const entries = Object.entries(placement);
  const used = new Map<string, number>();
  return trayIds(def).map(({ kind, id }): PartState => {
    const same = entries.filter(([, put]) => put.part === kind);
    const at = used.get(kind) ?? 0;
    used.set(kind, at + 1);
    const hit = same[at];
    if (!hit) return { id, kind, socketId: null };
    return hit[1].variant === undefined ? { id, kind, socketId: hit[0] } : { id, kind, socketId: hit[0], variant: hit[1].variant };
  });
}

const sits = (parts: readonly PartState[], socketId: string, need: Need): boolean =>
  parts.some((p) => p.kind === need.part && p.socketId === socketId && (need.variant === undefined || p.variant === need.variant));

const needed = (part: PartState, socketId: string, need: Need): NextNeeded =>
  need.variant === undefined
    ? { partId: part.id, kind: part.kind, socketId, fromSocketId: part.socketId }
    : { partId: part.id, kind: part.kind, socketId, variant: need.variant, fromSocketId: part.socketId };

/**
 * The next socket that is still wrong or empty, walking `def.hints.glowOrder`. An entry that is a socket id needs the part (and
 * variant) the first solution naming that socket requires; any other entry is a group (a socket `type`, e.g. 'strip'): the solution
 * with the largest overlap with what is already placed wins (ties go to def order), and its first missing socket (in socket
 * declaration order, so the last strip slot comes last) is needed. A part from the tray is used before one that has to be lifted
 * from a wrong socket. null when the setup already satisfies every entry, or when no part is left to move.
 * `opts.fixedFacing(kind)`: that kind's facing cannot be changed by a tap (tray `flip` other than 'tap'), so only a copy that already
 * has the needed variant may be moved (L2: the ↘ ramp, never the ↙ decoy turned around). Default: every part can turn (L20).
 */
export function nextNeeded(def: LevelDef, parts: readonly PartState[], opts: { fixedFacing?: (kind: string) => boolean } = {}): NextNeeded | null {
  const sockets = def.placement.sockets;
  const movable = (need: Need): PartState[] =>
    parts.filter((p) => p.kind === need.part && (need.variant === undefined || !opts.fixedFacing?.(need.part) || p.variant === need.variant));
  for (const entry of def.hints.glowOrder) {
    if (sockets.some((s) => s.id === entry)) {
      const need = def.solutions.map((sol) => sol[entry]).find((n): n is Need => n !== undefined);
      if (!need || sits(parts, entry, need)) continue;
      const ofKind = movable(need);
      const mover = ofKind.find((p) => p.socketId === entry) ?? ofKind.find((p) => p.socketId === null) ?? ofKind[0];
      if (!mover) continue;
      return needed(mover, entry, need);
    }
    const group = sockets.filter((s) => s.type === entry).map((s) => s.id);
    if (group.length === 0) continue;
    const required = def.solutions.map((sol) => group.filter((id) => sol[id] !== undefined).map((id): [string, Need] => [id, sol[id] as Need]));
    const done = (req: [string, Need][]): number => req.filter(([id, need]) => sits(parts, id, need)).length;
    const target = required.reduce((best, req) => (done(req) > done(best) ? req : best));
    const missing = target.filter(([id, need]) => !sits(parts, id, need));
    const first = missing[0];
    if (!first) continue;
    const [socketId, need] = first;
    const ofKind = movable(need);
    const wrong = ofKind.find((p) => p.socketId !== null && group.includes(p.socketId) && !target.some(([id]) => id === p.socketId));
    const mover = ofKind.find((p) => p.socketId === null) ?? wrong;
    if (!mover) return null;
    return needed(mover, socketId, need);
  }
  return null;
}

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

/** Group sockets named by a glowOrder type, with the parts each solution requires there. */
function groupRequired(def: LevelDef, entry: string): [string, Need][][] {
  const group = def.placement.sockets.filter((s) => s.type === entry).map((s) => s.id);
  return def.solutions.map((sol) => group.filter((id) => sol[id] !== undefined).map((id): [string, Need] => [id, sol[id] as Need]));
}

const placedCount = (parts: readonly PartState[], req: [string, Need][]): number =>
  req.filter(([id, need]) => sits(parts, id, need)).length;

/** Sockets that already hold what the glow-order walk treats as correct (named: first solution; group: the winning solution). */
function satisfiedGlowSockets(def: LevelDef, parts: readonly PartState[]): Set<string> {
  const sockets = def.placement.sockets;
  const sat = new Set<string>();
  for (const entry of def.hints.glowOrder) {
    if (sockets.some((s) => s.id === entry)) {
      const need = def.solutions.map((sol) => sol[entry]).find((n): n is Need => n !== undefined);
      if (need && sits(parts, entry, need)) sat.add(entry);
      continue;
    }
    const required = groupRequired(def, entry);
    if (required.length === 0 || required.every((req) => req.length === 0)) continue;
    const target = required.reduce((best, req) => (placedCount(parts, req) > placedCount(parts, best) ? req : best));
    for (const [id, need] of target) {
      if (sits(parts, id, need)) sat.add(id);
    }
  }
  return sat;
}

/**
 * The next socket that is still wrong or empty, walking `def.hints.glowOrder`. An entry that is a socket id needs the part (and
 * variant) the first solution naming that socket requires; any other entry is a group (a socket `type`, e.g. 'strip'): the solution
 * with the largest overlap with what is already placed wins (ties go to def order), and its first missing socket (in socket
 * declaration order, so the last strip slot comes last) is needed. A part already in the socket, then one from the tray, then one
 * that does not already sit in a satisfied glowOrder socket (a wrong, decoy or free drop). A copy that already sits right is never
 * stolen. A group entry with no mover walks on to the next glowOrder entry (same as a named socket). null when the setup already
 * satisfies every entry, or when no part is left to move.
 * `opts.fixedFacing(kind)`: that kind's facing cannot be changed by a tap (tray `flip` other than 'tap'), so only a copy that already
 * has the needed variant may be moved (L2: the ↘ ramp, never the ↙ decoy turned around). Default: every part can turn (L20).
 */
export function nextNeeded(def: LevelDef, parts: readonly PartState[], opts: { fixedFacing?: (kind: string) => boolean } = {}): NextNeeded | null {
  const sockets = def.placement.sockets;
  const locked = satisfiedGlowSockets(def, parts);
  const candidates = (need: Need): PartState[] =>
    parts.filter(
      (p) =>
        p.kind === need.part &&
        (need.variant === undefined || !opts.fixedFacing?.(need.part) || p.variant === need.variant) &&
        (p.socketId === null || !locked.has(p.socketId)),
    );
  const pick = (ofKind: PartState[], socketId: string): PartState | undefined =>
    ofKind.find((p) => p.socketId === socketId) ?? ofKind.find((p) => p.socketId === null) ?? ofKind[0];
  for (const entry of def.hints.glowOrder) {
    if (sockets.some((s) => s.id === entry)) {
      const need = def.solutions.map((sol) => sol[entry]).find((n): n is Need => n !== undefined);
      if (!need || sits(parts, entry, need)) continue;
      const mover = pick(candidates(need), entry);
      if (!mover) continue;
      return needed(mover, entry, need);
    }
    const required = groupRequired(def, entry);
    if (required.length === 0 || required.every((req) => req.length === 0)) continue;
    const target = required.reduce((best, req) => (placedCount(parts, req) > placedCount(parts, best) ? req : best));
    const missing = target.filter(([id, need]) => !sits(parts, id, need));
    const first = missing[0];
    if (!first) continue;
    const [socketId, need] = first;
    const mover = pick(candidates(need), socketId);
    if (!mover) continue;
    return needed(mover, socketId, need);
  }
  return null;
}

/** Where the hint guide (ghost, magnet-off marker) draws a socket's part: the solution's pose. */
export interface SolutionPose {
  /** The tray kind the first solution naming the socket puts there. */
  part: string;
  /** The solution's free pose (board px); null = none written (the caller falls back to the decor pose / socket centre). */
  at: { x: number; y: number } | null;
  /** The solution's angle (degrees, clockwise); undefined = none written (the caller falls back to the decor angle, else 0). */
  angle: number | undefined;
  /** The solution's variant is the tray item's `variants[1]` (a down-left ramp: mirrored). */
  flipped: boolean;
}

/**
 * The pose of the first solution that names `socketId` (the same solution `nextNeeded` reads for a named socket), for the ghost and the
 * magnet-off guide marker (docs/specs/workshop-engine.md AC-37): on a free level the child's right pose is the solution's `at` / `angle`,
 * not the slot's decor pose. null when no solution names the socket.
 */
export function solutionPose(def: Pick<LevelDef, 'solutions' | 'tray'>, socketId: string): SolutionPose | null {
  const put = def.solutions.map((sol) => sol[socketId]).find((n) => n !== undefined);
  if (!put) return null;
  const variants = def.tray.find((t) => t.part === put.part)?.variants;
  const flipped = variants !== undefined && variants.length > 1 && put.variant === variants[1];
  return { part: put.part, at: put.at ? { x: put.at.x, y: put.at.y } : null, angle: put.angle, flipped };
}

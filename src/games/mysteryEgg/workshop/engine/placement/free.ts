// Workshop engine `placement.mode: 'free'` (Grok review #2 of PR #127): the drop resolver for a def whose parts may rest anywhere legal,
// not only on a socket. Adapts freePlacement/legality.ts (bounds, fixtures, bells, keep-outs, other parts) and returns the same
// `SocketDrop` union the sockets resolver does, so the scene's drop path is one seam. Pure TS, no Phaser.
// Spec: docs/specs/workshop-engine.md (AC-18), docs/specs/workshop-free-placement.md (AC-04).
//
// `Placement` is keyed by socket id, so a free-mode def declares one `type: 'free'` socket per tray part copy; the drop takes the first
// unoccupied one that accepts the part and the scene keeps the landing point per socket id (`freeAt`). The scene writes that point into the
// Placement entry (`at`, plus `angle` when a subclass supplies one; `placedPartsOf` in sockets.ts, AC-29) and the world builds the part there.
import { basketFactory } from '../../parts/basket';
import { plankAtFactory, plankFootFactory } from '../../parts/plank';
import { rampFactory } from '../../parts/ramp';
import { SPRING_VIEW_BELOW_TOP } from '../../parts/spring';
import { SPRING } from '../materials';
import { rectShape, rotatedRectShape, type Placed, type Point, type Shape } from '../../freePlacement/geometry';
import { normaliseAngle, rotatePolygonShape } from '../../freePlacement/rotation';
import { BOUNDS, type LegalityContext } from '../../freePlacement/legality';
import { resolveFreeDrop } from '../../freePlacement/magnet';
import type { PartKind } from '../../../snap';
import type { LevelDef, Placement } from '../levelDef';
import { flippedFor, type SocketDef, type SocketDrop } from './sockets';

/** The part of a LevelDef the free resolver reads. */
export type FreeBoardDef = Pick<LevelDef, 'build' | 'sensors' | 'placement'>;
type Fixture = Extract<LevelDef['build'][number], { fixture: unknown }>['fixture'];

/** The part being dropped: its tray kind (what a socket `accepts`) and its shape relative to its position (board px). */
export interface FreePart {
  kind: string;
  shape: Shape;
  /** The pose the `shape` was built at: the part's angle (absent: the build entry's own) and flip. Absent: the pose is unknown, the slot snap keeps the full check. */
  pose?: { angle?: number | undefined; flipped: boolean };
}

/** Own-slot snap (#259): the angle the dropped body may differ from its slot's build-entry angle by (the free-rotation drag steps 1 deg, so a half degree is "the same angle"). */
export const OWN_SLOT_ANGLE_TOL = 0.5;

const box = (x0: number, y0: number, x1: number, y1: number): Placed => ({ shape: rectShape(x1 - x0, y1 - y0), at: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 } });

/** The solid(s) a fixture builds, as legality shapes. Mirrors `WorkshopWorld.addFixture` (the physics and the rules cannot drift apart). */
export function fixturePlaced(f: Fixture): Placed[] {
  switch (f.kind) {
    case 'box':
      return [box(f.x0, f.y0, f.x1, f.y1)];
    case 'floor':
      return [box(-200, f.y, 1500, f.y + 40)];
    case 'chute':
      return [box(f.x - 48, f.top, f.x - 42, f.bottom), box(f.x + 42, f.top, f.x + 48, f.bottom)];
    case 'seg': {
      // lib4 seg(): a rect whose top surface runs along a -> b.
      const dx = f.b.x - f.a.x;
      const dy = f.b.y - f.a.y;
      const len = Math.hypot(dx, dy);
      const nx = -dy / len;
      const ny = dx / len;
      const s = ny > 0 ? 1 : -1;
      return [{ shape: rotatedRectShape(len, f.thickness, Math.atan2(dy, dx)), at: { x: (f.a.x + f.b.x) / 2 + (s * nx * f.thickness) / 2, y: (f.a.y + f.b.y) / 2 + (s * ny * f.thickness) / 2 } }];
    }
    case 'rect':
      return [{ shape: rotatedRectShape(f.w, f.h, f.angle), at: f.at }];
  }
}

type PartEntry = Extract<LevelDef['build'][number], { part: unknown }>['part'];

/**
 * The static solids the def's UNSOCKETED parts build, as legality shapes (the kid parts in sockets are `others`, not statics): a basket's
 * two walls and floor (parts/basket.ts) and a fixed ramp's polygon (parts/ramp.ts, mirrored with `flip`). Mirrors the factories' unjittered
 * pose; other kinds add nothing (dynamic, or not used by a free level yet).
 */
export function staticPartsPlaced(def: Pick<LevelDef, 'build'>): Placed[] {
  const parts = def.build.flatMap((b): PartEntry[] => ('part' in b && b.part.socket === undefined ? [b.part] : []));
  return parts.flatMap((p): Placed[] => {
    // The factories' own schemas give the defaults (basket bottom / wall, the ramp polygon), so legality never drifts from the physics.
    if (p.kind === 'basket') {
      const { x0, x1, top, bottom, wall } = basketFactory.params.parse(p.params);
      return [box(x0 - wall, top, x0, bottom), box(x1, top, x1 + wall, bottom), box(x0 - wall, bottom - wall, x1 + wall, bottom)];
    }
    if (p.kind === 'ramp') {
      const { x, y, polygon, flip } = rampFactory.params.parse(p.params);
      return [{ shape: { kind: 'poly', points: polygon.map((v) => ({ x: flip ? -v.x : v.x, y: v.y })) }, at: { x, y } }];
    }
    return [];
  });
}

/** The legality context of a free drop or a rotation: the def's fixtures and static parts, its bells, the keep-outs and the other placed parts. */
export function freeLegalityContext(def: FreeBoardDef, shape: Shape, others: readonly Placed[], keepOuts: readonly Placed[] = []): LegalityContext {
  return {
    part: shape,
    fixtures: [...def.build.flatMap((b) => ('fixture' in b ? fixturePlaced(b.fixture) : [])), ...staticPartsPlaced(def)],
    sensors: def.sensors.map((s) => ({ x: s.at.x, y: s.at.y, r: s.r })),
    keepOuts,
    others,
    bounds: BOUNDS,
  };
}

/**
 * Free-socket mapping rule (docs/specs/workshop-engine.md AC-31, AC-34): a `type: 'free'` socket in the Placement that NO build entry names is
 * the same part as the socketed entry of its kind (its typed socket accepts the part, `socketPart` matches) whose typed socket is still
 * empty and whose typed socket centre is NEAREST the part's pose `at` (ties and a pose without `at`: declaration order), so a plank
 * dropped at P2's spot gets P2's build params (its `len`). Returns the Placement with that entry moved under the typed socket id (pose, angle and variant kept), so the world builds
 * it and every reader keyed by typed socket id (`ifSocketsEmpty`, solutions, next-needed, glowSatisfied, Bip's step 6) sees it as filled;
 * the free key is dropped. Free mode only. A def whose free sockets all have their own entries (L01-L03), a sockets-mode def and a
 * Placement with nothing to map return the SAME object: nothing changes.
 */
export function canonicalFreePlacement(def: Pick<LevelDef, 'build' | 'placement'>, placement: Placement): Placement {
  const moved = freeSocketTargets(def, placement);
  if (moved.size === 0) return placement;
  const out: Placement = {};
  for (const [id, put] of Object.entries(placement)) out[moved.get(id) ?? id] = put;
  return out;
}

/** The free sockets of `placement` that map to a typed socket (free socket id -> typed socket id); empty outside free mode and for L01-L03. */
export function freeSocketTargets(def: Pick<LevelDef, 'build' | 'placement'>, placement: Placement): Map<string, string> {
  const moved = new Map<string, string>();
  if (def.placement.mode !== 'free') return moved;
  const entries = def.build.flatMap((b): PartEntry[] => ('part' in b && b.part.socket !== undefined ? [b.part] : []));
  const named = new Set(entries.map((e) => e.socket));
  const byId = new Map(def.placement.sockets.map((s) => [s.id, s]));
  // Every (free socket, typed entry) pair that fits, matched greedily by distance (shortest first; ties and poses without `at` keep
  // declaration order, free socket first): a part resting on a slot keeps it when another part of its kind is dropped or re-dropped
  // farther away, so an already placed plank never swaps its length (AC-34).
  const pairs: { free: string; socket: string; d: number; order: number }[] = [];
  def.placement.sockets
    .filter((s) => s.type === 'free')
    .forEach((free, fi) => {
      const put = placement[free.id];
      if (!put || named.has(free.id)) return;
      entries.forEach((e, ei) => {
        const socket = byId.get(e.socket!);
        const fits =
          socket !== undefined &&
          socket.type !== 'free' &&
          socket.accepts.includes(put.part) &&
          (e.socketPart === undefined || e.socketPart === put.part) &&
          placement[socket.id] === undefined;
        if (!fits) return;
        const d = put.at ? Math.hypot(socket.at.x - put.at.x, socket.at.y - put.at.y) : 0;
        pairs.push({ free: free.id, socket: socket.id, d, order: fi * 10000 + ei });
      });
    });
  pairs.sort((a, b) => a.d - b.d || a.order - b.order);
  const used = new Set<string>();
  for (const p of pairs) {
    if (moved.has(p.free) || used.has(p.socket)) continue;
    moved.set(p.free, p.socket);
    used.add(p.socket);
  }
  return moved;
}

/**
 * The build entry a tray part of `kind` resting at `at` is built from (free mode): the entry whose socket is `socketId` when one names
 * it (a typed socket, or a free socket with its own entry: L01-L03); else the entry of the nearest typed socket of its kind that is not
 * `taken` (the AC-34 mapping rule, so the legality shape has the same build params as the body the world will build); else any entry
 * of its kind. undefined when no socketed entry accepts the kind.
 */
export function bodyEntryFor(def: Pick<LevelDef, 'build' | 'placement'>, kind: string, at: Point, socketId?: string | null, taken?: ReadonlySet<string>): PartEntry | undefined {
  const byId = new Map(def.placement.sockets.map((s) => [s.id, s]));
  const cands = def.build.flatMap((b): PartEntry[] => {
    if (!('part' in b) || b.part.socket === undefined) return [];
    const socket = byId.get(b.part.socket);
    return socket && socket.accepts.includes(kind) && (b.part.socketPart === undefined || b.part.socketPart === kind) ? [b.part] : [];
  });
  const named = socketId ? cands.find((e) => e.socket === socketId) : undefined;
  if (named) return named;
  const typed = cands.filter((e) => byId.get(e.socket!)!.type !== 'free' && !taken?.has(e.socket!));
  let best: PartEntry | undefined;
  let bestD = Infinity;
  for (const e of typed.length > 0 ? typed : cands) {
    const s = byId.get(e.socket!)!;
    const d = Math.hypot(s.at.x - at.x, s.at.y - at.y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

/**
 * The physics outline (legality shape, relative to the part's pose point) of a tray part, built from the same factory params the world
 * uses (AC-35; the art box is larger and of another shape, bug (a) of #237): a ramp is its polygon (mirrored when `flipped`, then turned
 * `angle` degrees clockwise, the `parts/ramp.ts` order); a plank (`plankAt` / `plankFoot`) is its `len` x `thickness` rect turned to
 * `angle` (absent: the params angle the factory builds); a spring is its 60 x 40 base under the view point (`SPRING_VIEW_BELOW_TOP`),
 * never turned (the base stays axis-aligned at any tilt, `parts/spring.ts`). null for a kind without a known body (the caller keeps the
 * art box). `socketId` / `taken` pick the build entry (`bodyEntryFor`).
 */
export function bodyShapeFor(
  def: Pick<LevelDef, 'build' | 'placement'>,
  kind: string,
  at: Point,
  opts: { socketId?: string | null; taken?: ReadonlySet<string>; flipped?: boolean; angle?: number } = {},
): Shape | null {
  const entry = bodyEntryFor(def, kind, at, opts.socketId, opts.taken);
  if (!entry) return null;
  const turn = (shape: Shape, deg: number): Shape => (deg ? rotatePolygonShape(shape, deg) : shape);
  switch (entry.kind) {
    case 'ramp': {
      const { polygon } = rampFactory.params.parse(entry.params);
      return turn({ kind: 'poly', points: polygon.map((v) => ({ x: opts.flipped ? -v.x : v.x, y: v.y })) }, opts.angle ?? 0);
    }
    case 'plankAt': {
      const p = plankAtFactory.params.parse(entry.params);
      return turn(rectShape(p.len, p.thickness), opts.angle ?? (p.lean === 'R' ? -1 : 1) * p.deg);
    }
    case 'plankFoot': {
      const p = plankFootFactory.params.parse(entry.params);
      return turn(rectShape(p.len, p.thickness), opts.angle ?? (p.lean === 'R' ? -1 : 1) * p.deg);
    }
    case 'spring': {
      const { w, h } = SPRING.base;
      const y0 = -SPRING_VIEW_BELOW_TOP;
      return { kind: 'poly', points: [{ x: -w / 2, y: y0 }, { x: w / 2, y: y0 }, { x: w / 2, y: y0 + h }, { x: -w / 2, y: y0 + h }] };
    }
    default:
      return null;
  }
}

/**
 * The pose the build entry that NAMES `slotId` builds its body at (the slot's designed pose): the angle (a plank's signed `deg`, the same rule
 * as `bodyShapeFor`; a ramp and a spring are unturned) and the flip. The flip is the one the level's solution puts there (the variant of
 * `solutions[i][slotId]`, as the world builds it: L7's ramp B is a down-left ramp although its entry has no `params.flip`); a slot no
 * solution names keeps the entry's own (a ramp's `params.flip`). null when no entry names the slot for this kind.
 */
export function entryPoseFor(def: Pick<LevelDef, 'build'> & Partial<Pick<LevelDef, 'solutions' | 'tray'>>, kind: string, slotId: string): { angle: number; flipped: boolean } | null {
  const entry = def.build.flatMap((b): PartEntry[] => ('part' in b && b.part.socket === slotId && (b.part.socketPart === undefined || b.part.socketPart === kind) ? [b.part] : []))[0];
  if (!entry) return null;
  const solved = (def.solutions ?? []).flatMap((s) => (s[slotId]?.part === kind && s[slotId]?.variant !== undefined ? [flippedFor({ tray: def.tray ?? [] }, kind, s[slotId]?.variant)] : []));
  switch (entry.kind) {
    case 'ramp':
      return { angle: 0, flipped: solved[0] ?? rampFactory.params.parse(entry.params).flip };
    case 'plankAt': {
      const p = plankAtFactory.params.parse(entry.params);
      return { angle: (p.lean === 'R' ? -1 : 1) * p.deg, flipped: false };
    }
    case 'plankFoot': {
      const p = plankFootFactory.params.parse(entry.params);
      return { angle: (p.lean === 'R' ? -1 : 1) * p.deg, flipped: false };
    }
    case 'spring':
      return { angle: 0, flipped: false };
    default:
      return null;
  }
}

/** Is the dropped body the one the build entry of slot `slotId` builds: the same flip and the same angle (within `OWN_SLOT_ANGLE_TOL`)? */
export function isOwnSlotPose(def: Pick<LevelDef, 'build'>, part: FreePart, slotId: string): boolean {
  const entry = part.pose ? entryPoseFor(def, part.kind, slotId) : null;
  if (!part.pose || !entry) return false;
  return part.pose.flipped === entry.flipped && Math.abs(normaliseAngle((part.pose.angle ?? entry.angle) - entry.angle)) <= OWN_SLOT_ANGLE_TOL;
}

/** The soft magnet onto the def's typed (non-`free`) sockets: the radius in board px, and the parent's snap switch. */
export interface FreeMagnet {
  radiusBoard: number;
  magnet: boolean;
}

/** The def's `free` sockets, in declaration order: the ids a free drop can be registered under. */
export function freeSocketsOf(def: FreeBoardDef): SocketDef[] {
  return def.placement.sockets.filter((s) => s.type === 'free');
}

/**
 * Where a part dropped at `at` ends up in a `free` def. Order of the verdict (the kid hears the part problem first):
 * - no `free` socket accepts the part kind: `wrong-part`;
 * - every accepting `free` socket is taken: `occupied`;
 * - the spot is illegal (outside `BOUNDS`, on a fixture, on a bell's keep-out ring, in a keep-out zone, on another placed part): `too-far`
 *   (the sockets resolver's "nowhere to land" reason; the part goes back to the tray harmlessly, so every `IllegalReason` maps to it);
 * - else accepted: the first unoccupied accepting `free` socket, landing exactly at `at` (nothing is nudged).
 * With `magnet` (and the parent switch on) a release near a typed socket (a hint slot) snaps to it; when the dropped body is that slot's OWN designed
 * pose (`isOwnSlotPose`) the snap skips the static checks (fixture, bell, keep-out; bounds and other parts still apply), as sockets mode does; a def with `placement.magnet: false`
 * (AC-32) never snaps, whatever the parent switch (the switch can only turn the magnet off). A `free` socket's `at` is only a placeholder. `others` are the kid parts already on the board (callers leave the dragged part out); `keepOuts` are
 * extra zones where nothing may rest (the start object, mechanism envelopes), supplied by the level.
 */
export function resolveFreeDropForDef(
  def: FreeBoardDef,
  part: FreePart,
  at: Point,
  occupied: ReadonlySet<string>,
  others: readonly Placed[],
  keepOuts: readonly Placed[] = [],
  magnet?: FreeMagnet,
): SocketDrop {
  const accepting = freeSocketsOf(def).filter((s) => s.accepts.includes(part.kind));
  if (accepting.length === 0) return { accepted: false, reason: 'wrong-part' };
  const target = accepting.find((s) => !occupied.has(s.id));
  if (!target) return { accepted: false, reason: 'occupied' };
  const ctx = freeLegalityContext(def, part.shape, others, keepOuts);
  // The typed sockets are the hint slots (L2 S1/S2, L3 A/C): with `magnet`, a release within its radius snaps to the nearest one
  // (Voronoi; it must accept the part, be free and be legal), registered under that socket. Without `magnet` there are no slots.
  const on = (magnet?.magnet ?? false) && def.placement.magnet !== false;
  const slots = magnet && on ? def.placement.sockets.filter((s) => s.type !== 'free').map((s) => ({ id: s.id, x: s.at.x, y: s.at.y, accepts: s.accepts as PartKind[] })) : [];
  const own = { ...ctx, fixtures: [], sensors: [], keepOuts: [] };
  const slotCtx = (slot: { id: string }): LegalityContext => (isOwnSlotPose(def, part, slot.id) ? own : ctx);
  const result = resolveFreeDrop(part.kind as PartKind, at, slots, occupied, magnet?.radiusBoard ?? 0, ctx, { magnet: on, slotCtx });
  if (result.kind === 'snap') return { accepted: true, socketId: result.slotId, x: result.x, y: result.y };
  if (result.kind !== 'free') return { accepted: false, reason: 'too-far' };
  return { accepted: true, socketId: target.id, x: result.x, y: result.y };
}

/**
 * Notes where a part was put in free mode (the scene's `freeAt`, socket id -> pose), so `placedPartsOf` writes it as the Placement
 * entry's `at` (its angle comes from the scene's `placedAngle`). Sockets mode keeps no pose. Used by Bip's placement (Grok nit: the
 * release had deleted the pose and the placement never wrote it back; docs/specs/workshop-l2-l4.md AC-06).
 */
export function notePlacedPose(mode: LevelDef['placement']['mode'], freeAt: Map<string, Point>, socketId: string, at: Point): void {
  if (mode === 'free') freeAt.set(socketId, { x: at.x, y: at.y });
}

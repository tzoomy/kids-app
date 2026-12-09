// Workshop engine `placement.mode: 'free'` (Grok review #2 of PR #127): the drop resolver for a def whose parts may rest anywhere legal,
// not only on a socket. Adapts freePlacement/legality.ts (bounds, fixtures, bells, keep-outs, other parts) and returns the same
// `SocketDrop` union the sockets resolver does, so the scene's drop path is one seam. Pure TS, no Phaser.
// Spec: docs/specs/workshop-engine.md (AC-18), docs/specs/workshop-free-placement.md (AC-04).
//
// `Placement` is keyed by socket id, so a free-mode def declares one `type: 'free'` socket per tray part copy; the drop takes the first
// unoccupied one that accepts the part and the scene keeps the landing point per socket id (`freeAt`). The scene writes that point into the
// Placement entry (`at`, plus `angle` when a subclass supplies one; `placedPartsOf` in sockets.ts, AC-29) and the world builds the part there.
import { basketFactory } from '../../parts/basket';
import { rampFactory } from '../../parts/ramp';
import { rectShape, rotatedRectShape, type Placed, type Point, type Shape } from '../../freePlacement/geometry';
import { BOUNDS, type LegalityContext } from '../../freePlacement/legality';
import { resolveFreeDrop } from '../../freePlacement/magnet';
import type { PartKind } from '../../../snap';
import type { LevelDef, Placement } from '../levelDef';
import type { SocketDef, SocketDrop } from './sockets';

/** The part of a LevelDef the free resolver reads. */
export type FreeBoardDef = Pick<LevelDef, 'build' | 'sensors' | 'placement'>;
type Fixture = Extract<LevelDef['build'][number], { fixture: unknown }>['fixture'];

/** The part being dropped: its tray kind (what a socket `accepts`) and its shape relative to its position (board px). */
export interface FreePart {
  kind: string;
  shape: Shape;
}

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
 * Free-socket mapping rule (docs/specs/workshop-engine.md AC-31): a `type: 'free'` socket in the Placement that NO build entry names is
 * the same part as the first socketed entry of its kind (its typed socket accepts the part, `socketPart` matches) whose typed socket is
 * still empty. Returns the Placement with that entry moved under the typed socket id (pose, angle and variant kept), so the world builds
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
  for (const free of def.placement.sockets.filter((s) => s.type === 'free')) {
    const put = placement[free.id];
    if (!put || named.has(free.id)) continue;
    const entry = entries.find((e) => {
      const socket = byId.get(e.socket!);
      return (
        socket !== undefined &&
        socket.type !== 'free' &&
        socket.accepts.includes(put.part) &&
        (e.socketPart === undefined || e.socketPart === put.part) &&
        placement[socket.id] === undefined &&
        ![...moved.values()].includes(socket.id)
      );
    });
    if (entry) moved.set(free.id, entry.socket!);
  }
  return moved;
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
 * There is no slot magnet in free mode: a `free` socket's `at` is only a placeholder until the part lands, and the parent's snap switch
 * therefore changes nothing here. `others` are the kid parts already on the board (callers leave the dragged part out); `keepOuts` are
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
  const slots = magnet ? def.placement.sockets.filter((s) => s.type !== 'free').map((s) => ({ id: s.id, x: s.at.x, y: s.at.y, accepts: s.accepts as PartKind[] })) : [];
  const result = resolveFreeDrop(part.kind as PartKind, at, slots, occupied, magnet?.radiusBoard ?? 0, ctx, { magnet: magnet?.magnet ?? false });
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

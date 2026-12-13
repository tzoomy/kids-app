// Workshop engine typed sockets (v4 §1.4), generic over a LevelDef's `placement.sockets`: which part a socket accepts, where a drop
// lands, and the Placement the child's placed parts make. Port of the former l20Sockets.ts (deleted in Task 14). Pure TS, no Phaser.
// Spec: docs/specs/workshop-l20.md (AC-04), docs/specs/workshop-features.md (AC-04, magnet off). Snap radii come from each socket's
// `snapRadius` (L20: ramp 150, strip 60, string 110), no longer from a per-type table.
import type { LevelDef, Placement } from '../levelDef';

export interface Point {
  x: number;
  y: number;
}

export type SocketDef = LevelDef['placement']['sockets'][number];
export type SocketType = SocketDef['type'];

export type DropReason = 'too-far' | 'wrong-part' | 'occupied';
export type SocketDrop = { accepted: true; socketId: string; x: number; y: number } | { accepted: false; reason: DropReason };

/** With the parent's snap magnet OFF a socket takes a part only when it is released this close to its centre (CSS px). */
export const L20_EXACT_CSS = 24;
/** Never accept less than this many board px, however large the board scale (a 24 CSS px disk can be under 12 board px). */
const EXACT_MIN_BOARD = 12;
/**
 * The magnet-off exact radius is inclusive and is compared in CSS space: `d * scale <= L20_EXACT_CSS + EXACT_EPSILON_CSS`. The
 * board -> CSS -> board float round trip can leave a release at exactly 24 CSS px a hair over the radius in board px (QA 820x1180,
 * scale 0.5762: 41.65220409580007 > 41.652204095800066), so a float-noise epsilon is added in CSS px (never widening the disk by a
 * visible amount; review #1 of PR #127 found the former 0.5 board px epsilon grew it by up to 0.5 CSS px). Magnet-on radii are unchanged.
 */
export const EXACT_EPSILON_CSS = 1e-4;
const FALLBACK_CSS_PER_WORLD = 0.8;

/**
 * The drop zone every socket is guaranteed (world px, centred on the socket) for the read hook and the touch-size check: the
 * socket's own size (ramp 240x140, others 60x60) grown to the 48 CSS px minimum `minHit`. The real snap zone is the circle of
 * `snapRadius` around the centre, which contains this rect for the strip and the strings; the nearest centre always decides.
 */
export function socketZoneSize(type: SocketType, minHit: number): { w: number; h: number } {
  const base = type === 'ramp' ? { w: 240, h: 140 } : { w: 60, h: 60 };
  return { w: Math.max(base.w, minHit), h: Math.max(base.h, minHit) };
}

/**
 * Where a dropped part lands. The nearest socket within its own radius decides: if it accepts the part and is free the part
 * snaps to it; a socket that does not accept it springs the part back (`wrong-part`), a taken one too (`occupied`, never hopping
 * to a neighbour); nothing in range is `too-far`. A return is always harmless: the part goes back to the tray.
 * A socket's radius is its `snapRadius`, never under half the 48 CSS px hit (`minHit`, world px): overlapping zones (L20 strip
 * slots are 40 px apart) resolve to the socket whose CENTRE is nearest, ties to the first in declaration order.
 * `opts.magnet === false` (the parent switch): a socket board has only the socket poses, so a part cannot stay off a socket;
 * instead a socket takes it only within `L20_EXACT_CSS` (+ `EXACT_EPSILON_CSS`) CSS px of its centre, converted with `opts.cssPerWorld`
 * (CSS px per board px; fallback 0.8), and always within 12 board px.
 */
export function resolveSocketDrop(
  part: string,
  at: Point,
  occupied: ReadonlySet<string>,
  sockets: readonly SocketDef[],
  minHit = 0,
  opts: { magnet?: boolean; cssPerWorld?: number } = {},
): SocketDrop {
  const exactOnly = opts.magnet === false;
  const scale = typeof opts.cssPerWorld === 'number' && Number.isFinite(opts.cssPerWorld) && opts.cssPerWorld > 0 ? opts.cssPerWorld : FALLBACK_CSS_PER_WORLD;
  let nearest: { socket: SocketDef; d: number } | null = null;
  for (const socket of sockets) {
    const d = Math.hypot(at.x - socket.at.x, at.y - socket.at.y);
    const inRange = exactOnly ? d <= EXACT_MIN_BOARD || d * scale <= L20_EXACT_CSS + EXACT_EPSILON_CSS : d <= Math.max(socket.snapRadius, minHit / 2);
    if (!inRange) continue;
    if (!nearest || d < nearest.d) nearest = { socket, d };
  }
  if (!nearest) return { accepted: false, reason: 'too-far' };
  const { socket } = nearest;
  if (!socket.accepts.includes(part)) return { accepted: false, reason: 'wrong-part' };
  if (occupied.has(socket.id)) return { accepted: false, reason: 'occupied' };
  return { accepted: true, socketId: socket.id, x: socket.at.x, y: socket.at.y };
}

/** One placed part: its tray kind, the socket it sits in and, for a part with variants (the ramp), its variant. */
export interface PlacedPart {
  part: string;
  socketId: string;
  variant?: string;
  /** Free mode only: the pose the part was dropped at (board px) and its angle (degrees clockwise); they reach the world through the Placement entry. */
  at?: Point;
  angle?: number;
}

/** What the scene knows of one tray part copy for `placedPartsOf`: its tray kind, the socket it sits in (null: in the tray) and whether it is flipped. */
export interface PlaceableView {
  kind: string;
  socketId: string | null;
  flipped: boolean;
}

/**
 * The placed parts a scene hands to `configFromPlacements`. `sockets` mode: kind, socket and variant only (L20 unchanged). `free` mode: the
 * landing point recorded for the socket in `freeAt` as `at`, and `angleOf(part)` as `angle` when a subclass supplies one (docs/specs/workshop-engine.md AC-29).
 */
export function placedPartsOf<T extends PlaceableView>(
  def: LevelDef,
  parts: readonly T[],
  freeAt: ReadonlyMap<string, Point>,
  angleOf?: (part: T) => number | undefined,
): PlacedPart[] {
  const free = def.placement.mode === 'free';
  const out: PlacedPart[] = [];
  for (const p of parts) {
    if (!p.socketId) continue;
    const placed: PlacedPart = { part: p.kind, socketId: p.socketId, variant: variantOf(def, p.kind, p.flipped) };
    if (free) {
      const at = freeAt.get(p.socketId);
      if (at) placed.at = { x: at.x, y: at.y };
      const angle = angleOf?.(p);
      if (typeof angle === 'number') placed.angle = angle;
    }
    out.push(placed);
  }
  return out;
}

/** Which marker a socket draws: the ramp outline, the dashed string circle, the strip dot (every other typed socket), or none (a `free` socket). */
export function socketMarkerKind(type: SocketType): 'ramp' | 'string' | 'strip' | 'none' {
  if (type === 'ramp' || type === 'string') return type;
  return type === 'free' ? 'none' : 'strip';
}

/** The variant a tray part shows: `variants[1]` when flipped, else `variants[0]` (L20 ramp: down-right / down-left); none without variants. */
export function variantOf(def: LevelDef, part: string, flipped: boolean): string | undefined {
  const variants = def.tray.find((t) => t.part === part)?.variants;
  if (!variants || variants.length === 0) return undefined;
  return variants[flipped && variants.length > 1 ? 1 : 0];
}

/** The inverse of `variantOf`: a tray part is flipped exactly when `variant` is its `variants[1]` (no variants, no variant or a stranger: not flipped). */
export function flippedFor(def: Pick<LevelDef, 'tray'>, part: string, variant: string | undefined): boolean {
  const variants = def.tray.find((t) => t.part === part)?.variants;
  return variants !== undefined && variants.length > 1 && variant === variants[1];
}

/** The Placement (socketId → part and variant) the child's placed parts make; the order of `placed` is kept. */
export function configFromPlacements(placed: readonly PlacedPart[]): Placement {
  const out: Placement = {};
  for (const p of placed) {
    const entry: Placement[string] = p.variant === undefined ? { part: p.part } : { part: p.part, variant: p.variant };
    if (p.at) entry.at = { x: p.at.x, y: p.at.y };
    if (typeof p.angle === 'number') entry.angle = p.angle;
    out[p.socketId] = entry;
  }
  return out;
}

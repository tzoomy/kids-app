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
const EXACT_MIN_BOARD = 12;
/**
 * The magnet-off exact radius is inclusive: a release at exactly 24 CSS px must be accepted. The board -> CSS -> board float
 * round trip can leave the distance a hair over `exactRadiusBoard` (QA 820x1180, scale 0.5762: 41.65220409580007 > 41.652204095800066),
 * so the comparison tolerates half a board pixel (Task 7b QA fix). Magnet-on radii are not affected.
 */
export const EXACT_EPSILON_BOARD = 0.5;

/** The exact-placement radius in world px for a live board scale (CSS px per world px); fallback scale 0.8, never below 12 world px. */
export function exactRadiusBoard(cssPerWorld: number | undefined): number {
  const s = typeof cssPerWorld === 'number' && Number.isFinite(cssPerWorld) && cssPerWorld > 0 ? cssPerWorld : 0.8;
  return Math.max(EXACT_MIN_BOARD, L20_EXACT_CSS / s);
}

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
 * instead a socket takes it only within `opts.exactBoard` (`exactRadiusBoard`) + EXACT_EPSILON_BOARD of its centre.
 */
export function resolveSocketDrop(
  part: string,
  at: Point,
  occupied: ReadonlySet<string>,
  sockets: readonly SocketDef[],
  minHit = 0,
  opts: { magnet?: boolean; exactBoard?: number } = {},
): SocketDrop {
  const exact = opts.magnet === false ? (opts.exactBoard ?? exactRadiusBoard(undefined)) : null;
  let nearest: { socket: SocketDef; d: number } | null = null;
  for (const socket of sockets) {
    const d = Math.hypot(at.x - socket.at.x, at.y - socket.at.y);
    if (d > (exact !== null ? exact + EXACT_EPSILON_BOARD : Math.max(socket.snapRadius, minHit / 2))) continue;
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
}

/** The variant a tray part shows: `variants[1]` when flipped, else `variants[0]` (L20 ramp: down-right / down-left); none without variants. */
export function variantOf(def: LevelDef, part: string, flipped: boolean): string | undefined {
  const variants = def.tray.find((t) => t.part === part)?.variants;
  if (!variants || variants.length === 0) return undefined;
  return variants[flipped && variants.length > 1 ? 1 : 0];
}

/** The Placement (socketId → part and variant) the child's placed parts make; the order of `placed` is kept. */
export function configFromPlacements(placed: readonly PlacedPart[]): Placement {
  const out: Placement = {};
  for (const p of placed) out[p.socketId] = p.variant === undefined ? { part: p.part } : { part: p.part, variant: p.variant };
  return out;
}

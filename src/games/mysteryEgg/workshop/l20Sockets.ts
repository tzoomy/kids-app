// Workshop L20 typed sockets (v4 §1.4): which part a socket accepts, where a drop lands, and the physics config the
// placements make. Pure TS, no Phaser. Spec: docs/specs/workshop-l20.md (AC-04).
import { L20_SOCKETS, type L20Config, type L20PartKind, type L20Socket } from './levels/l20.constants';

export interface Point {
  x: number;
  y: number;
}

export type L20DropReason = 'too-far' | 'wrong-part' | 'occupied';
export type L20Drop = { accepted: true; socketId: string; x: number; y: number } | { accepted: false; reason: L20DropReason };

/**
 * Snap radius per socket type (board px). Strip slots are only 40 px apart, so their radius is small and the NEAREST socket
 * decides; the ramp socket and the strings are far from each other and from the strip, so theirs are generous.
 */
export const SNAP_RADIUS: Record<L20Socket['type'], number> = { ramp: 150, strip: 60, string: 110 };

/** With the parent's snap magnet OFF a socket takes a part only when it is released this close to its centre (CSS px). */
export const L20_EXACT_CSS = 24;
const L20_EXACT_MIN_BOARD = 12;
/**
 * The magnet-off exact radius is inclusive: a release at exactly 24 CSS px must be accepted. The board -> CSS -> board float
 * round trip can leave the distance a hair over `exactRadiusBoard` (QA 820x1180, scale 0.5762: 41.65220409580007 > 41.652204095800066),
 * so the comparison tolerates half a board pixel. Magnet-on radii are not affected.
 */
export const EXACT_EPSILON_BOARD = 0.5;

/** The exact-placement radius in world px for a live board scale (CSS px per world px); fallback scale 0.8, never below 12 world px. */
export function exactRadiusBoard(cssPerWorld: number | undefined): number {
  const s = typeof cssPerWorld === 'number' && Number.isFinite(cssPerWorld) && cssPerWorld > 0 ? cssPerWorld : 0.8;
  return Math.max(L20_EXACT_MIN_BOARD, L20_EXACT_CSS / s);
}

/**
 * The drop zone every socket is guaranteed (world px, centred on the socket) for the read hook and the touch-size check: the
 * socket's own size (ramp 240x140, others 60x60) grown to the 48 CSS px minimum `minHit`. The real snap zone is the circle of
 * SNAP_RADIUS around the centre, which contains this rect for the strip and the strings; the nearest centre always decides.
 */
export function socketZoneSize(type: L20Socket['type'], minHit: number): { w: number; h: number } {
  const base = type === 'ramp' ? { w: 240, h: 140 } : { w: 60, h: 60 };
  return { w: Math.max(base.w, minHit), h: Math.max(base.h, minHit) };
}

/**
 * Where a dropped part lands. The nearest socket within its own radius decides: if it accepts the part and is free the part
 * snaps to it; a socket of another type springs the part back (`wrong-part`), a taken one too (`occupied`, never hopping to
 * a neighbour); nothing in range is `too-far`. A return is always harmless: the part goes back to the tray.
 * `opts.magnet === false` (the parent switch, docs/specs/workshop-features.md AC-04): the L20 world has only the socket poses, so
 * a part cannot stay off a socket; instead a socket takes it only within `opts.exactBoard` (`exactRadiusBoard`) of its centre.
 */
export function resolveL20Drop(
  part: L20PartKind,
  at: Point,
  occupied: ReadonlySet<string>,
  sockets: readonly L20Socket[] = L20_SOCKETS,
  minHit = 0,
  opts: { magnet?: boolean; exactBoard?: number } = {},
): L20Drop {
  const exact = opts.magnet === false ? (opts.exactBoard ?? exactRadiusBoard(undefined)) : null;
  let nearest: { socket: L20Socket; d: number } | null = null;
  for (const socket of sockets) {
    const d = Math.hypot(at.x - socket.x, at.y - socket.y);
    // A zone is never narrower than the 48 CSS px hit (`minHit`, world px, from l20Touch): overlapping zones, the strip slots
    // are 40 px apart, resolve to the socket whose CENTRE is nearest.
    if (d > (exact !== null ? exact + EXACT_EPSILON_BOARD : Math.max(SNAP_RADIUS[socket.type], minHit / 2))) continue;
    if (!nearest || d < nearest.d) nearest = { socket, d };
  }
  if (!nearest) return { accepted: false, reason: 'too-far' };
  const { socket } = nearest;
  if (socket.accepts !== part) return { accepted: false, reason: 'wrong-part' };
  if (occupied.has(socket.id)) return { accepted: false, reason: 'occupied' };
  return { accepted: true, socketId: socket.id, x: socket.x, y: socket.y };
}

/** One placed part: the socket it sits in and, for the ramp, its direction. */
export interface Placement {
  part: L20PartKind;
  socketId: string;
  /** The ramp only: false = down to the right (as it arrives), true = flipped, down to the left. */
  flipped?: boolean;
}

/** The physics configuration the child's placements make. */
export function configFromPlacements(placed: readonly Placement[]): L20Config {
  const ramp = placed.find((p) => p.part === 'ramp' && p.socketId === 'R1');
  const slots = placed
    .filter((p) => p.part === 'domino')
    .map((p) => /^slot-(\d+)$/.exec(p.socketId))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => Number(m[1]))
    .sort((a, b) => a - b);
  const scissors = placed.find((p) => p.part === 'scissors');
  return {
    ramp: !ramp ? 'none' : ramp.flipped ? 'down-left' : 'down-right',
    slots,
    scissors: scissors?.socketId === 'string-A' ? 'A' : scissors?.socketId === 'string-B' ? 'B' : 'none',
  };
}

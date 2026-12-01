// Workshop engine trajectory preview (hint ladder step 4; v4 §1.8 "rung 2 trajectory", v3 §1.5): where the start object would go NOW.
// Port of the former l20Trajectory.ts @ fc03542 (deleted in Task 14), generic over the def. Pure, Phaser-free: one fresh headless
// WorkshopWorld built from the CURRENT placement
// (no jitter, the same world code Play and the Vitest physics ACs use, with its settle steps and the lever's cord), stepped at the
// fixed 1/60 s step until the run ends, the start object's body sampled along the way. Deterministic and cached by def id + placement.
// Cosmetic: a separate engine, so it never touches a live one (the global resolver constants are pinned and restored per step).
import type { LevelDef, Placement } from './levelDef';
import type { WorkshopMatter } from './matter';
import { WorkshopWorld } from './world';

export interface TrajectoryPoint {
  x: number;
  y: number;
}

/** The ball is sampled every this many steps (about 83 ms). */
export const TRAJECTORY_SAMPLE_STEPS = 5;
/** A sample is kept only when the ball moved at least this far from the last kept one, so a resting ball adds no points. */
const MIN_MOVE = 3;

/** The cache never holds more than this many paths: the least recently used one goes first (a long session of dragging stays bounded). */
export const MAX_TRAJECTORY_CACHE = 64;

const cache = new Map<string, readonly TrajectoryPoint[]>();

/** How many paths are cached (tests). */
export function trajectoryCacheSize(): number {
  return cache.size;
}

/** JSON with object keys sorted at every level (a placement's key order never changes its key). */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v !== null && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

// Assumes a def id identifies exactly one def (ids are unique per level); two different defs sharing an id would share cache entries.
function keyOf(def: LevelDef, placement: Placement): string {
  return `${String(def.id)}|${canonical(placement)}`;
}

/** The start object's path for `placement`: the release point first, the final resting position last. */
export function trajectoryFor(M: WorkshopMatter, def: LevelDef, placement: Placement): readonly TrajectoryPoint[] {
  const key = keyOf(def, placement);
  const hit = cache.get(key);
  if (hit) {
    // LRU: a hit becomes the newest entry (Map iterates in insertion order).
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const world = new WorkshopWorld(M, def, placement, { jitter: 0 });
  const points: TrajectoryPoint[] = [];
  try {
    sample(world, def, points);
  } finally {
    world.destroy();
  }
  cache.set(key, points);
  while (cache.size > MAX_TRAJECTORY_CACHE) cache.delete(cache.keys().next().value as string);
  return points;
}

/** Releases the start object and appends its sampled path to `points`. */
function sample(world: WorkshopWorld, def: LevelDef, points: TrajectoryPoint[]): void {
  world.release();
  // The start part's first (only) body: the ball part names it `ball`.
  const ball = Object.values(world.handle(def.start.part.id).bodies)[0];
  if (ball) {
    const at = (): TrajectoryPoint => ({ x: round(ball.position.x), y: round(ball.position.y) });
    const keep = (p: TrajectoryPoint, force = false): void => {
      const last = points[points.length - 1];
      if (force ? !last || last.x !== p.x || last.y !== p.y : !last || Math.hypot(p.x - last.x, p.y - last.y) >= MIN_MOVE) points.push(p);
    };
    keep(at());
    let n = 0;
    // The run's own end (everything rested for 1 s, or the timeout) is the cap; leaving the board stops the sampling too.
    while (world.step()) {
      n++;
      const p = at();
      if (p.x < 0 || p.x > def.world.width || p.y > def.world.height) break;
      if (n % TRAJECTORY_SAMPLE_STEPS === 0) keep(p);
    }
    keep(at(), true);
  }
}

/** Drops the cache (tests and the scene's SHUTDOWN). */
export function clearTrajectoryCache(): void {
  cache.clear();
}

function round(v: number): number {
  return Math.round(v * 10) / 10;
}

/** Evenly spaced dots (`spacing` px apart along the path) from the first point to the last; a resting ball piles nothing up. */
export function dotsAlong(points: readonly TrajectoryPoint[], spacing: number): TrajectoryPoint[] {
  if (points.length === 0) return [];
  const dots: TrajectoryPoint[] = [{ ...points[0] }];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len === 0) continue;
    let d = spacing - carry;
    while (d <= len + 1e-9) {
      const t = d / len;
      dots.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      d += spacing;
    }
    carry = len - (d - spacing);
  }
  // The last dot is the last sample: a path that is not a multiple of the spacing gets its end point appended; a residual under
  // END_SNAP px (the last dot would sit on top of it) moves the last dot onto the end point instead.
  const end = points[points.length - 1];
  const tail = dots[dots.length - 1];
  const residual = Math.hypot(end.x - tail.x, end.y - tail.y);
  if (residual > 1e-6) {
    if (residual < END_SNAP && dots.length > 1) dots[dots.length - 1] = { ...end };
    else dots.push({ ...end });
  }
  return dots;
}

/** A residual shorter than this does not get a dot of its own (the dots are about 10 px across). */
const END_SNAP = 3;

/** The read-only hook field for a path: null for an empty path (never reads `points[0]`), else the point count and copies of the ends. */
export function trajectoryInfoOf(points: readonly TrajectoryPoint[], visible: boolean): { points: number; visible: boolean; first: TrajectoryPoint; last: TrajectoryPoint } | null {
  if (points.length === 0) return null;
  return { points: points.length, visible, first: { ...points[0] }, last: { ...points[points.length - 1] } };
}

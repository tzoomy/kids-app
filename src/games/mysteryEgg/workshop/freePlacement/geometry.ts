// Free placement: convex shapes and SAT overlap with penetration depth. Pure TS, no Phaser.
// Spec: docs/specs/workshop-free-placement.md (AC-04).

export interface Point {
  x: number;
  y: number;
}

/** A convex polygon (points relative to the shape's position, any winding) or a circle (centred on the position). */
export type Shape = { kind: 'poly'; points: readonly Point[] } | { kind: 'circle'; r: number };

/** A shape at a world position. */
export interface Placed {
  shape: Shape;
  at: Point;
}

export interface Box {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** A w x h rectangle centred on its position. */
export function rectShape(w: number, h: number): Shape {
  const hw = w / 2;
  const hh = h / 2;
  return { kind: 'poly', points: [{ x: -hw, y: -hh }, { x: hw, y: -hh }, { x: hw, y: hh }, { x: -hw, y: hh }] };
}

/** A w x h rectangle turned by `angle` (rad) about its centre. */
export function rotatedRectShape(w: number, h: number, angle: number): Shape {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const base = rectShape(w, h) as { points: readonly Point[] };
  return { kind: 'poly', points: base.points.map((p) => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c })) };
}

export function worldPoints(p: Placed): Point[] {
  if (p.shape.kind !== 'poly') return [];
  return p.shape.points.map((q) => ({ x: q.x + p.at.x, y: q.y + p.at.y }));
}

export function boundingBox(p: Placed): Box {
  if (p.shape.kind === 'circle') return { minX: p.at.x - p.shape.r, maxX: p.at.x + p.shape.r, minY: p.at.y - p.shape.r, maxY: p.at.y + p.shape.r };
  const pts = worldPoints(p);
  return {
    minX: Math.min(...pts.map((q) => q.x)),
    maxX: Math.max(...pts.map((q) => q.x)),
    minY: Math.min(...pts.map((q) => q.y)),
    maxY: Math.max(...pts.map((q) => q.y)),
  };
}

function normals(pts: readonly Point[]): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len === 0) continue;
    out.push({ x: -(b.y - a.y) / len, y: (b.x - a.x) / len });
  }
  return out;
}

function projectPoly(pts: readonly Point[], axis: Point): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const p of pts) {
    const d = p.x * axis.x + p.y * axis.y;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

function projectCircle(c: Point, r: number, axis: Point): [number, number] {
  const d = c.x * axis.x + c.y * axis.y;
  return [d - r, d + r];
}

const finite = (n: number): boolean => Number.isFinite(n);

/** A usable shape at a finite position: a polygon with at least 3 finite points, or a circle with a finite positive radius. */
export function isValidPlaced(p: Placed): boolean {
  if (!finite(p.at.x) || !finite(p.at.y)) return false;
  if (p.shape.kind === 'circle') return finite(p.shape.r) && p.shape.r > 0;
  return p.shape.points.length >= 3 && p.shape.points.every((q) => finite(q.x) && finite(q.y));
}

/** The shape's smallest width: over every edge normal of a polygon, the extent of its projection; a circle's diameter. */
export function thinnestDimension(shape: Shape): number {
  if (shape.kind === 'circle') return shape.r * 2;
  let best = Infinity;
  for (const axis of normals(shape.points)) {
    const [min, max] = projectPoly(shape.points, axis);
    best = Math.min(best, max - min);
  }
  return best;
}

/**
 * Penetration depth of two convex shapes: the smallest push-out distance (SAT), or 0 when they are apart or only touch.
 * Resting contact therefore reads as 0 and a tiny overlap as a tiny depth; callers apply their own tolerance.
 * Invalid input (a NaN or infinite coordinate, an empty or degenerate polygon) is never read as clear: it returns Infinity.
 */
export function overlapDepth(a: Placed, b: Placed): number {
  if (!isValidPlaced(a) || !isValidPlaced(b)) return Number.POSITIVE_INFINITY;
  if (a.shape.kind === 'circle' && b.shape.kind === 'circle') {
    return Math.max(0, a.shape.r + b.shape.r - Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y));
  }
  if (a.shape.kind === 'circle') return overlapDepth(b, a);
  const pa = worldPoints(a);
  const axes = normals(pa);
  let circle: { c: Point; r: number } | null = null;
  let pb: Point[] = [];
  if (b.shape.kind === 'circle') {
    circle = { c: b.at, r: b.shape.r };
    // The axis from the circle to the nearest polygon vertex handles the vertex region.
    let best = Infinity;
    let near = pa[0];
    for (const p of pa) {
      const d = Math.hypot(p.x - b.at.x, p.y - b.at.y);
      if (d < best) {
        best = d;
        near = p;
      }
    }
    if (best > 0) axes.push({ x: (near.x - b.at.x) / best, y: (near.y - b.at.y) / best });
  } else {
    pb = worldPoints(b);
    axes.push(...normals(pb));
  }
  let depth = Infinity;
  for (const axis of axes) {
    const [minA, maxA] = projectPoly(pa, axis);
    const [minB, maxB] = circle ? projectCircle(circle.c, circle.r, axis) : projectPoly(pb, axis);
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) return 0;
    if (overlap < depth) depth = overlap;
  }
  return Number.isFinite(depth) ? depth : 0;
}

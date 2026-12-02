// Bell sensors (lib4 bell(), the former l20World.ts @ fc03542 goals): the static sensor circle the world creates at release, and the
// per-step hit test.
// Not a build part: sensors come from def.sensors. Pure TS, no Phaser.
import { BELL } from '../engine/materials';
import type { WorkshopBody, WorkshopMatter } from '../engine/matter';

export interface BellSensorDef {
  id: string;
  at: { x: number; y: number };
  r?: number;
  minSpeed?: number;
  minAngular?: number;
  /** 'overlap' (default): the body overlaps the sensor circle (`Collision.collides`). 'distance': the body's centre is closer than `reach` to `at` (L1 / RunWatcher). */
  mode?: 'overlap' | 'distance';
  /** Distance mode only: the strict reach in px (centre to centre). */
  reach?: number;
}

export interface BellSensor {
  readonly id: string;
  /** The static sensor circle; null for a distance sensor (no Matter body at all, so it cannot touch the engine's pair/contact bookkeeping: L1 = Machine). */
  readonly body: WorkshopBody | null;
  readonly minSpeed: number;
  readonly minAngular: number;
  readonly at: { x: number; y: number };
  /** Set only for a distance sensor: the strict centre-to-centre reach. */
  readonly reach: number | null;
  /** Step of the first hit (a bell records only its first hit), and the label of the body that rang it. */
  hit: number | null;
  by: string | null;
}

/** Adds the static sensor to the world (call at release, in def order); a distance sensor adds no body. */
export function createBellSensor(M: WorkshopMatter, world: unknown, def: BellSensorDef): BellSensor {
  if (def.mode === 'distance' && def.reach === undefined) throw new Error(`bell sensor "${def.id}": mode "distance" needs a reach`);
  let body: WorkshopBody | null = null;
  if (def.mode !== 'distance') {
    body = M.Bodies.circle(def.at.x, def.at.y, def.r ?? BELL.r, { isStatic: true, isSensor: true });
    M.Composite.add(world, body);
  }
  return {
    id: def.id,
    body,
    minSpeed: def.minSpeed ?? BELL.minSpeed,
    minAngular: def.minAngular ?? BELL.minAngular,
    at: { x: def.at.x, y: def.at.y },
    reach: def.mode === 'distance' ? (def.reach ?? null) : null,
    hit: null,
    by: null,
  };
}

/**
 * The first moving body (in the given order, i.e. `Composite.allBodies` order of the non-static bodies) that overlaps the sensor (a distance sensor: whose centre is within its reach), or
 * null. Bodies under minSpeed AND under minAngular are skipped. `Collision.collides` ignores collision filters.
 */
export function bellHitBy(M: WorkshopMatter, bell: BellSensor, dynamics: readonly WorkshopBody[]): WorkshopBody | null {
  for (const b of dynamics) {
    if (b.speed < bell.minSpeed && b.angularSpeed < bell.minAngular) continue;
    if (bell.reach !== null) {
      if (Math.hypot(b.position.x - bell.at.x, b.position.y - bell.at.y) < bell.reach) return b;
      continue;
    }
    if (bell.body === null) continue;
    const c = M.Collision.collides(bell.body, b);
    if (c && c.collided) return b;
  }
  return null;
}

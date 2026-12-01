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
}

export interface BellSensor {
  readonly id: string;
  readonly body: WorkshopBody;
  readonly minSpeed: number;
  readonly minAngular: number;
  /** Step of the first hit (a bell records only its first hit), and the label of the body that rang it. */
  hit: number | null;
  by: string | null;
}

/** Adds the static sensor to the world (call at release, in def order). */
export function createBellSensor(M: WorkshopMatter, world: unknown, def: BellSensorDef): BellSensor {
  const body = M.Bodies.circle(def.at.x, def.at.y, def.r ?? BELL.r, { isStatic: true, isSensor: true });
  M.Composite.add(world, body);
  return { id: def.id, body, minSpeed: def.minSpeed ?? BELL.minSpeed, minAngular: def.minAngular ?? BELL.minAngular, hit: null, by: null };
}

/**
 * The first moving body (in the given order, i.e. `Composite.allBodies` order of the non-static bodies) that overlaps the sensor, or
 * null. Bodies under minSpeed AND under minAngular are skipped. `Collision.collides` ignores collision filters.
 */
export function bellHitBy(M: WorkshopMatter, bell: BellSensor, dynamics: readonly WorkshopBody[]): WorkshopBody | null {
  for (const b of dynamics) {
    if (b.speed < bell.minSpeed && b.angularSpeed < bell.minAngular) continue;
    const c = M.Collision.collides(bell.body, b);
    if (c && c.collided) return b;
  }
  return null;
}

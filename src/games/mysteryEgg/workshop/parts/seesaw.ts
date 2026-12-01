// Part `seesaw` (lib4 seesaw(), the former l20World.ts @ fc03542): one compound body pinned at its pivot by a length-0, stiffness-1
// constraint, starting
// right-end-down on a ledge. Pure TS, no Phaser. Not jittered.
// Params: { pivot: Point; armLeft; armRight; thickness; ledgeTop; density? (default MATERIALS.seesaw.density 0.001) }.
// Rest angle = asin(min(0.99, (ledgeTop - pivot.y) / armRight)) (L20: asin(68/160)). Body friction/restitution: MATERIALS.seesaw.
// Label: 'seesaw' (the L20 goal reads bell:morning:seesaw). Handle bodies: { seesaw }.
// Optional `hitEvent: { by, id }`: emits `id` once, the first time a collisionStart pair joins the seesaw and the body labelled `by`
// (L20: { by: 'sandbag', id: 'sandbag:hit-seesaw' }, for sound; = L20World's collision listener, not gated on the run state).
import { z } from 'zod';
import { MATERIALS } from '../engine/materials';
import type { PartFactory } from '../engine/partTypes';

const point = z.object({ x: z.number(), y: z.number() });
const seesawParams = z.object({
  pivot: point,
  armLeft: z.number().positive(),
  armRight: z.number().positive(),
  thickness: z.number().positive(),
  ledgeTop: z.number(),
  density: z.number().positive().default(MATERIALS.seesaw.density ?? 0.001),
  hitEvent: z.object({ by: z.string(), id: z.string() }).optional(),
});
export type SeesawParams = z.infer<typeof seesawParams>;

export const seesawRestAngle = (p: Pick<SeesawParams, 'pivot' | 'armRight' | 'ledgeTop'>): number =>
  Math.asin(Math.min(0.99, (p.ledgeTop - p.pivot.y) / p.armRight));

export const seesawFactory: PartFactory<SeesawParams> = {
  kind: 'seesaw',
  params: seesawParams,
  build(ctx, inst) {
    const { M, world } = ctx;
    const p = inst.params;
    const { pivot } = p;
    const len = p.armLeft + p.armRight;
    const cx = pivot.x + (p.armRight - p.armLeft) / 2;
    const plank = M.Bodies.rectangle(cx, pivot.y, len, p.thickness, { density: p.density });
    const seesaw = M.Body.create({ parts: [plank], friction: MATERIALS.seesaw.friction, restitution: MATERIALS.seesaw.restitution });
    M.Body.rotate(seesaw, seesawRestAngle(p), { x: pivot.x, y: pivot.y });
    M.Composite.add(world, seesaw);
    M.Composite.add(
      world,
      M.Constraint.create({
        pointA: { x: pivot.x, y: pivot.y },
        bodyB: seesaw,
        pointB: { x: pivot.x - seesaw.position.x, y: pivot.y - seesaw.position.y },
        length: 0,
        stiffness: 1,
      }),
    );
    seesaw.label = 'seesaw';
    const hit = p.hitEvent;
    let hitDone = false;
    return {
      bodies: { seesaw },
      onCollision: hit
        ? (sctx, a, b) => {
            if (hitDone) return;
            const has = (l: string): boolean => a === l || b === l;
            if (has(hit.by) && has('seesaw')) {
              hitDone = true;
              sctx.emit(hit.id);
            }
          }
        : undefined,
    };
  },
};

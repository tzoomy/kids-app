// Part `heavyBall` (lib4 heavyBall(), the former l20World.ts @ fc03542 sandbag / lantern): a hanging circle whose density comes from a
// nominal mass.
// Pure TS, no Phaser. Params: { x, y, mass, r }. Jitter: x then y. Material: MATERIALS.hanging + density densityForMass(mass, r).
// Label: the instance id (L20: 'sandbag', 'lantern'). Handle bodies: { [id]: body }. A rope part hangs it (parts/rope.ts).
// Optional `landEvent: { id, belowY }`: emits `id` once, the first time a collisionStart pair involves this body while the run is
// running and the body's centre is below `belowY` (L20 lantern: { id: 'lantern:floor', belowY: 500 }, = L20World's listener).
import { z } from 'zod';
import { markBall } from '../engine/balls';
import { MATERIALS, densityForMass } from '../engine/materials';
import type { PartFactory } from '../engine/partTypes';

const heavyBallParams = z.object({
  x: z.number(),
  y: z.number(),
  mass: z.number().positive(),
  r: z.number().positive(),
  landEvent: z.object({ id: z.string(), belowY: z.number() }).optional(),
});
export type HeavyBallParams = z.infer<typeof heavyBallParams>;

export const heavyBallFactory: PartFactory<HeavyBallParams> = {
  kind: 'heavyBall',
  params: heavyBallParams,
  build(ctx, inst) {
    const p = inst.params;
    const x = ctx.j(p.x);
    const y = ctx.j(p.y);
    const b = ctx.M.Bodies.circle(x, y, p.r, { ...MATERIALS.hanging, density: densityForMass(p.mass, p.r) });
    b.label = inst.id;
    markBall(b, { r: p.r }); // lib4 heavyBall() pushes to this.balls too (side data only, engine/balls.ts)
    ctx.M.Composite.add(ctx.world, b);
    const land = p.landEvent;
    let landed = false;
    return {
      bodies: { [inst.id]: b },
      onCollision: land
        ? (sctx, la, lb) => {
            if (landed || !sctx.running) return;
            if ((la === inst.id || lb === inst.id) && b.position.y > land.belowY) {
              landed = true;
              sctx.emit(land.id);
            }
          }
        : undefined,
    };
  },
};

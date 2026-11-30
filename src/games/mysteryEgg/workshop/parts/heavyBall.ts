// Part `heavyBall` (lib4 heavyBall(), l20World sandbag / lantern): a hanging circle whose density comes from a nominal mass.
// Pure TS, no Phaser. Params: { x, y, mass, r }. Jitter: x then y. Material: MATERIALS.hanging + density densityForMass(mass, r).
// Label: the instance id (L20: 'sandbag', 'lantern'). Handle bodies: { [id]: body }. A rope part hangs it (parts/rope.ts).
import { z } from 'zod';
import { MATERIALS, densityForMass } from '../engine/materials';
import type { PartFactory } from '../engine/partTypes';

const heavyBallParams = z.object({
  x: z.number(),
  y: z.number(),
  mass: z.number().positive(),
  r: z.number().positive(),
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
    ctx.M.Composite.add(ctx.world, b);
    return { bodies: { [inst.id]: b } };
  },
};

// Part `book` (levels.cjs X.L9 inline: `Bodies.rectangle(w.j(700), 540-38.5, 56, 76, {friction 0.3, frictionStatic 0.8, density 0.004,
// restitution 0})`): a dynamic box in MATERIALS.book. Pure TS, no Phaser. Params: { x, y (centre; L9 passes 540 - 38.5 = 501.5, half a
// pixel above the shelf), w? = 56, h? = 76 }. Jitter: x only. Label: the instance id (L9: 'book', the bell must be rung `by` it).
// Handle bodies: { [id]: body }.
import { z } from 'zod';
import { MATERIALS } from '../engine/materials';
import type { PartFactory } from '../engine/partTypes';

const bookParams = z.object({
  x: z.number(),
  y: z.number(),
  w: z.number().positive().default(56),
  h: z.number().positive().default(76),
});
export type BookParams = z.infer<typeof bookParams>;

export const bookFactory: PartFactory<BookParams> = {
  kind: 'book',
  params: bookParams,
  build(ctx, inst) {
    const p = inst.params;
    const b = ctx.M.Bodies.rectangle(ctx.j(p.x), p.y, p.w, p.h, { ...MATERIALS.book });
    b.label = inst.id;
    ctx.M.Composite.add(ctx.world, b);
    return { bodies: { [inst.id]: b } };
  },
};

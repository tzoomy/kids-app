// Part `ramp` (lib4 ramp(), the former l20World.ts @ fc03542 R1): a static polygon placed at a socket. Pure TS, no Phaser.
// Params: { x, y, polygon?: Point[] (default: the live RAMP_POLY from layout.ts, same as lib4 `RAMP`) }. Variant 'down-right'
// (default) uses the polygon as is; 'down-left' mirrors it in x. Jitter: x then y. Body: Bodies.fromVertices at (x, y) + the
// polygon's centre, staticWood. The Matter label is left at its default (L20World does not label the ramp). Handle bodies: { ramp }.
import { z } from 'zod';
import { RAMP_POLY } from '../../layout';
import { MATERIALS } from '../engine/materials';
import type { PartFactory } from '../engine/partTypes';

const point = z.object({ x: z.number(), y: z.number() });
const rampParams = z.object({
  x: z.number(),
  y: z.number(),
  polygon: z.array(point).min(3).default(() => RAMP_POLY.map((p) => ({ x: p.x, y: p.y }))),
});
export type RampParams = z.infer<typeof rampParams>;
export type RampVariant = 'down-right' | 'down-left';

export const rampFactory: PartFactory<RampParams> = {
  kind: 'ramp',
  params: rampParams,
  build(ctx, inst) {
    const p = inst.params;
    if (inst.variant !== undefined && inst.variant !== 'down-right' && inst.variant !== 'down-left') {
      throw new Error(`ramp "${inst.id}": unknown variant "${inst.variant}"`);
    }
    const flip = inst.variant === 'down-left';
    // Draw order x then y (l20World: j(R1.x), j(R1.y)), before the polygon is built.
    const x = ctx.j(p.x);
    const y = ctx.j(p.y);
    const verts = p.polygon.map((v) => ({ x: flip ? -v.x : v.x, y: v.y }));
    const c = ctx.M.Vertices.centre(verts);
    const ramp = ctx.M.Bodies.fromVertices(x + c.x, y + c.y, [verts], { ...MATERIALS.staticWood });
    ctx.M.Composite.add(ctx.world, ramp);
    return { bodies: { ramp } };
  },
};

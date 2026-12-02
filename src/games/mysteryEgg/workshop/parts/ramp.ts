// Part `ramp` (lib4 ramp(), the former l20World.ts @ fc03542 R1): a static polygon placed at a socket. Pure TS, no Phaser.
// Params: { x, y, polygon?: Point[] (default: the live RAMP_POLY from layout.ts, same as lib4 `RAMP`) }. Variant 'down-right'
// (default) uses the polygon as is; 'down-left' mirrors it in x. Jitter: x then y. Body: Bodies.fromVertices at (x, y) + the
// polygon's centre, staticWood. A Placement entry may carry a free pose `at` and an `angle` (degrees, clockwise): see build(). With 'down-left' plus an angle the polygon is mirrored in x first, then rotated clockwise about the art centre. The Matter label is left at its default (L20World does not label the ramp). Handle bodies: { ramp }.
import { z } from 'zod';
import { RAMP_POLY } from '../../layout';
import { MATERIALS } from '../engine/materials';
import type { PartFactory } from '../engine/partTypes';

const point = z.object({ x: z.number(), y: z.number() });
const rampParams = z.object({
  x: z.number(),
  y: z.number(),
  polygon: z.array(point).min(3).default(() => RAMP_POLY.map((p) => ({ x: p.x, y: p.y }))),
  /** A fixed (unsocketed) ramp that points down-left (the L3 ramp B, lib4 `ramp(x, y, true)`); a socketed ramp takes its facing from the variant. */
  flip: z.boolean().default(false),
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
    const flip = inst.variant === 'down-left' || (inst.variant === undefined && p.flip);
    // Draw order x then y (l20World: j(R1.x), j(R1.y)), before the polygon is built.
    // A free pose (`inst.at`, from the Placement entry) replaces the params position as the unjittered base; the draws are the same.
    const x = ctx.j(inst.at?.x ?? p.x);
    const y = ctx.j(inst.at?.y ?? p.y);
    let verts = p.polygon.map((v) => ({ x: flip ? -v.x : v.x, y: v.y }));
    if (typeof inst.angle === 'number' && inst.angle !== 0) {
      // Clockwise degrees about the art centre, like Machine.placeRampAt (x cos - y sin, x sin + y cos).
      const rad = (inst.angle * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      verts = verts.map((v) => ({ x: v.x * cos - v.y * sin, y: v.x * sin + v.y * cos }));
    }
    const c = ctx.M.Vertices.centre(verts);
    const ramp = ctx.M.Bodies.fromVertices(x + c.x, y + c.y, [verts], { ...MATERIALS.staticWood });
    ctx.M.Composite.add(ctx.world, ramp);
    return { bodies: { ramp } };
  },
};

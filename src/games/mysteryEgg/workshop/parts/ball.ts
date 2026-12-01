// Part `ball`: the start object (lib4 ball(), the former l20World.ts @ fc03542 release()). Pure TS, no Phaser.
// Params: { x, y, kind?: 'std' | 'light' | 'heavy' (default 'std'), jitter?: boolean (default true: x then y are jittered, as the
// L20 ball), label?: string (default: the instance id, e.g. 'std' → events `bell:<sensor>:std`) }.
// The start velocity (def.start.velocity) is set by the world after build. Handle bodies: { ball }.
import { z } from 'zod';
import { markBall } from '../engine/balls';
import { BALL_KINDS, MATERIALS } from '../engine/materials';
import type { PartFactory } from '../engine/partTypes';

const ballParams = z.object({
  x: z.number(),
  y: z.number(),
  kind: z.enum(['std', 'light', 'heavy']).default('std'),
  jitter: z.boolean().default(true),
  label: z.string().optional(),
});
export type BallParams = z.infer<typeof ballParams>;

export const ballFactory: PartFactory<BallParams> = {
  kind: 'ball',
  params: ballParams,
  build(ctx, inst) {
    const p = inst.params;
    const k = BALL_KINDS[p.kind];
    // Draw order x then y (the sim's j(x), j(y)).
    const x = p.jitter ? ctx.j(p.x) : p.x;
    const y = p.jitter ? ctx.j(p.y) : p.y;
    const ball = ctx.M.Bodies.circle(x, y, k.r, { ...MATERIALS.ball, density: k.density });
    ball.label = p.label ?? inst.id;
    markBall(ball, { r: k.r, kind: p.kind }); // side data only (engine/balls.ts): spring / basket / pulley read it
    ctx.M.Composite.add(ctx.world, ball);
    return { bodies: { ball } };
  },
};

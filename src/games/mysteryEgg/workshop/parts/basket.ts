// Part `basket` (lib4 basket(), lib4.cjs l.31-34): an open-top static box and an interior test that counts BALLS ONLY (the sim
// loops `this.balls`: ball and heavyBall bodies, engine/balls.ts; a domino, book, balloon or seesaw never counts). Pure TS, no Phaser.
// Params: { x0, x1, top, bottom? = 700, wall? = 12 } (lib4 defaults). Not jittered.
// Build order (= lib4): left wall box(x0-wall, top, x0, bottom), right wall box(x1, top, x1+wall, bottom), floor
// box(x0-wall, bottom-wall, x1+wall, bottom), all staticWood (ctx.addStatic).
// Observer (phase c; the sim's hook runs before Engine.update like every phase a-c): the first ball whose centre is strictly
// inside x0 < x < x1, top < y < bottom records the hit and emits `basket:<id>:<label>` once. Handle bodies: { left, right, floor };
// `hit` (step) / `by` (label) / `hitBody` are read by the pulley (L16/L19).
import { z } from 'zod';
import { ballsIn } from '../engine/balls';
import type { WorkshopBody } from '../engine/matter';
import type { PartFactory, PartHandle } from '../engine/partTypes';

const basketParams = z.object({
  x0: z.number(),
  x1: z.number(),
  top: z.number(),
  bottom: z.number().default(700), // lib4 l.31 bottom=700
  wall: z.number().positive().default(12), // lib4 l.31 wall=12 (L12 / L16 / L19 pass 10, L21 8)
});
export type BasketParams = z.infer<typeof basketParams>;

export interface BasketHandle extends PartHandle {
  readonly hit: number | null;
  readonly by: string | null;
  readonly hitBody: WorkshopBody | null;
}

export const basketFactory: PartFactory<BasketParams> = {
  kind: 'basket',
  params: basketParams,
  build(ctx, inst): BasketHandle {
    const { x0, x1, top, bottom, wall } = inst.params;
    const left = ctx.addStatic({ x0: x0 - wall, y0: top, x1: x0, y1: bottom });
    const right = ctx.addStatic({ x0: x1, y0: top, x1: x1 + wall, y1: bottom });
    const floor = ctx.addStatic({ x0: x0 - wall, y0: bottom - wall, x1: x1 + wall, y1: bottom });
    let hit: number | null = null;
    let hitBody: WorkshopBody | null = null;
    return {
      bodies: { left, right, floor },
      get hit() { return hit; },
      get by() { return hitBody?.label ?? null; },
      get hitBody() { return hitBody; },
      observe(sctx) {
        if (hit !== null) return;
        for (const b of ballsIn(sctx.M.Composite.allBodies(sctx.world))) {
          const p = b.position;
          if (p.x > x0 && p.x < x1 && p.y > top && p.y < bottom) {
            hit = sctx.n;
            hitBody = b;
            sctx.emit(`basket:${inst.id}:${b.label}`);
            return;
          }
        }
      },
    };
  },
};

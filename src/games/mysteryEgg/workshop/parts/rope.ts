// Part `rope` (levels.cjs L14/L20, the former l20World.ts @ fc03542 ropes A/B): a constraint from a ceiling anchor to a hanging body.
// Pure TS, no Phaser.
// Params: { anchor: Point; body: string (instance id = Matter label of the hanging part, built earlier in def order); length;
// jitterAnchor: boolean (default false) }. Only anchor.x is jittered, and only when jitterAnchor (L20: rope A yes, rope B no); the
// draw happens when the rope is built. Stiffness ROPE_STIFFNESS. The handle has no bodies; `constraint` is the live constraint (null
// once cut) and `remove()` cuts it (the lever's snip target).
import { z } from 'zod';
import { ROPE_STIFFNESS } from '../engine/materials';
import type { WorkshopConstraint } from '../engine/matter';
import type { PartFactory, PartHandle } from '../engine/partTypes';

const ropeParams = z.object({
  anchor: z.object({ x: z.number(), y: z.number() }),
  body: z.string(),
  length: z.number().positive(),
  jitterAnchor: z.boolean().default(false),
});
export type RopeParams = z.infer<typeof ropeParams>;

export interface RopeHandle extends PartHandle {
  /** The rope constraint while attached, null once cut. */
  readonly constraint: WorkshopConstraint | null;
  remove(name?: string): void;
}

export const ropeFactory: PartFactory<RopeParams> = {
  kind: 'rope',
  params: ropeParams,
  build(ctx, inst): RopeHandle {
    const { M, world } = ctx;
    const p = inst.params;
    // BuildCtx has no handle lookup: the hanging part is found by its label (= its instance id), the last match in the world.
    const hung = M.Composite.allBodies(world).filter((b) => b.label === p.body).pop();
    if (!hung) throw new Error(`rope "${inst.id}": no body labelled "${p.body}" built before it`);
    const ax = p.jitterAnchor ? ctx.j(p.anchor.x) : p.anchor.x;
    let constraint: WorkshopConstraint | null = M.Constraint.create({ pointA: { x: ax, y: p.anchor.y }, bodyB: hung, length: p.length, stiffness: ROPE_STIFFNESS });
    M.Composite.add(world, constraint);
    return {
      bodies: {},
      get constraint() {
        return constraint;
      },
      remove() {
        if (!constraint) return;
        M.Composite.remove(world, constraint);
        constraint = null;
      },
    };
  },
};

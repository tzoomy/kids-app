// Part `fan` (docs/specs/workshop-levels/parts-fan.md): a static fan housing that blows balls sideways. Pure TS, no Phaser.
// Params: { x, y (the housing centre, = the art centre), flip? = false, reach? = FAN.reach, halfHeight? = FAN.halfHeight,
// strength? = FAN.strength }. The art (ws-fan) faces left, so an unflipped fan blows left; `flip` (a fixed fan) or the socket variant
// 'left' / 'right' (a kid-placed fan, the variant wins over the param) sets the direction. No jitter draw.
// Body: the static housing Bodies.rectangle(x, y, FAN.body.w, FAN.body.h) in staticWood, label = the instance id.
// Air box: from the housing's front edge, `reach` px in the blow direction, `halfHeight` px above and below the head line y + FAN.headDy.
// Mechanism (phase a): every ball (engine/balls.ts, creation order) whose centre is inside the air box gets a horizontal push
// Body.applyForce(b, b.position, (dir * mass * g.scale * strength, 0)): a sideways acceleration of `strength` x gravity. No event.
// Like every behaviour it does not run during settle. Handle bodies: { fan }.
import { z } from 'zod';
import { ballsIn } from '../engine/balls';
import { MATERIALS } from '../engine/materials';
import type { PartFactory, PartHandle } from '../engine/partTypes';

export const FAN = Object.freeze({
  /** The housing body (the ws-fan art is 98x160 at display size). */
  body: Object.freeze({ w: 70, h: 140 }),
  /** The head (blade) centre relative to the housing centre. */
  headDy: -25,
  reach: 320,
  halfHeight: 70,
  /** The push as a fraction of gravity. */
  strength: 2,
});

export type FanVariant = 'left' | 'right';

const fanParams = z.object({
  x: z.number(),
  y: z.number(),
  /** A fixed fan that blows right (the art faces left); a socketed fan takes its direction from the variant. */
  flip: z.boolean().default(false),
  reach: z.number().positive().default(FAN.reach),
  halfHeight: z.number().positive().default(FAN.halfHeight),
  strength: z.number().min(0).default(FAN.strength),
});
export type FanParams = z.infer<typeof fanParams>;

/** The fan's air box in world px (for tests and drawing). */
export function fanAirBox(p: FanParams, dir: 1 | -1): { x0: number; x1: number; y0: number; y1: number } {
  const front = p.x + (dir * FAN.body.w) / 2;
  const far = front + dir * p.reach;
  const cy = p.y + FAN.headDy;
  return { x0: Math.min(front, far), x1: Math.max(front, far), y0: cy - p.halfHeight, y1: cy + p.halfHeight };
}

export const fanFactory: PartFactory<FanParams> = {
  kind: 'fan',
  params: fanParams,
  build(ctx, inst): PartHandle {
    const { M } = ctx;
    const p = inst.params;
    if (inst.variant !== undefined && inst.variant !== 'left' && inst.variant !== 'right') {
      throw new Error(`fan "${inst.id}": unknown variant "${inst.variant}"`);
    }
    const right = inst.variant === undefined ? p.flip : inst.variant === 'right';
    const dir: 1 | -1 = right ? 1 : -1;
    const fan = M.Bodies.rectangle(p.x, p.y, FAN.body.w, FAN.body.h, { ...MATERIALS.staticWood });
    fan.label = inst.id;
    M.Composite.add(ctx.world, fan);
    const air = fanAirBox(p, dir);
    return {
      bodies: { fan },
      mechanism(sctx) {
        const g = sctx.gravity;
        for (const b of ballsIn(sctx.M.Composite.allBodies(sctx.world))) {
          const { x, y } = b.position;
          if (x < air.x0 || x > air.x1 || y < air.y0 || y > air.y1) continue;
          sctx.M.Body.applyForce(b, b.position, { x: dir * b.mass * g.scale * p.strength, y: 0 });
        }
      },
    };
  },
};

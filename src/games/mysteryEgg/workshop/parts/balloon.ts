// Part `balloon` (lib4 balloon(), lib4.cjs l.50-52): a light dynamic circle with a scripted lift. Pure TS, no Phaser.
// Params: { x, y, r? = 30, lift? = 0.9, air? = 0.05 (frictionAir; L10 and L15 pass 0.03), held? = false } (BALLOON_DEFAULTS).
// Jitter: x then y. Body: Bodies.circle(x, y, r, balloon material with frictionAir = air), label = the instance id ('red', 'blue').
// Not a ball (engine/balls.ts): springs and baskets ignore it, zones and bells see it.
// Mechanism (phase a): while held, Body.setPosition(b, its own position) and Body.setVelocity(b, 0) (lib4 l.52 exactly; the
// setPosition is a no-op, so a held balloon only stays put on a support: in mid-air it sinks g * dt² per step, as in the sim);
// otherwise Body.applyForce(b, b.position, (0, -mass * g.y * g.scale * (1 + lift))), a net upward acceleration of lift * g.
// Like every behaviour it does not run during settle (L15's held balloons fall onto the floor there, as in the sim).
// Handle bodies: { [id]: body }; `held` and `release()` (the lever `release` cord target, levels.cjs L15 `red.held = false`).
import { z } from 'zod';
import { BALLOON_DEFAULTS, MATERIALS } from '../engine/materials';
import type { PartFactory, PartHandle } from '../engine/partTypes';

const balloonParams = z.object({
  x: z.number(),
  y: z.number(),
  r: z.number().positive().default(BALLOON_DEFAULTS.r),
  lift: z.number().default(BALLOON_DEFAULTS.lift),
  air: z.number().min(0).default(BALLOON_DEFAULTS.frictionAir),
  held: z.boolean().default(false),
});
export type BalloonParams = z.infer<typeof balloonParams>;

export interface BalloonHandle extends PartHandle {
  readonly held: boolean;
  release(): void;
}

export const balloonFactory: PartFactory<BalloonParams> = {
  kind: 'balloon',
  params: balloonParams,
  build(ctx, inst): BalloonHandle {
    const { M } = ctx;
    const p = inst.params;
    const x = ctx.j(p.x);
    const y = ctx.j(p.y);
    const b = M.Bodies.circle(x, y, p.r, { ...MATERIALS.balloon, frictionAir: p.air });
    b.label = inst.id;
    M.Composite.add(ctx.world, b);
    let held = p.held;
    return {
      bodies: { [inst.id]: b },
      get held() { return held; },
      release() { held = false; },
      mechanism(sctx) {
        if (held) {
          sctx.M.Body.setPosition(b, { x: b.position.x, y: b.position.y });
          sctx.M.Body.setVelocity(b, { x: 0, y: 0 });
          return;
        }
        const g = sctx.gravity;
        const f = b.mass * g.y * g.scale * (1 + p.lift);
        sctx.M.Body.applyForce(b, b.position, { x: 0, y: -f });
      },
    };
  },
};

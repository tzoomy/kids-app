// Part `spring` (core.cjs spring(), l.38-42, the TS-aware override of lib4 l.23-28): a scripted spring. Pure TS, no Phaser.
// Params: { x, top, tilt? = 0 (deg, + faces up-right; the levels use -15, 0, 15), e? = SPRING.e 0.95 }. A socket variant 'ne' / 'up'
// / 'nw' (levels.cjs X.L7 / X.L8 / X.L22 names) sets tilt 15 / 0 / -15 over the param. Jitter: x only (core `x = this.j(x)`).
// Body: the static base Bodies.rectangle(x, top + 20, 60, 40) in staticWood (core `this.rect(x, top+20, 60, 40, 0, {})`).
// Mechanism (phase a, = the sim's hook before Engine.update): with a cooldown of 8 steps after a bounce, for every ball
// (engine/balls.ts, creation order) with |dx| <= 34, dy + lookAheadPx(vy, timeScale) > -r - 4 and dy < 10 (dx, dy from (x, top)),
// if vn = v.n < -0.5 (n = (sin tilt, -cos tilt)), v := e * (v - 2 vn n), the cooldown restarts and `bounce:<instance id>` is emitted (params.event overrides the whole id).
// Like the sim, the loop does not stop after a bounce (a second ball in the same step is still tested). Handle bodies: { base }.
// Free pose (a Placement entry's `at` / `angle`, free mode only, AC-31): `at` is the view point, SPRING_VIEW_BELOW_TOP px under the top
// (x = j(at.x), top = at.y - 55); a numeric `angle` is the absolute tilt (degrees, + = up-right), over params and variant. The base
// stays axis-aligned, as with any tilt today. Without at/angle nothing changes.
import { z } from 'zod';
import { lookAheadPx } from '../../physicsConfig';
import { ballInfo, ballsIn } from '../engine/balls';
import { MATERIALS, SPRING } from '../engine/materials';
import { literalEventId } from '../engine/levelDef';
import type { PartFactory } from '../engine/partTypes';

const springParams = z.object({
  x: z.number(),
  top: z.number(),
  tilt: z.number().default(0),
  e: z.number().default(SPRING.e),
  /** Overrides the whole event id (default `bounce:<instance id>`). */
  event: literalEventId.optional(),
});
export type SpringParams = z.infer<typeof springParams>;

/** The board point a spring's view (and its authored socket) sits on, below the spring top (L9-L13: socket.at.y = top + 55). */
export const SPRING_VIEW_BELOW_TOP = 55;

/** Socket variants (levels.cjs X.L7 `ne` / `up` / `nw`) → tilt in degrees. */
export const SPRING_VARIANT_TILT: Readonly<Record<string, number>> = Object.freeze({ ne: 15, up: 0, nw: -15 });

export const springFactory: PartFactory<SpringParams> = {
  kind: 'spring',
  params: springParams,
  build(ctx, inst) {
    const { M } = ctx;
    const p = inst.params;
    let tilt = p.tilt;
    if (inst.variant !== undefined) {
      const t = SPRING_VARIANT_TILT[inst.variant];
      if (t === undefined) throw new Error(`spring "${inst.id}": unknown variant "${inst.variant}"`);
      tilt = t;
    }
    if (typeof inst.angle === 'number') tilt = inst.angle;
    const x = ctx.j(inst.at?.x ?? p.x);
    const top = inst.at ? inst.at.y - SPRING_VIEW_BELOW_TOP : p.top;
    // core.cjs spring() l.39: rect(x, top+20, 60, 40, 0, {}) (the 60x40 base, SPRING.base).
    const base = M.Bodies.rectangle(x, top + SPRING.base.h / 2, SPRING.base.w, SPRING.base.h, { ...MATERIALS.staticWood });
    M.Composite.add(ctx.world, base);
    const th = (tilt * Math.PI) / 180;
    const n = { x: Math.sin(th), y: -Math.cos(th) };
    const e = p.e;
    const eventId = p.event ?? `bounce:${inst.id}`;
    let cool = 0;
    return {
      bodies: { base },
      mechanism(sctx) {
        if (cool > 0) {
          cool--;
          return;
        }
        for (const b of ballsIn(sctx.M.Composite.allBodies(sctx.world))) {
          const r = ballInfo(b)?.r ?? 0;
          const dx = b.position.x - x;
          const dy = b.position.y - top;
          // core.cjs spring() l.41: |dx| <= 34 && dy + max(0, vy) * TS > -r - 4 && dy < 10.
          if (Math.abs(dx) <= SPRING.halfWidth && dy + lookAheadPx(b.velocity.y, sctx.timeScale) > -r - 4 && dy < 10) {
            const v = b.velocity;
            const vn = v.x * n.x + v.y * n.y;
            if (vn < -0.5) {
              sctx.M.Body.setVelocity(b, { x: e * (v.x - 2 * vn * n.x), y: e * (v.y - 2 * vn * n.y) });
              cool = SPRING.cooldown;
              sctx.emit(eventId);
            }
          }
        }
      },
    };
  },
};

// Part `catapult` (core.cjs catapult(), l.32-35): the v4 seesaw with a wider cup (inner cupW) so the r22 bird sits IN the
// cup. Pure TS, no Phaser. Not jittered.
// Params: { pivot: Point; armLeft? = 130; armRight? = 230 (L12 / L18); floorTop? = 700; thickness? = 16; density? = 0.001; cupW? = 56 }.
// Parts in order (core.cjs catapult() l.33): the plank (px + (b - a)/2, py, a + b, th), the inner cup wall (px + b - cupW - 8, py - th/2 - 16, 8, 32),
// the outer cup wall (px + b - 4, same y, 8, 32), all with `density`; compound friction 0.4 / restitution 0 (MATERIALS.seesaw).
// Rest angle phi = asin(min(0.99, (floorTop - 8 - py) / b)), rotated about the pivot, then a length-0 stiffness-1 pin. Label 'catapult'.
// Handle bodies: { catapult }; `phi`, `cupX` = px + b - 4 - 4 - cupW/2 (core.cjs catapult() l.35) and `cupY(r)`, the start y of a ball of radius r in
// the cup (levels.cjs X.L12 `ycup`: py + (cupX - px) tan(phi) - 8 - r - 2). Optional `hitEvent` as the seesaw's.
import { z } from 'zod';
import { MATERIALS } from '../engine/materials';
import type { PartFactory, PartHandle } from '../engine/partTypes';

const point = z.object({ x: z.number(), y: z.number() });
const catapultParams = z.object({
  pivot: point,
  armLeft: z.number().positive().default(130),
  armRight: z.number().positive().default(230),
  floorTop: z.number().default(700),
  thickness: z.number().positive().default(16),
  density: z.number().positive().default(MATERIALS.seesaw.density ?? 0.001),
  cupW: z.number().positive().default(56),
  hitEvent: z.object({ by: z.string(), id: z.string() }).optional(),
});
export type CatapultParams = z.infer<typeof catapultParams>;

export interface CatapultHandle extends PartHandle {
  readonly phi: number;
  readonly cupX: number;
  cupY(r: number): number;
}

export const catapultFactory: PartFactory<CatapultParams> = {
  kind: 'catapult',
  params: catapultParams,
  build(ctx, inst): CatapultHandle {
    const { M, world } = ctx;
    const p = inst.params;
    const { x: px, y: py } = p.pivot;
    const a = p.armLeft;
    const b = p.armRight;
    const th = p.thickness;
    const dens = { density: p.density };
    const len = a + b;
    const cx = px + (b - a) / 2;
    const parts = [
      M.Bodies.rectangle(cx, py, len, th, dens),
      M.Bodies.rectangle(px + b - p.cupW - 8, py - th / 2 - 16, 8, 32, dens),
      M.Bodies.rectangle(px + b - 4, py - th / 2 - 16, 8, 32, dens),
    ];
    const sw = M.Body.create({ parts, friction: MATERIALS.seesaw.friction, restitution: MATERIALS.seesaw.restitution });
    const phi = Math.asin(Math.min(0.99, (p.floorTop - 8 - py) / b));
    M.Body.rotate(sw, phi, { x: px, y: py });
    M.Composite.add(world, sw);
    M.Composite.add(world, M.Constraint.create({ pointA: { x: px, y: py }, bodyB: sw, pointB: { x: px - sw.position.x, y: py - sw.position.y }, length: 0, stiffness: 1 }));
    sw.label = 'catapult';
    const cupX = px + b - 4 - 4 - p.cupW / 2;
    const hit = p.hitEvent;
    let hitDone = false;
    return {
      bodies: { catapult: sw },
      phi,
      cupX,
      cupY: (r) => py + (cupX - px) * Math.tan(phi) - 8 - r - 2,
      onCollision: hit
        ? (sctx, la, lb) => {
            if (hitDone) return;
            const has = (l: string): boolean => la === l || lb === l;
            if (has(hit.by) && has('catapult')) {
              hitDone = true;
              sctx.emit(hit.id);
            }
          }
        : undefined,
    };
  },
};

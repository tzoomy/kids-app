// Parts `tippingTray` and `peg` (levels.cjs X.L19 part 3): the PHYSICAL tray on the lift carriage and the side peg on the rail.
// Pure TS, no Phaser. Not jittered.
// tippingTray params: { x0 (the hinge x, cx0 716); topY (236); length? = 84; thickness? = 10; startBelow? = 20; rise? = 30; drop? = 22
// (L19DROP); peg? = true; and exactly one of speed (px per step) or pulley (a pulley part id) }.
// Build (sim order): the tray Bodies.rectangle(x0 + len/2, cy, len, th, MATERIALS.tray: density 0.01, friction 0.3, category 0x0008 /
// mask 0xFFFF), label 'tray', cy = topY + startBelow; then the hinge constraint (pointA (x0, cy) → tray (-len/2, 0)) and the support
// (pointA (x0 + len, cy) → tray (len/2, 0)), both length 0 / stiffness 1, added together. The sim also builds a 6x8 lip
// (`lipL`) but never adds it to the world, so it is not built here.
// Mechanism (phase a, the sim's hook): while cy > topY - rise, cy -= speed and the hinge anchor follows; the support anchor is at
// cy (+ drop once released); with `peg`, the first step the tray top reaches the peg bottom + 1 (tray.y - th/2 <= topY - 14 + 1) it is
// released and `tipped:<instance id>` is emitted once (the sim records `arrive` there; it emits no event). With `speed` the carriage moves
// from the first run step (the sim's part-3 world starts after the lift); with `pulley` it starts on the step after the pulley's lift event (read through its `liftedAt` handle, not the event id), at
// that pulley's speedPx. Handle bodies: { tray }; `released`, `tippedAt`.
// peg params: { x0, y0, x1, y1 } (trayPegBox gives the X.L19 one): a static staticWood box with PEG_FILTER (category 0x0004, mask
// 0x0008): only the tray hits it, balls pass in front of it (design §6.3). Label: the instance id. Handle bodies: { peg }.
import { z } from 'zod';
import { MATERIALS, PEG_FILTER } from '../engine/materials';
import { literalEventId } from '../engine/levelDef';
import type { WorkshopConstraint } from '../engine/matter';
import type { PartFactory, PartHandle } from '../engine/partTypes';
import type { PulleyHandle } from './pulley';

/** levels.cjs X.L19: the side peg box(cx0 + TL - 14, topY - 14 - 8, cx0 + TL + 4, topY - 14). */
export function trayPegBox(x0: number, topY: number, length = 84): { x0: number; y0: number; x1: number; y1: number } {
  return { x0: x0 + length - 14, y0: topY - 14 - 8, x1: x0 + length + 4, y1: topY - 14 };
}

const tippingTrayParams = z
  .object({
    x0: z.number(),
    topY: z.number(),
    length: z.number().positive().default(84),
    thickness: z.number().positive().default(10),
    startBelow: z.number().default(20),
    rise: z.number().default(30),
    drop: z.number().default(22),
    peg: z.boolean().default(true),
    speed: z.number().positive().optional(),
    pulley: z.string().optional(),
    /** Overrides the whole event id (default `tipped:<instance id>`). */
    event: literalEventId.optional(),
  })
  .refine((p) => (p.speed === undefined) !== (p.pulley === undefined), { message: 'tippingTray needs exactly one of speed or pulley' });
export type TippingTrayParams = z.infer<typeof tippingTrayParams>;

export interface TippingTrayHandle extends PartHandle {
  readonly released: boolean;
  readonly tippedAt: number | null;
}

export const tippingTrayFactory: PartFactory<TippingTrayParams> = {
  kind: 'tippingTray',
  params: tippingTrayParams,
  build(ctx, inst): TippingTrayHandle {
    const { M, world } = ctx;
    const p = inst.params;
    const TL = p.length;
    const cx0 = p.x0;
    const topY = p.topY;
    let cy = topY + p.startBelow;
    const tray = M.Bodies.rectangle(cx0 + TL / 2, cy, TL, p.thickness, { ...MATERIALS.tray });
    tray.label = 'tray'; // fixed label: one tray per level (the X.L19 sim's label)
    M.Composite.add(world, tray);
    const hinge: WorkshopConstraint = M.Constraint.create({ pointA: { x: cx0, y: cy }, bodyB: tray, pointB: { x: -TL / 2, y: 0 }, length: 0, stiffness: 1 });
    const sup: WorkshopConstraint = M.Constraint.create({ pointA: { x: cx0 + TL, y: cy }, bodyB: tray, pointB: { x: TL / 2, y: 0 }, length: 0, stiffness: 1 });
    M.Composite.add(world, [hinge, sup]);
    const eventId = p.event ?? `tipped:${inst.id}`;
    let released = false;
    let tippedAt: number | null = null;
    return {
      bodies: { tray },
      get released() { return released; },
      get tippedAt() { return tippedAt; },
      mechanism(sctx) {
        let v: number | null = p.speed ?? null;
        if (p.pulley !== undefined) {
          const pl = sctx.handle(p.pulley) as PulleyHandle;
          v = pl.liftedAt !== null && sctx.n > pl.liftedAt ? pl.speedPx : null;
        }
        if (v !== null && cy > topY - p.rise) {
          cy -= v;
          hinge.pointA.y = cy;
        }
        sup.pointA.y = cy + (released ? p.drop : 0);
        if (!released && p.peg && tray.position.y - p.thickness / 2 <= topY - 14 + 1) {
          released = true;
          tippedAt = sctx.n;
          sctx.emit(eventId);
        }
      },
    };
  },
};

const pegParams = z.object({ x0: z.number(), y0: z.number(), x1: z.number(), y1: z.number() });
export type PegParams = z.infer<typeof pegParams>;

export const pegFactory: PartFactory<PegParams> = {
  kind: 'peg',
  params: pegParams,
  build(ctx, inst) {
    const { x0, y0, x1, y1 } = inst.params;
    // lib4 box() → rect((x0+x1)/2, (y0+y1)/2, x1-x0, y1-y0, 0, {collisionFilter}) over the staticWood defaults.
    const peg = ctx.M.Bodies.rectangle((x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0, { ...MATERIALS.staticWood, collisionFilter: { ...PEG_FILTER } });
    peg.label = inst.id;
    ctx.M.Composite.add(ctx.world, peg);
    return { bodies: { peg } };
  },
};

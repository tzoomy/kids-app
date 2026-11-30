// Part `dominoRow` (lib4 domino(), l20World dominoes): the fixed dominoes plus the ones the child put in strip slots. Pure TS, no Phaser.
// Params: { fixed: number[]; slots: number[]; tableTop: number; w? = 20; h? = 110; insertAt?: number }. A slot x is placed when the
// placement has socket `slot-<x>`. Creation order (= jitter draw order and observer order): with `insertAt`, it is
// [...fixed[0..insertAt), ...placed (ascending), ...fixed[insertAt..)] (L20: insertAt 2 gives 400, 540, <slots>, 710, 780, 860, 940,
// which is NOT ascending x since slots 460/500 < 540); without it, ascending x over fixed ∪ placed (design §5.1).
// Each domino: Bodies.rectangle(j(x), tableTop - h/2, w, h, domino material), label `dom<x>`. Only x is jittered.
// Observer (phase c): `domino:<x>:fallen` once per domino when |sin(angle)| > 0.866. Handle bodies: { dom<x>: body } in creation order.
import { z } from 'zod';
import { MATERIALS } from '../engine/materials';
import type { WorkshopBody } from '../engine/matter';
import type { PartFactory } from '../engine/partTypes';

const dominoRowParams = z.object({
  fixed: z.array(z.number()),
  slots: z.array(z.number()).default([]),
  tableTop: z.number(),
  w: z.number().positive().default(20),
  h: z.number().positive().default(110),
  insertAt: z.number().int().min(0).optional(),
});
export type DominoRowParams = z.infer<typeof dominoRowParams>;

/** sin(60°): a domino counts as fallen past 60 degrees of tilt (l20World step()). */
export const DOMINO_FALLEN_SIN = 0.866;

/** The creation order for a placement (exported for the scene / hooks). */
export function dominoOrder(p: Pick<DominoRowParams, 'fixed' | 'slots' | 'insertAt'>, placed: (x: number) => boolean): number[] {
  const inSlots = p.slots.filter(placed).sort((a, b) => a - b);
  if (p.insertAt === undefined) return [...p.fixed, ...inSlots].sort((a, b) => a - b);
  return [...p.fixed.slice(0, p.insertAt), ...inSlots, ...p.fixed.slice(p.insertAt)];
}

export const dominoRowFactory: PartFactory<DominoRowParams> = {
  kind: 'dominoRow',
  params: dominoRowParams,
  build(ctx, inst) {
    const p = inst.params;
    const y = p.tableTop - p.h / 2;
    const bodies: Record<string, WorkshopBody> = {};
    const row: WorkshopBody[] = [];
    for (const x of dominoOrder(p, (s) => ctx.placement[`slot-${String(s)}`] !== undefined)) {
      const d = ctx.M.Bodies.rectangle(ctx.j(x), y, p.w, p.h, { ...MATERIALS.domino });
      d.label = `dom${String(x)}`;
      ctx.M.Composite.add(ctx.world, d);
      bodies[d.label] = d;
      row.push(d);
    }
    const fallen = new Set<string>();
    return {
      bodies,
      observe(sctx) {
        for (const d of row) {
          if (fallen.has(d.label)) continue;
          if (Math.abs(Math.sin(d.angle)) > DOMINO_FALLEN_SIN) {
            fallen.add(d.label);
            sctx.emit(`domino:${d.label.slice(3)}:fallen`);
          }
        }
      },
    };
  },
};

// Part `zone` (lib4 zone(), lib4.cjs l.62): an interior test on ANY dynamic body (not only balls), with an optional label filter
// (L18 splash ['bird'], L23 basket ['fish']). No body. Pure TS, no Phaser. Params: { x0, y0, x1, y1, labels?: string[] }.
// Observer (phase c): the first non-static body in `Composite.allBodies` order (the sim's allDyn()) whose label passes the filter and
// whose centre is strictly inside the box records the hit and emits `zone:<id>:<label>` once. Handle: `hit` / `by`.
import { z } from 'zod';
import type { PartFactory, PartHandle } from '../engine/partTypes';

const zoneParams = z.object({
  x0: z.number(),
  y0: z.number(),
  x1: z.number(),
  y1: z.number(),
  labels: z.array(z.string()).optional(),
});
export type ZoneParams = z.infer<typeof zoneParams>;

export interface ZoneHandle extends PartHandle {
  readonly hit: number | null;
  readonly by: string | null;
}

export const zoneFactory: PartFactory<ZoneParams> = {
  kind: 'zone',
  params: zoneParams,
  build(_ctx, inst): ZoneHandle {
    const { x0, y0, x1, y1, labels } = inst.params;
    let hit: number | null = null;
    let by: string | null = null;
    return {
      bodies: {},
      get hit() { return hit; },
      get by() { return by; },
      observe(sctx) {
        if (hit !== null) return;
        for (const b of sctx.M.Composite.allBodies(sctx.world)) {
          if (b.isStatic) continue;
          if (labels && !labels.includes(b.label)) continue;
          const p = b.position;
          if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1) {
            hit = sctx.n;
            by = b.label;
            sctx.emit(`zone:${inst.id}:${b.label}`);
            return;
          }
        }
      },
    };
  },
};

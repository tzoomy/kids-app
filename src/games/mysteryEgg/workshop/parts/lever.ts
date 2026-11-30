// Part `lever`: wraps the shared lever (workshop/lever.ts createLever: plank + counterweight, pin, right stop, down-stop, in that
// order). Pure TS, no Phaser. The lever's post is NOT built here: L20 lists it as a separate box fixture after the lever (creation order).
// Params: { pivot: Point; cord: { polyline: Point[]; handle: Point; target } } where target is
//   { kind: 'snip'; bySocket: Record<socketId, ropeInstanceId> }  (L20: { 'string-A': 'ropeA', 'string-B': 'ropeB' }),
//   { kind: 'bell'; id } or { kind: 'release'; bySocket } (later level packs: building them throws 'not implemented' for now).
// polyline/handle are scene drawing data only (the cord has no Matter body).
// Mechanism (phase a, = l20World step() → pullCord()): on the step the lever trips, emit `lever:tripped`; then, for the first socket in
// bySocket order that holds a part in the placement, cut that rope through its handle's remove() and emit `snip:<suffix>`, suffix = the
// socket id without its 'string-' prefix ('A' / 'B'). Both events carry the same step. Handle: bodies { lever }, plus `lever` (the
// Lever: tripped / deviationDeg) and `geometry` (leverGeometry(pivot)).
import { z } from 'zod';
import { createLever, type Lever, type LeverGeometry } from '../lever';
import type { WorkshopBody } from '../engine/matter';
import type { PartFactory, PartHandle } from '../engine/partTypes';

const point = z.object({ x: z.number(), y: z.number() });
const target = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('snip'), bySocket: z.record(z.string()) }),
  z.object({ kind: z.literal('bell'), id: z.string() }),
  z.object({ kind: z.literal('release'), bySocket: z.record(z.string()) }),
]);
const leverParams = z.object({
  pivot: point,
  cord: z.object({ polyline: z.array(point), handle: point, target }),
});
export type LeverParams = z.infer<typeof leverParams>;

export interface LeverHandle extends PartHandle {
  readonly lever: Lever;
  readonly geometry: LeverGeometry;
}

export const leverFactory: PartFactory<LeverParams> = {
  kind: 'lever',
  params: leverParams,
  build(ctx, inst): LeverHandle {
    const t = inst.params.cord.target;
    // TODO(level packs): the 'bell' and 'release' cord targets are exercised by later packs; only 'snip' (L20) is implemented in P1.
    if (t.kind !== 'snip') throw new Error(`lever "${inst.id}": cord target "${t.kind}" is not implemented yet`);
    const lever = createLever(ctx.M, ctx.world, inst.params.pivot);
    const body = lever.body as unknown as WorkshopBody;
    return {
      bodies: { lever: body },
      lever,
      geometry: lever.geometry,
      mechanism(sctx) {
        if (!lever.check()) return;
        sctx.emit('lever:tripped');
        for (const [socket, ropeId] of Object.entries(t.bySocket)) {
          // Any part in a `string-*` socket counts as scissors (L20 accepts only scissors there); check the part kind if a level differs.
          if (!sctx.placement[socket]) continue;
          const rope = sctx.handle(ropeId);
          if (!rope.remove) throw new Error(`lever "${inst.id}": part "${ropeId}" cannot be cut`);
          rope.remove('rope');
          sctx.emit(`snip:${socket.replace(/^string-/, '')}`);
          return;
        }
      },
    };
  },
};

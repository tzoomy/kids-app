// Part `lever`: wraps the shared lever (workshop/lever.ts createLever: plank + counterweight, pin, right stop, down-stop, in that
// order). Pure TS, no Phaser. The lever's post is NOT built here: L20 lists it as a separate box fixture after the lever (creation order).
// Params: { pivot: Point; cord: { polyline: Point[]; handle: Point; target } } where target is
//   { kind: 'snip'; bySocket: Record<socketId, ropeInstanceId> }  (L20: { 'string-A': 'ropeA', 'string-B': 'ropeB' }),
//   { kind: 'bell'; id }  (L13: the cord pulls the ship's bell; levels.cjs X.L13 onTrip `w.ev('bell:ship')`), or
//   { kind: 'release'; bySocket: Record<socketId, balloonInstanceId> }  (L15: levels.cjs X.L15 onTrip `blue.held = false`).
// polyline/handle are scene drawing data only (the cord has no Matter body).
// Mechanism (phase a, = the former l20World.ts @ fc03542 step() → pullCord()): on the step the lever trips, emit `lever:tripped`;
// then, for the first socket in
// bySocket order that holds a part in the placement, cut that rope through its handle's remove() and emit `snip:<suffix>`, suffix = the
// socket id without its 'string-' prefix ('A' / 'B'). Both events carry the same step. Handle: bodies { lever }, plus `lever` (the
// Lever: tripped / deviationDeg) and `geometry` (leverGeometry(pivot)).
// Target 'bell': emits `bell:<id>` (two segments, exactly the sim's event; NOT a sensor's `bell:<id>:<label>`, there is no body).
// Target 'release': like 'snip', the first socket in bySocket order holding a part calls that part's handle release() (a held
// balloon) and emits `release:<suffix>` (suffix as for snip). The sim emits nothing for it; the event is the engine's.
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
    const lever = createLever(ctx.M, ctx.world, inst.params.pivot);
    const body = lever.body as unknown as WorkshopBody;
    return {
      bodies: { lever: body },
      lever,
      geometry: lever.geometry,
      mechanism(sctx) {
        if (!lever.check()) return;
        sctx.emit('lever:tripped');
        switch (t.kind) {
          case 'snip':
            for (const [socket, ropeId] of Object.entries(t.bySocket)) {
              // Any part in a `string-*` socket counts as scissors (L20 accepts only scissors there); check the part kind if a level differs.
              if (!sctx.placement[socket]) continue;
              const rope = sctx.handle(ropeId);
              if (!rope.remove) throw new Error(`lever "${inst.id}": part "${ropeId}" cannot be cut`);
              rope.remove('rope');
              sctx.emit(`snip:${socket.replace(/^string-/, '')}`);
              return;
            }
            return;
          case 'bell':
            sctx.emit(`bell:${t.id}`);
            return;
          case 'release':
            for (const [socket, partId] of Object.entries(t.bySocket)) {
              if (!sctx.placement[socket]) continue;
              const held = sctx.handle(partId);
              if (!held.release) throw new Error(`lever "${inst.id}": part "${partId}" cannot be released`);
              held.release();
              sctx.emit(`release:${socket.replace(/^string-/, '')}`);
              return;
            }
            return;
        }
      },
    };
  },
};

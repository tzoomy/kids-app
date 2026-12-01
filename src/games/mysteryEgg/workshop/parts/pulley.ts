// Part `pulley` (levels.cjs DOTS / atwood() l.66-67, X.L16 l.68-70, X.L19 l.85): a SCRIPTED Atwood lift, not a physical one. No body. Pure TS,
// no Phaser. Params: { bucket: the basket part id; H? = 200; g? = 1000; mL? = 2 (the counterweight, in dots); dots? = { light 1,
// std 2, heavy 3 } (DOTS) }.
// Mechanism (phase a): once the bucket basket has caught a ball, mB = dots[the ball's kind] (engine/balls.ts; a heavyBall has no kind
// and never lifts), T = atwood(mB) and liftSteps = round(T / timeScale * 60) (levels.cjs L16 `Math.round(T/TS*60)`, the world's
// timeScale). On step bucket.hit + liftSteps it emits `lift:<instance id>` once (the sim's L16 win time `bk.hit + round(T/TS*60)`).
// mB <= mL: no lift, no event (sim note 'no lift'). Handle: `liftSteps` (null until the catch, and for no lift), `startStep` (the catch)
// and `speedPx` = H / (T / timeScale * 60), the unrounded carriage speed in px per step (X.L19 `v`; the tipping tray reads it).
// Keep-alive (Grok review #7): the scripted lift is not body motion, so a ball that settles in the bucket early would let the world end
// the run at rest before bucket.hit + liftSteps and the event would never fire. `busy()` is true from the catch (startStep !== null)
// until the lift event fired (liftedAt !== null) or no lift is possible after the catch (liftSteps === null); the world's rest check
// counts a busy part as moving. `timeoutSteps` still ends a busy run.
import { z } from 'zod';
import { ballInfo } from '../engine/balls';
import { literalEventId } from '../engine/levelDef';
import type { PartFactory, PartHandle } from '../engine/partTypes';
import type { BasketHandle } from './basket';

/** levels.cjs l.66 DOTS: ball kind → mass in dots. */
export const DOTS = Object.freeze({ light: 1, std: 2, heavy: 3 });

/** levels.cjs atwood() l.67: the Atwood lift time (s) over H px, or null when the bucket side is not heavier. */
export function atwood(mB: number, mL = 2, H = 200, g = 1000): number | null {
  if (mB <= mL) return null;
  return Math.sqrt((2 * H) / (((mB - mL) / (mB + mL)) * g));
}

const pulleyParams = z.object({
  bucket: z.string(),
  H: z.number().positive().default(200),
  g: z.number().positive().default(1000),
  mL: z.number().positive().default(2),
  dots: z.record(z.number()).default({ ...DOTS }),
  /** Overrides the whole event id (default `lift:<instance id>`). */
  event: literalEventId.optional(),
});
export type PulleyParams = z.infer<typeof pulleyParams>;

export interface PulleyHandle extends PartHandle {
  readonly startStep: number | null;
  readonly liftSteps: number | null;
  readonly speedPx: number | null;
  /** Step the lift event was emitted, or null. */
  readonly liftedAt: number | null;
}

export const pulleyFactory: PartFactory<PulleyParams> = {
  kind: 'pulley',
  params: pulleyParams,
  build(_ctx, inst): PulleyHandle {
    const p = inst.params;
    let startStep: number | null = null;
    let liftSteps: number | null = null;
    let speedPx: number | null = null;
    let liftedAt: number | null = null;
    const eventId = p.event ?? `lift:${inst.id}`;
    return {
      bodies: {},
      get startStep() { return startStep; },
      get liftSteps() { return liftSteps; },
      get speedPx() { return speedPx; },
      get liftedAt() { return liftedAt; },
      busy: () => startStep !== null && liftedAt === null && liftSteps !== null,
      mechanism(sctx) {
        if (liftedAt !== null) return;
        if (startStep === null) {
          const bucket = sctx.handle(p.bucket) as BasketHandle;
          if (bucket.hit === null || !bucket.hitBody) return;
          startStep = bucket.hit;
          const kind = ballInfo(bucket.hitBody)?.kind;
          const mB = kind === undefined ? undefined : p.dots[kind];
          const T = mB === undefined ? null : atwood(mB, p.mL, p.H, p.g);
          if (T !== null) {
            liftSteps = Math.round((T / sctx.timeScale) * 60);
            speedPx = p.H / ((T / sctx.timeScale) * 60);
          }
        }
        if (liftSteps !== null && sctx.n >= startStep + liftSteps) {
          liftedAt = sctx.n;
          sctx.emit(eventId);
        }
      },
    };
  },
};

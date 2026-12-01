// Part `pulley` (levels.cjs l.185-189: DOTS, atwood(), X.L16 / X.L19): a SCRIPTED Atwood lift, not a physical one. No body. Pure TS,
// no Phaser. Params: { bucket: the basket part id; H? = 200; g? = 1000; mL? = 2 (the counterweight, in dots); dots? = { light 1,
// std 2, heavy 3 } (DOTS) }.
// Mechanism (phase a): once the bucket basket has caught a ball, mB = dots[the ball's kind] (engine/balls.ts; a heavyBall has no kind
// and never lifts), T = atwood(mB) and liftSteps = round(T / timeScale * 60) (levels.cjs L16 `Math.round(T/TS*60)`, the world's
// timeScale). On step bucket.hit + liftSteps it emits `pulley:lift` once (the sim's L16 win time `bk.hit + round(T/TS*60)`).
// mB <= mL: no lift, no event (sim note 'no lift'). Handle: `liftSteps` (null until the catch, and for no lift), `startStep` (the catch)
// and `speedPx` = H / (T / timeScale * 60), the unrounded carriage speed in px per step (X.L19 `v`; the tipping tray reads it).
// The world ends a run on rest; a lift that completes after the run ended is not emitted (in X.L16 the run lasts past it).
import { z } from 'zod';
import { ballInfo } from '../engine/balls';
import type { PartFactory, PartHandle } from '../engine/partTypes';
import type { BasketHandle } from './basket';

/** levels.cjs l.185 DOTS: ball kind → mass in dots. */
export const DOTS = Object.freeze({ light: 1, std: 2, heavy: 3 });

/** levels.cjs l.186: the Atwood lift time (s) over H px, or null when the bucket side is not heavier. */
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
});
export type PulleyParams = z.infer<typeof pulleyParams>;

export interface PulleyHandle extends PartHandle {
  readonly startStep: number | null;
  readonly liftSteps: number | null;
  readonly speedPx: number | null;
  /** Step `pulley:lift` was emitted, or null. */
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
    return {
      bodies: {},
      get startStep() { return startStep; },
      get liftSteps() { return liftSteps; },
      get speedPx() { return speedPx; },
      get liftedAt() { return liftedAt; },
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
          sctx.emit('pulley:lift');
        }
      },
    };
  },
};

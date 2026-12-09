// Parts `plankAt`, `plankFoot`, `plankHinge` (core.cjs plankAt() l.27, plankFoot() l.29-30, plankHinge() l.44-45): static staticWood planks at a snap angle. Pure TS,
// no Phaser. `lean` 'R' = right end up, 'L' = left end up. A socket variant such as '75R', '15L' or '90' (socketDef.snapAngles) sets
// deg/lean over the params (no letter = 'R'). Handle bodies: { plank }. Angle 0 builds no setAngle call (the sim's `if(ang)`).
// - plankAt (core.cjs plankAt() l.27, L17/L18/L19): centre (x, y); a = (R ? -1 : 1) * deg; len 180, th 20. Jitter: x only (`this.j(cx)`).
// - plankFoot (core.cjs plankFoot() l.29-30, L4): foot fixed at (x, y = 700); a = deg, s = R ? 1 : -1; centre (j(x) + s*len/2*cos a, y - len/2*sin a),
//   angle -s*a; len 240, th 20. Jitter: x only. (The sim's `+(deg===90?0:0)` adds 0 and is dropped.)
// - plankHinge (core.cjs plankHinge() l.44-45, L8 drawbridge): hinged at its left end (x = xl, y = top surface); a = (R ? -1 : 1) * deg; centre
//   (xl + len/2*cos a - th/2*sin a, ytop + th/2*cos a + len/2*sin a); len 180, th 20. Not jittered. (The sim's unused cx/cy locals
//   on l.44 are dropped: only the rect() arguments on l.45 build the body.)
// Free pose (a Placement entry's `at` / `angle`, free mode only, docs/specs/workshop-engine.md AC-31): plankAt and plankFoot put the body
// CENTRE on `at` (x still jittered once) and a numeric `angle` is the ABSOLUTE body angle (degrees, clockwise, = the view's angle); the
// params deg/lean then only give plankFoot's foot side when `at` is absent. Without at/angle the formulas above are untouched. plankHinge
// is a fixed machine part and ignores the free pose.
import { z } from 'zod';
import { MATERIALS } from '../engine/materials';
import type { BuildCtx, PartFactory } from '../engine/partTypes';
import type { WorkshopBody } from '../engine/matter';

const lean = z.enum(['R', 'L']).default('R');
const deg = z.number().min(0).max(90).default(0);
const plankAtParams = z.object({ x: z.number(), y: z.number(), deg, lean, len: z.number().positive().default(180), thickness: z.number().positive().default(20) });
// A foot plank stands by default (90°: the L4 lesson until PR-R adds the angle handle); a snap variant or `deg` sets another angle.
const plankFootParams = z.object({ x: z.number(), y: z.number().default(700), deg: z.number().min(0).max(90).default(90), lean, len: z.number().positive().default(240), thickness: z.number().positive().default(20) });
const plankHingeParams = z.object({ x: z.number(), y: z.number(), deg, lean, len: z.number().positive().default(180), thickness: z.number().positive().default(20) });
export type PlankAtParams = z.infer<typeof plankAtParams>;
export type PlankFootParams = z.infer<typeof plankFootParams>;
export type PlankHingeParams = z.infer<typeof plankHingeParams>;

/** deg/lean from a snap variant ('75R', '15L', '90'), else from the params. */
export function plankAngle(id: string, p: { deg: number; lean: 'R' | 'L' }, variant: string | undefined): { deg: number; lean: 'R' | 'L' } {
  if (variant === undefined) return { deg: p.deg, lean: p.lean };
  const m = /^(\d+)([RL]?)$/.exec(variant);
  if (!m) throw new Error(`plank "${id}": unknown snap variant "${variant}"`);
  const d = Number(m[1]);
  // Same bound as the deg param schema (0..90): a variant must not bypass it.
  if (d > 90) throw new Error(`plank "${id}": snap variant "${variant}" is outside 0..90 degrees`);
  return { deg: d, lean: m[2] === 'L' ? 'L' : 'R' };
}

/** lib4 rect(): Bodies.rectangle, setAngle only when the angle is non-zero, staticWood. */
function rect(ctx: BuildCtx, cx: number, cy: number, w: number, h: number, ang: number): WorkshopBody {
  const b = ctx.M.Bodies.rectangle(cx, cy, w, h, { ...MATERIALS.staticWood });
  if (ang) ctx.M.Body.setAngle(b, ang);
  ctx.M.Composite.add(ctx.world, b);
  return b;
}

export const plankAtFactory: PartFactory<PlankAtParams> = {
  kind: 'plankAt',
  params: plankAtParams,
  build(ctx, inst) {
    const p = inst.params;
    const { deg: d, lean: l } = plankAngle(inst.id, p, inst.variant);
    const free = typeof inst.angle === 'number';
    const a = free ? (inst.angle! * Math.PI) / 180 : ((l === 'R' ? -1 : 1) * d * Math.PI) / 180;
    return { bodies: { plank: rect(ctx, ctx.j(inst.at?.x ?? p.x), inst.at?.y ?? p.y, p.len, p.thickness, a) } };
  },
};

export const plankFootFactory: PartFactory<PlankFootParams> = {
  kind: 'plankFoot',
  params: plankFootParams,
  build(ctx, inst) {
    const p = inst.params;
    const { deg: d, lean: l } = plankAngle(inst.id, p, inst.variant);
    const a = (d * Math.PI) / 180;
    const s = l === 'R' ? 1 : -1;
    const len = p.len;
    if (inst.at || typeof inst.angle === 'number') {
      // Free pose: `angle` absolute (else the params angle, -s*a); centre on `at`, else the foot stays and the centre follows the angle.
      const th = typeof inst.angle === 'number' ? (inst.angle * Math.PI) / 180 : -s * a;
      if (inst.at) return { bodies: { plank: rect(ctx, ctx.j(inst.at.x), inst.at.y, len, p.thickness, th) } };
      return { bodies: { plank: rect(ctx, ctx.j(p.x) + ((s * len) / 2) * Math.cos(th), p.y + ((s * len) / 2) * Math.sin(th), len, p.thickness, th) } };
    }
    const xx = ctx.j(p.x);
    return { bodies: { plank: rect(ctx, xx + ((s * len) / 2) * Math.cos(a), p.y - (len / 2) * Math.sin(a), len, p.thickness, -s * a) } };
  },
};

export const plankHingeFactory: PartFactory<PlankHingeParams> = {
  kind: 'plankHinge',
  params: plankHingeParams,
  build(ctx, inst) {
    const p = inst.params;
    const { deg: d, lean: l } = plankAngle(inst.id, p, inst.variant);
    const a = ((l === 'R' ? -1 : 1) * d * Math.PI) / 180;
    const { len, thickness: th } = p;
    const cx = p.x + (len / 2) * Math.cos(a) - (th / 2) * Math.sin(a);
    const cy = p.y + (th / 2) * Math.cos(a) + (len / 2) * Math.sin(a);
    return { bodies: { plank: rect(ctx, cx, cy, len, th, a) } };
  },
};

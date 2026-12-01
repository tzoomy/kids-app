// FROZEN fixture: the partsA records are never re-recorded (L20World no longer exists; fc03542 is the only source).
// Workshop engine P1, Task 5: batch-A part factories (the L20 kinds) against L20World, body for body.
// A recording Matter wrapper snapshots every body/constraint at Composite.add time (geometry before L20World's settle), so the
// factories' output can be compared exactly with what L20World created. L20World (formerly l20World.ts) was deleted in Task 14: its
// records were captured once, with the same wrapper, into __golden__/workshop-l20.partsA.records.json (l20World.ts unchanged since
// fc03542) and the reference below reads them; every comparison is unchanged. The full-world golden comparison is Task 6.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import { BRACKET, CHUTE_X, CUP, FLOOR_Y, LEDGE, POST, SAND_LIP, SAND_TRAY, TABLE, WALLS, type L20Config } from '../../src/games/mysteryEgg/workshop/levels/l20.constants';
import { leverGeometry } from '../../src/games/mysteryEgg/workshop/lever';
import type { Placement } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import type { Box, BuildCtx, PartHandle, PartKind, StepCtx, WorldEvent } from '../../src/games/mysteryEgg/workshop/engine/partTypes';
import { partFactory } from '../../src/games/mysteryEgg/workshop/parts';
import { ROPE_STIFFNESS } from '../../src/games/mysteryEgg/workshop/engine/materials';

const Matter = MatterModule as unknown as WorkshopMatter;

// ---- recording Matter --------------------------------------------------------------------------------------------------------

interface Vec { x: number; y: number }
interface RawBody {
  label: string; position: Vec; angle: number; vertices: Vec[]; isStatic: boolean; friction: number; frictionStatic: number;
  frictionAir: number; restitution: number; density: number; mass: number; inertia: number;
}
interface RawConstraint { pointA: Vec; pointB: Vec; bodyB: RawBody | null; length: number; stiffness: number }
type Rec = { kind: 'body'; ref: RawBody; geom: object } | { kind: 'constraint'; ref: RawConstraint; geom: object };

function snapBody(b: RawBody): object {
  return {
    position: { ...b.position }, angle: b.angle, vertices: b.vertices.map((v) => ({ x: v.x, y: v.y })), isStatic: b.isStatic,
    friction: b.friction, frictionStatic: b.frictionStatic, frictionAir: b.frictionAir, restitution: b.restitution,
    density: b.density, mass: b.mass, inertia: b.inertia,
  };
}
function snapConstraint(c: RawConstraint): object {
  return { pointA: { ...c.pointA }, pointB: { ...c.pointB }, length: c.length, stiffness: c.stiffness };
}

/** A Matter whose Composite.add records each added item (in order) with its geometry at that moment. */
function recording(): { M: WorkshopMatter; rec: Rec[] } {
  const rec: Rec[] = [];
  const M = {
    ...Matter,
    Composite: {
      ...Matter.Composite,
      add(world: unknown, item: unknown) {
        for (const it of Array.isArray(item) ? item : [item]) {
          const o = it as { type?: string };
          if (o.type === 'body') rec.push({ kind: 'body', ref: it as RawBody, geom: snapBody(it as RawBody) });
          else if (o.type === 'constraint') rec.push({ kind: 'constraint', ref: it as RawConstraint, geom: snapConstraint(it as RawConstraint) });
        }
        Matter.Composite.add(world, item);
      },
    },
  } as WorkshopMatter;
  return { M, rec };
}

/** Comparable view: geometry at add time plus the final label (labels are set after the add for seesaw and lever). */
const view = (r: Rec): object =>
  r.kind === 'body' ? { kind: r.kind, label: r.ref.label, ...r.geom } : { kind: r.kind, bodyB: r.ref.bodyB?.label ?? null, ...r.geom };

// ---- the reference: L20World's recorded add-time records ------------------------------------------------------------------------

type Recorded = { kind: 'body'; label: string; position: Vec; geom: object } | { kind: 'constraint'; bodyB: string | null; geom: object };
interface RecordedRow { config: L20Config; opts: { seed?: number; jitter?: number }; records: Recorded[] }
/** -0, Infinity (static mass / inertia) and NaN were written as { $num: '<value>' } so the JSON round trip is exact. */
const reviveNum = (_k: string, v: unknown): unknown => (v !== null && typeof v === 'object' && '$num' in v ? Number((v as { $num: string }).$num) : v);
const RECORDED: RecordedRow[] = (
  JSON.parse(readFileSync(resolve(__dirname, '__golden__/workshop-l20.partsA.records.json'), 'utf8'), reviveNum) as { rows: RecordedRow[] }
).rows;

function l20Record(config: L20Config, opts: { seed?: number; jitter?: number } = {}): Rec[] {
  const row = RECORDED.find(
    (r) => JSON.stringify(r.config) === JSON.stringify(config) && (r.opts.seed ?? null) === (opts.seed ?? null) && (r.opts.jitter ?? 0) === (opts.jitter ?? 0),
  );
  if (!row) throw new Error(`no recorded L20World records for ${JSON.stringify({ config, opts })}`);
  return row.records.map((r): Rec =>
    r.kind === 'body'
      ? { kind: 'body', ref: { label: r.label, position: r.position } as RawBody, geom: r.geom }
      : { kind: 'constraint', ref: { bodyB: r.bodyB === null ? null : ({ label: r.bodyB } as RawBody) } as RawConstraint, geom: r.geom },
  );
}

// ---- the subject: factories on a BuildCtx harness ------------------------------------------------------------------------------

function mulberry(a: number): () => number {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Harness {
  M: WorkshopMatter;
  rec: Rec[];
  ctx: BuildCtx;
  events: WorldEvent[];
  handles: Map<string, PartHandle>;
  /** WorkshopWorld.addPart semantics: socketed parts are skipped when the socket is empty; params parsed by the factory schema. */
  part(kind: PartKind, id: string, params: unknown, socket?: string): PartHandle | null;
  box(b: Box): void;
  stepCtx(n: number): StepCtx;
}

function harness(placement: Placement, opts: { seed?: number; jitter?: number } = {}): Harness {
  const { M, rec } = recording();
  const engine = M.Engine.create();
  const world = engine.world;
  const rng = mulberry(opts.seed ?? 1);
  const jitter = opts.jitter ?? 0;
  const events: WorldEvent[] = [];
  const handles = new Map<string, PartHandle>();
  let n = 0;
  const addStatic = (b: Box) => {
    const body = M.Bodies.rectangle((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, b.x1 - b.x0, b.y1 - b.y0, { isStatic: true, friction: 0.05, restitution: 0 });
    M.Composite.add(world, body);
    return body;
  };
  const ctx: BuildCtx = {
    M, world, placement, addStatic,
    j: (v) => v + (jitter ? (rng() * 2 - 1) * jitter : 0),
    emit: (id) => { events.push({ id, step: n }); },
    timeScale: 1.25,
    gravity: engine.gravity,
  };
  return {
    M, rec, ctx, events, handles,
    part(kind, id, params, socket) {
      const f = partFactory(kind);
      if (!f) throw new Error(`no factory for ${kind}`);
      let variant: string | undefined;
      if (socket !== undefined) {
        const put = placement[socket];
        if (!put) return null;
        variant = put.variant;
      }
      const h = f.build(ctx, { id, params: f.params.parse(params), variant });
      handles.set(id, h);
      return h;
    },
    box(b) { addStatic(b); },
    stepCtx(step) {
      n = step;
      return {
        ...ctx, n: step, running: true, events,
        handle: (hid: string) => {
          const h = handles.get(hid);
          if (!h) throw new Error(`no part ${hid}`);
          return h;
        },
      };
    },
  };
}

/** The L20 config as a socket placement (Task 6's L20 def uses the same socket ids). */
function placementOf(c: L20Config): Placement {
  const p: Placement = {};
  if (c.ramp !== 'none') p.R1 = { part: 'ramp', variant: c.ramp };
  for (const x of c.slots) p[`slot-${x}`] = { part: 'domino' };
  if (c.scissors !== 'none') p[`string-${c.scissors}`] = { part: 'scissors' };
  return p;
}

// Batch-A params for L20 (what Task 6's def will carry).
const P = {
  ramp: { x: 200, y: 440 },
  dominoRow: { fixed: [400, 540, 710, 780, 860, 940], slots: [460, 500, 580, 620], tableTop: 560, insertAt: 2 },
  seesaw: { pivot: { x: 1000, y: 340 }, armLeft: 160, armRight: 160, thickness: 16, ledgeTop: 408 },
  sandbag: { x: 860, y: 200, mass: 24, r: 36 },
  lantern: { x: 640, y: 220, mass: 3, r: 24 },
  ropeA: { anchor: { x: 860, y: 60 }, body: 'sandbag', length: 140, jitterAnchor: true },
  ropeB: { anchor: { x: 640, y: 60 }, body: 'lantern', length: 160, jitterAnchor: false },
  lever: {
    pivot: { x: 1125, y: 548 },
    cord: {
      polyline: [{ x: 1238, y: 688 }, { x: 1244, y: 72 }, { x: 896, y: 72 }],
      handle: { x: 880, y: 98 },
      target: { kind: 'snip', bySocket: { 'string-A': 'ropeA', 'string-B': 'ropeB' } },
    },
  },
};

/** Fixtures + batch-A parts in L20World's creation order (the shape of Task 6's def.build). */
function partsRecord(config: L20Config, opts: { seed?: number; jitter?: number } = {}): Harness {
  const h = harness(placementOf(config), opts);
  h.box({ x0: -200, y0: FLOOR_Y, x1: 1500, y1: FLOOR_Y + 40 });
  h.box(WALLS.left); h.box(WALLS.right); h.box(WALLS.ceiling);
  h.box({ x0: CHUTE_X - 48, y0: 40, x1: CHUTE_X - 42, y1: 150 });
  h.box({ x0: CHUTE_X + 42, y0: 40, x1: CHUTE_X + 48, y1: 150 });
  h.box(TABLE); h.box(CUP.floor); h.box(CUP.lip);
  h.part('ramp', 'ramp', P.ramp, 'R1');
  h.part('dominoRow', 'dominoRow', P.dominoRow);
  h.box({ x0: LEDGE.x0, y0: LEDGE.top, x1: LEDGE.x1, y1: LEDGE.top + LEDGE.thickness });
  h.box(SAND_TRAY); h.box(SAND_LIP);
  h.part('seesaw', 'seesaw', P.seesaw);
  h.box(BRACKET);
  h.part('heavyBall', 'sandbag', P.sandbag);
  h.part('heavyBall', 'lantern', P.lantern);
  h.part('rope', 'ropeA', P.ropeA);
  h.part('rope', 'ropeB', P.ropeB);
  h.part('lever', 'lever', P.lever);
  h.box(POST);
  return h;
}

const SOL: L20Config = { ramp: 'down-right', slots: [460, 620], scissors: 'A' };
const FIXTURES_BEFORE_RAMP = 9;

/** The L20 records from index `from`, `count` long. */
const slice = (rec: Rec[], from: number, count: number): object[] => rec.slice(from, from + count).map(view);
const idx = (rec: Rec[], label: string): number => rec.findIndex((r) => r.kind === 'body' && r.ref.label === label);

describe('batch-A part factories equal L20World body for body (design §5.1, §6.4)', () => {
  it('all six kinds are registered', () => {
    for (const k of ['ramp', 'dominoRow', 'seesaw', 'heavyBall', 'rope', 'lever'] as const) expect(partFactory(k)?.kind).toBe(k);
  });

  it('[AC-02] ramp: static RAMP_POLY at R1, staticWood options; down-left mirrors x', () => {
    for (const ramp of ['down-right', 'down-left'] as const) {
      const ref = l20Record({ ...SOL, ramp });
      const h = harness({ R1: { part: 'ramp', variant: ramp } });
      h.part('ramp', 'ramp', P.ramp, 'R1');
      expect(h.rec.map(view)).toEqual(slice(ref, FIXTURES_BEFORE_RAMP, 1));
      const b = h.rec[0].ref as RawBody;
      // Matter's Body.setStatic (run by Body.create after the options) forces friction 1 / restitution 0 on every static body, so
      // staticWood's friction 0.05 never survives: the factory still passes it, and the result equals L20World's ramp (above).
      expect(b.isStatic).toBe(true);
      expect(b.friction).toBe(1);
      expect(b.restitution).toBe(0);
    }
    const right = harness({ R1: { part: 'ramp', variant: 'down-right' } });
    const left = harness({ R1: { part: 'ramp', variant: 'down-left' } });
    const r = right.part('ramp', 'ramp', P.ramp, 'R1')!.bodies.ramp;
    const l = left.part('ramp', 'ramp', P.ramp, 'R1')!.bodies.ramp;
    // Mirror about x 200: same y, x reflected.
    expect(l.position.x - 200).toBeCloseTo(-(r.position.x - 200), 9);
    expect(l.position.y).toBeCloseTo(r.position.y, 9);
  });

  it('[AC-02] ramp: an empty R1 builds nothing and draws no jitter', () => {
    const h = harness({}, { seed: 5, jitter: 3 });
    expect(h.part('ramp', 'ramp', P.ramp, 'R1')).toBeNull();
    expect(h.rec).toHaveLength(0);
    // L20World with no ramp also has exactly one record fewer, and its first domino follows the cup lip directly.
    expect(l20Record({ ...SOL, ramp: 'none' })).toHaveLength(l20Record(SOL).length - 1);
  });

  it('[AC-02] dominoRow: dom<x> labels, 20x110 on the table top, domino material, in L20 order', () => {
    for (const slots of [[460, 620], [500, 620], [580, 620], [460, 500]]) {
      const cfg = { ...SOL, slots };
      const ref = l20Record(cfg);
      const h = harness(placementOf(cfg));
      const row = h.part('dominoRow', 'dominoRow', P.dominoRow)!;
      expect(h.rec.map(view)).toEqual(slice(ref, FIXTURES_BEFORE_RAMP + 1, 8));
      expect(Object.keys(row.bodies)).toEqual(h.rec.map((r) => (r.ref as RawBody).label));
    }
    const h = harness(placementOf(SOL));
    h.part('dominoRow', 'dominoRow', P.dominoRow);
    const labels = h.rec.map((r) => (r.ref as RawBody).label);
    expect(labels).toEqual(['dom400', 'dom540', 'dom460', 'dom620', 'dom710', 'dom780', 'dom860', 'dom940']);
    const d = h.rec[0].ref as RawBody;
    expect(d.position.y).toBe(505);
    expect(d.vertices[2].x - d.vertices[0].x).toBeCloseTo(20, 9);
    expect(d.vertices[2].y - d.vertices[0].y).toBeCloseTo(110, 9);
    expect([d.friction, d.frictionStatic, d.restitution, d.density]).toEqual([0.3, 0.5, 0.05, 0.002]);
  });

  it('[AC-02] dominoRow: insertAt is required; L20 insertAt 2 gives L20World order, which is NOT ascending x (460/500 after 540)', () => {
    const f = partFactory('dominoRow')!;
    const noInsert = { fixed: P.dominoRow.fixed, slots: P.dominoRow.slots, tableTop: P.dominoRow.tableTop };
    expect(() => f.params.parse(noInsert)).toThrow(/insertAt/);
    expect(() => f.params.parse({ ...noInsert, insertAt: -1 })).toThrow();
    expect(() => f.params.parse({ ...noInsert, insertAt: 1.5 })).toThrow();
    const cfg = { ...SOL, slots: [460, 500] };
    const h = harness(placementOf(cfg));
    h.part('dominoRow', 'dominoRow', P.dominoRow);
    const order = ['dom400', 'dom540', 'dom460', 'dom500', 'dom710', 'dom780', 'dom860', 'dom940'];
    expect(h.rec.map((r) => (r.ref as RawBody).label)).toEqual(order);
    const ref = l20Record(cfg).slice(FIXTURES_BEFORE_RAMP + 1, FIXTURES_BEFORE_RAMP + 9).map((r) => (r.ref as RawBody).label);
    expect(ref).toEqual(order);
  });

  it('[AC-02] dominoRow observe: domino:<x>:fallen once when |sin(angle)| > 0.866', () => {
    const h = harness(placementOf(SOL));
    const row = h.part('dominoRow', 'dominoRow', P.dominoRow)!;
    row.observe!(h.stepCtx(3));
    expect(h.events).toEqual([]);
    h.M.Body.setAngle(row.bodies.dom460, Math.PI / 3 + 0.001); // sin = 0.8665
    h.M.Body.setAngle(row.bodies.dom710, Math.PI / 3 - 0.01); // below the threshold
    row.observe!(h.stepCtx(7));
    row.observe!(h.stepCtx(8));
    expect(h.events).toEqual([{ id: 'domino:460:fallen', step: 7 }]);
  });

  it('[AC-02] seesaw: compound body, rest angle asin(68/160), length-0 stiffness-1 pin, label seesaw', () => {
    const ref = l20Record(SOL);
    const at = idx(ref, 'seesaw');
    const h = harness({});
    const s = h.part('seesaw', 'seesaw', P.seesaw)!;
    expect(h.rec.map(view)).toEqual(slice(ref, at, 2));
    expect(s.bodies.seesaw.angle).toBeCloseTo(Math.asin(68 / 160), 12);
    const raw = s.bodies.seesaw as unknown as RawBody;
    expect([raw.friction, raw.restitution]).toEqual([0.4, 0]);
    const pin = h.rec[1].ref as RawConstraint;
    expect([pin.length, pin.stiffness, pin.pointA]).toEqual([0, 1, { x: 1000, y: 340 }]);
  });

  it('[AC-02] heavyBall: density from mass, hanging material, label = instance id', () => {
    const ref = l20Record(SOL);
    for (const [id, p] of [['sandbag', P.sandbag], ['lantern', P.lantern]] as const) {
      const h = harness({});
      const hb = h.part('heavyBall', id, p)!;
      expect(h.rec.map(view)).toEqual(slice(ref, idx(ref, id), 1));
      const raw = hb.bodies[id] as unknown as RawBody;
      expect(raw.label).toBe(id);
      expect(raw.density).toBe(p.mass / (Math.PI * p.r * p.r));
      expect([raw.restitution, raw.friction, raw.frictionStatic, raw.frictionAir]).toEqual([0.1, 0.02, 0.05, 0.002]);
    }
  });

  it('[AC-02] rope: constraint anchor → named body, length, ROPE_STIFFNESS; rope A anchor draws jitter, rope B does not', () => {
    const opts = { seed: 7, jitter: 2 };
    const ref = l20Record(SOL, opts);
    const h = partsRecord(SOL, opts);
    const ropes = (rec: Rec[]) => rec.filter((r) => r.kind === 'constraint' && ['sandbag', 'lantern'].includes(r.ref.bodyB?.label ?? '')).map(view);
    expect(ropes(h.rec)).toEqual(ropes(ref));
    const [a, b] = h.rec.filter((r) => r.kind === 'constraint' && ['sandbag', 'lantern'].includes(r.ref.bodyB?.label ?? '')).map((r) => r.ref as RawConstraint);
    expect(a.pointA.x).not.toBe(860);
    expect(a.pointA.y).toBe(60);
    expect(b.pointA).toEqual({ x: 640, y: 60 });
    expect([a.length, b.length, a.stiffness, b.stiffness]).toEqual([140, 160, ROPE_STIFFNESS, ROPE_STIFFNESS]);
  });

  it('[AC-02] rope: remove cuts it out of the world', () => {
    const h = harness({});
    h.part('heavyBall', 'sandbag', P.sandbag);
    const rope = h.part('rope', 'ropeA', P.ropeA)!;
    const all = () => (h.M.Composite as unknown as { allConstraints(w: unknown): unknown[] }).allConstraints(h.ctx.world);
    expect(all()).toHaveLength(1);
    rope.remove!('rope');
    expect(all()).toHaveLength(0);
  });

  it('[AC-02] lever: createLever at the pivot (body, pin, two stops); geometry equals leverGeometry({ x: 1125, y: 548 })', () => {
    const ref = l20Record(SOL);
    const at = idx(ref, 'lever');
    const h = harness({});
    const lv = h.part('lever', 'lever', P.lever)! as PartHandle & { geometry: unknown };
    expect(h.rec.map(view)).toEqual(slice(ref, at, 4));
    expect(lv.geometry).toEqual(leverGeometry({ x: 1125, y: 548 }));
    expect(lv.bodies.lever.label).toBe('lever');
    // The post is a separate def fixture after the lever: the lever part does not build it.
    expect(ref.slice(at + 4, at + 5).map((r) => (r.ref as RawBody).position)).toEqual([{ x: 1125, y: 559 }]);
  });

  it('[AC-02] lever mechanism: lever:tripped, then the rope in the scissors socket is cut and snip:<suffix> emitted, same step', () => {
    for (const [scissors, cut] of [['A', 'ropeA'], ['B', 'ropeB'], ['none', null]] as const) {
      const h = partsRecord({ ...SOL, scissors });
      const lever = h.handles.get('lever')!;
      lever.mechanism!(h.stepCtx(0)); // first check fixes the reference angle
      expect(h.events).toEqual([]);
      h.M.Body.setAngle(lever.bodies.lever, lever.bodies.lever.angle - (11 * Math.PI) / 180);
      lever.mechanism!(h.stepCtx(42));
      lever.mechanism!(h.stepCtx(43)); // trips once
      const expected = [{ id: 'lever:tripped', step: 42 }];
      if (scissors !== 'none') expected.push({ id: `snip:${scissors}`, step: 42 });
      expect(h.events).toEqual(expected);
      const all = (h.M.Composite as unknown as { allConstraints(w: unknown): Array<{ bodyB: RawBody | null }> }).allConstraints(h.ctx.world);
      const labels = all.map((c) => c.bodyB?.label);
      expect(labels.includes('sandbag')).toBe(cut !== 'ropeA');
      expect(labels.includes('lantern')).toBe(cut !== 'ropeB');
    }
  });

  it('[AC-02] jitter draw order: ramp, dominoes, heavyBalls, rope A anchor equal L20World (fixtures + parts in L20 order)', () => {
    for (const [cfg, seed] of [[SOL, 1], [{ ...SOL, slots: [500, 620] }, 9], [{ ramp: 'down-left', slots: [460, 500], scissors: 'B' } as L20Config, 4], [{ ramp: 'none', slots: [580], scissors: 'none' } as L20Config, 2]] as const) {
      const opts = { seed, jitter: 3 };
      const ref = l20Record(cfg, opts);
      const h = partsRecord(cfg, opts);
      expect(h.rec.map(view)).toEqual(ref.map(view));
    }
  });
});

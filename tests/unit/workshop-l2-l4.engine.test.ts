// Workshop L2-L4 pack: the pure engine seams the pack needs (docs/specs/workshop-l2-l4.md AC-05).
// A goal emitted from a non-bell event (the L4 basket), a socketed part filtered by the placed part, the fixed mirrored ramp, the
// standing plank default, static parts in the free legality, and the free resolver's soft magnet onto typed (hint) sockets.
import { describe, expect, it } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import { parseLevelDef, type LevelDef } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import { WorkshopWorld } from '../../src/games/mysteryEgg/workshop/engine/world';
import { resolveFreeDropForDef, staticPartsPlaced, type FreeBoardDef } from '../../src/games/mysteryEgg/workshop/engine/placement/free';
import { plankFootFactory } from '../../src/games/mysteryEgg/workshop/parts/plank';
import { rampFactory } from '../../src/games/mysteryEgg/workshop/parts/ramp';
import { rectShape } from '../../src/games/mysteryEgg/workshop/freePlacement/geometry';
import { z } from 'zod';
import type { PartFactory } from '../../src/games/mysteryEgg/workshop/engine/partTypes';
import { usePartFactory } from './helpers/partFactoryGuard';

const Matter = MatterModule as unknown as WorkshopMatter;
const deps = { hooks: new Set<string>(), voKeys: new Set(['t-goal']), artIds: new Set<string>() };

function playOut(world: WorkshopWorld): void {
  world.release();
  let guard = 0;
  while (world.step()) if (++guard > 5000) throw new Error('run did not end');
}

/** A ball dropped from (300, 400) straight into an open basket x 250-350 on the floor; the goal is the basket event. */
function basketDef(endOnGoal: boolean): LevelDef {
  return parseLevelDef(
    {
      id: 4,
      title: { fr: 'Test' },
      markerBand: 'early',
      theme: 'bruno',
      world: { width: 1280, height: 800 },
      run: { settleSteps: 0, timeoutSteps: 720, endOnGoal },
      build: [{ fixture: { kind: 'floor' } }, { part: { kind: 'basket', id: 'basket', params: { x0: 250, x1: 350, top: 640 } } }],
      start: { part: { kind: 'ball', id: 'parcel', params: { x: 300, y: 400, jitter: false } } },
      sensors: [],
      goal: { id: 'goal:basket', when: 'basket:basket:*' },
      winWhen: { all: ['goal:basket'] },
      failReasons: [{ reason: 'no-goal' }],
      placement: { mode: 'sockets', sockets: [{ id: 'P1', type: 'plank', at: { x: 802, y: 580 }, accepts: ['plank'], snapRadius: 80 }] },
      tray: [{ part: 'plank', count: 1 }],
      solutions: [{ P1: { part: 'plank' } }],
      hints: { ladder: 'short-2', glowOrder: ['P1'] },
      vo: { ear: 't-goal' },
      art: {},
    },
    deps,
  );
}

describe('workshop L2-L4 engine seams', () => {
  it('[AC-05] the world emits goal.id for ANY event that matches goal.when (a basket observer), right after it', () => {
    const world = new WorkshopWorld(Matter, basketDef(false), {});
    playOut(world);
    const basket = world.events.find((e) => e.id === 'basket:basket:parcel');
    const goal = world.events.find((e) => e.id === 'goal:basket');
    expect(basket).toBeDefined();
    expect(goal?.step).toBe(basket?.step);
    expect(world.events.indexOf(goal as never)).toBe(world.events.indexOf(basket as never) + 1);
    expect(world.events.filter((e) => e.id === 'goal:basket')).toHaveLength(1);
    expect(world.run.result).toBe('win');
  });

  it('[AC-05] endOnGoal ends the run on a goal emitted by an observer (the step of the basket hit)', () => {
    const ending = new WorkshopWorld(Matter, basketDef(true), {});
    playOut(ending);
    const goal = ending.events.find((e) => e.id === 'goal:basket');
    expect(goal).toBeDefined();
    expect(ending.run.result).toBe('win');
    expect(ending.run.endStep).toBe(goal?.step); // as a bell goal in phase b: endStep = the goal step
    const full = new WorkshopWorld(Matter, basketDef(false), {});
    playOut(full);
    expect(full.run.endStep).toBeGreaterThan(ending.run.endStep ?? 0);
  });

  it('[AC-05] a socketed part with socketPart is built only when the placed part matches (L4: P1 takes the plank or the ramp)', () => {
    const def = parseLevelDef(
      {
        ...basketDef(false),
        build: [
          { fixture: { kind: 'floor' } },
          { part: { kind: 'plankFoot', id: 'plank-P1', socket: 'P1', socketPart: 'plank', params: { x: 802 } } },
          { part: { kind: 'ramp', id: 'ramp-P1', socket: 'P1', socketPart: 'ramp', params: { x: 812, y: 580 } } },
        ],
        placement: { mode: 'sockets', sockets: [{ id: 'P1', type: 'plank', at: { x: 802, y: 580 }, accepts: ['plank', 'ramp'], snapRadius: 80 }] },
        tray: [{ part: 'plank', count: 1 }, { part: 'ramp', count: 1, variants: ['down-left'] }],
      },
      deps,
    );
    const withPlank = new WorkshopWorld(Matter, def, { P1: { part: 'plank' } });
    expect(() => withPlank.handle('plank-P1')).not.toThrow();
    expect(() => withPlank.handle('ramp-P1')).toThrow(/ramp-P1/);
    const withRamp = new WorkshopWorld(Matter, def, { P1: { part: 'ramp', variant: 'down-left' } });
    expect(() => withRamp.handle('ramp-P1')).not.toThrow();
    expect(() => withRamp.handle('plank-P1')).toThrow(/plank-P1/);
  });

  it('[AC-05] the ramp part takes flip: true (a fixed down-left ramp, the L3 ramp B) and it equals the down-left variant', () => {
    const build = (params: unknown, variant?: string) => {
      const engine = Matter.Engine.create();
      const ctx = { M: Matter, world: engine.world, j: (v: number) => v, addStatic: () => { throw new Error('unused'); }, emit: () => undefined, placement: {}, timeScale: 1.25, gravity: engine.gravity } as never;
      const body = rampFactory.build(ctx, { id: 'r', params: rampFactory.params.parse(params), variant }).bodies.ramp as unknown as { vertices: Array<{ x: number; y: number }> };
      return body.vertices.map((v) => [v.x, v.y]);
    };
    const flipped = build({ x: 880, y: 580, flip: true });
    const variant = build({ x: 880, y: 580 }, 'down-left');
    const plain = build({ x: 880, y: 580 });
    expect(flipped).toEqual(variant);
    expect(flipped).not.toEqual(plain);
    expect(rampFactory.params.parse({ x: 1, y: 2 })).toMatchObject({ flip: false });
  });

  it('[AC-05] plankFoot defaults to a standing plank (deg 90); a snap variant still overrides it', () => {
    expect(plankFootFactory.params.parse({ x: 802 })).toMatchObject({ deg: 90, lean: 'R', y: 700, len: 240 });
  });

  const freeDef = (extra: LevelDef['build'] = []): FreeBoardDef => ({
    build: [{ fixture: { kind: 'floor', y: 700 } }, ...extra],
    sensors: [],
    placement: {
      mode: 'free',
      sockets: [
        { id: 'S1', type: 'ramp', at: { x: 640, y: 380 }, accepts: ['ramp'], snapRadius: 150 },
        { id: 'S2', type: 'ramp', at: { x: 1000, y: 300 }, accepts: ['ramp'], snapRadius: 150 },
        { id: 'ramp-a', type: 'free', at: { x: 640, y: 380 }, accepts: ['ramp'], snapRadius: 1 },
        { id: 'ramp-b', type: 'free', at: { x: 640, y: 380 }, accepts: ['ramp'], snapRadius: 1 },
      ],
    },
  });
  const RAMP = { kind: 'ramp', shape: rectShape(240, 140) };

  it('[AC-05] free legality includes static parts: a basket (walls + floor) and a fixed (unsocketed) ramp are obstacles', () => {
    const def = freeDef([
      { part: { kind: 'basket', id: 'pot', params: { x0: 270, x1: 380, top: 630 } } },
      { part: { kind: 'ramp', id: 'rampB', params: { x: 880, y: 580, flip: true } } },
      { part: { kind: 'ramp', id: 'ramp-a', socket: 'ramp-a', params: { x: 640, y: 380 } } },
    ]);
    const statics = staticPartsPlaced(def);
    expect(statics).toHaveLength(4); // pot left, right, floor + ramp B (a socketed ramp is a kid part, not a static)
    const none = new Set<string>();
    expect(resolveFreeDropForDef(def, RAMP, { x: 325, y: 600 }, none, [])).toEqual({ accepted: false, reason: 'too-far' }); // into the pot
    expect(resolveFreeDropForDef(def, RAMP, { x: 880, y: 560 }, none, [])).toEqual({ accepted: false, reason: 'too-far' }); // onto ramp B
    expect(resolveFreeDropForDef(def, RAMP, { x: 400, y: 300 }, none, [])).toMatchObject({ accepted: true, socketId: 'ramp-a' });
  });

  it('[AC-05] the free resolver snaps to the nearest accepting, free, legal typed socket within the magnet radius; never with the magnet off', () => {
    const def = freeDef();
    const none = new Set<string>();
    const magnet = { radiusBoard: 60, magnet: true };
    expect(resolveFreeDropForDef(def, RAMP, { x: 680, y: 400 }, none, [], [], magnet)).toEqual({ accepted: true, socketId: 'S1', x: 640, y: 380 });
    // Outside the radius: rests free under the first free socket, at the drop.
    expect(resolveFreeDropForDef(def, RAMP, { x: 760, y: 380 }, none, [], [], magnet)).toEqual({ accepted: true, socketId: 'ramp-a', x: 760, y: 380 });
    // The parent's snap switch off: the same release stays free.
    expect(resolveFreeDropForDef(def, RAMP, { x: 680, y: 400 }, none, [], [], { radiusBoard: 60, magnet: false })).toEqual({ accepted: true, socketId: 'ramp-a', x: 680, y: 400 });
    // An occupied slot does not attract: free drop instead.
    expect(resolveFreeDropForDef(def, RAMP, { x: 680, y: 400 }, new Set(['S1']), [], [], magnet)).toEqual({ accepted: true, socketId: 'ramp-a', x: 680, y: 400 });
    // A slot that does not accept the part does not attract it.
    const other = { kind: 'plank', shape: rectShape(240, 20) };
    const mixed: FreeBoardDef = { ...def, placement: { mode: 'free', sockets: [...def.placement.sockets, { id: 'pf', type: 'free', at: { x: 0, y: 0 }, accepts: ['plank'], snapRadius: 1 }] } };
    expect(resolveFreeDropForDef(mixed, other, { x: 680, y: 400 }, none, [], [], magnet)).toEqual({ accepted: true, socketId: 'pf', x: 680, y: 400 });
    // No magnet options (the old call): never snaps.
    expect(resolveFreeDropForDef(def, RAMP, { x: 645, y: 382 }, none, [])).toEqual({ accepted: true, socketId: 'ramp-a', x: 645, y: 382 });
  });

  // Review finding: a goal emitted outside phase b / c (a mechanism in phase a, a collision callback during the engine advance) must also
  // end an endOnGoal run, on its own step (phase a: before the advance, endStep = n; advance: after it, endStep = n + 1, as phase g).
  const emitter = (when: 'mechanism' | 'collision'): PartFactory<{ x: number; y: number }> => ({
    kind: 'zone',
    params: z.object({ x: z.number(), y: z.number() }),
    build(ctx, inst) {
      const b = ctx.M.Bodies.rectangle(inst.params.x, inst.params.y, 400, 20, { isStatic: true });
      b.label = inst.id;
      ctx.M.Composite.add(ctx.world, b);
      let fired = false;
      return {
        bodies: { main: b },
        mechanism: (s) => {
          if (when === 'mechanism' && s.running && s.n === 5 && !fired) {
            fired = true;
            s.emit('pop:pad');
          }
        },
        onCollision: (s) => {
          if (when === 'collision' && !fired) {
            fired = true;
            s.emit('pop:pad');
          }
        },
      };
    },
  });
  const popDef = (): LevelDef =>
    parseLevelDef(
      {
        ...basketDef(true),
        build: [{ fixture: { kind: 'floor' } }, { part: { kind: 'zone', id: 'pad', params: { x: 300, y: 600 } } }],
        goal: { id: 'goal:pop', when: 'pop:*' },
        winWhen: { all: ['goal:pop'] },
      },
      deps,
    );

  it('[AC-05] endOnGoal ends the run on a goal emitted by a mechanism (phase a), on that step', () => {
    usePartFactory('zone', emitter('mechanism'));
    const world = new WorkshopWorld(Matter, popDef(), {});
    playOut(world);
    const goal = world.events.find((e) => e.id === 'goal:pop');
    expect(goal?.step).toBe(5);
    expect(world.run.result).toBe('win');
    expect(world.run.endStep).toBe(5);
  });

  it('[AC-05] endOnGoal ends the run on a goal emitted by a collision callback during the engine advance (endStep = that step + 1)', () => {
    usePartFactory('zone', emitter('collision'));
    const world = new WorkshopWorld(Matter, popDef(), {});
    playOut(world);
    const goal = world.events.find((e) => e.id === 'goal:pop');
    expect(goal).toBeDefined();
    expect(world.run.result).toBe('win');
    expect(world.run.endStep).toBe((goal?.step ?? -2) + 1);
  });

  it('[AC-05] the static legality shapes follow the factories\' params (a fixed ramp\'s own polygon, flipped; the basket\'s defaults)', () => {
    const tri = [{ x: -50, y: 0 }, { x: 50, y: 0 }, { x: 40, y: -30 }];
    const shapes = staticPartsPlaced({
      build: [
        { part: { kind: 'ramp', id: 'r', params: { x: 500, y: 400, polygon: tri, flip: true } } },
        { part: { kind: 'basket', id: 'b', params: { x0: 100, x1: 200, top: 600 } } },
      ],
    });
    expect(shapes[0]).toEqual({ shape: { kind: 'poly', points: tri.map((v) => ({ x: -v.x, y: v.y })) }, at: { x: 500, y: 400 } });
    expect(shapes).toHaveLength(4);
  });
});

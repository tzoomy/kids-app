// Workshop engine P1: WorkshopWorld step contract (design §4.1), on a tiny def (floor, chute x 640, ball at (640, 115), one bell).
// Headless with Phaser's bundled Matter build, like the L20 sim50 test. The L20 golden equivalence is Task 14's job.
import { describe, expect, it, vi } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import { parseLevelDef, type LevelDef, type Placement } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import type { PartFactory } from '../../src/games/mysteryEgg/workshop/engine/partTypes';
import { simulate } from '../../src/games/mysteryEgg/workshop/engine/simulate';
import { WorkshopWorld } from '../../src/games/mysteryEgg/workshop/engine/world';
import { usePartFactory } from './helpers/partFactoryGuard';
import { z } from 'zod';

const Matter = MatterModule as unknown as WorkshopMatter;
const STEP = 1000 / 60;

const deps = { hooks: new Set<string>(), voKeys: new Set(['t-goal']), artIds: new Set<string>() };

/** Copied (not imported) from the schema test's validDef(), reduced to the tiny world. `extraBuild` goes between floor and chute. */
function tinyDef(opts: { extraBuild?: unknown[]; run?: Record<string, number>; ballY?: number; winWhen?: unknown; failReasons?: unknown[] } = {}): LevelDef {
  return parseLevelDef(
    {
      id: 20,
      title: { fr: 'Test' },
      markerBand: 'advanced',
      theme: 'dawn',
      world: { width: 1280, height: 800 },
      run: { settleSteps: 60, timeoutSteps: 960, ...opts.run },
      build: [{ fixture: { kind: 'floor' } }, ...(opts.extraBuild ?? []), { fixture: { kind: 'chute', x: 640 } }],
      start: { part: { kind: 'ball', id: 'std', params: { x: 640, y: opts.ballY ?? 115 } } },
      sensors: [{ id: 'bell', at: { x: 640, y: 600 } }],
      goal: { id: 'goal:bell', when: 'bell:bell:std' },
      winWhen: opts.winWhen ?? { all: ['bell:bell:std'] },
      failReasons: opts.failReasons ?? [{ reason: 'no-goal' }],
      placement: {
        mode: 'sockets',
        sockets: [{ id: 'S1', type: 'free', at: { x: 300, y: 300 }, accepts: ['zone'], snapRadius: 60 }],
      },
      tray: [{ part: 'zone', count: 1 }],
      solutions: [{ S1: { part: 'zone' } }],
      hints: { ladder: 'short-2', glowOrder: ['S1'] },
      vo: { ear: 't-goal' },
      art: {},
    },
    deps,
  );
}

function playOut(world: WorkshopWorld): void {
  world.release();
  let guard = 0;
  while (world.step()) if (++guard > 5000) throw new Error('run did not end');
}

/** A test-only factory on kind 'zone' (batch B, unregistered in Task 4): a static marker at a jittered (x, y), with counting behaviours. */
interface Probe {
  x: number;
  y: number;
  dynamic?: boolean;
}
const calls = { mechanism: 0, observe: 0, collision: 0 };
const probeFactory: PartFactory<Probe> = {
  kind: 'zone',
  params: z.object({ x: z.number(), y: z.number(), dynamic: z.boolean().optional() }),
  build(ctx, inst) {
    const b = ctx.M.Bodies.circle(ctx.j(inst.params.x), ctx.j(inst.params.y), 10, { isStatic: !inst.params.dynamic });
    b.label = inst.id;
    ctx.M.Composite.add(ctx.world, b);
    return {
      bodies: { main: b },
      mechanism: () => { calls.mechanism++; },
      observe: () => { calls.observe++; },
      onCollision: () => { calls.collision++; },
    };
  },
};
function withProbe<T>(fn: () => T): T {
  usePartFactory('zone', probeFactory);
  return fn();
}

describe('WorkshopWorld step contract (design §4.1)', () => {
  it('[AC-10] a second world is built fresh and gives identical events', () => {
    const def = tinyDef();
    const a = new WorkshopWorld(Matter, def, {}, { seed: 3, jitter: 2 });
    const b = new WorkshopWorld(Matter, def, {}, { seed: 3, jitter: 2 });
    expect(a.engine).not.toBe(b.engine);
    playOut(a);
    playOut(b);
    expect(a.events.length).toBeGreaterThan(0);
    expect(b.events).toEqual(a.events);
    expect(b.run).toEqual(a.run);
    expect(b.handle('std').bodies.ball.position).toEqual(a.handle('std').bodies.ball.position);
  });

  it('ball drops and rings the bell', () => {
    const world = new WorkshopWorld(Matter, tinyDef(), {});
    playOut(world);
    // l20World convention: bell:<sensorId>:<body label>; the start ball's label is its instance id 'std'; a bell rings once.
    const bells = world.events.filter((e) => e.id.startsWith('bell:'));
    expect(bells).toHaveLength(1);
    expect(bells[0].id).toBe('bell:bell:std');
    expect(bells[0].step).toBeGreaterThan(0);
    expect(world.run.state).toBe('ended');
    // result/reason come from def.winWhen / def.failReasons at the end (engine/rules.ts); the goal event follows the bell hit.
    expect(world.run.result).toBe('win');
    expect(world.run.reason).toBe('goal');
    expect(world.events.find((e) => e.id === 'goal:bell')?.step).toBe(bells[0].step);
  });

  it('settle steps run before release and emit nothing', () => {
    withProbe(() => {
      calls.mechanism = calls.observe = calls.collision = 0;
      // A dynamic probe falls onto the floor during settle: no behaviour (mechanism/observe/collision) may run, no event fires.
      const def = tinyDef({ extraBuild: [{ part: { kind: 'zone', id: 'probe', params: { x: 300, y: 640, dynamic: true } } }] });
      const world = new WorkshopWorld(Matter, def, {});
      const timing = (world.engine as unknown as { timing: { timestamp: number } }).timing;
      expect(timing.timestamp).toBeCloseTo(def.run.settleSteps * STEP * 1.25, 6);
      expect(world.handle('probe').bodies.main.position.y).toBeGreaterThan(640); // it moved: settle really stepped
      expect(world.events).toEqual([]);
      expect(world.run.state).toBe('idle');
      expect(calls).toEqual({ mechanism: 0, observe: 0, collision: 0 });
      expect(() => world.handle('std')).toThrow(/std/); // no start object before release
      expect(world.step()).toBe(false); // stepping before release does nothing
      world.release();
      world.step();
      expect(calls.mechanism).toBe(1);
      expect(calls.observe).toBe(1);
    });
  });

  it('run ends after 60 rest steps past the 60-step grace, or at timeoutSteps', () => {
    // l20World semantics: rest is counted after the engine step while n > restGraceSteps (n = 61 first), then n++, then the end check.
    // A ball already resting on the floor (y 666 = 700 - r 34) is still from n = 61 on: restSteps reaches 60 on the step with n = 120,
    // n++ makes it 121 = endStep (restGraceSteps + 1 + restSteps).
    const resting = new WorkshopWorld(Matter, tinyDef({ ballY: 666 }), {});
    playOut(resting);
    expect(resting.run.state).toBe('ended');
    expect(resting.run.endStep).toBe(121);

    // The dropped ball bounces past the grace: the run ends restSteps (60) steps after the last step with a moving body, i.e.
    // endStep = lastMoving + 1 + 60 (measured here independently, after each step(), with the def's rest thresholds).
    const def = tinyDef();
    const drop = new WorkshopWorld(Matter, def, {});
    drop.release();
    let k = 0;
    let lastMoving = -1;
    let going = true;
    while (going) {
      going = drop.step();
      const moving = Matter.Composite.allBodies(drop.engine.world).some(
        (b) => !b.isStatic && (b.speed > def.run.restSpeed || b.angularSpeed > def.run.restAngular),
      );
      if (moving) lastMoving = k;
      k++;
    }
    expect(lastMoving).toBeGreaterThan(def.run.restGraceSteps);
    expect(drop.run.endStep).toBe(lastMoving + 1 + def.run.restSteps);

    // timeoutSteps 100 < 121: the end check (n >= timeoutSteps, after n++) stops the run with endStep = 100.
    const timeout = new WorkshopWorld(Matter, tinyDef({ run: { timeoutSteps: 100 } }), {});
    playOut(timeout);
    expect(timeout.run.endStep).toBe(100);
  });

  it('an empty socket draws no jitter', () => {
    withProbe(() => {
      const socketed = { part: { kind: 'zone', id: 'kid', socket: 'S1', params: { x: 300, y: 300 } } };
      const probe = { part: { kind: 'zone', id: 'probe', params: { x: 900, y: 300 } } };
      const opts = { seed: 7, jitter: 2 };
      const pos = (extra: unknown[], placement: Placement) => {
        const w = new WorkshopWorld(Matter, tinyDef({ extraBuild: extra }), placement, opts);
        return { ...w.handle('probe').bodies.main.position };
      };
      const never = pos([probe], {});
      const empty = pos([socketed, probe], {});
      const filled = pos([socketed, probe], { S1: { part: 'zone' } });
      expect(empty).toEqual(never);
      expect(filled).not.toEqual(never); // the filled socket did draw (x, y) first
      const w = new WorkshopWorld(Matter, tinyDef({ extraBuild: [socketed, probe] }), {}, opts);
      expect(() => w.handle('kid')).toThrow(/kid/); // no body for the empty socket
    });
  });

  it('an unregistered part kind throws', () => {
    usePartFactory('zone', undefined);
    const def = tinyDef({ extraBuild: [{ part: { kind: 'zone', id: 'z1', params: {} } }] });
    expect(() => new WorkshopWorld(Matter, def, {})).toThrow(/zone/);
  });
});

describe('WorkshopWorld teardown (Grok #4)', () => {
  type Listeners = { events: Record<string, unknown[] | undefined> };
  const listenerCount = (w: WorkshopWorld): number => (w.engine as unknown as Listeners).events.collisionStart?.length ?? 0;
  /** Fires a `collisionStart` with one pair of the probe ball against the floor-less fixture body: the part's onCollision sees it. */
  function fakeCollision(w: WorkshopWorld): void {
    const b = w.handle('probe').bodies.main;
    (Matter as unknown as { Events: { trigger(o: unknown, n: string, e: unknown): void } }).Events.trigger(w.engine, 'collisionStart', { pairs: [{ bodyA: b, bodyB: b }] });
  }
  const probeDef = (): LevelDef => tinyDef({ extraBuild: [{ part: { kind: 'zone', id: 'probe', params: { x: 300, y: 300, dynamic: true } } }] });

  it('[AC-13] destroy() removes the collisionStart listener: a pair no longer reaches a part, the listener count is 0', () => {
    withProbe(() => {
      const w = new WorkshopWorld(Matter, probeDef(), {});
      expect(listenerCount(w)).toBe(1);
      calls.collision = 0;
      fakeCollision(w);
      expect(calls.collision).toBe(1); // the spy sees pairs while the world lives
      w.destroy();
      expect(listenerCount(w)).toBe(0);
      fakeCollision(w);
      expect(calls.collision).toBe(1);
    });
  });

  it('[AC-13] destroy() empties the engine world and is idempotent; step() and release() are no-ops afterwards', () => {
    const w = new WorkshopWorld(Matter, tinyDef(), {});
    w.release();
    expect(w.step()).toBe(true);
    const m = Matter as unknown as WorkshopMatter;
    expect(m.Composite.allBodies(w.engine.world).length).toBeGreaterThan(0);
    w.destroy();
    expect(m.Composite.allBodies(w.engine.world)).toHaveLength(0);
    expect(() => { w.destroy(); }).not.toThrow();
    const n = w.events.length;
    expect(w.step()).toBe(false);
    expect(w.events).toHaveLength(n);
    const fresh = new WorkshopWorld(Matter, tinyDef(), {});
    fresh.destroy();
    fresh.release();
    expect(fresh.run.state).toBe('idle');
    expect(fresh.step()).toBe(false);
    expect(fresh.sensors).toHaveLength(0);
  });
});

describe('sensors order contract (levelDef.ts `sensors`, authoring guide)', () => {
  /** Two sensors at the same point: the ball rings both on the same step, so only the list order decides which event comes first. */
  function twoSensorDef(order: ['a', 'b'] | ['b', 'a']): LevelDef {
    const base = tinyDef();
    return parseLevelDef(
      {
        ...base,
        sensors: order.map((id) => ({ id, at: { x: 640, y: 600 } })),
        goal: { id: 'goal:b', when: 'bell:b:std', requires: ['bell:a:std'] },
        winWhen: { all: ['goal:b'] },
      },
      deps,
    );
  }

  it('[AC-12] a goal whose requires are rung on the same step is emitted only when the required sensor is listed BEFORE the goal sensor', () => {
    const listedFirst = new WorkshopWorld(Matter, twoSensorDef(['a', 'b']), {});
    playOut(listedFirst);
    expect(listedFirst.events.map((e) => e.id)).toEqual(expect.arrayContaining(['bell:a:std', 'bell:b:std', 'goal:b']));
    expect(listedFirst.run.result).toBe('win');

    const listedAfter = new WorkshopWorld(Matter, twoSensorDef(['b', 'a']), {});
    playOut(listedAfter);
    const ids = listedAfter.events.map((e) => e.id);
    expect(ids).toEqual(expect.arrayContaining(['bell:a:std', 'bell:b:std']));
    expect(ids).not.toContain('goal:b'); // `requires` is checked against events already emitted, in sensor order
    expect(listedAfter.run.result).toBe('fail');
  });
});

describe('a fail-rule gap on the live path (Grok #9)', () => {
  const gapDef = (): LevelDef =>
    tinyDef({
      winWhen: { all: ['x:never'] },
      failReasons: [{ reason: 'first', if: 'a:never' }, { reason: 'last-rule', if: 'b:never' }],
    });

  it('[AC-14] a WorkshopWorld whose fail rules have a gap still ends with result fail and the last rule reason (logged once, no throw)', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const world = new WorkshopWorld(Matter, gapDef(), {});
      expect(() => playOut(world)).not.toThrow();
      expect(world.run.state).toBe('ended');
      expect(world.run.result).toBe('fail');
      expect(world.run.reason).toBe('last-rule');
      expect(err).toHaveBeenCalledTimes(1);
    } finally {
      err.mockRestore();
    }
  });

  it('[AC-14] simulate keeps the strict rules: the same gap throws', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      expect(() => simulate(Matter, gapDef(), {})).toThrow(/no fail rule matched/);
      expect(err).not.toHaveBeenCalled();
    } finally {
      err.mockRestore();
    }
  });

  it('[AC-13] simulate destroys its world once per call (returned run and events stay readable), also when the run throws', () => {
    const destroy = vi.spyOn(WorkshopWorld.prototype, 'destroy');
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const out = simulate(Matter, tinyDef(), {});
      expect(destroy).toHaveBeenCalledTimes(1);
      expect(out.run.state).toBe('ended');
      expect(Array.isArray(out.events)).toBe(true);
      destroy.mockClear();
      expect(() => simulate(Matter, gapDef(), {})).toThrow(/no fail rule matched/);
      expect(destroy).toHaveBeenCalledTimes(1);
      destroy.mockClear();
      expect(() => simulate(Matter, tinyDef(), { S9: { part: 'zone' } } as never)).toThrow(/unknown socket/);
      expect(destroy).not.toHaveBeenCalled(); // no world was made
    } finally {
      destroy.mockRestore();
      err.mockRestore();
    }
  });
});

describe('busy() keep-alive (Grok #7, AC-16)', () => {
  /** A static marker whose busy() is true for the first `busySteps` mechanism calls (one per step), then false. */
  const busyFactory = (busySteps: number): PartFactory<Probe> => ({
    kind: 'zone',
    params: z.object({ x: z.number(), y: z.number() }),
    build(ctx, inst) {
      const b = ctx.M.Bodies.circle(ctx.j(inst.params.x), ctx.j(inst.params.y), 10, { isStatic: true });
      b.label = inst.id;
      ctx.M.Composite.add(ctx.world, b);
      let seen = 0;
      return { bodies: { main: b }, mechanism: () => { seen++; }, busy: () => seen <= busySteps };
    },
  });
  const endStep = (busySteps: number | null, timeoutSteps = 960): number => {
    const def = tinyDef({ run: { timeoutSteps }, extraBuild: busySteps === null ? [] : [{ part: { kind: 'zone', id: 'probe', params: { x: 300, y: 640 } } }] });
    usePartFactory('zone', busyFactory(busySteps ?? 0));
    const world = new WorkshopWorld(Matter, def, {});
    playOut(world);
    return world.run.endStep ?? -1;
  };

  it('[AC-16] a part whose busy() is true holds the run open: the rest counter stays at 0 until busy() returns false', () => {
    const plain = endStep(null);
    expect(plain).toBeLessThan(300); // the ball rests, then 60 rest steps past the 60-step grace
    // busy for 400 steps: the run cannot end by rest before busy() goes false, and ends 60 rest steps after that.
    const held = endStep(400);
    expect(held).toBeGreaterThanOrEqual(400 + 60);
    expect(held).toBeLessThanOrEqual(400 + 62);
  });

  it('[AC-16] the timeout still ends a busy run', () => {
    expect(endStep(100000, 500)).toBe(500);
  });
});

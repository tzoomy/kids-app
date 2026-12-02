// Workshop engine P2 Task 3 (AC-25): the default-off run-end options `run.endOnGoal`, `run.bounds` and `run.endEvents`, on a
// synthetic one-ball def (floor, chute x 640, ball at (640, 115), one bell at (640, 600)). Headless, like the world test.
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import { parseLevelDef, type LevelDef } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import type { PartFactory } from '../../src/games/mysteryEgg/workshop/engine/partTypes';
import { WorkshopWorld } from '../../src/games/mysteryEgg/workshop/engine/world';
import { usePartFactory } from './helpers/partFactoryGuard';

const Matter = MatterModule as unknown as WorkshopMatter;
const deps = { hooks: new Set<string>(), voKeys: new Set(['t-goal']), artIds: new Set<string>() };

interface Opts {
  run?: Record<string, unknown>;
  build?: unknown[];
  sensors?: unknown[];
  failReasons?: unknown[];
  start?: unknown;
}

function def(o: Opts = {}): LevelDef {
  return parseLevelDef(
    {
      id: 20,
      title: { fr: 'Test' },
      markerBand: 'advanced',
      theme: 'dawn',
      world: { width: 1280, height: 800 },
      run: { settleSteps: 60, timeoutSteps: 960, ...o.run },
      build: [{ fixture: { kind: 'floor' } }, ...(o.build ?? []), { fixture: { kind: 'chute', x: 640 } }],
      start: o.start ?? { part: { kind: 'ball', id: 'std', params: { x: 640, y: 115 } } },
      sensors: o.sensors ?? [{ id: 'bell', at: { x: 640, y: 600 } }],
      goal: { id: 'goal:bell', when: 'bell:bell:std' },
      winWhen: { all: ['bell:bell:std'] },
      failReasons: o.failReasons ?? [{ reason: 'no-goal' }],
      placement: { mode: 'sockets', sockets: [{ id: 'S1', type: 'free', at: { x: 300, y: 300 }, accepts: ['zone'], snapRadius: 60 }] },
      tray: [{ part: 'zone', count: 1 }],
      solutions: [{ S1: { part: 'zone' } }],
      hints: { ladder: 'short-2', glowOrder: ['S1'] },
      vo: { ear: 't-goal' },
      art: {},
    },
    deps,
  );
}

const ENDS = [
  { reason: 'out-of-bounds', if: 'run:out-of-bounds' },
  { reason: 'at-rest', if: 'run:at-rest' },
  { reason: 'timeout', if: 'run:timeout' },
  { reason: 'no-goal' },
];
/** A sensor no ball ever reaches, so a run ends by bounds, rest or timeout. */
const FAR_SENSOR = [{ id: 'bell', at: { x: 100, y: 100 } }];

function play(d: LevelDef): WorkshopWorld {
  const world = new WorkshopWorld(Matter, d, {});
  world.release();
  let guard = 0;
  while (world.step()) if (++guard > 5000) throw new Error('run did not end');
  return world;
}
const runEvents = (w: WorkshopWorld): string[] => w.events.filter((e) => e.id.startsWith('run:')).map((e) => e.id);

describe('workshop engine run-end options', () => {
  it('[AC-25] the options default off', () => {
    const run = def().run;
    expect(run.endOnGoal).toBe(false);
    expect(run.endEvents).toBe(false);
    expect(run.bounds).toBeUndefined();
  });

  it('[AC-25] endOnGoal ends the run at once on the goal, as a win, without advancing the engine again', () => {
    const off = play(def());
    const goalOff = off.events.find((e) => e.id === 'goal:bell')!;
    expect(goalOff).toBeDefined();
    expect(off.run.endStep).toBeGreaterThan(goalOff.step); // today the run plays on to rest

    const on = new WorkshopWorld(Matter, def({ run: { endOnGoal: true } }), {});
    on.release();
    let steps = 0;
    while (on.step()) steps++;
    const goal = on.events.find((e) => e.id === 'goal:bell')!;
    expect(goal.step).toBe(goalOff.step);
    expect(on.run.state).toBe('ended');
    expect(on.run.result).toBe('win');
    expect(on.run.reason).toBe('goal');
    expect(on.run.endStep).toBe(goal.step); // endStep = engine advances so far, no increment
    expect(steps).toBe(goal.step - 1); // the goal is seen right after the advance that made n = goal.step: that step() returned false
    expect(runEvents(on)).toEqual([]); // endEvents is off
  });

  it('[AC-25] bounds: the start ball past maxY ends the run as out-of-bounds, named by run:out-of-bounds with endEvents', () => {
    const w = play(def({ sensors: FAR_SENSOR, run: { bounds: { minX: 0, maxX: 1280, maxY: 300 }, endEvents: true }, failReasons: ENDS }));
    expect(w.run.result).toBe('fail');
    expect(w.run.reason).toBe('out-of-bounds');
    expect(runEvents(w)).toEqual(['run:out-of-bounds']);
    const ball = w.handle('std').bodies.ball;
    expect(ball.position.y).toBeGreaterThan(300);
    expect(w.events.at(-1)).toEqual({ id: 'run:out-of-bounds', step: w.run.endStep });
    // endStep is the count after the increment: the ball was inside the bounds one step earlier.
    expect(w.run.endStep).toBeGreaterThan(0);
  });

  it('[AC-25] bounds: minX and maxX also end the run', () => {
    const mk = (b: object): WorkshopWorld => play(def({ sensors: FAR_SENSOR, run: { bounds: b, endEvents: true }, failReasons: ENDS }));
    expect(mk({ minX: 700, maxX: 1280, maxY: 900 }).run.reason).toBe('out-of-bounds'); // ball x 640 < minX
    expect(mk({ minX: 0, maxX: 600, maxY: 900 }).run.reason).toBe('out-of-bounds'); // ball x 640 > maxX
  });

  it('[AC-25] endEvents: a ball that comes to rest ends the run with run:at-rest, only that event', () => {
    const w = play(def({ sensors: FAR_SENSOR, run: { restGraceSteps: 0, restSteps: 10, endEvents: true }, failReasons: ENDS }));
    expect(w.run.reason).toBe('at-rest');
    expect(runEvents(w)).toEqual(['run:at-rest']);
    expect(w.run.endStep).toBeLessThan(960);
  });

  it('[AC-25] endEvents: a run that never rests ends with run:timeout, only that event', () => {
    const w = play(def({ sensors: FAR_SENSOR, run: { timeoutSteps: 20, endEvents: true }, failReasons: ENDS }));
    expect(w.run.reason).toBe('timeout');
    expect(w.run.endStep).toBe(20);
    expect(runEvents(w)).toEqual(['run:timeout']);
  });

  it('[AC-25] endEvents with endOnGoal: a win emits no run:* event', () => {
    const w = play(def({ run: { endOnGoal: true, endEvents: true }, failReasons: ENDS }));
    expect(w.run.result).toBe('win');
    expect(runEvents(w)).toEqual([]);
  });

  it('[AC-25] with all options off the run ends as before and the events list has no run:* entry', () => {
    const rest = play(def({ sensors: FAR_SENSOR, run: { restGraceSteps: 0, restSteps: 10 }, failReasons: ENDS }));
    expect(rest.run.reason).toBe('no-goal'); // the run:* rules cannot match
    expect(runEvents(rest)).toEqual([]);
    const timeout = play(def({ sensors: FAR_SENSOR, run: { timeoutSteps: 20 }, failReasons: ENDS }));
    expect(timeout.run.endStep).toBe(20);
    expect(runEvents(timeout)).toEqual([]);
    // Falling far past any bound is not an end without bounds.
    const fall = play(def({ sensors: FAR_SENSOR, run: { timeoutSteps: 60 }, failReasons: ENDS }));
    expect(fall.run.endStep).toBe(60);
    expect(runEvents(fall)).toEqual([]);
  });

  it('[AC-25] bounds look at the start object only: a part of the build falling out does not end the run', () => {
    const probe: PartFactory<{ x: number; y: number }> = {
      kind: 'zone',
      params: z.object({ x: z.number(), y: z.number() }),
      build(ctx, inst) {
        const b = ctx.M.Bodies.circle(inst.params.x, inst.params.y, 10);
        b.label = inst.id;
        ctx.M.Composite.add(ctx.world, b);
        return { bodies: { main: b } };
      },
    };
    usePartFactory('zone', probe);
    const w = play(
      def({
        sensors: FAR_SENSOR,
        // The start ball rests on a shelf under the chute; the probe falls to the floor (y ~ 690), past maxY 600.
        build: [{ fixture: { kind: 'box', x0: 600, y0: 160, x1: 680, y1: 180 } }, { part: { kind: 'zone', id: 'probe', params: { x: 900, y: 100 } } }],
        run: { bounds: { minX: 0, maxX: 1280, maxY: 600 }, endEvents: true, timeoutSteps: 120 },
        failReasons: ENDS,
      }),
    );
    expect(w.handle('probe').bodies.main.position.y).toBeGreaterThan(600);
    expect(w.run.reason).not.toBe('out-of-bounds');
    expect(runEvents(w)).not.toContain('run:out-of-bounds');
  });

  it('[AC-25] endOnGoal with two sensors hit on the same advance (goal sensor first): both bell events are recorded, the run ends once, the goal event is there', () => {
    const sensors = [
      { id: 'bell', at: { x: 640, y: 600 } },
      { id: 'bell2', at: { x: 650, y: 600 } },
    ];
    const off = play(def({ sensors }));
    const hit = (w: WorkshopWorld, id: string) => w.events.find((e) => e.id === id);
    expect(hit(off, 'bell:bell2:std')?.step).toBe(hit(off, 'bell:bell:std')?.step); // the control: without endOnGoal both ring on the same step
    const w = play(def({ sensors, run: { endOnGoal: true, endEvents: true }, failReasons: ENDS }));
    const ids = w.events.map((e) => e.id);
    expect(ids).toContain('bell:bell:std');
    expect(ids).toContain('bell:bell2:std');
    expect(ids.filter((id) => id === 'goal:bell')).toHaveLength(1);
    expect(ids.indexOf('goal:bell')).toBeGreaterThan(ids.indexOf('bell:bell:std'));
    expect(w.run.state).toBe('ended');
    expect(w.run.result).toBe('win');
    expect(w.run.endStep).toBe(hit(w, 'goal:bell')!.step);
    expect(runEvents(w)).toEqual([]); // ended once, by the goal
  });

  // RunWatcher tests the goal first on every advance, so a tie with bounds, rest or timeout is a win.
  describe('goal first on a tie (endOnGoal)', () => {
    /** The goal step and the ball y after every advance of the plain def (no options), n = index. */
    function probeRun(): { goalStep: number; ys: number[] } {
      const w = new WorkshopWorld(Matter, def(), {});
      w.release();
      const ys = [w.handle('std').bodies.ball.position.y];
      while (w.step()) ys.push(w.handle('std').bodies.ball.position.y);
      return { goalStep: w.events.find((e) => e.id === 'goal:bell')!.step, ys };
    }

    it('[AC-25] a bell touched on the advance where the timeout trips is a win, not a timeout', () => {
      const { goalStep } = probeRun();
      const win = play(def({ run: { endOnGoal: true, endEvents: true, timeoutSteps: goalStep }, failReasons: ENDS }));
      expect(win.run.result).toBe('win');
      expect(win.run.endStep).toBe(goalStep);
      expect(runEvents(win)).toEqual([]);
      // Control: one step earlier the timeout wins, and without endOnGoal the same tie is a timeout.
      const early = play(def({ run: { endOnGoal: true, endEvents: true, timeoutSteps: goalStep - 1 }, failReasons: ENDS }));
      expect(early.run.reason).toBe('timeout');
      const off = play(def({ run: { endEvents: true, timeoutSteps: goalStep }, failReasons: ENDS }));
      expect(off.run.reason).toBe('timeout');
    });

    it('[AC-25] a bell touched on the advance where the ball leaves the bounds is a win', () => {
      const { goalStep, ys } = probeRun();
      const maxY = (ys[goalStep - 1] + ys[goalStep]) / 2; // out of bounds first at n = goalStep, the bell's advance
      const run = { bounds: { minX: 0, maxX: 1280, maxY }, endEvents: true };
      const win = play(def({ run: { ...run, endOnGoal: true }, failReasons: ENDS }));
      expect(win.run.result).toBe('win');
      expect(win.run.endStep).toBe(goalStep);
      expect(runEvents(win)).toEqual([]);
      const off = play(def({ run, failReasons: ENDS }));
      expect(off.run.reason).toBe('out-of-bounds');
      expect(off.run.endStep).toBe(goalStep);
    });

    it('[AC-25] rest and timeout on the same advance: at-rest wins', () => {
      const rest = { restGraceSteps: 0, restSteps: 10, endEvents: true };
      const e = play(def({ sensors: FAR_SENSOR, run: rest, failReasons: ENDS })).run.endStep!;
      const w = play(def({ sensors: FAR_SENSOR, run: { ...rest, timeoutSteps: e }, failReasons: ENDS }));
      expect(w.run.endStep).toBe(e);
      expect(w.run.reason).toBe('at-rest');
      expect(runEvents(w)).toEqual(['run:at-rest']);
    });
  });

  describe('a start object with several bodies', () => {
    const duo: PartFactory<{ a: { x: number; y: number }; b: { x: number; y: number } }> = {
      kind: 'zone',
      params: z.object({ a: z.object({ x: z.number(), y: z.number() }), b: z.object({ x: z.number(), y: z.number() }) }),
      build(ctx, inst) {
        const mk = (p: { x: number; y: number }, label: string) => {
          const b = ctx.M.Bodies.circle(p.x, p.y, 10);
          b.label = label;
          ctx.M.Composite.add(ctx.world, b);
          return b;
        };
        return { bodies: { a: mk(inst.params.a, `${inst.id}a`), b: mk(inst.params.b, `${inst.id}b`) } };
      },
    };
    const duoDef = (a: { x: number; y: number }, b: { x: number; y: number }): LevelDef => {
      usePartFactory('zone', duo);
      return def({
        sensors: FAR_SENSOR,
        start: { part: { kind: 'zone', id: 'duo', params: { a, b } } },
        run: { bounds: { minX: 0, maxX: 1000, maxY: 900 }, endEvents: true, timeoutSteps: 200 },
        failReasons: ENDS,
      });
    };

    it('[AC-25] bounds: any start body out of bounds ends the run, whichever one it is', () => {
      const inside = { x: 900, y: 100 };
      const outside = { x: 1200, y: 100 };
      for (const [a, b] of [[inside, outside], [outside, inside]]) {
        const w = play(duoDef(a, b));
        expect(w.run.reason).toBe('out-of-bounds');
        expect(w.run.endStep).toBe(1);
      }
      const both = play(duoDef(inside, { x: 800, y: 100 }));
      expect(both.run.reason).not.toBe('out-of-bounds');
    });
  });
});

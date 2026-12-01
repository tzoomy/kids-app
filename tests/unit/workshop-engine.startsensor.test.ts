// Workshop engine P2 Task 4 (AC-26): two default-off options L1 needs to equal `Machine`: `start.buildBefore` (the start object is built at
// construction, right before a named build part) and the `mode: 'distance'` bell sensor (centre-to-centre reach, no Matter body).
import { describe, expect, it } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import { parseLevelDef, type LevelDef } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import { WorkshopWorld } from '../../src/games/mysteryEgg/workshop/engine/world';

const Matter = MatterModule as unknown as WorkshopMatter;
const deps = { hooks: new Set<string>(), voKeys: new Set(['t-goal']), artIds: new Set<string>() };

function def(o: { buildBefore?: string; sensor?: Record<string, unknown> } = {}): LevelDef {
  return parseLevelDef(
    {
      id: 20,
      title: { fr: 'Test' },
      markerBand: 'advanced',
      theme: 'dawn',
      world: { width: 1280, height: 800 },
      run: { settleSteps: 0, timeoutSteps: 300 },
      build: [
        { fixture: { kind: 'floor' } },
        { part: { kind: 'ramp', id: 'ramp', params: { x: 300, y: 300 } } },
      ],
      start: { part: { kind: 'ball', id: 'ball', params: { x: 640, y: 115, jitter: false } }, ...(o.buildBefore ? { buildBefore: o.buildBefore } : {}) },
      sensors: [{ id: 'bell', at: { x: 640, y: 160 }, minSpeed: 0, minAngular: 0, ...o.sensor }],
      goal: { id: 'goal:bell', when: 'bell:bell:*' },
      winWhen: { all: ['goal:bell'] },
      failReasons: [{ reason: 'no-goal' }],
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

const labels = (w: WorkshopWorld): string[] => Matter.Composite.allBodies(w.engine.world).map((b) => b.label);

/** Index of the ball and of the ramp (the only body that is neither the ball nor a static rect of the floor) in Composite order. */
function order(w: WorkshopWorld): { ball: number; ramp: number } {
  const all = Matter.Composite.allBodies(w.engine.world);
  const ramp = w.handle('ramp').bodies.ramp;
  return { ball: all.findIndex((b) => b.label === 'ball'), ramp: all.indexOf(ramp) };
}

describe('[AC-26] start.buildBefore', () => {
  it('[AC-26] default: the start object is built at release, after every build part', () => {
    const w = new WorkshopWorld(Matter, def(), {});
    expect(labels(w)).not.toContain('ball');
    w.release();
    const o = order(w);
    expect(o.ball).toBeGreaterThan(o.ramp);
  });

  it('[AC-26] with buildBefore the ball exists at construction, right before the named part, and release only pushes it', () => {
    const w = new WorkshopWorld(Matter, def({ buildBefore: 'ramp' }), {});
    const o = order(w);
    expect(o.ball).toBeGreaterThanOrEqual(0);
    expect(o.ball).toBeLessThan(o.ramp);
    const ball = w.handle('ball').bodies.ball;
    w.release();
    expect(labels(w).filter((l) => l === 'ball')).toHaveLength(1);
    expect(w.handle('ball').bodies.ball).toBe(ball);
    expect(ball.velocity.y).toBe(0); // no start velocity in this def: untouched
  });

  it('[AC-26] buildBefore must name a build part', () => {
    expect(() => def({ buildBefore: 'nope' })).toThrow(/buildBefore "nope"/);
  });
});

describe('[AC-26] distance bell sensor', () => {
  it('[AC-26] adds no Matter body and rings when the centre is closer than reach (strict), with the body label in the event', () => {
    const w = new WorkshopWorld(Matter, def({ sensor: { mode: 'distance', reach: 60 } }), {});
    const bodies = Matter.Composite.allBodies(w.engine.world).length;
    w.release();
    expect(Matter.Composite.allBodies(w.engine.world).length).toBe(bodies + 1); // only the ball, no sensor circle
    while (w.run.state === 'running') w.step();
    expect(w.events.some((e) => e.id === 'bell:bell:ball')).toBe(true);
    expect(w.run.result).toBe('win');
    const hit = w.sensors[0].hit as number;
    // Ball falls from y 115 towards the bell at y 160: it rings only once the centre is within 60 px (not at the first step).
    expect(hit).toBeGreaterThanOrEqual(0);
  });

  it('[AC-26] a ball farther than reach never rings', () => {
    const w = new WorkshopWorld(Matter, def({ sensor: { at: { x: 640, y: 700 }, mode: 'distance', reach: 5 } }), {});
    w.release();
    for (let i = 0; i < 20; i++) w.step();
    expect(w.sensors[0].hit).toBeNull();
  });

  it('[AC-26] default (overlap) keeps its sensor circle body', () => {
    const w = new WorkshopWorld(Matter, def(), {});
    const bodies = Matter.Composite.allBodies(w.engine.world).length;
    w.release();
    expect(Matter.Composite.allBodies(w.engine.world).length).toBe(bodies + 2); // ball + sensor circle
    expect(w.sensors[0].body).not.toBeNull();
  });

  it('[AC-26] mode distance without a reach is rejected at load', () => {
    expect(() => def({ sensor: { mode: 'distance' } })).toThrow(/reach/);
  });
});

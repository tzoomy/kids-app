// Workshop engine P1, Task 8: batch-B part factories (notes-sim ports with no live level yet), each on a tiny LevelDef run by
// WorkshopWorld. Where the notes sim has a result for the same setup, the expected numbers below were produced by the sim itself
// (node, TS=1.25, PIN=1, seed 1, jitter 0; /workspace/workshop-v5-notes/sim/levels.cjs + core.cjs + lib4.cjs) and are copied here
// as literals, so this test does not depend on the notes repo.
import { describe, expect, it } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import { parseLevelDef, type LevelDef } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import { WorkshopWorld } from '../../src/games/mysteryEgg/workshop/engine/world';

const Matter = MatterModule as unknown as WorkshopMatter;
const deps = { hooks: new Set<string>(), voKeys: new Set(['t-goal']), artIds: new Set<string>() };

interface DefOpts {
  build: unknown[];
  start?: { kind?: string; id?: string; params: Record<string, unknown>; velocity?: { x: number; y: number } };
  sensors?: unknown[];
  run?: Record<string, number>;
  sockets?: Array<{ id: string; accepts: string[] }>;
}

/** A minimal valid def around `build` (reduced from the world test's tinyDef). Default start: a std ball resting far left. */
function mkDef(o: DefOpts): LevelDef {
  const start = o.start ?? { params: { x: 100, y: 666, jitter: false } };
  const sockets = o.sockets ?? [{ id: 'S1', accepts: ['zone'] }];
  return parseLevelDef(
    {
      id: 20,
      title: { fr: 'Test' },
      markerBand: 'advanced',
      theme: 'dawn',
      world: { width: 1280, height: 800 },
      run: { settleSteps: 0, timeoutSteps: 900, ...o.run },
      build: o.build,
      start: { part: { kind: start.kind ?? 'ball', id: start.id ?? 'std', params: start.params }, velocity: start.velocity ?? { x: 0, y: 0 } },
      sensors: o.sensors ?? [],
      goal: { id: 'goal:x', when: 'never:x' },
      winWhen: { all: ['never:x'] },
      failReasons: [{ reason: 'no-goal' }],
      placement: { mode: 'sockets', sockets: sockets.map((s) => ({ ...s, type: 'free', at: { x: 0, y: 0 }, snapRadius: 60 })) },
      tray: [{ part: 'zone', count: 1 }],
      solutions: [{ [sockets[0].id]: { part: sockets[0].accepts[0] } }],
      hints: { ladder: 'short-2', glowOrder: [sockets[0].id] },
      vo: { ear: 't-goal' },
      art: {},
    },
    deps,
  );
}

const floor = { fixture: { kind: 'floor' } };
const part = (kind: string, id: string, params: Record<string, unknown>, socket?: string) => ({ part: { kind, id, params, ...(socket ? { socket } : {}) } });

function play(world: WorkshopWorld): WorkshopWorld {
  world.release();
  let guard = 0;
  while (world.step()) if (++guard > 5000) throw new Error('run did not end');
  return world;
}
const ids = (w: WorkshopWorld, prefix: string) => w.events.filter((e) => e.id.startsWith(prefix)).map((e) => [e.step, e.id]);

describe('batch-B part factories behave as in the notes sim (design §6.2, §6.4)', () => {
  // ---- basket / zone (lib4 l.31-34, l.62) -------------------------------------------------------------------------------------

  it('[AC-05] basket: open-top static walls (wall 12 default); a ball inside emits basket:<id>:<label> once', () => {
    const def = mkDef({
      build: [floor, part('basket', 'pot', { x0: 560, x1: 720, top: 600, bottom: 700 })],
      start: { params: { x: 640, y: 400, jitter: false } },
    });
    const w = new WorkshopWorld(Matter, def, {});
    // lib4 basket(): box(x0-wall, top, x0, bottom), box(x1, top, x1+wall, bottom), box(x0-wall, bottom-wall, x1+wall, bottom).
    const walls = Matter.Composite.allBodies(w.engine.world).filter((b) => b.isStatic).slice(1);
    expect(walls.map((b) => [b.position.x, b.position.y])).toEqual([[554, 650], [726, 650], [640, 694]]);
    play(w);
    expect(ids(w, 'basket:')).toHaveLength(1);
    expect(ids(w, 'basket:')[0][1]).toBe('basket:pot:std');
  });

  it('[AC-05] basket counts balls only: a domino standing inside emits nothing', () => {
    const def = mkDef({
      build: [floor, part('basket', 'pot', { x0: 560, x1: 720, top: 600, bottom: 700 }), part('dominoRow', 'row', { fixed: [640], tableTop: 688, insertAt: 0 })],
    });
    const w = play(new WorkshopWorld(Matter, def, {}));
    const dom = w.handle('row').bodies.dom640;
    expect(dom.position.x).toBeGreaterThan(560);
    expect(dom.position.x).toBeLessThan(720);
    expect(dom.position.y).toBeGreaterThan(600); // it really is inside the box
    expect(ids(w, 'basket:')).toEqual([]);
  });

  it('[AC-05] zone: any dynamic body inside, or only the labels in the filter, emits zone:<id>:<label>', () => {
    const build = (labels?: string[]) => [floor, part('dominoRow', 'row', { fixed: [640], tableTop: 700, insertAt: 0 }), part('zone', 'z', { x0: 600, y0: 500, x1: 680, y1: 700, ...(labels ? { labels } : {}) })];
    const any = play(new WorkshopWorld(Matter, mkDef({ build: build() }), {}));
    expect(ids(any, 'zone:')).toEqual([[0, 'zone:z:dom640']]);
    const filtered = play(new WorkshopWorld(Matter, mkDef({ build: build(['std']) }), {}));
    expect(ids(filtered, 'zone:')).toEqual([]);
    // The filtered zone does fire for the ball once it falls into the zone.
    const ball = play(new WorkshopWorld(Matter, mkDef({ build: build(['std']), start: { params: { x: 610, y: 300, jitter: false } } }), {}));
    expect(ids(ball, 'zone:').map((e) => e[1])).toEqual(['zone:z:std']);
  });
});

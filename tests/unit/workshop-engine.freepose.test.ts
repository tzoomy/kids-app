// Workshop engine P2, Task 2 (AC-24): a Placement entry may carry a free pose `at` and an `angle` (degrees, clockwise, about the
// art centre) that reach the `ramp` part factory, building the same body as the legacy Machine.placeRampAt. Default-off: without
// them the factory is exactly what the L20 golden recorded.
import { describe, expect, it } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import { RAMP_POLY } from '../../src/games/mysteryEgg/layout';
import { Machine, type MatterLib } from '../../src/games/mysteryEgg/machine';
import { PHYSICS_TIME_SCALE } from '../../src/games/mysteryEgg/physicsConfig';
import { parseLevelDef, placementSchema, type LevelDef, type Placement } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import { WorkshopWorld } from '../../src/games/mysteryEgg/workshop/engine/world';

const Matter = MatterModule as unknown as WorkshopMatter;
const MachineMatter = MatterModule as unknown as MatterLib;

const deps = { hooks: new Set<string>(), voKeys: new Set(['t-goal']), artIds: new Set<string>() };

/** A one-ramp def (floor, ramp at socket R1 with fallback params x 100, y 100, chute, ball), reduced from the world test's tinyDef. */
function rampDef(kind = 'ramp'): LevelDef {
  return parseLevelDef(
    {
      id: 20,
      title: { fr: 'Test' },
      markerBand: 'advanced',
      theme: 'dawn',
      world: { width: 1280, height: 800 },
      run: { settleSteps: 60, timeoutSteps: 960 },
      build: [
        { fixture: { kind: 'floor' } },
        { part: { kind, id: 'ramp', socket: 'R1', params: { x: 100, y: 100 } } },
        { fixture: { kind: 'chute', x: 640 } },
      ],
      start: { part: { kind: 'ball', id: 'std', params: { x: 640, y: 115 } } },
      sensors: [{ id: 'bell', at: { x: 640, y: 600 } }],
      goal: { id: 'goal:bell', when: 'bell:bell:std' },
      winWhen: { all: ['bell:bell:std'] },
      failReasons: [{ reason: 'no-goal' }],
      placement: { mode: 'sockets', sockets: [{ id: 'R1', type: 'ramp', at: { x: 440, y: 430 }, accepts: ['ramp'], snapRadius: 150 }] },
      tray: [{ part: 'ramp', count: 1 }],
      solutions: [{ R1: { part: 'ramp' } }],
      hints: { ladder: 'short-2', glowOrder: ['R1'] },
      vo: { ear: 't-goal' },
      art: {},
    },
    deps,
  );
}

/** WorkshopBody does not type `vertices`; Matter bodies carry them. */
const verts = (b: unknown) => (b as { vertices: Array<{ x: number; y: number }> }).vertices.map((v) => ({ x: v.x, y: v.y }));

function worldRamp(put: Placement[string], opts: { jitter?: number; seed?: number; kind?: string } = {}) {
  const world = new WorkshopWorld(Matter, rampDef(opts.kind), { R1: put }, { jitter: 0, seed: opts.seed, ...(opts.jitter !== undefined ? { jitter: opts.jitter } : {}) });
  const body = Object.values(world.handle('ramp').bodies)[0];
  const out = { vertices: verts(body), position: { x: body.position.x, y: body.position.y }, isStatic: body.isStatic };
  world.destroy();
  return out;
}

function machineRamp(pose: { x: number; y: number }, angle: number) {
  const engine = MachineMatter.Engine.create();
  const machine = new Machine(MachineMatter, engine, undefined, PHYSICS_TIME_SCALE);
  machine.placeRampAt(pose, angle);
  const v = machine.rampVertices();
  machine.dispose();
  return v;
}

describe('[AC-24] a Placement entry carries a free pose and angle', () => {
  it('[AC-24] a ramp placed with at/angle builds the same body as Machine.placeRampAt', () => {
    const pose = { x: 437.25, y: 418.5 };
    for (const angle of [0, 30, -17.5, 90]) {
      const ref = machineRamp(pose, angle);
      const got = worldRamp({ part: 'ramp', at: pose, angle });
      expect(got.vertices).toEqual(ref);
      expect(got.isStatic).toBe(true);
    }
  });

  it('[AC-24] the placement schema accepts at/angle and rejects a malformed pose', () => {
    expect(placementSchema.parse({ R1: { part: 'ramp', at: { x: 1, y: 2 }, angle: 30 } })).toEqual({ R1: { part: 'ramp', at: { x: 1, y: 2 }, angle: 30 } });
    expect(placementSchema.parse({ R1: { part: 'ramp' } })).toEqual({ R1: { part: 'ramp' } });
    expect(() => placementSchema.parse({ R1: { part: 'ramp', at: { x: 1 } } })).toThrow();
    expect(() => placementSchema.parse({ R1: { part: 'ramp', angle: 'left' } })).toThrow();
  });

  it('[AC-24] at/angle default to the params path (angle 0 or absent equals the params build; L20 world golden unchanged)', () => {
    const base = worldRamp({ part: 'ramp' });
    expect(worldRamp({ part: 'ramp', angle: 0 })).toEqual(base);
    expect(worldRamp({ part: 'ramp', at: { x: 100, y: 100 } })).toEqual(base);
    // down-left still mirrors on the params path.
    expect(worldRamp({ part: 'ramp', variant: 'down-left' })).not.toEqual(base);
  });

  it('[AC-24] jitter is drawn on the resolved position: x then y, whether it comes from params or from at', () => {
    for (const seed of [1, 7]) {
      const viaParams = worldRamp({ part: 'ramp' }, { jitter: 6, seed });
      const viaAt = worldRamp({ part: 'ramp', at: { x: 100, y: 100 } }, { jitter: 6, seed });
      expect(viaAt).toEqual(viaParams);
    }
    const moved = worldRamp({ part: 'ramp', at: { x: 300, y: 250 } }, { jitter: 6, seed: 3 });
    const still = worldRamp({ part: 'ramp', at: { x: 300, y: 250 } }, { jitter: 0, seed: 3 });
    expect(moved.position.x - still.position.x).toBeGreaterThanOrEqual(-6);
    expect(moved.position.x - still.position.x).toBeLessThanOrEqual(6);
    expect(moved.position).not.toEqual(still.position);
  });

  it('[AC-24] variant down-left with an angle mirrors x first, then rotates clockwise about the art centre', () => {
    const pose = { x: 500, y: 410 };
    const angle = 30;
    const rad = (angle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const turned = RAMP_POLY.map((p) => ({ x: -p.x, y: p.y })).map((p) => ({ x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos }));
    const com = Matter.Vertices.centre(turned);
    const ref = Matter.Bodies.fromVertices(pose.x + com.x, pose.y + com.y, [turned], { isStatic: true });
    const got = worldRamp({ part: 'ramp', variant: 'down-left', at: pose, angle });
    expect(got.vertices).toEqual(verts(ref));
    // Order matters: rotating first and mirroring after is a different polygon.
    const other = RAMP_POLY.map((p) => ({ x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos })).map((p) => ({ x: -p.x, y: p.y }));
    expect(other).not.toEqual(turned);
  });

  it('[AC-24] non-finite at/angle are rejected by the placement schema', () => {
    for (const bad of [Infinity, -Infinity, NaN]) {
      expect(() => placementSchema.parse({ R1: { part: 'ramp', angle: bad } })).toThrow();
      expect(() => placementSchema.parse({ R1: { part: 'ramp', at: { x: bad, y: 1 } } })).toThrow();
      expect(() => placementSchema.parse({ R1: { part: 'ramp', at: { x: 1, y: bad } } })).toThrow();
    }
  });

  it('[AC-24] another factory ignores at/angle (a ball built with them equals one built without)', () => {
    const plain = worldRamp({ part: 'ball' }, { kind: 'ball' });
    expect(worldRamp({ part: 'ball', at: { x: 700, y: 300 }, angle: 45 }, { kind: 'ball' })).toEqual(plain);
  });
});

// Workshop engine P2, Task 2 (AC-24): a Placement entry may carry a free pose `at` and an `angle` (degrees, clockwise, about the
// art centre) that reach the `ramp` part factory, building the same body as the legacy Machine.placeRampAt. Default-off: without
// them the factory is exactly what the L20 golden recorded.
import { describe, expect, it } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import { RAMP_POLY } from '../../src/games/mysteryEgg/layout';
import { parseLevelDef, placementSchema, type LevelDef, type Placement } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import { WorkshopWorld } from '../../src/games/mysteryEgg/workshop/engine/world';

const Matter = MatterModule as unknown as WorkshopMatter;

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

/**
 * The legacy `Machine.placeRampAt` vertices at pose (437.25, 418.5), captured before `Machine` was retired (P2 T7), keyed by angle (degrees).
 * Exact doubles: the engine's ramp must reproduce them with `toEqual`.
 */
const MACHINE_RAMP_VERTICES: Record<string, Array<{ x: number; y: number }>> = {
  0: [
    { x: 336.75, y: 376.5 },
    { x: 343.25, y: 372.5 },
    { x: 408.25, y: 359.5 },
    { x: 536.25, y: 452.5 },
    { x: 538.25, y: 457.5 },
    { x: 470.25, y: 484 },
    { x: 339.75, y: 438.5 },
    { x: 336.75, y: 435.5 },
  ],
  30: [
    { x: 342.8125231310172, y: 387.0705080756888 },
    { x: 341.7144469196639, y: 382.9724318643355 },
    { x: 371.2144469196639, y: 331.8769330410536 },
    { x: 378.8436120442627, y: 331.66283142591584 },
    { x: 441.63526329025126, y: 352.90450117671816 },
    { x: 505.9865149746594, y: 497.44486372867095 },
    { x: 505.2185657822283, y: 502.77499074759316 },
    { x: 433.0788383248865, y: 491.72466394788074 },
  ],
  '-17.5': [
    { x: 328.7718028706237, y: 408.66482091875395 },
    { x: 333.7681398524701, y: 402.89536541898326 },
    { x: 391.8505662575493, y: 370.95116809147856 },
    { x: 541.8919753072197, y: 421.1565021745167 },
    { x: 545.3029382062375, y: 425.3236753292493 },
    { x: 488.4188892422214, y: 471.04516889036785 },
    { x: 350.2767132921333, y: 466.8931544666312 },
    { x: 346.5134450413758, y: 464.9341210128993 },
  ],
  90: [
    { x: 417.25, y: 321 },
    { x: 420.25, y: 318 },
    { x: 479.25, y: 318 },
    { x: 483.25, y: 324.5 },
    { x: 496.25, y: 389.49999999999994 },
    { x: 403.25, y: 517.5 },
    { x: 398.25, y: 519.5 },
    { x: 371.75, y: 451.5 },
  ],
};

describe('[AC-24] a Placement entry carries a free pose and angle', () => {
  it('[AC-24] a ramp placed with at/angle builds the same body as the legacy Machine.placeRampAt (vertices captured from it before it was retired, P2 T7)', () => {
    const pose = { x: 437.25, y: 418.5 };
    for (const angle of [0, 30, -17.5, 90]) {
      const ref = MACHINE_RAMP_VERTICES[String(angle)];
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

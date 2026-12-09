// Workshop engine AC-31 (free rotation, default off): the tray `rotation` field, the free pose of the plank and the spring (`at` and an
// absolute `angle`), and the free-socket build rule (a free socket with no build entry of its own builds the same-kind socketed entry).
// The fixture defs below are in-memory test levels with a rotatable plank / spring; no shipped level is rotatable yet. Pure TS, no Phaser.
import { describe, expect, it } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import { parseLevelDef, type LevelDef, type Placement } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import { freeSocketBuildMap } from '../../src/games/mysteryEgg/workshop/engine/placement/free';
import { WorkshopWorld } from '../../src/games/mysteryEgg/workshop/engine/world';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';
import { SPRING_VIEW_BELOW_TOP } from '../../src/games/mysteryEgg/workshop/parts/spring';

const Matter = MatterModule as unknown as WorkshopMatter;
const deps = { hooks: new Set<string>(), voKeys: new Set(['t-goal']), artIds: new Set<string>() };

type Kind = 'plankAt' | 'plankFoot' | 'spring';
const PARAMS: Record<Kind, Record<string, unknown>> = {
  plankAt: { x: 640, y: 400, deg: 15, lean: 'R', len: 240 },
  plankFoot: { x: 640, deg: 90 },
  spring: { x: 640, top: 590, tilt: 15 },
};

/** A test level: a ball over one tray part (plank or spring) on a typed socket P1, plus one free socket `free-a` with NO build entry. */
function fixture(kind: Kind, opts: { mode?: 'free' | 'sockets'; rotation?: { snapAngles: number[] }; ballX?: number } = {}): LevelDef {
  const tray = kind === 'spring' ? 'spring' : 'plank';
  return parseLevelDef(
    {
      id: 29,
      title: { fr: 'Test' },
      markerBand: 'early',
      theme: 'dawn',
      world: { width: 1280, height: 800 },
      run: { settleSteps: 0, timeoutSteps: 600 },
      build: [{ fixture: { kind: 'floor' } }, { part: { kind, id: 'part-P1', socket: 'P1', params: PARAMS[kind] } }],
      start: { part: { kind: 'ball', id: 'std', params: { x: opts.ballX ?? 640, y: 200, jitter: false } } },
      sensors: [{ id: 'bell', at: { x: 100, y: 100 } }],
      goal: { id: 'goal:bell', when: 'bell:bell:std' },
      winWhen: { all: ['bell:bell:std'] },
      failReasons: [{ reason: 'no-goal' }],
      placement: {
        mode: opts.mode ?? 'free',
        sockets: [
          { id: 'P1', type: tray, at: { x: 640, y: 400 }, accepts: [tray], snapRadius: 100 },
          { id: 'free-a', type: 'free', at: { x: 640, y: 400 }, accepts: [tray], snapRadius: 100 },
        ],
      },
      tray: [{ part: tray, count: 1, ...(opts.rotation ? { rotation: opts.rotation } : {}) }],
      solutions: [{ P1: { part: tray } }],
      hints: { ladder: 'short-2', glowOrder: ['P1'] },
      vo: { ear: 't-goal' },
      art: {},
    },
    deps,
  );
}

function bodyOf(def: LevelDef, placement: Placement) {
  const world = new WorkshopWorld(Matter, def, placement, { jitter: 0 });
  const handles = (world as unknown as { byId: Map<string, { bodies: Record<string, { position: { x: number; y: number }; angle: number }> }> }).byId;
  const h = handles.get('part-P1');
  const out = h ? Object.values(h.bodies).map((b) => ({ x: b.position.x, y: b.position.y, angle: b.angle })) : null;
  world.destroy();
  return out;
}

/** Runs the level and returns the ball's x after `steps` steps. */
function ballXAfter(def: LevelDef, placement: Placement, steps = 240): number {
  const world = new WorkshopWorld(Matter, def, placement, { jitter: 0 });
  world.release();
  for (let i = 0; i < steps && world.step(); i++) {
    // stepping
  }
  const x = Object.values(world.handle('std').bodies)[0].position.x;
  world.destroy();
  return x;
}

const rad = (d: number) => (d * Math.PI) / 180;

describe('AC-31 schema: tray rotation', () => {
  it('[AC-31] accepts tray rotation in free mode, rejects it in sockets mode, and leaves trays without it unchanged', () => {
    expect(fixture('plankAt', { rotation: { snapAngles: [-15, 0, 15] } }).tray[0].rotation).toEqual({ snapAngles: [-15, 0, 15] });
    expect(() => fixture('plankAt', { mode: 'sockets', rotation: { snapAngles: [-15, 0] } })).toThrow(/has rotation but placement.mode is not "free"/);
    expect(() => fixture('plankAt', { rotation: { snapAngles: [] } })).toThrow();
    expect(() => fixture('plankAt', { rotation: { snapAngles: [Number.NaN] } })).toThrow();
    expect(fixture('plankAt').tray[0].rotation).toBeUndefined();
    for (const def of Object.values(LEVELS)) for (const t of def.tray) expect(t.rotation, `L${String(def.id)}`).toBeUndefined();
  });
});

describe('AC-31 plank and spring free pose', () => {
  it('[AC-31] plankAt: without at/angle the body is the params pose; with them the centre is `at` and the angle is absolute (clockwise)', () => {
    const def = fixture('plankAt');
    expect(bodyOf(def, { P1: { part: 'plank' } })).toEqual([{ x: 640, y: 400, angle: rad(-15) }]);
    const [b] = bodyOf(def, { P1: { part: 'plank', at: { x: 500, y: 350 }, angle: 20 } })!;
    expect(b.x).toBeCloseTo(500, 6);
    expect(b.y).toBeCloseTo(350, 6);
    expect(b.angle).toBeCloseTo(rad(20), 12);
  });

  it('[AC-31] plankFoot: at + angle put the centre on `at`; angle alone keeps the foot; the params path is unchanged', () => {
    const def = fixture('plankFoot');
    const [plain] = bodyOf(def, { P1: { part: 'plank' } })!;
    expect(plain.angle).toBeCloseTo(rad(-90), 12);
    expect(plain.y).toBeCloseTo(700 - 120, 6);
    const [free] = bodyOf(def, { P1: { part: 'plank', at: { x: 700, y: 560 }, angle: -60 } })!;
    expect([free.x, free.y, free.angle]).toEqual([expect.closeTo(700, 6), expect.closeTo(560, 6), expect.closeTo(rad(-60), 12)]);
    // Angle only: the foot (640, 700) stays, the centre turns about it (lean R: centre = foot + len/2 (cos, sin)).
    const [turned] = bodyOf(def, { P1: { part: 'plank', angle: -60 } })!;
    expect(turned.x).toBeCloseTo(640 + 120 * Math.cos(rad(-60)), 6);
    expect(turned.y).toBeCloseTo(700 + 120 * Math.sin(rad(-60)), 6);
    // The params angle given as an explicit angle builds the same body as the params path.
    const [same] = bodyOf(def, { P1: { part: 'plank', angle: -90 } })!;
    expect(same.x).toBeCloseTo(plain.x, 6);
    expect(same.y).toBeCloseTo(plain.y, 6);
  });

  it('[AC-31] spring: `at` is the view point 55 px under the top, and the angle is the tilt (a ball bounces the way the spring faces)', () => {
    const def = fixture('spring');
    const [base] = bodyOf(def, { P1: { part: 'spring', at: { x: 600, y: 645 } } })!;
    expect(base.x).toBeCloseTo(600, 6);
    expect(base.y).toBeCloseTo(645 - SPRING_VIEW_BELOW_TOP + 20, 6);
    expect(bodyOf(def, { P1: { part: 'spring' } })).toEqual(bodyOf(def, { P1: { part: 'spring', at: { x: 640, y: 590 + SPRING_VIEW_BELOW_TOP } } }));
    const right = ballXAfter(def, { P1: { part: 'spring', angle: 30 } }, 90);
    const left = ballXAfter(def, { P1: { part: 'spring', angle: -30 } }, 90);
    expect(right).toBeGreaterThan(660);
    expect(left).toBeLessThan(620);
  });
});

describe('AC-31 free-socket build rule (test level with a rotatable plank)', () => {
  const def = fixture('plankAt', { rotation: { snapAngles: [-20, 0, 20] } });

  it('[AC-31] a free socket with no build entry builds the same-kind socketed entry at the free pose; empty or typed placements are as before', () => {
    expect(freeSocketBuildMap(def, { 'free-a': { part: 'plank' } })).toEqual(new Map([['part-P1', 'free-a']]));
    expect(freeSocketBuildMap(def, { 'free-a': { part: 'plank' }, P1: { part: 'plank' } }).size).toBe(0);
    expect(bodyOf(def, {})).toBeNull();
    const [b] = bodyOf(def, { 'free-a': { part: 'plank', at: { x: 600, y: 380 }, angle: 20 } })!;
    expect([b.x, b.y, b.angle]).toEqual([expect.closeTo(600, 6), expect.closeTo(380, 6), expect.closeTo(rad(20), 12)]);
    // Sockets mode never maps (the rule is free-mode only).
    const sockets = fixture('plankAt', { mode: 'sockets' });
    expect(bodyOf(sockets, { 'free-a': { part: 'plank' } })).toBeNull();
  });

  it('[AC-31] L01-L03 name every free socket in a build entry, so the rule never fires for them', () => {
    for (const n of [1, 2, 3]) {
      const d = LEVELS[n];
      const all: Placement = Object.fromEntries(d.placement.sockets.filter((s) => s.type === 'free').map((s) => [s.id, { part: 'ramp' }]));
      expect(freeSocketBuildMap(d, all).size, `L${String(n)}`).toBe(0);
    }
  });

  it('[AC-31] physics follows the child angle: a ball dropped on the plank rolls off the low end (-20 = right end up -> left; +20 -> right)', () => {
    const at = { x: 640, y: 400 };
    const left = ballXAfter(def, { 'free-a': { part: 'plank', at, angle: -20 } });
    const right = ballXAfter(def, { 'free-a': { part: 'plank', at, angle: 20 } });
    expect(left).toBeLessThan(560);
    expect(right).toBeGreaterThan(720);
  });
});

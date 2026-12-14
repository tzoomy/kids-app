// Workshop engine AC-31 (free rotation, default off): the tray `rotation` field, the free pose of the plank and the spring (`at` and an
// absolute `angle`), and the free-socket build rule (a free socket with no build entry of its own builds the same-kind socketed entry).
// The fixture defs below are in-memory test levels with a rotatable plank / spring; no shipped level is rotatable yet. Pure TS, no Phaser.
import { describe, expect, it } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import { parseLevelDef, type LevelDef, type Placement } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import { nextNeeded } from '../../src/games/mysteryEgg/workshop/engine/hints';
import { canonicalFreePlacement, freeSocketTargets } from '../../src/games/mysteryEgg/workshop/engine/placement/free';
import { WorkshopWorld } from '../../src/games/mysteryEgg/workshop/engine/world';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';
import { FREE_L1_L3 } from './helpers/freeLevels';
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
    // L1-L13 (far-drop shape) never carry rotation; L14-L30 are the free-rotation levels, their data is pinned in workshop-l2-l4.registry.test.ts.
    const plain = Object.values(LEVELS).filter((d) => d.id <= 13);
    expect(plain).toHaveLength(13);
    for (const def of plain) for (const t of def.tray) expect(t.rotation, `L${String(def.id)}`).toBeUndefined();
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

describe('AC-31 bipPlace eviction uses the mapping as it was before any release', () => {
  // L7 (ramps on A and B) turned into a free level with two free sockets that no build entry names.
  const base = LEVELS[7];
  const def = {
    ...base,
    placement: {
      ...base.placement,
      mode: 'free' as const,
      sockets: [
        ...base.placement.sockets,
        { id: 'free-a', type: 'free', at: { x: 300, y: 600 }, accepts: ['ramp'], snapRadius: 100 },
        { id: 'free-b', type: 'free', at: { x: 500, y: 600 }, accepts: ['ramp'], snapRadius: 100 },
      ],
    },
  } as typeof base;

  it('releasing the part Bip moves off a typed socket re-maps a free-socket part onto that socket (so the live mapping must not be read in the eviction loop)', () => {
    const before: Placement = { A: { part: 'ramp' }, 'free-a': { part: 'ramp', at: { x: 300, y: 600 } } };
    expect([...freeSocketTargets(def, before)]).toEqual([['free-a', 'B']]);
    const afterRelease: Placement = { 'free-a': { part: 'ramp', at: { x: 300, y: 600 } } };
    expect([...freeSocketTargets(def, afterRelease)]).toEqual([['free-a', 'A']]);
  });

  it('evicting one free-socket part re-maps the next one (cascade)', () => {
    const both: Placement = { 'free-a': { part: 'ramp' }, 'free-b': { part: 'ramp' } };
    expect([...freeSocketTargets(def, both)]).toEqual([['free-a', 'A'], ['free-b', 'B']]);
    expect([...freeSocketTargets(def, { 'free-b': { part: 'ramp' } })]).toEqual([['free-b', 'A']]);
  });
});

describe('AC-31 free-socket mapping rule (test level with a rotatable plank)', () => {
  const def = fixture('plankAt', { rotation: { snapAngles: [-20, 0, 20] } });
  const free: Placement = { 'free-a': { part: 'plank', at: { x: 600, y: 380 }, angle: 20 } };

  it('a free socket with no build entry of its own is moved under the same-kind typed socket (pose, angle, variant kept); the world builds it there', () => {
    expect(freeSocketTargets(def, free)).toEqual(new Map([['free-a', 'P1']]));
    expect(canonicalFreePlacement(def, free)).toEqual({ P1: free['free-a'] });
    const [b] = bodyOf(def, free)!;
    expect([b.x, b.y, b.angle]).toEqual([expect.closeTo(600, 6), expect.closeTo(380, 6), expect.closeTo(rad(20), 12)]);
    expect(bodyOf(def, {})).toBeNull();
    // A typed placement wins its socket: the free one then has nowhere to go and stays where it is.
    const both: Placement = { P1: { part: 'plank' }, ...free };
    expect(freeSocketTargets(def, both).size).toBe(0);
    expect(canonicalFreePlacement(def, both)).toBe(both);
  });

  it('no-op cases return the very same Placement object: sockets mode, no free key, L01-L03 (every free socket has its own entry), every shipped level', () => {
    const sockets = fixture('plankAt', { mode: 'sockets' });
    expect(canonicalFreePlacement(sockets, free)).toBe(free);
    expect(bodyOf(sockets, free)).toBeNull();
    const typed: Placement = { P1: { part: 'plank' } };
    expect(canonicalFreePlacement(def, typed)).toBe(typed);
    for (const d of Object.values(LEVELS)) {
      const ids = d.placement.sockets.map((s) => s.id);
      const all: Placement = Object.fromEntries(ids.map((id) => [id, { part: d.tray[0].part }]));
      expect(canonicalFreePlacement(d, all), `L${String(d.id)}`).toBe(all);
    }
  });

  it('the frozen free L01-L03 with only their free sockets filled (typed sockets empty) are still a no-op: every free socket has its own build entry', () => {
    for (const n of [1, 2, 3] as const) {
      const d = FREE_L1_L3[n];
      const free = d.placement.sockets.filter((s) => s.type === 'free');
      expect(free.length, `L${String(n)} has free sockets`).toBeGreaterThan(0);
      const only: Placement = Object.fromEntries(free.map((s) => [s.id, { part: d.tray[0].part, at: s.at }]));
      expect(freeSocketTargets(d, only).size, `L${String(n)}`).toBe(0);
      expect(canonicalFreePlacement(d, only), `L${String(n)}`).toBe(only);
    }
  });

  it('the readers keyed by typed socket id see it as filled: ifSocketsEmpty does not fire, the solution row matches, the world judges the typed Placement', () => {
    const ruled = parseLevelDef(
      { ...def, failReasons: [{ reason: 'nothing-placed', ifSocketsEmpty: ['P1'] }, { reason: 'no-goal' }] },
      deps,
    );
    const run = (placement: Placement) => {
      const world = new WorkshopWorld(Matter, ruled, placement, { jitter: 0, strictRules: true });
      world.release();
      while (world.step()) {
        // stepping
      }
      const out = { reason: world.run.reason, placement: world.placement };
      world.destroy();
      return out;
    };
    expect(run({}).reason).toBe('nothing-placed');
    const viaFree = run(free);
    expect(viaFree.reason).toBe('no-goal'); // the plank is there: P1 is not empty
    expect(viaFree.placement).toEqual({ P1: free['free-a'] });
    // A solution keyed by the typed socket now matches a part the child put on a free socket.
    expect(Object.keys(viaFree.placement)).toEqual(Object.keys(ruled.solutions[0]));
  });

  it('next-needed and the glow check see the typed socket as filled (the scene maps a part on a free socket through freeSocketTargets)', () => {
    const targets = freeSocketTargets(def, free);
    const states = [{ id: 'plank', kind: 'plank', socketId: targets.get('free-a') ?? 'free-a' }];
    expect(nextNeeded(def, states)).toBeNull();
    // Unmapped (the part still reports its free socket id) the engine would ask for the plank again.
    expect(nextNeeded(def, [{ id: 'plank', kind: 'plank', socketId: 'free-a' }])?.socketId).toBe('P1');
    // glowSatisfied compares the canonical Placement entry with the solution row.
    const canonical = canonicalFreePlacement(def, free);
    expect(def.solutions.some((sol) => sol.P1?.part === canonical.P1?.part && sol.P1?.variant === canonical.P1?.variant)).toBe(true);
  });

  it('physics follows the child angle: a ball dropped on the plank rolls off the low end (-20 = right end up -> left; +20 -> right)', () => {
    const at = { x: 640, y: 400 };
    const left = ballXAfter(def, { 'free-a': { part: 'plank', at, angle: -20 } });
    const right = ballXAfter(def, { 'free-a': { part: 'plank', at, angle: 20 } });
    expect(left).toBeLessThan(560);
    expect(right).toBeGreaterThan(720);
  });
});

// Workshop engine P1, Task 8: batch-B part factories (notes-sim ports with no live level yet), each on a tiny LevelDef run by
// WorkshopWorld. Where the notes sim has a result for the same setup, the expected numbers below were produced by the sim itself
// (node, TS=1.25, PIN=1, seed 1, jitter 0; /workspace/workshop-v5-notes/sim/levels.cjs + core.cjs + lib4.cjs) and are copied here
// as literals, so this test does not depend on the notes repo.
import { describe, expect, it } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import { validateLevelDef } from '../../src/games/mysteryEgg/workshop/engine/loadDef';
import { parseLevelDef, type LevelDef } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import { MATERIALS } from '../../src/games/mysteryEgg/workshop/engine/materials';
import type { WorkshopBody, WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import type { PartKind } from '../../src/games/mysteryEgg/workshop/engine/partTypes';
import { WorkshopWorld } from '../../src/games/mysteryEgg/workshop/engine/world';
import { allAssetsManifest, anchorOf } from '../../src/games/mysteryEgg/assets';
import { linkArtIds, linkSegments, linkSpecs, catapultSlices, partViewArtIds, PIVOT_ART_KINDS, viewPin, viewPoint, wheelTurn } from '../../src/games/mysteryEgg/workshop/levelScene';
import { partFactory } from '../../src/games/mysteryEgg/workshop/parts';
import { atwood } from '../../src/games/mysteryEgg/workshop/parts/pulley';
import { trayPegBox } from '../../src/games/mysteryEgg/workshop/parts/tippingTray';

const Matter = MatterModule as unknown as WorkshopMatter;
const deps = { hooks: new Set<string>(), voKeys: new Set(['t-goal']), artIds: new Set<string>() };

interface DefOpts {
  build: unknown[];
  start?: { kind?: string; id?: string; params: Record<string, unknown>; velocity?: { x: number; y: number } };
  sensors?: unknown[];
  run?: Record<string, number>;
  sockets?: Array<{ id: string; accepts: string[] }>;
  winWhen?: { all: string[] };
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
      winWhen: o.winWhen ?? { all: ['never:x'] },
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
const box = (x0: number, y0: number, x1: number, y1: number) => ({ fixture: { kind: 'box', x0, y0, x1, y1 } });
const part = (kind: string, id: string, params: Record<string, unknown>, socket?: string) => ({ part: { kind, id, params, ...(socket ? { socket } : {}) } });

function play(world: WorkshopWorld): WorkshopWorld {
  world.release();
  let guard = 0;
  while (world.step()) if (++guard > 5000) throw new Error('run did not end');
  return world;
}
const ids = (w: WorkshopWorld, prefix: string) => w.events.filter((e) => e.id.startsWith(prefix)).map((e) => [e.step, e.id]);

describe('batch-B part factories behave as in the notes sim (design §6.2, §6.4)', () => {
  it('all batch-B kinds are registered', () => {
    const kinds: PartKind[] = ['basket', 'zone', 'spring', 'balloon', 'catapult', 'plankAt', 'plankFoot', 'plankHinge', 'book', 'pulley', 'tippingTray', 'peg'];
    for (const k of kinds) expect(partFactory(k)?.kind, k).toBe(k);
  });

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

  // ---- spring (core.cjs l.104-110) ----------------------------------------------------------------------------------------------

  /** levels.cjs X.L7: floor, chute 200, walls, the wall at 620, a spring at (200, 640), ball (200, 95), bell (1100, 630). */
  const l7 = (tilt: number) =>
    mkDef({
      build: [floor, { fixture: { kind: 'chute', x: 200 } }, box(20, 100, 40, 700), box(1250, 100, 1270, 700), box(620, 420, 660, 700), part('spring', 'spring', { x: 200, top: 640, tilt })],
      start: { params: { x: 200, y: 95 } },
      sensors: [{ id: 'bell', at: { x: 1100, y: 630 } }],
    });

  /** Matter with Body.setVelocity spied: [velocity before, velocity set] for every call while the run is running. */
  function velocitySpy(): { M: WorkshopMatter; calls: Array<[{ x: number; y: number }, { x: number; y: number }]>; world?: WorkshopWorld } {
    const out: ReturnType<typeof velocitySpy> = { M: Matter, calls: [] };
    out.M = {
      ...Matter,
      Body: {
        ...Matter.Body,
        setVelocity(b: WorkshopBody, v: { x: number; y: number }) {
          const w = out.world;
          if (w && w.run.state === 'running') out.calls.push([{ ...b.velocity }, { ...v }]);
          Matter.Body.setVelocity(b, v);
        },
      },
    } as WorkshopMatter;
    return out;
  }

  it('[AC-05] spring tilt 0: v := 0.95 * reflect(v) (|vy_out| = 0.95 |vy_in| ± 2%); bounce steps equal the sim (X.L7 up)', () => {
    const spy = velocitySpy();
    const w = new WorkshopWorld(spy.M, l7(0), {});
    spy.world = w;
    play(w);
    // Sim: bounce at 48, 130, 202, ... 621; the bell is never rung (L7 'up' is a wrong row).
    expect(ids(w, 'bounce:').map((e) => e[0])).toEqual([48, 130, 202, 265, 320, 368, 410, 447, 480, 509, 534, 556, 575, 590, 602, 612, 621]);
    expect(ids(w, 'bell:')).toEqual([]);
    expect(spy.calls).toHaveLength(17); // one setVelocity per bounce, nothing else while running
    const [vin, vout] = spy.calls[0];
    expect(Math.abs(vout.y) / Math.abs(vin.y)).toBeGreaterThan(0.95 * 0.98);
    expect(Math.abs(vout.y) / Math.abs(vin.y)).toBeLessThan(0.95 * 1.02);
    // Sim, step 48: v_in (0, 15.7240018728) → v_out (0, -14.9378017792).
    expect(vin.y).toBeCloseTo(15.7240018728, 8);
    expect(vout.y).toBeCloseTo(-14.9378017792, 8);
    expect(vout.y).toBeCloseTo(-0.95 * vin.y, 10);
  });

  it('[AC-05] spring tilt 15 (X.L7 ne): bounce at 48, bell rung at 145, as the sim', () => {
    const w = play(new WorkshopWorld(Matter, l7(15), {}));
    expect(w.events.map((e) => [e.step, e.id])).toEqual([[48, 'bounce:spring'], [145, 'bell:bell:std']]);
  });

  it('[AC-05] spring contact looks ahead by lookAheadPx(vy, world timeScale): dy = -48, vy 9 bounces at 1.25 but not at 1.0', () => {
    // dy + max(0, vy) * TS > -r - 4 = -38: -48 + 9 * 1.25 = -36.75 passes, -48 + 9 * 1 = -39 does not.
    const def = mkDef({ build: [floor, part('spring', 'spring', { x: 200, top: 640 })], start: { params: { x: 200, y: 592, jitter: false }, velocity: { x: 0, y: 9 } } });
    const first = (ts: number) => {
      const w = new WorkshopWorld(Matter, def, {}, { timeScale: ts });
      w.release();
      w.step();
      return ids(w, 'bounce:');
    };
    expect(first(1.25)).toEqual([[0, 'bounce:spring']]);
    expect(first(1)).toEqual([]);
  });

  // ---- per-instance event ids (P1.1, Grok review #6) -------------------------------------------------------------------------

  it('[AC-15] two springs in one world emit bounce:<id> separately; a winWhen naming bounce:a is not met by spring b', () => {
    const springs = [floor, part('spring', 'a', { x: 200, top: 640 }), part('spring', 'b', { x: 600, top: 640 })];
    const onA = play(new WorkshopWorld(Matter, mkDef({ build: springs, start: { params: { x: 200, y: 400, jitter: false } }, winWhen: { all: ['bounce:a'] } }), {}));
    expect(ids(onA, 'bounce:').map((e) => e[1])).toContain('bounce:a');
    expect(ids(onA, 'bounce:').map((e) => e[1])).not.toContain('bounce:b');
    expect(onA.run.result).toBe('win');
    const onB = play(new WorkshopWorld(Matter, mkDef({ build: springs, start: { params: { x: 600, y: 400, jitter: false } }, winWhen: { all: ['bounce:a'] } }), {}));
    expect(ids(onB, 'bounce:').map((e) => e[1])).toContain('bounce:b');
    expect(ids(onB, 'bounce:').map((e) => e[1])).not.toContain('bounce:a');
    expect(onB.run.result).toBe('fail');
  });

  it('[AC-15] params.event overrides the full event id (spring, pulley, tippingTray)', () => {
    const w = play(new WorkshopWorld(Matter, mkDef({ build: [floor, part('spring', 'spring', { x: 200, top: 640, event: 'boing:left' })], start: { params: { x: 200, y: 400, jitter: false } } }), {}));
    expect(ids(w, 'boing:').length).toBeGreaterThan(0);
    expect(ids(w, 'bounce')).toEqual([]);
    const lift = l16('heavy', undefined, { event: 'up:bucket' });
    expect(ids(lift, 'up:')).toEqual([[71 + 68, 'up:bucket']]);
    expect(ids(lift, 'lift')).toEqual([]);
    const tray = play(l19(true, { event: 'tab:peg' }));
    expect(ids(tray, 'tab:')).toEqual([[10, 'tab:peg']]);
    expect(ids(tray, 'tipped')).toEqual([]);
  });

  it('[AC-15] the tipping tray still follows the pulley through handle().liftedAt, not through the event id', () => {
    // Pulley renamed through params.event: the tray (pulley: 'lift') must still start rising on the step after the lift.
    const build: unknown[] = [floor, { fixture: { kind: 'chute', x: 300 } }, box(20, 40, 40, 700), part('basket', 'bucket', { x0: 440, x1: 590, top: 380, bottom: 490, wall: 10 }), part('ramp', 'ramp', { x: 300, y: 260 }),
      part('pulley', 'lift', { bucket: 'bucket', event: 'custom:renamed' }), part('tippingTray', 'tray', { x0: 716, topY: 236, pulley: 'lift' })];
    const w = play(new WorkshopWorld(Matter, mkDef({ build, start: { id: 'heavy', params: { x: 300, y: 95, kind: 'heavy' } }, run: { timeoutSteps: 600 } }), {}));
    const liftedAt = (w.handle('lift') as unknown as { liftedAt: number | null }).liftedAt;
    expect(liftedAt).toBe(71 + 68);
    expect(ids(w, 'custom:')).toEqual([[71 + 68, 'custom:renamed']]);
    expect(w.handle('tray').bodies.tray.position.y).toBeLessThan(236 + 20 - 1); // it rose (the carriage started after liftedAt)
  });

  it('[AC-15] a spring, pulley or tippingTray instance id outside [A-Za-z0-9-] is rejected by parseLevelDef (and validateLevelDef), naming the part', () => {
    const bad = (kind: string, id: string, params: Record<string, unknown>) => () => mkDef({ build: [floor, part(kind, id, params)] });
    expect(bad('spring', 'a_b', { x: 200, top: 640 })).toThrow(/"a_b"/);
    expect(bad('pulley', 'a.b', { bucket: 'x' })).toThrow(/"a\.b"/);
    expect(bad('tippingTray', 'tr ay', { x0: 1, topY: 2, speed: 1 })).toThrow(/"tr ay"/);
    expect(() => mkDef({ build: [floor, part('spring', 'ok-1', { x: 200, top: 640 })] })).not.toThrow();
    const viaValidate = () => validateLevelDef(mkDef({ build: [floor, part('spring', 'ok', { x: 200, top: 640 })] }), deps);
    expect(viaValidate).not.toThrow();
    // The start part is checked too.
    expect(() => mkDef({ build: [floor], start: { kind: 'spring', id: 'bad_id', params: { x: 200, top: 640 } } })).toThrow(/"bad_id"/);
    // Other kinds keep their ids (L20 uses underscores or dots there).
    expect(() => mkDef({ build: [floor, part('zone', 'z_1', { x0: 1, y0: 1, x1: 5, y1: 5 })] })).not.toThrow();
    // params.event must itself be a valid literal event id: validateLevelDef reports the factory's params error.
    const badEvent = mkDef({ build: [floor, part('spring', 'a', { x: 200, top: 640, event: 'Bad_Event' })] });
    expect(() => validateLevelDef(badEvent, deps)).toThrow(/part "a" \(spring\) has invalid params/);
    const globEvent = mkDef({ build: [floor, part('spring', 'a', { x: 200, top: 640, event: 'bounce:*' })] });
    expect(() => validateLevelDef(globEvent, deps)).toThrow(/invalid params/);
  });

  // ---- balloon (lib4 l.50-52) ---------------------------------------------------------------------------------------------------

  const balloonWorld = (params: Record<string, unknown>) => new WorkshopWorld(Matter, mkDef({ build: [floor, part('balloon', 'red', params)] }), {});
  const ysOf = (w: WorkshopWorld, id: string, steps: number) => {
    const ys: number[] = [];
    for (let i = 0; i < steps; i++) {
      w.step();
      ys.push(w.handle(id).bodies[id].position.y);
    }
    return ys;
  };

  it('[AC-05] balloon free rise: net upward acceleration = lift * g over the first 10 steps; positions equal the sim', () => {
    const w = balloonWorld({ x: 640, y: 400, air: 0 });
    w.release();
    const ys = ysOf(w, 'red', 11);
    // Sim (balloon(640, 400, {air: 0}), no drag): exactly the lib4 force, net -lift * g.y * g.scale per unit mass.
    const sim = [399.609375, 398.828125, 397.65625, 396.09375, 394.140625, 391.796875, 389.0625, 385.9375, 382.421875, 378.515625, 374.21875];
    ys.forEach((y, i) => expect(y).toBeCloseTo(sim[i], 9));
    const dt = (1000 / 60) * 1.25;
    const liftG = 0.9 * 1 * 0.001 * dt * dt; // lift * g.y * g.scale, in px per step² at timeScale 1.25 (= 0.390625)
    const v = (i: number) => ys[i] - (i === 0 ? 400 : ys[i - 1]);
    expect((v(0) - v(10)) / 10).toBeCloseTo(liftG, 9);
    // Default air 0.05 (drag): same first step, then the sim's positions.
    const d = balloonWorld({ x: 640, y: 400 });
    d.release();
    const simDrag = [399.609375, 398.8525390625, 397.7523803711, 396.3303565979, 394.6065843105, 392.5999227911, 390.3280526167, 387.8075493281, 385.0539524951, 382.0818304642, 378.9048410602];
    ysOf(d, 'red', 11).forEach((y, i) => expect(y).toBeCloseTo(simDrag[i], 8));
    expect(d.handle('red').bodies.red.label).toBe('red');
  });

  it('[AC-05] balloon held: pinned on its support for 60 steps, then release() lets it rise; mid-air held sinks as in the sim', () => {
    const w = balloonWorld({ x: 640, y: 670, held: true, air: 0.03 }); // resting on the floor (r 30), as L15's balloons after settle
    w.release();
    const ys = ysOf(w, 'red', 60);
    for (const y of ys) expect(Math.abs(y - 670)).toBeLessThan(0.5);
    const h = w.handle('red');
    expect(h.release).toBeTypeOf('function');
    h.release?.();
    const up = ysOf(w, 'red', 60);
    expect(up[59]).toBeLessThan(670 - 100);
    // lib4 l.52 `setPosition(b, b.position)` is a no-op, so a held balloon in mid-air sinks g * dt² per step (sim: 400.434, 400.868 ...).
    const air = balloonWorld({ x: 640, y: 400, held: true });
    air.release();
    const simHeldAir = [400.4340277778, 400.8680555556, 401.3020833333, 401.7361111111, 402.1701388889];
    ysOf(air, 'red', 5).forEach((y, i) => expect(y).toBeCloseTo(simHeldAir[i], 8));
  });

  // ---- catapult / planks / book (core.cjs, levels.cjs X.L9) ---------------------------------------------------------------------

  it('[AC-02] catapult: arms 130/230, cupW 56, cupX = px + b - 8 - cupW/2; body equals the sim (X.L12 catapult(400, 640))', () => {
    const w = new WorkshopWorld(Matter, mkDef({ build: [floor, part('catapult', 'catapult', { pivot: { x: 400, y: 640 }, armLeft: 130, armRight: 230 })] }), {});
    const h = w.handle('catapult') as unknown as { cupX: number; phi: number; bodies: { catapult: WorkshopBody & { parts: WorkshopBody[] } } };
    expect(h.cupX).toBe(400 + 230 - 8 - 56 / 2);
    expect(h.cupX).toBe(594);
    expect(h.phi).toBeCloseTo(0.22805874101711096, 14);
    const b = h.bodies.catapult;
    expect(b.label).toBe('catapult');
    expect(b.position.x).toBeCloseTo(460.7580685833, 9);
    expect(b.position.y).toBeCloseTo(652.0904804537, 9);
    expect(b.angle).toBeCloseTo(0.228058741, 9);
    expect(b.mass).toBeCloseTo(6.272, 9);
    const sim = [[448.705356176, 651.3043478261], [567.1278694607, 654.1518638181], [625.5742968718, 667.7170812095]];
    b.parts.slice(1).forEach((p, i) => { expect(p.position.x).toBeCloseTo(sim[i][0], 8); expect(p.position.y).toBeCloseTo(sim[i][1], 8); });
  });

  it('[AC-02] plankAt / plankFoot / plankHinge: body centre and angle equal the core.cjs formulas (75 R, 30 L, 90 R, 0 R)', () => {
    // Sim: plankAt(945, 650, deg, lean), plankFoot(802, deg, lean), plankHinge(950, 620, deg, lean).
    const sim: Array<[number, 'R' | 'L', [number, number, number], [number, number, number], [number, number, number]]> = [
      [75, 'R', [945, 650, -1.308996939], [833.0582854123, 584.0889008453, -1.308996939], [982.9529723221, 535.654866085, -1.308996939]],
      [30, 'L', [945, 650, 0.5235987756], [698.0769515459, 640, 0.5235987756], [1022.9422863406, 673.6602540378, 0.5235987756]],
      [90, 'R', [945, 650, -1.5707963268], [802, 580, -1.5707963268], [960, 530, -1.5707963268]],
      [0, 'R', [945, 650, 0], [922, 700, 0], [1040, 630, 0]],
    ];
    for (const [deg, lean, at, foot, hinge] of sim) {
      const w = new WorkshopWorld(Matter, mkDef({
        build: [floor, part('plankAt', 'pa', { x: 945, y: 650, deg, lean }), part('plankFoot', 'pf', { x: 802, deg, lean }), part('plankHinge', 'ph', { x: 950, y: 620, deg, lean })],
      }), {});
      for (const [id, exp] of [['pa', at], ['pf', foot], ['ph', hinge]] as const) {
        const b = w.handle(id).bodies.plank;
        expect(b.position.x, `${id} ${deg}${lean}`).toBeCloseTo(exp[0], 8);
        expect(b.position.y, `${id} ${deg}${lean}`).toBeCloseTo(exp[1], 8);
        expect(b.angle, `${id} ${deg}${lean}`).toBeCloseTo(exp[2], 9);
        expect(b.isStatic).toBe(true);
      }
    }
  });

  it('[AC-02] planks take a socket snap variant ("75R", "90") over their deg/lean params', () => {
    const def = mkDef({ build: [floor, part('plankAt', 'pa', { x: 945, y: 650, deg: 0 }, 'S1')], sockets: [{ id: 'S1', accepts: ['plank'] }] });
    const w = new WorkshopWorld(Matter, def, { S1: { part: 'plank', variant: '75L' } });
    expect(w.handle('pa').bodies.plank.angle).toBeCloseTo(75 * Math.PI / 180, 12);
    expect(new WorkshopWorld(Matter, def, { S1: { part: 'plank', variant: '90' } }).handle('pa').bodies.plank.angle).toBeCloseTo(-Math.PI / 2, 12);
    // A variant may not bypass the 0..90 bound or carry a bad suffix.
    for (const bad of ['120R', '91', '75X', '-15R', '15RL', '']) {
      expect(() => new WorkshopWorld(Matter, def, { S1: { part: 'plank', variant: bad } }), bad).toThrow(/plank "pa"/);
    }
  });

  it('[AC-02] book: 56x76, options equal MATERIALS.book (§6.2); X.L9 std rings the bell with the book at 173, as the sim', () => {
    const def = mkDef({
      build: [
        floor, { fixture: { kind: 'chute', x: 200 } }, box(20, 100, 40, 700), box(1250, 100, 1270, 700),
        { fixture: { kind: 'seg', a: { x: 300, y: 400 }, b: { x: 640, y: 540 }, thickness: 20 } }, box(638, 540, 732, 564), box(692, 564, 732, 700),
        part('book', 'book', { x: 700, y: 540 - 38.5 }), part('ramp', 'ramp', { x: 200, y: 330 }),
      ],
      start: { params: { x: 200, y: 95 } },
      sensors: [{ id: 'bell', at: { x: 790, y: 650 } }],
    });
    const w = new WorkshopWorld(Matter, def, {});
    const b = w.handle('book').bodies.book as WorkshopBody & Record<string, number>;
    expect(b.label).toBe('book');
    const m = MATERIALS.book;
    expect([b.friction, b.frictionStatic, b.restitution, b.density]).toEqual([m.friction, m.frictionStatic, m.restitution, m.density]);
    expect(b.mass).toBeCloseTo(56 * 76 * 0.004, 9);
    expect([b.position.x, b.position.y]).toEqual([700, 501.5]);
    play(w);
    expect(ids(w, 'bell:')).toEqual([[173, 'bell:bell:book']]);
  });

  // ---- pulley (levels.cjs l.185-189 atwood + X.L16) -----------------------------------------------------------------------------

  /** levels.cjs X.L16: floor, chute 300, left wall, the bucket basket(440, 590, 380, 490, wall 10), ramp R (300, 260), ball (300, 95). */
  const l16 = (kind: 'light' | 'std' | 'heavy', ts?: number, pulleyExtra: Record<string, unknown> = {}) =>
    play(new WorkshopWorld(Matter, mkDef({
      build: [floor, { fixture: { kind: 'chute', x: 300 } }, box(20, 40, 40, 700), part('basket', 'bucket', { x0: 440, x1: 590, top: 380, bottom: 490, wall: 10 }), part('ramp', 'ramp', { x: 300, y: 260 }), part('pulley', 'lift', { bucket: 'bucket', ...pulleyExtra })],
      start: { id: kind, params: { x: 300, y: 95, kind } },
      run: { timeoutSteps: 600 },
    }), {}, ts === undefined ? {} : { timeScale: ts }));

  it('[AC-05] pulley: atwood T = sqrt(2H / ((mB - mL)/(mB + mL) g)), none for mB <= mL', () => {
    expect(atwood(3)).toBeCloseTo(Math.sqrt(2 * 200 / ((3 - 2) / (3 + 2) * 1000)), 14);
    expect(atwood(3)).toBeCloseTo(Math.SQRT2, 14);
    expect(atwood(2)).toBeNull();
    expect(atwood(1)).toBeNull();
  });

  it('[AC-05] pulley: heavy lifts round(atwood/TS*60) steps after the bucket catch (X.L16 heavy: 71 + 68 = 139); light/std never lift', () => {
    const heavy = l16('heavy');
    expect(ids(heavy, 'basket:')).toEqual([[71, 'basket:bucket:heavy']]);
    expect(Math.round(atwood(3)! / 1.25 * 60)).toBe(68);
    expect(ids(heavy, 'lift:')).toEqual([[71 + 68, 'lift:lift']]); // the sim's L16 win time t = 139
    expect((heavy.handle('lift') as unknown as { liftSteps: number | null }).liftSteps).toBe(68);
    for (const [kind, step] of [['std', 71], ['light', 69]] as const) {
      const w = l16(kind);
      expect(ids(w, 'basket:')).toEqual([[step, `basket:bucket:${kind}`]]);
      expect(ids(w, 'lift:')).toEqual([]);
      expect((w.handle('lift') as unknown as { liftSteps: number | null }).liftSteps).toBeNull();
    }
    // The timer reads the world's timeScale.
    const slow = l16('heavy', 1);
    expect((slow.handle('lift') as unknown as { liftSteps: number | null }).liftSteps).toBe(Math.round(atwood(3)! / 1 * 60));
  });

  it('[AC-30] the pulley wheel turns by the cord travel of the lift: still before the catch, a full H over the lift, then stopped; counter-clockwise (the bucket side goes down)', () => {
    const w = l16('heavy');
    const h = w.handle('lift') as unknown as { startStep: number; liftSteps: number; speedPx: number };
    expect(w.stepCount).toBeGreaterThanOrEqual(h.startStep + h.liftSteps);
    expect(wheelTurn(h, 0)).toBeCloseTo(0, 9);
    expect(wheelTurn(h, h.startStep)).toBeCloseTo(0, 9);
    expect(wheelTurn(h, h.startStep + 34)).toBeCloseTo(-(h.speedPx * 34) / 28, 9);
    expect(wheelTurn(h, h.startStep + h.liftSteps)).toBeCloseTo(-200 / 28, 1); // the lift's H (200, to the rounding of liftSteps) over the wheel radius
    expect(wheelTurn(h, 10_000)).toBe(wheelTurn(h, h.startStep + h.liftSteps));
    expect(wheelTurn({ startStep: null, liftSteps: null, speedPx: null }, 50)).toBe(0); // no catch, or a ball too light to lift
    const light = l16('light').handle('lift') as unknown as { startStep: number | null; liftSteps: number | null; speedPx: number | null };
    expect(wheelTurn(light, 500)).toBe(0);
  });

  // ---- pulley keep-alive (Grok #7, AC-16) ---------------------------------------------------------------------------------------

  /** A heavy ball dropped straight into the bucket settles long before the lift: mL 2.9 stretches the Atwood lift to 233 steps (TS 1.25). */
  const settled = (kind: 'light' | 'std' | 'heavy', pulleyExtra: Record<string, unknown> = {}) =>
    play(new WorkshopWorld(Matter, mkDef({
      build: [floor, part('basket', 'bucket', { x0: 440, x1: 590, top: 380, bottom: 490, wall: 10 }), part('pulley', 'lift', { bucket: 'bucket', mL: 2.9, ...pulleyExtra })],
      start: { id: kind, params: { x: 515, y: 300, kind, jitter: false } },
      run: { timeoutSteps: 900 },
    }), {}));

  it('[AC-16] pulley: a ball that settles in the bucket before the lift does not end the run; lift:<id> fires at hit + round(T/TS*60)', () => {
    const w = settled('heavy');
    const hit = (w.handle('bucket') as unknown as { hit: number }).hit;
    const T = atwood(3, 2.9)!;
    const liftSteps = Math.round((T / 1.25) * 60);
    expect(liftSteps).toBeGreaterThan(150); // longer than the 60 + 60 rest window after the catch
    expect(ids(w, 'lift:')).toEqual([[hit + liftSteps, 'lift:lift']]);
    expect((w.handle('lift') as unknown as { liftedAt: number }).liftedAt).toBe(hit + liftSteps);
    expect(w.run.endStep!).toBeGreaterThan(hit + liftSteps);
  });

  it('[AC-16] pulley: busy() is false before the catch, true from the catch until the lift fired', () => {
    const w = new WorkshopWorld(Matter, mkDef({
      build: [floor, part('basket', 'bucket', { x0: 440, x1: 590, top: 380, bottom: 490, wall: 10 }), part('pulley', 'lift', { bucket: 'bucket', mL: 2.9 })],
      start: { id: 'heavy', params: { x: 515, y: 300, kind: 'heavy', jitter: false } },
      run: { timeoutSteps: 900 },
    }), {});
    const pulley = w.handle('lift');
    w.release();
    expect(pulley.busy?.()).toBe(false);
    const seen: boolean[] = [];
    let guard = 0;
    while (w.step()) { seen.push(pulley.busy!()); if (++guard > 5000) throw new Error('run did not end'); }
    expect(seen.some((b) => b)).toBe(true);
    expect(pulley.busy!()).toBe(false); // after the lift fired
  });

  it('[AC-16] pulley: a ball too light to lift does not hold the run open (liftSteps null, busy() false)', () => {
    const w = settled('light');
    const hit = (w.handle('bucket') as unknown as { hit: number }).hit;
    expect((w.handle('lift') as unknown as { liftSteps: number | null }).liftSteps).toBeNull();
    expect(w.handle('lift').busy!()).toBe(false);
    expect(ids(w, 'lift:')).toEqual([]);
    expect(w.run.endStep!).toBeLessThan(hit + 150); // ended at rest, not held for a lift that never comes
  });

  // ---- tipping tray + peg (levels.cjs X.L19 part 3) -----------------------------------------------------------------------------

  /** X.L19 part 3 (heavy, no plank): floor, the rail seg, the right block and wall, the tray on the carriage, the side peg, B, the bell. */
  const l19 = (peg: boolean, trayExtra: Record<string, unknown> = {}) => {
    const speed = 200 / (atwood(3)! / 1.25 * 60);
    const build: unknown[] = [floor, { fixture: { kind: 'seg', a: { x: 796, y: 262 }, b: { x: 970, y: 300 }, thickness: 20 } }, box(1100, 310, 1240, 700), box(1240, 40, 1260, 700),
      part('tippingTray', 'tray', { x0: 716, topY: 236, speed, peg, ...trayExtra })];
    if (peg) build.push(part('peg', 'peg', trayPegBox(716, 236, 84)));
    return new WorkshopWorld(Matter, mkDef({ build, start: { id: 'B', params: { x: 716 + 42, y: 236 + 20 - 5 - 34 } }, sensors: [{ id: 'bell', at: { x: 1180, y: 250 } }], run: { timeoutSteps: 600 } }), {});
  };

  it('[AC-05] tippingTray: the carriage rises at the lift speed; the tab reaches the peg and tipped:tray fires at step 10, as the sim', () => {
    expect(200 / (atwood(3)! / 1.25 * 60)).toBeCloseTo(2.946278254943948, 14);
    expect(trayPegBox(716, 236, 84)).toEqual({ x0: 786, y0: 214, x1: 804, y1: 222 });
    const w = play(l19(true));
    expect(w.events.map((e) => [e.step, e.id])).toEqual([[10, 'tipped:tray']]);
    const tray = w.handle('tray').bodies.tray;
    expect(tray.label).toBe('tray');
    // Sim end state (X.L19 part 3, heavy, peg, no plank): tray (759.1590464211, 218.1144681694, 0.243550671), B (1066.08, 666.156).
    expect(tray.position.x).toBeCloseTo(759.1590464211, 6);
    expect(tray.position.y).toBeCloseTo(218.1144681694, 6);
    expect(tray.angle).toBeCloseTo(0.243550671, 6);
    const B = w.handle('B').bodies.ball;
    expect(B.position.x).toBeCloseTo(1066.0799609451, 5);
    expect(B.position.y).toBeCloseTo(666.1557126486, 5);
    // No peg: never tipped; the tray ends level at the top (sim: (758.0000067062, 205.8895353381)).
    const n = play(l19(false));
    expect(ids(n, 'tipped:')).toEqual([]);
    expect(n.handle('tray').bodies.tray.position.y).toBeCloseTo(205.8895353381, 6);
  });

  it('[AC-05] peg filters: a std ball falls through the peg box, the tray body collides with it', () => {
    const pairs: string[] = [];
    const listen = (w: WorkshopWorld) => Matter.Events.on(w.engine, 'collisionStart', (e) => {
      for (const p of e.pairs) pairs.push([p.bodyA.parent.label, p.bodyB.parent.label].sort().join('+'));
    });
    // A wide peg right over the falling ball: it passes through and lands on the floor.
    const ballRun = new WorkshopWorld(Matter, mkDef({ build: [floor, part('peg', 'peg', { x0: 560, y0: 400, x1: 720, y1: 420 })], start: { params: { x: 640, y: 300, jitter: false } } }), {});
    listen(ballRun);
    play(ballRun);
    expect(ballRun.handle('std').bodies.ball.position.y).toBeCloseTo(666, 0);
    expect(pairs.filter((p) => p.includes('peg'))).toEqual([]);
    // The same kind of peg across the rising tray (tray peg:false, so it never tips): the tray hits it (the length-0 constraints then
    // drag it on, so the evidence is the contact pair and a tray pushed off its no-peg path).
    pairs.length = 0;
    const trayRun = (withPeg: boolean) => {
      const build: unknown[] = [floor, part('tippingTray', 'tray', { x0: 716, topY: 236, speed: 3, peg: false })];
      if (withPeg) build.push(part('peg', 'peg', { x0: 730, y0: 200, x1: 790, y1: 230 }));
      const w = new WorkshopWorld(Matter, mkDef({ build }), {});
      listen(w);
      w.release();
      for (let i = 0; i < 40; i++) w.step();
      return w.handle('tray').bodies.tray;
    };
    const hit = trayRun(true);
    expect(pairs).toContain('peg+tray');
    const free = trayRun(false);
    expect(Math.abs(hit.position.y - free.position.y) + Math.abs(hit.angle - free.angle)).toBeGreaterThan(0.1);
  });

  // ---- lever cord targets 'bell' and 'release' (levels.cjs X.L13, X.L15) ---------------------------------------------------------

  const cord = (target: unknown) => ({ polyline: [{ x: 0, y: 0 }, { x: 10, y: 0 }], handle: { x: 10, y: 0 }, target });

  it('[AC-05] lever bell target: on the trip the cord rings the named bell, `bell:<id>` right after lever:tripped (X.L13 R: both at 72)', () => {
    // X.L13 (H = [486, 600, 470, 555], PX 640): walls, chute 300, hopper, the lever (640, 600) whose cord rings 'ship', its post, settle
    // 60, ramp R (300, 330), ball (300, 95). (The sim builds the ramp after settle; here it is built before: static and far away.)
    const def = mkDef({
      build: [
        floor, box(20, 40, 1260, 60), box(20, 60, 40, 700), box(1250, 60, 1270, 700), { fixture: { kind: 'chute', x: 300 } },
        box(480, 470, 486, 555), box(600, 470, 606, 555),
        part('lever', 'lever', { pivot: { x: 640, y: 600 }, cord: cord({ kind: 'bell', id: 'ship' }) }), box(634, 610, 646, 700),
        part('ramp', 'ramp', { x: 300, y: 330 }),
      ],
      start: { params: { x: 300, y: 95 } },
      run: { settleSteps: 60, timeoutSteps: 600 },
    });
    const w = play(new WorkshopWorld(Matter, def, {}));
    expect(w.events.map((e) => [e.step, e.id])).toEqual([[72, 'lever:tripped'], [72, 'bell:ship']]);
  });

  it('[AC-05] lever release target: the cord lets go the balloon held in the first filled socket (X.L15 blue L: trip 50, blue rings 238)', () => {
    // X.L15: walls, ceiling, the divider, chute 120, held balloons red (480, 600) / blue (800, 600) air 0.03, ramp L (800, 350), the
    // lever (200, 610) with release target, its post, settle 60, ball (120, 95), bell (940, 110).
    const def = mkDef({
      build: [
        floor, box(20, 40, 40, 700), box(1240, 40, 1260, 700), box(20, 40, 1260, 60), box(640, 60, 660, 300), { fixture: { kind: 'chute', x: 120 } },
        part('balloon', 'red', { x: 480, y: 600, air: 0.03, held: true }), part('balloon', 'blue', { x: 800, y: 600, air: 0.03, held: true }),
        part('ramp', 'ramp', { x: 800, y: 350 }, 'R1'),
        part('lever', 'lever', { pivot: { x: 200, y: 610 }, cord: cord({ kind: 'release', bySocket: { 'string-red': 'red', 'string-blue': 'blue' } }) }), box(194, 620, 206, 700),
      ],
      start: { params: { x: 120, y: 95 } },
      sensors: [{ id: 'bell', at: { x: 940, y: 110 } }],
      run: { settleSteps: 60, timeoutSteps: 900 },
      sockets: [{ id: 'R1', accepts: ['ramp'] }, { id: 'string-red', accepts: ['scissors'] }, { id: 'string-blue', accepts: ['scissors'] }],
    });
    const w = play(new WorkshopWorld(Matter, def, { R1: { part: 'ramp', variant: 'down-left' }, 'string-blue': { part: 'scissors' } }));
    expect(w.events.map((e) => [e.step, e.id])).toEqual([[50, 'lever:tripped'], [50, 'release:blue'], [238, 'bell:bell:blue']]);
    expect((w.handle('red') as unknown as { held: boolean }).held).toBe(true);
    expect((w.handle('blue') as unknown as { held: boolean }).held).toBe(false);
    expect(w.handle('red').bodies.red.position.y).toBeGreaterThan(600); // still pinned on the floor
  });

  it('[AC-05] lever release target: a target part without release() is a def error at the trip', () => {
    const def = mkDef({
      build: [floor, part('book', 'book', { x: 900, y: 662 }), part('lever', 'lever', { pivot: { x: 640, y: 600 }, cord: cord({ kind: 'release', bySocket: { 'string-a': 'book' } }) }), box(634, 610, 646, 700)],
      start: { params: { x: 565, y: 400, jitter: false } },
      sockets: [{ id: 'string-a', accepts: ['scissors'] }],
    });
    expect(() => play(new WorkshopWorld(Matter, def, { 'string-a': { part: 'scissors' } }))).toThrow(/cannot be released/);
  });
});

// ---- the generic part view's contract: a part draws one view per body, found by the `ws-<kind>` art key ---------------------------------------------------------

describe('generic part view: which kinds have bodies, and their art keys', () => {
  const cordOf = { polyline: [{ x: 0, y: 0 }, { x: 10, y: 0 }], handle: { x: 10, y: 0 }, target: { kind: 'bell', id: 'ship' } };
  /** One unsocketed instance of each kind, with valid params (a fixed part is what the generic view draws). */
  const BUILT: Array<[PartKind, Record<string, unknown>]> = [
    ['dominoRow', { fixed: [400, 440], tableTop: 700, insertAt: 0 }],
    ['seesaw', { pivot: { x: 640, y: 640 }, armLeft: 120, armRight: 200, thickness: 16, ledgeTop: 660 }],
    ['heavyBall', { x: 500, y: 300, mass: 4, r: 40 }],
    ['lever', { pivot: { x: 640, y: 600 }, cord: cordOf }],
    ['balloon', { x: 800, y: 300, held: true }],
    ['catapult', { pivot: { x: 400, y: 640 } }],
    ['plankHinge', { x: 950, y: 620, deg: 20 }],
    ['book', { x: 900, y: 662 }],
    ['tippingTray', { x0: 716, topY: 236, speed: 3, peg: false }],
    ['peg', { x0: 560, y0: 400, x1: 576, y1: 416 }],
  ];

  it('[AC-30] seesaw, dominoRow, heavyBall, lever, balloon, catapult, plankHinge, book, tippingTray and peg each build at least one body and have a `ws-<kind>` art key', () => {
    const manifest = allAssetsManifest();
    for (const [kind, params] of BUILT) {
      const w = new WorkshopWorld(Matter, mkDef({ build: [floor, part(kind, 'p', params)] }), {});
      expect(Object.keys(w.handle('p').bodies).length, kind).toBeGreaterThan(0);
      expect(`ws-${kind}` in manifest, `ws-${kind}`).toBe(true);
      w.destroy();
    }
    // A domino row is one body per domino: the same art repeats on each.
    const row = new WorkshopWorld(Matter, mkDef({ build: [floor, part('dominoRow', 'p', BUILT[0][1])] }), {});
    expect(Object.keys(row.handle('p').bodies)).toEqual(['dom400', 'dom440']);
    row.destroy();
  });

  it('[AC-30] the level scene queues `ws-<kind>` for each fixed part the view draws (deduplicated, in the manifest), and nothing for basket, ramp, socketed or bodiless-and-keyless parts', () => {
    const def = mkDef({
      build: [
        floor,
        part('basket', 'pot', { x0: 560, x1: 720, top: 600, bottom: 700 }),
        part('ramp', 'r', { x: 300, y: 300 }),
        part('book', 'b1', { x: 900, y: 662 }),
        part('book', 'b2', { x: 960, y: 662 }),
        part('seesaw', 's', { pivot: { x: 640, y: 640 }, armLeft: 160, armRight: 160, thickness: 16, ledgeTop: 660 }),
        part('zone', 'z', { x0: 100, y0: 500, x1: 180, y1: 700 }),
        part('balloon', 'red', { x: 480, y: 300, held: true }, 'S1'),
      ],
      sockets: [{ id: 'S1', accepts: ['balloon'] }],
    });
    expect(partViewArtIds(def).sort()).toEqual(['ws-book', 'ws-seesaw']);
    expect(partViewArtIds(mkDef({ build: [floor, part('basket', 'pot', { x0: 560, x1: 720, top: 600, bottom: 700 })] }))).toEqual([]);
  });

  it('[AC-30] rope, zone and pulley have no body, so the generic view draws nothing for them (no key needed)', () => {
    const world = new WorkshopWorld(
      Matter,
      mkDef({
        build: [
          floor,
          part('heavyBall', 'hb', { x: 500, y: 300, mass: 4, r: 40 }),
          part('rope', 'rp', { anchor: { x: 500, y: 100 }, body: 'hb', length: 150 }),
          part('zone', 'zn', { x0: 100, y0: 500, x1: 180, y1: 700 }),
          part('basket', 'bucket', { x0: 440, x1: 590, top: 380, bottom: 490, wall: 10 }),
          part('pulley', 'lift', { bucket: 'bucket' }),
        ],
      }),
      {},
    );
    for (const id of ['rp', 'zn', 'lift']) expect(Object.keys(world.handle(id).bodies), id).toEqual([]);
    world.destroy();
  });

  it('[AC-30] a rope part gets a link view: a cord from its anchor to the hung body that follows the swing and disappears when cut', () => {
    const def = mkDef({
      build: [floor, part('heavyBall', 'pendulum', { x: 540, y: 440, mass: 3, r: 32 }), part('rope', 'cord', { anchor: { x: 540, y: 180 }, body: 'pendulum', length: 260 })],
    });
    const specs = linkSpecs(def);
    expect(specs).toEqual([{ kind: 'rope', partId: 'cord' }]);
    expect(linkArtIds(def)).toEqual(['ws-rope']);
    const w = new WorkshopWorld(Matter, def, {});
    const [rest] = linkSegments(w, specs[0]);
    expect(rest.a).toEqual({ x: 540, y: 180 });
    expect(rest.b).toEqual({ x: 540, y: 440 });
    Matter.Body.setPosition(w.handle('pendulum').bodies.pendulum, { x: 700, y: 400 });
    expect(linkSegments(w, specs[0])[0].b).toEqual({ x: 700, y: 400 }); // follows the hung body
    w.handle('cord').remove?.('cord');
    expect(linkSegments(w, specs[0])).toEqual([]); // cut: no cord
    w.destroy();
  });

  it('[AC-30] a pulley part gets a wheel between its bucket and the tipping tray that names it, with a cord to each; the tray end follows the tray', () => {
    const def = mkDef({
      build: [
        floor,
        part('basket', 'bucket', { x0: 480, x1: 640, top: 530, bottom: 640, wall: 10 }),
        part('pulley', 'lift', { bucket: 'bucket' }),
        part('tippingTray', 'tray', { x0: 716, topY: 236, pulley: 'lift', peg: false }),
      ],
    });
    const [spec] = linkSpecs(def);
    expect(spec.kind).toBe('pulley');
    if (spec.kind !== 'pulley') throw new Error('unreachable');
    expect(spec.plan.bucket).toEqual({ x: 560, y: 530 });
    expect(spec.plan.tray?.partId).toBe('tray');
    expect(spec.plan.tray?.rest).toEqual({ x: 724, y: 251 }); // the tray's hinge end (top-left, 8 px in), not its middle where the loaded ball rides
    expect(spec.plan.wheel).toEqual({ x: 659, y: 100 }); // centred between the bucket and the tray, hung from the ceiling band
    expect(linkArtIds(def).sort()).toEqual(['prop-pulley', 'ws-rope']);
    const w = new WorkshopWorld(Matter, def, {});
    const segs = linkSegments(w, spec);
    expect(segs).toHaveLength(2);
    expect(segs[0]).toEqual({ a: spec.plan.wheel, b: spec.plan.bucket });
    expect(segs[1].a).toEqual(spec.plan.wheel);
    expect(segs[1].b.x).toBeCloseTo(724, 5);
    expect(segs[1].b.y).toBeCloseTo(251, 5);
    Matter.Body.setPosition(w.handle('tray').bodies.tray, { x: 758, y: 226 });
    expect(linkSegments(w, spec)[1].b.y).toBeCloseTo(221, 5); // the tray end follows the tray
    Matter.Body.setAngle(w.handle('tray').bodies.tray, 0.3);
    const tipped = linkSegments(w, spec)[1].b; // and turns with it: (758, 226) + R(0.3) * (-34, -5)
    expect(tipped.x).toBeCloseTo(758 - 34 * Math.cos(0.3) + 5 * Math.sin(0.3), 5);
    expect(tipped.y).toBeCloseTo(226 - 34 * Math.sin(0.3) - 5 * Math.cos(0.3), 5);
    w.destroy();
    // A pulley without a tray hangs straight above its bucket; one whose bucket is no basket draws nothing.
    const bare = mkDef({ build: [floor, part('basket', 'bucket', { x0: 440, x1: 590, top: 380, bottom: 490, wall: 10 }), part('pulley', 'lift', { bucket: 'bucket' })] });
    const [lone] = linkSpecs(bare);
    expect(lone.kind === 'pulley' && lone.plan.wheel).toEqual({ x: 515, y: 120 });
    expect(linkSpecs(mkDef({ build: [floor, part('pulley', 'lift', { bucket: 'nope' })] }))).toEqual([]);
  });

  it('[AC-30] a hinged part is drawn on its pivot: the catapult ring (both arm sets), an unequal-arm seesaw knob and the lever pin (the manifest anchors) sit within 2 px of the hinge, at rest and turned; the old centre-of-mass anchoring was far off', () => {
    const pivot = { x: 400, y: 640 };
    const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
    const manifest = allAssetsManifest();
    const cases: Array<[string, string, Record<string, unknown>]> = [
      ['catapult 130/230', 'catapult', { pivot, armLeft: 130, armRight: 230 }],
      ['catapult 170/210', 'catapult', { pivot, armLeft: 170, armRight: 210 }],
      ['seesaw 120/200', 'seesaw', { pivot, armLeft: 120, armRight: 200, thickness: 16, ledgeTop: 660 }],
      ['seesaw 160/160', 'seesaw', { pivot, armLeft: 160, armRight: 160, thickness: 16, ledgeTop: 660 }],
      ['lever', 'lever', { pivot, cord: cordOf }],
    ];
    for (const [name, kind, params] of cases) {
      const w = new WorkshopWorld(Matter, mkDef({ build: [floor, part(kind as PartKind, 'p', params)] }), {});
      const body = w.handle('p').bodies[kind];
      expect(PIVOT_ART_KINDS.has(kind), name).toBe(true);
      const pin = viewPin({ kind, params }, body);
      // The art's anchor (the ring / the knob, art `ws-${kind}`) lands on the pivot at rest ...
      expect(dist(viewPoint(pin, body.position, body.angle), pivot), `${name} rest`).toBeLessThan(2);
      // The pivot mark: the manifest anchor, or the image centre when the entry has none (ws-seesaw after #239's recrop).
      expect(anchorOf(manifest[`ws-${kind}`]), `${name} pivot mark`).toHaveLength(2);
      // ... and when the body turns about the pivot; the old rule (anchor on the centre of mass) misses by the centre-of-mass offset.
      Matter.Body.rotate(body, 0.35, pivot);
      expect(dist(viewPoint(pin, body.position, body.angle), pivot), `${name} turned`).toBeLessThan(2);
      if (name !== 'seesaw 160/160') expect(dist(body.position, pivot), `${name} old rule`).toBeGreaterThan(5);
      w.destroy();
    }
    // An unhinged part keeps the centre of mass.
    expect(viewPin({ kind: 'book', params: { x: 900, y: 662 } }, { position: { x: 900, y: 662 }, angle: 0.4 })).toEqual({ x: 0, y: 0 });
  });

  it('[AC-30] the catapult art is sliced to the body: the drawn arm ends and cup match the physical ends within 4 px at 130/230 and 170/210, at rest and turned, with the ring on the pivot', () => {
    const pivot = { x: 400, y: 640 };
    const ringX = allAssetsManifest()['ws-catapult'].anchor![0];
    for (const [armLeft, armRight] of [[130, 230], [170, 210]]) {
      const w = new WorkshopWorld(Matter, mkDef({ build: [floor, part('catapult', 'c', { pivot, armLeft, armRight })] }), {});
      const body = w.handle('c').bodies.catapult as WorkshopBody & { parts: WorkshopBody[] };
      const slices = catapultSlices({ armLeft, armRight, cupW: 56 }, ringX);
      // The slices are contiguous in the art and on the arm axis, the ring slice is centred on the pivot.
      slices.slice(1).forEach((sl, i) => { expect(sl.u0).toBeCloseTo(slices[i].u1, 9); expect(sl.t0).toBeCloseTo(slices[i].t1, 9); });
      expect((slices[2].t0 + slices[2].t1) / 2).toBeCloseTo(0, 9);
      expect(slices[2].t1 - slices[2].t0).toBeCloseTo(slices[2].u1 - slices[2].u0, 9); // the ring keeps its size
      for (const turn of [0, 0.35]) {
        if (turn) Matter.Body.rotate(body, turn, pivot);
        const ux = Math.cos(body.angle);
        const uy = Math.sin(body.angle);
        // Physical ends along the arm axis from the pivot: the plank part (parts[1]) and the cup's inner wall (parts[2], its left face).
        const along = (b: WorkshopBody): number[] => (b as unknown as { vertices: Array<{ x: number; y: number }> }).vertices.map((v) => (v.x - pivot.x) * ux + (v.y - pivot.y) * uy);
        const plank = along(body.parts[1]);
        const cupLeft = Math.min(...along(body.parts[2]));
        const drawn = (t: number): { x: number; y: number } => ({ x: pivot.x + t * ux, y: pivot.y + t * uy }); // the view sits on the pivot and turns with the body
        const physical = (t: number): { x: number; y: number } => ({ x: pivot.x + t * ux, y: pivot.y + t * uy });
        const d = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
        const tag = `${armLeft}/${armRight} turned ${turn}`;
        expect(d(drawn(slices[0].t0), physical(Math.min(...plank))), `${tag} left end`).toBeLessThan(4);
        expect(d(drawn(slices[4].t1), physical(Math.max(...plank))), `${tag} right end`).toBeLessThan(4);
        expect(d(drawn(slices[4].t0), physical(cupLeft)), `${tag} cup start`).toBeLessThan(4);
        // And the view's origin (the ring) is the pivot, as the pivot-anchoring test checks.
        const pin = viewPin({ kind: 'catapult', params: { pivot } }, body);
        expect(d(viewPoint(pin, body.position, body.angle), pivot), `${tag} ring`).toBeLessThan(2);
      }
      w.destroy();
    }
  });

  it('[AC-30] a lever gets a cord link view: its polyline from the live right tip, the rest of the points fixed; a lever with no polyline gets none', () => {
    const pivot = { x: 760, y: 600 };
    const polyline = [{ x: 840, y: 600 }, { x: 1120, y: 600 }, { x: 1120, y: 200 }];
    const def = mkDef({ build: [floor, part('lever', 'lever', { pivot, cord: { polyline, handle: { x: 1120, y: 200 }, target: { kind: 'bell', id: 'ship' } } })] });
    const [spec] = linkSpecs(def);
    expect(spec.kind).toBe('leverCord');
    expect(linkArtIds(def)).toContain('ws-rope');
    const w = new WorkshopWorld(Matter, def, {});
    const lever = w.handle('lever').bodies.lever;
    const segs = linkSegments(w, spec);
    expect(segs).toHaveLength(2);
    expect(segs[0].a.x).toBeCloseTo(pivot.x + 80 * Math.cos(lever.angle), 9); // the lever's right tip, 80 px from the pivot along the plank
    expect(segs[0].a.y).toBeCloseTo(pivot.y + 80 * Math.sin(lever.angle), 9);
    expect(segs[0].b).toEqual(polyline[1]);
    expect(segs[1]).toEqual({ a: polyline[1], b: polyline[2] });
    Matter.Body.rotate(lever, -0.3, pivot);
    const turned = linkSegments(w, spec);
    expect(turned[0].a.x).toBeCloseTo(pivot.x + 80 * Math.cos(lever.angle), 9);
    expect(turned[0].a.y).toBeCloseTo(pivot.y + 80 * Math.sin(lever.angle), 9);
    expect(turned[1]).toEqual(segs[1]);
    w.destroy();
    expect(linkSpecs(mkDef({ build: [floor, part('lever', 'lever', { pivot, cord: { polyline: [], handle: { x: 0, y: 0 }, target: { kind: 'bell', id: 'ship' } } })] }))).toEqual([]);
  });

  it('[AC-30] a pulley wheel that hangs below the beam gets a hanger cord up to it; one whose bracket reaches the beam gets none', () => {
    const low = mkDef({ build: [floor, part('basket', 'bucket', { x0: 480, x1: 640, top: 530, bottom: 640, wall: 10 }), part('pulley', 'lift', { bucket: 'bucket' })] });
    const [lone] = linkSpecs(low);
    if (lone.kind !== 'pulley') throw new Error('unreachable');
    expect(lone.plan.wheel).toEqual({ x: 560, y: 270 }); // L27: no tray, so 260 above the bucket
    expect(lone.plan.hanger).toEqual({ a: { x: 560, y: 70 }, b: { x: 560, y: 270 - 0.65 * 96 } });
    const w = new WorkshopWorld(Matter, low, {});
    const segs = linkSegments(w, lone);
    expect(segs).toHaveLength(2); // bucket cord, hanger
    expect(segs[1]).toEqual(lone.plan.hanger);
    w.destroy();
    const high = mkDef({ build: [floor, part('basket', 'bucket', { x0: 440, x1: 590, top: 380, bottom: 490, wall: 10 }), part('pulley', 'lift', { bucket: 'bucket' })] });
    const [near] = linkSpecs(high);
    expect(near.kind === 'pulley' && near.plan.hanger).toBeNull();
  });
});

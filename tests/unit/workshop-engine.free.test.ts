// Workshop engine P1.1: `placement.mode: 'free'` resolver adapter (docs/specs/workshop-engine.md AC-18, Grok review #2 of PR #127).
import { describe, expect, it } from 'vitest';
import type { LevelDef } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import { bodyShapeFor, canonicalFreePlacement, entryPoseFor, fixturePlaced, freeLegalityContext, freeSocketsOf, freeSocketTargets, isOwnSlotPose, OWN_SLOT_ANGLE_TOL, resolveFreeDropForDef, type FreeBoardDef } from '../../src/games/mysteryEgg/workshop/engine/placement/free';
import { rectShape, type Placed, type Shape } from '../../src/games/mysteryEgg/workshop/freePlacement/geometry';
import { BOUNDS, checkPlacement } from '../../src/games/mysteryEgg/workshop/freePlacement/legality';
import { createDragAngleTracker, dragAngle, freeStepAngle, FREE_TAP_STEP, nextAngle, normaliseAngle, rotatePolygonShape, rotationOf, trayRotation } from '../../src/games/mysteryEgg/workshop/freePlacement/rotation';
import { solutionPose } from '../../src/games/mysteryEgg/workshop/engine/hints';
import { pointInHandle } from '../../src/games/mysteryEgg/workshop/freePlacement/rotateLayout';
import { RAMP_POLY } from '../../src/games/mysteryEgg/layout';
import { displaySize } from '../../src/games/mysteryEgg/assets';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';
import { machineBoxes, sleeperBox, sleeperKeepOuts, sleeperPose, SLEEPER_FREE_MAX_X } from '../../src/games/mysteryEgg/workshop/levelScene';

type Fixture = Extract<LevelDef['build'][number], { fixture: unknown }>['fixture'];
const def = (sockets: LevelDef['placement']['sockets'], fixtures: Fixture[] = [{ kind: 'box', x0: 100, y0: 600, x1: 500, y1: 640, material: 'staticWood' }]): FreeBoardDef => ({
  build: fixtures.map((fixture) => ({ fixture })),
  sensors: [{ id: 'bell', at: { x: 800, y: 300 }, r: 44, minSpeed: 0.2, minAngular: 0.01 }],
  placement: { mode: 'free', sockets },
});
const free = (id: string, accepts: string[]): LevelDef['placement']['sockets'][number] => ({ id, type: 'free', at: { x: 0, y: 0 }, accepts, snapRadius: 1 });
const SOCKETS = [free('f1', ['ramp']), free('f2', ['ramp']), free('f3', ['ball'])];
const PART = { kind: 'ramp', shape: rectShape(100, 20) };
const none: ReadonlySet<string> = new Set();

describe('workshop engine free placement adapter', () => {
  it('[AC-18] an empty legal spot inside BOUNDS is accepted: the first free socket that accepts the part, with the drop point as the landing', () => {
    const drop = resolveFreeDropForDef(def(SOCKETS), PART, { x: 640, y: 400 }, none, []);
    expect(drop).toEqual({ accepted: true, socketId: 'f1', x: 640, y: 400 });
    // The landing is the drop itself (nothing is nudged, no slot magnet in free mode).
    expect(resolveFreeDropForDef(def(SOCKETS), PART, { x: 641.5, y: 399.25 }, none, [])).toEqual({ accepted: true, socketId: 'f1', x: 641.5, y: 399.25 });
    // The part sits exactly on the BOUNDS edge: still legal.
    expect(resolveFreeDropForDef(def(SOCKETS), PART, { x: BOUNDS.minX + 50, y: 400 }, none, []).accepted).toBe(true);
  });

  it('[AC-18] an illegal spot is rejected as too-far: outside BOUNDS, on a fixture, on another placed part, inside a bell keep-out', () => {
    const d = def(SOCKETS);
    const reject = { accepted: false, reason: 'too-far' };
    expect(resolveFreeDropForDef(d, PART, { x: BOUNDS.minX + 49, y: 400 }, none, [])).toEqual(reject); // box pokes out of the left edge
    expect(resolveFreeDropForDef(d, PART, { x: 640, y: BOUNDS.maxY }, none, [])).toEqual(reject); // below the playfield
    expect(resolveFreeDropForDef(d, PART, { x: 300, y: 610 }, none, [])).toEqual(reject); // inside the shelf fixture
    const other: Placed = { shape: rectShape(100, 20), at: { x: 640, y: 400 } };
    expect(resolveFreeDropForDef(d, PART, { x: 650, y: 400 }, none, [other])).toEqual(reject); // on another placed part
    expect(resolveFreeDropForDef(d, PART, { x: 650, y: 400 }, none, [])).toMatchObject({ accepted: true }); // same spot without it
    expect(resolveFreeDropForDef(d, PART, { x: 800, y: 300 }, none, [])).toEqual(reject); // on the bell
    expect(resolveFreeDropForDef(d, PART, { x: 800 + 44 + 8 + 50 - 5, y: 300 }, none, [])).toEqual(reject); // inside the keep-out ring (r + 8 margin)
    expect(resolveFreeDropForDef(d, PART, { x: 800 + 44 + 8 + 50 + 5, y: 300 }, none, [])).toMatchObject({ accepted: true }); // just outside it
  });

  it('[AC-18] a def keep-out zone rejects a part resting in it', () => {
    const keep: Placed = { shape: rectShape(100, 100), at: { x: 640, y: 400 } };
    expect(resolveFreeDropForDef(def(SOCKETS), PART, { x: 640, y: 400 }, none, [], [keep])).toEqual({ accepted: false, reason: 'too-far' });
  });

  it('[AC-18] occupied free sockets are skipped; with every accepting socket taken the drop is occupied; a part no free socket accepts is wrong-part', () => {
    const d = def(SOCKETS);
    expect(resolveFreeDropForDef(d, PART, { x: 640, y: 400 }, new Set(['f1']), [])).toEqual({ accepted: true, socketId: 'f2', x: 640, y: 400 });
    expect(resolveFreeDropForDef(d, PART, { x: 640, y: 400 }, new Set(['f1', 'f2']), [])).toEqual({ accepted: false, reason: 'occupied' });
    expect(resolveFreeDropForDef(d, { kind: 'seesaw', shape: PART.shape }, { x: 640, y: 400 }, none, [])).toEqual({ accepted: false, reason: 'wrong-part' });
    expect(resolveFreeDropForDef(d, { kind: 'ball', shape: PART.shape }, { x: 640, y: 400 }, none, [])).toEqual({ accepted: true, socketId: 'f3', x: 640, y: 400 });
    // Wrong part wins over an illegal spot; occupied wins over an illegal spot too (the kid hears the part problem first).
    expect(resolveFreeDropForDef(d, { kind: 'seesaw', shape: PART.shape }, { x: 0, y: 0 }, none, [])).toEqual({ accepted: false, reason: 'wrong-part' });
    // Sockets of another type are not free sockets: a def with only a 'ramp'-type socket accepts nothing in free mode.
    const typed = def([{ id: 'r', type: 'ramp', at: { x: 0, y: 0 }, accepts: ['ramp'], snapRadius: 50 }]);
    expect(freeSocketsOf(typed).map((s) => s.id)).toEqual([]);
    expect(resolveFreeDropForDef(typed, PART, { x: 640, y: 400 }, none, [])).toEqual({ accepted: false, reason: 'wrong-part' });
  });

  it('[AC-18] every fixture kind becomes the legality shape(s) the world builds', () => {
    expect(fixturePlaced({ kind: 'box', x0: 0, y0: 0, x1: 100, y1: 20, material: 'staticWood' })).toHaveLength(1);
    expect(fixturePlaced({ kind: 'floor', y: 700 })[0].at).toEqual({ x: 650, y: 720 });
    expect(fixturePlaced({ kind: 'chute', x: 300, top: 40, bottom: 150 })).toHaveLength(2);
    expect(fixturePlaced({ kind: 'rect', at: { x: 5, y: 6 }, w: 10, h: 4, angle: 0 })[0].at).toEqual({ x: 5, y: 6 });
    const seg = fixturePlaced({ kind: 'seg', a: { x: 0, y: 100 }, b: { x: 200, y: 100 }, thickness: 24 })[0];
    expect(seg.at).toEqual({ x: 100, y: 112 }); // top surface runs along a -> b, the body hangs below it
    // The fixtures of the def really block: a drop on a floor / chute wall is rejected.
    const d = def(SOCKETS, [{ kind: 'floor', y: 650 }, { kind: 'chute', x: 900, top: 100, bottom: 300 }]);
    expect(resolveFreeDropForDef(d, PART, { x: 640, y: 660 }, none, [])).toEqual({ accepted: false, reason: 'too-far' });
    expect(resolveFreeDropForDef(d, PART, { x: 900, y: 200 }, none, [])).toEqual({ accepted: false, reason: 'too-far' });
  });
});

// ------------------------------------------------------------------ the L14-L30 engine PR (AC-32..AC-38), on inline fixtures only
type Socket = LevelDef['placement']['sockets'][number];
type Build = LevelDef['build'];
const typed = (id: string, type: Socket['type'], x: number, y: number, accepts: string[]): Socket => ({ id, type, at: { x, y }, accepts, snapRadius: 90 });
const board = (sockets: Socket[], build: Build, extra: Partial<Pick<LevelDef['placement'], 'magnet'>> = {}): FreeBoardDef & Pick<LevelDef, 'build' | 'placement'> => ({
  build,
  sensors: [],
  placement: { mode: 'free', sockets, ...extra },
});
const xs = (shape: Shape | null): number[] => (shape && shape.kind === 'poly' ? shape.points.map((p) => p.x) : []);
const ys = (shape: Shape | null): number[] => (shape && shape.kind === 'poly' ? shape.points.map((p) => p.y) : []);

describe('workshop engine: magnet flag, free rotation, mapping, body legality, far drop, sleeper (L14-L30 engine PR)', () => {
  const rampBoard = (magnet?: boolean) =>
    board(
      [typed('A', 'ramp', 400, 300, ['ramp']), free('ramp-free-a', ['ramp'])],
      [{ part: { kind: 'ramp', id: 'ramp-A', params: { x: 400, y: 300 }, socket: 'A' } }],
      magnet === undefined ? {} : { magnet },
    );
  const MAGNET = { radiusBoard: 60, magnet: true };

  it('[AC-32] placement.magnet false: no slot snap whatever the parent switch (the drop stays where it is released); absent = the parent switch decides', () => {
    const near = { x: 420, y: 310 };
    // Absent (= on) with the parent switch on: a release within the radius snaps onto the typed hint slot.
    expect(resolveFreeDropForDef(rampBoard(), PART, near, none, [], [], MAGNET)).toEqual({ accepted: true, socketId: 'A', x: 400, y: 300 });
    // The parent switch off: no snap (today's rule).
    expect(resolveFreeDropForDef(rampBoard(), PART, near, none, [], [], { ...MAGNET, magnet: false })).toEqual({ accepted: true, socketId: 'ramp-free-a', x: 420, y: 310 });
    // magnet: false in the level: no snap even with the parent switch on; a drop exactly on the slot centre lands on the free socket there.
    expect(resolveFreeDropForDef(rampBoard(false), PART, near, none, [], [], MAGNET)).toEqual({ accepted: true, socketId: 'ramp-free-a', x: 420, y: 310 });
    expect(resolveFreeDropForDef(rampBoard(false), PART, { x: 400, y: 300 }, none, [], [], MAGNET)).toEqual({ accepted: true, socketId: 'ramp-free-a', x: 400, y: 300 });
    // ...and the free part still counts as the slot's part (hint slots stay: glow, ghost, markers, fail rules).
    expect(freeSocketTargets(rampBoard(false), { 'ramp-free-a': { part: 'ramp', at: { x: 400, y: 300 } } })).toEqual(new Map([['ramp-free-a', 'A']]));
    // magnet: true in the level never overrides the parent switch.
    expect(resolveFreeDropForDef(rampBoard(true), PART, near, none, [], [], { ...MAGNET, magnet: false })).toEqual({ accepted: true, socketId: 'ramp-free-a', x: 420, y: 310 });
  });

  it('[AC-33] rotation.free: a free mode for any non-empty list (one entry = the arrival angle), over the tap flip; a tap is +15 degrees clockwise, a drag whole degrees', () => {
    expect(rotationOf([0], true)).toEqual({ mode: 'free', snapAngles: [0] });
    expect(rotationOf([15, -15], true)).toEqual({ mode: 'free', snapAngles: [15, -15] });
    expect(rotationOf([0])).toEqual({ mode: 'fixed' }); // without the flag a single entry stays a fixed angle (no handle)
    expect(rotationOf([15, -15])).toEqual({ mode: 'angles', snapAngles: [15, -15] });
    expect(rotationOf([], true)).toEqual({ mode: 'fixed' });
    const tray = {
      tray: [
        { part: 'ramp', flip: 'tap' as const, rotation: { snapAngles: [0], free: true } },
        { part: 'plank', flip: 'none' as const, rotation: { snapAngles: [15, -15] } },
        { part: 'spring', flip: 'none' as const },
        { part: 'oldRamp', flip: 'tap' as const },
      ],
    };
    expect(trayRotation(tray, 'ramp').mode).toBe('free'); // the flip stays available through the scene's isFlippable
    expect(trayRotation(tray, 'plank').mode).toBe('angles'); // flag absent: today's result
    expect(trayRotation(tray, 'spring').mode).toBe('fixed');
    expect(trayRotation(tray, 'oldRamp').mode).toBe('flip'); // L1-L13 ramps: flip only
    // The tap: +15 clockwise, normalised to (-180, 180]; a [0] list moves (nextAngle would keep it at 0 for ever).
    expect(FREE_TAP_STEP).toBe(15);
    expect(nextAngle([0], 0)).toBe(0);
    expect(freeStepAngle(0)).toBe(15);
    expect(freeStepAngle(-12)).toBe(3);
    expect(freeStepAngle(170)).toBe(-175);
    expect(freeStepAngle(165)).toBe(180);
    expect(normaliseAngle(-180)).toBe(180);
    // The drag: start angle plus the pointer sweep about the centre, rounded to a whole degree (no snap list), normalised.
    const c = { x: 0, y: 0 };
    const up = { x: 0, y: -100 };
    expect(dragAngle([0], 10, c, up, { x: 100, y: 0 }, true)).toBe(100);
    expect(dragAngle([0], 10, c, up, { x: 100, y: 0 })).toBe(0); // snap mode: the nearest list entry
    const sweep = (deg: number) => ({ x: 100 * Math.sin((deg * Math.PI) / 180), y: -100 * Math.cos((deg * Math.PI) / 180) });
    expect(dragAngle([0], 0, c, up, sweep(37.4), true)).toBe(37);
    expect(dragAngle([0], 170, c, up, sweep(90), true)).toBe(-100);
    // The tracker keeps the last LEGAL whole degree in free mode.
    const t = createDragAngleTracker({ angles: [0], startAngle: 0, center: c, startPointer: up, isLegal: (a) => Math.abs(a) <= 40, free: true });
    expect(t.move(sweep(30))).toBe(30);
    expect(t.move(sweep(41))).toBe(41);
    expect(t.lastLegal()).toBe(30);
  });

  it('[AC-34] a free-socket part maps to the NEAREST empty typed entry of its kind, so it gets that entry\'s build params (plank len)', () => {
    const b = board(
      [typed('P1', 'plank', 300, 400, ['plank']), typed('P2', 'plank', 700, 400, ['plank']), free('pf1', ['plank']), free('pf2', ['plank'])],
      [
        { part: { kind: 'plankAt', id: 'plank-P1', params: { x: 300, y: 400, len: 180 }, socket: 'P1' } },
        { part: { kind: 'plankAt', id: 'plank-P2', params: { x: 700, y: 400, len: 220 }, socket: 'P2' } },
      ],
    );
    // The first plank dropped at P2's spot is P2 (the old rule took P1, the first declared: 180 px instead of 220).
    expect(freeSocketTargets(b, { pf1: { part: 'plank', at: { x: 690, y: 410 } } })).toEqual(new Map([['pf1', 'P2']]));
    expect(freeSocketTargets(b, { pf1: { part: 'plank', at: { x: 690, y: 410 } }, pf2: { part: 'plank', at: { x: 310, y: 390 } } })).toEqual(new Map([['pf1', 'P2'], ['pf2', 'P1']]));
    // No pose: declaration order, as before.
    expect(freeSocketTargets(b, { pf1: { part: 'plank' } })).toEqual(new Map([['pf1', 'P1']]));
    // A taken typed socket is skipped: the second plank near P2 maps to P1.
    expect(freeSocketTargets(b, { P2: { part: 'plank' }, pf1: { part: 'plank', at: { x: 700, y: 400 } } })).toEqual(new Map([['pf1', 'P1']]));
    expect(canonicalFreePlacement(b, { pf1: { part: 'plank', at: { x: 690, y: 410 }, angle: 12 } })).toEqual({ P2: { part: 'plank', at: { x: 690, y: 410 }, angle: 12 } });
    // The legality body follows the same entry: 220 px long near P2, 180 px near P1.
    expect(Math.max(...xs(bodyShapeFor(b, 'plank', { x: 690, y: 410 }))) * 2).toBe(220);
    expect(Math.max(...xs(bodyShapeFor(b, 'plank', { x: 310, y: 400 }))) * 2).toBe(180);
    expect(Math.max(...xs(bodyShapeFor(b, 'plank', { x: 690, y: 410 }, { taken: new Set(['P2']) }))) * 2).toBe(180);
    // A part resting on P2 (pf2) keeps it when pf1 (declared first) is re-dropped farther from P2: no silent length swap.
    expect(freeSocketTargets(b, { pf1: { part: 'plank', at: { x: 640, y: 400 } }, pf2: { part: 'plank', at: { x: 700, y: 400 } } })).toEqual(new Map([['pf2', 'P2'], ['pf1', 'P1']]));
  });

  it('[AC-35] legality uses the physics body (bug a): ramp polygon (mirrored, then turned), plank len x thickness, spring base never turned', () => {
    const wall: Fixture = { kind: 'box', x0: 20, y0: 0, x1: 40, y1: 800, material: 'staticWood' };
    const b = board([typed('A', 'ramp', 140, 260, ['ramp']), free('ramp-free-a', ['ramp'])], [{ fixture: wall }, { part: { kind: 'ramp', id: 'ramp-A', params: { x: 140, y: 260 }, socket: 'A' } }]);
    const body = bodyShapeFor(b, 'ramp', { x: 140, y: 260 });
    expect(body).toEqual({ kind: 'poly', points: RAMP_POLY.map((p) => ({ x: p.x, y: p.y })) });
    // Ramp A at x 140 beside the 20-40 wall (L18-L20, L25, L26): the body reaches 0.5 px into it (legal), the art box 20 px (illegal).
    expect(checkPlacement(freeLegalityContext(b, body!, []), { x: 140, y: 260 }).ok).toBe(true);
    const art = displaySize('part-ramp');
    expect(140 - art.w / 2).toBeLessThan(40 - 2.5);
    expect(checkPlacement(freeLegalityContext(b, rectShape(art.w, art.h), []), { x: 140, y: 260 }).ok).toBe(false);
    // Flipped = mirrored in x; turned = clockwise about the art centre AFTER the mirror (parts/ramp.ts order).
    expect(xs(bodyShapeFor(b, 'ramp', { x: 140, y: 260 }, { flipped: true }))).toEqual(RAMP_POLY.map((p) => -p.x));
    const mirrored: Shape = { kind: 'poly', points: RAMP_POLY.map((p) => ({ x: -p.x, y: p.y })) };
    expect(bodyShapeFor(b, 'ramp', { x: 140, y: 260 }, { flipped: true, angle: 20 })).toEqual(rotatePolygonShape(mirrored, 20));
    // A flip of a turned ramp negates the angle (world mirror): the flipped body at -20 is the x-mirror of the unflipped body at +20.
    const plus = bodyShapeFor(b, 'ramp', { x: 0, y: 0 }, { angle: 20 }) as unknown as { points: { x: number; y: number }[] };
    const minus = bodyShapeFor(b, 'ramp', { x: 0, y: 0 }, { flipped: true, angle: -20 }) as unknown as { points: { x: number; y: number }[] };
    minus.points.forEach((p, i) => {
      expect(p.x).toBeCloseTo(-plus.points[i].x, 9);
      expect(p.y).toBeCloseTo(plus.points[i].y, 9);
    });
    // Plank: its own len x thickness, at the given angle, else at the params angle the factory builds.
    const planks = board([typed('P1', 'plank', 500, 400, ['plank'])], [{ part: { kind: 'plankAt', id: 'p', params: { x: 500, y: 400, len: 200, deg: 15, lean: 'R' }, socket: 'P1' } }]);
    expect(bodyShapeFor(planks, 'plank', { x: 500, y: 400 }, { angle: 0 })).toEqual(rectShape(200, 20));
    expect(bodyShapeFor(planks, 'plank', { x: 500, y: 400 })).toEqual(rotatePolygonShape(rectShape(200, 20), -15));
    // Spring: the 60 x 40 base under the view point (top = view - 55), the same at every tilt (the base stays axis-aligned).
    const springs = board([typed('S1', 'spring', 500, 635, ['spring'])], [
      { fixture: { kind: 'box', x0: 400, y0: 620, x1: 600, y1: 700, material: 'staticWood' } },
      { part: { kind: 'spring', id: 's', params: { x: 500, top: 580 }, socket: 'S1' } },
    ]);
    const base = bodyShapeFor(springs, 'spring', { x: 500, y: 635 });
    expect(xs(base)).toEqual([-30, 30, 30, -30]);
    expect(ys(base)).toEqual([-55, -55, -15, -15]);
    expect(bodyShapeFor(springs, 'spring', { x: 500, y: 635 }, { angle: 25 })).toEqual(base);
    // On its pedestal (top 620): the base rests on it (legal); the tall art box reaches into the pedestal (refused before: H2 of bug c).
    expect(checkPlacement(freeLegalityContext(springs, base!, []), { x: 500, y: 635 }).ok).toBe(true);
    const sArt = displaySize('part-spring');
    expect(checkPlacement(freeLegalityContext(springs, rectShape(sArt.w, sArt.h), []), { x: 500, y: 635 }).ok).toBe(false);
    // A kind without a known body: null (the scene keeps the art box).
    expect(bodyShapeFor(springs, 'domino', { x: 0, y: 0 })).toBeNull();
  });

  it('[AC-36] L1-L13 free shape (magnet on, one free socket per tray copy): a near drop snaps to the hint slot, a far legal drop stays where it was dropped and maps to the slot', () => {
    const b = board(
      [typed('S1', 'ramp', 640, 380, ['ramp']), typed('S2', 'ramp', 1000, 300, ['ramp']), free('ramp-a', ['ramp']), free('ramp-b', ['ramp'])],
      [
        { part: { kind: 'ramp', id: 'ramp-S1', params: { x: 640, y: 380 }, socket: 'S1' } },
        { part: { kind: 'ramp', id: 'ramp-S2', params: { x: 1000, y: 300 }, socket: 'S2' } },
      ],
    );
    const ramp = { kind: 'ramp', shape: bodyShapeFor(b, 'ramp', { x: 0, y: 0 })! };
    expect(resolveFreeDropForDef(b, ramp, { x: 660, y: 390 }, none, [], [], MAGNET)).toEqual({ accepted: true, socketId: 'S1', x: 640, y: 380 });
    const far = resolveFreeDropForDef(b, ramp, { x: 400, y: 450 }, none, [], [], MAGNET);
    expect(far).toEqual({ accepted: true, socketId: 'ramp-a', x: 400, y: 450 });
    // The far part is built (it maps to the nearest empty slot, S1) at the dropped pose: the world sees it where the child left it.
    expect(canonicalFreePlacement(b, { 'ramp-a': { part: 'ramp', at: { x: 400, y: 450 } } })).toEqual({ S1: { part: 'ramp', at: { x: 400, y: 450 } } });
  });

  it('[AC-38] free-mode sleeper: pinned far left when clear; on a machine part there (the L27-L29 pulley post) it moves to the nearest clear spot, the keep-out follows', () => {
    const base = Object.values(LEVELS).find((d) => d.decor && (d.decor as { scene?: { sleeper?: unknown } }).scene?.sleeper)!;
    const scene = (base.decor as { scene: Record<string, unknown> }).scene;
    const freeCopy = (build: Build): LevelDef =>
      ({ ...base, build, placement: { ...base.placement, mode: 'free' }, decor: { ...base.decor, scene: { ...scene, sleeper: { who: 'moustache', x: 150, y: 554, scale: 1 } } } }) as LevelDef;
    const clear = freeCopy(base.build.filter((e) => 'fixture' in e && e.fixture.kind === 'floor'));
    const half = (sleeperBox(clear).x1 - sleeperBox(clear).x0) / 2;
    expect(sleeperPose(clear).x).toBeCloseTo(Math.max(150, half), 6); // the config x, kept on the board
    const post: Fixture = { kind: 'box', x0: 155, y0: 360, x1: 175, y1: 700, material: 'staticWood' };
    const blocked = freeCopy([...clear.build, { fixture: post }]);
    const box = sleeperBox(blocked);
    expect(box.x0 >= post.x1 || box.x1 <= post.x0, `sleeper ${JSON.stringify(box)} vs the post`).toBe(true);
    // No spot at or left of SLEEPER_FREE_MAX_X is clear for a moustache this wide, so it stands right of the post (x about 310 on L27).
    expect(sleeperPose(blocked).x).toBeGreaterThan(SLEEPER_FREE_MAX_X);
    expect(box.x0).toBeCloseTo(post.x1 + 4, 6);
    const [keep] = sleeperKeepOuts(blocked);
    expect(keep.at).toEqual({ x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 });
    // The pot (an unsocketed basket) is not a reason to move: L1 / L2 keep their sleeper behind it.
    expect(machineBoxes(blocked, { baskets: false }).length).toBeLessThanOrEqual(machineBoxes(blocked).length);
  });

  it('[AC-37] solutionPose: the first solution naming the socket gives the guide its at / angle / flip; none written = null at (decor fallback)', () => {
    const def = {
      tray: [{ part: 'ramp', count: 1, variants: ['down-right', 'down-left'] }, { part: 'plank', count: 1 }],
      solutions: [
        { A: { part: 'ramp', variant: 'down-left', at: { x: 160, y: 275 } }, P1: { part: 'plank', at: { x: 345, y: 390 }, angle: 15 } },
        { P2: { part: 'plank' } },
      ],
    } as unknown as Pick<LevelDef, 'solutions' | 'tray'>;
    expect(solutionPose(def, 'A')).toEqual({ part: 'ramp', at: { x: 160, y: 275 }, angle: undefined, flipped: true });
    expect(solutionPose(def, 'P1')).toEqual({ part: 'plank', at: { x: 345, y: 390 }, angle: 15, flipped: false });
    expect(solutionPose(def, 'P2')).toEqual({ part: 'plank', at: null, angle: undefined, flipped: false });
    expect(solutionPose(def, 'nope')).toBeNull();
  });
  it('[AC-33] bug (c) guard: pointInHandle covers the handle hit square (edges included) and misses outside it or with no layout', () => {
    const layout = { x: 400, y: 300, w: 50, h: 50, art: 46 };
    expect(pointInHandle(layout, { x: 400, y: 300 })).toBe(true);
    expect(pointInHandle(layout, { x: 425, y: 275 })).toBe(true);
    expect(pointInHandle(layout, { x: 426, y: 300 })).toBe(false);
    expect(pointInHandle(layout, { x: 400, y: 326 })).toBe(false);
    expect(pointInHandle(null, { x: 400, y: 300 })).toBe(false);
  });
});


describe('own-slot snap: a part snapping to its OWN designed slot pose skips the static body legality (#259, AC-39)', () => {
  const MAG = { radiusBoard: 60, magnet: true };
  const wall: Fixture = { kind: 'box', x0: 150, y0: 150, x1: 650, y1: 450, material: 'staticWood' };
  type Pose = { angle?: number | undefined; flipped: boolean };
  const rampBoard2 = (flip: boolean, fixtures: Fixture[] = [wall]) =>
    board(
      [typed('A', 'ramp', 400, 300, ['ramp']), free('ramp-a', ['ramp'])],
      [...fixtures.map((fixture) => ({ fixture })), { part: { kind: 'ramp', id: 'ramp-A', params: { x: 400, y: 300, flip }, socket: 'A' } }] as Build,
    );
  const plankBoard = (deg: number, lean: 'R' | 'L') =>
    board(
      [typed('P1', 'plank', 400, 300, ['plank']), free('plank-a', ['plank'])],
      [{ fixture: wall }, { part: { kind: 'plankAt', id: 'plank-P1', params: { x: 400, y: 300, len: 240, deg, lean }, socket: 'P1' } }] as Build,
    );
  const dropOf = (b: ReturnType<typeof board>, kind: string, socketId: string, at: { x: number; y: number }, pose: Pose | undefined, radius = 60) =>
    resolveFreeDropForDef(
      b,
      { kind, shape: bodyShapeFor(b, kind, at, { socketId, flipped: pose?.flipped ?? false, ...(pose?.angle === undefined ? {} : { angle: pose.angle }) })!, ...(pose ? { pose } : {}) },
      at, none, [], [], { radiusBoard: radius, magnet: true },
    );
  const NEAR = { x: 420, y: 310 };
  const REFUSED = { accepted: false, reason: 'too-far' };

  it('[AC-39] entryPoseFor reads the pose of the build entry that names the slot: a ramp\'s params.flip, a plank\'s signed deg, null for an unnamed slot', () => {
    expect(entryPoseFor(rampBoard2(true), 'ramp', 'A')).toEqual({ angle: 0, flipped: true });
    expect(entryPoseFor(rampBoard2(false), 'ramp', 'A')).toEqual({ angle: 0, flipped: false });
    expect(entryPoseFor(plankBoard(15, 'R'), 'plank', 'P1')).toEqual({ angle: -15, flipped: false });
    expect(entryPoseFor(plankBoard(15, 'L'), 'plank', 'P1')).toEqual({ angle: 15, flipped: false });
    expect(entryPoseFor(rampBoard2(false), 'ramp', 'ramp-a')).toBeNull(); // a free socket has no designed pose
    expect(entryPoseFor(rampBoard2(false), 'ramp', 'nope')).toBeNull();
  });

  it('[AC-39] positive: the body whose flip matches the slot\'s build entry snaps although it overlaps a fixture; the same drop without a known pose, or on a magnet-off level, is refused', () => {
    // The entry builds a flipped ramp (L3-style flip data): the flipped drop IS the designed body.
    const flipped = rampBoard2(true);
    expect(dropOf(flipped, 'ramp', 'A', NEAR, { flipped: true })).toEqual({ accepted: true, socketId: 'A', x: 400, y: 300 });
    expect(dropOf(flipped, 'ramp', 'A', NEAR, undefined)).toEqual(REFUSED); // pose unknown: the full check, as today
    // The entry builds the unflipped ramp: the unflipped drop is the designed body.
    expect(dropOf(rampBoard2(false), 'ramp', 'A', NEAR, { flipped: false })).toEqual({ accepted: true, socketId: 'A', x: 400, y: 300 });
    // Magnet off (the parent switch, or L14-L30 data): no snap at all, the overlap is refused.
    expect(resolveFreeDropForDef(flipped, { kind: 'ramp', shape: bodyShapeFor(flipped, 'ramp', NEAR, { socketId: 'A', flipped: true })!, pose: { flipped: true } }, NEAR, none, [], [], { ...MAG, magnet: false })).toEqual(REFUSED);
    const levelOff = { ...flipped, placement: { ...flipped.placement, magnet: false } };
    expect(resolveFreeDropForDef(levelOff, { kind: 'ramp', shape: bodyShapeFor(levelOff, 'ramp', NEAR, { socketId: 'A', flipped: true })!, pose: { flipped: true } }, NEAR, none, [], [], MAG)).toEqual(REFUSED);
  });

  it('[AC-39] negative: a flip that does not match the build entry and overlaps a fixture is refused, in both directions', () => {
    expect(dropOf(rampBoard2(true), 'ramp', 'A', NEAR, { flipped: false })).toEqual(REFUSED);
    expect(dropOf(rampBoard2(false), 'ramp', 'A', NEAR, { flipped: true })).toEqual(REFUSED);
  });

  it('[AC-39] the flip is the one the level\'s solution puts at the slot (L7 ramp B: a down-left ramp although its entry has no params.flip); a slot no solution names keeps the entry\'s own', () => {
    const solved = (variant: string) =>
      ({ ...rampBoard2(false), solutions: [{ A: { part: 'ramp', variant } }], tray: [{ part: 'ramp', count: 1, variants: ['down-right', 'down-left'], flip: 'none' }] }) as unknown as ReturnType<typeof board>;
    expect(entryPoseFor(solved('down-left'), 'ramp', 'A')).toEqual({ angle: 0, flipped: true });
    expect(entryPoseFor(solved('down-right'), 'ramp', 'A')).toEqual({ angle: 0, flipped: false });
    expect(dropOf(solved('down-left'), 'ramp', 'A', NEAR, { flipped: true })).toEqual({ accepted: true, socketId: 'A', x: 400, y: 300 }); // flipped solution
    expect(dropOf(solved('down-left'), 'ramp', 'A', NEAR, { flipped: false })).toEqual(REFUSED); // the other flip overlaps and is not the designed body
    expect(dropOf(solved('down-right'), 'ramp', 'A', NEAR, { flipped: true })).toEqual(REFUSED);
    // A solution naming the slot without a variant says nothing about the flip: the entry's params.flip stays the designed one.
    const noVariant = { ...rampBoard2(true), solutions: [{ A: { part: 'ramp' } }], tray: [{ part: 'ramp', count: 1, variants: ['down-right', 'down-left'], flip: 'none' }] } as unknown as ReturnType<typeof board>;
    expect(entryPoseFor(noVariant, 'ramp', 'A')).toEqual({ angle: 0, flipped: true });
    expect(dropOf(noVariant, 'ramp', 'A', NEAR, { flipped: true })).toEqual({ accepted: true, socketId: 'A', x: 400, y: 300 });
    expect(dropOf(noVariant, 'ramp', 'A', NEAR, { flipped: false })).toEqual(REFUSED);
    const l7 = LEVELS[7]!;
    const fd = { ...l7, placement: { ...l7.placement, mode: 'free', sockets: [...l7.placement.sockets, free('ramp-a', ['ramp'])] } } as LevelDef;
    const slotB = fd.placement.sockets.find((s) => s.id === 'B')!;
    expect(entryPoseFor(fd, 'ramp', 'B')).toEqual({ angle: 0, flipped: true });
    const near = { x: slotB.at.x + 10, y: slotB.at.y + 6 };
    const shape = bodyShapeFor(fd, 'ramp', near, { socketId: 'B', flipped: true })!;
    expect(resolveFreeDropForDef(fd, { kind: 'ramp', shape, pose: { flipped: true } }, near, none, [], [], MAG)).toEqual({ accepted: true, socketId: 'B', x: slotB.at.x, y: slotB.at.y });
  });

  it('[AC-39] the angle must equal the entry angle within OWN_SLOT_ANGLE_TOL (0.5 deg); absent = the entry\'s own', () => {
    const b = plankBoard(15, 'R'); // the entry builds the plank at -15
    expect(OWN_SLOT_ANGLE_TOL).toBe(0.5);
    for (const angle of [undefined, -15, -15.4, -14.6]) expect(dropOf(b, 'plank', 'P1', NEAR, { flipped: false, angle }), String(angle)).toEqual({ accepted: true, socketId: 'P1', x: 400, y: 300 });
    for (const angle of [-15.6, -14, 0, 15, 90]) expect(dropOf(b, 'plank', 'P1', NEAR, { flipped: false, angle }), String(angle)).toEqual(REFUSED);
    // wrap-around: 345 deg is -15
    expect(isOwnSlotPose(b, { kind: 'plank', shape: rectShape(1, 1), pose: { flipped: false, angle: 345 } }, 'P1')).toBe(true);
  });

  it('[AC-39] negative: a far drop (outside the magnet radius) at a pose that overlaps the same fixture is still refused, designed body or not', () => {
    for (const at of [{ x: 520, y: 300 }, { x: 400, y: 380 }, { x: 280, y: 300 }]) {
      expect(dropOf(rampBoard2(false), 'ramp', 'A', at, { flipped: false })).toEqual(REFUSED);
    }
    // ...and a legal far drop stays where it was dropped (AC-36): the fixture-free spot.
    expect(dropOf(rampBoard2(false), 'ramp', 'A', { x: 900, y: 300 }, { flipped: false })).toEqual({ accepted: true, socketId: 'ramp-a', x: 900, y: 300 });
  });

  it('[AC-39] bounds are still checked at the slot: a slot the body would leave the board from does not snap (the drop falls back to the free branch)', () => {
    const b = board([typed('A', 'ramp', 30, 300, ['ramp']), free('ramp-a', ['ramp'])], [{ part: { kind: 'ramp', id: 'ramp-A', params: { x: 30, y: 300 }, socket: 'A' } }] as Build);
    expect(dropOf(b, 'ramp', 'A', { x: 121, y: 300 }, { flipped: false }, 100)).toEqual({ accepted: true, socketId: 'ramp-a', x: 121, y: 300 });
  });

  it.each([4, 5, 8, 11])('[AC-39] L%i: the designed plank snaps to its hint slot P1 (own pose) although the body overlaps a fixture there; a far drop at an overlapping pose is refused', (n) => {
    const base = LEVELS[n]!;
    const fd = { ...base, placement: { ...base.placement, mode: 'free', sockets: [...base.placement.sockets, free('plank-a', ['plank'])] } } as LevelDef;
    const slot = fd.placement.sockets.find((s) => s.id === 'P1')!;
    const pose = entryPoseFor(fd, 'plank', 'P1')!;
    expect(pose).not.toBeNull();
    const body = (at: { x: number; y: number }) => bodyShapeFor(fd, 'plank', at, { socketId: 'P1', flipped: pose.flipped, angle: pose.angle })!;
    // The slot overlaps a fixture (the reason for the skip): the full check refuses it.
    expect(checkPlacement(freeLegalityContext(fd, body(slot.at), []), slot.at)).toEqual({ ok: false, reason: 'fixture' });
    const near = { x: slot.at.x + 12, y: slot.at.y - 8 };
    const own = resolveFreeDropForDef(fd, { kind: 'plank', shape: body(near), pose: { flipped: pose.flipped } }, near, none, [], [], MAG);
    expect(own, 'own slot pose').toEqual({ accepted: true, socketId: 'P1', x: slot.at.x, y: slot.at.y });
    // Without the skip the slot is refused (it overlaps a fixture): the drop never takes P1 (it stays where it was released, or is refused).
    const noSkip = resolveFreeDropForDef(fd, { kind: 'plank', shape: body(near) }, near, none, [], [], MAG);
    expect(noSkip, 'no pose = full check').not.toMatchObject({ socketId: 'P1' });
    expect(resolveFreeDropForDef(fd, { kind: 'plank', shape: body(near), pose: { flipped: !pose.flipped } }, near, none, [], [], MAG), 'flip differs').not.toMatchObject({ socketId: 'P1' });
    // A far drop (outside the radius) that still overlaps a fixture: refused. Probed in 8 directions, at least one overlaps.
    const refused = Array.from({ length: 8 }, (_, i) => ({ x: slot.at.x + 75 * Math.cos((i * Math.PI) / 4), y: slot.at.y + 75 * Math.sin((i * Math.PI) / 4) }))
      .filter((at) => !checkPlacement(freeLegalityContext(fd, body(at), []), at).ok);
    expect(refused.length).toBeGreaterThan(0);
    for (const at of refused) expect(resolveFreeDropForDef(fd, { kind: 'plank', shape: body(at), pose: { flipped: pose.flipped } }, at, none, [], [], MAG), JSON.stringify(at)).toEqual(REFUSED);
  });
});

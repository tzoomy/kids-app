// Workshop engine P1.1: `placement.mode: 'free'` resolver adapter (docs/specs/workshop-engine.md AC-18, Grok review #2 of PR #127).
import { describe, expect, it } from 'vitest';
import type { LevelDef } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import { fixturePlaced, freeSocketsOf, resolveFreeDropForDef, type FreeBoardDef } from '../../src/games/mysteryEgg/workshop/engine/placement/free';
import { rectShape, type Placed } from '../../src/games/mysteryEgg/workshop/freePlacement/geometry';
import { BOUNDS } from '../../src/games/mysteryEgg/workshop/freePlacement/legality';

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

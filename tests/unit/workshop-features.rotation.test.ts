// Workshop features AC-11 / AC-12 / AC-13: part rotation data, stepping, legality after a rotation and the handle layout
// (docs/specs/workshop-features.md). Pure TS, no Phaser.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BOUNDS, type LegalityContext } from '../../src/games/mysteryEgg/workshop/freePlacement/legality';
import { rectShape, type Shape } from '../../src/games/mysteryEgg/workshop/freePlacement/geometry';
import {
  angleFromPointer,
  createDragAngleTracker,
  dragAngle,
  isRotatable,
  angleWhenPlaced,
  arrivalAngle,
  trayRotation,
  nearestAngle,
  nextAngle,
  rotatePolygonShape,
  rotateTo,
  rotationOf,
} from '../../src/games/mysteryEgg/workshop/freePlacement/rotation';
import { HANDLE_MIN_CSS, centredBox, handleLayout } from '../../src/games/mysteryEgg/workshop/freePlacement/rotateLayout';
import { BOARD_WIDTH } from '../../src/games/mysteryEgg/workshop/freePlacement/scale';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';

const wall = (x: number, y: number, w: number, h: number) => ({ shape: rectShape(w, h), at: { x, y } });
const ctx = (part: Shape, over: Partial<LegalityContext> = {}): LegalityContext => ({ part, fixtures: [], sensors: [], keepOuts: [], others: [], bounds: BOUNDS, ...over });
const ANGLES = [0, 15, 30, 45] as const;

describe('rotation data and stepping', () => {
  it('[AC-11] fewer than 2 angles (or a malformed list) is fixed; 2 or more is rotatable; flip is rotatable', () => {
    expect(rotationOf(undefined)).toEqual({ mode: 'fixed' });
    expect(rotationOf([])).toEqual({ mode: 'fixed' });
    expect(rotationOf([0])).toEqual({ mode: 'fixed' });
    expect(rotationOf([0, Number.NaN])).toEqual({ mode: 'fixed' });
    expect(rotationOf([0, 15])).toEqual({ mode: 'angles', snapAngles: [0, 15] });
    expect(isRotatable(rotationOf([0]))).toBe(false);
    expect(isRotatable(rotationOf([0, 90]))).toBe(true);
    expect(isRotatable({ mode: 'flip' })).toBe(true);
    expect(isRotatable({ mode: 'fixed' })).toBe(false);
  });

  it('[AC-11] nextAngle steps forward, wraps at the end, steps back, and snaps an off-list angle to the nearest entry first', () => {
    expect(nextAngle(ANGLES, 0)).toBe(15);
    expect(nextAngle(ANGLES, 30)).toBe(45);
    expect(nextAngle(ANGLES, 45)).toBe(0); // wrap
    expect(nextAngle(ANGLES, 0, -1)).toBe(45); // wrap backwards
    expect(nextAngle(ANGLES, 30, -1)).toBe(15);
    expect(nextAngle(ANGLES, 14)).toBe(30); // 14 is nearest to 15, then the next entry
    expect(nextAngle(ANGLES, 359)).toBe(15); // 359 is nearest to 0
    expect(nextAngle([0], 0)).toBe(0); // a fixed part never moves
    expect(nextAngle([], 7)).toBe(7);
  });

  it('[AC-11] nearestAngle uses the circular distance (350 is closer to 0 than to 300)', () => {
    expect(nearestAngle([0, 300], 350)).toBe(0);
    expect(nearestAngle([0, 90, 180, 270], 100)).toBe(90);
    expect(nearestAngle([0, 90], 46)).toBe(90);
  });

  it('[AC-11] dragging the handle around the part centre picks the nearest snap angle from where the drag began', () => {
    const c = { x: 100, y: 100 };
    expect(angleFromPointer(c, { x: 100, y: 0 })).toBeCloseTo(0, 6); // straight up = 0
    expect(angleFromPointer(c, { x: 200, y: 100 })).toBeCloseTo(90, 6); // right = 90 clockwise
    const start = { x: 100, y: 0 };
    expect(dragAngle([0, 45, 90], 0, c, start, { x: 170, y: 30 })).toBe(45); // the pointer swept 45 degrees clockwise
  });

  it('[AC-11] trayRotation reads the level data: the live levels keep the old table (L1 ramp fixed, tap-flip ramps flip, everything else fixed)', () => {
    expect(trayRotation(LEVELS[1], 'ramp')).toEqual({ mode: 'fixed' });
    expect(trayRotation(LEVELS[3], 'ramp')).toEqual({ mode: 'flip' });
    expect(trayRotation(LEVELS[4], 'plank')).toEqual({ mode: 'fixed' });
    expect(trayRotation(LEVELS[4], 'scissors')).toEqual({ mode: 'fixed' });
    // Sockets levels have no arrival angle; a free level's rotatable kind arrives at its first snap angle (L14-L30, PR #237).
    for (const def of Object.values(LEVELS)) for (const t of def.tray) expect(arrivalAngle(def, t.part), `L${String(def.id)} ${t.part}`).toBe(t.rotation?.snapAngles[0]);
    // L14-L30 turn freely (engine AC-33, PR #237): the first entry is the arrival angle, one entry is enough.
    expect(trayRotation(LEVELS[14], 'spring')).toEqual({ mode: 'free', snapAngles: [12, -12] });
    expect(trayRotation(LEVELS[14], 'plank')).toEqual({ mode: 'free', snapAngles: [0] });
    expect(trayRotation(LEVELS[14], 'ramp')).toEqual({ mode: 'free', snapAngles: [0] });
  });

  it('(workshop-engine AC-31) tray rotation.snapAngles: 2+ entries rotate (over a tap flip), 1 entry is a fixed arrival angle, the first entry is the arrival', () => {
    const tray = (rotation?: { snapAngles: number[] }, flip: 'tap' | 'none' = 'none') => ({ tray: [{ part: 'plank', flip, rotation }] });
    expect(trayRotation(tray({ snapAngles: [-15, 0, 15] }), 'plank')).toEqual({ mode: 'angles', snapAngles: [-15, 0, 15] });
    expect(trayRotation(tray({ snapAngles: [-15, 0] }, 'tap'), 'plank')).toEqual({ mode: 'angles', snapAngles: [-15, 0] });
    expect(trayRotation(tray({ snapAngles: [20] }), 'plank')).toEqual({ mode: 'fixed' });
    expect(trayRotation(tray({ snapAngles: [20] }, 'tap'), 'plank')).toEqual({ mode: 'flip' });
    expect(arrivalAngle(tray({ snapAngles: [20, 0] }), 'plank')).toBe(20);
    expect(arrivalAngle(tray(), 'plank')).toBeUndefined();
    // Re-lifting and re-placing KEEPS the carried angle; only a part that carries none (first placement, Bip, back from the tray) arrives at the first entry.
    expect(angleWhenPlaced(undefined, [20, 0, -20])).toBe(20);
    expect(angleWhenPlaced(-20, [20, 0, -20])).toBe(-20);
    expect(angleWhenPlaced(0, [20, 0, -20])).toBe(0);
    // Stepping from the arrival angle walks the list in order and wraps.
    const a = [-15, 0, 15];
    expect(nextAngle(a, -15)).toBe(0);
    expect(nextAngle(a, 15)).toBe(-15);
  });
});

describe('legality after a rotation', () => {
  it('[AC-12] rotatePolygonShape turns the points clockwise about the centre and leaves a circle alone', () => {
    const turned = rotatePolygonShape(rectShape(200, 40), 90) as { kind: 'poly'; points: { x: number; y: number }[] };
    const xs = turned.points.map((p) => Math.round(p.x));
    const ys = turned.points.map((p) => Math.round(p.y));
    expect(Math.max(...xs) - Math.min(...xs)).toBe(40);
    expect(Math.max(...ys) - Math.min(...ys)).toBe(200);
    const circle: Shape = { kind: 'circle', r: 12 };
    expect(rotatePolygonShape(circle, 33)).toBe(circle);
  });

  it('[AC-12] a legal rotation commits; one that would overlap a fixture is rejected with its reason (never nudged)', () => {
    const floor = wall(600, 340, 800, 20); // top at y 330
    const c = ctx(rectShape(200, 40), { fixtures: [floor] });
    expect(rotateTo({ ctx: c, at: { x: 400, y: 300 }, angle: 0 })).toEqual({ ok: true, angle: 0 });
    // 90 degrees: the part becomes 40 wide and 200 tall around y 300 -> its bottom at y 400 is inside the floor
    expect(rotateTo({ ctx: c, at: { x: 400, y: 300 }, angle: 90 })).toEqual({ ok: false, reason: 'fixture' });
    // higher up the same rotation is fine
    expect(rotateTo({ ctx: c, at: { x: 400, y: 200 }, angle: 90 })).toEqual({ ok: true, angle: 90 });
  });

  it('[AC-12] bounds, keep-outs and other parts are checked with the rotated shape', () => {
    const base = rectShape(200, 40);
    expect(rotateTo({ ctx: ctx(base), at: { x: 400, y: 80 }, angle: 90 })).toEqual({ ok: false, reason: 'bounds' }); // 200 tall at y 80 leaves the top
    expect(rotateTo({ ctx: ctx(base, { keepOuts: [wall(400, 215, 30, 30)] }), at: { x: 400, y: 300 }, angle: 90 })).toEqual({ ok: false, reason: 'keepout' });
    expect(rotateTo({ ctx: ctx(base, { others: [wall(400, 215, 30, 30)] }), at: { x: 400, y: 300 }, angle: 0 })).toEqual({ ok: true, angle: 0 });
    expect(rotateTo({ ctx: ctx(base, { others: [wall(400, 215, 30, 30)] }), at: { x: 400, y: 300 }, angle: 90 })).toEqual({ ok: false, reason: 'part' });
  });

  it('[AC-12] a rejected rotation leaves the inputs untouched and an invalid angle is rejected', () => {
    const c = ctx(rectShape(200, 40), { fixtures: [wall(600, 340, 800, 20)] });
    const before = JSON.stringify(c);
    rotateTo({ ctx: c, at: { x: 400, y: 300 }, angle: 90 });
    expect(JSON.stringify(c)).toBe(before);
    expect(rotateTo({ ctx: c, at: { x: 400, y: 200 }, angle: Number.NaN })).toEqual({ ok: false, reason: 'invalid' });
  });

  it('[AC-12] a standing part re-lands with the rotated footprint: new y on the surface, or no-surface / overhang', () => {
    const standing = rectShape(20, 110);
    const surfaces = [{ x1: 300, x2: 700, y: 560 }];
    const c = ctx(standing, { fixtures: [wall(500, 572, 400, 24)] }); // the table the surface stands for
    const lying = rotateTo({ ctx: c, at: { x: 500, y: 505 }, angle: 90, surfaces });
    expect(lying).toMatchObject({ ok: true, angle: 90 });
    expect((lying as { y: number }).y).toBeCloseTo(550, 6); // 20 thick lying part: bottom at 560
    const narrow = ctx(standing, { fixtures: [wall(500, 572, 60, 24)] });
    expect(rotateTo({ ctx: narrow, at: { x: 500, y: 505 }, angle: 90, surfaces: [{ x1: 470, x2: 530, y: 560 }] })).toEqual({ ok: false, reason: 'overhang' });
    expect(rotateTo({ ctx: c, at: { x: 500, y: 100 }, angle: 90, surfaces })).toEqual({ ok: false, reason: 'no-surface' });
  });
});

describe('the rotate handle layout', () => {
  const box = { minX: 300, maxX: 500, minY: 300, maxY: 340 };
  const angles = rotationOf([0, 15, 30]);
  // CSS px per board px at the supported viewports: 1280x800, 1180x820 (fit by width), 820x1180, 800x1280 (portrait, fit by width).
  const SCALES: Array<[string, number]> = [['1280x800', 1], ['1180x820', 1180 / 1280], ['820x1180', 820 / 1280], ['800x1280', 800 / 1280]];

  it('[AC-13] the hit side is at least 48 CSS px on both axes at every supported viewport, from the live scale', () => {
    for (const [name, s] of SCALES) {
      const h = handleLayout({ rotation: angles, placed: true, box, cssPerBoard: s });
      expect(h, name).not.toBeNull();
      expect(h!.w * s, name).toBeGreaterThanOrEqual(HANDLE_MIN_CSS);
      expect(h!.h * s, name).toBeGreaterThanOrEqual(HANDLE_MIN_CSS);
    }
    // the size is re-computed when the scale changes (a resize): a smaller scale means a bigger board-px handle
    expect(handleLayout({ rotation: angles, placed: true, box, cssPerBoard: 0.5 })!.w).toBeGreaterThan(handleLayout({ rotation: angles, placed: true, box, cssPerBoard: 1 })!.w);
  });

  it('(workshop-engine AC-31) corner left: the rotate handle of a part that also flips sits on the top-left corner (the flip handle keeps the top-right)', () => {
    const h = handleLayout({ rotation: angles, placed: true, box, cssPerBoard: 1, corner: 'left' })!;
    expect(h.x).toBeCloseTo(box.minX, 0);
    expect(h.y).toBeCloseTo(box.minY, 0);
    expect(handleLayout({ rotation: angles, placed: true, box: { ...box, minX: 2 }, cssPerBoard: 1, corner: 'left' })!.x).toBeGreaterThanOrEqual(h.w / 2);
  });

  it('[AC-13] it sits at the part\'s top-right corner and is clamped inside the board', () => {
    const h = handleLayout({ rotation: angles, placed: true, box, cssPerBoard: 1 })!;
    expect(h.x).toBeCloseTo(box.maxX, 0);
    expect(h.y).toBeCloseTo(box.minY, 0);
    const edge = handleLayout({ rotation: angles, placed: true, box: { minX: 1200, maxX: 1275, minY: 2, maxY: 40 }, cssPerBoard: 1 })!;
    expect(edge.x + edge.w / 2).toBeLessThanOrEqual(BOARD_WIDTH);
    expect(edge.x - edge.w / 2).toBeGreaterThanOrEqual(0);
    expect(edge.y - edge.h / 2).toBeGreaterThanOrEqual(0);
  });

  it('[AC-13] no handle (null) for a fixed part, a part in the tray or an unusable scale falls back to 0.8; flip shows a handle too', () => {
    expect(handleLayout({ rotation: { mode: 'fixed' }, placed: true, box, cssPerBoard: 1 })).toBeNull();
    expect(handleLayout({ rotation: angles, placed: false, box, cssPerBoard: 1 })).toBeNull();
    expect(handleLayout({ rotation: { mode: 'flip' }, placed: true, box, cssPerBoard: 1 })).not.toBeNull();
    const fb = handleLayout({ rotation: angles, placed: true, box, cssPerBoard: Number.NaN })!;
    expect(fb.w * 0.8).toBeGreaterThanOrEqual(HANDLE_MIN_CSS);
  });
});

describe('leaving the canvas during a rotate drag', () => {
  const c = { x: 100, y: 100 };
  const start = { x: 100, y: 0 }; // straight above the centre = the part's start angle
  const at = (deg: number) => ({ x: c.x + 100 * Math.sin((deg * Math.PI) / 180), y: c.y - 100 * Math.cos((deg * Math.PI) / 180) });
  const angles = [0, 30, 60, 90];

  it('[AC-14] the tracker remembers the last snap angle that was legal, ignoring illegal ones reached after it', () => {
    const illegal = new Set([90]);
    const t = createDragAngleTracker({ angles, startAngle: 0, center: c, startPointer: start, isLegal: (a) => !illegal.has(a) });
    expect(t.lastLegal()).toBe(0); // nothing reached yet: the start angle
    expect(t.move(at(31))).toBe(30);
    expect(t.lastLegal()).toBe(30);
    expect(t.move(at(62))).toBe(60);
    expect(t.lastLegal()).toBe(60);
    expect(t.move(at(88))).toBe(90); // the preview follows the pointer...
    expect(t.lastLegal()).toBe(60); // ...but the last LEGAL angle stays at 60
  });

  it('[AC-14] with no legal angle reached the start angle is committed; an illegal first stop never counts', () => {
    const t = createDragAngleTracker({ angles, startAngle: 30, center: c, startPointer: start, isLegal: (a) => a === 30 });
    t.move(at(0 + 95)); // sweep to ~95 degrees from the start angle 30 -> nearest entry 90 (illegal)
    expect(t.lastLegal()).toBe(30);
  });

  it('[AC-14] reaching the start angle again counts as legal (the part is where it began)', () => {
    const t = createDragAngleTracker({ angles, startAngle: 0, center: c, startPointer: start, isLegal: (a) => a === 0 });
    t.move(at(60));
    t.move(at(2));
    expect(t.lastLegal()).toBe(0);
  });
});

describe('the part box around a socket', () => {
  it('[AC-13] centredBox is the art-size box centred on the socket, whatever the hit area (a 48 CSS px hit grown past a short sprite must not move the handle)', () => {
    expect(centredBox({ x: 200, y: 440 }, 240, 140)).toEqual({ minX: 80, maxX: 320, minY: 370, maxY: 510 });
    expect(centredBox({ x: 200, y: 440 }, 240, 60)).toEqual({ minX: 80, maxX: 320, minY: 410, maxY: 470 });
    // a different sprite size moves the handle's corner with it
    const h = handleLayout({ rotation: { mode: 'flip' }, placed: true, box: centredBox({ x: 250, y: 360 }, 300, 120), cssPerBoard: 1 })!;
    expect(h.x).toBeCloseTo(400, 0);
    expect(h.y).toBeCloseTo(300, 0);
  });
});

describe('a 1-entry snapAngles is a fixed arrival angle in the scene (Neon review)', () => {
  const source = readFileSync('src/games/mysteryEgg/workshop/WorkshopScene.ts', 'utf8');
  const body = (name: string): string => {
    const m = new RegExp(`\\n\\s*(?:(?:private|protected|public)\\s+)?${name}\\([^)]*\\)(?::\\s*[\\w<>|\\[\\] .]+)?\\s*\\{`).exec(source);
    if (!m) return '';
    const open = source.indexOf('{', m.index);
    let depth = 0;
    for (let i = open; i < source.length; i++) {
      if (source[i] === '{') depth++;
      else if (source[i] === '}' && --depth === 0) return source.slice(open, i + 1);
    }
    return '';
  };

  it('(workshop-engine AC-31) place() and the free drop check read the declared snap angles (1 entry included); only 2+ entries make the part the rotate handle\'s', () => {
    const place = body('place');
    expect(place).toMatch(/const snaps = this\.arrivalSnapAngles\(part\);\s*if \(snaps\) this\.partAngle\.set\(part\.def\.id, angleWhenPlaced\(/);
    expect(place).toMatch(/if \(this\.rotationAngles\(part\)\) this\.rotateOwnerId = part\.def\.id;/);
    expect(body('resolveDrop')).toMatch(/const snaps = this\.arrivalSnapAngles\(part\);/);
    const arrival = body('arrivalSnapAngles');
    expect(arrival).toMatch(/rotation\?\.snapAngles/);
    expect(arrival).toMatch(/snapAngles\.length > 0/);
  });

  it('(workshop-engine AC-31) arrivalAngle returns the single entry of a 1-entry list', () => {
    expect(arrivalAngle({ tray: [{ part: 'plank', rotation: { snapAngles: [20] } }] }, 'plank')).toBe(20);
    expect(angleWhenPlaced(undefined, [20])).toBe(20);
  });
});

// Workshop free placement engine (docs/specs/workshop-free-placement.md): pure TS, no Phaser.
import { describe, expect, it } from 'vitest';
import { BOUNDS, checkPlacement, type LegalityContext } from '../../src/games/mysteryEgg/workshop/freePlacement/legality';
import { overlapDepth, rectShape, type Shape } from '../../src/games/mysteryEgg/workshop/freePlacement/geometry';
import { cssToBoard, DEFAULT_CSS_PER_BOARD, displayScale, magnetRadiusBoard } from '../../src/games/mysteryEgg/workshop/freePlacement/scale';
import { resolveFreeDrop } from '../../src/games/mysteryEgg/workshop/freePlacement/magnet';
import { GRAB_FLOOR_CSS, grabPadSize, padsFor, pickPart, type GrabPart } from '../../src/games/mysteryEgg/workshop/freePlacement/grabPad';
import { landOnSurface } from '../../src/games/mysteryEgg/workshop/freePlacement/land';
import { floatingShadow } from '../../src/games/mysteryEgg/workshop/freePlacement/shadow';
import type { SlotDef } from '../../src/games/mysteryEgg/snap';

const box = (w: number, h: number): Shape => rectShape(w, h);
const ctx = (over: Partial<LegalityContext> = {}): LegalityContext => ({
  part: box(100, 40),
  fixtures: [],
  sensors: [],
  keepOuts: [],
  others: [],
  bounds: BOUNDS,
  ...over,
});
const wall = (x: number, y: number, w: number, h: number): { shape: Shape; at: { x: number; y: number } } => ({ shape: box(w, h), at: { x, y } });

describe('geometry: overlap depth', () => {
  it('[AC-04] two rects: depth is the smallest push-out distance, 0 when apart or touching', () => {
    const a = { shape: box(100, 40), at: { x: 0, y: 0 } };
    expect(overlapDepth(a, wall(100, 0, 100, 40))).toBe(0); // touching
    expect(overlapDepth(a, wall(150, 0, 100, 40))).toBe(0); // apart
    expect(overlapDepth(a, wall(90, 0, 100, 40))).toBeCloseTo(10, 6);
    expect(overlapDepth(a, wall(0, 35, 100, 40))).toBeCloseTo(5, 6);
  });

  it('[AC-04] a rotated rect and a circle', () => {
    const tilted = { shape: { kind: 'poly', points: [{ x: -50, y: -10 }, { x: 50, y: -10 }, { x: 50, y: 10 }, { x: -50, y: 10 }] } as Shape, at: { x: 0, y: 0 } };
    const circle = { shape: { kind: 'circle', r: 20 } as Shape, at: { x: 0, y: -25 } };
    expect(overlapDepth(tilted, circle)).toBeCloseTo(5, 6);
    expect(overlapDepth(tilted, { shape: circle.shape, at: { x: 0, y: -40 } })).toBe(0);
    expect(overlapDepth({ shape: { kind: 'circle', r: 10 }, at: { x: 0, y: 0 } }, { shape: { kind: 'circle', r: 10 }, at: { x: 15, y: 0 } })).toBeCloseTo(5, 6);
  });
});

describe('legality: checkPlacement', () => {
  it('[AC-04] a clear spot is legal', () => {
    expect(checkPlacement(ctx(), { x: 600, y: 400 })).toEqual({ ok: true });
  });

  it('[AC-04] resting contact (up to 2.5 px deep) is legal, deeper is a fixture overlap', () => {
    const table = wall(600, 440, 300, 24); // top edge at y 428
    const c = ctx({ fixtures: [table] });
    expect(checkPlacement(c, { x: 600, y: 428 - 20 + 2.4 })).toEqual({ ok: true });
    expect(checkPlacement(c, { x: 600, y: 428 - 20 + 2.6 })).toEqual({ ok: false, reason: 'fixture' });
  });

  it('[AC-04] the bell is a keep-out circle of radius 44 + 8', () => {
    const c = ctx({ sensors: [{ x: 800, y: 490, r: 44 }] });
    expect(checkPlacement(c, { x: 800, y: 490 })).toEqual({ ok: false, reason: 'bell' });
    // part is 100 x 40; its left edge 50 px from the centre: a part whose edge is 51 px from the bell centre is clear of 52? no: 52 - 51 = 1 px deep, legal
    expect(checkPlacement(c, { x: 800 - 50 - 51, y: 490 })).toEqual({ ok: true });
    expect(checkPlacement(c, { x: 800 - 50 - 40, y: 490 })).toEqual({ ok: false, reason: 'bell' });
  });

  it('[AC-04] keep-outs and other parts reject with their own reasons', () => {
    expect(checkPlacement(ctx({ keepOuts: [box(200, 200)].map((shape) => ({ shape, at: { x: 600, y: 400 } })) }), { x: 620, y: 400 })).toEqual({ ok: false, reason: 'keepout' });
    expect(checkPlacement(ctx({ others: [{ shape: box(100, 40), at: { x: 640, y: 400 } }] }), { x: 600, y: 400 })).toEqual({ ok: false, reason: 'part' });
  });

  it('[AC-04] out of bounds: the part box must lie inside x 20-1260, y 50-700', () => {
    expect(BOUNDS).toEqual({ minX: 20, maxX: 1260, minY: 50, maxY: 700 });
    expect(checkPlacement(ctx(), { x: 70, y: 400 })).toEqual({ ok: true }); // left edge exactly 20
    expect(checkPlacement(ctx(), { x: 69, y: 400 })).toEqual({ ok: false, reason: 'bounds' });
    expect(checkPlacement(ctx(), { x: 1210, y: 400 })).toEqual({ ok: true });
    expect(checkPlacement(ctx(), { x: 1211, y: 400 })).toEqual({ ok: false, reason: 'bounds' });
    expect(checkPlacement(ctx(), { x: 600, y: 69 })).toEqual({ ok: false, reason: 'bounds' });
    expect(checkPlacement(ctx(), { x: 600, y: 681 })).toEqual({ ok: false, reason: 'bounds' });
    expect(checkPlacement(ctx(), { x: 600, y: 722 })).toEqual({ ok: false, reason: 'bounds' }); // the tray
  });

  it('[AC-04] bounds are checked first, so the reason for an off-board drop is stable', () => {
    expect(checkPlacement(ctx({ fixtures: [wall(60, 400, 100, 100)] }), { x: 60, y: 400 })).toEqual({ ok: false, reason: 'bounds' });
  });
});

describe('scale: CSS px to board px', () => {
  it('[AC-02] board px = css px / css-per-board; the fallback is 0.8', () => {
    expect(DEFAULT_CSS_PER_BOARD).toBe(0.8);
    expect(cssToBoard(48, 0.8)).toBeCloseTo(60, 9);
    expect(cssToBoard(48, 1)).toBe(48);
    expect(cssToBoard(48, 0)).toBeCloseTo(60, 9); // unusable scale -> fallback
    expect(cssToBoard(48, Number.NaN)).toBeCloseTo(60, 9);
  });

  it('[AC-02] displayScale = canvas display width over 1280 (times the zoom), fallback 0.8', () => {
    expect(displayScale(1024)).toBeCloseTo(0.8, 9);
    expect(displayScale(1280)).toBe(1);
    expect(displayScale(640, 2)).toBe(1);
    expect(displayScale(undefined)).toBe(0.8);
    expect(displayScale(0)).toBe(0.8);
  });

  it('[AC-02] the magnet radius is 48 CSS px in board px, clamped to 40-110', () => {
    expect(magnetRadiusBoard(0.8)).toBeCloseTo(60, 9);
    expect(magnetRadiusBoard(1)).toBe(48);
    expect(magnetRadiusBoard(2)).toBe(40); // a huge display: 24 board px, clamped up
    expect(magnetRadiusBoard(0.3)).toBe(110); // a tiny display: 160 board px, clamped down
  });
});

describe('magnet: resolveFreeDrop', () => {
  const slot: SlotDef = { id: 's1', x: 450, y: 440, accepts: ['ramp'] };
  const slot2: SlotDef = { id: 's2', x: 650, y: 440, accepts: ['ramp'] };
  const part = box(100, 40);
  const base = (over: Partial<LegalityContext> = {}): LegalityContext => ctx({ part, ...over });

  it('[AC-01] a legal drop outside every radius stays where it was dropped', () => {
    expect(resolveFreeDrop('ramp', { x: 300, y: 300 }, [slot], new Set(), 60, base())).toEqual({ kind: 'free', x: 300, y: 300 });
  });

  it('[AC-02] within the radius the part snaps to the slot centre', () => {
    expect(resolveFreeDrop('ramp', { x: 490, y: 460 }, [slot], new Set(), 60, base())).toEqual({ kind: 'snap', slotId: 's1', x: 450, y: 440 });
    expect(resolveFreeDrop('ramp', { x: 450 + 61, y: 440 }, [slot], new Set(), 60, base())).toMatchObject({ kind: 'free' });
  });

  it('[AC-02] between two slots the nearest wins (Voronoi), even when both are in range', () => {
    expect(resolveFreeDrop('ramp', { x: 540, y: 440 }, [slot, slot2], new Set(), 120, base())).toMatchObject({ kind: 'snap', slotId: 's1' });
    expect(resolveFreeDrop('ramp', { x: 560, y: 440 }, [slot, slot2], new Set(), 120, base())).toMatchObject({ kind: 'snap', slotId: 's2' });
  });

  it('[AC-02] a nearest slot that does not accept the part, or is occupied, does not attract', () => {
    const decoy: SlotDef = { id: 'dom', x: 460, y: 440, accepts: ['ball'] };
    expect(resolveFreeDrop('ramp', { x: 465, y: 440 }, [slot, decoy], new Set(), 60, base())).toMatchObject({ kind: 'free' });
    expect(resolveFreeDrop('ramp', { x: 455, y: 440 }, [slot], new Set(['s1']), 60, base({ others: [] }))).toMatchObject({ kind: 'free' });
  });

  it('[AC-02] a snap target must itself be legal; otherwise the drop is treated as a free drop', () => {
    const blocked = base({ fixtures: [wall(450, 440, 60, 60)] });
    expect(resolveFreeDrop('ramp', { x: 480, y: 440 }, [slot], new Set(), 60, blocked)).toEqual({ kind: 'return', reason: 'fixture' });
    // dropped legally beside the blocked slot: stays
    expect(resolveFreeDrop('ramp', { x: 600, y: 440 }, [slot], new Set(), 60, blocked)).toEqual({ kind: 'free', x: 600, y: 440 });
  });

  it('[AC-04] an illegal drop outside the magnet returns with the reason and is never nudged', () => {
    const table = base({ fixtures: [wall(750, 552, 300, 24)] });
    expect(resolveFreeDrop('ramp', { x: 750, y: 540 }, [slot], new Set(), 60, table)).toEqual({ kind: 'return', reason: 'fixture' });
    expect(resolveFreeDrop('ramp', { x: 5, y: 5 }, [slot], new Set(), 60, base())).toEqual({ kind: 'return', reason: 'bounds' });
    expect(resolveFreeDrop('ramp', { x: 600, y: 760 }, [slot], new Set(), 60, base())).toEqual({ kind: 'return', reason: 'bounds' });
  });

  it('[AC-04] the magnet may move an illegal drop to the nearest legal slot', () => {
    // dropped overlapping the table, but the slot is within the radius and legal
    const c = base({ fixtures: [wall(450, 480, 200, 20)] });
    expect(checkPlacement(c, { x: 450, y: 440 })).toEqual({ ok: true });
    expect(resolveFreeDrop('ramp', { x: 450, y: 460 }, [slot], new Set(), 60, c)).toEqual({ kind: 'snap', slotId: 's1', x: 450, y: 440 });
  });

  it('[AC-04] a part dropped on another part is rejected', () => {
    const c = base({ others: [{ shape: box(100, 40), at: { x: 300, y: 300 } }] });
    expect(resolveFreeDrop('ramp', { x: 320, y: 310 }, [slot], new Set(), 60, c)).toEqual({ kind: 'return', reason: 'part' });
  });
});

describe('grab pads', () => {
  it('[AC-05] every pad is at least 48 CSS px on both axes, whatever the part box or display scale', () => {
    expect(GRAB_FLOOR_CSS).toBe(48);
    for (const cssPerBoard of [0.5, 0.8, 1, 1.5]) {
      for (const b of [{ w: 16, h: 88 }, { w: 144, h: 16 }, { w: 48, h: 32 }, { w: 240, h: 140 }]) {
        const pad = grabPadSize(b, cssPerBoard);
        expect(pad.w * cssPerBoard, JSON.stringify([b, cssPerBoard])).toBeGreaterThanOrEqual(48 - 1e-9);
        expect(pad.h * cssPerBoard, JSON.stringify([b, cssPerBoard])).toBeGreaterThanOrEqual(48 - 1e-9);
        expect(pad.w).toBeGreaterThanOrEqual(b.w);
        expect(pad.h).toBeGreaterThanOrEqual(b.h);
      }
    }
  });

  it('[AC-05] a small part gets the 96 CSS px square; a big part gets its box plus the slop on each side', () => {
    expect(grabPadSize({ w: 16, h: 88 }, 1)).toEqual({ w: 96, h: 88 + 48 });
    expect(grabPadSize({ w: 240, h: 140 }, 0.8)).toEqual({ w: 240 + 2 * (24 / 0.8), h: 140 + 2 * (24 / 0.8) });
  });

  it('[AC-05] the nearest centre of the pads that contain the point wins; outside every pad nothing is picked', () => {
    const parts: GrabPart[] = [
      { id: 'a', x: 100, y: 100, w: 60, h: 60 },
      { id: 'b', x: 190, y: 100, w: 60, h: 60 },
    ];
    const pads = padsFor(parts, 1);
    expect(pickPart({ x: 100, y: 100 }, pads)?.id).toBe('a');
    expect(pickPart({ x: 190, y: 100 }, pads)?.id).toBe('b');
    // the overlap zone: a's pad spans x 46..154, b's spans x 136..244 (60 px boxes: 108 px pads at 1 css px per board px)
    expect(pickPart({ x: 140, y: 100 }, pads)?.id).toBe('a');
    expect(pickPart({ x: 150, y: 100 }, pads)?.id).toBe('b');
    expect(pickPart({ x: 600, y: 600 }, pads)).toBeNull();
  });

  it('[AC-05] a point 20 CSS px outside a part box is still inside its pad', () => {
    const [pad] = padsFor([{ id: 'ramp', x: 540, y: 722, w: 228, h: 133 }], 1);
    expect(pickPart({ x: 540 + 114 + 20, y: 722 }, [pad])?.id).toBe('ramp');
    expect(pickPart({ x: 540, y: 722 - 66 - 20 }, [pad])?.id).toBe('ramp');
  });
});

describe('settle at place: landOnSurface', () => {
  const standing = box(16, 88); // a domino: bottom at +44
  const table = { x1: 596, x2: 900, y: 540 };

  it('[AC-11] drops to the surface below and rests on it', () => {
    expect(landOnSurface({ part: standing, x: 620, y: 480, surfaces: [table], context: ctx({ part: standing }) })).toEqual({ ok: true, x: 620, y: 540 - 44 });
  });

  it('[AC-11] with several surfaces the first one below the part wins', () => {
    const high = { x1: 500, x2: 700, y: 500 };
    const r = landOnSurface({ part: standing, x: 620, y: 440, surfaces: [table, high], context: ctx({ part: standing }) });
    expect(r).toEqual({ ok: true, x: 620, y: 500 - 44 });
  });

  it('[AC-11] no surface under x, or one more than 120 px below, is rejected', () => {
    expect(landOnSurface({ part: standing, x: 300, y: 480, surfaces: [table], context: ctx({ part: standing }) })).toEqual({ ok: false, reason: 'no-surface' });
    expect(landOnSurface({ part: standing, x: 620, y: 300, surfaces: [table], context: ctx({ part: standing }) })).toEqual({ ok: false, reason: 'no-surface' }); // bottom 344, surface 540
    expect(landOnSurface({ part: standing, x: 620, y: 540 - 44 - 119, surfaces: [table], context: ctx({ part: standing }) }).ok).toBe(true);
  });

  it('[AC-11] a landing spot that is illegal (bell, another part, bounds) is rejected', () => {
    const bell = ctx({ part: standing, sensors: [{ x: 620, y: 520, r: 44 }] });
    expect(landOnSurface({ part: standing, x: 620, y: 480, surfaces: [table], context: bell })).toEqual({ ok: false, reason: 'illegal', detail: 'bell' });
    const other = ctx({ part: standing, others: [{ shape: standing, at: { x: 630, y: 496 } }] });
    expect(landOnSurface({ part: standing, x: 620, y: 480, surfaces: [table], context: other })).toEqual({ ok: false, reason: 'illegal', detail: 'part' });
    expect(landOnSurface({ part: standing, x: 5, y: 480, surfaces: [{ x1: -20, x2: 100, y: 540 }], context: ctx({ part: standing }) })).toEqual({ ok: false, reason: 'illegal', detail: 'bounds' });
  });

  it('[AC-11] a surface above the part (behind it) is not a landing', () => {
    expect(landOnSurface({ part: standing, x: 620, y: 600, surfaces: [table], context: ctx({ part: standing }) })).toEqual({ ok: false, reason: 'no-surface' });
  });
});

describe('floating shadow placeholder', () => {
  it('[AC-12] the ramp shadow is the placeholder of `shadow-ramp-float`: a flat ellipse of display size 200 x 40, centred under the part', () => {
    const part = { x: 440, y: 440, w: 240, h: 140 };
    const s = floatingShadow(part);
    expect(s.id).toBe('shadow-ramp-float');
    expect(s.w).toBe(200);
    expect(s.h).toBe(40);
    expect(s.cx).toBe(440);
    expect(s.rx).toBe(100);
    expect(s.ry).toBe(20);
    expect(s.cy).toBeGreaterThan(440 + 70); // below the part's bottom edge
    expect(s.rx).toBeLessThan(part.w / 2);
    expect(s.alpha).toBeGreaterThan(0);
    expect(s.alpha).toBeLessThan(0.5);
  });

  it('[AC-12] scales with the part: a plank-like box gets a shorter ellipse than a ramp, with the same 1 : 0.2 shape', () => {
    const plank = floatingShadow({ x: 0, y: 0, w: 100, h: 20 });
    const ramp = floatingShadow({ x: 0, y: 0, w: 240, h: 140 });
    expect(plank.rx).toBeLessThan(ramp.rx);
    expect(plank.ry / plank.rx).toBeCloseTo(ramp.ry / ramp.rx, 9);
  });
});

describe('engine hardening (PR #123 review)', () => {
  it('[AC-04] a NaN or infinite coordinate is never legal', () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(checkPlacement(ctx(), { x: bad, y: 400 }), String(bad)).toEqual({ ok: false, reason: 'invalid' });
      expect(checkPlacement(ctx(), { x: 600, y: bad }), String(bad)).toEqual({ ok: false, reason: 'invalid' });
    }
  });

  it('[AC-04] an empty or degenerate part polygon is never legal; overlapDepth never reads invalid input as clear', () => {
    const empty: Shape = { kind: 'poly', points: [] };
    expect(checkPlacement(ctx({ part: empty }), { x: 600, y: 400 })).toEqual({ ok: false, reason: 'invalid' });
    expect(checkPlacement(ctx({ part: { kind: 'poly', points: [{ x: 0, y: 0 }, { x: 5, y: 5 }] } }), { x: 600, y: 400 })).toEqual({ ok: false, reason: 'invalid' });
    expect(checkPlacement(ctx({ part: { kind: 'circle', r: Number.NaN } }), { x: 600, y: 400 })).toEqual({ ok: false, reason: 'invalid' });
    expect(overlapDepth({ shape: empty, at: { x: 0, y: 0 } }, wall(0, 0, 10, 10))).toBe(Number.POSITIVE_INFINITY);
    expect(overlapDepth(wall(0, 0, 10, 10), { shape: box(10, 10), at: { x: Number.NaN, y: 0 } })).toBe(Number.POSITIVE_INFINITY);
    expect(checkPlacement(ctx({ fixtures: [{ shape: empty, at: { x: 600, y: 400 } }] }), { x: 600, y: 400 })).toEqual({ ok: false, reason: 'invalid' });
  });

  it('[AC-04] a part cannot straddle a fixture thinner than 2.5 px: the tolerance is at most half the fixture thickness', () => {
    const thin = wall(600, 400, 300, 2); // 2 px thick
    const c = ctx({ fixtures: [thin] });
    // The part (100 x 40) spans y 380-420 and covers the bar's whole thickness: a depth of 2 px, below 2.5, but a straddle.
    expect(checkPlacement(c, { x: 600, y: 400 })).toEqual({ ok: false, reason: 'fixture' });
    // Resting on it (up to half its thickness, 1 px, deep) is still legal.
    expect(checkPlacement(c, { x: 600, y: 400 - 1 - 20 + 0.9 })).toEqual({ ok: true });
    expect(checkPlacement(c, { x: 600, y: 400 - 1 - 20 + 1.2 })).toEqual({ ok: false, reason: 'fixture' });
    // A normal fixture keeps the 2.5 px tolerance.
    expect(checkPlacement(ctx({ fixtures: [wall(600, 440, 300, 24)] }), { x: 600, y: 428 - 20 + 2.4 })).toEqual({ ok: true });
  });

  it('[AC-11] landOnSurface tests the part\'s FULL width: it lands on the highest surface under the whole footprint, and rejects an overhang', () => {
    const domino = box(16, 88);
    const table = { x1: 596, x2: 900, y: 540 };
    const c = ctx({ part: domino });
    // Fully on the table, close to its left end (footprint 598..614): fine.
    expect(landOnSurface({ part: domino, x: 606, y: 480, surfaces: [table], context: c })).toEqual({ ok: true, x: 606, y: 540 - 44 });
    // Centre on the table but half the footprint past its left edge: rejected, not floating.
    expect(landOnSurface({ part: domino, x: 598, y: 480, surfaces: [table], context: c })).toEqual({ ok: false, reason: 'overhang' });
    expect(landOnSurface({ part: domino, x: 898, y: 480, surfaces: [table], context: c })).toEqual({ ok: false, reason: 'overhang' });
    // A tolerance of 2 px of overhang is allowed.
    expect(landOnSurface({ part: domino, x: 604, y: 480, surfaces: [table], context: c }).ok).toBe(true); // footprint starts at 596
    expect(landOnSurface({ part: domino, x: 603, y: 480, surfaces: [table], context: c }).ok).toBe(true); // 595: 1 px over
    expect(landOnSurface({ part: domino, x: 601, y: 480, surfaces: [table], context: c })).toEqual({ ok: false, reason: 'overhang' }); // 593: 3 px over
    // A higher surface under only part of the footprint is hit first: the part cannot land flat, so it is rejected.
    const step = { x1: 560, x2: 608, y: 500 };
    expect(landOnSurface({ part: domino, x: 606, y: 400, surfaces: [table, step], context: c })).toEqual({ ok: false, reason: 'overhang' });
    // ... but a higher surface that covers the whole footprint is the one landed on.
    expect(landOnSurface({ part: domino, x: 580, y: 400, surfaces: [table, step], context: c })).toEqual({ ok: true, x: 580, y: 500 - 44 });
    // No surface under the footprint at all is still 'no-surface'.
    expect(landOnSurface({ part: domino, x: 300, y: 480, surfaces: [table], context: c })).toEqual({ ok: false, reason: 'no-surface' });
  });
});

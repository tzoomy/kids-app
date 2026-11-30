// B1 (PR #123 review): the grab pick on a tray-like layout. A touch inside a part's OWN box goes to that part; otherwise the
// smallest distance to a part's box EDGE wins (ties: the nearer centre), so the small decoys never steal the wide ramp's edges.
import { describe, expect, it } from 'vitest';
import { padsFor, pickPart, type GrabPart } from '../../src/games/mysteryEgg/workshop/freePlacement/grabPad';

// The tray of mission 1.1 in board px (MysteryEggBuildScene PART_HOME x display size x scale): ball 340, ramp 540, bell 740.
const BALL: GrabPart = { id: 'ball', x: 340, y: 722, w: 102.4, h: 102.4 };
const RAMP: GrabPart = { id: 'ramp', x: 540, y: 722, w: 228, h: 133 };
const BELL: GrabPart = { id: 'bell', x: 740, y: 722, w: 105.6, h: 121 };
const TRAY = [BALL, RAMP, BELL];

// CSS px per board px at the two phone-tablet viewports of the review: the ramp art is 210 CSS px wide at 1180x820
// and 131 CSS px wide at 820x1180 (the stage fit is smaller in portrait), i.e. the gaps between parts are about 31 / 20 CSS px.
const SCALES = [
  { name: '1180x820', cssPerBoard: 210 / RAMP.w },
  { name: '820x1180', cssPerBoard: 131 / RAMP.w },
];

const pick = (_css: number, cssPerBoard: number, at: { x: number; y: number }): string | undefined => pickPart({ x: at.x, y: at.y }, padsFor(TRAY, cssPerBoard))?.id;

describe('grab pick on a tray-like layout', () => {
  for (const { name, cssPerBoard } of SCALES) {
    const px = (css: number): number => css / cssPerBoard; // CSS px -> board px
    const left = RAMP.x - RAMP.w / 2;
    const right = RAMP.x + RAMP.w / 2;
    const top = RAMP.y - RAMP.h / 2;
    const bottom = RAMP.y + RAMP.h / 2;

    it(`[AC-05] ${name}: a touch inside the ramp's own box picks the ramp, right up to its left and right edges`, () => {
      for (const inside of [0, 2, 10, 40]) {
        expect(pick(inside, cssPerBoard, { x: left + px(inside) + 0.01, y: RAMP.y }), `${inside} px inside the left edge`).toBe('ramp');
        expect(pick(inside, cssPerBoard, { x: right - px(inside) - 0.01, y: RAMP.y }), `${inside} px inside the right edge`).toBe('ramp');
      }
    });

    it(`[AC-05] ${name}: touches 0, 10 and 24 CSS px above or below the ramp (also near its ends) pick the ramp (no neighbour is there)`, () => {
      for (const out of [0, 10, 24]) {
        const d = px(out) - (out === 24 ? 0.01 : 0);
        expect(pick(out, cssPerBoard, { x: RAMP.x, y: top - d }), `${out} px above`).toBe('ramp');
        expect(pick(out, cssPerBoard, { x: RAMP.x, y: bottom + d }), `${out} px below`).toBe('ramp');
        // Near the left and right ends of the top edge too, where the decoys' pads reach.
        expect(pick(out, cssPerBoard, { x: left + 2, y: top - d }), `${out} px above the left end`).toBe('ramp');
        expect(pick(out, cssPerBoard, { x: right - 2, y: top - d }), `${out} px above the right end`).toBe('ramp');
      }
    });

    it(`[AC-05] ${name}: in the gap beside the ramp the box whose edge is nearer wins: the ramp for the first 9 CSS px, the decoy beyond the midpoint`, () => {
      // The gaps are 20-31 CSS px, so a touch up to 9 CSS px outside the ramp edge is nearer the ramp than to any decoy.
      for (const out of [0.5, 9]) {
        expect(pick(out, cssPerBoard, { x: left - px(out), y: RAMP.y }), `${out} px outside the left edge`).toBe('ramp');
        expect(pick(out, cssPerBoard, { x: right + px(out), y: RAMP.y }), `${out} px outside the right edge`).toBe('ramp');
      }
      // Within 5 CSS px of the decoy's own box (and outside it) the decoy wins, as it should.
      const ballRight = BALL.x + BALL.w / 2;
      const bellLeft = BELL.x - BELL.w / 2;
      expect(pick(5, cssPerBoard, { x: ballRight + px(5), y: BALL.y })).toBe('ball');
      expect(pick(5, cssPerBoard, { x: bellLeft - px(5), y: BELL.y })).toBe('bell');
    });

    it(`[AC-05] ${name}: a touch inside the ball's or the bell's own box picks them, and their own pads still pick them just outside`, () => {
      expect(pick(0, cssPerBoard, { x: BALL.x, y: BALL.y })).toBe('ball');
      expect(pick(0, cssPerBoard, { x: BALL.x + BALL.w / 2 - 1, y: BALL.y })).toBe('ball');
      expect(pick(0, cssPerBoard, { x: BELL.x, y: BELL.y })).toBe('bell');
      expect(pick(0, cssPerBoard, { x: BELL.x - BELL.w / 2 + 1, y: BELL.y })).toBe('bell');
      // The far side of the ball (away from the ramp): its own pad, nobody else near.
      expect(pick(0, cssPerBoard, { x: BALL.x - BALL.w / 2 - px(15), y: BALL.y })).toBe('ball');
      expect(pick(0, cssPerBoard, { x: BELL.x + BELL.w / 2 + px(15), y: BELL.y })).toBe('bell');
    });

    it(`[AC-05] ${name}: the old rule's failure is gone: no point of the ramp's own box, or within 9 CSS px of it, goes to a decoy`, () => {
      const pads = padsFor(TRAY, cssPerBoard);
      for (let x = left - px(9); x <= right + px(9); x += 1) {
        for (const y of [RAMP.y, top + 3, bottom - 3]) {
          expect(pickPart({ x, y }, pads)?.id, `x ${x.toFixed(1)}, y ${y}`).toBe('ramp');
        }
      }
    });
  }

  it('[AC-05] ties on the edge distance go to the nearer centre', () => {
    const pads = padsFor([{ id: 'a', x: 100, y: 100, w: 40, h: 40 }, { id: 'b', x: 200, y: 100, w: 80, h: 40 }], 1);
    expect(pickPart({ x: 130, y: 100 }, pads)?.id).toBe('a'); // 10 from a, 30 from b
    const tie = padsFor([{ id: 'a', x: 100, y: 100, w: 40, h: 40 }, { id: 'b', x: 180, y: 100, w: 40, h: 40 }], 1);
    expect(pickPart({ x: 140, y: 100 }, tie)?.id).toBe('a'); // 20 from both box edges, equal centres distance 40: a first (stable)
    // Equal edge distance, different centres: the nearer centre wins whichever way the array is ordered (so it fails for an
    // array-order tie-break). Box edges: a right 120, b left 140; the point 130 is 10 from both; centres: a 30, b 40 -> a.
    const a = { id: 'a', x: 100, y: 100, w: 40, h: 40 };
    const b = { id: 'b', x: 170, y: 100, w: 60, h: 40 };
    expect(pickPart({ x: 130, y: 100 }, padsFor([a, b], 1))?.id).toBe('a');
    expect(pickPart({ x: 130, y: 100 }, padsFor([b, a], 1))?.id).toBe('a');
    // The mirror, where the LATER pad in the first ordering must win.
    const c = { id: 'c', x: 100, y: 100, w: 60, h: 40 }; // right edge 130
    const d = { id: 'd', x: 170, y: 100, w: 40, h: 40 }; // left edge 150; the point 140 is 10 from both; centres: c 40, d 30 -> d
    expect(pickPart({ x: 140, y: 100 }, padsFor([c, d], 1))?.id).toBe('d');
    expect(pickPart({ x: 140, y: 100 }, padsFor([d, c], 1))?.id).toBe('d');
  });
});

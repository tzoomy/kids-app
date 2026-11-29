// Mission 1.1 (Workshop L1) drop rules on the real board data (docs/specs/workshop-free-placement.md AC-01, AC-02, AC-04).
import { describe, expect, it } from 'vitest';
import { RAMP_SLOT } from '../../src/games/mysteryEgg/layout';
import { floatingRampShadow, resolveL1Drop } from '../../src/games/mysteryEgg/workshop/freePlacement/l1Board';
import { magnetRadiusBoard } from '../../src/games/mysteryEgg/workshop/freePlacement/scale';

const R = magnetRadiusBoard(1); // 48 board px at 1 css px per board px
const slot = { x: RAMP_SLOT.x, y: RAMP_SLOT.y };

describe('L1 drop rules', () => {
  it('[AC-01] the ramp dropped legally away from the slot stays exactly where it was dropped', () => {
    expect(resolveL1Drop('ramp', { x: 640, y: 250 }, R)).toEqual({ kind: 'free', x: 640, y: 250 });
    expect(resolveL1Drop('ramp', { x: 300, y: 560 }, R)).toEqual({ kind: 'free', x: 300, y: 560 });
  });

  it('[AC-02] the ramp released within the magnet radius of the slot snaps to the slot centre', () => {
    expect(resolveL1Drop('ramp', { x: slot.x + 30, y: slot.y - 25 }, R)).toEqual({ kind: 'snap', slotId: 'ramp-slot', x: slot.x, y: slot.y });
    expect(resolveL1Drop('ramp', { x: slot.x, y: slot.y }, R)).toMatchObject({ kind: 'snap' });
    expect(resolveL1Drop('ramp', { x: slot.x + R + 2, y: slot.y }, R)).toMatchObject({ kind: 'free' });
  });

  it('[AC-04] the ramp on the shelf, the table, the right wall or the pit wall is rejected as a fixture; on the floor it is out of bounds', () => {
    for (const [name, at] of [['shelf', { x: 210, y: 320 }], ['table', { x: 750, y: 540 }], ['right wall', { x: 880, y: 470 }], ['pit wall', { x: 585, y: 600 }]] as const) {
      expect(resolveL1Drop('ramp', at, R), name).toEqual({ kind: 'return', reason: 'fixture' });
    }
    expect(resolveL1Drop('ramp', { x: 640, y: 690 }, R)).toEqual({ kind: 'return', reason: 'bounds' });
  });

  it('[AC-04] the ramp on the bell, on the ball start, on the bed, off the board and on the tray is rejected, never nudged', () => {
    expect(resolveL1Drop('ramp', { x: 800, y: 420 }, R)).toEqual({ kind: 'return', reason: 'bell' });
    expect(resolveL1Drop('ramp', { x: 200, y: 160 }, R)).toMatchObject({ kind: 'return' });
    expect(resolveL1Drop('ramp', { x: 1080, y: 360 }, R)).toMatchObject({ kind: 'return' });
    expect(resolveL1Drop('ramp', { x: 20, y: 400 }, R)).toEqual({ kind: 'return', reason: 'bounds' });
    expect(resolveL1Drop('ramp', { x: 540, y: 722 }, R)).toEqual({ kind: 'return', reason: 'bounds' });
  });

  it('[AC-04] the ball and the bell in the tray are decoys: they return wherever they are dropped, even on the slot', () => {
    for (const kind of ['ball', 'bell'] as const) {
      expect(resolveL1Drop(kind, { x: slot.x, y: slot.y }, R)).toEqual({ kind: 'return', reason: 'wrong-part' });
      expect(resolveL1Drop(kind, { x: 640, y: 250 }, R)).toEqual({ kind: 'return', reason: 'wrong-part' });
    }
  });

  it('[AC-12] a ramp that is not at the slot gets the placeholder shadow, one at the slot does not float away from it', () => {
    const away = floatingRampShadow({ x: 640, y: 250 });
    expect(away).not.toBeNull();
    expect(away?.cx).toBe(640);
    expect(floatingRampShadow({ x: slot.x, y: slot.y })).toBeNull();
  });
});

// Workshop features AC-15 (round 3): the gesture on a handle that sits on a part. A TAP flips; a DRAG lifts the part. Pure TS.
import { describe, expect, it } from 'vitest';
import { TAP_DRAG_THRESHOLD, classifyGesture } from '../../src/games/mysteryEgg/workshop/freePlacement/gesture';

describe('handle gesture classifier', () => {
  const down = { x: 100, y: 100 };

  it('[AC-15] no movement or movement within the threshold is a tap; the threshold is the one the part drag uses (8 board px)', () => {
    expect(TAP_DRAG_THRESHOLD).toBe(8);
    expect(classifyGesture(down, down)).toBe('tap');
    expect(classifyGesture(down, { x: 105, y: 105 })).toBe('tap'); // 7.07 px
    expect(classifyGesture(down, { x: 108, y: 100 })).toBe('tap'); // exactly the threshold is still a tap (the part drag starts past it)
  });

  it('[AC-15] movement past the threshold in any direction is a drag', () => {
    expect(classifyGesture(down, { x: 108.01, y: 100 })).toBe('drag');
    expect(classifyGesture(down, { x: 100, y: 91 })).toBe('drag');
    expect(classifyGesture(down, { x: 60, y: 40 })).toBe('drag');
  });

  it('[AC-15] a custom threshold and non-finite points never read as a tap by accident', () => {
    expect(classifyGesture(down, { x: 130, y: 100 }, 40)).toBe('tap');
    expect(classifyGesture(down, { x: Number.NaN, y: 100 })).toBe('drag');
  });
});

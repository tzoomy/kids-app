// Free placement AC-15: a rejected drop commits its outcome (the last legal spot, or the tray) AT DROP TIME. The shake is cosmetic.
import { describe, expect, it } from 'vitest';
import { restoreAfterRejection, type RampOrigin } from '../../src/games/mysteryEgg/workshop/freePlacement/restore';

const FREE: RampOrigin = { x: 640, y: 250, slotId: null };
const SLOT: RampOrigin = { x: 440, y: 430, slotId: 'ramp-slot' };

describe('rejected drop: where the part goes (decided at drop time)', () => {
  it('[AC-15] a ramp lifted from a legal spot goes back to exactly that spot (free or in the slot)', () => {
    expect(restoreAfterRejection('ramp', FREE)).toEqual(FREE);
    expect(restoreAfterRejection('ramp', SLOT)).toEqual(SLOT);
  });

  it('[AC-15] a ramp that came from the tray, and every other part, goes to the tray', () => {
    expect(restoreAfterRejection('ramp', null)).toBeNull();
    expect(restoreAfterRejection('ball', FREE)).toBeNull();
    expect(restoreAfterRejection('bell', null)).toBeNull();
  });

  it('[AC-15] drop, re-grab, drop again: the second rejection still restores the first legal spot (never the tray)', () => {
    // The scene holds the restored pose as the next drag's origin; the helper is a pure function of that origin.
    let pose: RampOrigin | null = FREE;
    for (let i = 0; i < 3; i++) {
      const origin = pose; // grab: the origin is the current model pose
      pose = restoreAfterRejection('ramp', origin); // illegal drop: committed synchronously
      expect(pose).toEqual(FREE);
    }
  });

  it('[AC-15] the returned pose is a copy: changing it never moves the stored origin', () => {
    const origin: RampOrigin = { ...FREE };
    const restored = restoreAfterRejection('ramp', origin);
    if (restored) restored.x = 0;
    expect(origin.x).toBe(640);
  });
});

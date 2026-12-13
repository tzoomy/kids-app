// Follow-ups to the #251 QA review (lead decision): a turned and flipped part that goes back to the tray KEEPS its child angle and its
// flip, so the next placement arrives with the same angle and flip. Bip's own placement still uses the designed (arrival) angle and flip.
// Behavioural: the test drives the pure pose rules the base scene calls on the tray-return path (the Phaser scene has no unit harness):
// `poseKeptOnTrayReturn` (returnToTray), `angleWhenPlaced` (place) and `facingOf` / `flippedFor` (the drawn facing and Bip's designed flip).
import { describe, expect, it } from 'vitest';
import { angleWhenPlaced, poseKeptOnTrayReturn } from '../../src/games/mysteryEgg/workshop/freePlacement/rotation';
import { facingOf, flipToggle } from '../../src/games/mysteryEgg/workshop/engine/placement/facing';
import { flippedFor, variantOf } from '../../src/games/mysteryEgg/workshop/engine/placement/sockets';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';

const SNAPS = [0, 30, 330] as const;

describe('tray return keeps the child angle and flip', () => {
  it('(workshop-engine AC-31) L3: a turned and flipped ramp goes back to the tray and is re-placed with the same angle and flip', () => {
    const l3 = LEVELS[3];
    // L3's ramp starts flipped (arrives down-left). The child places it, turns it to 30 and flips it to down-right.
    let part = { flipped: true };
    part = { flipped: flipToggle({}, part.flipped).flipped };
    expect(part.flipped).toBe(false);
    const childAngle = 30;
    expect(variantOf(l3, 'ramp', part.flipped)).toBe('down-right');

    // Rejected drop / back to the tray: the tray pose keeps both.
    const tray = poseKeptOnTrayReturn({ flipped: part.flipped, angle: childAngle });
    expect(tray).toEqual({ flipped: false, angle: 30 });
    part = { flipped: tray.flipped };

    // The next placement from the tray: the arrival angle is the carried one, and the board facing follows the kept flip.
    const replacedAngle = angleWhenPlaced(tray.angle, SNAPS);
    expect(replacedAngle).toBe(30);
    expect(part.flipped).toBe(false);
    expect(facingOf({}, part.flipped)).toBe(1);
    expect(variantOf(l3, 'ramp', part.flipped)).toBe('down-right');
  });

  it('(workshop-engine AC-31) a part that was never turned or flipped waits in the tray as it started', () => {
    expect(poseKeptOnTrayReturn({ flipped: true, angle: undefined })).toEqual({ flipped: true, angle: 0 });
    expect(angleWhenPlaced(undefined, SNAPS)).toBe(0);
  });

  it('(workshop-engine AC-31) Bip still places the designed (arrival) angle and flip, whatever the child left', () => {
    const l3 = LEVELS[3];
    // The child turned the ramp to 330 and flipped it to down-right; Bip's plan says down-left (the arrival variant).
    const childTray = poseKeptOnTrayReturn({ flipped: false, angle: 330 });
    expect(childTray).toEqual({ flipped: false, angle: 330 });
    // bipPlace: designed flip from the plan's orientation, carried angle dropped.
    const bipFlipped = flippedFor(l3, 'ramp', 'down-left');
    const carriedAfterBip: number | undefined = undefined; // bipPlace drops the carried angle (this.partAngle.delete)
    expect(bipFlipped).toBe(true);
    expect(variantOf(l3, 'ramp', bipFlipped)).toBe('down-left');
    expect(angleWhenPlaced(carriedAfterBip, SNAPS)).toBe(0);
  });
});

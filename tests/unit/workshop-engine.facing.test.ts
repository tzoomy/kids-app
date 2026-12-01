// Workshop engine P1.1: flip facing, flip-handle owner and the Bip variant (docs/specs/workshop-engine.md AC-17; Grok review #5).
import { describe, expect, it } from 'vitest';
import { facingOf, flipToggle, pickFlipPart } from '../../src/games/mysteryEgg/workshop/engine/placement/facing';
import { flippedFor, variantOf } from '../../src/games/mysteryEgg/workshop/engine/placement/sockets';
import { l20Def } from '../../src/games/mysteryEgg/workshop/levels/l20';
import type { LevelDef } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import { toL20 } from '../../src/games/mysteryEgg/workshop/levels/l20.hooks';

describe('workshop engine facing and flip owner', () => {
  it('[AC-17] facingOf: a fixed boardScaleX ignores the flip; otherwise a flipped part faces -1 and an unflipped one 1', () => {
    expect(facingOf({ boardScaleX: -1 }, false)).toBe(-1);
    expect(facingOf({ boardScaleX: -1 }, true)).toBe(-1);
    expect(facingOf({ boardScaleX: 1 }, true)).toBe(1);
    expect(facingOf({}, true)).toBe(-1);
    expect(facingOf({}, false)).toBe(1);
  });

  it('[AC-17] flipToggle (the step flipPlaced runs): a fixed-facing part toggles `flipped` but its tween target stays the fixed facing both ways', () => {
    const def = { boardScaleX: -1 };
    expect(flipToggle(def, false)).toEqual({ flipped: true, scaleX: -1 });
    expect(flipToggle(def, true)).toEqual({ flipped: false, scaleX: -1 });
    expect(flipToggle({ boardScaleX: 1 }, false)).toEqual({ flipped: true, scaleX: 1 });
  });

  it('[AC-17] flipToggle: a free-facing part follows `flipped` (down-right 1 / down-left -1) over repeated toggles', () => {
    let state = { flipped: false, scaleX: 1 };
    const seen: Array<[boolean, number]> = [];
    for (let i = 0; i < 4; i++) {
      state = flipToggle({}, state.flipped);
      seen.push([state.flipped, state.scaleX]);
    }
    expect(seen).toEqual([
      [true, -1],
      [false, 1],
      [true, -1],
      [false, 1],
    ]);
  });

  it('[AC-17] pickFlipPart: the flip handle follows the pointed part, else the first placed flippable part', () => {
    const a = { id: 'rampA' };
    const b = { id: 'rampB' };
    const id = (p: { id: string }) => p.id;
    expect(pickFlipPart([a, b], id, 'rampB')).toBe(b);
    expect(pickFlipPart([a, b], id, 'rampA')).toBe(a);
    // the owner left (returned to the tray) or none pointed yet: the first placed one
    expect(pickFlipPart([a, b], id, 'gone')).toBe(a);
    expect(pickFlipPart([b], id, null)).toBe(b);
    expect(pickFlipPart([], id, 'rampA')).toBeUndefined();
  });

  it('[AC-17] flippedFor is the inverse of variantOf: variants[1] is flipped, variants[0], a stranger or no variant is not', () => {
    expect(flippedFor(l20Def, 'ramp', 'down-left')).toBe(true);
    expect(flippedFor(l20Def, 'ramp', 'down-right')).toBe(false);
    expect(flippedFor(l20Def, 'ramp', undefined)).toBe(false);
    expect(flippedFor(l20Def, 'ramp', 'sideways')).toBe(false);
    expect(flippedFor(l20Def, 'domino', 'down-left')).toBe(false); // no variants
    for (const flipped of [false, true]) expect(flippedFor(l20Def, 'ramp', variantOf(l20Def, 'ramp', flipped))).toBe(flipped);
  });

  it('[AC-17] Bip placing a down-left variant leaves the part flipped, so its facing is -1 (and down-right leaves it 1)', () => {
    const def: LevelDef = { ...l20Def, tray: l20Def.tray.map((t) => (t.part === 'ramp' ? { ...t, variants: ['down-right', 'down-left'] } : t)) };
    const facingAfterBip = (variant: string | undefined) => facingOf({}, flippedFor(def, 'ramp', variant));
    expect(facingAfterBip('down-left')).toBe(-1);
    expect(facingAfterBip('down-right')).toBe(1);
  });

  it('[AC-17] toL20: the ghost orientation is the ramp variant (down-left / down-right), anything else is upright', () => {
    const base = { partId: 'ramp', kind: 'ramp', socketId: 'ramp', fromSocketId: null };
    expect(toL20({ ...base, variant: 'down-left' })?.orientation).toBe('down-left');
    expect(toL20({ ...base, variant: 'down-right' })?.orientation).toBe('down-right');
    expect(toL20({ ...base, variant: undefined })?.orientation).toBe('upright');
    expect(toL20({ ...base, variant: 'sideways' })?.orientation).toBe('upright');
    expect(toL20(null)).toBeNull();
  });
});

// Workshop engine break-point resolver registry: dispatch on def.hints.breakPoint.resolver. The L20 behaviour itself is covered by
// the [AC-15] tests of the L20 spec in workshop-l20.rungs.test.ts (re-pointed to the engine). These tests carry no AC tag: the
// engine spec has no break-point AC.
import { describe, expect, it } from 'vitest';
import { BREAK_RESOLVERS, chooseBreakPoint } from '../../src/games/mysteryEgg/workshop/engine/breakPoint';
import type { LevelDef } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import { l20Def, placementFrom } from '../../src/games/mysteryEgg/workshop/levels/l20';

const input = { reason: 'lever-not-hit', events: [], placement: placementFrom({ ramp: 'none', slots: [], scissors: 'none' }) };

describe('workshop engine break-point resolvers', () => {
  it('break-point registry: a def without hints.breakPoint returns null', () => {
    const def: LevelDef = { ...l20Def, hints: { ...l20Def.hints, breakPoint: undefined } };
    expect(chooseBreakPoint(def, input)).toBeNull();
  });

  it('break-point registry: an unknown resolver id throws, naming the id and the level (a def authoring error, never a silent null)', () => {
    const def: LevelDef = { ...l20Def, hints: { ...l20Def.hints, breakPoint: { resolver: 'no-such-resolver', params: {} } } };
    expect(() => chooseBreakPoint(def, input)).toThrow(/no-such-resolver/);
  });

  it('break-point registry: holds ramp-then-domino-row and L20 dispatches to it', () => {
    expect(Object.keys(BREAK_RESOLVERS)).toContain('ramp-then-domino-row');
    expect(l20Def.hints.breakPoint?.resolver).toBe('ramp-then-domino-row');
    expect(chooseBreakPoint(l20Def, input)).toMatchObject({ kind: 'ramp', x: 200, y: 440 });
  });
});

// Workshop engine hint ladder + generic next-needed (engine/hints.ts) and the l20-fail-plan hook registration. The L20 behaviour is
// covered by the [AC-07] [AC-09] [AC-13] [AC-14] [AC-17] tests of the L20 spec (workshop-l20.hints / rungs tests, re-pointed to the
// engine). These tests carry no AC tag: the engine spec has no hint AC.
import { describe, expect, it } from 'vitest';
import { nextNeeded, partsFromPlacement, rungFor, RUNG_BIP, RUNG_GHOST, RUNG_TRAJECTORY, type PartState } from '../../src/games/mysteryEgg/workshop/engine/hints';
import { hookIds, lookup } from '../../src/games/mysteryEgg/workshop/engine/hooks/registry';
import type { LevelDef } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import { l20Def } from '../../src/games/mysteryEgg/workshop/levels/l20';
import * as l20Hooks from '../../src/games/mysteryEgg/workshop/levels/l20.hooks';

/** A tiny non-L20 def: a plank-ramp socket, then two strip-like sockets, in a 'free' glow order (no group id). */
const tiny: LevelDef = {
  ...l20Def,
  placement: {
    mode: 'sockets',
    sockets: [
      { id: 'P', type: 'plank', at: { x: 100, y: 100 }, accepts: ['plank'], snapRadius: 50 },
      { id: 'S1', type: 'free', at: { x: 200, y: 100 }, accepts: ['peg'], snapRadius: 40 },
      { id: 'S2', type: 'free', at: { x: 300, y: 100 }, accepts: ['peg'], snapRadius: 40 },
    ],
  },
  tray: [
    { part: 'plank', count: 1, variants: ['up', 'down'], flip: 'tap' },
    { part: 'peg', count: 2, flip: 'none' },
  ],
  solutions: [{ P: { part: 'plank', variant: 'up' }, S1: { part: 'peg' }, S2: { part: 'peg' } }],
  wrongRows: [],
  hints: { ladder: 'full-6', glowOrder: ['P', 'S1', 'S2'] },
  hooks: {},
};
const empty = (): PartState[] => [
  { id: 'plank', kind: 'plank', socketId: null },
  { id: 'peg1', kind: 'peg', socketId: null },
  { id: 'peg2', kind: 'peg', socketId: null },
];

describe('workshop engine hints: the ladder', () => {
  it('rungFor clamps: negative to 0, 99 to 6, a fraction floors (2.9 to 2)', () => {
    expect(rungFor(-3)).toBe(0);
    expect(rungFor(99)).toBe(6);
    expect(rungFor(2.9)).toBe(2);
    expect([RUNG_TRAJECTORY, RUNG_GHOST, RUNG_BIP]).toEqual([4, 5, 6]);
  });
});

describe('workshop engine hints: generic next-needed', () => {
  it('walks a non-L20 def in its glow order: the plank variant first, then each socket, then null', () => {
    let parts = empty();
    const order: string[] = [];
    for (let guard = 0; guard < 8; guard++) {
      const n = nextNeeded(tiny, parts);
      if (!n) break;
      order.push(`${n.partId}->${n.socketId}${n.variant ? `:${n.variant}` : ''}`);
      parts = parts.map((p) => (p.id === n.partId ? { ...p, socketId: n.socketId, variant: n.variant } : p));
    }
    expect(order).toEqual(['plank->P:up', 'peg1->S1', 'peg2->S2']);
    expect(nextNeeded(tiny, parts)).toBeNull();
  });

  it('fixes a wrong variant in place and reports where the part is now', () => {
    const parts = empty().map((p) => (p.id === 'plank' ? { ...p, socketId: 'P', variant: 'down' } : p));
    expect(nextNeeded(tiny, parts)).toEqual({ partId: 'plank', kind: 'plank', socketId: 'P', variant: 'up', fromSocketId: 'P' });
  });

  it('a group id in the glow order covers every socket of that type; the closest solution wins and ties go to def order', () => {
    const def: LevelDef = {
      ...tiny,
      placement: { mode: 'sockets', sockets: [...tiny.placement.sockets.slice(0, 1), ...['a', 'b', 'c'].map((id, i) => ({ id, type: 'strip' as const, at: { x: 200 + i * 50, y: 100 }, accepts: ['peg'], snapRadius: 20 }))] },
      solutions: [
        { P: { part: 'plank', variant: 'up' }, a: { part: 'peg' }, c: { part: 'peg' } },
        { P: { part: 'plank', variant: 'up' }, b: { part: 'peg' }, c: { part: 'peg' } },
      ],
      hints: { ladder: 'full-6', glowOrder: ['P', 'strip'] },
    };
    const planked = (extra: PartState[]): PartState[] => [{ id: 'plank', kind: 'plank', socketId: 'P', variant: 'up' }, ...extra];
    const peg = (id: string, socketId: string | null): PartState => ({ id, kind: 'peg', socketId });
    expect(nextNeeded(def, planked([peg('peg1', null), peg('peg2', null)]))?.socketId).toBe('a'); // tie: first solution, its first missing slot
    expect(nextNeeded(def, planked([peg('peg1', 'b'), peg('peg2', null)]))?.socketId).toBe('c'); // b is placed: the second solution is closer
    // a and b are both placed (a tie, so the first solution {a, c}): nothing is free, so the peg on the wrong socket (b) moves to c
    expect(nextNeeded(def, planked([peg('peg1', 'a'), peg('peg2', 'b')]))).toMatchObject({ partId: 'peg2', socketId: 'c', fromSocketId: 'b' });
  });

  it('partsFromPlacement derives tray ids from def.tray (kind for one, kind+index for several) and seats parts in placement order', () => {
    const parts = partsFromPlacement(tiny, { P: { part: 'plank', variant: 'down' }, S2: { part: 'peg' } });
    expect(parts).toEqual([
      { id: 'plank', kind: 'plank', socketId: 'P', variant: 'down' },
      { id: 'peg1', kind: 'peg', socketId: 'S2' },
      { id: 'peg2', kind: 'peg', socketId: null },
    ]);
    expect(partsFromPlacement(l20Def, {}).map((p) => p.id)).toEqual(['ramp', 'domino1', 'domino2', 'scissors']);
  });
});

describe('workshop engine hints: the l20-fail-plan hook', () => {
  it('is registered under l20-fail-plan on import, with planFailure as its module', () => {
    expect(hookIds().has('l20-fail-plan')).toBe(true);
    expect(lookup('l20-fail-plan')).toBe(l20Hooks.l20FailPlan);
    expect(l20Hooks.l20FailPlan.planFailure).toBe(l20Hooks.planFailure);
  });
});

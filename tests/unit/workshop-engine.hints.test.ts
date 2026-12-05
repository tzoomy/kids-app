// Workshop engine hint ladder + generic next-needed (engine/hints.ts) and the l20-fail-plan hook registration. The L20 behaviour is
// covered by the [AC-07] [AC-09] [AC-13] [AC-14] [AC-17] tests of the L20 spec (workshop-l20.hints / rungs tests, re-pointed to the
// engine). These tests carry no AC tag: the engine spec has no hint AC.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { nextNeeded, partsFromPlacement, rungFor, RUNG_BIP, RUNG_GHOST, RUNG_TRAJECTORY, type PartState } from '../../src/games/mysteryEgg/workshop/engine/hints';
import { hookIds, lookup } from '../../src/games/mysteryEgg/workshop/engine/hooks/registry';
import type { LevelDef } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';
import { full6FailInputFor, full6FailPlan, planFull6Failure } from '../../src/games/mysteryEgg/workshop/levels/full6.hooks';
import { l20Def } from './fixtures/workshop-l20/l20';
import * as l20Hooks from './fixtures/workshop-l20/l20.hooks';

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

  it('does not steal a same-kind part that already sits in a correct socket (ramp at R1, plank1 at P1, plank2 at P3)', () => {
    const sock = (id: string, type: 'ramp' | 'plank', x: number) => ({ id, type, at: { x, y: 400 }, accepts: [type], snapRadius: 60 });
    const def: LevelDef = {
      ...LEVELS[4],
      placement: { mode: 'sockets', sockets: [sock('R1', 'ramp', 200), sock('P1', 'plank', 400), sock('P2', 'plank', 600), sock('P3', 'plank', 800)] },
      tray: [{ part: 'ramp', count: 1, variants: ['down-right', 'down-left'], flip: 'tap' }, { part: 'plank', count: 2, flip: 'none' }],
      solutions: [{ R1: { part: 'ramp', variant: 'down-right' }, P1: { part: 'plank' }, P2: { part: 'plank' } }],
      hints: { ladder: 'full-6', glowOrder: ['R1', 'P1', 'P2'] },
      hooks: { failPlan: 'full6-fail-plan' },
    };
    const parts: PartState[] = [
      { id: 'ramp', kind: 'ramp', socketId: 'R1', variant: 'down-right' },
      { id: 'plank1', kind: 'plank', socketId: 'P1' },
      { id: 'plank2', kind: 'plank', socketId: 'P3' },
    ];
    expect(nextNeeded(def, parts)).toEqual({ partId: 'plank2', kind: 'plank', socketId: 'P2', fromSocketId: 'P3' });
    // Placing plank2 into P2 completes the glowOrder, so it is the last part: Bip must not move it.
    const p = planFull6Failure(full6FailInputFor(def, { failedRuns: 6, reason: 'run:at-rest', parts }));
    expect(p.bip).toBeNull();
    expect(p.ghost).toEqual({ partId: 'plank2', socketId: 'P2', orientation: 'upright' });
  });

  it('a group entry with no mover walks on; a free drop outside the group can still fill it', () => {
    const def: LevelDef = {
      ...tiny,
      placement: {
        mode: 'free',
        sockets: [
          { id: 'P', type: 'plank', at: { x: 100, y: 100 }, accepts: ['plank'], snapRadius: 50 },
          { id: 'a', type: 'strip', at: { x: 200, y: 100 }, accepts: ['peg'], snapRadius: 20 },
          { id: 'c', type: 'strip', at: { x: 300, y: 100 }, accepts: ['peg'], snapRadius: 20 },
          { id: 'F', type: 'free', at: { x: 400, y: 100 }, accepts: ['peg'], snapRadius: 20 },
        ],
      },
      tray: [{ part: 'plank', count: 1, variants: ['up', 'down'], flip: 'tap' }, { part: 'peg', count: 1, flip: 'none' }],
      solutions: [{ P: { part: 'plank', variant: 'up' }, a: { part: 'peg' } }],
      hints: { ladder: 'full-6', glowOrder: ['strip', 'P'] },
    };
    const plank = (socketId: string | null, variant = 'up'): PartState => ({ id: 'plank', kind: 'plank', socketId, variant });
    const peg = (socketId: string | null): PartState => ({ id: 'peg', kind: 'peg', socketId });
    // The only peg already sits in the strip: the group is satisfied (`if (!first) continue`), so the walk continues to P.
    expect(nextNeeded(def, [plank(null), peg('a')])).toEqual({ partId: 'plank', kind: 'plank', socketId: 'P', variant: 'up', fromSocketId: null });
    // A peg dropped on a free socket (not in the group) still fills the missing strip slot.
    expect(nextNeeded(def, [plank('P', 'up'), peg('F')])).toMatchObject({ partId: 'peg', socketId: 'a', fromSocketId: 'F' });
    // A missing strip slot with no peg at all: `if (!mover) continue` walks on to P (reverting that `continue` to `return null` fails this).
    expect(nextNeeded(def, [plank(null)])).toEqual({ partId: 'plank', kind: 'plank', socketId: 'P', variant: 'up', fromSocketId: null });
    // The only peg is locked in a satisfied named socket, and a strip slot is still missing: same `!mover` path, walk on to P.
    const locked: LevelDef = {
      ...def,
      placement: {
        mode: 'free',
        sockets: [
          { id: 'S1', type: 'strip', at: { x: 150, y: 100 }, accepts: ['peg'], snapRadius: 20 },
          ...def.placement.sockets,
        ],
      },
      solutions: [{ S1: { part: 'peg' }, P: { part: 'plank', variant: 'up' }, a: { part: 'peg' } }],
      hints: { ladder: 'full-6', glowOrder: ['S1', 'strip', 'P'] },
    };
    expect(nextNeeded(locked, [plank(null), peg('S1')])).toEqual({ partId: 'plank', kind: 'plank', socketId: 'P', variant: 'up', fromSocketId: null });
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

// Engine gap "no generic full-6 fail plan" (curve.md): `full6-fail-plan`, the L20 ladder driven only by the config. Rungs by failed run:
// 1 reason lines / hint line, 2 hint line, 3 glow (+ breathe), 4 trajectory (beep), 5 ghost, 6 Bip places ONE part, never the last.
describe('workshop engine hints: the full6-fail-plan hook', () => {
  const sock = (id: string, type: 'ramp' | 'plank', x: number) => ({ id, type, at: { x, y: 400 }, accepts: [type], snapRadius: 60 });
  const three: LevelDef = {
    ...LEVELS[4],
    placement: { mode: 'sockets', sockets: [sock('R1', 'ramp', 200), sock('P1', 'plank', 400), sock('P2', 'plank', 600)] },
    tray: [{ part: 'ramp', count: 1, variants: ['down-right', 'down-left'], flip: 'tap' }, { part: 'plank', count: 2, flip: 'none' }],
    solutions: [{ R1: { part: 'ramp', variant: 'down-right' }, P1: { part: 'plank' }, P2: { part: 'plank' } }],
    hints: { ladder: 'full-6', glowOrder: ['R1', 'P1', 'P2'] },
    vo: { ...LEVELS[4].vo, help: ['l2-help', 'help-slot'], ear: 'l2-hint', failByReason: { 'no-goal': ['l3-help'] } },
    hooks: { failPlan: 'full6-fail-plan' },
  };
  const HINT = 'vo-fr-ws-l02-hint'; // help[0] (French)
  const HINT2 = 'vo-fr-robot-help-slot'; // help[1], the more explicit French line
  const st = (ramp: string | null, p1: string | null, p2: string | null, variant = 'down-right'): PartState[] => [
    { id: 'ramp', kind: 'ramp', socketId: ramp, variant },
    { id: 'plank1', kind: 'plank', socketId: p1 },
    { id: 'plank2', kind: 'plank', socketId: p2 },
  ];
  const plan = (failedRuns: number, parts = st(null, null, null), reason = 'run:at-rest', bipUsed = false) =>
    planFull6Failure(full6FailInputFor(three, { failedRuns, reason, parts }, bipUsed));

  it('is registered under full6-fail-plan on import', () => {
    expect(lookup('full6-fail-plan')).toBe(full6FailPlan);
  });

  it('rung 1: the reason lines when the config has them, else the hint line; no glow, ghost, trajectory or Bip', () => {
    expect(plan(1, undefined, 'no-goal')).toMatchObject({ rung: 1, hint: { lineId: 'vo-fr-ws-l03-hint', glow: null }, voices: ['vo-fr-ws-l03-hint'] });
    const p = plan(1);
    expect(p).toMatchObject({ rung: 1, hint: { lineId: HINT, glow: null }, voices: [HINT], ghost: null, bip: null, trajectory: false });
  });

  it('rung 2: the second, more explicit French help line, still no glow', () => {
    expect(plan(2, undefined, 'no-goal')).toMatchObject({ rung: 2, hint: { lineId: HINT2, glow: null }, voices: [HINT2], ghost: null, trajectory: false });
  });

  it('rung 3: the next needed socket glows, « look » + breathe once', () => {
    expect(plan(3)).toMatchObject({ rung: 3, hint: { lineId: 'vo-fr-robot-regarde', glow: 'R1' }, voices: ['vo-fr-robot-regarde', 'vo-fr-hint-breathe'], ghost: null, trajectory: false });
  });

  it('rung 4: + the trajectory, a beep and no new line', () => {
    expect(plan(4)).toMatchObject({ rung: 4, trajectory: true, trajectorySfx: 'sfx-robot-beep-1', voices: [], ghost: null, bip: null, hint: { glow: 'R1' } });
  });

  it('rung 5: + a ghost of the next needed part (following the current parts), « look »', () => {
    expect(plan(5)).toMatchObject({ rung: 5, trajectory: true, trajectorySfx: null, ghost: { partId: 'ramp', socketId: 'R1', orientation: 'down-right' }, bip: null, voices: ['vo-fr-robot-regarde'] });
    expect(plan(5, st('R1', null, null)).ghost).toEqual({ partId: 'plank1', socketId: 'P1', orientation: 'upright' });
  });

  it('rung 6: Bip places exactly one part, the next needed (a wrong facing is fixed in place)', () => {
    expect(plan(6)).toMatchObject({ rung: 6, bip: { partId: 'ramp', socketId: 'R1', orientation: 'down-right' }, bipSfx: 'sfx-robot-beep-1', ghost: null, voices: ['vo-fr-robot-aide'], trajectory: true });
    expect(plan(9, st('R1', null, null)).bip).toEqual({ partId: 'plank1', socketId: 'P1', orientation: 'upright' });
    expect(plan(6, st('R1', null, null, 'down-left')).bip).toEqual({ partId: 'ramp', socketId: 'R1', orientation: 'down-right' });
  });

  it('rung 6: Bip never places the last part; the ladder stays on the ghost + glow', () => {
    const p = plan(6, st('R1', 'P1', null));
    expect(p.bip).toBeNull();
    expect(p.bipSfx).toBeNull();
    expect(p.ghost).toEqual({ partId: 'plank2', socketId: 'P2', orientation: 'upright' });
    expect(p.hint?.glow).toBe('P2');
    expect(p.voices).toEqual(['vo-fr-robot-regarde']);
    // a wrong facing as the only thing left is the last part too
    expect(plan(7, st('R1', 'P1', 'P2', 'down-left')).bip).toBeNull();
  });

  it('rung 6: Bip places at most one part per visit (bipUsed falls back to the ghost)', () => {
    const p = plan(7, st('R1', null, null), 'run:at-rest', true);
    expect(p.bip).toBeNull();
    expect(p.ghost).toEqual({ partId: 'plank1', socketId: 'P1', orientation: 'upright' });
  });

  it('never a Bip placement that completes the setup, for every arrangement of the parts', () => {
    const spots = [null, 'R1', 'P1', 'P2'];
    for (const r of spots) for (const a of spots) for (const b of spots) for (const v of ['down-right', 'down-left']) {
      if ((a !== null && (a === b || a === r)) || (b !== null && b === r)) continue;
      const parts = st(r, a, b, v);
      const bip = plan(6, parts).bip;
      if (!bip) continue;
      const after = parts.map((p) => (p.id === bip.partId ? { ...p, socketId: bip.socketId, variant: p.kind === 'ramp' ? bip.orientation : undefined } : p.socketId === bip.socketId ? { ...p, socketId: null } : p));
      expect(nextNeeded(three, after), JSON.stringify(parts)).not.toBeNull();
    }
  });

  it('a two-part chain never gets a Bip placement once one part is right', () => {
    const two: LevelDef = { ...three, placement: { ...three.placement, sockets: three.placement.sockets.slice(0, 2) }, tray: [three.tray[0], { part: 'plank', count: 1, flip: 'none' }], solutions: [{ R1: { part: 'ramp', variant: 'down-right' }, P1: { part: 'plank' } }], hints: { ladder: 'full-6', glowOrder: ['R1', 'P1'] } };
    const parts: PartState[] = [{ id: 'ramp', kind: 'ramp', socketId: 'R1', variant: 'down-right' }, { id: 'plank', kind: 'plank', socketId: null }];
    for (let f = 6; f <= 9; f++) expect(planFull6Failure(full6FailInputFor(two, { failedRuns: f, reason: 'run:at-rest', parts })).bip).toBeNull();
  });

  it('everything right: no glow, ghost or Bip (the trajectory stays on)', () => {
    const p = plan(6, st('R1', 'P1', 'P2'));
    expect(p).toMatchObject({ ghost: null, bip: null, trajectory: true, hint: { lineId: HINT, glow: null } });
  });

  it('the generic level scene feeds full-6 levels their input, and every level config names the hook its ladder needs', () => {
    const scene = readFileSync('src/games/mysteryEgg/workshop/WorkshopLevelScene.ts', 'utf8');
    expect(scene).toMatch(/hints\.ladder === 'full-6' \? full6FailInputFor\(this\.def, base, this\.bipPlaced\.length > 0\) : packFailInputFor\(this\.def, base\)/);
    expect(readFileSync('src/games/mysteryEgg/workshop/levels/index.ts', 'utf8')).toMatch(/firstHintSocket\(def,/);
    for (const def of Object.values(LEVELS)) expect(def.hooks.failPlan).toBe(def.hints.ladder === 'full-6' ? 'full6-fail-plan' : 'pack-fail-plan');
  });
});

// Workshop engine rules (AC-06): the data predicates of a LevelDef (glob match, win order, first-match fail reasons, goal emission) are
// tested directly on small hand-made event lists (no physics), then simulate()'s socket validation.
import { afterEach, describe, expect, it, vi } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import { evaluateFail, evaluateRun, evaluateRunSafe, evaluateWin, firstStep, matchEvent, shouldEmitGoal } from '../../src/games/mysteryEgg/workshop/engine/rules';
import { simulate } from '../../src/games/mysteryEgg/workshop/engine/simulate';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import type { WorldEvent } from '../../src/games/mysteryEgg/workshop/engine/partTypes';
import { l20Def, placementFrom } from '../../src/games/mysteryEgg/workshop/levels/l20';

const M = MatterModule as unknown as WorkshopMatter;
const ev = (...xs: Array<[string, number]>): WorldEvent[] => xs.map(([id, step]) => ({ id, step }));
const { winWhen, failReasons, goal } = l20Def;
const SCISSORS_A = placementFrom({ ramp: 'down-right', slots: [460, 620], scissors: 'A' });
const NO_SCISSORS = placementFrom({ ramp: 'down-right', slots: [460, 620], scissors: 'none' });

describe('workshop engine rules: patterns', () => {
  it('[AC-06] a trailing * matches only within the last segment', () => {
    expect(matchEvent('bell:coco:dom*', 'bell:coco:dom940')).toBe(true);
    expect(matchEvent('bell:coco:dom*', 'bell:coco:lever')).toBe(false);
    expect(matchEvent('bell:coco:dom*', 'bell:morning:dom940')).toBe(false);
    expect(matchEvent('snip:*', 'snip:A')).toBe(true);
    expect(matchEvent('snip:*', 'snip:B')).toBe(true);
    expect(matchEvent('snip:*', 'snip')).toBe(false);
    expect(matchEvent('snip:*', 'snip:A:x')).toBe(false);
    expect(matchEvent('lever:tripped', 'lever:tripped')).toBe(true);
    expect(matchEvent('lever:tripped', 'lever:tripped2')).toBe(false);
  });

  it('[AC-06] firstStep returns the first matching event step, or null', () => {
    const events = ev(['bell:coco:dom540', 30], ['bell:coco:dom940', 50], ['snip:A', 70]);
    expect(firstStep(events, 'bell:coco:dom*')).toBe(30);
    expect(firstStep(events, 'snip:*')).toBe(70);
    expect(firstStep(events, 'bell:morning:seesaw')).toBeNull();
  });
});

describe('workshop engine rules: win order', () => {
  const coco = ['bell:coco:dom940', 100] as [string, number];
  const morning = (n: number): [string, number] => ['bell:morning:seesaw', n];

  it('[AC-06] "<=" passes on equal steps (coco bell and snip in the same step)', () => {
    expect(evaluateWin(winWhen, ev(coco, ['snip:A', 100], morning(200)))).toBe(true);
  });

  it('[AC-06] "<" fails on equal steps (snip and the morning bell in the same step)', () => {
    expect(evaluateWin(winWhen, ev(coco, ['snip:A', 200], morning(200)))).toBe(false);
    expect(evaluateWin(winWhen, ev(coco, ['snip:A', 199], morning(200)))).toBe(true);
  });

  it('[AC-06] a snip before the coco bell breaks the "<=" constraint', () => {
    expect(evaluateWin(winWhen, ev(['snip:A', 90], coco, morning(200)))).toBe(false);
  });

  it('[AC-06] a missing event fails the win, one per required pattern', () => {
    const full = ev(coco, ['snip:A', 150], morning(200));
    expect(evaluateWin(winWhen, full)).toBe(true);
    for (const missing of ['bell:coco:dom940', 'snip:A', 'bell:morning:seesaw']) {
      expect(evaluateWin(winWhen, full.filter((e) => e.id !== missing)), `without ${missing}`).toBe(false);
    }
  });

  it('[AC-06] only first occurrences count for the order', () => {
    // Events are in step order: a later second snip does not change the first one; a lone late snip fails.
    expect(evaluateWin(winWhen, ev(coco, ['snip:B', 150], morning(200), ['snip:A', 250]))).toBe(true);
    expect(evaluateWin(winWhen, ev(coco, morning(200), ['snip:A', 250]))).toBe(false);
  });
});

describe('workshop engine rules: fail reasons are first-match', () => {
  it('[AC-06] no lever event: lever-not-hit, even when the placement has no scissors', () => {
    expect(evaluateFail(failReasons, [], NO_SCISSORS)).toBe('lever-not-hit');
    expect(evaluateFail(failReasons, [], SCISSORS_A)).toBe('lever-not-hit');
    expect(evaluateFail(failReasons, ev(['snip:B', 80]), NO_SCISSORS)).toBe('lever-not-hit');
  });

  it('[AC-06] lever tripped and both string sockets empty: empty-hook', () => {
    expect(evaluateFail(failReasons, ev(['lever:tripped', 60]), NO_SCISSORS)).toBe('empty-hook');
    expect(evaluateFail(failReasons, ev(['lever:tripped', 60]), {})).toBe('empty-hook');
  });

  it('[AC-06] scissors on B and the B rope snipped: wrong-string', () => {
    const onB = placementFrom({ ramp: 'down-right', slots: [460, 620], scissors: 'B' });
    expect(evaluateFail(failReasons, ev(['lever:tripped', 60], ['snip:B', 61]), onB)).toBe('wrong-string');
  });

  it('[AC-06] lever tripped and A snipped but the goal never fired: no-goal fallthrough', () => {
    const events = ev(['lever:tripped', 60], ['snip:A', 61]);
    expect(evaluateFail(failReasons, events, SCISSORS_A)).toBe('no-goal');
    expect(evaluateRun(l20Def, events, SCISSORS_A)).toEqual({ result: 'fail', reason: 'no-goal' });
  });

  it('[AC-06] a win reports goal; an empty rule list throws instead of guessing', () => {
    const won = ev(['lever:tripped', 60], ['bell:coco:dom940', 100], ['snip:A', 101], ['bell:morning:seesaw', 200]);
    expect(evaluateRun(l20Def, won, SCISSORS_A)).toEqual({ result: 'win', reason: 'goal' });
    expect(() => evaluateFail([], [], {})).toThrow();
  });
});

describe('workshop engine rules: goal emission and the win order together', () => {
  const lever = ['lever:tripped', 40] as [string, number];

  it('[AC-06] bells ring but snip comes after the morning bell: fail with the last-rule reason no-goal', () => {
    const events = ev(lever, ['bell:coco:dom940', 100], ['bell:morning:seesaw', 200], ['snip:A', 300]);
    expect(evaluateWin(winWhen, events)).toBe(false);
    expect(evaluateRun(l20Def, events, SCISSORS_A)).toEqual({ result: 'fail', reason: 'no-goal' });
    expect(failReasons[failReasons.length - 1].reason).toBe('no-goal');
  });

  it('[AC-06] goal:morning is not emitted at the morning hit while snip:* has not happened', () => {
    const before = ev(lever, ['bell:coco:dom940', 100]);
    expect(shouldEmitGoal(goal, 'bell:morning:seesaw', before)).toBe(false);
    expect(shouldEmitGoal(goal, 'bell:morning:seesaw', [...before, ...ev(['snip:A', 150])])).toBe(true);
  });

  it('[AC-06] goal:morning is not emitted while bell:coco:dom* has not happened', () => {
    expect(shouldEmitGoal(goal, 'bell:morning:seesaw', ev(lever, ['snip:A', 150]))).toBe(false);
  });

  it('[AC-06] goal fires only on its own trigger and at most once', () => {
    const seen = ev(lever, ['bell:coco:dom940', 100], ['snip:A', 150]);
    expect(shouldEmitGoal(goal, 'bell:coco:dom940', seen)).toBe(false);
    expect(shouldEmitGoal(goal, 'bell:morning:seesaw', seen)).toBe(true);
    expect(shouldEmitGoal(goal, 'bell:morning:seesaw', [...seen, ...ev(['goal:morning', 200])])).toBe(false);
  });

  it('[AC-06] world level: the real L20 world emits goal:morning on the solution, and not when requires can never be met', () => {
    const win = simulate(M, l20Def, SCISSORS_A);
    expect(win.run.result).toBe('win');
    const bell = win.events.find((e) => e.id === 'bell:morning:seesaw')?.step;
    expect(bell).toBeDefined();
    expect(win.events.find((e) => e.id === 'goal:morning')?.step).toBe(bell);

    // Same winning placement, same win rule, but the goal now also requires an event that never happens: no goal event, still a win.
    const gated = { ...l20Def, goal: { ...goal, requires: [...goal.requires, 'never:happens'] } };
    const out = simulate(M, gated, SCISSORS_A);
    expect(out.events.some((e) => e.id === 'goal:morning')).toBe(false);
    expect(out.events.some((e) => e.id === 'bell:morning:seesaw')).toBe(true);
    expect(out.run.result).toBe('win');
  });
});

describe('workshop engine simulate', () => {
  it('[AC-06] rejects a placement naming an undeclared socket, synchronously and before building any world', () => {
    const create = vi.fn(M.Engine.create);
    const spy = { ...M, Engine: { ...M.Engine, create } } as WorkshopMatter;
    expect(() => simulate(spy, l20Def, { 'slot-999': { part: 'domino' } })).toThrow('unknown socket slot-999');
    expect(create).not.toHaveBeenCalled();
    // A declared socket does build (the spy is wired correctly).
    simulate(spy, l20Def, {});
    expect(create).toHaveBeenCalled();
  });

  it('[AC-06] a valid placement returns the run and the events of one complete play', () => {
    const out = simulate(M, l20Def, NO_SCISSORS, { seed: 3, jitter: 2 });
    expect(out.run.state).toBe('ended');
    expect(out.run.result).toBe('fail');
    expect(out.run.reason).toBe('empty-hook');
    expect(out.events.length).toBeGreaterThan(0);
  });
});

describe('workshop engine rules: a fail-rule gap on the live path (Grok #9)', () => {
  afterEach(() => vi.restoreAllMocks());
  const gapDef = {
    winWhen: { all: ['x:never'], order: [] },
    failReasons: [{ reason: 'first', if: 'a:never' }, { reason: 'last-rule', if: 'b:never' }],
  };

  it('[AC-14] evaluateRunSafe returns the LAST rule reason on a gap, calls onGap and logs console.error once; evaluateRun still throws', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onGap = vi.fn();
    expect(evaluateRunSafe(gapDef, [], {}, onGap)).toEqual({ result: 'fail', reason: 'last-rule' });
    expect(onGap).toHaveBeenCalledTimes(1);
    expect(onGap.mock.calls[0][0]).toMatch(/no fail rule matched/);
    expect(err).toHaveBeenCalledTimes(1);
    expect(() => evaluateRun(gapDef, [], {})).toThrow(/no fail rule matched/);
  });

  it('[AC-14] evaluateRunSafe is silent and identical to evaluateRun when a rule matches or the run wins', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onGap = vi.fn();
    const won = ev(['lever:tripped', 60], ['bell:coco:dom940', 100], ['snip:A', 101], ['bell:morning:seesaw', 200]);
    expect(evaluateRunSafe(l20Def, won, SCISSORS_A, onGap)).toEqual(evaluateRun(l20Def, won, SCISSORS_A));
    expect(evaluateRunSafe(l20Def, [], SCISSORS_A, onGap)).toEqual(evaluateRun(l20Def, [], SCISSORS_A));
    expect(onGap).not.toHaveBeenCalled();
    expect(err).not.toHaveBeenCalled();
  });
});

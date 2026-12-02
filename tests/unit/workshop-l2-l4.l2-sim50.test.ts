// Workshop L2 "Par où ?" (docs/specs/workshop-l2-l4.md AC-01): 50 jittered runs per row on the engine, against the notes sim
// (sim/levels.cjs X.L2; results-v5.1.1-ts125.txt: ramp ↘ S1 50/50 0.95 / 0.95 s, ramp ↙ S1 0/50, ramp in S2 0/50).
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';
import { budgetOf, pct, runRow } from './helpers/packSim50';

const def = LEVELS[2];
const report: string[] = [];

describe('workshop L2: 50 jittered runs per row (timeScale 1.25, resolver pin)', () => {
  it('[AC-01] ramp down-right in S1: 50/50 within the 1.5 s budget (sim 0.95 s)', () => {
    const row = runRow(report, def, 'ramp ↘ S1', { S1: { part: 'ramp', variant: 'down-right' } }, 50);
    expect(def.solutions).toContainEqual({ S1: { part: 'ramp', variant: 'down-right' } });
    expect(budgetOf(pct(row.times, 0.95))).toBe(def.timeBudget?.maxSec);
    expect(Math.max(...row.times)).toBeLessThanOrEqual(def.timeBudget?.maxSec ?? 0);
    expect(pct(row.times, 0.5)).toBeGreaterThan(0.7);
    expect(pct(row.times, 0.5)).toBeLessThan(1.2);
  });

  it('[AC-01] ramp down-left in S1: 0/50, every ball ends in the paint pot', () => {
    const row = runRow(report, def, 'ramp ↙ S1', { S1: { part: 'ramp', variant: 'down-left' } }, 0, /^basket:pot:/);
    expect(row.watched).toBe(50);
    expect(row.reasons).toEqual({ pot: 50 });
  });

  it('[AC-01] ramp down-right in S2 and the empty board: 0/50', () => {
    runRow(report, def, 'ramp ↘ S2', { S2: { part: 'ramp', variant: 'down-right' } }, 0);
    runRow(report, def, 'ramp ↙ S2', { S2: { part: 'ramp', variant: 'down-left' } }, 0);
    runRow(report, def, 'empty', {}, 0);
  });

  it('[AC-01] every wrong row of the def is 0/50 and prints the table (for the PR)', () => {
    for (const w of def.wrongRows) expect(report.some((r) => r.startsWith(w.name)), w.name).toBe(true);
    // eslint-disable-next-line no-console
    console.log(`\nL2 50-run table (+-2 px)\n${report.join('\n')}`);
  });
});

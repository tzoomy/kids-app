// Workshop L4 "Le colis de Bruno" (docs/specs/workshop-l2-l4.md AC-03): 50 jittered runs per row on the engine, against the notes sim
// (sim/levels.cjs X.L4; results-v5.1.1-ts125.txt: plank P1 90° 50/50 3.28 / 3.3 s, P2 90° 0/50, P3 90° 0/50, nothing 0/50).
// The plank angle (0-75°) is PR-R's: only the standing (90°) plank is offered in this pack.
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';
import { budgetOf, pct, runRow } from './helpers/packSim50';

const def = LEVELS[4];
const report: string[] = [];

describe('workshop L4: 50 jittered runs per row (timeScale 1.25, resolver pin)', () => {
  it('[AC-03] the standing plank in P1: 50/50 within the 5.0 s budget, the parcel in the basket (sim 3.28 s)', () => {
    const row = runRow(report, def, 'plank P1 90°', { P1: { part: 'plank' } }, 50);
    expect(def.solutions).toContainEqual({ P1: { part: 'plank' } });
    expect(def.goal.id).toBe('goal:basket');
    expect(budgetOf(pct(row.times, 0.95))).toBe(def.timeBudget?.maxSec);
    expect(Math.max(...row.times)).toBeLessThanOrEqual(def.timeBudget?.maxSec ?? 0);
    expect(pct(row.times, 0.5)).toBeGreaterThan(2.9);
    expect(pct(row.times, 0.5)).toBeLessThan(3.7);
  });

  it('[AC-03] the plank in P2 or P3, the ramp in P1 and the empty board: 0/50', () => {
    runRow(report, def, 'plank P2 90°', { P2: { part: 'plank' } }, 0);
    runRow(report, def, 'plank P3 90°', { P3: { part: 'plank' } }, 0);
    runRow(report, def, 'ramp ↙ P1', { P1: { part: 'ramp', variant: 'down-left' } }, 0);
    runRow(report, def, 'empty', {}, 0);
  });

  it('[AC-03] every wrong row of the def is covered and prints the table (for the PR)', () => {
    for (const w of def.wrongRows) expect(report.some((r) => r.startsWith(w.name)), w.name).toBe(true);
    // eslint-disable-next-line no-console
    console.log(`\nL4 50-run table (+-2 px)\n${report.join('\n')}`);
  });
});

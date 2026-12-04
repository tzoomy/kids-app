// Workshop L4 "Le colis de Bruno" (docs/specs/workshop-l2-l4.md AC-03): 50 jittered runs per row on the engine, against the notes sim
// (sim/levels.cjs X.L4; results-v5.1.1-ts125.txt: plank P1 90° 50/50 3.28 / 3.3 s, nothing 0/50). Band 1 split
// (docs/specs/workshop-levels/band-1.md): P2, P3 and the decoy ramp are gone; P1 alone, snap radius 130.
// Also L5 "Le pont" (AC-17, Band 1, same mailroom): the plank laid flat (plankAt 0°) bridges the counter gap.
// The plank angle (0-75°) is PR-R's: only the standing (90°) plank is offered in L4.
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

  it('[AC-03] the empty board: 0/50; the split left one socket (P1, plank only) and one tray part', () => {
    runRow(report, def, 'empty', {}, 0);
    expect(def.placement.sockets.map((s) => [s.id, s.accepts, s.snapRadius])).toEqual([['P1', ['plank'], 130]]);
    expect(def.tray.map((t) => t.part)).toEqual(['plank']);
  });

  it('[AC-03] every wrong row of the def is covered and prints the table (for the PR)', () => {
    for (const w of def.wrongRows) expect(report.some((r) => r.startsWith(w.name)), w.name).toBe(true);
    // eslint-disable-next-line no-console
    console.log(`\nL4 50-run table (+-2 px)\n${report.join('\n')}`);
  });
});

const l5 = LEVELS[5];
const l5Report: string[] = [];

describe('workshop L5 "Le pont": 50 jittered runs per row (timeScale 1.25, resolver pin)', () => {
  it('[AC-17] the plank laid flat (plankAt 0°) over the gap: 50/50 within the budget, the parcel crosses into the basket', () => {
    const row = runRow(l5Report, l5, 'plank G 0°', { G: { part: 'plank' } }, 50);
    expect(l5.solutions).toContainEqual({ G: { part: 'plank' } });
    expect(l5.goal.id).toBe('goal:basket');
    expect(l5.build.some((b) => 'part' in b && b.part.kind === 'plankAt' && b.part.socket === 'G')).toBe(true);
    expect(l5.placement.sockets.find((s) => s.id === 'G')?.snapAngles).toEqual(['0']);
    expect(budgetOf(pct(row.times, 0.95))).toBe(l5.timeBudget?.maxSec);
    expect(Math.max(...row.times)).toBeLessThanOrEqual(l5.timeBudget?.maxSec ?? 0);
  });

  it('[AC-17] the gap left empty: 0/50, the parcel falls into the gap (no-goal)', () => {
    const row = runRow(l5Report, l5, 'empty', {}, 0);
    expect(row.reasons).toEqual({ 'no-goal': 50 });
  });

  it('[AC-17] every wrong row of the def is covered and prints the table (for the PR)', () => {
    for (const w of l5.wrongRows) expect(l5Report.some((r) => r.startsWith(w.name)), w.name).toBe(true);
    // eslint-disable-next-line no-console
    console.log(`\nL5 50-run table (+-2 px)\n${l5Report.join('\n')}`);
  });
});

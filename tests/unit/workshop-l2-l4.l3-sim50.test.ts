// Workshop L3 "La tour en zigzag" (docs/specs/workshop-l2-l4.md AC-02): 50 jittered runs per row on the engine, against the notes sim
// (sim/levels.cjs X.L3, bell (740,630) v5.1; results-v5.1.1-ts125.txt: A flipped ↘ 50/50 1.65 / 1.7 s, A ↙ 0/50, C 0/50, empty 0/50).
// Also L6 "Le chapeau du boulanger" (AC-18, Band 1 recap): a single-ramp bakery path (chute, hint socket A, paint pot, bell; no fixed
// ramp B), sockets mode, ramp (arrives ↙, tap flips) + plank decoy.
import { describe, expect, it } from 'vitest';
import { resolveSocketDrop } from '../../src/games/mysteryEgg/workshop/engine/placement/sockets';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';
import { budgetOf, pct, runRow } from './helpers/packSim50';

const def = LEVELS[3];
const report: string[] = [];

describe('workshop L3: 50 jittered runs per row (timeScale 1.25, resolver pin)', () => {
  it('[AC-02] ramp flipped down-right in A: 50/50 within the 3.0 s budget (sim 1.65 s)', () => {
    const row = runRow(report, def, 'ramp ↘ A', { A: { part: 'ramp', variant: 'down-right' } }, 50);
    expect(def.solutions).toContainEqual({ A: { part: 'ramp', variant: 'down-right' } });
    expect(budgetOf(pct(row.times, 0.95))).toBe(def.timeBudget?.maxSec);
    expect(Math.max(...row.times)).toBeLessThanOrEqual(def.timeBudget?.maxSec ?? 0);
    expect(pct(row.times, 0.5)).toBeGreaterThan(1.3);
    expect(pct(row.times, 0.5)).toBeLessThan(2.0);
  });

  it('[AC-02] ramp down-left in A (as it arrives): 0/50, every ball ends in the paint pot', () => {
    const row = runRow(report, def, 'ramp ↙ A', { A: { part: 'ramp', variant: 'down-left' } }, 0, /^basket:pot:/);
    expect(row.watched).toBe(50);
  });

  it('[AC-02] ramp in C (either facing) and the empty board: 0/50', () => {
    runRow(report, def, 'ramp ↘ C', { C: { part: 'ramp', variant: 'down-right' } }, 0);
    runRow(report, def, 'ramp ↙ C', { C: { part: 'ramp', variant: 'down-left' } }, 0);
    runRow(report, def, 'empty', {}, 0);
  });

  it('[AC-02] every wrong row of the def is covered and prints the table (for the PR)', () => {
    for (const w of def.wrongRows) expect(report.some((r) => r.startsWith(w.name)), w.name).toBe(true);
    // eslint-disable-next-line no-console
    console.log(`\nL3 50-run table (+-2 px)\n${report.join('\n')}`);
  });
});

const l6 = LEVELS[6];
const l6Report: string[] = [];

describe('workshop L6 "Le chapeau du boulanger": 50 jittered runs per row (timeScale 1.25, resolver pin)', () => {
  it('[AC-18] ramp flipped down-right in A: 50/50 within the budget', () => {
    const row = runRow(l6Report, l6, 'ramp ↘ A', { A: { part: 'ramp', variant: 'down-right' } }, 50);
    expect(l6.solutions).toEqual([{ A: { part: 'ramp', variant: 'down-right' } }]);
    expect(budgetOf(pct(row.times, 0.95))).toBe(l6.timeBudget?.maxSec);
    expect(Math.max(...row.times)).toBeLessThanOrEqual(l6.timeBudget?.maxSec ?? 0);
  });

  it('[AC-18] ramp down-left in A (as it arrives): 0/50, every ball ends in the paint pot; the empty board: 0/50', () => {
    const row = runRow(l6Report, l6, 'ramp ↙ A', { A: { part: 'ramp', variant: 'down-left' } }, 0, /^basket:pot:/);
    expect(row.watched).toBe(50);
    runRow(l6Report, l6, 'empty', {}, 0);
  });

  it('[AC-18] the plank decoy dropped on A springs back (wrong-part); the ramp snaps there; the reward is the baker hat', () => {
    const A = l6.placement.sockets.find((s) => s.id === 'A');
    expect(l6.placement.mode).toBe('sockets');
    expect(l6.tray.map((t) => [t.part, t.flip])).toEqual([['ramp', 'tap'], ['plank', 'none']]);
    expect(resolveSocketDrop('plank', A?.at ?? { x: 0, y: 0 }, new Set(), l6.placement.sockets)).toEqual({ accepted: false, reason: 'wrong-part' });
    expect(resolveSocketDrop('ramp', A?.at ?? { x: 0, y: 0 }, new Set(), l6.placement.sockets)).toMatchObject({ accepted: true, socketId: 'A' });
    expect((l6.decor.scene as { reward?: { art: string } }).reward).toEqual({ art: 'prop-baker-hat' });
  });

  it('[AC-18] every wrong row of the def is covered and prints the table (for the PR)', () => {
    for (const w of l6.wrongRows) expect(l6Report.some((r) => r.startsWith(w.name)), w.name).toBe(true);
    // eslint-disable-next-line no-console
    console.log(`\nL6 50-run table (+-2 px)\n${l6Report.join('\n')}`);
  });
});

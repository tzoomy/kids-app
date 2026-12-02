// Shared 50-run table for the Workshop level packs (docs/specs/workshop-l2-l4.md AC-01..AC-03): seeds 1-50, +-2 px jitter, the live
// physics (timeScale 1.25 + the resolver pin) through the engine's `simulate`, row by row against workshop-v5-notes
// sim/results-v5.1.1-ts125.txt. Win time = the goal event's step / 60 (the sim's `t`, real seconds at 60 fps).
import { expect } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import type { LevelDef, Placement } from '../../../src/games/mysteryEgg/workshop/engine/levelDef';
import type { WorkshopMatter } from '../../../src/games/mysteryEgg/workshop/engine/matter';
import { simulate } from '../../../src/games/mysteryEgg/workshop/engine/simulate';

const Matter = MatterModule as unknown as WorkshopMatter;
export const N = 50;

export interface Row {
  wins: number;
  times: number[];
  reasons: Record<string, number>;
  /** Runs whose events matched `watch` (e.g. the ball in the pot). */
  watched: number;
}

export function table(def: LevelDef, placement: Placement, watch?: RegExp): Row {
  const row: Row = { wins: 0, times: [], reasons: {}, watched: 0 };
  for (let seed = 1; seed <= N; seed++) {
    const out = simulate(Matter, def, placement, { seed, jitter: 2 });
    row.reasons[out.run.reason ?? '-'] = (row.reasons[out.run.reason ?? '-'] ?? 0) + 1;
    if (watch && out.events.some((e) => watch.test(e.id))) row.watched++;
    if (out.run.result === 'win') {
      row.wins++;
      row.times.push((out.events.find((e) => e.id === def.goal.id)?.step ?? NaN) / 60);
    }
  }
  return row;
}

export const pct = (xs: number[], p: number): number => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))];

/** The AC time of a level: 1.5 x p95, rounded UP to 0.5 s (notes §1.9). */
export const budgetOf = (p95: number): number => Math.ceil(p95 * 1.5 * 2) / 2;

export function runRow(report: string[], def: LevelDef, name: string, placement: Placement, expectedWins: number, watch?: RegExp): Row {
  const row = table(def, placement, watch);
  const t = row.times.length ? `${pct(row.times, 0.5).toFixed(2)} / ${pct(row.times, 0.95).toFixed(2)} s` : '-';
  report.push(`${name.padEnd(28)} ${String(row.wins).padStart(2)}/${N}  median/p95 ${t}  ${JSON.stringify(row.reasons)}${watch ? `  watched ${row.watched}/${N}` : ''}`);
  expect(row.wins, name).toBe(expectedWins);
  return row;
}

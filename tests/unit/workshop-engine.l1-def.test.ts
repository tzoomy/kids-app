// Workshop engine P2 Task 4: the L1 LevelDef run through WorkshopWorld reproduces the frozen Machine golden, row by row.
// The golden JSON (__golden__/workshop-l1.machine.json) is frozen: this file only reads it.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Placement } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';
import { l1Def } from '../../src/games/mysteryEgg/workshop/levels/l1';
import { RAMP_SLOT } from '../../src/games/mysteryEgg/layout';
import { simulateL1 } from './helpers/l1Sim';

interface GoldenRow {
  name: string;
  opts: { rampPlaced: boolean; timeScale?: number; ballOffset?: { x: number; y: number }; rampOffset?: { x: number; y: number }; rampAt?: { x: number; y: number }; angle?: number };
  result: { status: 'success' } | { status: 'fail'; reason: string };
  steps: number;
  final: { x: number; y: number };
  path: Array<{ step: number; x: number; y: number }>;
}

const golden = JSON.parse(readFileSync(resolve(__dirname, '__golden__/workshop-l1.machine.json'), 'utf8')) as { rows: GoldenRow[] };

function placementFor(o: GoldenRow['opts']): Placement {
  if (!o.rampPlaced) return {};
  const at = o.rampAt ?? { x: RAMP_SLOT.x + (o.rampOffset?.x ?? 0), y: RAMP_SLOT.y + (o.rampOffset?.y ?? 0) };
  return { 'ramp-slot': { part: 'ramp', at, angle: o.angle ?? 0 } };
}

describe('workshop L1 def (engine leg of the golden)', () => {
  it('[AC-23] the L1 def reproduces the frozen golden through WorkshopWorld', () => {
    expect(golden.rows.length).toBe(76);
    for (const row of golden.rows) {
      const got = simulateL1(placementFor(row.opts), { ballOffset: row.opts.ballOffset, timeScale: row.opts.timeScale });
      const result = got.result === 'win' ? { status: 'success' } : { status: 'fail', reason: got.reason };
      expect(result, `${row.name} result`).toEqual(row.result);
      expect(got.steps, `${row.name} steps`).toBe(row.steps);
      expect(got.final, `${row.name} final`).toEqual(row.final);
      expect(got.path, `${row.name} path`).toEqual(row.path);
    }
  });

  it('[AC-23] the L1 def is registered and validated at load', () => {
    expect(LEVELS[1]).toBe(l1Def);
    expect(l1Def.markerBand).toBe('early');
    expect(l1Def.placement.mode).toBe('free');
    expect(l1Def.solutions).toEqual([{ 'ramp-slot': { part: 'ramp', at: { x: RAMP_SLOT.x, y: RAMP_SLOT.y } } }]);
  });
});

// Workshop engine P2 Task 4: the L1 LevelDef run through WorkshopWorld reproduces the frozen Machine golden, row by row.
// The golden JSON (__golden__/workshop-l1.machine.json) is frozen: this file only reads it.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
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

const GOLDEN_PATH = resolve(__dirname, '__golden__/workshop-l1.machine.json');
const golden = JSON.parse(readFileSync(GOLDEN_PATH, 'utf8')) as { rows: GoldenRow[] };
/** sha256 of the frozen golden file (recorded once from the legacy Machine in P2 T1; Machine was retired in P2 T7, so it can never be re-recorded). */
const GOLDEN_SHA256 = '57e941e74e6ee10934d6b532f3f4b4fea7d79ebb80d024c5684c031a8c8f3792';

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

  it('[AC-23] the L1 golden file is frozen', () => {
    expect(createHash('sha256').update(readFileSync(GOLDEN_PATH)).digest('hex')).toBe(GOLDEN_SHA256);
    expect(golden.rows).toHaveLength(76);
  });

  it('[AC-23] the golden covers success and every fail reason, and its angle-15 rows win', () => {
    const outcomes = new Set(golden.rows.map((r) => (r.result.status === 'fail' ? r.result.reason : r.result.status)));
    expect([...outcomes].sort()).toEqual(['at-rest', 'out-of-bounds', 'success', 'timeout']);
    for (const row of golden.rows.filter((r) => r.name.startsWith('angle15:win'))) expect(row.result, row.name).toEqual({ status: 'success' });
    for (const reason of ['out-of-bounds', 'at-rest', 'timeout']) {
      expect(golden.rows.find((r) => r.name === `fail:${reason}`)?.result, reason).toEqual({ status: 'fail', reason });
    }
  });

  it('[AC-23] Machine is retired: machine.ts is gone and no file under src/ imports a machine module', () => {
    const root = resolve(__dirname, '../../src');
    expect(existsSync(join(root, 'games/mysteryEgg/machine.ts'))).toBe(false);
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (e.isDirectory()) walk(join(dir, e.name));
        else if (/\.(ts|tsx)$/.test(e.name)) files.push(join(dir, e.name));
      }
    };
    walk(root);
    expect(files.length).toBeGreaterThan(50);
    const importsMachine = /from\s+'[^']*\/machine'/;
    expect(importsMachine.test("import { Machine } from './machine';")).toBe(true); // mutation proof: the scan sees a machine import
    for (const f of files) expect(importsMachine.test(readFileSync(f, 'utf8')), f).toBe(false);
  });

  it('[AC-23] the L1 def is registered and validated at load', () => {
    expect(LEVELS[1]).toBe(l1Def);
    expect(l1Def.markerBand).toBe('early');
    expect(l1Def.placement.mode).toBe('free');
    expect(l1Def.solutions).toEqual([{ 'ramp-slot': { part: 'ramp', at: { x: RAMP_SLOT.x, y: RAMP_SLOT.y } } }]);
  });
});

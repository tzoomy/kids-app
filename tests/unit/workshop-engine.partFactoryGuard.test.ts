import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PART_FACTORIES, partFactory } from '../../src/games/mysteryEgg/workshop/parts';
import type { PartFactory } from '../../src/games/mysteryEgg/workshop/engine/partTypes';
import { snapshotPartFactories, usePartFactory } from './helpers/partFactoryGuard';

// Never built: the tests only look at which function the registry holds.
const stub = (tag: string): PartFactory<any> => (() => { throw new Error(tag); }) as unknown as PartFactory<any>;

const atLoad = snapshotPartFactories();
const originalZone = partFactory('zone');
const originalRamp = partFactory('ramp');

const TESTS_ROOT = path.resolve(__dirname, '..');
const ALLOWED = new Set([
  path.resolve(__dirname, 'helpers/partFactoryGuard.ts'),
  path.resolve(__dirname, 'workshop-engine.partFactoryGuard.test.ts'),
]);

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (name === 'node_modules') return [];
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

describe('[AC-20] part-factory restore guard', () => {
  it('[AC-20] first test swaps and removes factories through the helper and does not restore by hand', () => {
    usePartFactory('zone', stub('probe'));
    usePartFactory('ramp', undefined);
    expect(partFactory('zone')).not.toBe(originalZone);
    expect(partFactory('ramp')).toBeUndefined();
  });

  it('[AC-20] the next test sees the original factories and an unchanged registry', () => {
    expect(partFactory('zone')).toBe(originalZone);
    expect(partFactory('ramp')).toBe(originalRamp);
    expect(snapshotPartFactories()).toEqual(atLoad);
    expect(Object.keys(PART_FACTORIES).sort()).toEqual(Object.keys(atLoad).sort());
  });

  it('[AC-20] a throwing test body is restored too, and nested swaps of one kind unwind in reverse order', () => {
    const a = stub('a');
    const b = stub('b');
    expect(() => {
      usePartFactory('zone', a);
      usePartFactory('zone', b);
      expect(partFactory('zone')).toBe(b);
      throw new Error('test body failed');
    }).toThrow('test body failed');
    // The afterEach has not run yet inside this test; the follow-up test asserts the unwind.
  });

  it('[AC-20] after the throwing test the registry is back (reverse-order unwind)', () => {
    expect(partFactory('zone')).toBe(originalZone);
    expect(snapshotPartFactories()).toEqual(atLoad);
  });

  it('[AC-20] no test calls setPartFactory directly (only the helper and this file may)', () => {
    const offenders = walk(TESTS_ROOT)
      .filter((f) => /\.(ts|tsx|js|mjs)$/.test(f) && !ALLOWED.has(f))
      .filter((f) => /\bsetPartFactory\s*\(/.test(readFileSync(f, 'utf8')))
      .map((f) => path.relative(TESTS_ROOT, f));
    expect(offenders).toEqual([]);
  });
});

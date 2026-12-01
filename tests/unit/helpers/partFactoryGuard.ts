import { afterEach } from 'vitest';
import { PART_FACTORIES, setPartFactory } from '../../../src/games/mysteryEgg/workshop/parts';
import type { PartKind } from '../../../src/games/mysteryEgg/workshop/engine/partTypes';

type Factory = Parameters<typeof setPartFactory>[1];

const pending: Array<() => void> = [];

/**
 * Swaps (or, with undefined, removes) a part factory for the rest of the current test and
 * restores it in an afterEach registered by importing this module, so a throwing test body
 * can never leak a swapped registry into the next test. Tests must not call setPartFactory
 * directly (the AC-20 source scan enforces it).
 */
export function usePartFactory(kind: PartKind, factory: Factory): void {
  pending.push(setPartFactory(kind, factory));
}

/** Runs every pending restore, newest first. Exported for the guard test; afterEach calls it. */
export function restorePartFactories(): void {
  while (pending.length > 0) pending.pop()!();
}

/** A shallow copy of the registry, to compare with after a test. */
export function snapshotPartFactories(): typeof PART_FACTORIES {
  return { ...PART_FACTORIES };
}

// Registered in the importing test file's scope (vitest evaluates this module per file).
afterEach(restorePartFactories);

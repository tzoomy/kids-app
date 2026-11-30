// Part registry: kind → factory. Task 4 registers `ball`; batch A (Task 5) and batch B (Task 8) add the rest.
// The world throws for a kind with no factory. Pure TS, no Phaser.
import type { PartFactory, PartKind } from '../engine/partTypes';
import { ballFactory } from './ball';

/** Each factory validates its own params, so the registry erases P. */
type AnyFactory = PartFactory<any>;

export const PART_FACTORIES: Partial<Record<PartKind, AnyFactory>> = {
  ball: ballFactory,
};

export function partFactory(kind: PartKind): AnyFactory | undefined {
  return PART_FACTORIES[kind];
}

/** Replaces (or, with undefined, removes) a kind's factory; returns a function that restores the previous one. For tests. */
export function setPartFactory(kind: PartKind, factory: AnyFactory | undefined): () => void {
  const prev = PART_FACTORIES[kind];
  const put = (f: AnyFactory | undefined): void => {
    if (f) PART_FACTORIES[kind] = f;
    else delete PART_FACTORIES[kind];
  };
  put(factory);
  return () => { put(prev); };
}

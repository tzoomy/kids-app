// Part registry: kind → factory. Task 4 registers `ball`; batch A (Task 5, the L20 kinds) is below; batch B (Task 8) adds the rest.
// The world throws for a kind with no factory. Pure TS, no Phaser.
import type { PartFactory, PartKind } from '../engine/partTypes';
import { ballFactory } from './ball';
import { balloonFactory } from './balloon';
import { basketFactory } from './basket';
import { bookFactory } from './book';
import { catapultFactory } from './catapult';
import { dominoRowFactory } from './dominoRow';
import { fanFactory } from './fan';
import { heavyBallFactory } from './heavyBall';
import { leverFactory } from './lever';
import { pulleyFactory } from './pulley';
import { plankAtFactory, plankFootFactory, plankHingeFactory } from './plank';
import { rampFactory } from './ramp';
import { ropeFactory } from './rope';
import { seesawFactory } from './seesaw';
import { springFactory } from './spring';
import { pegFactory, tippingTrayFactory } from './tippingTray';
import { zoneFactory } from './zone';

/** Each factory validates its own params, so the registry erases P. */
type AnyFactory = PartFactory<any>;

export const PART_FACTORIES: Partial<Record<PartKind, AnyFactory>> = {
  ball: ballFactory,
  ramp: rampFactory,
  dominoRow: dominoRowFactory,
  seesaw: seesawFactory,
  heavyBall: heavyBallFactory,
  rope: ropeFactory,
  lever: leverFactory,
  // batch B (Task 8: notes-sim ports, no live level yet)
  basket: basketFactory,
  zone: zoneFactory,
  spring: springFactory,
  balloon: balloonFactory,
  catapult: catapultFactory,
  plankAt: plankAtFactory,
  plankFoot: plankFootFactory,
  plankHinge: plankHingeFactory,
  book: bookFactory,
  pulley: pulleyFactory,
  tippingTray: tippingTrayFactory,
  peg: pegFactory,
  fan: fanFactory,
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

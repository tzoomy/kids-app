// Workshop engine: which bodies are "balls" (the notes sim's `this.balls` list: lib4 ball() and heavyBall() push to it).
// The spring and the basket test only balls; the pulley reads the ball kind (levels.cjs L16/L19 `DOTS[kind]`). Side data in a
// WeakMap, so marking a body changes nothing in Matter (no physics, no goldens). Pure TS, no Phaser.
import type { WorkshopBody } from './matter';
import type { BallKind } from './materials';

export interface BallInfo {
  /** The radius the sim stores as `b.r` (the spring contact test reads it). */
  readonly r: number;
  /** Set by the `ball` part only (heavyBall bodies have no kind, so they never drive a pulley). */
  readonly kind?: BallKind;
}

const BALLS = new WeakMap<object, BallInfo>();

export function markBall(body: WorkshopBody, info: BallInfo): void {
  BALLS.set(body, info);
}

export function ballInfo(body: WorkshopBody): BallInfo | undefined {
  return BALLS.get(body);
}

/** The balls in `Composite.allBodies` order, which is creation order for top-level bodies (= the sim's `this.balls` order). */
export function ballsIn(bodies: readonly WorkshopBody[]): WorkshopBody[] {
  return bodies.filter((b) => BALLS.has(b));
}

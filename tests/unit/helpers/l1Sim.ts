// L1 sim helper: runs the L1 LevelDef through WorkshopWorld (real Matter) and reports the golden's row shape (Task 4 of the engine P2 plan).
// Placement: {} = no ramp; { 'ramp-slot': { part: 'ramp', at, angle } } = a ramp at a free pose. The ball offset clones the def with the start ball moved.
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import type { LevelDef, Placement } from '../../../src/games/mysteryEgg/workshop/engine/levelDef';
import type { WorkshopMatter } from '../../../src/games/mysteryEgg/workshop/engine/matter';
import { WorkshopWorld } from '../../../src/games/mysteryEgg/workshop/engine/world';
import { l1Def } from '../../../src/games/mysteryEgg/workshop/levels/l1';

const Matter = MatterModule as unknown as WorkshopMatter;

export interface L1SimOpts {
  /** Ball offset from the shelf spot (px). */
  ballOffset?: { x: number; y: number };
  /** Engine timeScale (default the engine's 1.25). */
  timeScale?: number;
  /** Seeded jitter; default none (def.run.jitterDefault 0). */
  seed?: number;
  jitter?: number;
  /** Sample the ball path every this many steps (default 10, the golden's). */
  sampleEvery?: number;
  /** The def to run (default l1Def). */
  def?: LevelDef;
}

export interface L1SimResult {
  result: 'win' | 'fail';
  reason: string;
  steps: number;
  final: { x: number; y: number };
  path: Array<{ step: number; x: number; y: number }>;
}

const r3 = (n: number): number => Math.round(n * 1000) / 1000;

/** The L1 def with the start ball moved by `offset` (a clone; the shared def is never touched). */
export function l1DefWithBallOffset(def: LevelDef, offset: { x: number; y: number }): LevelDef {
  const clone = structuredClone(def);
  const p = clone.start.part.params as { x: number; y: number };
  p.x += offset.x;
  p.y += offset.y;
  return clone;
}

/** One complete Play of L1; `final`, `path` rounded to 1e-3 like the golden. */
export function simulateL1(placement: Placement, opts: L1SimOpts = {}): L1SimResult {
  const base = opts.def ?? l1Def;
  const def = opts.ballOffset ? l1DefWithBallOffset(base, opts.ballOffset) : base;
  const world = new WorkshopWorld(Matter, def, placement, { timeScale: opts.timeScale, seed: opts.seed, jitter: opts.jitter, strictRules: true });
  world.release();
  const ball = world.handle(def.start.part.id).bodies.ball;
  const every = opts.sampleEvery ?? 10;
  const path: L1SimResult['path'] = [];
  let last = { x: ball.position.x, y: ball.position.y };
  let steps = 0;
  while (world.run.state === 'running') {
    world.step();
    steps = world.run.endStep ?? steps + 1;
    last = { x: ball.position.x, y: ball.position.y };
    if (steps % every === 0) path.push({ step: steps, x: r3(last.x), y: r3(last.y) });
  }
  const { result, reason } = world.run;
  world.destroy();
  if (!result || !reason) throw new Error('simulateL1: the run ended without a result');
  return { result, reason, steps, final: { x: r3(last.x), y: r3(last.y) }, path };
}

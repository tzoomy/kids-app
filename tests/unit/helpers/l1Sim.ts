// L1 sim helper: runs the L1 LevelDef through WorkshopWorld (real Matter) and reports the golden's row shape (Task 4 of the engine P2 plan).
// Placement: {} = no ramp; { 'ramp-slot': { part: 'ramp', at, angle } } = a ramp at a free pose. The ball offset clones the def with the start ball moved.
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import type { LevelDef, Placement } from '../../../src/games/mysteryEgg/workshop/engine/levelDef';
import type { WorkshopMatter } from '../../../src/games/mysteryEgg/workshop/engine/matter';
import { WorkshopWorld } from '../../../src/games/mysteryEgg/workshop/engine/world';
import { l1Def, l1Placement } from '../../../src/games/mysteryEgg/workshop/levels/l1';
import { BELL, RAMP_SLOT } from '../../../src/games/mysteryEgg/layout';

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

// ---- Machine-shaped helpers (P2 T7): what `Machine` / `simulateRun` gave the L1 tests, now on the engine ---------------------------

/** `simulateRun`'s result shape, kept so the migrated assertions read the same (`{ status: 'success' }` / `{ status: 'fail', reason }`). */
export type L1RunResult = { status: 'success' } | { status: 'fail'; reason: string };

export interface L1RunOpts {
  rampPlaced: boolean;
  /** Engine timeScale (default the certified 1.25). */
  timeScale?: number;
  ballOffset?: { x: number; y: number };
  /** Ramp offset from the slot centre. */
  rampOffset?: { x: number; y: number };
  /** Ramp pose (art centre, board px); wins over `rampOffset`. */
  rampAt?: { x: number; y: number };
  /** Ramp angle, degrees clockwise about the art centre (default 0). */
  angle?: number;
}

/** The Placement of a `simulateRun`-style option set: no ramp, or the ramp at `rampAt` / slot + `rampOffset`, turned by `angle`. */
export function l1PlacementFor(o: Pick<L1RunOpts, 'rampPlaced' | 'rampAt' | 'rampOffset' | 'angle'>): Placement {
  if (!o.rampPlaced) return {};
  const at = o.rampAt ?? { x: RAMP_SLOT.x + (o.rampOffset?.x ?? 0), y: RAMP_SLOT.y + (o.rampOffset?.y ?? 0) };
  return l1Placement(at, o.angle ?? 0);
}

export const toRunResult = (sim: Pick<L1SimResult, 'result' | 'reason'>): L1RunResult => (sim.result === 'win' ? { status: 'success' } : { status: 'fail', reason: sim.reason });

/** `simulateRun` on the engine: one complete Play, `{ result, steps, final }`. */
export function simulateL1Run(o: L1RunOpts): { result: L1RunResult; steps: number; final: { x: number; y: number } } {
  const sim = simulateL1(l1PlacementFor(o), { ballOffset: o.ballOffset, timeScale: o.timeScale, sampleEvery: Number.MAX_SAFE_INTEGER });
  return { result: toRunResult(sim), steps: sim.steps, final: sim.final };
}

export interface L1Sample {
  step: number;
  x: number;
  y: number;
  speed: number;
  bellDistance: number;
}

/** One L1 world to step by hand (the old `Machine` use): build, `launch()` (= Play), `step()` one fixed step, read the ball and the ramp. */
export class L1Board {
  readonly world: WorkshopWorld;
  readonly ball: { position: { x: number; y: number }; speed: number };
  private steps = 0;

  constructor(placement: Placement, opts: { ballOffset?: { x: number; y: number }; timeScale?: number } = {}) {
    const def = opts.ballOffset ? l1DefWithBallOffset(l1Def, opts.ballOffset) : l1Def;
    this.world = new WorkshopWorld(Matter, def, placement, { timeScale: opts.timeScale, strictRules: true });
    this.ball = this.world.handle(def.start.part.id).bodies.ball;
  }

  /** Play: the ball gets its push and the run starts. */
  launch(): void {
    this.world.release();
  }

  /** One fixed step; null once the run has ended (or before `launch()`). The sample is the ball after the step. */
  step(): L1Sample | null {
    if (this.world.run.state !== 'running') return null;
    this.world.step();
    this.steps++;
    const { x, y } = this.ball.position;
    return { step: this.steps, x, y, speed: this.ball.speed, bellDistance: Math.hypot(x - BELL.x, y - BELL.y) };
  }

  get won(): boolean {
    return this.world.run.result === 'win';
  }

  /** World vertices of the ramp body (empty when no ramp is placed). */
  rampVertices(): Array<{ x: number; y: number }> {
    let body: { vertices: Array<{ x: number; y: number }> };
    try {
      body = this.world.handle('ramp').bodies.ramp as unknown as typeof body;
    } catch {
      return [];
    }
    return body.vertices.map((v) => ({ x: v.x, y: v.y }));
  }

  dispose(): void {
    this.world.destroy();
  }
}

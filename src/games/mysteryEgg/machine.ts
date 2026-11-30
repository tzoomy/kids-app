// Mystery Egg physics: builds the mission-1.1 board on a Matter engine and steps it at a fixed 60 Hz.
// Pure TS: the Matter library is passed in (Phaser's bundled build in the scene, the same build headless in tests).
// Spec: docs/specs/mystery-egg.md (AC-09).
import { BALL, BELL, FLOOR, LAUNCH_SPEED, PIT_WALL, RAMP_POLY, RAMP_SLOT, RIGHT_WALL, SHELF, TABLE } from './layout';
import { PHYSICS_TIME_SCALE, applyPhysicsConfig, withResolverPin } from './physicsConfig';
import { RUN_TIMEOUT_STEPS, RunWatcher, STEP_MS, type RunResult, type RunSample, type RunWatcherConfig } from './run';

/** The few Matter calls this module uses, so it needs neither Phaser nor the matter-js typings. */
export interface MBody {
  position: { x: number; y: number };
  speed: number;
  angle: number;
  vertices: Array<{ x: number; y: number }>;
}
export interface MEngine {
  world: unknown;
  timing: { timeScale: number };
}
export interface MatterLib {
  Resolver?: Partial<Record<'_restingThresh' | '_restingThreshTangent' | '_positionDampen' | '_positionWarming' | '_frictionNormalMultiplier', number>>;
  Engine: { create(opts?: object): MEngine; update(engine: MEngine, delta?: number): void };
  Bodies: {
    circle(x: number, y: number, r: number, opts?: object): MBody;
    rectangle(x: number, y: number, w: number, h: number, opts?: object): MBody;
    fromVertices(x: number, y: number, vertexSets: Array<Array<{ x: number; y: number }>>, opts?: object): MBody;
  };
  Vertices: { centre(vertices: Array<{ x: number; y: number }>): { x: number; y: number } };
  Body: {
    setPosition(b: MBody, p: { x: number; y: number }): void;
    setVelocity(b: MBody, v: { x: number; y: number }): void;
    setAngularVelocity(b: MBody, v: number): void;
    setAngle(b: MBody, a: number): void;
  };
  Composite: { add(world: unknown, body: MBody): void; remove(world: unknown, body: MBody): void };
}

export interface Offset {
  x: number;
  y: number;
}

const STATIC = { isStatic: true, friction: 0.05, restitution: 0 };
const BALL_OPTS = { restitution: 0.1, friction: 0.02, frictionStatic: 0.05, frictionAir: 0.002, density: 0.002, label: 'ball' };

export const RUN_WATCHER_CONFIG: RunWatcherConfig = {
  reach: BALL.radius + BELL.radius,
  // maxY: below the table (y 540) the ball has fallen into the pit under the shelf, so the failed run ends early.
  bounds: { minX: -100, maxX: 1380, maxY: 620 },
  restSpeed: 0.08,
  restSteps: 45,
  timeoutSteps: RUN_TIMEOUT_STEPS,
};

/** The board on one engine. The ramp body exists only while a ramp is placed on the board (anywhere legal; `placeRampAt`), as a static body at its pose. */
export class Machine {
  readonly ball: MBody;
  private ramp: MBody | null = null;
  private readonly scenery: MBody[] = [];
  private steps = 0;

  constructor(
    private readonly M: MatterLib,
    private readonly engine: MEngine,
    ballOffset: Offset = { x: 0, y: 0 },
    timeScale: number = PHYSICS_TIME_SCALE,
  ) {
    const { Bodies, Composite } = M;
    applyPhysicsConfig(engine, timeScale);
    const shelf = Bodies.rectangle(SHELF.x, SHELF.y, SHELF.w, SHELF.h, STATIC);
    M.Body.setAngle(shelf, SHELF.angle);
    this.scenery.push(
      shelf,
      Bodies.rectangle(TABLE.x, TABLE.y, TABLE.w, TABLE.h, STATIC),
      Bodies.rectangle(RIGHT_WALL.x, RIGHT_WALL.y, RIGHT_WALL.w, RIGHT_WALL.h, STATIC),
      Bodies.rectangle(FLOOR.x, FLOOR.y, FLOOR.w, FLOOR.h, STATIC),
      Bodies.rectangle(PIT_WALL.x, PIT_WALL.y, PIT_WALL.w, PIT_WALL.h, STATIC),
    );
    for (const b of this.scenery) Composite.add(engine.world, b);
    this.ball = Bodies.circle(BALL.x + ballOffset.x, BALL.y + ballOffset.y, BALL.radius, BALL_OPTS);
    Composite.add(engine.world, this.ball);
    this.ballOffset = ballOffset;
    this.freeze();
  }

  private readonly ballOffset: Offset;
  /** Parked until Play: gravity must not move the ball before the child presses Play. */
  private parked = true;
  private parkedAt: Offset = { x: 0, y: 0 };

  private freeze(): void {
    this.parked = true;
    this.parkedAt = { x: BALL.x + this.ballOffset.x, y: BALL.y + this.ballOffset.y };
  }

  get rampPlaced(): boolean {
    return this.ramp !== null;
  }

  /** Puts the ramp into the slot (offset from the slot centre). Idempotent. Kept for the slot snap and the jitter tests. */
  placeRamp(offset: Offset = { x: 0, y: 0 }): void {
    this.placeRampAt({ x: RAMP_SLOT.x + offset.x, y: RAMP_SLOT.y + offset.y });
  }

  /**
   * Puts the ramp at a pose (the art centre, board px) turned by `angleDeg` (clockwise, about the art centre; default 0 = the
   * arrival pose): a static body from then on. Idempotent while one is placed.
   */
  placeRampAt(pose: Offset = RAMP_SLOT, angleDeg = 0): void {
    if (this.ramp) return;
    const { Bodies, Vertices, Composite } = this.M;
    // The wedge is a convex polygon around the pose, turned about the art centre like the art and the legality shape. fromVertices
    // puts the body's centre of mass at the given position, so we pass the pose + the polygon's centroid and the vertices land on
    // pose + the turned RAMP_POLY.
    const rad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const verts = RAMP_POLY.map((p) => (angleDeg === 0 ? { ...p } : { x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos }));
    const com = Vertices.centre(verts);
    this.ramp = Bodies.fromVertices(pose.x + com.x, pose.y + com.y, [verts], STATIC);
    Composite.add(this.engine.world, this.ramp);
  }

  /** World vertices of the placed ramp (empty when none is placed). */
  rampVertices(): Array<{ x: number; y: number }> {
    return this.ramp ? this.ramp.vertices.map((v) => ({ x: v.x, y: v.y })) : [];
  }

  removeRamp(): void {
    if (!this.ramp) return;
    this.M.Composite.remove(this.engine.world, this.ramp);
    this.ramp = null;
  }

  /** Back to the shelf, at rest. Placed parts stay. */
  resetBall(): void {
    const { Body } = this.M;
    Body.setPosition(this.ball, { x: BALL.x + this.ballOffset.x, y: BALL.y + this.ballOffset.y });
    Body.setVelocity(this.ball, { x: 0, y: 0 });
    Body.setAngularVelocity(this.ball, 0);
    this.steps = 0;
    this.freeze();
  }

  /** Play: the ball gets its small push and the clock starts. */
  launch(): void {
    this.parked = false;
    this.steps = 0;
    this.M.Body.setVelocity(this.ball, { x: LAUNCH_SPEED, y: 0 });
  }

  /** One fixed step. While parked the ball is held on the shelf and the sample reports a standing ball. */
  step(): RunSample {
    if (this.parked) {
      this.M.Body.setPosition(this.ball, this.parkedAt);
      this.M.Body.setVelocity(this.ball, { x: 0, y: 0 });
      return this.sample(0);
    }
    withResolverPin(this.M, () => this.M.Engine.update(this.engine, STEP_MS));
    this.steps++;
    return this.sample(this.steps);
  }

  private sample(step: number): RunSample {
    const { x, y } = this.ball.position;
    return { step, x, y, speed: this.ball.speed, bellDistance: Math.hypot(x - BELL.x, y - BELL.y) };
  }

  dispose(): void {
    const { Composite } = this.M;
    this.removeRamp();
    for (const b of this.scenery) Composite.remove(this.engine.world, b);
    Composite.remove(this.engine.world, this.ball);
    this.scenery.length = 0;
  }
}

export interface SimOptions {
  rampPlaced: boolean;
  /** Engine timeScale (default 1.25, the certified value); only the speed-limit sweeps pass another one. */
  timeScale?: number;
  ballOffset?: Offset;
  /** Ramp offset from the slot centre (the older way to jitter the slot placement). */
  rampOffset?: Offset;
  /** Ramp pose (art centre, board px); wins over `rampOffset`. */
  rampAt?: Offset;
}

export interface SimResult {
  result: RunResult;
  steps: number;
  final: { x: number; y: number };
}

/** Runs one complete Play on a fresh engine, headless. Used by unit tests and as the solver check from the GDD. */
export function simulateRun(M: MatterLib, opts: SimOptions): SimResult {
  const engine = M.Engine.create();
  const timeScale = opts.timeScale ?? PHYSICS_TIME_SCALE;
  const machine = new Machine(M, engine, opts.ballOffset, timeScale);
  if (opts.rampPlaced) {
    if (opts.rampAt) machine.placeRampAt(opts.rampAt);
    else machine.placeRamp(opts.rampOffset);
  }
  machine.launch();
  const watcher = new RunWatcher(RUN_WATCHER_CONFIG);
  let result: RunResult = { status: 'running' };
  let steps = 0;
  let last = machine.ball.position;
  while (result.status === 'running' && steps < RUN_TIMEOUT_STEPS + 5) {
    const s = machine.step();
    steps = s.step;
    last = { x: s.x, y: s.y };
    result = watcher.update(s);
  }
  const final = { x: Math.round(last.x * 1000) / 1000, y: Math.round(last.y * 1000) / 1000 };
  machine.dispose();
  return { result, steps, final };
}

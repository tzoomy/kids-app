// Workshop engine: WorkshopWorld, the def-driven, Phaser-free physics world (design §4.1 "World step contract").
// It reproduces the former L20World (l20World.ts @ fc03542, deleted in Task 14) step for step: seeded mulberry jitter drawn in build
// order, settle with the resolver pin and
// no behaviours, release (start object, then bells), and the per-step phases a–g. One world per Play (fresh engine).
// Goal emission (def.goal, phase b) and the end-of-run result/reason use engine/rules.ts, exactly as L20World does.
import { PHYSICS_TIME_SCALE, applyPhysicsConfig, withResolverPin } from '../../physicsConfig';
import { bellHitBy, createBellSensor, type BellSensor } from '../parts/bell';
import { partFactory } from '../parts';
import type { LevelDef, Placement } from './levelDef';
import { MATERIALS } from './materials';
import { freeSocketBuildMap } from './placement/free';
import { evaluateRun, evaluateRunSafe, shouldEmitGoal } from './rules';
import type { WorkshopBody, WorkshopEngine, WorkshopMatter } from './matter';
import type { Box, BuildCtx, PartHandle, StepCtx, WorldEvent, WorldRun } from './partTypes';

/** Fixed step (ms); timeScale scales it inside Matter. */
export const STEP_MS = 1000 / 60;

export interface WorldOptions {
  /** Seeded jitter: every jittered field moves by up to ±`jitter` px (the sim's `j()`); default def.run.jitterDefault. */
  seed?: number;
  jitter?: number;
  /** Engine timeScale (default PHYSICS_TIME_SCALE 1.25); read once at construction. */
  timeScale?: number;
  /** Strict end-of-run rules: a fail-rule gap throws (the sim and def checks). Default false: the live path logs the gap and falls back to the last rule (review #9). */
  strictRules?: boolean;
}

function mulberry(a: number): () => number {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Fixture = Extract<LevelDef['build'][number], { fixture: unknown }>['fixture'];
type PartInst = LevelDef['start']['part'];

export class WorkshopWorld {
  readonly engine: WorkshopEngine;
  readonly events: WorldEvent[] = [];
  readonly run: WorldRun = { state: 'idle', result: null, reason: null, endStep: null };
  readonly timeScale: number;
  readonly sensors: BellSensor[] = [];
  /** Part handles in def order (build parts, then the start object after release). */
  private readonly handles: Array<{ id: string; handle: PartHandle }> = [];
  private readonly byId = new Map<string, PartHandle>();
  private readonly rng: () => number;
  private readonly jitter: number;
  private readonly strictRules: boolean;
  private readonly buildCtx: BuildCtx;
  private readonly stepCtx: StepCtx;
  private n = 0;
  /** The run's fixed steps taken so far (read-only; the scene turns the pulley wheel by it). */
  get stepCount(): number {
    return this.n;
  }
  private restCount = 0;
  /** Set when `def.goal.id` was emitted (by any event, see `ev`); `run.endOnGoal` ends the run on it. */
  private goalEmitted = false;
  /** The start object's handle (kept from release()); `run.bounds` looks at its bodies only. */
  private startHandle: PartHandle | null = null;
  private destroyed = false;
  /** Free mode: build part id -> the free socket it is built for (freeSocketBuildMap, AC-31). */
  private freeBuild: Map<string, string>;
  /** The single collisionStart listener (registered after settle); kept so destroy() can take it off the engine. */
  private collisionListener: ((e: { pairs: Array<{ bodyA: WorkshopBody; bodyB: WorkshopBody }> }) => void) | null = null;

  constructor(
    private readonly M: WorkshopMatter,
    readonly def: LevelDef,
    readonly placement: Placement,
    opts: WorldOptions = {},
  ) {
    this.rng = mulberry(opts.seed ?? 1);
    this.jitter = opts.jitter ?? def.run.jitterDefault;
    this.strictRules = opts.strictRules ?? false;
    this.engine = M.Engine.create();
    this.timeScale = opts.timeScale ?? PHYSICS_TIME_SCALE;
    applyPhysicsConfig(this.engine, this.timeScale);
    const world = this.engine.world;

    this.buildCtx = {
      M,
      world,
      j: (v) => this.j(v),
      addStatic: (b) => this.box(b),
      emit: (id) => { this.ev(id); },
      placement,
      timeScale: this.timeScale,
      gravity: this.engine.gravity,
    };
    const self = this;
    this.stepCtx = {
      ...this.buildCtx,
      get n() { return self.n; },
      get running() { return self.run.state === 'running'; },
      get events() { return self.events; },
      handle: (id) => this.handle(id),
    };

    this.freeBuild = def.placement.mode === 'free' ? freeSocketBuildMap(def, placement) : new Map();
    // (1) Construction: def.build in order; jitter is drawn only by entries that exist.
    // def.start.buildBefore (default off): the start object is created at construction, right before the named build part (Composite order).
    for (const entry of def.build) {
      if ('fixture' in entry) this.addFixture(entry.fixture);
      else {
        if (def.start.buildBefore === entry.part.id) this.startHandle = this.addPart(def.start.part);
        this.addPart(entry.part);
      }
    }

    // (2) Settle: engine updates with the resolver pin; no behaviours, no events, no bells, no collision listener yet.
    for (let i = 0; i < def.run.settleSteps; i++) this.advance();

    // One collisionStart listener (registered after settle, as L20World), dispatching per pair to parts in def order.
    this.collisionListener = (e) => {
      for (const pair of e.pairs) {
        const a = pair.bodyA.parent?.label ?? pair.bodyA.label;
        const b = pair.bodyB.parent?.label ?? pair.bodyB.label;
        for (const { handle } of this.handles) handle.onCollision?.(this.stepCtx, a, b);
      }
    };
    M.Events.on(this.engine, 'collisionStart', this.collisionListener);
  }

  /**
   * Tears the world down once it is no longer used (the scene at the next Play / failure reset / SHUTDOWN, the trajectory preview when
   * it is done): the collision listener comes off the engine and the engine's bodies, constraints and pair state are cleared. Idempotent;
   * `step()` and `release()` do nothing afterwards. Reads of `events` / `run` stay valid.
   */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    const { M } = this;
    if (this.collisionListener) M.Events.off(this.engine, 'collisionStart', this.collisionListener);
    this.collisionListener = null;
    M.Composite.clear(this.engine.world, false);
    M.Engine.clear(this.engine);
  }

  /** The handle of a part instance (build parts at once; the start object after release). */
  handle(id: string): PartHandle {
    const h = this.byId.get(id);
    if (!h) throw new Error(`WorkshopWorld: no part "${id}" in this world`);
    return h;
  }

  /** (3) Play: the start object (jittered), then the sensors in def order; the step counter restarts at 0. */
  release(): void {
    if (this.destroyed || this.run.state !== 'idle') return;
    const { M, def } = this;
    const start = def.start.buildBefore === undefined ? this.addPart(def.start.part) : this.startHandle;
    this.startHandle = start;
    if (start) for (const b of Object.values(start.bodies)) M.Body.setVelocity(b, def.start.velocity);
    for (const s of def.sensors) this.sensors.push(createBellSensor(M, this.engine.world, s));
    this.n = 0;
    this.restCount = 0;
    this.run.state = 'running';
  }

  /** (4) One fixed step in phase order; returns true while the run goes on. */
  step(): boolean {
    if (this.destroyed || this.run.state !== 'running') return false;
    const ctx = this.stepCtx;
    const { run } = this.def;
    // A goal emitted by ANY event this step ends an endOnGoal run where it happened (see `ev`): phase a/c before the advance, the
    // advance's collision callbacks after it (like phase g).
    const goalAtStart = this.goalEmitted;
    const newGoal = (): boolean => run.endOnGoal && !goalAtStart && this.goalEmitted;
    // (a) mechanisms
    for (const { handle } of this.handles) handle.mechanism?.(ctx);
    if (newGoal()) {
      this.finish();
      return false;
    }
    // (b) sensors in def order (see sensorPhase)
    if (this.sensorPhase()) {
      this.finish();
      return false;
    }
    // (c) observers. A goal emitted by an observer event (the L4 basket) ends an endOnGoal run here, before the engine advance: the
    // sim's hook records the hit on this step (endStep = the goal step, as for a bell goal in phase b).
    for (const { handle } of this.handles) handle.observe?.(ctx);
    if (newGoal()) {
      this.finish();
      return false;
    }
    // (d) engine step
    this.advance();
    // (e) rest counting once n > restGraceSteps
    if (this.n > run.restGraceSteps) {
      // A part with unfinished scripted work (busy(), e.g. the pulley lift timer) keeps the world "moving", so the run stays open.
      const moving = this.dynamics().some((b) => b.speed > run.restSpeed || b.angularSpeed > run.restAngular)
        || this.handles.some(({ handle }) => handle.busy?.() === true);
      this.restCount = moving ? 0 : this.restCount + 1;
    }
    // (f)
    this.n++;
    // A goal emitted by a collision callback during the advance (spring, catapult, seesaw onCollision) ends the run here.
    if (newGoal()) {
      this.finish();
      return false;
    }
    // (g)
    // endOnGoal: RunWatcher tests the goal first on the same advance, so a bell touch on the advance where bounds, rest or timeout also trip
    // is a win. The next step's phase b would see exactly this position and n, so it is checked here, before the other end checks.
    if (run.endOnGoal && this.sensorPhase()) {
      this.finish();
      return false;
    }
    // End checks mirror RunWatcher: bounds, then rest, then timeout (the goal ends the run in phase b of endOnGoal levels).
    if (this.outOfBounds()) this.finish('run:out-of-bounds');
    else if (this.restCount >= run.restSteps) this.finish('run:at-rest');
    else if (this.n >= run.timeoutSteps) this.finish('run:timeout');
    return this.run.state === 'running';
  }

  /**
   * Phase b: sensors in def order; each records only its first hit. Right after a hit, the goal event (def.goal) fires when the hit
   * matches goal.when and every goal.requires pattern already happened (L20World: the seesaw rang the morning bell after a domino
   * rang Coco's bell and the cord cut a string; same step). Returns true when the goal was emitted AND `run.endOnGoal` is on (the caller
   * ends the run at once, before observers and the engine advance; the other sensors of the same step are recorded first); always false with endOnGoal off, so the loop is unchanged.
   */
  private sensorPhase(): boolean {
    let ended = false;
    for (const s of this.sensors) {
      if (s.hit !== null) continue;
      const b = bellHitBy(this.M, s, this.dynamics());
      if (b) {
        s.hit = this.n;
        s.by = b.label;
        // `ev` emits the goal right after a hit that matches goal.when (and whose requirements already happened).
        // The run ends on this goal, but every sensor hit of this step is still recorded: the loop finishes first.
        if (this.ev(`bell:${s.id}:${b.label}`) && this.def.run.endOnGoal) ended = true;
      }
    }
    return ended;
  }

  /** True when `run.bounds` is set and a start-object body's centre is outside it. */
  private outOfBounds(): boolean {
    const b = this.def.run.bounds;
    if (!b || !this.startHandle) return false;
    return Object.values(this.startHandle.bodies).some((body) => body.position.x < b.minX || body.position.x > b.maxX || body.position.y > b.maxY);
  }

  /** Ends the run. `cause` (def.run.endEvents) is emitted first so failReasons can name it; the goal end passes none. */
  private finish(cause?: 'run:out-of-bounds' | 'run:at-rest' | 'run:timeout'): void {
    if (cause && this.def.run.endEvents) this.ev(cause);
    this.run.state = 'ended';
    this.run.endStep = this.n;
    // The state is already 'ended': a throw here would leave an ended run without a result, so the live path never throws.
    const { result, reason } = this.strictRules
      ? evaluateRun(this.def, this.events, this.placement)
      : evaluateRunSafe(this.def, this.events, this.placement);
    this.run.result = result;
    this.run.reason = reason;
  }

  /** One Matter step with the resolver pin (physicsConfig.ts); the caller's global values are restored. */
  private advance(): void {
    withResolverPin(this.M, () => { this.M.Engine.update(this.engine, STEP_MS); });
  }

  /** The sim's jitter: v ± jitter px, drawn from the seeded generator in creation order (no draw when jitter is 0). */
  private j(v: number): number {
    return v + (this.jitter ? (this.rng() * 2 - 1) * this.jitter : 0);
  }

  /**
   * Records an event. Any event (a bell hit, a basket catch, a part's own event) that matches `def.goal.when`, once every `goal.requires`
   * already happened, is followed at once by `def.goal.id` (at most once). Returns true when this call emitted the goal.
   */
  private ev(id: string): boolean {
    this.events.push({ id, step: this.n });
    if (this.goalEmitted || id === this.def.goal.id || !shouldEmitGoal(this.def.goal, id, this.events)) return false;
    this.events.push({ id: this.def.goal.id, step: this.n });
    this.goalEmitted = true;
    return true;
  }

  /** Non-static bodies in Composite.allBodies order. */
  private dynamics(): WorkshopBody[] {
    return this.M.Composite.allBodies(this.engine.world).filter((b) => !b.isStatic);
  }

  private rect(cx: number, cy: number, w: number, h: number, angle = 0, opts: object = MATERIALS.staticWood): WorkshopBody {
    const b = this.M.Bodies.rectangle(cx, cy, w, h, { ...opts });
    if (angle) this.M.Body.setAngle(b, angle);
    this.M.Composite.add(this.engine.world, b);
    return b;
  }

  private box(b: Box, opts?: object): WorkshopBody {
    return this.rect((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, b.x1 - b.x0, b.y1 - b.y0, 0, opts);
  }

  /** Fixtures are never jittered (lib4 box / floor / chute / seg / rect). */
  private addFixture(f: Fixture): void {
    switch (f.kind) {
      case 'box': {
        // A fixture stays static whatever its material.
        const body = this.box(f, { ...MATERIALS[f.material], isStatic: true });
        if (f.id !== undefined) body.label = f.id;
        return;
      }
      case 'floor':
        this.box({ x0: -200, y0: f.y, x1: 1500, y1: f.y + 40 });
        return;
      case 'chute':
        this.box({ x0: f.x - 48, y0: f.top, x1: f.x - 42, y1: f.bottom });
        this.box({ x0: f.x + 42, y0: f.top, x1: f.x + 48, y1: f.bottom });
        return;
      case 'seg': {
        // lib4 seg(): a rect whose top surface runs along a→b.
        const dx = f.b.x - f.a.x;
        const dy = f.b.y - f.a.y;
        const len = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);
        const nx = -dy / len;
        const ny = dx / len;
        const s = ny > 0 ? 1 : -1;
        const th = f.thickness;
        this.rect((f.a.x + f.b.x) / 2 + (s * nx * th) / 2, (f.a.y + f.b.y) / 2 + (s * ny * th) / 2, len, th, ang);
        return;
      }
      case 'rect':
        this.rect(f.at.x, f.at.y, f.w, f.h, f.angle);
        return;
    }
  }

  /** Builds a part instance, or skips it entirely (no body, no jitter draw) when its socket is empty in the placement. */
  private addPart(inst: PartInst): PartHandle | null {
    const factory = partFactory(inst.kind);
    if (!factory) throw new Error(`WorkshopWorld: no part factory registered for kind "${inst.kind}" (part "${inst.id}")`);
    let variant: string | undefined;
    let at: { x: number; y: number } | undefined;
    let angle: number | undefined;
    if (inst.socket !== undefined) {
      // A free socket no build entry names builds this same-kind socketed entry at the free pose (AC-31; empty map for L01-L13).
      const viaFree = this.freeBuild.get(inst.id);
      const put = this.placement[inst.socket] ?? (viaFree === undefined ? undefined : this.placement[viaFree]);
      if (!put) return null;
      // Several build parts may share a socket (L4 P1: the plank or the ramp); `socketPart` builds only the one the child put there.
      if (inst.socketPart !== undefined && put.part !== inst.socketPart) return null;
      variant = put.variant;
      at = put.at;
      angle = put.angle;
    }
    if (this.byId.has(inst.id)) throw new Error(`WorkshopWorld: duplicate part id "${inst.id}"`);
    const params: unknown = factory.params.parse(inst.params);
    const handle = factory.build(this.buildCtx, { id: inst.id, params, variant, at, angle });
    this.handles.push({ id: inst.id, handle });
    this.byId.set(inst.id, handle);
    return handle;
  }
}

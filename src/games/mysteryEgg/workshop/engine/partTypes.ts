// Workshop engine: the part library interface (design §6.4) and the world's event/run types. Pure TS, no Phaser.
import type { z } from 'zod';
import type { partKind, Placement } from './levelDef';
import type { WorkshopBody, WorkshopMatter } from './matter';

export type PartKind = z.infer<typeof partKind>;

/** A world event; `step` counts from the start object's release (0 = the release itself). */
export interface WorldEvent {
  id: string;
  step: number;
}

export interface WorldRun {
  state: 'idle' | 'running' | 'ended';
  /** Set at the end of the run from def.winWhen / def.failReasons (engine/rules.ts evaluateRun); null while idle or running. */
  result: 'win' | 'fail' | null;
  reason: string | null;
  endStep: number | null;
}

/** A static box by corners (lib4 `box()`), staticWood material. */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface BuildCtx {
  M: WorkshopMatter;
  world: unknown;
  /** The seeded jitter `v ± jitter` (the sim's `j()`): one draw per call, so call it only for jittered fields, in a fixed order. */
  j(v: number): number;
  /** Adds a static staticWood box by corners and returns it. */
  addStatic(b: Box): WorkshopBody;
  emit(id: string): void;
  placement: Placement;
  /** The engine's timeScale (WorkshopWorld.timeScale): the spring look-ahead and the pulley timer read it (core.cjs `TS`). */
  readonly timeScale: number;
  /** The engine's live gravity object (`engine.gravity`): the balloon lift reads it each step (lib4 balloon() `this.eng.gravity`). */
  readonly gravity: { readonly x: number; readonly y: number; readonly scale: number };
}

export interface StepCtx extends BuildCtx {
  /** Step counter since release. */
  readonly n: number;
  readonly running: boolean;
  readonly events: readonly WorldEvent[];
  handle(id: string): PartHandle;
}

export interface PartHandle {
  /** Named bodies, for trajectory / hook / info reads. */
  bodies: Record<string, WorkshopBody>;
  /** Phase (a): e.g. lever check → cord. */
  mechanism?(ctx: StepCtx): void;
  /** Phase (c): e.g. domino fallen. */
  observe?(ctx: StepCtx): void;
  /** From the world's single `collisionStart` listener, per pair, with the pair's `parent.label`s. */
  onCollision?(ctx: StepCtx, a: string, b: string): void;
  /** E.g. rope cut. */
  remove?(name: string): void;
  /** E.g. a held balloon let go (the lever's `release` cord target, levels.cjs L15 `red.held = false`). */
  release?(): void;
  /**
   * True while the part has scripted work pending that no body shows (e.g. the pulley lift timer). The world's rest check (phase e)
   * treats the world as moving, and resets its rest counter, while any handle is busy; `timeoutSteps` still ends the run.
   */
  busy?(): boolean;
}

export interface PartFactory<P> {
  kind: PartKind;
  /** Validates the instance's `params` (with defaults applied). */
  params: z.ZodType<P, z.ZodTypeDef, unknown>;
  /** Builds bodies/constraints into ctx in a fixed internal order; draws jitter via ctx.j() only for jittered fields. */
  build(ctx: BuildCtx, inst: { id: string; params: P; variant?: string; at?: { x: number; y: number }; angle?: number }): PartHandle;
}

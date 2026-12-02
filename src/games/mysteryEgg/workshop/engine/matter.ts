// Workshop engine: the few Matter calls the engine and the parts use, typed loosely (Phaser ships its Matter build untyped).
// Copied from the former l20World.ts @ fc03542 (L20Body / L20Constraint / L20Engine / L20Matter, same members); that file was
// deleted in Task 14. Pure TS, no Phaser.
import type { LeverMatter } from '../lever';

export interface WorkshopBody {
  label: string;
  position: { x: number; y: number };
  velocity: { x: number; y: number };
  angle: number;
  speed: number;
  angularSpeed: number;
  isStatic: boolean;
  parent: WorkshopBody;
  /** Read by the balloon lift (lib4 balloon(): `b.mass * g.y * g.scale * (1 + lift)`). */
  mass: number;
}
export interface WorkshopConstraint {
  bodyB: WorkshopBody | null;
  /** World anchor; the tipping tray moves it each step (levels.cjs X.L19 `hinge.pointA.y = cy`). */
  pointA: { x: number; y: number };
}
export interface WorkshopEngine {
  world: unknown;
  gravity: { x: number; y: number; scale: number };
  timing: { timeScale: number };
}
export interface WorkshopMatter extends LeverMatter {
  Resolver?: Partial<Record<'_restingThresh' | '_restingThreshTangent' | '_positionDampen' | '_positionWarming' | '_frictionNormalMultiplier', number>>;
  Engine: { create(opts?: object): WorkshopEngine; update(engine: WorkshopEngine, delta?: number): void; clear(engine: WorkshopEngine): void };
  Bodies: {
    circle(x: number, y: number, r: number, opts?: object): WorkshopBody;
    rectangle(x: number, y: number, w: number, h: number, opts?: object): WorkshopBody;
    fromVertices(x: number, y: number, vertexSets: Array<Array<{ x: number; y: number }>>, opts?: object): WorkshopBody;
  };
  Body: {
    create(opts: object): WorkshopBody;
    setAngle(b: WorkshopBody, a: number): void;
    rotate(b: WorkshopBody, a: number, point?: { x: number; y: number }): void;
    setVelocity(b: WorkshopBody, v: { x: number; y: number }): void;
    setPosition(b: WorkshopBody, p: { x: number; y: number }): void;
    applyForce(b: WorkshopBody, at: { x: number; y: number }, force: { x: number; y: number }): void;
  };
  Composite: { add(world: unknown, item: unknown): void; remove(world: unknown, item: unknown): void; allBodies(world: unknown): WorkshopBody[]; clear(world: unknown, keepStatic: boolean, deep?: boolean): void };
  Constraint: { create(opts: object): WorkshopConstraint };
  Vertices: { centre(vertices: Array<{ x: number; y: number }>): { x: number; y: number } };
  Collision: { collides(a: WorkshopBody, b: WorkshopBody): { collided: boolean } | null };
  Events: {
    on(engine: WorkshopEngine, name: string, cb: (e: { pairs: Array<{ bodyA: WorkshopBody; bodyB: WorkshopBody }> }) => void): void;
    off(engine: WorkshopEngine, name: string, cb: (e: { pairs: Array<{ bodyA: WorkshopBody; bodyB: WorkshopBody }> }) => void): void;
  };
}

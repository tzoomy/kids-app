// Workshop engine material table (design §6.2). Exact values from the notes sim: lib4.cjs (v4-sim), core.cjs and levels.cjs
// (X.L9 book, X.L19 tray/peg). Pure TS, no Phaser. Factories copy the DENSITY (never a computed mass) so results stay bit-identical.
// The part factories read this table; the values equal the former l20World.ts / lever.ts literals @ fc03542 (l20World.ts deleted in
// Task 14).

/** Same members as the `materialId` enum in levelDef.ts (asserted by the materials test). */
export type MaterialId = 'staticWood' | 'ball' | 'domino' | 'seesaw' | 'lever' | 'hanging' | 'balloon' | 'book' | 'tray';

export interface CollisionFilter {
  readonly category: number;
  readonly mask: number;
}

/** The Matter body-option fields the part factories set. A field that is absent keeps Matter's default (explicitly, no value is invented). */
export interface BodyOpts {
  readonly isStatic?: boolean;
  readonly friction?: number;
  readonly frictionStatic?: number;
  readonly frictionAir?: number;
  readonly restitution?: number;
  readonly density?: number;
  readonly collisionFilter?: CollisionFilter;
}

// Collision filters (design §6.3): the L19 tray tab and side peg are the only non-default filters.
export const TRAY_FILTER: CollisionFilter = Object.freeze({ category: 0x0008, mask: 0xffff });
export const PEG_FILTER: CollisionFilter = Object.freeze({ category: 0x0004, mask: 0x0008 });

// Shared by `ball` and `hanging`: lib4 ball() l.20 / heavyBall() l.60.
const BALL_LIKE = { friction: 0.02, frictionStatic: 0.05, frictionAir: 0.002, restitution: 0.1 } as const;

export const MATERIALS: Readonly<Record<MaterialId, BodyOpts>> = Object.freeze({
  /** lib4 rect()/box()/seg()/ramp() l.11, l.17. */
  staticWood: Object.freeze({ isStatic: true, friction: 0.05, restitution: 0 }),
  /** lib4 ball() l.18-20. `density` is the std kind's; light/heavy override it from BALL_KINDS. */
  ball: Object.freeze({ ...BALL_LIKE, density: 0.002 }),
  /** lib4 heavyBall() l.60. No fixed density: per instance it is `densityForMass(mass, r)`. */
  hanging: Object.freeze({ ...BALL_LIKE }),
  /** lib4 domino() l.22. */
  domino: Object.freeze({ friction: 0.3, frictionStatic: 0.5, restitution: 0.05, density: 0.002 }),
  /** levels.cjs X.L9 inline book, 56x76. */
  book: Object.freeze({ friction: 0.3, frictionStatic: 0.8, restitution: 0, density: 0.004 }),
  /** lib4 balloon() l.51-52 (L10 and L15 pass frictionAir 0.03 per instance). */
  balloon: Object.freeze({ friction: 0.01, frictionAir: 0.05, restitution: 0.2, density: 0.0005 }),
  /** lib4 seesaw() l.54-59: the compound body carries friction/restitution, the parts carry density. Catapult uses the same values (core l.31-35). */
  seesaw: Object.freeze({ friction: 0.4, restitution: 0, density: 0.001 }),
  /** core.cjs W.prototype.lever l.11-25 = lever.ts: plank density 0.001 (counterweight mass 1.2 is per instance). */
  lever: Object.freeze({ friction: 0.4, restitution: 0, density: 0.001 }),
  /** levels.cjs X.L19 inline tray 84x10 (restitution not set there, so Matter's default applies). */
  tray: Object.freeze({ friction: 0.3, density: 0.01, collisionFilter: TRAY_FILTER }),
});

/** lib4 ball() l.19: r and density per kind (std mass ~7.3, light ~3.0, heavy ~9.1). */
export const BALL_KINDS = Object.freeze({
  std: Object.freeze({ r: 34, density: 0.002 }),
  light: Object.freeze({ r: 22, density: 0.002 }),
  heavy: Object.freeze({ r: 40, density: 0.001815 }),
});
export type BallKind = keyof typeof BALL_KINDS;

/** lib4 balloon() l.51-52: defaults and the lift factor (net upward acceleration = lift * g). */
export const BALLOON_DEFAULTS = Object.freeze({ r: 30, density: 0.0005, frictionAir: 0.05, friction: 0.01, restitution: 0.2, lift: 0.9 });

/** core.cjs spring() l.36-42 (overrides lib4): reflection factor, contact half width, cooldown steps, static base 60x40. */
export const SPRING = Object.freeze({ e: 0.95, halfWidth: 34, cooldown: 8, base: Object.freeze({ w: 60, h: 40 }) });

/** Rope constraint stiffness (levels.cjs L14/L20, levels/l20.constants.ts). */
export const ROPE_STIFFNESS = 0.9;

/** lib4 bell() l.29-30: sensor radius and the moving-body gate (speed >= minSpeed or angularSpeed >= minAngular). */
export const BELL = Object.freeze({ r: 44, minSpeed: 0.2, minAngular: 0.01 });

/** lib4 heavyBall() l.60: the hanging-part density from a nominal mass. Matter then builds a hair under `mass`. */
export const densityForMass = (mass: number, r: number): number => mass / (Math.PI * r * r);

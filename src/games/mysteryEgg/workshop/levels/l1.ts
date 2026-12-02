// Workshop level 1 (Mystery Egg mission 1.1) as a LevelDef. Pure data, no Phaser.
// The build list is the creation order of the legacy `Machine` (retired in P2 T7): shelf, table, right wall, floor, pit wall, then the free ramp; ORDER IS PHYSICS.
// Numbers come from layout.ts (the constants the legacy Machine used), so tests/unit/__golden__/workshop-l1.machine.json (recorded from
// Machine) is the reference WorkshopWorld must reproduce (tests/unit/workshop-engine.l1-def.test.ts).
// `levels/index.ts` runs it through `validateLevelDef` at module load.
import { BALL, BELL, FLOOR, LAUNCH_SPEED, PIT_WALL, RAMP_SLOT, RIGHT_WALL, SHELF, TABLE } from '../../layout';
import { RUN_TIMEOUT_STEPS } from '../../run';
import { levelDef, type LevelDef, type Placement } from '../engine/levelDef';

/** A static rect fixture from a layout.ts box (centre + size; stays `staticWood`, the same body options as Machine's STATIC). */
const rect = (b: { x: number; y: number; w: number; h: number }, angle = 0): { fixture: { kind: 'rect'; at: { x: number; y: number }; w: number; h: number; angle: number } } => ({
  fixture: { kind: 'rect', at: { x: b.x, y: b.y }, w: b.w, h: b.h, angle },
});

export const l1Def: LevelDef = levelDef.parse({
  id: 1,
  title: { fr: "L'oeuf mystere" },
  markerBand: 'early',
  theme: 'workshop-home',
  world: { width: 1280, height: 800 },
  run: {
    settleSteps: 0,
    restSteps: 45,
    restSpeed: 0.08,
    restAngular: 1000, // angular speed never keeps the run open (Machine's RunWatcher only looks at speed)
    restGraceSteps: 0,
    timeoutSteps: RUN_TIMEOUT_STEPS,
    jitterDefault: 0,
    // Below the table (y 540) the ball has fallen into the pit under the shelf, so the failed run ends early.
    bounds: { minX: -100, maxX: 1380, maxY: 620 },
    endOnGoal: true,
    endEvents: true,
  },
  build: [
    rect(SHELF, SHELF.angle),
    rect(TABLE),
    rect(RIGHT_WALL),
    rect(FLOOR),
    rect(PIT_WALL),
    { part: { kind: 'ramp', id: 'ramp', socket: 'ramp-slot', params: { x: RAMP_SLOT.x, y: RAMP_SLOT.y } } },
  ],
  // The ball is the start object, pushed by LAUNCH_SPEED at Play; no jitter. Machine created it BEFORE the ramp (Composite order is physics): buildBefore.
  start: { part: { kind: 'ball', id: 'ball', params: { x: BALL.x, y: BALL.y, jitter: false } }, velocity: { x: LAUNCH_SPEED, y: 0 }, buildBefore: 'ramp' },
  // The bell rings when the ball's centre comes within BALL.radius + BELL.radius (any speed): RunWatcher's rule, a distance sensor.
  sensors: [{ id: 'bell', at: { x: BELL.x, y: BELL.y }, r: BELL.radius, minSpeed: 0, minAngular: 0, mode: 'distance', reach: BALL.radius + BELL.radius }],
  goal: { id: 'goal:bell', when: 'bell:bell:*' },
  winWhen: { all: ['goal:bell'] },
  failReasons: [
    { reason: 'out-of-bounds', if: 'run:out-of-bounds' },
    { reason: 'at-rest', if: 'run:at-rest' },
    { reason: 'timeout' },
  ],
  placement: { mode: 'free', sockets: [{ id: 'ramp-slot', type: 'free', at: { x: RAMP_SLOT.x, y: RAMP_SLOT.y }, accepts: ['ramp'], snapRadius: 150 }] },
  tray: [{ part: 'ramp', count: 1 }],
  solutions: [{ 'ramp-slot': { part: 'ramp', at: { x: RAMP_SLOT.x, y: RAMP_SLOT.y } } }],
  hints: { ladder: 'short-2', glowOrder: ['ramp-slot'] },
  vo: { intro: ['l1-story', 'l1-request'], ear: 'l1-goal', win: ['l1-cat', 'win-bravo-he'], failByReason: {} },
  art: { bg: [], extras: [] },
  hooks: { failPlan: 'l1-fail-plan', onWin: 'l1-win-finale', info: 'l1-info', intro: 'l1-intro' },
});

/** The socket the one kid part (the ramp) goes in; the Placement stays keyed by it (the pose is free, `at` says where). */
export const L1_RAMP_SOCKET = 'ramp-slot';

/**
 * The Placement of L1: the ramp at a free pose (art centre, board px) turned by `angle` degrees clockwise, or none (an empty Placement
 * builds no ramp). The scene writes this on every commit and the next Play builds the world from it; a copy, never aliased to `pose`.
 */
export function l1Placement(pose: { x: number; y: number } | null, angle: number): Placement {
  return pose ? { [L1_RAMP_SOCKET]: { part: 'ramp', at: { x: pose.x, y: pose.y }, angle } } : {};
}

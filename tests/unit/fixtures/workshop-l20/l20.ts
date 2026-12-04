// Workshop level 20 "Bonjour, Ville des Surprises !" as the first LevelDef (design §5.1). Pure data, no Phaser.
// The build list is the former L20World's exact creation order (l20World.ts @ fc03542, deleted in Task 14; = notes sim X.L20): ORDER IS
// PHYSICS (jitter draws, Composite order, observer order). Numbers come from levels/l20.constants.ts. Where design §5.1 and l20World.ts
// disagreed, l20World.ts won (see the Task 6 report; the fc03542 golden is the proof): the domino row is NOT ascending x (insertAt 2), and the collision events
// sandbag:hit-seesaw / lantern:floor are seesaw / heavyBall params.
// Parsed at schema level here; `levels/index.ts` runs it through `validateLevelDef` (engine/loadDef.ts: registry cross-checks, factories, params)
// at module load, and tests/unit/workshop-engine.schema.test.ts checks the same against the real registries.
import { levelDef, type LevelDef, type Placement } from '../../../../src/games/mysteryEgg/workshop/engine/levelDef';
import {
  BALL_START,
  BELL_MIN_ANGULAR,
  BELL_MIN_SPEED,
  BELL_RADIUS,
  BRACKET,
  BUST_SIZE,
  CAPYBARA,
  CHUTE_X,
  COCO_BELL,
  CORD,
  CUP,
  DOMINO,
  DOMINO_SLOTS,
  DOMINO_Y,
  EGG_NEST,
  FIXED_DOMINOES,
  FLOOR_Y,
  L20_REST_ANGULAR,
  L20_REST_SPEED,
  L20_REST_STEPS,
  L20_SETTLE_STEPS,
  L20_TIMEOUT_STEPS,
  LANTERN,
  LEDGE,
  LEVER_PIVOT,
  MORNING_BELL,
  PIVOT,
  POST,
  R1,
  ROPE_A,
  ROPE_B,
  SAND_LIP,
  SAND_TRAY,
  SANDBAG,
  SCISSORS_Y,
  SEESAW,
  SLEEPERS,
  TABLE,
  TRAY_COUNTS,
  WALLS,
  WINDOW_SIZE,
  type L20Config,
} from './l20.constants';

const box = (b: { x0: number; y0: number; x1: number; y1: number }): { fixture: { kind: 'box'; x0: number; y0: number; x1: number; y1: number } } => ({
  fixture: { kind: 'box', x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 },
});
const pt = (p: { x: number; y: number }): { x: number; y: number } => ({ x: p.x, y: p.y });

/** Maps the scene's L20Config to a Placement: R1 ramp (+variant), slot-<x> dominoes, string-A|B scissors. Empty sockets are omitted. */
export function placementFrom(config: L20Config): Placement {
  const out: Placement = {};
  if (config.ramp !== 'none') out.R1 = { part: 'ramp', variant: config.ramp };
  for (const x of config.slots) out[`slot-${String(x)}`] = { part: 'domino' };
  if (config.scissors !== 'none') out[`string-${config.scissors}`] = { part: 'scissors' };
  return out;
}

/**
 * The inverse of `placementFrom`: the scene's L20Config for a Placement (the read hook's `config`, the fail plan's input). The ramp counts
 * only in R1 (its variant is the direction, down-right when none is named), the slots come sorted, the scissors name their string.
 */
export function configFromPlacement(placement: Placement): L20Config {
  const ramp = placement.R1?.part === 'ramp' ? placement.R1 : undefined;
  const slots = Object.entries(placement)
    .filter(([, put]) => put.part === 'domino')
    .map(([id]) => /^slot-(\d+)$/.exec(id))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => Number(m[1]))
    .sort((a, b) => a - b);
  const scissors = Object.entries(placement).find(([, put]) => put.part === 'scissors')?.[0];
  return {
    ramp: !ramp ? 'none' : ramp.variant === 'down-left' ? 'down-left' : 'down-right',
    slots,
    scissors: scissors === 'string-A' ? 'A' : scissors === 'string-B' ? 'B' : 'none',
  };
}

const SOLUTION_A: Placement = placementFrom({ ramp: 'down-right', slots: [460, 620], scissors: 'A' });
const SOLUTION_B: Placement = placementFrom({ ramp: 'down-right', slots: [500, 620], scissors: 'A' });
const sol = (slots: number[]): Placement => placementFrom({ ramp: 'down-right', slots, scissors: 'A' });

export const l20Def: LevelDef = levelDef.parse({
  id: 20,
  title: { fr: 'Bonjour, Ville des Surprises !' },
  markerBand: 'advanced',
  theme: 'dawn',
  world: { width: 1280, height: 800 },
  run: {
    settleSteps: L20_SETTLE_STEPS,
    restSteps: L20_REST_STEPS,
    restSpeed: L20_REST_SPEED,
    restAngular: L20_REST_ANGULAR,
    // L20World counts rest once n > L20_SETTLE_STEPS: the same number, a separate constant (design §4.1).
    restGraceSteps: L20_SETTLE_STEPS,
    timeoutSteps: L20_TIMEOUT_STEPS,
    jitterDefault: 0,
    // The win lands on the morning bell (tablet feedback 2026-12-02): the run ends on the goal step, so the town wakes with the bell
    // instead of after 1 s of rest. Every other run still ends on rest or the timeout (no bounds, no end events: reasons unchanged).
    endOnGoal: true,
  },
  build: [
    // 1-4 floor, walls, ceiling.
    { fixture: { kind: 'floor', y: FLOOR_Y } },
    box(WALLS.left),
    box(WALLS.right),
    box(WALLS.ceiling),
    // 5 chute (walls x ±42..48, y 40..150).
    { fixture: { kind: 'chute', x: CHUTE_X, top: 40, bottom: 150 } },
    // 6-8 domino table, cup floor, cup lip.
    box(TABLE),
    box(CUP.floor),
    box(CUP.lip),
    // 9 the R1 ramp (kid's socket; variant down-right / down-left).
    { part: { kind: 'ramp', id: 'ramp', socket: 'R1', params: { x: R1.x, y: R1.y } } },
    // 10 dominoes: fixed[0..2), the placed slots ascending, fixed[2..) = L20World's 400, 540, <slots>, 710, 780, 860, 940.
    {
      part: {
        kind: 'dominoRow',
        id: 'dominoRow',
        params: { fixed: [...FIXED_DOMINOES], slots: [...DOMINO_SLOTS], tableTop: DOMINO.tableTop, w: DOMINO.w, h: DOMINO.h, insertAt: 2 },
      },
    },
    // 11-13 ledge, sand tray, sand lip.
    box({ x0: LEDGE.x0, y0: LEDGE.top, x1: LEDGE.x1, y1: LEDGE.top + LEDGE.thickness }),
    box(SAND_TRAY),
    box(SAND_LIP),
    // 14 seesaw (right end down on the ledge), with the sandbag hit sound event.
    {
      part: {
        kind: 'seesaw',
        id: 'seesaw',
        params: {
          pivot: pt(PIVOT),
          armLeft: SEESAW.armLeft,
          armRight: SEESAW.armRight,
          thickness: SEESAW.thickness,
          ledgeTop: LEDGE.top,
          density: SEESAW.density,
          hitEvent: { by: 'sandbag', id: 'sandbag:hit-seesaw' },
        },
      },
    },
    // 15 bracket from the ceiling.
    box(BRACKET),
    // 16-17 hanging objects: the sandbag BEFORE the lantern (creation and jitter order).
    { part: { kind: 'heavyBall', id: 'sandbag', params: { x: SANDBAG.x, y: SANDBAG.y, mass: SANDBAG.mass, r: SANDBAG.radius } } },
    {
      part: {
        kind: 'heavyBall',
        id: 'lantern',
        params: { x: LANTERN.x, y: LANTERN.y, mass: LANTERN.mass, r: LANTERN.radius, landEvent: { id: 'lantern:floor', belowY: 500 } },
      },
    },
    // 18-19 ropes: A's anchor x is jittered (length = sandbag y - anchor y), B's is not.
    {
      part: {
        kind: 'rope',
        id: 'ropeA',
        params: { anchor: { x: SANDBAG.x, y: SANDBAG.anchorY }, body: 'sandbag', length: SANDBAG.y - SANDBAG.anchorY, jitterAnchor: true },
      },
    },
    { part: { kind: 'rope', id: 'ropeB', params: { anchor: { x: LANTERN.x, y: LANTERN.anchorY }, body: 'lantern', length: LANTERN.ropeLength } } },
    // 20 the shared lever + its cord to the scissors (snip the rope whose string socket holds the scissors).
    {
      part: {
        kind: 'lever',
        id: 'lever',
        params: {
          pivot: pt(LEVER_PIVOT),
          cord: {
            polyline: [pt(CORD.P0), pt(CORD.P1), pt(CORD.P2)],
            handle: pt(CORD.handle),
            target: { kind: 'snip', bySocket: { 'string-A': 'ropeA', 'string-B': 'ropeB' } },
          },
        },
      },
    },
    // 21 the lever's post.
    box(POST),
  ],
  start: { part: { kind: 'ball', id: 'std', params: { x: BALL_START.x, y: BALL_START.y } }, velocity: { x: 0, y: 0 } },
  // ORDER MATTERS: sensors fire in this order and `goal.requires` sees only events already emitted, so coco is listed BEFORE morning.
  sensors: [
    { id: 'coco', at: pt(COCO_BELL), r: BELL_RADIUS, minSpeed: BELL_MIN_SPEED, minAngular: BELL_MIN_ANGULAR },
    { id: 'morning', at: pt(MORNING_BELL), r: BELL_RADIUS, minSpeed: BELL_MIN_SPEED, minAngular: BELL_MIN_ANGULAR },
  ],
  // L20World: goal:morning right after bell:morning:seesaw when Coco's bell was rung by a domino and a string was cut (same step ok).
  goal: { id: 'goal:morning', when: 'bell:morning:seesaw', requires: ['bell:coco:dom*', 'snip:*'] },
  // L20World.won: coco rung by a domino <= snip < morning rung by the seesaw (first hits).
  winWhen: {
    all: ['bell:coco:dom*', 'snip:*', 'bell:morning:seesaw'],
    order: [
      ['bell:coco:dom*', '<=', 'snip:*'],
      ['snip:*', '<', 'bell:morning:seesaw'],
    ],
  },
  // L20World.finish(), in its order.
  failReasons: [
    { reason: 'lever-not-hit', ifNot: 'lever:tripped' },
    { reason: 'empty-hook', ifSocketsEmpty: ['string-A', 'string-B'] },
    { reason: 'wrong-string', if: 'snip:B' },
    { reason: 'no-goal' },
  ],
  placement: {
    mode: 'sockets',
    sockets: [
      { id: 'R1', type: 'ramp', at: pt(R1), accepts: ['ramp'], snapRadius: 150 },
      ...DOMINO_SLOTS.map((x) => ({ id: `slot-${String(x)}`, type: 'strip', at: { x, y: DOMINO_Y }, accepts: ['domino'], snapRadius: 60 })),
      { id: 'string-A', type: 'string', at: { x: SANDBAG.x, y: SCISSORS_Y }, accepts: ['scissors'], snapRadius: 110 },
      { id: 'string-B', type: 'string', at: { x: LANTERN.x, y: SCISSORS_Y }, accepts: ['scissors'], snapRadius: 110 },
    ],
  },
  tray: [
    { part: 'ramp', count: TRAY_COUNTS.ramp, variants: ['down-right', 'down-left'], flip: 'tap' },
    { part: 'domino', count: TRAY_COUNTS.domino },
    { part: 'scissors', count: TRAY_COUNTS.scissors },
  ],
  solutions: [SOLUTION_A, SOLUTION_B],
  // The 8 WRONG rows of workshop-l20.sim50.test.ts (0/50 each).
  wrongRows: [
    { name: 'scissors B', placement: placementFrom({ ramp: 'down-right', slots: [460, 620], scissors: 'B' }) },
    { name: '{460,500} + A', placement: sol([460, 500]) },
    { name: '{580,620} + A', placement: sol([580, 620]) },
    { name: '{500,580} + A', placement: sol([500, 580]) },
    { name: '{460,580} + A', placement: sol([460, 580]) },
    { name: 'ramp down-left + {460,620} + A', placement: placementFrom({ ramp: 'down-left', slots: [460, 620], scissors: 'A' }) },
    { name: 'no ramp + {460,620} + A', placement: placementFrom({ ramp: 'none', slots: [460, 620], scissors: 'A' }) },
    { name: 'no scissors', placement: placementFrom({ ramp: 'down-right', slots: [460, 620], scissors: 'none' }) },
  ],
  timeBudget: { p95Factor: 1.5, roundTo: 0.5, maxSec: 10.5 },
  hints: {
    ladder: 'full-6',
    glowOrder: ['R1', 'string-A', 'strip'],
    breakPoint: {
      resolver: 'ramp-then-domino-row',
      params: { rampSocket: 'R1', want: 'down-right', row: 'dominoRow', lever: 'lever', strings: { empty: 'string-A', wrong: 'string-B' }, goalSensor: 'morning' },
    },
  },
  vo: {
    intro: ['l20-story', 'l20-goal'],
    ear: 'l20-goal',
    // The chorus, then ONE bravo: the shared Hebrew bravo (docs/specs/workshop-l2-l4.md `win-bravo-he`), as in L2-L4.
    win: ['l20-bonjour', 'win-bravo-he'],
    // No per-reason defaults: the `l20-fail-plan` hook decides every failure line (which-string first, one-bell / fail-almost, breathe).
    failByReason: {},
  },
  art: {
    bg: ['ws-l20-bg-dawn', 'ws-l20-bg-morning'],
    extras: [
      'ws-l20-fixtures',
      'ws-l20-cord',
      'ws-lever',
      'ws-lever-base',
      'ws-domino',
      'ws-seesaw',
      'ws-sandbag',
      'ws-lantern',
      'ws-rope',
      'ws-scissors',
      'ws-scissors-snip',
      'ws-bell-morning',
      'ws-window-frame',
      'ws-egg-piece',
      'ws-capybara-ring',
      'ws-capybara-cheer',
      'ws-capybara-facepalm',
    ],
  },
  decor: {
    sleepers: SLEEPERS.map((s) => ({ id: s.id, x: s.x, y: s.y })),
    windowSize: WINDOW_SIZE,
    bustSize: BUST_SIZE,
    eggNest: { ...EGG_NEST },
    capybara: { ...CAPYBARA },
    ropeSpans: { A: { ...ROPE_A }, B: { ...ROPE_B } },
    scissorsY: SCISSORS_Y,
  },
  hooks: { failPlan: 'l20-fail-plan', onWin: 'l20-win-finale', info: 'l20-info' },
});

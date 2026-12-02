// Workshop level 4 "Le colis de Bruno" (docs/specs/workshop-l2-l4.md) as a LevelDef. Pure data, no Phaser.
// Geometry = the notes sim `X.L4`, IN SIM CREATION ORDER: floor, the live shelf, the slide, the lip, the right wall, Bruno's basket, then
// the kid's part on its spot, then (at release) the parcel (a std ball body, pushed right like the L1 ball).
// Sockets mode: the plank is an attached part (free placement decision §8.11 #6): it stands on its foot (plankFoot, 90° by default) on P1,
// P2 or P3. P1 also takes the decoy ramp, built at the sim's pose (812,580) facing down-left. The plank angle (snap states + the round
// handle) is PR-R: each spot lists `snapAngles: ['90']` and the Placement keeps its generic `variant` / `at` / `angle` fields.
import { levelDef, type LevelDef } from '../engine/levelDef';
import { PACK_RUN } from './pack.constants';

/** The standing plank's centre is half its length (240) above the foot on the floor (y 700). */
const PLANK_MID_Y = 700 - 120;

export const L4 = {
  ball: { x: 150, y: 232 },
  launch: { x: 2, y: 0 },
  shelf: { at: { x: 210, y: 300 }, w: 300, h: 28, angle: 0.22 },
  slide: { a: { x: 352, y: 316 }, b: { x: 620, y: 500 }, thickness: 24 },
  lip: { x0: 620, y0: 500, x1: 660, y1: 524 },
  rightWall: { x0: 1250, y0: 100, x1: 1270, y1: 700 },
  basket: { x0: 680, x1: 790, top: 640, bottom: 700 },
  feet: { P1: 802, P2: 500, P3: 1080 },
  plankMidY: PLANK_MID_Y,
  rampP1: { x: 812, y: 580 },
} as const;

const spot = (id: 'P1' | 'P2' | 'P3', accepts: string[]) => ({ id, type: 'plank' as const, at: { x: L4.feet[id], y: PLANK_MID_Y }, accepts, snapRadius: 90, snapAngles: ['90'] });
const plank = (id: 'P1' | 'P2' | 'P3') => ({ part: { kind: 'plankFoot' as const, id: `plank-${id}`, socket: id, socketPart: 'plank', params: { x: L4.feet[id] } } });

export const l4Def: LevelDef = levelDef.parse({
  id: 4,
  title: { fr: 'Le colis de Bruno' },
  markerBand: 'early',
  theme: 'bruno',
  world: { width: 1280, height: 800 },
  run: { ...PACK_RUN, timeoutSteps: 720 },
  build: [
    { fixture: { kind: 'floor', y: 700 } },
    { fixture: { kind: 'rect', ...L4.shelf } },
    { fixture: { kind: 'seg', ...L4.slide } },
    { fixture: { kind: 'box', ...L4.lip } },
    { fixture: { kind: 'box', ...L4.rightWall } },
    { part: { kind: 'basket', id: 'basket', params: { ...L4.basket } } },
    plank('P1'),
    { part: { kind: 'ramp', id: 'ramp-P1', socket: 'P1', socketPart: 'ramp', params: { x: L4.rampP1.x, y: L4.rampP1.y } } },
    plank('P2'),
    plank('P3'),
  ],
  start: { part: { kind: 'ball', id: 'parcel', params: { x: L4.ball.x, y: L4.ball.y } }, velocity: L4.launch },
  sensors: [],
  goal: { id: 'goal:basket', when: 'basket:basket:*' },
  winWhen: { all: ['goal:basket'] },
  failReasons: [{ reason: 'no-goal' }],
  placement: { mode: 'sockets', sockets: [spot('P1', ['plank', 'ramp']), spot('P2', ['plank']), spot('P3', ['plank'])] },
  // The decoy ramp faces down-left and cannot be flipped here (one variant); the plank has no variant until PR-R's snap states.
  tray: [{ part: 'plank', count: 1 }, { part: 'ramp', count: 1, variants: ['down-left'], flip: 'none' }],
  solutions: [{ P1: { part: 'plank' } }],
  wrongRows: [
    { name: 'plank P2 90°', placement: { P2: { part: 'plank' } } },
    { name: 'plank P3 90°', placement: { P3: { part: 'plank' } } },
    { name: 'ramp ↙ P1', placement: { P1: { part: 'ramp', variant: 'down-left' } } },
    { name: 'empty', placement: {} },
  ],
  timeBudget: { p95Factor: 1.5, roundTo: 0.5, maxSec: 5 },
  hints: { ladder: 'short-2', glowOrder: ['P1'] },
  vo: { intro: [], ear: 'l4-hint', win: ['l4-colis', 'win-bravo-he'], failByReason: {} },
  art: { bg: ['bg-bruno-sky', 'bg-bruno-back', 'bg-bruno-mid'], extras: ['char-bruno-asleep', 'char-bruno-stir', 'char-bruno-awake', 'prop-basket', 'prop-plank', 'prop-parcel'] },
  hooks: { failPlan: 'pack-fail-plan' },
});

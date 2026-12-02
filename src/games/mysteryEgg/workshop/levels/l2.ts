// Workshop level 2 "Par où ?" (docs/specs/workshop-l2-l4.md) as a LevelDef. Pure data, no Phaser.
// Geometry = the notes sim `X.L2` (workshop-v5-notes sim/levels.cjs), built IN SIM CREATION ORDER (order is physics): floor, bench,
// bench wall, chute, the paint pot (a basket that keeps the ball), then the kid's ramp(s), then (at release) the ball and the bell.
// Free placement: S1 / S2 are the hint slots (typed `ramp` sockets: markers + the soft magnet); a ramp dropped elsewhere takes a `free` socket.
import { levelDef, type LevelDef } from '../engine/levelDef';
import { PACK_RUN } from './pack.constants';

export const L2 = {
  chuteX: 640,
  ball: { x: 640, y: 115 },
  bell: { x: 880, y: 520 },
  S1: { x: 640, y: 380 },
  S2: { x: 1000, y: 300 },
  bench: { x0: 760, y0: 560, x1: 1100, y1: 584 },
  benchWall: { x0: 1100, y0: 450, x1: 1124, y1: 584 },
  pot: { x0: 270, x1: 380, top: 630, bottom: 700 },
} as const;

const ramp = (id: string, socket: string, at: { x: number; y: number }) => ({ part: { kind: 'ramp' as const, id, socket, params: { x: at.x, y: at.y } } });

export const l2Def: LevelDef = levelDef.parse({
  id: 2,
  title: { fr: 'Par où ?' },
  markerBand: 'early',
  theme: 'moustache',
  world: { width: 1280, height: 800 },
  run: { ...PACK_RUN, timeoutSteps: 600 },
  build: [
    { fixture: { kind: 'floor', y: 700 } },
    { fixture: { kind: 'box', ...L2.bench } },
    { fixture: { kind: 'box', ...L2.benchWall } },
    { fixture: { kind: 'chute', x: L2.chuteX } },
    { part: { kind: 'basket', id: 'pot', params: { ...L2.pot } } },
    ramp('ramp-S1', 'S1', L2.S1),
    ramp('ramp-S2', 'S2', L2.S2),
    ramp('ramp-free-a', 'ramp-a', L2.S1),
    ramp('ramp-free-b', 'ramp-b', L2.S1),
  ],
  start: { part: { kind: 'ball', id: 'std', params: { x: L2.ball.x, y: L2.ball.y } } },
  sensors: [{ id: 'bell', at: L2.bell }],
  goal: { id: 'goal:bell', when: 'bell:bell:*' },
  winWhen: { all: ['goal:bell'] },
  failReasons: [{ reason: 'pot', if: 'basket:pot:*' }, { reason: 'no-goal' }],
  placement: {
    mode: 'free',
    sockets: [
      { id: 'S1', type: 'ramp', at: L2.S1, accepts: ['ramp'], snapRadius: 150 },
      { id: 'S2', type: 'ramp', at: L2.S2, accepts: ['ramp'], snapRadius: 150 },
      { id: 'ramp-a', type: 'free', at: L2.S1, accepts: ['ramp'], snapRadius: 150 },
      { id: 'ramp-b', type: 'free', at: L2.S1, accepts: ['ramp'], snapRadius: 150 },
    ],
  },
  // Two mirror ramps, no flip yet (L3 teaches the flip): the scene's second ramp view starts (and stays) flipped = down-left.
  tray: [{ part: 'ramp', count: 2, variants: ['down-right', 'down-left'], flip: 'none' }],
  solutions: [{ S1: { part: 'ramp', variant: 'down-right' } }],
  wrongRows: [
    { name: 'ramp ↙ S1', placement: { S1: { part: 'ramp', variant: 'down-left' } } },
    { name: 'ramp ↘ S2', placement: { S2: { part: 'ramp', variant: 'down-right' } } },
    { name: 'empty', placement: {} },
  ],
  timeBudget: { p95Factor: 1.5, roundTo: 0.5, maxSec: 1.5 },
  hints: { ladder: 'short-2', glowOrder: ['S1'] },
  vo: { intro: [], ear: 'l2-hint', win: ['l2-farine', 'win-bravo-he'], failByReason: {} },
  art: { bg: ['bg-moustache-sky', 'bg-moustache-back', 'bg-moustache-mid'], extras: ['char-moustache-asleep', 'char-moustache-stir', 'char-moustache-awake', 'prop-paint-pot'] },
  hooks: { failPlan: 'pack-fail-plan' },
});

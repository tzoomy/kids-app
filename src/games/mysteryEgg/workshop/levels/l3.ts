// Workshop level 3 "La tour en zigzag" (docs/specs/workshop-l2-l4.md) as a LevelDef. Pure data, no Phaser.
// Geometry = the notes sim `X.L3` (v5.1: the bell at (740,630)), IN SIM CREATION ORDER: floor, chute, left wall, the FIXED ramp B (↙,
// jittered like lib4 `ramp(880,580,true)`), the tower wall, the paint pot, then the kid's ramp, then (at release) the ball and the bell.
// Free placement: A / C are the hint slots (typed `ramp` sockets); a ramp dropped elsewhere takes the `free` socket.
import { levelDef, type LevelDef } from '../engine/levelDef';
import { PACK_RUN } from './pack.constants';

export const L3 = {
  chuteX: 640,
  ball: { x: 640, y: 95 },
  bell: { x: 740, y: 630 },
  A: { x: 640, y: 290 },
  C: { x: 1100, y: 300 },
  rampB: { x: 880, y: 580 },
  leftWall: { x0: 20, y0: 300, x1: 40, y1: 700 },
  tower: { x0: 920, y0: 200, x1: 944, y1: 540 },
  pot: { x0: 360, x1: 470, top: 430, bottom: 520 },
} as const;

const ramp = (id: string, socket: string, at: { x: number; y: number }) => ({ part: { kind: 'ramp' as const, id, socket, params: { x: at.x, y: at.y } } });

export const l3Def: LevelDef = levelDef.parse({
  id: 3,
  title: { fr: 'La tour en zigzag' },
  markerBand: 'early',
  theme: 'moustache',
  world: { width: 1280, height: 800 },
  run: { ...PACK_RUN, timeoutSteps: 720 },
  build: [
    { fixture: { kind: 'floor', y: 700 } },
    { fixture: { kind: 'chute', x: L3.chuteX } },
    { fixture: { kind: 'box', ...L3.leftWall } },
    { part: { kind: 'ramp', id: 'ramp-B', params: { x: L3.rampB.x, y: L3.rampB.y, flip: true } } },
    { fixture: { kind: 'box', ...L3.tower } },
    { part: { kind: 'basket', id: 'pot', params: { ...L3.pot } } },
    ramp('ramp-A', 'A', L3.A),
    ramp('ramp-C', 'C', L3.C),
    ramp('ramp-free', 'ramp-a', L3.A),
  ],
  start: { part: { kind: 'ball', id: 'std', params: { x: L3.ball.x, y: L3.ball.y } } },
  sensors: [{ id: 'bell', at: L3.bell }],
  goal: { id: 'goal:bell', when: 'bell:bell:*' },
  winWhen: { all: ['goal:bell'] },
  failReasons: [{ reason: 'pot', if: 'basket:pot:*' }, { reason: 'no-goal' }],
  placement: {
    mode: 'free',
    sockets: [
      { id: 'A', type: 'ramp', at: L3.A, accepts: ['ramp'], snapRadius: 150 },
      { id: 'C', type: 'ramp', at: L3.C, accepts: ['ramp'], snapRadius: 150 },
      { id: 'ramp-a', type: 'free', at: L3.A, accepts: ['ramp'], snapRadius: 150 },
    ],
  },
  // One ramp that arrives down-left (the scene's view starts flipped); a tap on the placed ramp flips it.
  tray: [{ part: 'ramp', count: 1, variants: ['down-right', 'down-left'], flip: 'tap' }],
  solutions: [{ A: { part: 'ramp', variant: 'down-right' } }],
  wrongRows: [
    { name: 'ramp ↙ A', placement: { A: { part: 'ramp', variant: 'down-left' } } },
    { name: 'ramp ↘ C', placement: { C: { part: 'ramp', variant: 'down-right' } } },
    { name: 'ramp ↙ C', placement: { C: { part: 'ramp', variant: 'down-left' } } },
    { name: 'empty', placement: {} },
  ],
  timeBudget: { p95Factor: 1.5, roundTo: 0.5, maxSec: 3 },
  hints: { ladder: 'short-2', glowOrder: ['A'] },
  vo: { intro: [], ear: 'l3-hint', win: ['l3-debout', 'win-bravo-he'], failByReason: {} },
  art: { bg: ['bg-moustache-sky', 'bg-moustache-back', 'bg-moustache-mid'], extras: ['char-moustache-asleep', 'char-moustache-stir', 'char-moustache-awake', 'prop-paint-pot', 'prop-whisk'] },
  hooks: { failPlan: 'pack-fail-plan' },
});

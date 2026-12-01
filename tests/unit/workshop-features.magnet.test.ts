// Workshop features AC-01 / AC-04: the snap magnet switch in the engine (docs/specs/workshop-features.md). Pure TS.
import { describe, expect, it } from 'vitest';
import { BOUNDS, type LegalityContext } from '../../src/games/mysteryEgg/workshop/freePlacement/legality';
import { rectShape } from '../../src/games/mysteryEgg/workshop/freePlacement/geometry';
import { resolveFreeDrop } from '../../src/games/mysteryEgg/workshop/freePlacement/magnet';
import { RAMP_SLOT } from '../../src/games/mysteryEgg/layout';
import { l1RampContext, resolveL1Drop } from '../../src/games/mysteryEgg/workshop/freePlacement/l1Board';
import { magnetRadiusBoard } from '../../src/games/mysteryEgg/workshop/freePlacement/scale';
import { exactRadiusBoard, resolveSocketDrop, type SocketDef } from '../../src/games/mysteryEgg/workshop/engine/placement/sockets';
import { L20_SOCKETS, type L20PartKind, type L20Socket } from '../../src/games/mysteryEgg/workshop/levels/l20.constants';
import { l20Def } from '../../src/games/mysteryEgg/workshop/levels/l20';
import type { SlotDef } from '../../src/games/mysteryEgg/snap';

// Adapter (Task 13a): the old resolveL20Drop signature over the engine's resolveSocketDrop; the L20 socket table maps by id to the
// def's sockets (same order, positions, accepted part and snap radii).
const defSockets = (list: readonly L20Socket[]): SocketDef[] => list.map((s) => l20Def.placement.sockets.find((d) => d.id === s.id)!);
const resolveL20Drop = (
  part: L20PartKind,
  at: { x: number; y: number },
  occupied: ReadonlySet<string>,
  sockets: readonly L20Socket[] = L20_SOCKETS,
  minHit = 0,
  opts: { magnet?: boolean; exactBoard?: number } = {},
) => resolveSocketDrop(part, at, occupied, defSockets(sockets), minHit, opts);

const slots: SlotDef[] = [{ id: 's1', x: 400, y: 300, accepts: ['ramp'] }];
const ctx: LegalityContext = { part: rectShape(100, 40), fixtures: [], sensors: [], keepOuts: [], others: [], bounds: BOUNDS };

describe('snap magnet off: resolveFreeDrop never snaps', () => {
  it('[AC-01] the default and magnet:true snap inside the radius (unchanged)', () => {
    const near = { x: 430, y: 310 };
    expect(resolveFreeDrop('ramp', near, slots, new Set(), 60, ctx)).toMatchObject({ kind: 'snap', slotId: 's1', x: 400, y: 300 });
    expect(resolveFreeDrop('ramp', near, slots, new Set(), 60, ctx, { magnet: true })).toMatchObject({ kind: 'snap' });
  });

  it('[AC-01] magnet:false leaves a legal drop exactly where it was released, even right on or near a slot', () => {
    const near = { x: 430.5, y: 310.25 };
    expect(resolveFreeDrop('ramp', near, slots, new Set(), 60, ctx, { magnet: false })).toEqual({ kind: 'free', x: 430.5, y: 310.25 });
    expect(resolveFreeDrop('ramp', { x: 400, y: 300 }, slots, new Set(), 60, ctx, { magnet: false })).toEqual({ kind: 'free', x: 400, y: 300 });
  });

  it('[AC-01] magnet:false still rejects bounds, a fixture overlap and a keep-out, and never nudges', () => {
    const wall = { shape: rectShape(200, 200), at: { x: 430, y: 310 } };
    const blocked = resolveFreeDrop('ramp', { x: 430, y: 310 }, slots, new Set(), 60, { ...ctx, fixtures: [wall] }, { magnet: false });
    expect(blocked).toEqual({ kind: 'return', reason: 'fixture' });
    expect(resolveFreeDrop('ramp', { x: 5, y: 300 }, slots, new Set(), 60, ctx, { magnet: false })).toEqual({ kind: 'return', reason: 'bounds' });
    expect(resolveFreeDrop('ramp', { x: 430, y: 310 }, slots, new Set(), 60, { ...ctx, keepOuts: [wall] }, { magnet: false })).toEqual({ kind: 'return', reason: 'keepout' });
    // with the magnet on, the same blocked drop beside a free legal slot would snap: the switch only removes the snap
    expect(resolveFreeDrop('ramp', { x: 430, y: 310 }, slots, new Set(), 60, { ...ctx, fixtures: [{ shape: rectShape(20, 20), at: { x: 460, y: 310 } }] })).toMatchObject({ kind: 'snap' });
  });

  it('[AC-01] L1: a ramp released 30 board px from the slot snaps with the magnet on and stays with it off; the decoys still return', () => {
    const radius = magnetRadiusBoard(0.8);
    const drop = { x: RAMP_SLOT.x + 30, y: RAMP_SLOT.y + 5 };
    expect(resolveL1Drop('ramp', drop, radius)).toMatchObject({ kind: 'snap' });
    expect(resolveL1Drop('ramp', drop, radius, { magnet: false })).toEqual({ kind: 'free', x: drop.x, y: drop.y });
    expect(resolveL1Drop('ball', drop, radius, { magnet: false })).toEqual({ kind: 'return', reason: 'wrong-part' });
    expect(l1RampContext().part.kind).toBe('poly');
  });
});

describe('L20 sockets with the magnet off', () => {
  const R1 = L20_SOCKETS.find((s) => s.id === 'R1')!;
  const ram = (at: { x: number; y: number }, opts?: { magnet?: boolean; exactBoard?: number }) => resolveL20Drop('ramp', at, new Set(), L20_SOCKETS, 0, opts);

  it('[AC-04] the exact radius is 24 CSS px converted with the live scale, never below 12 board px', () => {
    expect(exactRadiusBoard(0.8)).toBeCloseTo(30, 6);
    expect(exactRadiusBoard(1)).toBeCloseTo(24, 6);
    expect(exactRadiusBoard(4)).toBe(12);
    expect(exactRadiusBoard(undefined)).toBeCloseTo(30, 6);
    expect(exactRadiusBoard(0)).toBeCloseTo(30, 6);
  });

  it('[AC-04] magnet on (default) is unchanged: 100 board px from R1 still snaps', () => {
    expect(ram({ x: R1.x + 100, y: R1.y })).toEqual({ accepted: true, socketId: 'R1', x: R1.x, y: R1.y });
    expect(ram({ x: R1.x + 100, y: R1.y }, { magnet: true })).toMatchObject({ accepted: true });
  });

  it('[AC-04] magnet off accepts only within the exact radius of the socket centre, otherwise too-far', () => {
    const exact = exactRadiusBoard(0.8);
    expect(ram({ x: R1.x, y: R1.y }, { magnet: false, exactBoard: exact })).toEqual({ accepted: true, socketId: 'R1', x: R1.x, y: R1.y });
    expect(ram({ x: R1.x + exact - 1, y: R1.y }, { magnet: false, exactBoard: exact })).toMatchObject({ accepted: true, socketId: 'R1' });
    expect(ram({ x: R1.x + exact + 1, y: R1.y }, { magnet: false, exactBoard: exact })).toEqual({ accepted: false, reason: 'too-far' });
    expect(ram({ x: R1.x + 100, y: R1.y }, { magnet: false, exactBoard: exact })).toEqual({ accepted: false, reason: 'too-far' });
  });

  it('[AC-04] magnet off: a release at exactly 24 CSS px is accepted at scales 0.5762, 1 and 0.6406, and 28 CSS px is rejected', () => {
    // QA 820x1180 (scale 0.5762): the exact radius is 24 / 0.5762 = 41.65 board px and the boundary is inclusive.
    for (const s of [0.5762, 1, 0.6406]) {
      const exactBoard = exactRadiusBoard(s);
      const opts = { magnet: false, exactBoard };
      const onEdge = 24 / s;
      const diag = onEdge / Math.SQRT2;
      const tooFar = 28 / s;
      expect(ram({ x: R1.x + onEdge, y: R1.y }, opts), `x edge at scale ${s}`).toEqual({ accepted: true, socketId: 'R1', x: R1.x, y: R1.y });
      expect(ram({ x: R1.x - onEdge, y: R1.y }, opts), `-x edge at scale ${s}`).toMatchObject({ accepted: true, socketId: 'R1' });
      expect(ram({ x: R1.x + diag, y: R1.y + diag }, opts), `diagonal edge at scale ${s}`).toMatchObject({ accepted: true, socketId: 'R1' });
      // the scene converts the pointer board -> CSS -> board before the drop is resolved
      const viaCss = (v: number, o: number) => (o + v) * s / s;
      expect(ram({ x: viaCss(onEdge, R1.x), y: R1.y }, opts), `via CSS at scale ${s}`).toMatchObject({ accepted: true, socketId: 'R1' });
      expect(ram({ x: R1.x + tooFar, y: R1.y }, opts), `28 CSS px at scale ${s}`).toEqual({ accepted: false, reason: 'too-far' });
      expect(ram({ x: R1.x + tooFar / Math.SQRT2, y: R1.y + tooFar / Math.SQRT2 }, opts), `28 CSS px diagonal at scale ${s}`).toEqual({ accepted: false, reason: 'too-far' });
    }
  });

  it('[AC-04] magnet off keeps the typed rules: wrong part and occupied still spring back', () => {
    const exact = exactRadiusBoard(0.8);
    expect(resolveL20Drop('domino', { x: R1.x, y: R1.y }, new Set(), L20_SOCKETS, 0, { magnet: false, exactBoard: exact })).toEqual({ accepted: false, reason: 'wrong-part' });
    expect(resolveL20Drop('ramp', { x: R1.x, y: R1.y }, new Set(['R1']), L20_SOCKETS, 0, { magnet: false, exactBoard: exact })).toEqual({ accepted: false, reason: 'occupied' });
  });

  it('[AC-04] with the magnet off the nearest strip slot (40 px apart) still decides inside its exact radius', () => {
    const exact = exactRadiusBoard(1);
    const s500 = L20_SOCKETS.find((s) => s.id === 'slot-500')!;
    expect(resolveL20Drop('domino', { x: s500.x + 5, y: s500.y }, new Set(), L20_SOCKETS, 0, { magnet: false, exactBoard: exact })).toMatchObject({ accepted: true, socketId: 'slot-500' });
  });
});

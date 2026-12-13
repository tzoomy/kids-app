// Workshop features AC-01 / AC-04: the snap magnet switch in the engine (docs/specs/workshop-features.md). Pure TS.
import { describe, expect, it } from 'vitest';
import { BOUNDS, type LegalityContext } from '../../src/games/mysteryEgg/workshop/freePlacement/legality';
import { rectShape } from '../../src/games/mysteryEgg/workshop/freePlacement/geometry';
import { resolveFreeDrop } from '../../src/games/mysteryEgg/workshop/freePlacement/magnet';
import { resolveSocketDrop, type SocketDef } from '../../src/games/mysteryEgg/workshop/engine/placement/sockets';
import { L20_SOCKETS, type L20PartKind, type L20Socket } from './fixtures/workshop-l20/l20.constants';
import { l20Def } from './fixtures/workshop-l20/l20';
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
  opts: { magnet?: boolean; cssPerWorld?: number } = {},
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

});

describe('L20 sockets with the magnet off', () => {
  const R1 = L20_SOCKETS.find((s) => s.id === 'R1')!;
  const ram = (at: { x: number; y: number }, opts?: { magnet?: boolean; cssPerWorld?: number }) => resolveL20Drop('ramp', at, new Set(), L20_SOCKETS, 0, opts);

  it('[AC-04] the exact radius is 24 CSS px converted with the live scale (fallback 0.8 when unknown), never below 12 board px', () => {
    const accepts = (d: number, cssPerWorld?: number) => ram({ x: R1.x + d, y: R1.y }, { magnet: false, cssPerWorld }).accepted;
    expect(accepts(29.9, 0.8)).toBe(true);
    expect(accepts(30.1, 0.8)).toBe(false);
    expect(accepts(23.9, 1)).toBe(true);
    expect(accepts(24.1, 1)).toBe(false);
    for (const unknown of [undefined, 0, -1, Number.NaN]) {
      expect(accepts(29.9, unknown), `scale ${unknown}`).toBe(true);
      expect(accepts(30.1, unknown), `scale ${unknown}`).toBe(false);
    }
    expect(accepts(12, 4)).toBe(true);
    expect(accepts(12.1, 4)).toBe(false);
  });

  it('[AC-04] magnet on (default) is unchanged: 100 board px from R1 still snaps', () => {
    expect(ram({ x: R1.x + 100, y: R1.y })).toEqual({ accepted: true, socketId: 'R1', x: R1.x, y: R1.y });
    expect(ram({ x: R1.x + 100, y: R1.y }, { magnet: true })).toMatchObject({ accepted: true });
  });

  it('[AC-04] magnet off accepts only within the exact radius of the socket centre, otherwise too-far', () => {
    const exact = 30; // 24 CSS px at scale 0.8
    expect(ram({ x: R1.x, y: R1.y }, { magnet: false, cssPerWorld: 0.8 })).toEqual({ accepted: true, socketId: 'R1', x: R1.x, y: R1.y });
    expect(ram({ x: R1.x + exact - 1, y: R1.y }, { magnet: false, cssPerWorld: 0.8 })).toMatchObject({ accepted: true, socketId: 'R1' });
    expect(ram({ x: R1.x + exact + 1, y: R1.y }, { magnet: false, cssPerWorld: 0.8 })).toEqual({ accepted: false, reason: 'too-far' });
    expect(ram({ x: R1.x + 100, y: R1.y }, { magnet: false, cssPerWorld: 0.8 })).toEqual({ accepted: false, reason: 'too-far' });
  });

  it('[AC-04] magnet off: a release at exactly 24 CSS px is accepted at scales 0.5762, 1 and 0.6406, and 28 CSS px is rejected', () => {
    // QA 820x1180 (scale 0.5762): the exact radius is 24 / 0.5762 = 41.65 board px and the boundary is inclusive.
    for (const s of [0.5762, 1, 0.6406]) {
      const opts = { magnet: false, cssPerWorld: s };
      const onEdge = 24 / s;
      const diag = onEdge / Math.SQRT2;
      const tooFar = 28 / s;
      expect(ram({ x: R1.x + onEdge, y: R1.y }, opts), `x edge at scale ${s}`).toEqual({ accepted: true, socketId: 'R1', x: R1.x, y: R1.y });
      expect(ram({ x: R1.x - onEdge, y: R1.y }, opts), `-x edge at scale ${s}`).toMatchObject({ accepted: true, socketId: 'R1' });
      expect(ram({ x: R1.x + diag, y: R1.y + diag }, opts), `diagonal edge at scale ${s}`).toMatchObject({ accepted: true, socketId: 'R1' });
      expect(ram({ x: R1.x + tooFar, y: R1.y }, opts), `28 CSS px at scale ${s}`).toEqual({ accepted: false, reason: 'too-far' });
      expect(ram({ x: R1.x + tooFar / Math.SQRT2, y: R1.y + tooFar / Math.SQRT2 }, opts), `28 CSS px diagonal at scale ${s}`).toEqual({ accepted: false, reason: 'too-far' });
    }
  });

  it('[AC-04] magnet off: the disk is 24 CSS px, not a hair more (24 + 1e-5 in, 24.01 and 24.5 out, review #1)', () => {
    for (const s of [0.5762, 1, 0.6406]) {
      const opts = { magnet: false, cssPerWorld: s };
      const at = (css: number) => ({ x: R1.x + css / s, y: R1.y });
      expect(ram(at(24 + 1e-5), opts), `24.00001 CSS px at scale ${s}`).toMatchObject({ accepted: true, socketId: 'R1' });
      expect(ram(at(24.01), opts), `24.01 CSS px at scale ${s}`).toEqual({ accepted: false, reason: 'too-far' });
      expect(ram(at(24.5), opts), `24.5 CSS px at scale ${s}`).toEqual({ accepted: false, reason: 'too-far' });
    }
  });

  it('[AC-04] magnet off: with the scene round trip (integer CSS pointer -> getWorldPoint) a pixel is in iff its true CSS distance is <= 24', () => {
    // WorkshopScene reads `cameras.main.getWorldPoint(pointer.x, pointer.y)`: board = (cssInt - origin) / scale, cssInt an integer.
    for (const s of [0.5762, 1, 0.6406]) {
      for (const origin of [0, 37, 112.5]) {
        const opts = { magnet: false, cssPerWorld: s };
        const socketCss = origin + R1.x * s;
        let inside = 0;
        let outside = 0;
        for (let k = Math.floor(socketCss) - 30; k <= Math.ceil(socketCss) + 30; k++) {
          const dCss = Math.abs(k - socketCss);
          if (Math.abs(dCss - 24) < 1e-6) continue; // a float tie either way
          const got = ram({ x: (k - origin) / s, y: R1.y }, opts);
          expect(got.accepted, `pixel ${k} (${dCss.toFixed(4)} CSS px) at scale ${s}, origin ${origin}`).toBe(dCss <= 24);
          if (dCss <= 24) inside++;
          else outside++;
        }
        expect(inside).toBeGreaterThan(40);
        expect(outside).toBeGreaterThan(5);
      }
    }
  });

  it('[AC-04] magnet off keeps the 12 board px floor at a large scale (6 board px = 24 CSS px, yet 12 board px is still accepted)', () => {
    const opts = { magnet: false, cssPerWorld: 4 };
    expect(ram({ x: R1.x + 12, y: R1.y }, opts)).toMatchObject({ accepted: true, socketId: 'R1' });
    expect(ram({ x: R1.x + 12.5, y: R1.y }, opts)).toEqual({ accepted: false, reason: 'too-far' });
  });

  it('[AC-04] magnet off keeps the typed rules: wrong part and occupied still spring back', () => {
    expect(resolveL20Drop('domino', { x: R1.x, y: R1.y }, new Set(), L20_SOCKETS, 0, { magnet: false, cssPerWorld: 0.8 })).toEqual({ accepted: false, reason: 'wrong-part' });
    expect(resolveL20Drop('ramp', { x: R1.x, y: R1.y }, new Set(['R1']), L20_SOCKETS, 0, { magnet: false, cssPerWorld: 0.8 })).toEqual({ accepted: false, reason: 'occupied' });
  });

  it('[AC-04] with the magnet off the nearest strip slot (40 px apart) still decides inside its exact radius', () => {
    const s500 = L20_SOCKETS.find((s) => s.id === 'slot-500')!;
    expect(resolveL20Drop('domino', { x: s500.x + 5, y: s500.y }, new Set(), L20_SOCKETS, 0, { magnet: false, cssPerWorld: 0.8 })).toMatchObject({ accepted: true, socketId: 'slot-500' });
  });
});

describe('own-slot snap: slotCtx checks the slot only (#259)', () => {
  const slotWall = { shape: rectShape(60, 60), at: { x: 400, y: 300 } };
  const relaxed = { ...ctx, fixtures: [] };
  const blocked = { ...ctx, fixtures: [slotWall] };
  it('[AC-01] slotCtx replaces the context of the slot check; the drop branch keeps the full context', () => {
    const near = { x: 440, y: 310 };
    expect(resolveFreeDrop('ramp', near, slots, new Set(), 60, blocked)).toEqual({ kind: 'return', reason: 'fixture' });
    expect(resolveFreeDrop('ramp', near, slots, new Set(), 60, blocked, { slotCtx: () => relaxed })).toEqual({ kind: 'snap', slotId: 's1', x: 400, y: 300 });
    // outside the radius the slot never attracts, so the full context refuses the overlapping drop whatever slotCtx says
    expect(resolveFreeDrop('ramp', { x: 440, y: 310 }, slots, new Set(), 20, blocked, { slotCtx: () => relaxed })).toEqual({ kind: 'return', reason: 'fixture' });
    // magnet off: slotCtx is never used
    expect(resolveFreeDrop('ramp', near, slots, new Set(), 60, blocked, { magnet: false, slotCtx: () => relaxed })).toEqual({ kind: 'return', reason: 'fixture' });
  });
});

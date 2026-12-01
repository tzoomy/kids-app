// Workshop L20 typed sockets and the config the child's placements make (docs/specs/workshop-l20.md AC-04).
import { describe, expect, it } from 'vitest';
import { L20_SOCKETS, type L20Config, type L20PartKind, type L20Socket } from '../../src/games/mysteryEgg/workshop/levels/l20.constants';
import { configFromPlacement, l20Def, placementFrom } from '../../src/games/mysteryEgg/workshop/levels/l20';
import { configFromPlacements as placementOf, resolveSocketDrop, variantOf, type SocketDef } from '../../src/games/mysteryEgg/workshop/engine/placement/sockets';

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

// Adapter (Task 13a): the old placement shape (ramp `flipped`) through the engine's generic Placement back to the L20Config.
interface Placement {
  part: L20PartKind;
  socketId: string;
  flipped?: boolean;
}
const configFromPlacements = (placed: readonly Placement[]): L20Config =>
  configFromPlacement(placementOf(placed.map((p) => ({ part: p.part, socketId: p.socketId, variant: variantOf(l20Def, p.part, p.flipped === true) }))));

const none = new Set<string>();

describe('workshop L20 typed sockets', () => {
  it('[AC-04] the socket table is R1 (ramp), strip slots 460/500/580/620 (domino), string A and B (scissors)', () => {
    expect(L20_SOCKETS.map((s) => [s.id, s.type, s.accepts, s.x, s.y])).toEqual([
      ['R1', 'ramp', 'ramp', 200, 440],
      ['slot-460', 'strip', 'domino', 460, 505],
      ['slot-500', 'strip', 'domino', 500, 505],
      ['slot-580', 'strip', 'domino', 580, 505],
      ['slot-620', 'strip', 'domino', 620, 505],
      ['string-A', 'string', 'scissors', 860, 110],
      ['string-B', 'string', 'scissors', 640, 110],
    ]);
  });

  it('[AC-04] each part snaps to the socket that accepts it', () => {
    expect(resolveL20Drop('ramp', { x: 215, y: 470 }, none)).toEqual({ accepted: true, socketId: 'R1', x: 200, y: 440 });
    expect(resolveL20Drop('domino', { x: 462, y: 520 }, none)).toMatchObject({ accepted: true, socketId: 'slot-460' });
    expect(resolveL20Drop('domino', { x: 498, y: 500 }, none)).toMatchObject({ accepted: true, socketId: 'slot-500' });
    expect(resolveL20Drop('domino', { x: 622, y: 500 }, none)).toMatchObject({ accepted: true, socketId: 'slot-620' });
    expect(resolveL20Drop('scissors', { x: 850, y: 130 }, none)).toEqual({ accepted: true, socketId: 'string-A', x: 860, y: 110 });
    expect(resolveL20Drop('scissors', { x: 650, y: 100 }, none)).toMatchObject({ accepted: true, socketId: 'string-B' });
  });

  it('[AC-04] a part dropped on a socket that does not accept it springs back with {accepted:false, reason}', () => {
    expect(resolveL20Drop('domino', { x: 205, y: 445 }, none)).toEqual({ accepted: false, reason: 'wrong-part' });
    expect(resolveL20Drop('scissors', { x: 460, y: 505 }, none)).toEqual({ accepted: false, reason: 'wrong-part' });
    expect(resolveL20Drop('ramp', { x: 580, y: 505 }, none)).toEqual({ accepted: false, reason: 'wrong-part' });
    expect(resolveL20Drop('domino', { x: 860, y: 112 }, none)).toEqual({ accepted: false, reason: 'wrong-part' });
    expect(resolveL20Drop('ramp', { x: 640, y: 112 }, none)).toEqual({ accepted: false, reason: 'wrong-part' });
  });

  it('[AC-04] a drop far from every socket springs back (too-far); a taken socket springs back (occupied)', () => {
    expect(resolveL20Drop('domino', { x: 700, y: 330 }, none)).toEqual({ accepted: false, reason: 'too-far' });
    expect(resolveL20Drop('ramp', { x: 1000, y: 600 }, none)).toEqual({ accepted: false, reason: 'too-far' });
    expect(resolveL20Drop('domino', { x: 462, y: 505 }, new Set(['slot-460']))).toEqual({ accepted: false, reason: 'occupied' });
    expect(resolveL20Drop('ramp', { x: 200, y: 440 }, new Set(['R1']))).toEqual({ accepted: false, reason: 'occupied' });
  });

  it('[AC-04] strip slots only 40 px apart: the nearest slot wins and never hops to a neighbour when taken', () => {
    expect(resolveL20Drop('domino', { x: 478, y: 505 }, none)).toMatchObject({ socketId: 'slot-460' });
    expect(resolveL20Drop('domino', { x: 482, y: 505 }, none)).toMatchObject({ socketId: 'slot-500' });
    expect(resolveL20Drop('domino', { x: 466, y: 505 }, new Set(['slot-460']))).toEqual({ accepted: false, reason: 'occupied' });
  });

  it('[AC-04] the config follows the placements: ramp direction, sorted slots, the string under the scissors', () => {
    const placed: Placement[] = [
      { part: 'ramp', socketId: 'R1', flipped: false },
      { part: 'domino', socketId: 'slot-620' },
      { part: 'domino', socketId: 'slot-460' },
      { part: 'scissors', socketId: 'string-A' },
    ];
    expect(configFromPlacements(placed)).toEqual({ ramp: 'down-right', slots: [460, 620], scissors: 'A' });
    expect(configFromPlacements([{ part: 'ramp', socketId: 'R1', flipped: true }, { part: 'scissors', socketId: 'string-B' }])).toEqual({ ramp: 'down-left', slots: [], scissors: 'B' });
    expect(configFromPlacements([])).toEqual({ ramp: 'none', slots: [], scissors: 'none' });
  });

  it('the L20 def sockets match the socket table (order, type, position, accepted part) and carry the old per-type snap radii', () => {
    const snap = { ramp: 150, strip: 60, string: 110 } as Record<string, number>;
    expect(l20Def.placement.sockets.map((s) => [s.id, s.type, s.accepts, s.at.x, s.at.y, s.snapRadius])).toEqual(
      L20_SOCKETS.map((s) => [s.id, s.type, [s.accepts], s.x, s.y, snap[s.type]]),
    );
  });

  it('configFromPlacement inverts placementFrom on the official and wrong rows', () => {
    for (const p of [...l20Def.solutions, ...l20Def.wrongRows.map((r) => r.placement)]) {
      const config = configFromPlacement(p);
      expect(placementOf(Object.entries(p).map(([socketId, put]) => ({ socketId, ...put })))).toEqual(p);
      expect(configFromPlacement(placementFrom(config))).toEqual(config);
    }
  });
});

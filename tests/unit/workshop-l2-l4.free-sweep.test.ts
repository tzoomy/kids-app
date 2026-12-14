// Workshop L2 / L3 free-placement sweep on the engine (docs/specs/workshop-l2-l4.md AC-09). The kid ramp is dropped on a 30 px grid
// over the playfield; a cell counts only when the free resolver accepts the drop there (fixtures, static parts, bells and the board
// edge: the scene's own rule). Every legal cell runs 5 jittered balls (seeds 1-5, +-2 px) for each facing.
// Guards: the empty board never wins (so a win needs the ramp: the world is deterministic, and a static ramp the ball never touches
// leaves its path exactly as on the empty board); at the solution slot's magnet cells (S1 / A, +-20 px) the ↘ ramp wins at least 48/50
// and the wrong facing (↙) 0/50. Off the slot the ↙ ramp can win when it sits a little left of the chute: the ball lands on the short
// down-right lip at the top of the mirrored polygon (x +29..+94 of RAMP_POLY mirrored). Those cells are bounded to the chute column and
// reported (an open product question, docs/specs/workshop-l2-l4.md); ↘ wins elsewhere are legal free results, counted too.
import { describe, expect, it } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import type { LevelDef, Placement } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import { resolveFreeDropForDef } from '../../src/games/mysteryEgg/workshop/engine/placement/free';
import { simulate } from '../../src/games/mysteryEgg/workshop/engine/simulate';
import { rectShape } from '../../src/games/mysteryEgg/workshop/freePlacement/geometry';
import { FREE_L1_L3 } from './helpers/freeLevels';

const Matter = MatterModule as unknown as WorkshopMatter;
const RAMP = { kind: 'ramp', shape: rectShape(240, 140) }; // the part-ramp art box, as the scene resolves a drop
type P = { x: number; y: number };

const winsAt = (def: LevelDef, placement: Placement, seeds: number): number => {
  let n = 0;
  for (let seed = 1; seed <= seeds; seed++) if (simulate(Matter, def, placement, { seed, jitter: 2 }).run.result === 'win') n++;
  return n;
};
/** A free drop the resolver accepts (no magnet: the cell itself), as the Placement entry the scene writes. */
const freePlacement = (def: LevelDef, at: P, variant: string): Placement | null => {
  const drop = resolveFreeDropForDef(def, RAMP, at, new Set(), []);
  if (!drop.accepted) return null;
  return { [drop.socketId]: { part: 'ramp', variant, at: { x: drop.x, y: drop.y } } };
};

const report: string[] = [];

for (const [level, slot] of [[2, 'S1'], [3, 'A']] as const) {
  describe(`workshop L${String(level)} free-placement sweep (engine, 30 px grid, 5 jittered runs per cell)`, () => {
    const def = FREE_L1_L3[level]; // the frozen free L2 / L3 (the live ones are sockets levels since PR #237)
    const cells: P[] = [];
    for (let y = 60; y <= 690; y += 30) for (let x = 60; x <= 1230; x += 30) if (freePlacement(def, { x, y }, 'down-right')) cells.push({ x, y });

    it(`[AC-09] L${String(level)}: the empty board never wins (a win needs the kid ramp: no chain bypass)`, () => {
      expect(winsAt(def, {}, 50)).toBe(0);
    });

    it(`[AC-09] L${String(level)}: the wrong facing (↙) never wins at the ${slot} hint slot (its magnet cells, +-20 px, 50 runs each)`, { timeout: 120_000 }, () => {
      const at = def.placement.sockets.find((s) => s.id === slot)?.at as P;
      for (const dx of [-20, 0, 20]) {
        for (const dy of [-20, 0, 20]) {
          const p = freePlacement(def, { x: at.x + dx, y: at.y + dy }, 'down-left') as Placement;
          expect(winsAt(def, p, 50), `ramp ↙ at ${String(at.x + dx)},${String(at.y + dy)}`).toBe(0);
        }
      }
    });

    it(`[AC-09] L${String(level)}: off the slot, a ↙ win exists only under the chute (the ball on the ramp's short top lip, |x - 640| <= 140); counted for the PR`, { timeout: 180_000 }, () => {
      expect(cells.length).toBeGreaterThan(100);
      const winners = cells.filter((c) => winsAt(def, freePlacement(def, c, 'down-left') as Placement, 5) > 0);
      report.push(`L${String(level)} ↙ off-slot wins (lip): ${String(winners.length)}: ${winners.map((c) => `${String(c.x)},${String(c.y)}`).join(' ')}`);
      for (const c of winners) expect(Math.abs(c.x - 640), `↙ win at ${String(c.x)},${String(c.y)}`).toBeLessThanOrEqual(140);
    });

    it(`[AC-09] L${String(level)}: the ${slot} magnet cells (+-20 px) win at least 48/50 with the ↘ ramp`, { timeout: 120_000 }, () => {
      const at = def.placement.sockets.find((s) => s.id === slot)?.at as P;
      for (const dx of [-20, 0, 20]) {
        for (const dy of [-20, 0, 20]) {
          const p = freePlacement(def, { x: at.x + dx, y: at.y + dy }, 'down-right');
          expect(p, `cell ${String(at.x + dx)},${String(at.y + dy)} is legal`).not.toBeNull();
          expect(winsAt(def, p as Placement, 50), `ramp ↘ at ${String(at.x + dx)},${String(at.y + dy)}`).toBeGreaterThanOrEqual(48);
        }
      }
    });

    it(`[AC-09] L${String(level)}: counts the ↘ cells that win (legal free results, for the PR)`, { timeout: 180_000 }, () => {
      const winning = cells.filter((c) => winsAt(def, freePlacement(def, c, 'down-right') as Placement, 5) > 0);
      report.push(`L${String(level)}: ${String(cells.length)} legal cells; ↘ wins in ${String(winning.length)}: ${winning.map((c) => `${String(c.x)},${String(c.y)}`).join(' ')}`);
      // eslint-disable-next-line no-console
      console.log(`\n${report.join('\n')}`);
      expect(winning.length).toBeGreaterThan(0);
    });
  });
}

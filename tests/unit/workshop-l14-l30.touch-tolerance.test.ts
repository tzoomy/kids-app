// Workshop levels L14-L30, touch tolerance (AC-04 / AC-39, PR #237): with the magnet off nothing snaps a drop onto its hint slot, so a child
// who lands a part ~10 px off the designed pose must still win. Every L14-L30 solution is shifted as a whole by +-10 px in x and in y (4
// directions) and by the diagonal touch case (+9, -7): each shifted pose must be a LEGAL drop (physics body, fixtures, keep-outs) and the
// level must still win at least 45 of the 50 seeded sims (jitter 2). The registry test pins the exact pose 50/50; this guard pins the slack.
import { describe, expect, it } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import type { Placement } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import { simulate } from '../../src/games/mysteryEgg/workshop/engine/simulate';
import { bodyShapeFor, freeLegalityContext } from '../../src/games/mysteryEgg/workshop/engine/placement/free';
import { checkPlacement } from '../../src/games/mysteryEgg/workshop/freePlacement/legality';
import { arrivalAngle } from '../../src/games/mysteryEgg/workshop/freePlacement/rotation';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';
import { sleeperKeepOuts } from '../../src/games/mysteryEgg/workshop/levelScene';
import { PACK_KEEP_OUTS } from '../../src/games/mysteryEgg/workshop/packLayout';

const Matter = MatterModule as unknown as WorkshopMatter;
const IDS = Array.from({ length: 17 }, (_, i) => i + 14);
const OFFSETS: ReadonlyArray<readonly [string, number, number]> = [['+x', 10, 0], ['-x', -10, 0], ['+y', 0, 10], ['-y', 0, -10], ['touch', 9, -7]];
const SEEDS = 50;
const BAR = 45; // 90 % of the 50 seeds

/** The whole solution shifted by (dx, dy), plus the socket ids whose shifted body is not a legal drop. */
function shifted(id: number, dx: number, dy: number): { placement: Placement; illegal: string[] } {
  const def = LEVELS[id];
  const keepOuts = [...PACK_KEEP_OUTS, ...sleeperKeepOuts(def)];
  const placement: Placement = {};
  const illegal: string[] = [];
  for (const [sid, put] of Object.entries(def.solutions[0])) {
    const at = { x: put.at!.x + dx, y: put.at!.y + dy };
    placement[sid] = { ...put, at };
    const flipped = put.variant !== undefined && def.tray.find((t) => t.part === put.part)?.variants?.[1] === put.variant;
    const shape = bodyShapeFor(def, put.part, at, { socketId: sid, flipped, angle: put.angle ?? arrivalAngle(def, put.part) });
    const check = shape ? checkPlacement(freeLegalityContext(def, shape, [], keepOuts), at) : undefined;
    if (!check) illegal.push(`${sid}:no-body`);
    else if (!check.ok) illegal.push(`${sid}:${check.reason}`);
  }
  return { placement, illegal };
}

describe('workshop levels L14-L30 touch tolerance (magnet off)', () => {
  it('[AC-04] every L14-L30 solution shifted by +-10 px in x and in y, and by the touch diagonal (+9,-7), is a legal drop and still wins', () => {
    const failures: string[] = [];
    for (const id of IDS) {
      const def = LEVELS[id];
      for (const [name, dx, dy] of OFFSETS) {
        const { placement, illegal } = shifted(id, dx, dy);
        if (illegal.length > 0) failures.push(`L${id} ${name}: illegal drop ${illegal.join(', ')}`);
        let wins = 0;
        for (let seed = 1; seed <= SEEDS; seed++) if (simulate(Matter, def, placement, { seed, jitter: 2 }).run.result === 'win') wins++;
        if (wins < BAR) failures.push(`L${id} ${name}: ${wins}/${SEEDS} wins (bar ${BAR})`);
      }
    }
    expect(failures).toEqual([]);
  }, 120_000);
});

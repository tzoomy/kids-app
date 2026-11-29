// AC-10: the L1 ramp on the app's own headless physics (machine.ts, 60 Hz, +-2 px jitter) wins only in the intent region.
// Procedure (the notes' 2-stage sweep, scaled for CI): a 30 px grid over the whole playfield plus a 10 px grid around the
// band (x 340-620, y 340-560); every legal cell runs 5 jittered balls (centre + 4 corners); a cell with a win is re-run 50
// times (25 ball offsets x 2 ramp offsets). Illegal placements are rejected drops, not wins. About 10-15 s.
// Decided by the owner (2026-11-29): the FRINGE of partial wins within about 60 px of the reliable band is ACCEPTED (legal,
// chain-intact physics results, not a wrong lesson). The guards: no reliable (>= 48/50) win outside the region dilated by the
// fringe's inner edge (20 px), 0 wins beyond the fringe (60 px), 0 wins with no ramp, 0 wins from illegal placements (they are
// rejected before Play), 0 chain bypass (every win touches the ramp), wrong part / facing cannot be placed (see the l1 tests).
import { describe, expect, it } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import { Machine, RUN_WATCHER_CONFIG, simulateRun, type MatterLib } from '../../src/games/mysteryEgg/machine';
import { RUN_TIMEOUT_STEPS, RunWatcher, type RunResult } from '../../src/games/mysteryEgg/run';
import { BALL } from '../../src/games/mysteryEgg/layout';
import { RAMP_SLOT } from '../../src/games/mysteryEgg/layout';
import { RAMP_INTENT_REGION, l1RampContext, resolveL1Drop } from '../../src/games/mysteryEgg/workshop/freePlacement/l1Board';
import { checkPlacement } from '../../src/games/mysteryEgg/workshop/freePlacement/legality';
import { magnetRadiusBoard } from '../../src/games/mysteryEgg/workshop/freePlacement/scale';

const Matter = MatterModule as unknown as MatterLib;
type P = { x: number; y: number };

function inside(poly: readonly P[], p: P): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}
function distToEdges(poly: readonly P[], p: P): number {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2));
    best = Math.min(best, Math.hypot(p.x - (a.x + t * (b.x - a.x)), p.y - (a.y + t * (b.y - a.y))));
  }
  return best;
}
/** The accepted fringe of partial wins: wins may exist up to this far outside the reliable region, never beyond (px). */
const FRINGE_PX = 60;
/** Signed distance to the region: negative inside, positive outside. */
const signedDist = (p: P): number => (inside(RAMP_INTENT_REGION, p) ? -1 : 1) * distToEdges(RAMP_INTENT_REGION, p);

const wins = (at: P, balls: P[], ramps: P[]): number => {
  let n = 0;
  for (const b of balls) for (const r of ramps) if (simulateRun(Matter, { rampPlaced: true, ballOffset: b, rampAt: { x: at.x + r.x, y: at.y + r.y } }).result.status === 'success') n++;
  return n;
};
const CORNERS: P[] = [{ x: 0, y: 0 }, { x: -2, y: -2 }, { x: 2, y: -2 }, { x: -2, y: 2 }, { x: 2, y: 2 }];
const FIFTY_BALLS: P[] = [];
for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) FIFTY_BALLS.push({ x: dx, y: dy });
const FIFTY_RAMPS: P[] = [{ x: 0, y: 0 }, { x: 2, y: 2 }];

describe('L1 ramp placement sweep (headless physics)', () => {
  const ctx = l1RampContext();
  const cells: P[] = [];
  const seen = new Set<string>();
  const add = (x: number, y: number): void => {
    if (!seen.has(`${x},${y}`) && checkPlacement(ctx, { x, y }).ok) {
      seen.add(`${x},${y}`);
      cells.push({ x, y });
    }
  };
  for (let y = 60; y <= 700; y += 30) for (let x = 60; x <= 1230; x += 30) add(x, y);
  for (let y = 340; y <= 560; y += 10) for (let x = 340; x <= 620; x += 10) add(x, y);
  const sweep = new Map<string, number>();
  const sweepRan = (): Map<string, number> => {
    if (sweep.size) return sweep;
    for (const c of cells) {
      if (wins(c, [{ x: 0, y: 0 }, ...CORNERS], [{ x: 0, y: 0 }]) > 0) sweep.set(`${c.x},${c.y}`, wins(c, FIFTY_BALLS, FIFTY_RAMPS));
      else sweep.set(`${c.x},${c.y}`, 0);
    }
    return sweep;
  };

  it('[AC-10] inside the intent region (eroded by 10 px) every legal cell wins at least 48 of 50 runs', () => {
    const core = cells.filter((c) => signedDist(c) <= -10);
    expect(core.length).toBeGreaterThan(5);
    for (const c of core) expect(sweepRan().get(`${c.x},${c.y}`), `ramp at ${c.x},${c.y}`).toBeGreaterThanOrEqual(48);
  }, 180_000);

  it('[AC-10] outside the region dilated by 20 px no cell is reliable, and every win lies within the accepted 60 px fringe of the region (no far pocket)', () => {
    let far = 0;
    for (const c of cells) {
      const n = sweepRan().get(`${c.x},${c.y}`) ?? 0;
      const d = signedDist(c);
      if (d > 20) expect(n, `reliable cell outside the dilated region: ${c.x},${c.y}`).toBeLessThan(48);
      if (d > FRINGE_PX) {
        expect(n, `win far from the region: ${c.x},${c.y}`).toBe(0);
        far++;
      }
    }
    expect(far).toBeGreaterThan(100); // the sweep really covered the board
  }, 180_000);

  it('[AC-10] the hint slot sits at the centre of the reliable region (within 10 px of the centroid of the reliable 10 px cells)', () => {
    const reliable = cells.filter((c) => (sweepRan().get(`${c.x},${c.y}`) ?? 0) >= 48 && c.x >= 340 && c.x <= 620 && c.y >= 340 && c.y <= 560 && c.x % 10 === 0 && c.y % 10 === 0);
    expect(reliable.length).toBeGreaterThan(30);
    const cx = reliable.reduce((a, c) => a + c.x, 0) / reliable.length;
    const cy = reliable.reduce((a, c) => a + c.y, 0) / reliable.length;
    expect(Math.hypot(RAMP_SLOT.x - cx, RAMP_SLOT.y - cy), `centroid ${cx.toFixed(1)},${cy.toFixed(1)}`).toBeLessThan(10);
    expect(inside(RAMP_INTENT_REGION, RAMP_SLOT)).toBe(true);
    expect(signedDist(RAMP_SLOT)).toBeLessThanOrEqual(-10);
  }, 180_000);

  it('[AC-10] the ramp at the slot wins 50 of 50, and with no ramp the ball never rings the bell', () => {
    expect(wins(RAMP_SLOT, FIFTY_BALLS, FIFTY_RAMPS)).toBe(50);
    for (const b of FIFTY_BALLS) expect(simulateRun(Matter, { rampPlaced: false, ballOffset: b }).result.status).toBe('fail');
  });

  it('[AC-10] every placement the sim finds winning but the board rejects is a rejected drop (the legality replay)', () => {
    // The ramp on the shelf, the bell, the table and the wall can win by overlap kicks; the live check must reject them all.
    const cases: [string, P][] = [['shelf', { x: 210, y: 300 }], ['table', { x: 750, y: 540 }], ['bell', { x: 800, y: 490 }], ['right wall', { x: 900, y: 470 }], ['floor', { x: 640, y: 700 }]];
    for (const [name, at] of cases) expect(checkPlacement(ctx, at).ok, name).toBe(false);
  });

  it('[AC-10] no chain bypass: in every winning legal cell the ball really touches the ramp before it rings the bell', () => {
    // A run with contact tracking: the ball centre comes within one ball radius (+2 px) of the ramp wedge at some step.
    const touchesRamp = (at: P): { won: boolean; touched: boolean } => {
      const engine = Matter.Engine.create();
      const machine = new Machine(Matter, engine);
      machine.placeRampAt(at);
      machine.launch();
      const watcher = new RunWatcher(RUN_WATCHER_CONFIG);
      const verts = machine.rampVertices();
      let touched = false;
      let result: RunResult = { status: 'running' };
      for (let n = 0; result.status === 'running' && n < RUN_TIMEOUT_STEPS + 5; n++) {
        const sample = machine.step();
        result = watcher.update(sample);
        if (distToEdges(verts, { x: sample.x, y: sample.y }) <= BALL.radius + 2) touched = true;
      }
      machine.dispose();
      return { won: result.status === 'success', touched };
    };
    let winning = 0;
    for (const c of cells) {
      if ((sweepRan().get(`${c.x},${c.y}`) ?? 0) === 0) continue;
      const r = touchesRamp(c);
      if (r.won) {
        winning++;
        expect(r.touched, `a win without touching the ramp at ${c.x},${c.y}`).toBe(true);
      }
    }
    expect(winning).toBeGreaterThan(30);
  }, 180_000);

  it('[AC-10] illegal placements never reach Play: every cell the sim finds winning with an overlap is rejected by the live check', () => {
    // Raw sweep that ignores legality: wherever the ramp overlaps the board and still wins, the live check must say no.
    let overlapWins = 0;
    for (let y = 60; y <= 700; y += 30) {
      for (let x = 60; x <= 1230; x += 30) {
        if (checkPlacement(ctx, { x, y }).ok) continue;
        if (wins({ x, y }, [{ x: 0, y: 0 }], [{ x: 0, y: 0 }]) === 0) continue;
        overlapWins++;
        // The release at that overlapping cell is never placed there: it returns, or the magnet moves it to the (legal) slot.
        expect(resolveL1Drop('ramp', { x, y }, magnetRadiusBoard(1)).kind, `a winning overlap must not stay: ${x},${y}`).not.toBe('free');
      }
    }
    expect(overlapWins).toBeGreaterThan(0); // overlaps DO win on this physics (kicks), which is exactly why they are rejected
  }, 180_000);
});

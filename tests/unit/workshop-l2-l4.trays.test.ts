// Workshop L2-L4 trays and board poses (docs/specs/workshop-l2-l4.md AC-07). L2: two ramps (↘ and ↙) that never flip and keep their
// facing in the Placement; L3: one ramp that arrives ↙ and flips on a tap once placed (a return to the tray keeps its flip); L4: the plank stands
// at 90° on its spot, the decoy ramp sits at the sim pose in P1 and is refused on P2 / P3.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';
import { FREE_L1_L3 } from './helpers/freeLevels';
import { flipToggle } from '../../src/games/mysteryEgg/workshop/engine/placement/facing';
import { configFromPlacements, placedPartsOf, resolveSocketDrop, variantOf } from '../../src/games/mysteryEgg/workshop/engine/placement/sockets';
import { minHitWorld } from '../../src/games/mysteryEgg/workshop/engine/placement/touch';
import { PACK_KEEP_OUTS, PACK_TRAYS, packBoardPose } from '../../src/games/mysteryEgg/workshop/packLayout';
import { resolveFreeDropForDef } from '../../src/games/mysteryEgg/workshop/engine/placement/free';
import { rectShape } from '../../src/games/mysteryEgg/workshop/freePlacement/geometry';
import { sleeperKeepOuts } from '../../src/games/mysteryEgg/workshop/levelScene';

const PATH = 'src/games/mysteryEgg/workshop/WorkshopScene.ts';
const source = existsSync(PATH) ? readFileSync(PATH, 'utf8') : '';
function blockAt(text: string, from: number): string {
  const open = text.indexOf('{', from);
  if (from < 0 || open < 0) return '';
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return text.slice(open, i + 1);
  }
  return '';
}
function methodBody(text: string, name: string): string {
  const m = new RegExp(`\\n\\s*(?:(?:private|protected|public)\\s+)?${name}\\([^)]*\\)(?::\\s*[\\w<>|. ]+)?\\s*\\{`).exec(text);
  return m ? blockAt(text, m.index) : '';
}

describe('workshop L2-L4 trays', () => {
  it('[AC-07] every pack tray has one view per def tray copy, with the def kinds', () => {
    for (const n of [2, 3, 4] as const) {
      const def = LEVELS[n];
      for (const item of def.tray) expect(PACK_TRAYS[n].filter((v) => v.kind === item.part)).toHaveLength(item.count);
    }
  });

  it('[AC-07] L2: two ramps, ↘ and ↙, flip none; each keeps its facing in the Placement (variant)', () => {
    const def = LEVELS[2];
    expect(def.tray).toEqual([expect.objectContaining({ part: 'ramp', count: 2, flip: 'none' })]);
    const [a, b] = PACK_TRAYS[2];
    expect([a.startFlipped === true, b.startFlipped === true]).toEqual([false, true]);
    expect(variantOf(def, 'ramp', a.startFlipped === true)).toBe('down-right');
    expect(variantOf(def, 'ramp', b.startFlipped === true)).toBe('down-left');
    const views = [
      { kind: 'ramp', socketId: 'S2', flipped: true },
      { kind: 'ramp', socketId: 'S1', flipped: false },
    ];
    const free = new Map([['S1', { x: 640, y: 380 }], ['S2', { x: 1000, y: 300 }]]);
    // L2 has the L1-L13 far-drop shape (free mode, PR #237): the Placement keeps the facing and writes the pose, like the frozen free L2.
    expect(configFromPlacements(placedPartsOf(def, views, free, () => undefined))).toEqual({
      S2: { part: 'ramp', variant: 'down-left', at: { x: 1000, y: 300 } },
      S1: { part: 'ramp', variant: 'down-right', at: { x: 640, y: 380 } },
    });
    expect(configFromPlacements(placedPartsOf(FREE_L1_L3[2], views, free, () => undefined))).toEqual({
      S2: { part: 'ramp', variant: 'down-left', at: { x: 1000, y: 300 } },
      S1: { part: 'ramp', variant: 'down-right', at: { x: 640, y: 380 } },
    });
  });

  it('[AC-07] L3: the ramp arrives ↙ and a tap flips it to ↘ (flip tap)', () => {
    const def = LEVELS[3];
    const [ramp] = PACK_TRAYS[3];
    expect(def.tray[0].flip).toBe('tap');
    expect(ramp.startFlipped).toBe(true);
    expect(variantOf(def, 'ramp', true)).toBe('down-left');
    const next = flipToggle(ramp, true);
    expect(next.flipped).toBe(false);
    expect(variantOf(def, 'ramp', next.flipped)).toBe('down-right');
  });

  it('[AC-07] the base scene starts a part at its tray facing; a return to the tray keeps its current flip (lead decision, #251 follow-ups)', () => {
    expect(methodBody(source, 'makePart')).toMatch(/flipped: def\.startFlipped === true/);
    const tray = methodBody(source, 'returnToTray');
    expect(tray).toMatch(/poseKeptOnTrayReturn\(\{ flipped: part\.flipped, angle: this\.partAngle\.get\(def\.id\) \}\)/);
    expect(tray).not.toMatch(/part\.flipped = def\.startFlipped/);
    // The tray scale keeps the facing sign (a ↙ ramp is drawn mirrored in the tray too).
    expect(methodBody(source, 'returnToTray')).toMatch(/scaleX: this\.traySign\(part\) \* def\.trayScale/);
  });

  it('[AC-07] L4: the plank stands at 90° centred on its spot; the ramp sits at the sim pose (812, 580) in P1', () => {
    const def = LEVELS[4];
    const P1 = def.placement.sockets.find((s) => s.id === 'P1');
    expect(P1?.at).toEqual({ x: 802, y: 580 });
    expect(packBoardPose(4, 'plank', 'P1', P1?.at ?? { x: 0, y: 0 })).toEqual({ x: 802, y: 580, angle: 90 });
    expect(packBoardPose(4, 'plank', 'P3', { x: 1080, y: 580 })).toEqual({ x: 1080, y: 580, angle: 90 });
    expect(packBoardPose(4, 'ramp', 'P1', P1?.at ?? { x: 0, y: 0 })).toEqual({ x: 812, y: 580, angle: 0 });
    // Every other level / part: the drop pose, unturned.
    expect(packBoardPose(2, 'ramp', 'S1', { x: 640, y: 380 })).toEqual({ x: 640, y: 380, angle: 0 });
    expect(methodBody(source, 'place')).toMatch(/this\.boardPose\(part\.def, socketId, \{ x, y \}\)/);
    // A Play during Bip's slide finishes it at the same board pose (a standing plank stays standing).
    expect(methodBody(source, 'finishBipSlide')).toMatch(/this\.boardPose\(slide\.part\.def, /);
    expect(methodBody(source, 'finishBipSlide')).not.toMatch(/setAngle\(0\)/);
  });

  it('[AC-07] L4: the ramp is refused on P2 and P3 (they take the plank only); P1 takes both', () => {
    const def = LEVELS[4];
    const sockets = def.placement.sockets;
    const touch = minHitWorld(1);
    for (const id of ['P2', 'P3']) {
      const at = sockets.find((s) => s.id === id)?.at ?? { x: 0, y: 0 };
      expect(resolveSocketDrop('ramp', at, new Set(), sockets, touch, { magnet: true, cssPerWorld: 1 })).toMatchObject({ accepted: false });
      expect(resolveSocketDrop('plank', at, new Set(), sockets, touch, { magnet: true, cssPerWorld: 1 })).toMatchObject({ accepted: true, socketId: id });
    }
    for (const kind of ['plank', 'ramp']) expect(resolveSocketDrop(kind, { x: 802, y: 580 }, new Set(), sockets, touch, { magnet: true, cssPerWorld: 1 })).toMatchObject({ accepted: true, socketId: 'P1' });
  });

  it('[AC-07] free mode (L2, L3): a ramp cannot rest under the home button; the hint slots stay legal with the keep-outs', () => {
    const ramp = { kind: 'ramp', shape: rectShape(240, 140) };
    for (const n of [2, 3] as const) {
      const def = FREE_L1_L3[n]; // the frozen free L2 / L3 (live ones are sockets levels since PR #237)
      expect(resolveFreeDropForDef(def, ramp, { x: 1100, y: 130 }, new Set(), [], PACK_KEEP_OUTS)).toMatchObject({ accepted: false });
      expect(resolveFreeDropForDef(def, ramp, { x: 1100, y: 130 }, new Set(), [])).toMatchObject({ accepted: true }); // legal without them
      for (const s of def.placement.sockets.filter((x) => x.type === 'ramp')) {
        expect(resolveFreeDropForDef(def, ramp, s.at, new Set(), [], [...PACK_KEEP_OUTS, ...sleeperKeepOuts(def)]), `${s.id} stays legal with the sleeper box too`).toMatchObject({ accepted: true });
      }
    }
    const scene = readFileSync('src/games/mysteryEgg/workshop/WorkshopLevelScene.ts', 'utf8');
    expect(scene).toMatch(/protected freeKeepOuts\(\): readonly Placed\[\] \{\s*return \[\.\.\.PACK_KEEP_OUTS, \.\.\.sleeperKeepOuts\(this\.def\)\];/);
  });
});

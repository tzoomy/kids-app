// Workshop L2-L4 trays and board poses (docs/specs/workshop-l2-l4.md AC-07). L2: two ramps (↘ and ↙) that never flip and keep their
// facing in the Placement; L3: one ramp that arrives ↙, flips on a tap once placed and is ↙ again back in the tray; L4: the plank stands
// at 90° on its spot, the decoy ramp sits at the sim pose in P1 and is refused on P2 / P3.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';
import { flipToggle } from '../../src/games/mysteryEgg/workshop/engine/placement/facing';
import { configFromPlacements, placedPartsOf, resolveSocketDrop, variantOf } from '../../src/games/mysteryEgg/workshop/engine/placement/sockets';
import { minHitWorld } from '../../src/games/mysteryEgg/workshop/engine/placement/touch';
import { PACK_KEEP_OUTS, PACK_TRAYS, packBoardPose } from '../../src/games/mysteryEgg/workshop/packLayout';
import { resolveFreeDropForDef } from '../../src/games/mysteryEgg/workshop/engine/placement/free';
import { rectShape } from '../../src/games/mysteryEgg/workshop/freePlacement/geometry';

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
    expect(configFromPlacements(placedPartsOf(def, views, free, () => undefined))).toEqual({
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

  it('[AC-07] the base scene starts a part at its tray facing and puts it back there when it returns to the tray', () => {
    expect(methodBody(source, 'makePart')).toMatch(/flipped: def\.startFlipped === true/);
    expect(methodBody(source, 'returnToTray')).toMatch(/part\.flipped = def\.startFlipped === true/);
    // The tray scale keeps the facing sign (a ↙ ramp is drawn mirrored in the tray too).
    expect(methodBody(source, 'returnToTray')).toMatch(/scaleX: this\.traySign\(part\) \* def\.trayScale/);
  });

  it('[AC-07] L4: the plank stands at 90° centred on its spot (Band 1 split: no decoy ramp); L5: the plank lies flat (0°) over the gap', () => {
    const def = LEVELS[4];
    const P1 = def.placement.sockets.find((s) => s.id === 'P1');
    expect(P1?.at).toEqual({ x: 802, y: 580 });
    expect(packBoardPose(4, 'plank', 'P1', P1?.at ?? { x: 0, y: 0 })).toEqual({ x: 802, y: 580, angle: 90 });
    const G = LEVELS[5].placement.sockets.find((s) => s.id === 'G');
    expect(packBoardPose(5, 'plank', 'G', G?.at ?? { x: 0, y: 0 })).toEqual({ ...G?.at, angle: 0 });
    // Every other level / part: the drop pose, unturned.
    expect(packBoardPose(2, 'ramp', 'S1', { x: 640, y: 380 })).toEqual({ x: 640, y: 380, angle: 0 });
    expect(methodBody(source, 'place')).toMatch(/this\.boardPose\(part\.def, socketId, \{ x, y \}\)/);
    // A Play during Bip's slide finishes it at the same board pose (a standing plank stays standing).
    expect(methodBody(source, 'finishBipSlide')).toMatch(/this\.boardPose\(slide\.part\.def, /);
    expect(methodBody(source, 'finishBipSlide')).not.toMatch(/setAngle\(0\)/);
  });

  it('[AC-07] L4 (Band 1 split): P1 is the only spot and takes the plank within its 130 px radius; L6: the plank decoy is refused on A, the ramp snaps there', () => {
    const def = LEVELS[4];
    const sockets = def.placement.sockets;
    const touch = minHitWorld(1);
    expect(sockets.map((s) => s.id)).toEqual(['P1']);
    expect(resolveSocketDrop('plank', { x: 802 + 120, y: 580 }, new Set(), sockets, touch, { magnet: true, cssPerWorld: 1 })).toMatchObject({ accepted: true, socketId: 'P1' });
    expect(resolveSocketDrop('ramp', { x: 802, y: 580 }, new Set(), sockets, touch, { magnet: true, cssPerWorld: 1 })).toMatchObject({ accepted: false, reason: 'wrong-part' });
    const l6 = LEVELS[6].placement.sockets;
    const A = l6.find((s) => s.id === 'A')?.at ?? { x: 0, y: 0 };
    expect(resolveSocketDrop('plank', A, new Set(), l6, touch, { magnet: true, cssPerWorld: 1 })).toMatchObject({ accepted: false, reason: 'wrong-part' });
    expect(resolveSocketDrop('ramp', A, new Set(), l6, touch, { magnet: true, cssPerWorld: 1 })).toMatchObject({ accepted: true, socketId: 'A' });
  });

  it('[AC-07] free mode (L2, L3): a ramp cannot rest under the home button; the hint slots stay legal with the keep-outs', () => {
    const ramp = { kind: 'ramp', shape: rectShape(240, 140) };
    for (const n of [2, 3] as const) {
      const def = LEVELS[n];
      expect(resolveFreeDropForDef(def, ramp, { x: 1100, y: 130 }, new Set(), [], PACK_KEEP_OUTS)).toMatchObject({ accepted: false });
      expect(resolveFreeDropForDef(def, ramp, { x: 1100, y: 130 }, new Set(), [])).toMatchObject({ accepted: true }); // legal without them
      for (const s of def.placement.sockets.filter((x) => x.type === 'ramp')) {
        expect(resolveFreeDropForDef(def, ramp, s.at, new Set(), [], PACK_KEEP_OUTS), `${s.id} stays legal`).toMatchObject({ accepted: true });
      }
    }
    const scene = readFileSync('src/games/mysteryEgg/workshop/WorkshopLevelScene.ts', 'utf8');
    expect(scene).toMatch(/protected freeKeepOuts\(\): readonly Placed\[\] \{\s*return PACK_KEEP_OUTS;/);
  });
});

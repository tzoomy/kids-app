// Workshop level progression per profile (docs/specs/home-workshop.md AC-13, AC-14, AC-16 unit half). Pure logic, no Phaser.
import { describe, expect, it } from 'vitest';
import { WORKSHOP_LEVEL_SCENES } from '../../src/game/previewRoute';
import {
  FINISHED_SCENE,
  WORKSHOP_GROUP_SIZE,
  advanceAfterWin,
  availableWorkshopLevels,
  highestCompletedWorkshopLevel,
  nextAvailableLevel,
  recordWorkshopWinAndSave,
  resumeLevel,
  workshopEntry,
  workshopFinished,
  workshopGroupOf,
  workshopHubScene,
  workshopLevelScenes,
  workshopOpensPicker,
  workshopPickerLevels,
  workshopSceneFor,
} from '../../src/games/mysteryEgg/workshopLevels';
import {
  createProgress,
  loadProgress,
  markIntroSeen,
  mysteryEggKey,
  recordEggPiece,
  recordLevel,
  repairProgress,
  saveProgress,
  seedToSave,
} from '../../src/games/mysteryEgg/progress';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';
import {
  PICKER_ART_IDS,
  cardPictureBoxes,
  cardSlotRect,
  fitInBox,
  frameRectFor,
  pickerArtIds,
  pickerCards,
  pickerFaceArt,
  pickerLayout,
  pickerPageCount,
  pickerPageLevels,
  pickerSleeperArt,
  pickerStartPage,
  CARD_BODY,
} from '../../src/games/mysteryEgg/workshop/levelPicker';
import { allAssetsManifest, displaySize } from '../../src/games/mysteryEgg/assets';
import { boardFitScale } from '../../src/games/mysteryEgg/workshop/hud';

function memory(): { getItem(k: string): string | null; setItem(k: string, v: string): void; data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe('workshop level registry', () => {
  it('[AC-13] every level config is a level, sorted ascending, no hardcoded 20', () => {
    expect(workshopLevelScenes()).toEqual({ ...WORKSHOP_LEVEL_SCENES });
    expect(availableWorkshopLevels({ 20: 'A', 7: 'B', 1: 'C' })).toEqual([1, 7, 20]);
    expect(workshopLevelScenes({ 7: 'S7' })).toEqual({ 7: 'S7' });
  });

  it('[AC-13] next available level: 1 -> next registered; {1,7,20}: 1 -> 7 -> 20; past the last level = finished (last + 1)', () => {
    expect(nextAvailableLevel(1, availableWorkshopLevels())).toBe(Math.min(...availableWorkshopLevels().filter((l) => l > 1)));
    expect(nextAvailableLevel(1, [1, 7, 20])).toBe(7);
    expect(nextAvailableLevel(7, [1, 7, 20])).toBe(20);
    expect(nextAvailableLevel(20, [1, 7, 20])).toBe(21);
    expect(nextAvailableLevel(1, [1])).toBe(2);
    expect(nextAvailableLevel(5, [1, 7, 20])).toBe(7);
    expect(nextAvailableLevel(25, [1, 7, 20])).toBe(26);
  });

  it('[AC-13] workshopSceneFor maps a level to its scene, falling back to the first level', () => {
    expect(workshopSceneFor(1)).toBe('WorkshopL1Scene');
    expect(workshopSceneFor(4)).toBe('WorkshopL4Scene');
    expect(workshopSceneFor(7, { 1: 'S1', 7: 'S7' })).toBe('S7');
    expect(workshopSceneFor(99)).toBe('WorkshopL1Scene');
  });

  it('[AC-13] the hub opens the resume level, and the end screen once every level is won', () => {
    expect(workshopHubScene(createProgress(), { 1: 'S1', 7: 'S7' })).toBe('S1');
    expect(workshopHubScene(repairProgress({ workshopLevel: 7 }), { 1: 'S1', 7: 'S7' })).toBe('S7');
    expect(workshopFinished(repairProgress({ workshopLevel: 8 }), [1, 7])).toBe(true);
    expect(workshopHubScene(repairProgress({ workshopLevel: 8 }), { 1: 'S1', 7: 'S7' })).toBe(FINISHED_SCENE);
  });
});

describe('resume level and persistence', () => {
  it('[AC-14] missing resume point = the first available level; a stored one is used when available', () => {
    expect(resumeLevel(createProgress(), [1, 7, 20])).toBe(1);
    expect(resumeLevel(repairProgress({ workshopLevel: 7 }), [1, 7, 20])).toBe(7);
  });

  it('[AC-14] a stored level that is not available falls back to the largest available level below it, else the first', () => {
    expect(resumeLevel(repairProgress({ workshopLevel: 9 }), [1, 7, 20])).toBe(7);
    // Past the last level (finished) resume is the last level; the hub shows the end screen instead (workshopHubScene).
    expect(resumeLevel(repairProgress({ workshopLevel: 30 }), [1, 7, 20])).toBe(20);
    expect(resumeLevel(repairProgress({ workshopLevel: 3 }), [5, 7])).toBe(5);
  });

  it('[AC-14] workshopLevel survives save/load and repairs garbage', () => {
    const s = memory();
    saveProgress(s, 'a', repairProgress({ workshopLevel: 20 }));
    expect(loadProgress(s, 'a').workshopLevel).toBe(20);
    for (const bad of [0, -1, 1.5, 'x', null, NaN]) expect(repairProgress({ workshopLevel: bad }).workshopLevel, String(bad)).toBeUndefined();
    expect(repairProgress({}).workshopLevel).toBeUndefined();
    expect(JSON.parse(JSON.stringify(seedToSave({ v: 2, workshopLevel: 20 }))).workshopLevel).toBe(20);
  });

  it('[AC-14] it is independent per profile key', () => {
    const s = memory();
    recordWorkshopWinAndSave(s, 'a', 1, [1, 20]);
    expect(loadProgress(s, 'a').workshopLevel).toBe(20);
    expect(loadProgress(s, 'b').workshopLevel).toBeUndefined();
    expect(s.data.has(mysteryEggKey('b'))).toBe(false);
  });

  it('[AC-14] it survives recordLevel, recordEggPiece and markIntroSeen', () => {
    const p = repairProgress({ workshopLevel: 7 });
    expect(recordLevel(p, 'workshop', 1).progress.workshopLevel).toBe(7);
    expect(recordEggPiece(p).progress.workshopLevel).toBe(7);
    expect(markIntroSeen(p).workshopLevel).toBe(7);
  });
});

describe('advance after a win', () => {
  it('[AC-13] winning the resume level moves to the next available one; a win of the last level marks the Workshop finished', () => {
    const a = advanceAfterWin(createProgress(), 1, [1, 7, 20]);
    expect(a.workshopLevel).toBe(7);
    const b = advanceAfterWin(a, 7, [1, 7, 20]);
    expect(b.workshopLevel).toBe(20);
    const c = advanceAfterWin(b, 20, [1, 7, 20]);
    expect(c.workshopLevel).toBe(21);
    expect(workshopFinished(c, [1, 7, 20])).toBe(true);
    // Finished: a replay of any level changes nothing; a level config added later is where the child resumes.
    expect(advanceAfterWin(c, 20, [1, 7, 20])).toBe(c);
    expect(resumeLevel(c, [1, 7, 20, 21])).toBe(21);
    expect(workshopFinished(c, [1, 7, 20, 21])).toBe(false);
  });

  it('[AC-16] a win of a level other than the resume level (a ?level=N preview) leaves the resume point unchanged', () => {
    const fresh = createProgress();
    expect(advanceAfterWin(fresh, 20, [1, 20])).toBe(fresh);
    const at7 = repairProgress({ workshopLevel: 7 });
    expect(advanceAfterWin(at7, 1, [1, 7, 20])).toBe(at7);
    const s = memory();
    recordWorkshopWinAndSave(s, 'a', 20, [1, 20]);
    expect(s.data.size).toBe(0);
    recordWorkshopWinAndSave(s, 'a', 1, [1, 20]);
    const before = s.data.get(mysteryEggKey('a'));
    recordWorkshopWinAndSave(s, 'a', 1, [1, 20]);
    expect(s.data.get(mysteryEggKey('a'))).toBe(before);
    expect(loadProgress(s, 'a').workshopLevel).toBe(20);
  });
});

describe('Workshop level picker: entry rule and range (AC-25, AC-26)', () => {
  const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
  const scenes = Object.fromEntries(all.map((l) => [l, 'S' + String(l)]));
  const at = (workshopLevel: number | undefined) => repairProgress(workshopLevel === undefined ? {} : { workshopLevel });

  it('[AC-25] three-way precedence: resume 1 opens L1 directly, finished opens the end screen, otherwise the picker', () => {
    expect(workshopEntry(createProgress(), scenes)).toEqual({ kind: 'scene', scene: 'S1' });
    expect(workshopEntry(at(1), scenes)).toEqual({ kind: 'scene', scene: 'S1' });
    expect(workshopEntry(at(2), scenes)).toEqual({ kind: 'picker' });
    expect(workshopEntry(at(8), scenes)).toEqual({ kind: 'picker' });
    expect(workshopEntry(at(13), scenes)).toEqual({ kind: 'picker' });
    expect(workshopEntry(at(14), scenes)).toEqual({ kind: 'scene', scene: FINISHED_SCENE });
    expect(workshopEntry(at(99), scenes)).toEqual({ kind: 'scene', scene: FINISHED_SCENE });
    // The real registry: same rule over the 30 levels.
    expect(workshopEntry(at(1))).toEqual({ kind: 'scene', scene: 'WorkshopL1Scene' });
    expect(workshopEntry(at(2))).toEqual({ kind: 'picker' });
    expect(workshopEntry(at(31))).toEqual({ kind: 'scene', scene: FINISHED_SCENE });
  });

  it('[AC-25] workshopOpensPicker is false before the first win and once finished', () => {
    expect(workshopOpensPicker(createProgress(), all)).toBe(false);
    expect(workshopOpensPicker(at(1), all)).toBe(false);
    expect(workshopOpensPicker(at(2), all)).toBe(true);
    expect(workshopOpensPicker(at(13), all)).toBe(true);
    expect(workshopOpensPicker(at(14), all)).toBe(false);
  });

  it('[AC-26] highest completed level is derived from the resume point: 0 at 1, n - 1, the last level when finished, across a gap', () => {
    expect(highestCompletedWorkshopLevel(createProgress(), all)).toBe(0);
    expect(highestCompletedWorkshopLevel(at(2), all)).toBe(1);
    expect(highestCompletedWorkshopLevel(at(8), all)).toBe(7);
    expect(highestCompletedWorkshopLevel(at(14), all)).toBe(13);
    expect(highestCompletedWorkshopLevel(at(5), [1, 2, 5, 9])).toBe(2);
  });

  it('[AC-26] the picker shows levels 1 up to the resume level, nothing beyond; all of them once finished', () => {
    expect(workshopPickerLevels(at(8), all)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(workshopPickerLevels(at(2), all)).toEqual([1, 2]);
    expect(workshopPickerLevels(at(14), all)).toEqual(all);
    expect(workshopPickerLevels(at(5), [1, 2, 5, 9])).toEqual([1, 2, 5]);
  });

  it('[AC-26] one group of 6 per page: groups, page count, the page the picker opens on', () => {
    expect(WORKSHOP_GROUP_SIZE).toBe(6);
    expect([1, 6, 7, 12, 13, 30].map(workshopGroupOf)).toEqual([1, 1, 2, 2, 3, 5]);
    const levels = workshopPickerLevels(at(8), all);
    expect(pickerPageCount(levels)).toBe(2);
    expect(pickerPageLevels(levels, 0)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(pickerPageLevels(levels, 1)).toEqual([7, 8]);
    expect(pickerStartPage(8)).toBe(1);
    expect(pickerStartPage(6)).toBe(0);
    expect(pickerStartPage(null)).toBe(0);
    expect(pickerPageCount([1, 2])).toBe(1);
    expect(pickerPageCount(Array.from({ length: 30 }, (_, i) => i + 1))).toBe(5);
  });

  it('[AC-26] the resume level is the glowing card (frame next), every other card the plain frame', () => {
    const cards = pickerCards([1, 2, 3, 4, 5, 6, 7, 8], 1, 8);
    expect(cards.map((c) => [c.level, c.next, c.frameArt])).toEqual([
      [7, false, 'ws-picker-card'],
      [8, true, 'ws-picker-card-next'],
    ]);
    expect(pickerCards([1, 2, 3], 0, null).every((c) => !c.next && c.frameArt === 'ws-picker-card')).toBe(true);
  });

  it('[AC-26] every level\'s faces (key part, both sleepers, both frames) are existing art in the merged manifest: a missing texture never becomes a placeholder', () => {
    const manifest = allAssetsManifest();
    const defs = Object.values(LEVELS);
    expect(defs).toHaveLength(30);
    for (const def of defs) {
      expect(manifest[pickerFaceArt(def)], 'L' + String(def.id) + ' face ' + pickerFaceArt(def)).toBeDefined();
      for (const next of [true, false]) expect(manifest[pickerSleeperArt(def, next)], 'L' + String(def.id) + ' sleeper').toBeDefined();
    }
    expect(pickerSleeperArt(LEVELS[1], true)).toMatch(/-asleep$/);
    expect(pickerSleeperArt(LEVELS[1], false)).toMatch(/-awake$/);
    for (const id of pickerArtIds(defs)) expect(manifest[id], id).toBeDefined();
    for (const id of PICKER_ART_IDS) expect(manifest[id]).toMatchObject({ kind: 'webp', w: 256, h: 320 });
  });
});

describe('Workshop level picker: layout (AC-28)', () => {
  const devices = [
    { name: 'landscape-1280x800', width: 1280, height: 800 },
    { name: 'fold-inner-832', width: 832, height: 750 },
    { name: 'fold-inner-1024', width: 1024, height: 923 },
    { name: 'fold-cover-landscape', width: 915, height: 412 },
  ];
  const inside = (r: { x: number; y: number; w: number; h: number }) => r.x - r.w / 2 >= 0 && r.y - r.h / 2 >= 0 && r.x + r.w / 2 <= 1280 && r.y + r.h / 2 <= 800;
  const overlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
    Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;

  it('[AC-28] the six card bodies, both arrows and the home disc sit inside the board and never overlap, on every device', () => {
    for (const d of devices) {
      const s = boardFitScale(d);
      const layout = pickerLayout(s);
      const slots = [0, 1, 2, 3, 4, 5].map((slot) => cardSlotRect(slot));
      const all = [...slots, layout.prev, layout.next, layout.home];
      all.forEach((r, i) => {
        expect(inside(r), d.name + ' #' + String(i) + ' inside').toBe(true);
        all.slice(i + 1).forEach((o) => expect(overlap(r, o), d.name + ' overlap').toBe(false));
      });
    }
  });

  it('[AC-28] a page of 1-3 cards puts its one row on the board centre (not the top row); a page of 4-6 keeps both rows; every card stays inside the board and never overlaps', () => {
    for (const count of [1, 2, 3]) {
      const cards = pickerCards(Array.from({ length: count }, (_, i) => i + 1), 0, null);
      expect(cards.map((c) => c.body.y), String(count) + ' cards').toEqual(Array(count).fill(400));
      cards.forEach((c, i) => {
        expect(inside(c.body) && inside(c.frame), String(count) + ' inside').toBe(true);
        cards.slice(i + 1).forEach((o) => expect(overlap(c.body, o.body)).toBe(false));
      });
    }
    for (const count of [4, 5, 6]) {
      const ys = pickerCards(Array.from({ length: count }, (_, i) => i + 1), 0, null).map((c) => c.body.y);
      expect([...new Set(ys)], String(count) + ' cards').toEqual([cardSlotRect(0).y, cardSlotRect(3).y]);
    }
  });

  it('[AC-28] card bodies are at least 100 CSS px wide, arrows at least 58 and the home disc 58 CSS px, on every device', () => {
    for (const d of devices) {
      const s = boardFitScale(d);
      const layout = pickerLayout(s);
      expect(CARD_BODY.w * s, d.name + ' card').toBeGreaterThanOrEqual(100);
      expect(layout.prev.w * s, d.name + ' prev').toBeGreaterThanOrEqual(58);
      expect(layout.next.w * s, d.name + ' next').toBeGreaterThanOrEqual(58);
      expect(layout.home.w * s, d.name + ' home').toBeCloseTo(58, 0);
    }
  });

  it('[AC-28] the frame is drawn so its opaque body (file x 64-448, y 51-591) is exactly the card body; the glow stays on the board and clear of the neighbour bodies', () => {
    for (let slot = 0; slot < 6; slot++) {
      const body = cardSlotRect(slot);
      const frame = frameRectFor(body);
      const k = frame.w / 512;
      expect(frame.h / 640).toBeCloseTo(k, 6);
      expect(frame.x - frame.w / 2 + 64 * k).toBeCloseTo(body.x - body.w / 2, 0);
      expect(frame.x - frame.w / 2 + 448 * k).toBeCloseTo(body.x + body.w / 2, 0);
      expect(frame.y - frame.h / 2 + 51 * k).toBeCloseTo(body.y - body.h / 2, 0);
      expect(frame.y - frame.h / 2 + 591 * k).toBeCloseTo(body.y + body.h / 2, 0);
      // The glow (file x 30-483, y 17-630) is the widest part of the frame's content.
      expect(frame.x - frame.w / 2 + 30 * k).toBeGreaterThanOrEqual(0);
      expect(frame.x - frame.w / 2 + 483 * k).toBeLessThanOrEqual(1280);
      expect(frame.y - frame.h / 2 + 17 * k).toBeGreaterThanOrEqual(0);
      expect(frame.y - frame.h / 2 + 630 * k).toBeLessThanOrEqual(800);
      for (let other = 0; other < 6; other++) {
        if (other === slot) continue;
        const o = cardSlotRect(other);
        const glow = { x: frame.x + ((30 + 483) / 2 - 256) * k, y: frame.y + ((17 + 630) / 2 - 320) * k, w: (483 - 30) * k, h: (630 - 17) * k };
        expect(overlap(glow, o), 'glow of ' + String(slot) + ' vs body ' + String(other)).toBe(false);
      }
    }
  });

  it('[AC-28] the key part and the sleeper of every level fit inside their boxes within the card body', () => {
    const body = cardSlotRect(0);
    const boxes = cardPictureBoxes(body);
    for (const box of [boxes.part, boxes.sleeper]) {
      expect(box.x - box.w / 2).toBeGreaterThanOrEqual(body.x - body.w / 2);
      expect(box.x + box.w / 2).toBeLessThanOrEqual(body.x + body.w / 2);
      expect(box.y - box.h / 2).toBeGreaterThanOrEqual(body.y - body.h / 2);
      expect(box.y + box.h / 2).toBeLessThanOrEqual(body.y + body.h / 2);
    }
    expect(boxes.part.y + boxes.part.h / 2).toBeLessThan(boxes.sleeper.y - boxes.sleeper.h / 2);
    for (const def of Object.values(LEVELS)) {
      for (const [art, box] of [[pickerFaceArt(def), boxes.part], [pickerSleeperArt(def, true), boxes.sleeper]] as const) {
        const { w, h } = displaySize(art);
        const fit = fitInBox(w, h, box);
        expect(fit.w).toBeLessThanOrEqual(box.w + 0.01);
        expect(fit.h).toBeLessThanOrEqual(box.h + 0.01);
        expect(fit.w / fit.h).toBeCloseTo(w / h, 4);
      }
    }
  });
});

describe('Workshop level picker: replay never moves the resume level (AC-27)', () => {
  it('[AC-27] a win of any earlier level (a card picked from the picker, fromHub) leaves the resume point where it was; the resume level\'s own win still advances', () => {
    const at8 = repairProgress({ workshopLevel: 8 });
    for (const level of [1, 3, 7]) expect(advanceAfterWin(at8, level), 'L' + String(level)).toBe(at8);
    expect(advanceAfterWin(at8, 8).workshopLevel).toBe(9);
    // Every card of the picker (1..resume) is a level scene the hub can open.
    for (const level of workshopPickerLevels(at8)) expect(workshopSceneFor(level)).toBe('WorkshopL' + String(level) + 'Scene');
    // Finished: a replay of any of the 30 levels changes nothing either.
    const done = repairProgress({ workshopLevel: 31 });
    for (const level of availableWorkshopLevels()) expect(advanceAfterWin(done, level)).toBe(done);
  });
});

// Memory Game grid layout (docs/specs/memory-game.md AC-09, AC-17).
import { describe, expect, it } from 'vitest';
import { loadMemoryGame } from '@/content/loadContent';
import { baseSizeFor } from '@/game/baseSize';
import { kitPlacement } from '@/ui/chromeKit';
import { MEMORY_PAIR_COUNTS, pairsOfKind } from '@/games/memory/deck';
import { PICKER_HUD_RIGHT, computeMemoryGrid, computePickerChrome, computePickerSlots } from '@/games/memory/layout';

/** The game sizes of the three tablet shapes (game-shell AC-33). */
const SIZES = [
  { name: '16:10', width: 1280, height: 800 },
  { name: '5:3', width: 1334, height: 800 },
  { name: '3:2', width: 1280, height: 853 },
];

interface Box { left: number; top: number; right: number; bottom: number }
const box = (x: number, y: number, size: number): Box => ({ left: x - size / 2, top: y - size / 2, right: x + size / 2, bottom: y + size / 2 });
const rect = (r: { x: number; y: number; w: number; h: number }): Box => ({ left: r.x - r.w / 2, top: r.y - r.h / 2, right: r.x + r.w / 2, bottom: r.y + r.h / 2 });
const overlap = (a: Box, b: Box): boolean => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;

describe('memory-game layout', () => {
  for (const size of SIZES) {
    it(`[AC-09] ${size.name} ${size.width}x${size.height}: every pair count fits, clear of the kit`, () => {
      const kit = kitPlacement({ gameWidth: size.width, gameHeight: size.height });
      const kitBoxes = [box(kit.back.x, kit.back.y, kit.back.size), box(kit.bip.x, kit.bip.y, kit.bip.size)];
      for (const n of MEMORY_PAIR_COUNTS) {
        const count = n * 2;
        const grid = computeMemoryGrid(count, size.width, size.height, kit);
        expect(grid.slots).toHaveLength(count);
        const boxes = grid.slots.map((s) => box(s.x, s.y, s.size));
        for (const [i, b] of boxes.entries()) {
          expect(b.left).toBeGreaterThanOrEqual(0);
          expect(b.top).toBeGreaterThanOrEqual(0);
          expect(b.right).toBeLessThanOrEqual(size.width);
          expect(b.bottom).toBeLessThanOrEqual(size.height);
          for (const k of kitBoxes) expect(overlap(b, k), `card ${i} overlaps a kit button (${n} pairs)`).toBe(false);
          for (let j = i + 1; j < boxes.length; j++) expect(overlap(b, boxes[j]), `cards ${i} and ${j} overlap`).toBe(false);
        }
      }
    });
  }

  it('[AC-09] fewer cards give bigger cards', () => {
    const kit = kitPlacement({ gameWidth: 1280, gameHeight: 800 });
    expect(computeMemoryGrid(8, 1280, 800, kit).card).toBeGreaterThan(computeMemoryGrid(32, 1280, 800, kit).card);
  });

  it('[AC-09] the picker scroll area has the full width, the mode and count row sits beside back, and only the action row avoids Bip', () => {
    for (const size of SIZES) {
      const kit = kitPlacement({ gameWidth: size.width, gameHeight: size.height });
      const chrome = computePickerChrome(size.width, size.height, kit);
      expect(chrome.scroll.x, size.name).toBe(24);
      expect(chrome.scroll.width, size.name).toBe(size.width - 48);
      expect(chrome.scroll.y + chrome.scroll.height, size.name).toBeLessThanOrEqual(chrome.start.y - chrome.start.h / 2);
      const backBottom = kit.back.y + kit.back.size / 2;
      for (const y of [chrome.modes.identical.y, chrome.modes.related.y, ...chrome.counts.map((c) => c.y)]) expect(y, size.name).toBe(kit.back.y);
      expect(chrome.scroll.y, size.name).toBeLessThanOrEqual(backBottom + 60);
      const bip = box(kit.bip.x, kit.bip.y, kit.bip.size);
      const scroll: Box = { left: chrome.scroll.x, top: chrome.scroll.y, right: chrome.scroll.x + chrome.scroll.width, bottom: chrome.scroll.y + chrome.scroll.height };
      for (const r of [scroll, rect(chrome.start), rect(chrome.surprise)]) expect(overlap(r, bip), size.name).toBe(false);
    }
  });

  it('[AC-09] the top row starts after the DOM chips; with the time chips on, the counts drop to a second row', () => {
    for (const size of SIZES) {
      const kit = kitPlacement({ gameWidth: size.width, gameHeight: size.height });
      for (const timeChips of [false, true]) {
        const chrome = computePickerChrome(size.width, size.height, kit, timeChips);
        const chipsRight = timeChips ? PICKER_HUD_RIGHT.time : PICKER_HUD_RIGHT.stars;
        const inRow = [rect(chrome.modes.related), ...chrome.counts.map((c) => box(c.x, c.y, c.size))].filter((b) => b.top < kit.back.y + kit.back.size / 2);
        for (const b of inRow) expect(b.left, `${size.name} time=${timeChips}`).toBeGreaterThanOrEqual(chipsRight);
        expect(chrome.counts[0].y === kit.back.y, `${size.name} time=${timeChips}`).toBe(!timeChips);
        for (const c of chrome.counts) {
          expect(c.x + c.size / 2).toBeLessThanOrEqual(size.width - 24);
          expect(c.y + c.size / 2).toBeLessThanOrEqual(chrome.scroll.y);
        }
      }
    }
  });

  it('[AC-09] 4:3 tablet 1024x768 (game 1280x960, canvas scale 0.8): the top row starts after the DOM star pill', () => {
    // Measured on the d204911 build at 1024x768 (time economy off): the DOM star pill ends at 163.1 CSS px from the canvas
    // edge, i.e. 163.1 / 0.8 = 203.9 game px; the fixed 192 game px reservation let the "4" chip start at 196 and overlap it.
    const cssScale = 1024 / 1280;
    const starPillRightGame = 163.1 / cssScale;
    const kit = kitPlacement({ gameWidth: 1280, gameHeight: 960 });
    const before = computePickerChrome(1280, 960, kit, false);
    const firstLeft = (c: typeof before): number => Math.min(...c.counts.map((x) => x.x - x.size / 2));
    expect(firstLeft(before)).toBeLessThan(starPillRightGame);
    const fixed = computePickerChrome(1280, 960, kit, false, cssScale);
    expect(firstLeft(fixed)).toBeGreaterThanOrEqual(starPillRightGame);
    for (const c of fixed.counts) expect(c.y).toBe(kit.back.y);
    // Scale 1 and above keep the old layout.
    expect(computePickerChrome(1280, 960, kit, false, 1)).toEqual(before);
    expect(computePickerChrome(1280, 960, kit, false, 1.35)).toEqual(before);
  });

  it('[AC-09] the top row starts after the measured DOM star pill (12 and 150 stars) at 1024x768 and 1280x800', () => {
    // Measured DOM star-pill right edge, CSS px from the canvas's left edge (production default, time economy off).
    const cases = [
      { name: '1024x768', game: { width: 1280, height: 960 }, cssScale: 1024 / 1280, pillRightCss: { 12: 176.1, 150: 189.1 } },
      { name: '1280x800', game: { width: 1280, height: 800 }, cssScale: 1, pillRightCss: { 12: 195, 150: 208 } },
    ];
    const firstLeft = (c: ReturnType<typeof computePickerChrome>): number => Math.min(...c.counts.map((x) => x.x - x.size / 2));
    for (const c of cases) {
      const kit = kitPlacement({ gameWidth: c.game.width, gameHeight: c.game.height });
      for (const stars of [12, 150] as const) {
        const label = `${c.name} stars=${stars}`;
        const pillRight = c.pillRightCss[stars] / c.cssScale;
        const fixed = computePickerChrome(c.game.width, c.game.height, kit, false, c.cssScale, pillRight);
        expect(firstLeft(fixed), label).toBeGreaterThanOrEqual(pillRight);
        // Sensible wrap: the count chips stay on the top row while there is room, and the mode cards stay on the top row.
        for (const x of fixed.counts) expect(x.y, label).toBe(kit.back.y);
        expect(fixed.modes.related.y, label).toBe(kit.back.y);
        for (const x of fixed.counts) expect(x.x + x.size / 2, label).toBeLessThanOrEqual(c.game.width - 24);
        const counts = fixed.counts.map((x) => box(x.x, x.y, x.size));
        for (const m of [rect(fixed.modes.identical), rect(fixed.modes.related)]) {
          for (const q of counts) expect(overlap(m, q), label).toBe(false);
        }
      }
    }
  });

  it('[AC-09] an unmeasurable DOM star pill falls back to the fixed estimate; a huge pill drops the counts to a second row', () => {
    const kit = kitPlacement({ gameWidth: 1280, gameHeight: 960 });
    const fallback = computePickerChrome(1280, 960, kit, false, 0.8);
    for (const bad of [undefined, 0, -5, Number.NaN]) {
      expect(computePickerChrome(1280, 960, kit, false, 0.8, bad), String(bad)).toEqual(fallback);
    }
    // A very wide pill (many digits): the counts wrap below the top row instead of running into the mode cards.
    const huge = computePickerChrome(1280, 960, kit, false, 0.8, 400);
    for (const x of huge.counts) expect(x.y).toBeGreaterThan(kit.back.y + kit.back.size / 2);
    expect(huge.modes.related.y).toBe(kit.back.y);
  });

  /** The viewports of the fixed devices and tablet shapes, with the smallest tap target (CSS px) each one allows. */
  const DEVICES = [
    { name: 'landscape-1280x800', w: 1280, h: 800, minTap: 64 },
    { name: 'fold-inner-832', w: 832, h: 750, minTap: 64 },
    { name: 'fold-inner-1024', w: 1024, h: 923, minTap: 64 },
    { name: 'fold-cover-landscape', w: 915, h: 412, minTap: 44 },
    { name: 'tablet-1024x768', w: 1024, h: 768, minTap: 64 },
    { name: 'tablet-1334x800', w: 1334, h: 800, minTap: 64 },
    { name: 'tablet-1280x853', w: 1280, h: 853, minTap: 64 },
  ];

  it('[AC-09] every picker row of both modes is inside the scroll area on every device, with no overlap', () => {
    const pairs = loadMemoryGame().pairs;
    for (const d of DEVICES) {
      const game = baseSizeFor(d.w, d.h);
      const cssScale = d.w / game.width;
      const kit = kitPlacement({ gameWidth: game.width, gameHeight: game.height });
      for (const timeChips of [false, true]) {
        const { scroll } = computePickerChrome(game.width, game.height, kit, timeChips, cssScale);
        for (const mode of ['identical', 'related'] as const) {
          const count = pairsOfKind(pairs, mode).length;
          const label = `${d.name} ${mode}(${count}) time=${timeChips}`;
          const { slot } = computePickerSlots(count, scroll);
          expect(slot, label).toHaveLength(count);
          const boxes = slot.map(rect);
          for (const [i, b] of boxes.entries()) {
            // The selected glow (5 px) and the card shadow (4 px) are drawn outside the cell; the scroll mask must not cut them.
            expect(b.left, label).toBeGreaterThanOrEqual(5);
            expect(b.top, label).toBeGreaterThanOrEqual(5);
            expect(b.right, label).toBeLessThanOrEqual(scroll.width - 5);
            expect(b.bottom, label).toBeLessThanOrEqual(scroll.height - 5);
            for (let j = i + 1; j < boxes.length; j++) expect(overlap(b, boxes[j]), `${label}: cells ${i} and ${j}`).toBe(false);
          }
          expect(Math.min(slot[0].w, slot[0].h) * cssScale, `${label} tap size`).toBeGreaterThanOrEqual(d.minTap);
        }
      }
    }
  });

  /**
   * The DOM top bar on each device, CSS px from the canvas's top-left, measured in the browser with the time chips on (the
   * widest bar: it contains the production star pill, and has the same height).
   */
  const TOP_BAR: Record<string, { left: number; top: number; right: number; bottom: number }> = {
    'landscape-1280x800': { left: 100, top: 12, right: 458, bottom: 76 },
    'fold-inner-832': { left: 69.3, top: 11.3, right: 422.3, bottom: 75.3 },
    'fold-inner-1024': { left: 82.6, top: 13.8, right: 452.9, bottom: 77.8 },
    'fold-cover-landscape': { left: 57.3, top: 6.2, right: 354.5, bottom: 70.2 },
    'tablet-1024x768': { left: 82.4, top: 11.5, right: 437.2, bottom: 75.5 },
    'tablet-1334x800': { left: 100, top: 12, right: 458, bottom: 76 },
    'tablet-1280x853': { left: 100, top: 12.8, right: 463.2, bottom: 76.8 },
  };

  it('[AC-09] no play card is under the DOM star pill or top bar on any device, for every pair count, and cards stay tappable', () => {
    for (const d of DEVICES) {
      const game = baseSizeFor(d.w, d.h);
      const cssScale = d.w / game.width;
      const kit = kitPlacement({ gameWidth: game.width, gameHeight: game.height });
      const css = TOP_BAR[d.name];
      const bar: Box = { left: css.left / cssScale, top: css.top / cssScale, right: css.right / cssScale, bottom: css.bottom / cssScale };
      for (const n of MEMORY_PAIR_COUNTS) {
        const label = `${d.name} ${n} pairs`;
        const grid = computeMemoryGrid(n * 2, game.width, game.height, kit, bar.bottom);
        for (const [i, s] of grid.slots.entries()) {
          const b = box(s.x, s.y, s.size);
          expect(overlap(b, bar), `${label}: card ${i} is under the top bar`).toBe(false);
          expect(b.bottom, label).toBeLessThanOrEqual(game.height);
        }
        expect(grid.card * cssScale, `${label} tap size`).toBeGreaterThanOrEqual(d.minTap);
      }
    }
  });

  it('[AC-09] an unmeasurable or higher-than-back DOM top bar leaves the play area below the back button', () => {
    const kit = kitPlacement({ gameWidth: 1280, gameHeight: 800 });
    const fallback = computeMemoryGrid(32, 1280, 800, kit);
    for (const hudBottom of [undefined, Number.NaN, -20, 0, 76]) {
      expect(computeMemoryGrid(32, 1280, 800, kit, hudBottom), String(hudBottom)).toEqual(fallback);
    }
  });

  it('[AC-09] the picker takes its column count from the width and the height, for the biggest cell that fits', () => {
    const grid = (width: number, height: number) => computePickerSlots(30, { x: 0, y: 0, width, height });
    // A short, wide area spreads into more columns than a tall one of the same width.
    expect(grid(1232, 500).cols).toBeGreaterThan(grid(1232, 900).cols);
    expect(grid(1232, 900).slot[0].w).toBeGreaterThan(grid(1232, 500).slot[0].w);
    const few = computePickerSlots(3, { x: 0, y: 0, width: 1232, height: 500 });
    expect(few.cols).toBe(3);
    expect(few.rows).toBe(1);
  });

  it('[AC-17] the two mode cards sit on screen, RTL (identical right), clear of the kit, each other, the count chips and Start/Surprise', () => {
    for (const size of SIZES) {
      const kit = kitPlacement({ gameWidth: size.width, gameHeight: size.height });
      const chrome = computePickerChrome(size.width, size.height, kit);
      const ident = rect(chrome.modes.identical);
      const rel = rect(chrome.modes.related);
      const label = size.name;
      expect(chrome.modes.identical.x, label).toBeGreaterThan(chrome.modes.related.x);
      expect(overlap(ident, rel), label).toBe(false);
      const counts = chrome.counts.map((c) => box(c.x, c.y, c.size));
      const others = [box(kit.back.x, kit.back.y, kit.back.size), box(kit.bip.x, kit.bip.y, kit.bip.size), ...counts, rect(chrome.start), rect(chrome.surprise)];
      for (const m of [ident, rel]) {
        expect(m.left, label).toBeGreaterThanOrEqual(0);
        expect(m.right, label).toBeLessThanOrEqual(size.width);
        expect(m.top, label).toBeGreaterThanOrEqual(0);
        expect(m.bottom, label).toBeLessThanOrEqual(chrome.scroll.y);
        for (const o of others) expect(overlap(m, o), label).toBe(false);
      }
      for (const c of counts) {
        expect(c.right, label).toBeLessThanOrEqual(size.width);
        expect(overlap(c, others[0]), label).toBe(false);
      }
    }
  });
});

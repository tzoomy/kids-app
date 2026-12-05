// Memory Game grid layout (docs/specs/memory-game.md AC-09, AC-17).
import { describe, expect, it } from 'vitest';
import { LANDSCAPE_SIZE, PORTRAIT_SIZE } from '@/game/baseSize';
import { kitPlacement } from '@/ui/chromeKit';
import { MEMORY_PAIR_COUNTS } from '@/games/memory/deck';
import { computeMemoryGrid, computePickerChrome } from '@/games/memory/layout';

const SIZES = [
  { name: 'landscape', ...LANDSCAPE_SIZE },
  { name: 'portrait', ...PORTRAIT_SIZE },
];
const CANVAS_WIDTHS: Record<string, number[]> = { landscape: [640, 1024, 1280], portrait: [360, 768, 1024] };

interface Box { left: number; top: number; right: number; bottom: number }
const box = (x: number, y: number, size: number): Box => ({ left: x - size / 2, top: y - size / 2, right: x + size / 2, bottom: y + size / 2 });
const rect = (r: { x: number; y: number; w: number; h: number }): Box => ({ left: r.x - r.w / 2, top: r.y - r.h / 2, right: r.x + r.w / 2, bottom: r.y + r.h / 2 });
const overlap = (a: Box, b: Box): boolean => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;

describe('memory-game layout', () => {
  for (const size of SIZES) {
    for (const canvasCssWidth of CANVAS_WIDTHS[size.name]) {
      it(`[AC-09] ${size.name} ${size.width}x${size.height} at canvas ${canvasCssWidth}px: every pair count fits, clear of the kit`, () => {
        const kit = kitPlacement({ gameWidth: size.width, gameHeight: size.height, canvasCssWidth });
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
  }

  it('[AC-09] 32 cards stay at least 40 CSS px wide at the narrowest phone, in both orientations', () => {
    for (const size of SIZES) {
      const canvasCssWidth = size.name === 'portrait' ? 360 : 640;
      const kit = kitPlacement({ gameWidth: size.width, gameHeight: size.height, canvasCssWidth });
      const grid = computeMemoryGrid(32, size.width, size.height, kit);
      const css = grid.card * (canvasCssWidth / size.width);
      expect(css, `${size.name}: ${css.toFixed(1)} css px`).toBeGreaterThanOrEqual(40);
    }
  });

  it('[AC-09] fewer cards give bigger cards', () => {
    const kit = kitPlacement({ gameWidth: 800, gameHeight: 1280, canvasCssWidth: 768 });
    expect(computeMemoryGrid(8, 800, 1280, kit).card).toBeGreaterThan(computeMemoryGrid(32, 800, 1280, kit).card);
  });

  it('[AC-17] the two mode cards sit on screen, RTL (identical right), clear of the kit, each other, the count chips and Start/Surprise', () => {
    for (const size of SIZES) {
      for (const canvasCssWidth of CANVAS_WIDTHS[size.name]) {
        const kit = kitPlacement({ gameWidth: size.width, gameHeight: size.height, canvasCssWidth });
        const chrome = computePickerChrome(size.width, size.height, kit);
        const ident = rect(chrome.modes.identical);
        const rel = rect(chrome.modes.related);
        const label = `${size.name} @${canvasCssWidth}`;
        expect(chrome.modes.identical.x, label).toBeGreaterThan(chrome.modes.related.x);
        expect(overlap(ident, rel), label).toBe(false);
        const others = [
          box(kit.back.x, kit.back.y, kit.back.size),
          box(kit.bip.x, kit.bip.y, kit.bip.size),
          ...chrome.counts.map((c) => box(c.x, c.y, c.size)),
          rect(chrome.start),
          rect(chrome.surprise),
        ];
        for (const m of [ident, rel]) {
          expect(m.left, label).toBeGreaterThanOrEqual(0);
          expect(m.right, label).toBeLessThanOrEqual(size.width);
          expect(m.top, label).toBeGreaterThanOrEqual(0);
          expect(m.bottom, label).toBeLessThanOrEqual(chrome.scroll.y);
          for (const o of others) expect(overlap(m, o), label).toBe(false);
        }
      }
    }
  });
});

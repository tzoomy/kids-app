// Memory Game grid layout (docs/specs/memory-game.md AC-09, AC-17).
import { describe, expect, it } from 'vitest';
import { kitPlacement } from '@/ui/chromeKit';
import { MEMORY_PAIR_COUNTS } from '@/games/memory/deck';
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

  it('[AC-09] the picker takes its column count from the width, so cells stay about the same size', () => {
    const cols = (width: number): number => computePickerSlots(30, { x: 0, y: 0, width, height: 500 }).cols;
    expect(cols(1232)).toBe(5);
    expect(cols(1286)).toBe(6);
    expect(cols(500)).toBe(2);
    expect(computePickerSlots(3, { x: 0, y: 0, width: 1232, height: 500 }).cols).toBe(3);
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

// @vitest-environment jsdom
// docs/specs/home-workshop.md: games room backdrop framing (AC-05), the way back to the workshop (AC-07) and the
// simple island blooms (AC-24).
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { coverRect, GAMES_ROOM_BG } from '../../src/worlds/gamesRoomBackdrop';
import { renderMapChrome, type MapChromeOptions } from '../../src/ui/hud';
import { BLOOM_SIZE, BLOOM_SPOTS, bloomCount, bloomPlacements, ISLAND_BG, MAX_BLOOMS } from '../../src/worlds/islandBlooms';
import { createWardrobeState, recordCompletedRound } from '../../src/core/wardrobe/model';
import { ART_MANIFEST } from '../../src/assets/art/manifest';
import { baseSizeFor } from '../../src/game/baseSize';
import homeGamesRoomAssets from '../../src/content/homeGamesRoomAssets.json';

function opts(extra: Partial<MapChromeOptions> = {}): MapChromeOptions {
  const canvas = document.createElement('canvas');
  document.body.appendChild(canvas);
  return { title: 'map', balanceSec: 0, onParent: vi.fn(), pins: [], canvas, gameWidth: 1280, gameHeight: 800, ...extra };
}

describe('games room backdrop', () => {
  it('[AC-05] the backdrop is bg-games-room, 1280x800', () => {
    expect(GAMES_ROOM_BG).toEqual({ id: 'bg-games-room', w: 1280, h: 800 });
  });
  it('[AC-05] 1280x800 view: scale 1, no crop', () => {
    const r = coverRect(1280, 800);
    expect(r.scale).toBe(1);
    expect(r.x).toBe(0);
    expect(r.y).toBe(0);
    expect(r.visible).toEqual({ x0: 0, x1: 1280, y0: 0, y1: 800 });
  });
  it('[AC-05] portrait 800x1280 view: scale 1.6, centre 500px column visible', () => {
    const r = coverRect(800, 1280);
    expect(r.scale).toBeCloseTo(1.6);
    expect(r.visible.x0).toBeCloseTo(390);
    expect(r.visible.x1).toBeCloseTo(890);
    expect(r.visible.y0).toBe(0);
    expect(r.visible.y1).toBe(800);
  });
  it('[AC-05] square 1000x1000 view: no letterbox', () => {
    const r = coverRect(1000, 1000);
    expect(r.scale * 800).toBeGreaterThanOrEqual(1000);
    expect(r.scale * 1280).toBeGreaterThanOrEqual(1000);
    expect(r.visible.x0).toBeGreaterThanOrEqual(0);
    expect(r.visible.x1).toBeLessThanOrEqual(1280);
    expect(r.visible.y0).toBeGreaterThanOrEqual(0);
    expect(r.visible.y1).toBeLessThanOrEqual(800);
  });
});

describe('games room chrome', () => {
  it('[AC-07] without onSwitchProfile there is no switch-profile pill', () => {
    const root = document.createElement('div');
    renderMapChrome(root, opts());
    expect(root.querySelector('[data-testid="switch-profile-btn"]')).toBeNull();
  });
  it('[AC-07] the way back to the workshop is the round pink house art (BUTTON.home, no egg, no emoji), labelled so, first in the top bar', () => {
    const root = document.createElement('div');
    const onMysteryEgg = vi.fn();
    renderMapChrome(root, opts({ onMysteryEgg }));
    const btn = root.querySelector<HTMLButtonElement>('[data-testid="mystery-egg-btn"]')!;
    expect(btn.getAttribute('aria-label')).toBe('חזרה לסדנה של ביפ');
    const face = btn.querySelector('img')!;
    expect(face.getAttribute('src')).toMatch(/art\/ui\/ui-home\.webp$/);
    expect(btn.textContent).toBe('');
    expect(parseInt(btn.style.width, 10)).toBeGreaterThanOrEqual(64);
    expect(root.querySelector('.shell-egg-btn')).toBeNull();
    expect(root.querySelector('.shell-top-bar')!.firstElementChild).toBe(btn);
    btn.click();
    expect(onMysteryEgg).toHaveBeenCalledOnce();
  });
  it('[AC-08] the games room has no parent button (it lives on the home screen only), with or without an onParent callback', () => {
    const root = document.createElement('div');
    renderMapChrome(root, opts({ onMysteryEgg: vi.fn() }));
    expect(root.querySelector('[data-testid="parent-gate-btn"]')).toBeNull();
    expect(root.textContent).not.toContain('🔒');
  });
});

/**
 * MapScene's building grid for the 7 worlds (src/worlds/MapScene.ts create): each building's resting body (180 px plus
 * the 8 px idle float) and its DOM label (pin at y + 88, about 36 px tall and up to 150 px wide).
 */
/** Left edge, in game px, of the DOM egg button (.shell-egg-btn: right max(2.5vmin), width max(96 CSS px, 15vmin)); `k` = game px per CSS px. */
function eggLeftEdge(w: number, h: number, k: number): number {
  const vmin = Math.min(w, h);
  return w - 0.025 * vmin - Math.max(96 * k, 0.15 * vmin);
}

function buildingRects(w: number, h: number, n = 7, k = 1): Array<{ x0: number; x1: number; y0: number; y1: number }> {
  const portrait = h > w;
  const cols = Math.min(!portrait && n > 6 ? 4 : 3, n);
  const sx = Math.min(
    portrait ? 210 : 280,
    w / (cols + (portrait ? 0.85 : 0.4)),
    portrait ? Infinity : (2 * (eggLeftEdge(w, h, k) - 10 - 90 - w / 2)) / (cols - 1),
  );
  const sy = Math.min(portrait ? 230 : 250, h * (portrait ? 0.3 : 0.36));
  const rows = Math.ceil(n / cols);
  const startX = w / 2 - ((cols - 1) * sx) / 2;
  const startY = h * 0.55 - ((rows - 1) * sy) / 2 + (portrait ? h * 0.04 : 0);
  return Array.from({ length: n }, (_, i) => {
    const x = startX + (i % cols) * sx;
    const y = startY + Math.floor(i / cols) * sy;
    return [
      { x0: x - 90, x1: x + 90, y0: y - 98, y1: y + 98 },
      { x0: x - 75, x1: x + 75, y0: y + 88, y1: y + 124 },
    ];
  }).flat();
}

describe('simple island blooms', () => {
  const state = (completed: Record<string, string[]>) => ({ ...createWardrobeState(), completed });

  it('[AC-24] an empty save shows no flower', () => {
    expect(bloomCount(createWardrobeState())).toBe(0);
    expect(bloomPlacements(1280, 800, 0)).toEqual([]);
  });
  it('[AC-24] 3 games in 2 learning worlds give 3 flowers; a duplicate game id counts once', () => {
    expect(bloomCount(state({ 'language-house': ['word-train', 'letter-monster'], 'number-garden': ['number-bridge'] }))).toBe(3);
    expect(bloomCount(state({ 'nature-lab': ['seed-to-flower', 'seed-to-flower'] }))).toBe(1);
    let s = createWardrobeState();
    for (let i = 0; i < 2; i += 1) s = recordCompletedRound(s, 'age5', { worldId: 'science-world', gameId: 'sink-or-float' }).state;
    expect(bloomCount(s)).toBe(1);
  });
  it('[AC-24] Memory World and Leisure Corner never count', () => {
    expect(bloomCount(state({ 'memory-world': ['memory-game'], 'leisure-corner': ['colouring', 'balloon-pop'] }))).toBe(0);
    let s = createWardrobeState();
    s = recordCompletedRound(s, 'age5', { worldId: 'memory-world', gameId: 'memory-game' }).state;
    s = recordCompletedRound(s, 'age5', { worldId: 'leisure-corner', gameId: 'colouring' }).state;
    expect(bloomCount(s)).toBe(0);
  });
  it('[AC-24] the count caps at 12', () => {
    const many = Array.from({ length: 20 }, (_, i) => `game-${i}`);
    expect(bloomCount(state({ 'art-studio': many }))).toBe(MAX_BLOOMS);
    expect(MAX_BLOOMS).toBe(12);
    expect(bloomPlacements(1280, 800, 99)).toHaveLength(12);
  });
  it('[AC-24] blooming is read-only: the save is unchanged (no minutes, no writes)', () => {
    const s = state({ 'language-house': ['word-train'] });
    const before = JSON.stringify(s);
    bloomCount(s);
    bloomPlacements(1280, 800, bloomCount(s));
    expect(JSON.stringify(s)).toBe(before);
  });
  it('[AC-24] every spot uses an existing bloom sticker', () => {
    const keys = new Set(ART_MANIFEST.map((e) => e.key));
    expect(BLOOM_SPOTS).toHaveLength(12);
    for (const s of BLOOM_SPOTS) expect(s.key.startsWith('flower-bloom-') && keys.has(s.key)).toBe(true);
  });
  it('[AC-24] every spot is on the island grass in the plan shore band: x 440..830, y 640..720 (source px of the 1280x800 backdrop)', () => {
    for (const s of BLOOM_SPOTS) {
      expect(s.x).toBeGreaterThanOrEqual(400);
      expect(s.x).toBeLessThanOrEqual(880);
      expect(s.x).toBeGreaterThanOrEqual(440);
      expect(s.x).toBeLessThanOrEqual(830);
      expect(s.y).toBeGreaterThanOrEqual(640);
      expect(s.y).toBeLessThanOrEqual(720);
    }
  });
  it.each([
    [1280, 800],
    [800, 1280],
    [1180, 820],
    [820, 1180],
    [768, 1024],
    [1920, 1080],
    [2160, 1856],
    [1024, 768],
  ])('[AC-24] at a %ix%i screen every flower is on screen, inside the visible backdrop and clear of the buildings', (sw, sh) => {
    // The game is landscape only and sized from the screen (src/game/baseSize.ts, #216): check the real game size.
    const { width: w, height: h } = baseSizeFor(sw, sh);
    const r = coverRect(w, h, GAMES_ROOM_BG.w, GAMES_ROOM_BG.h);
    const half = BLOOM_SIZE / 2;
    for (const s of BLOOM_SPOTS) {
      expect(s.x).toBeGreaterThanOrEqual(r.visible.x0);
      expect(s.x).toBeLessThanOrEqual(r.visible.x1);
      expect(s.y).toBeGreaterThanOrEqual(r.visible.y0);
      expect(s.y).toBeLessThanOrEqual(r.visible.y1);
    }
    const rects = buildingRects(w, h, 7, w / Math.max(sw, sh));
    for (const p of bloomPlacements(w, h, 12)) {
      expect(p.x - half).toBeGreaterThanOrEqual(0);
      expect(p.x + half).toBeLessThanOrEqual(w);
      expect(p.y - half).toBeGreaterThanOrEqual(0);
      expect(p.y + half).toBeLessThanOrEqual(h);
      for (const b of rects) {
        const overlaps = p.x + half > b.x0 && p.x - half < b.x1 && p.y + half > b.y0 && p.y - half < b.y1;
        expect(overlaps).toBe(false);
      }
    }
  });
  it.each([
    [832, 750],
    [1024, 923],
    [1280, 800],
    [1920, 1080],
    [915, 412],
  ])('[AC-24] at a %ix%i screen the building grid clears the egg button (right edge at least 10 px left of it)', (sw, sh) => {
    const { width: w, height: h } = baseSizeFor(sw, sh);
    const egg = eggLeftEdge(w, h, w / sw);
    const bodies = buildingRects(w, h, 7, w / sw).filter((_, i) => i % 2 === 0);
    expect(Math.max(...bodies.map((b) => b.x1))).toBeLessThanOrEqual(egg - 10);
    expect(Math.min(...bodies.map((b) => b.x0))).toBeGreaterThanOrEqual(0);
  });
  it('[AC-24] the island backdrop is one ART_MANIFEST row (1280x800) with its file, and the old wooden room (bg-games-room) stays as the fallback', () => {
    const rows = ART_MANIFEST.filter((e) => e.url === ISLAND_BG.path || e.key === ISLAND_BG.key);
    expect(rows).toEqual([{ key: 'bg-games-room-island', url: 'art/scenes/games-room/island.webp', width: 1280, height: 800 }]);
    expect(existsSync(resolve(__dirname, '../../public', ISLAND_BG.path))).toBe(true);
    const entry = homeGamesRoomAssets['bg-games-room'];
    expect(entry.path).toBe('art/mystery-egg/bg-games-room.webp');
    expect(existsSync(resolve(__dirname, '../../public', entry.path))).toBe(true);
    expect(entry.w).toBe(GAMES_ROOM_BG.w);
    expect(entry.h).toBe(GAMES_ROOM_BG.h);
  });
});

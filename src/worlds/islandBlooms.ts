// Simple island blooms (docs/specs/home-workshop.md AC-24). Pure: no Phaser, no DOM.
// One existing flower sticker per distinct learning game in the wardrobe save, at most 12. Read-only: no minutes, no writes.
import { LEARNING_WORLDS, type WardrobeState } from '../core/wardrobe/model';
import { coverRect, GAMES_ROOM_BG } from './gamesRoomBackdrop';

/**
 * The island backdrop (1280x800 WebP, ART_MANIFEST key below, precached by the art/scenes/** glob). MapScene draws it
 * when its texture loaded; otherwise the old wooden room (src/content/homeGamesRoomAssets.json), then the drawn backdrop.
 */
export const ISLAND_BG = { key: 'bg-games-room-island', path: 'art/scenes/games-room/island.webp' } as const;

export const MAX_BLOOMS = 12;
/** Drawn size of one sticker in game px. */
export const BLOOM_SIZE = 56;

/**
 * Fixed spots in backdrop source px (1280x800), in bloom order, inside the plan's shore band (y about 640-770,
 * x 400..880). All sit on the island's grass (x 440..830, y up to about 720), clear of the building grid and labels at
 * every landscape game size (the game is landscape only since #216), and inside the part a 16:9 cover-fit shows
 * (source y 40..760). The map bear stands at the bottom centre (source x about 600..680, src/worlds/mapBear.ts): the
 * spots it covers go last.
 * Keys are the existing ART_MANIFEST bloom stickers (src/assets/art/manifest.ts).
 */
export const BLOOM_SPOTS: ReadonlyArray<{ x: number; y: number; key: string }> = [
  { x: 705, y: 719, key: 'flower-bloom-tulip-red' },
  { x: 745, y: 719, key: 'flower-bloom-daisy-yellow' },
  { x: 785, y: 719, key: 'flower-bloom-round-blue' },
  { x: 825, y: 719, key: 'flower-bloom-daisy-red' },
  { x: 640, y: 648, key: 'flower-bloom-tulip-yellow' },
  { x: 625, y: 672, key: 'flower-bloom-round-red' },
  { x: 655, y: 672, key: 'flower-bloom-tulip-blue' },
  { x: 585, y: 719, key: 'flower-bloom-round-yellow' },
  { x: 625, y: 719, key: 'flower-bloom-daisy-blue' },
  { x: 665, y: 719, key: 'flower-bloom-tulip-red' },
  { x: 612, y: 697, key: 'flower-bloom-daisy-yellow' },
  { x: 668, y: 697, key: 'flower-bloom-round-blue' },
];

/** Distinct learning games completed (Memory World and Leisure Corner never count), capped at MAX_BLOOMS. */
export function bloomCount(state: Pick<WardrobeState, 'completed'>): number {
  let n = 0;
  for (const world of LEARNING_WORLDS) n += new Set(state.completed[world] ?? []).size;
  return Math.min(MAX_BLOOMS, n);
}

/** Game-coordinate centres of the first `n` blooms, through the backdrop's cover-fit. */
export function bloomPlacements(viewW: number, viewH: number, n: number): Array<{ x: number; y: number; key: string }> {
  const r = coverRect(viewW, viewH, GAMES_ROOM_BG.w, GAMES_ROOM_BG.h);
  return BLOOM_SPOTS.slice(0, Math.max(0, Math.min(MAX_BLOOMS, n))).map((s) => ({
    x: r.x + s.x * r.scale,
    y: r.y + s.y * r.scale,
    key: s.key,
  }));
}

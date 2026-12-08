// Simple island blooms (docs/specs/home-workshop.md AC-24). Pure: no Phaser, no DOM.
// One existing flower sticker per distinct learning game in the wardrobe save, at most 12. Read-only: no minutes, no writes.
import { LEARNING_WORLDS, type WardrobeState } from '../core/wardrobe/model';
import { coverRect, GAMES_ROOM_BG } from './gamesRoomBackdrop';

export const MAX_BLOOMS = 12;
/** Drawn size of one sticker in game px. */
export const BLOOM_SIZE = 56;

/**
 * Fixed spots in backdrop source px (1280x800), in bloom order: two rows on the shore band below the building grid,
 * right of the bottom-left building in portrait, and inside source x 390..890 so they show in both orientations. They sit
 * behind the buildings, labels and bear (depth -10).
 * Keys are the existing ART_MANIFEST bloom stickers (src/assets/art/manifest.ts).
 */
export const BLOOM_SPOTS: ReadonlyArray<{ x: number; y: number; key: string }> = [
  { x: 725, y: 770, key: 'flower-bloom-tulip-red' },
  { x: 750, y: 742, key: 'flower-bloom-daisy-yellow' },
  { x: 700, y: 742, key: 'flower-bloom-round-blue' },
  { x: 775, y: 770, key: 'flower-bloom-daisy-red' },
  { x: 800, y: 742, key: 'flower-bloom-tulip-yellow' },
  { x: 825, y: 770, key: 'flower-bloom-round-red' },
  { x: 850, y: 742, key: 'flower-bloom-tulip-blue' },
  { x: 865, y: 770, key: 'flower-bloom-round-yellow' },
  // The map bear stands at the bottom centre (source x about 600..680, src/worlds/mapBear.ts): these four go last.
  { x: 675, y: 770, key: 'flower-bloom-daisy-blue' },
  { x: 650, y: 742, key: 'flower-bloom-tulip-yellow' },
  { x: 625, y: 770, key: 'flower-bloom-daisy-red' },
  { x: 600, y: 742, key: 'flower-bloom-round-blue' },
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

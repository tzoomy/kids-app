// The art slots of the Memory Game (no Phaser). All art is image-model generated (CLAUDE.md "Art"): a card face is a WebP of a whole
// card (cream frame included) at `public/art/memory/<id>.webp`, the back is `card-back.webp`, the map building `world-building.webp`.
// A slot id listed in `src/content/memoryAssets.json` `delivered` is loaded; any other draws a plain placeholder (a rounded
// coloured card with the picture's name, no drawing). Cards whose `art` is an already registered texture (foods, items, props)
// show that texture on a plain card instead.
import assets from '../../content/memoryAssets.json';

/** Face slots: the pictures with no existing art (content key `memory-<name>`). */
export const MEMORY_ART_IDS = [
  'memory-cat', 'memory-dog', 'memory-elephant', 'memory-bee', 'memory-cow',
  'memory-car', 'memory-wheel', 'memory-sea', 'memory-rain', 'memory-milk', 'memory-lock',
  'memory-bird', 'memory-nest', 'memory-flower', 'memory-ship', 'memory-anchor', 'memory-pen', 'memory-paper',
  'memory-foot', 'memory-plate', 'memory-fork', 'memory-train', 'memory-tracks', 'memory-bread', 'memory-butter',
] as const;

export type MemoryArtId = (typeof MEMORY_ART_IDS)[number];

export const MEMORY_CARD_BACK_KEY = 'memory-card-back';
export const MEMORY_BUILDING_KEY = 'memory-world-building';
/** Every slot id the game expects (faces, back, building), the list handed to the art agent. */
export const MEMORY_SLOT_IDS: readonly string[] = [...MEMORY_ART_IDS, MEMORY_CARD_BACK_KEY, MEMORY_BUILDING_KEY];

export function isMemoryArt(key: string): key is MemoryArtId {
  return (MEMORY_ART_IDS as readonly string[]).includes(key);
}

/** Url of a slot, relative to the app base: `memory-cat` -> `art/memory/cat.webp`; `memory-card-back` -> `art/memory/card-back.webp`. */
export function memoryArtUrl(key: string): string {
  return `art/memory/${key.replace(/^memory-/, '')}.webp`;
}

/** The slot ids whose WebP has been delivered. */
export function deliveredMemoryArt(): string[] {
  return (assets as { delivered: string[] }).delivered.filter((id) => MEMORY_SLOT_IDS.includes(id));
}

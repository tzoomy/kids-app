// Art slots of the Memory Game (no Phaser). All art is image-model generated (CLAUDE.md "Art").
// Face WebPs are the subject only, on a transparent background, at `public/art/memory/memory-<item>.webp`.
// The cream rounded card frame and dark outline are drawn in code. The card back (`card-back.webp`) and the map
// building (`world-building.webp`) are full images. A slot id listed in `src/content/memoryAssets.json` `delivered`
// is loaded; any other draws a plain placeholder. Pair ids and face ids live only in `src/content/memory-pairs.json`.
import assets from '../../content/memoryAssets.json';
import pairsFile from '../../content/memory-pairs.json';

function collectFaceArt(): string[] {
  const ids = new Set<string>();
  for (const pair of (pairsFile as { pairs: Array<{ faces: Array<{ art: string }> }> }).pairs) {
    for (const face of pair.faces) ids.add(face.art);
  }
  return [...ids].sort();
}

/** Face slot ids derived from memory-pairs.json (`memory-<item>`). */
export const MEMORY_ART_IDS: readonly string[] = collectFaceArt();

export const MEMORY_CARD_BACK_KEY = 'memory-card-back';
export const MEMORY_BUILDING_KEY = 'memory-world-building';
/** Every slot the game expects (faces, back, building), the list handed to the art agent. */
export const MEMORY_SLOT_IDS: readonly string[] = [...MEMORY_ART_IDS, MEMORY_CARD_BACK_KEY, MEMORY_BUILDING_KEY];

export function isMemoryArt(key: string): boolean {
  return key.startsWith('memory-');
}

/** Url of a slot, relative to the app base. Faces: `memory-cat` -> `art/memory/memory-cat.webp`. */
export function memoryArtUrl(key: string): string {
  if (key === MEMORY_CARD_BACK_KEY) return 'art/memory/card-back.webp';
  if (key === MEMORY_BUILDING_KEY) return 'art/memory/world-building.webp';
  return `art/memory/${key}.webp`;
}

/** The slot ids whose WebP has been delivered. */
export function deliveredMemoryArt(): string[] {
  return (assets as { delivered: string[] }).delivered.filter((id) => MEMORY_SLOT_IDS.includes(id));
}

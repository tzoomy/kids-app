// The picture keys of the Memory Game (no Phaser). Every `memory-<name>` picture is an SVG under `public/art/memory/<name>.svg`
// (a 512x512 viewBox that sits on the cream card face); everything else a card can show is an already registered art texture.
// Sources: Gemini's approved-style card samples (apple, car, cat, elephant, fish, rain, sea, umbrella, wheel, card back), Gemini's
// alt set (bee, cow, honey, lock, milk), and hand-written placeholders in the same outline style for Gemini to polish
// (dog, bird, nest, flower, ship, anchor, pen, paper, foot, plate, fork, train, tracks, bread, butter).
// To replace a picture, overwrite its SVG (same name); to use a registered texture instead, change the key in the content JSON.

export const MEMORY_ART_IDS = [
  'memory-apple', 'memory-cat', 'memory-dog', 'memory-elephant', 'memory-bee', 'memory-cow', 'memory-fish',
  'memory-car', 'memory-wheel', 'memory-sea', 'memory-rain', 'memory-umbrella', 'memory-milk', 'memory-honey', 'memory-lock',
  'memory-bird', 'memory-nest', 'memory-flower', 'memory-ship', 'memory-anchor', 'memory-pen', 'memory-paper',
  'memory-foot', 'memory-plate', 'memory-fork', 'memory-train', 'memory-tracks', 'memory-bread', 'memory-butter',
] as const;

export type MemoryArtId = (typeof MEMORY_ART_IDS)[number];

/** The card face and back (full 512x512 cards, cream with the dark outline and the wood edge). */
export const MEMORY_CARD_FACE_KEY = 'memory-card-face';
export const MEMORY_CARD_BACK_KEY = 'memory-card-back';

export function isMemoryArt(key: string): key is MemoryArtId {
  return (MEMORY_ART_IDS as readonly string[]).includes(key);
}

/** Url of a memory picture, relative to the app base (like the art manifest). */
export function memoryArtUrl(key: string): string {
  return `art/memory/${key.replace(/^memory-/, '')}.svg`;
}

export const MEMORY_CARD_FACE_URL = 'art/memory/card-face.svg';
export const MEMORY_CARD_BACK_URL = 'art/memory/card-back.svg';

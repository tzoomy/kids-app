// Expected Hebrew "tap Bip" hint voice keys of the game catalog (docs/specs/home-h2.md AC-02).
// Phaser-free. The clips are recorded later (Gemini's TTS run, `media/home-game-hints`); a key counts as delivered
// only once its entry exists in the voice manifest, so a missing clip is simply "not delivered" (wiggle only).
import type { PickerGameId } from '../ui/picker/pickerModel';
import { allVoiceIds } from '../games/mysteryEgg/assets';

const hintId = <G extends PickerGameId>(game: G) => `vo-he-game-${game}-hint` as const;

/** One expected hint key per catalog game (`PickerGameId`); a new game is a compile error until it is listed here. */
export const GAME_HINT_IDS: Record<PickerGameId, string> = {
  'animal-restaurant': hintId('animal-restaurant'),
  'kitchen-orchestra': hintId('kitchen-orchestra'),
  'letter-monster': hintId('letter-monster'),
  'travel-suitcase': hintId('travel-suitcase'),
  'word-train': hintId('word-train'),
  'sorting-beds': hintId('sorting-beds'),
  'balloon-pop': hintId('balloon-pop'),
  'picnic-train': hintId('picnic-train'),
  'number-bridge': hintId('number-bridge'),
  'who-is-hiding': hintId('who-is-hiding'),
  'seed-to-flower': hintId('seed-to-flower'),
  'who-lives-here': hintId('who-lives-here'),
  'shadow-match': hintId('shadow-match'),
  'potion-lab': hintId('potion-lab'),
  'sink-or-float': hintId('sink-or-float'),
  'magic-magnet': hintId('magic-magnet'),
  'sticker-board': hintId('sticker-board'),
  'memory-game': hintId('memory-game'),
  bubbles: hintId('bubbles'),
  'leisure-colouring': hintId('leisure-colouring'),
};

/** The hint line id of a catalog game; throws for an id that is not in the catalog. */
export function gameHintLineId(gameId: string): string {
  const id = (GAME_HINT_IDS as Record<string, string>)[gameId];
  if (!id) throw new Error(`No hint key for game "${gameId}"`);
  return id;
}

/** True once the hint clip is in the voice manifest (the media PR's follow-up adds the entries). */
export function isGameHintDelivered(lineId: string): boolean {
  return allVoiceIds().includes(lineId);
}

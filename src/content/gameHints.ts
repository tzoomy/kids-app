// Expected Hebrew "tap Bip" hint voice keys of the game catalog (docs/specs/home-h2.md AC-02), plus the French help
// ladder text of every game (French-first: Bip helps in French twice, then in Hebrew; docs/specs/home-h2.md AC-16).
// Phaser-free. The clips are recorded later (Gemini's TTS run, `media/home-game-hints`); a key counts as delivered
// only once its entry exists in the voice manifest, so a missing clip is simply "not delivered" (wiggle only).
import type { PickerGameId } from '../ui/picker/pickerModel';
import { allVoiceIds } from '../games/mysteryEgg/assets';
import {
  loadAnimalRestaurant, loadBalloonPop, loadKitchenOrchestra, loadLeisureColouring, loadLetterMonster, loadMagicMagnet,
  loadMemoryGame, loadNumberBridge, loadPicnicTrain, loadPotionLab, loadSeedToFlower, loadShadowMatch, loadSinkOrFloat,
  loadSortingBeds, loadStickerBoard, loadTravelSuitcase, loadWhoLivesHere, loadWhosHiding, loadWordTrain,
} from './loadContent';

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

/** Every game that has Bip help: the catalog games plus the Wardrobe (which has a Hebrew hint clip but no picker card). */
export type HelpGameKey = PickerGameId | 'wardrobe';

/** Two French help lines per game: the first is the short hint, the second a more explicit rephrasing. */
export type FrHelp = readonly [string, string];

/** Bubbles and the Wardrobe have no catalog file, so their French help lives here. The 19 catalog games keep it in `src/content/games/<id>.json`. */
const EXTRA_HELP_FR: Record<'bubbles' | 'wardrobe', FrHelp> = {
  bubbles: ['Des bulles s\'envolent ! Touche-les pour les éclater.', 'Touche les bulles avec ton doigt, autant que tu veux : pop, pop, pop !'],
  wardrobe: [
    'Touche un vêtement pour habiller l\'ourson, et touche-le encore pour l\'enlever.',
    'Choisis un vêtement et touche-le : il se met sur l\'ourson. Touche encore pour le retirer.',
  ],
};

interface CatalogHelp {
  helpTextFr: string;
  helpTextFr2: string;
  helpTextHe?: string;
}

const CATALOG_HELP: Record<Exclude<HelpGameKey, 'bubbles' | 'wardrobe'>, () => CatalogHelp> = {
  'animal-restaurant': loadAnimalRestaurant,
  'kitchen-orchestra': loadKitchenOrchestra,
  'letter-monster': loadLetterMonster,
  'travel-suitcase': loadTravelSuitcase,
  'word-train': loadWordTrain,
  'sorting-beds': loadSortingBeds,
  'balloon-pop': loadBalloonPop,
  'picnic-train': loadPicnicTrain,
  'number-bridge': loadNumberBridge,
  'who-is-hiding': loadWhosHiding,
  'seed-to-flower': loadSeedToFlower,
  'who-lives-here': loadWhoLivesHere,
  'shadow-match': loadShadowMatch,
  'potion-lab': loadPotionLab,
  'sink-or-float': loadSinkOrFloat,
  'magic-magnet': loadMagicMagnet,
  'sticker-board': loadStickerBoard,
  'memory-game': loadMemoryGame,
  'leisure-colouring': loadLeisureColouring,
};

const catalogCache = new Map<string, CatalogHelp>();

function catalogHelp(game: Exclude<HelpGameKey, 'bubbles' | 'wardrobe'>): CatalogHelp {
  let hit = catalogCache.get(game);
  if (!hit) {
    hit = CATALOG_HELP[game]();
    catalogCache.set(game, hit);
  }
  return hit;
}

/** The two French help lines of a game (catalog content, validated by the content schema). */
export function gameHelpFr(game: HelpGameKey): FrHelp {
  if (game === 'bubbles' || game === 'wardrobe') return EXTRA_HELP_FR[game];
  const c = catalogHelp(game);
  return [c.helpTextFr, c.helpTextFr2];
}

/** The catalog's Hebrew help text of a game, used as the spoken Hebrew help when its hint clip is not delivered; undefined when the catalog has none. */
export function gameHelpHe(game: HelpGameKey): string | undefined {
  if (game === 'bubbles' || game === 'wardrobe') return undefined;
  return catalogHelp(game).helpTextHe;
}

/** French help line id of a game: step 1 `vo-fr-game-<game>-hint`, step 2 `vo-fr-game-<game>-hint-2`. A recorded clip registered under that id plays; without one the line plays on device fr-FR TTS. */
export function gameHintFrLineId(game: string, step: 1 | 2): string {
  return step === 1 ? `vo-fr-game-${game}-hint` : `vo-fr-game-${game}-hint-2`;
}

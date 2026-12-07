// Home-game hud-help, French-first help ladder: tap 1 and tap 2 play French help (vo-fr-game-<game>-hint, then -hint-2), and tap 3 and later
// play the Hebrew Puck hint clip (vo-he-game-<game>-hint) when it is in the workshop voice manifest, else the game's existing Hebrew help line.
// A French line plays a recorded clip when one is registered under its id, else device fr-FR TTS.
// The help-card text is unchanged (the scene still passes its existing help string to showHelp).
// Pure: no Phaser. Playback goes through AudioManager; MysteryEggVoiceProvider already plays vo-* ids.
import type { SpeechLang, SpeechRequest } from '../core/audio/types';
import type { LanguageSetting } from '../core/storage/schema';
import { gameHelpFr, gameHintFrLineId, type HelpGameKey } from '../content/gameHints';
import { createHelpLadder } from '../ui/chromeKit';
import { allAssetsManifest } from './mysteryEgg/assets';

/** Slug in `vo-<lang>-game-<slug>-hint`, matching the 20 Puck clips recorded for #142. */
export type HomeGameHintSlug =
  | 'balloon'
  | 'bubbles'
  | 'colouring'
  | 'habitat'
  | 'hiding'
  | 'letter-monster'
  | 'magic-magnet'
  | 'number-bridge'
  | 'orchestra'
  | 'picnic'
  | 'potion-lab'
  | 'restaurant'
  | 'seed-flower'
  | 'shadow-match'
  | 'sink-float'
  | 'sorting'
  | 'stickers'
  | 'travel-suitcase'
  | 'wardrobe'
  | 'word-train';

/** The catalog game (and its French help text) behind a hint slug. */
const SLUG_GAME: Record<HomeGameHintSlug, HelpGameKey> = {
  balloon: 'balloon-pop',
  bubbles: 'bubbles',
  colouring: 'leisure-colouring',
  habitat: 'who-lives-here',
  hiding: 'who-is-hiding',
  'letter-monster': 'letter-monster',
  'magic-magnet': 'magic-magnet',
  'number-bridge': 'number-bridge',
  orchestra: 'kitchen-orchestra',
  picnic: 'picnic-train',
  'potion-lab': 'potion-lab',
  restaurant: 'animal-restaurant',
  'seed-flower': 'seed-to-flower',
  'shadow-match': 'shadow-match',
  'sink-float': 'sink-or-float',
  sorting: 'sorting-beds',
  stickers: 'sticker-board',
  'travel-suitcase': 'travel-suitcase',
  wardrobe: 'wardrobe',
  'word-train': 'word-train',
};

/** One ladder for the hud-help of whichever game is open: a different slug, or a pause of two minutes, starts it over in French. */
const hudLadder = createHelpLadder();

/** Starts the hud-help ladder over (French first); the next `homeGameHintRequest` is step 1. */
export function resetHomeGameHintLadder(): void {
  hudLadder.reset();
}

export function homeGameHintId(game: HomeGameHintSlug, lang: SpeechLang): string {
  return `vo-${lang}-game-${game}-hint`;
}

/**
 * Language of the profile's help: French only (French-first; the profile language setting is gone), so this is always `fr`.
 * Kept so the games' call sites keep compiling; the Hebrew step of the ladder asks for `he` itself.
 */
export function homeGameHintLang(_setting?: LanguageSetting): SpeechLang {
  return 'fr';
}

/**
 * The SpeechRequest to play for hud-help, by the ladder: this is called once per help tap.
 * Tap 1: French help line 1 (`vo-fr-game-<game>-hint`). Tap 2: French help line 2 (`-hint-2`). Tap 3 and later: the Hebrew hint,
 * i.e. `vo-he-game-<game>-hint` from `allAssetsManifest()` when that clip is there, else `fallback` unchanged (the game's existing Hebrew help
 * line, which may then play from the audio manifest or as device TTS). The `lang` argument is accepted for the existing call sites and ignored.
 * Rate is left unset so home-game help stays at the recorded pace (not the Mystery Egg 1.2x in-game rate).
 * Every request is marked `afterCurrent`: a help tap while an in-game line is playing waits for that line to end
 * instead of cutting or overlapping it (AudioManager.play -> playQueued); with nothing playing it starts at once.
 */
export function homeGameHintRequest(
  game: HomeGameHintSlug,
  _lang: SpeechLang,
  fallback: SpeechRequest,
): SpeechRequest {
  const step = hudLadder.next(game);
  if (step !== 3) {
    const fr = gameHelpFr(SLUG_GAME[game]);
    return { lineId: gameHintFrLineId(game, step), lang: 'fr', text: fr[step - 1], afterCurrent: true };
  }
  const lineId = homeGameHintId(game, 'he');
  const entry = allAssetsManifest()[lineId];
  if (!entry || entry.kind !== 'vo' || entry.lang !== 'he' || !entry.transcript) return { ...fallback, afterCurrent: true };
  return { lineId, lang: entry.lang, text: entry.transcript, afterCurrent: true };
}

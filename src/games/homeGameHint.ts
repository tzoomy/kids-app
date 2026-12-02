// Home-game hud-help: prefer the recorded Puck hint clip (vo-<lang>-game-<game>-hint)
// when it is in the workshop voice manifest; otherwise keep the game's existing help line.
// The help-card text is unchanged (the scene still passes its existing help string to showHelp).
// Pure: no Phaser. Playback goes through AudioManager; MysteryEggVoiceProvider already plays vo-* ids.
import type { SpeechLang, SpeechRequest } from '../core/audio/types';
import type { LanguageSetting } from '../core/storage/schema';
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

export function homeGameHintId(game: HomeGameHintSlug, lang: SpeechLang): string {
  return `vo-${lang}-game-${game}-hint`;
}

/**
 * The SpeechRequest to play for hud-help.
 * Looks up `vo-<lang>-game-<game>-hint` in `allAssetsManifest()` (workshop voice ids).
 * If that clip is missing, returns `fallback` unchanged (the existing help line, which may then
 * play from the audio manifest or as device TTS).
 * Rate is left unset so home-game help stays at the recorded pace (not the Mystery Egg 1.2x in-game rate).
 * Either request is marked `afterCurrent`: a help tap while an in-game line is playing waits for that line to end
 * instead of cutting or overlapping it (AudioManager.play -> playQueued); with nothing playing it starts at once.
 */

/**
 * Language used to look up a Puck hud-help hint.
 * A profile locked to `en` or `fr` requests that language (and falls back when the clip is missing).
 * The default setting `both` keeps Hebrew help, which is how hud-help worked before the hint wiring.
 */
export function homeGameHintLang(setting: LanguageSetting): SpeechLang {
  return setting === 'en' || setting === 'fr' ? setting : 'he';
}

export function homeGameHintRequest(
  game: HomeGameHintSlug,
  lang: SpeechLang,
  fallback: SpeechRequest,
): SpeechRequest {
  const lineId = homeGameHintId(game, lang);
  const entry = allAssetsManifest()[lineId];
  if (!entry || entry.kind !== 'vo' || entry.lang !== lang || !entry.transcript) return { ...fallback, afterCurrent: true };
  return { lineId, lang: entry.lang, text: entry.transcript, afterCurrent: true };
}

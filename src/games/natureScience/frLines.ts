// French-first guidance shared by the Nature Lab and Science World games (who-is-hiding, shadow-match, who-lives-here,
// seed-to-flower, potion-lab, sink-or-float, magic-magnet). English is dropped and Hebrew is no longer spoken inside these
// games (parent area and menus stay Hebrew), so praise, retry and leisure lines are French. Ids carry the `.fr` suffix and
// have no recorded clip yet: device fr-FR TTS plays them until Gemini records them. Pure: no Phaser.
import type { SpeechRequest } from '../../core/audio/types';
import type { LanguageSetting } from '../../core/storage/schema';

/** Warm praise, spoken after some wins. Never a failure phrase. */
const PRAISE_FR = ['Bravo !', 'Super, bien joué !', "Youpi, c'est réussi !"] as const;

/** Gentle retry lines after a wrong tap. */
const RETRY_FR = ['Presque ! Écoutons encore.', "Hum, ce n'est pas ça. On réessaie ?", "Ce n'est pas grave ! Écoute bien et essaie encore."] as const;

const LEISURE_EARNED_FR = "Tu as gagné encore du temps pour t'amuser !";

export function praiseFr(index = 0): SpeechRequest {
  const i = Math.max(0, Math.min(PRAISE_FR.length - 1, index));
  return { lineId: `nature.praise.${i}.fr`, lang: 'fr', text: PRAISE_FR[i] };
}

/** A random praise variant (`random` injectable for tests). */
export function praiseVariantFr(random: () => number = Math.random): SpeechRequest {
  return praiseFr(Math.floor(random() * PRAISE_FR.length));
}

export function retryFr(index = 0): SpeechRequest {
  const i = Math.max(0, Math.min(RETRY_FR.length - 1, index));
  return { lineId: `nature.retry.${i}.fr`, lang: 'fr', text: RETRY_FR[i] };
}

export function retryVariantFr(random: () => number = Math.random): SpeechRequest {
  return retryFr(Math.floor(random() * RETRY_FR.length));
}

export function leisureEarnedFr(): SpeechRequest {
  return { lineId: 'nature.leisureEarned.fr', lang: 'fr', text: LEISURE_EARNED_FR };
}

/** The language of the hud-help lookup: French only (English is dropped for now). */
export const FR_ONLY = 'fr' as const;

/**
 * The round-language setting these games pass to `nextRoundLanguage`: French only, whatever the profile's stored
 * language setting says (a stale `both` / `en` profile must not bring English rounds back). The scenes still read the
 * setting through the app context, as every game does.
 */
export function frenchOnly(_setting: LanguageSetting): 'fr' {
  return FR_ONLY;
}

/** One French guidance line with a stable id (device fr-FR TTS until a clip is recorded). */
export function frGuidance(lineId: string, text: string): SpeechRequest {
  return { lineId, lang: 'fr', text };
}

// Pure rules for when the restaurant speaks French narrator lines. No Phaser, unit-testable.
import { fr } from '../languageHouse/frenchLines';

/** Line id of the French restaurant intro (`restaurant.intro.fr`); while it plays, the idle hint must not cut it off. */
export const RESTAURANT_INTRO_LINE_ID = fr('restaurant.intro').lineId;

/** True when `lineId` is the restaurant intro, so the scene marks the intro as playing. */
export function isRestaurantIntroLine(lineId: string | undefined): boolean {
  return lineId === RESTAURANT_INTRO_LINE_ID;
}

/** A French praise line follows the thanks line only on every Nth correct answer of a visit. */
export const PRAISE_EVERY = 3;

/** `correctCount` is the number of correct answers so far in this visit, including the current one. */
export function shouldPraise(correctCount: number): boolean {
  return correctCount > 0 && correctCount % PRAISE_EVERY === 0;
}

/** The French "try again" line is spoken only on the first wrong try of a round. */
export function shouldSayRetry(wrongTriesInRound: number): boolean {
  return wrongTriesInRound === 1;
}

/** True when the balance crossed into a higher whole minute (e.g. 0:59 -> 1:00). */
export function crossedWholeMinute(prevBalanceSec: number, balanceSec: number): boolean {
  return Math.floor(balanceSec / 60) > Math.floor(prevBalanceSec / 60);
}

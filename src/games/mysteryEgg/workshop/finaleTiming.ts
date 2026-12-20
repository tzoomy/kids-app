// The Workshop level finale's timing and the group-gift flight (docs/specs/workshop-l2-l4.md AC-16, AC-17). Pure, no Phaser: the scene
// and the pacing tests read the same numbers. Continue waits for BOTH the win voices and the gift landing (WorkshopLevelScene.playFinale).
import { CONTINUE_AFTER_VO_MS, CONTINUE_MIN_DELAY_MS } from '../successTiming';

/** The pause between the finale's lines (the sleeper's reaction, then Bip's bravo). */
export const FINALE_GAP_MS = 350;

/** The gift appears at the sleeper, waits this long, then flies to Bip. */
export const GIFT_DELAY_MS = 400;
/** The flight itself. delay + flight = the landing time after the win (1.3 s: Continue shows at about 1.55 s, inside the 2 s pacing rule). */
export const GIFT_FLIGHT_MS = 900;
export const GIFT_LAND_MS = GIFT_DELAY_MS + GIFT_FLIGHT_MS;
/** A flight that has not landed this long after the win is snapped onto Bip and Continue stops waiting for it (a throttled tab, a stuck tween). */
export const GIFT_CAP_MS = 2200;

/** Where a gift lands, from Bip's centre in board px, and at what scale (`startScale`: its scale at the sleeper). The default is the L3 whisk's. */
export interface GiftLanding {
  dx: number;
  dy: number;
  scale: number;
  startScale: number;
}
export const GIFT_LANDING_DEFAULT: GiftLanding = { dx: -40, dy: -70, scale: 0.8, startScale: 0.8 };
/**
 * Per-art landing. The chef's toque (L6) is a hat: it lands centred ON the head (Bip is 77 x 99 board px; his dome top is about 38 px above
 * his centre, the face starts about 23 px above it), small enough to sit on the dome without covering the screen. Its manifest size is half
 * its 520 x 360 file (260 x 180, the AC-14 rule), so the scales are the drawn-size ones (64 px wide at the sleeper, 44 px on Bip) times 80 / 260.
 */
const CHEF_HAT_W = 260;
export const GIFT_LANDING_BY_ART: Readonly<Record<string, GiftLanding>> = {
  'prop-chef-hat': { dx: 0, dy: -50, scale: (0.55 * 80) / CHEF_HAT_W, startScale: (0.8 * 80) / CHEF_HAT_W },
};
export const giftLandingOf = (art: string): GiftLanding => GIFT_LANDING_BY_ART[art] ?? GIFT_LANDING_DEFAULT;

/**
 * When Continue shows after the win (ms): `successTiming.showContinueAfterVoice` fires CONTINUE_AFTER_VO_MS after the last of the win
 * voices and the gift landing (never before CONTINUE_MIN_DELAY_MS). `clipSeconds` are the real clip lengths, `rate` the voice rate; the
 * finale queue plays them one after another with FINALE_GAP_MS between lines. `giftLandMs` is null for a level without a gift.
 */
export function continueAfterWinMs(clipSeconds: readonly number[], rate: number, giftLandMs: number | null): number {
  const voicesMs = clipSeconds.reduce((sum, s, i) => sum + (i > 0 ? FINALE_GAP_MS : 0) + (s * 1000) / rate, 0);
  return Math.max(CONTINUE_MIN_DELAY_MS, Math.max(voicesMs, giftLandMs ?? 0) + CONTINUE_AFTER_VO_MS);
}

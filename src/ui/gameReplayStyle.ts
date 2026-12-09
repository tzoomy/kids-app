// Games-room replay control (docs/specs/game-shell.md AC-34): the Phaser-free part. The request bubble (DOM text) is gone; each
// game instead has one round replay button whose face is a Gemini WebP (`src/ui/gameReplayArt.ts`). This file holds the per-game
// palette (used as the brief for that WebP, and as the fill of the plain disc fallback when the file is missing), the shared
// spot and the state rule.
//
// Meant to be shared with the button restyle (fix/buttons-game-art): its palettes can be reused as they are.

export type ReplayGameId = 'restaurant' | 'hiding' | 'shadow' | 'balloon' | 'picnic' | 'sorting' | 'habitat' | 'orchestra';

export const REPLAY_GAME_IDS: readonly ReplayGameId[] = ['restaurant', 'hiding', 'shadow', 'balloon', 'picnic', 'sorting', 'habitat', 'orchestra'];

/** The outline colour every games-room art piece uses (the dark brown of the animals, signs and bushes). */
export const GAME_INK = 0x3b2a22;

export type ReplayShape = 'plate' | 'bush' | 'night' | 'balloon' | 'gingham' | 'sign' | 'leaf' | 'drum';

export interface ReplayStyle {
  shape: ReplayShape;
  /** Main body colour. */
  body: number;
  /** Darker accent of the body (rim, lobes, grain, shade). */
  shade: number;
  /** Light accent (highlight, checks, studs). */
  light: number;
  /** Accent used in the Gemini brief for the speaker mark that is *painted into* the WebP (never drawn in code). */
  icon: number;
}

/** Palettes are read off each game's own art (see the comment per entry), not invented. Brief for Gemini's WebP; `body` is also the fallback disc. */
export const REPLAY_STYLES: Record<ReplayGameId, ReplayStyle> = {
  // Animal Restaurant: the cream plate on the wooden counter (restaurantArt: plate 0xfff3d6, counter wood 0xa97155).
  restaurant: { shape: 'plate', body: 0xfff3d6, shade: 0xa97155, light: 0xf7f1e1, icon: 0x6b3f2a },
  // Who's Hiding?: the meadow bushes (hiding scene: front bush 0x57c457, back bush 0x3ca33c).
  hiding: { shape: 'bush', body: 0x57c457, shade: 0x3ca33c, light: 0xb6ec9a, icon: 0xfff8e1 },
  // Shadow Match: the dark silhouettes (0x3b2a22) lit by the sun yellow of the sky.
  shadow: { shape: 'night', body: 0x4a3830, shade: 0x2a1d17, light: 0xfff3a0, icon: 0xfff3a0 },
  // Balloon Pop: the red balloon of the game's own art.
  balloon: { shape: 'balloon', body: 0xe84a3b, shade: 0xb83226, light: 0xffffff, icon: 0xfff8e1 },
  // Picnic Train: the red and white picnic cloth (picnic art green 0x4caf50 for the grass, cloth red from the sorting signs 0xe84a3b).
  picnic: { shape: 'gingham', body: 0xe84a3b, shade: 0xb83226, light: 0xfff8e1, icon: 0xe84a3b },
  // Sorting Beds: the wooden garden signs and beds (sortingFallbackArt wood 0xb87a4b, grain 0x9c6236, sign paper 0xfff5dc).
  sorting: { shape: 'sign', body: 0xb87a4b, shade: 0x9c6236, light: 0xd99b66, icon: 0xfff5dc },
  // Who Lives Here?: the cream disc with green leaves of the "?" home (0xfff3c4, leaves 0x57c457, ink green 0x2f5e3d).
  habitat: { shape: 'leaf', body: 0xfff3c4, shade: 0xc9a777, light: 0x57c457, icon: 0x2f5e3d },
  // Kitchen Orchestra: the orange pot and the gold studs (0xe8613c, 0xffc93c, cream panel 0xfff8e7).
  orchestra: { shape: 'drum', body: 0xe8613c, shade: 0xb9431f, light: 0xffc93c, icon: 0xfff8e7 },
};

export interface ReplaySpot {
  x: number;
  y: number;
  radius: number;
}

/**
 * The one place of the replay button in the 800x1280 / 1280x800 game: the free sky band at the top right, just under the DOM top
 * bar (the layouts of Who's Hiding?, Shadow Match and Balloon Pop already used it for their round speaker button).
 */
export function replaySpot(width: number, height: number): ReplaySpot {
  return { x: width - 72, y: Math.round(height * 0.155), radius: 44 };
}

/** The DOM top bar's Back pill: `min-height: 64px` with border-box (shell.css `.shell-pill`). */
export const TOP_BAR_PILL_CSS = 64;

/** Smallest gap (CSS px) between the speaker and the bottom of Back / the top bar, so a toddler aiming at the speaker does not hit Back. */
export const REPLAY_TOP_GAP_CSS = 12;

/**
 * Bottom edge of the DOM top bar (and of its Back pill) in page CSS px, the same formula as shell.css `.shell-top-bar`
 * (`top: max(1.5vmin, env(safe-area-inset-top))`) plus the 64 CSS px pill.
 */
export function topBarBottomCss(viewportWidth: number, viewportHeight: number, safeAreaTopCss = 0): number {
  const vmin = Math.min(viewportWidth, viewportHeight) * 0.01;
  return Math.max(1.5 * vmin, safeAreaTopCss) + TOP_BAR_PILL_CSS;
}

/**
 * Adjusts a replay button spot for the current CSS scale so the button stays at least 64 CSS px wide, at least
 * `REPLAY_TOP_GAP_CSS` below the DOM top bar / Back, and clear of the right screen edge.
 */
export function fitReplaySpot(spot: ReplaySpot, width: number, unitsPerCss: number, topBarBottomUnits: number): ReplaySpot {
  const radius = Math.max(spot.radius, 32 * unitsPerCss);
  const y = Math.ceil(Math.max(spot.y, topBarBottomUnits + REPLAY_TOP_GAP_CSS * unitsPerCss + radius));
  const x = Math.round(Math.min(spot.x, width - 28 * unitsPerCss - radius));
  return { x, y, radius };
}

export interface ReplayGameState {
  /** A round / trial exists (the game has started one). */
  hasRound: boolean;
  /** The round is already won or being left. */
  done: boolean;
  /** The game is ready for the child (the round finished appearing). */
  ready: boolean;
  /** The help card is open: only the help line may speak. */
  helpOpen: boolean;
}

/** A replay is a voluntary re-ask: it works only in a live, ready round and never while the help card is open. */
export function canReplay(s: ReplayGameState): boolean {
  return s.hasRound && !s.done && s.ready && !s.helpOpen;
}

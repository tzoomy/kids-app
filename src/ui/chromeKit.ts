// Shared Workshop-format chrome kit (docs/specs/home-h2.md): a back button and Bip (tap for help) in the Workshop's corners.
// This file holds the Phaser-free parts: placement, the guarded wiggle and the help playback. The overlay is `mountChromeKit`.
import type { SpeechRequest } from '../core/audio/types';
import type { RestaurantChromeOptions } from './hud';

/** Minimum CSS px of a kit tap target (back and Bip). */
export const KIT_BUTTON_CSS_PX = 96;
/** Gap between a kit button and the visible canvas edge, in CSS px (the Workshop's 22). */
export const KIT_MARGIN_CSS_PX = 22;

export interface KitSpot {
  /** Centre, game px. */
  x: number;
  y: number;
  /** Square side, game px. */
  size: number;
}

export interface KitPlacement {
  back: KitSpot;
  bip: KitSpot;
}

/**
 * Where the two buttons sit: back in the top-left and Bip in the bottom-right corner of the visible canvas, `KIT_MARGIN_CSS_PX`
 * from the edges, each at least `KIT_BUTTON_CSS_PX` CSS px square. The canvas fills the game size (no board zoom), so one game px is
 * `canvasCssWidth / gameWidth` CSS px; call it again after a resize or rotation.
 */
export function kitPlacement(v: { gameWidth: number; gameHeight: number; canvasCssWidth: number }): KitPlacement {
  const css = v.canvasCssWidth > 0 && v.gameWidth > 0 ? v.canvasCssWidth / v.gameWidth : 1;
  // At least 96 game px too: the Workshop button helper never draws below its own 96 px minimum (a window wider than 1280).
  const size = Math.max(KIT_BUTTON_CSS_PX / css, KIT_BUTTON_CSS_PX);
  const margin = KIT_MARGIN_CSS_PX / css;
  const round = (n: number): number => Math.round(n * 1000) / 1000;
  return {
    back: { x: round(margin + size / 2), y: round(margin + size / 2), size: round(size) },
    bip: { x: round(v.gameWidth - margin - size / 2), y: round(v.gameHeight - margin - size / 2), size: round(size) },
  };
}

export interface WiggleHost {
  // Structural over Phaser's TweenManager (config is Phaser's own type there).
  tweens: { add(config: never): { isPlaying(): boolean } };
}

/** A short +-5 degree wiggle (the Workshop's `wiggleRobot`); one already running is left alone, so taps never stack tweens. */
export class Wiggler {
  private tween: { isPlaying(): boolean } | null = null;
  /** Wiggles started so far (read by the e2e hook). */
  count = 0;

  constructor(
    private readonly host: WiggleHost,
    private readonly target: { setAngle(angle: number): unknown },
  ) {}

  wiggle(): boolean {
    if (this.tween?.isPlaying()) return false;
    this.count++;
    this.tween = (this.host.tweens as { add(config: unknown): { isPlaying(): boolean } }).add({
      targets: this.target,
      angle: { from: -5, to: 5 },
      duration: 90,
      yoyo: true,
      repeat: 2,
      onComplete: () => this.target.setAngle(0),
    });
    return true;
  }
}

/**
 * Counts overlapping hint clips (a second tap interrupts the first): `onDuck` runs when the first starts, `onResume` only when the
 * last one has ended, so an interrupted clip's late end never resumes the game's speech over a newer hint. Extra ends are ignored.
 */
export function createHintFloor(handlers: { onDuck: () => void; onResume: () => void }): { start(): void; end(): void; readonly active: boolean } {
  let depth = 0;
  return {
    start() {
      if (depth++ === 0) handlers.onDuck();
    },
    end() {
      if (depth === 0) return;
      if (--depth === 0) handlers.onResume();
    },
    get active() {
      return depth > 0;
    },
  };
}

export interface BipHelpDeps {
  /** The game's hint line id (`vo-he-game-<game-id>-hint`). */
  lineId: string;
  /** Fallback text handed to the audio manager. */
  text: string;
  /** True once the clip is delivered in the voice manifest. */
  isDelivered: (lineId: string) => boolean;
  audio: { play(request: SpeechRequest): Promise<unknown> };
  wiggle: () => void;
  /** Called with the line id when an audio request is made (the e2e read hook). */
  onRequested?: (lineId: string) => void;
  /** The hint is about to take the floor (only for a delivered clip): the game stops its own speech chain. */
  onStart?: () => void;
  /** The hint finished or could not play (always paired with `onStart`). */
  onEnd?: () => void;
}

/**
 * A tap on Bip: he wiggles, and when the game's Hebrew hint clip is delivered it plays (taking the floor from the current speech).
 * A missing clip is not an error: wiggle only, no audio request, nothing thrown, nothing logged. Never rejects.
 */
export async function bipHelp(d: BipHelpDeps): Promise<void> {
  d.wiggle();
  if (!d.isDelivered(d.lineId)) return;
  try {
    d.onStart?.();
    d.onRequested?.(d.lineId);
    await d.audio.play({ lineId: d.lineId, lang: 'he', text: d.text });
  } catch {
    // A clip that cannot play leaves the wiggle only.
  } finally {
    d.onEnd?.();
  }
}

/**
 * The DOM top bar of a migrated game, built from the existing `RestaurantHud`: the star pill, and the balance chip only while
 * time earning is on (`isTimeEarningEnabled()`). No back (the overlay draws it), no help (Bip), and the kit has no parent pill.
 */
export function kitHudOptions(v: Pick<RestaurantChromeOptions, 'starCount' | 'balanceSec' | 'earnedTodaySec' | 'dailyCapSec'> & { timeEarningEnabled: boolean }): RestaurantChromeOptions {
  const { timeEarningEnabled, ...values } = v;
  return { ...values, showTime: timeEarningEnabled, backButton: false, helpButton: false, onBack: () => {}, onHelp: () => {} };
}

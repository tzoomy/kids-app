import type Phaser from 'phaser';
import type { LearningSession } from '../core/leisure';
import type { AppScreen } from '../pwa/updatePolicy';
import type { AppContext } from './appContext';

/** Screens whose play earns leisure time through the shared engine (the Workshop hub and its build levels). */
export const LEARNING_TIME_SCREENS: readonly AppScreen[] = ['mystery-egg', 'mystery-egg-build'];

export function isLearningTimeScreen(screen: AppScreen): boolean {
  return LEARNING_TIME_SCREENS.includes(screen);
}

export interface WorkshopLearningClockDeps {
  screen: () => AppScreen;
  createSession: () => LearningSession;
  persist: () => void;
  /** The active profile id, or null when none is signed in. */
  profileId: () => string | null;
}

/**
 * Drives one LearningSession per continuous Workshop visit from outside the scenes.
 * Learning games own their own sessions and never use these screens, so nothing double-counts.
 */
export class WorkshopLearningClock {
  private session: LearningSession | null = null;
  private sessionProfile: string | null = null;
  private hidden = false;

  constructor(private readonly deps: WorkshopLearningClockDeps) {}

  /** Call once per elapsed second. */
  second(): void {
    const id = this.deps.profileId();
    if (!isLearningTimeScreen(this.deps.screen()) || id === null) {
      this.endSession();
      return;
    }
    if (this.session && this.sessionProfile !== id) this.endSession();
    if (!this.session) {
      this.sessionProfile = id;
      this.session = this.deps.createSession();
      this.session.setHidden(this.hidden);
      this.session.start();
    }
    this.session.tick(1);
    this.deps.persist();
  }

  interaction(): void {
    this.session?.reportInteraction();
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.session?.setHidden(hidden);
  }

  private endSession(): void {
    if (!this.session) return;
    this.session.exit();
    this.session = null;
    this.sessionProfile = null;
  }
}

/** Browser wiring: 1 s interval, canvas taps count as interaction, tab visibility gates earning. */
export function installWorkshopLearningClock(game: Phaser.Game, context: AppContext, screen: () => AppScreen): void {
  const clock = new WorkshopLearningClock({
    screen,
    createSession: () => context.createLearningSession(),
    persist: () => context.store.persist(),
    profileId: () => context.currentProfileId,
  });
  clock.setHidden(document.hidden);
  window.setInterval(() => clock.second(), 1000);
  game.canvas?.addEventListener('pointerdown', () => clock.interaction());
  document.addEventListener('visibilitychange', () => clock.setHidden(document.hidden));
}

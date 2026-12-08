import type { Rect } from '../../testing/pageRect';
import type { Lang } from '../templates/choiceServe';
import type { PotColor, PotionColor, PotionEvent, PotionPhase, RequestColor } from './potionMachine';
import type { PotionMode } from './potionRound';

/** Read-only state for the `getPotionInfo()` e2e hook. Rectangles are page CSS px. */
export interface PotionInfo {
  phase: PotionPhase;
  bowlColor: PotionColor | null;
  request: RequestColor | null;
  level: number;
  skillKey: string;
  language: Lang;
  mode: PotionMode;
  audioOnly: boolean;
  stars: number;
  /** True while pot taps are accepted (bowl is ready, not pouring/mixing, help card closed). */
  ready: boolean;
  /** The idle hint fired during the current round/request. */
  hinted: boolean;
  lastEvent: PotionEvent['kind'] | null;
  pots: Partial<Record<PotColor, Rect>>;
  potColors: PotColor[];
  ingredients: number;
  poured: PotColor[];
  bowl: Rect;
}

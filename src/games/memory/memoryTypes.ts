// Read-only snapshot of the Memory Game for the ?e2e=1 hook (page CSS rectangles). No Phaser.
import type { Rect as PageRect } from '../../testing/pageRect';
import type { KitInfo } from '../../ui/chromeKitOverlay';
import type { CardStatus } from './deck';

export type { PageRect };

export interface MemoryCardInfo {
  index: number;
  pairId: string;
  /** The picture id on this card (the item id). */
  itemId: string;
  status: CardStatus;
  rect: PageRect;
}

export interface MemoryInfo {
  /** True once the current phase's tappable objects are laid out (the scene's first frame is past). */
  ready: boolean;
  phase: 'picker' | 'play';
  /** The active picker mode; play uses the pairs chosen in that mode. */
  mode: 'identical' | 'related';
  pairCount: number;
  selected: string[];
  cards: MemoryCardInfo[];
  matchedPairs: number;
  totalPairs: number;
  /** Rewards given so far in this round (one per matched pair). */
  rewards: number;
  settling: boolean;
  celebrating: boolean;
  complete: boolean;
  stars: number;
  balanceSec: number;
  buttons: { start: PageRect | null; surprise: PageRect | null; next: PageRect | null; again: PageRect | null };
  /** Page rectangles of the two mode cards on the picker (null during play). */
  modeCards: { identical: PageRect | null; related: PageRect | null };
  /** Page rectangles of the kit's back and Bip, once they exist. */
  kit: KitInfo | null;
}

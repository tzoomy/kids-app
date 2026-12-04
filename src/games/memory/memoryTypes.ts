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

export interface MemoryStripInfo {
  level: number;
  state: 'locked' | 'open' | 'current' | 'cleared';
  rect: PageRect;
}

export interface MemoryInfo {
  /** True once the cards are laid out and tappable (the scene's first frame is past). */
  ready: boolean;
  level: number;
  levelCount: number;
  /** Highest level the child may open, and the highest cleared (from storage). */
  unlocked: number;
  cleared: number;
  cards: MemoryCardInfo[];
  strip: MemoryStripInfo[];
  matchedPairs: number;
  totalPairs: number;
  /** Rewards given so far in this level (one per matched pair). */
  rewards: number;
  settling: boolean;
  complete: boolean;
  stars: number;
  balanceSec: number;
  buttons: { next: PageRect | null; again: PageRect | null };
  /** Page rectangles of the kit's back and Bip, once they exist. */
  kit: KitInfo | null;
}

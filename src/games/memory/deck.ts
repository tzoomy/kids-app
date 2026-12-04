// Memory Game deck building and the pure board state machine (docs/specs/memory-game.md). No Phaser, no storage, no clock.
import type { MemoryCardItem, MemoryGameContent, MemoryLevel } from '../../content/schema';

/** Deterministic 32-bit PRNG (mulberry32): the same seed always gives the same sequence. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates on a copy; the input is never mutated. */
export function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface MemoryCard {
  /** Position in the deck (stable for the round). */
  index: number;
  /** Cards with the same pairId are partners. */
  pairId: string;
  /** The picture on this card: unique per card in related levels, shared by the two partners in identical levels. */
  item: MemoryCardItem;
}

export function levelConfig(content: MemoryGameContent, level: number): MemoryLevel {
  const found = content.levels.find((l) => l.level === level);
  if (!found) throw new Error(`memory-game: no level ${level}`);
  return found;
}

export function maxLevel(content: MemoryGameContent): number {
  return content.levels.length;
}

/** Builds the shuffled deck of one level. The seed fixes both which pairs are used and their order. */
export function buildDeck(content: MemoryGameContent, level: number, seed: number): MemoryCard[] {
  const cfg = levelConfig(content, level);
  const random = seededRandom(seed);
  const pairs: Array<{ pairId: string; items: [MemoryCardItem, MemoryCardItem] }> =
    cfg.mode === 'identical'
      ? shuffled(content.identical, random)
          .slice(0, cfg.pairs)
          .map((item) => ({ pairId: item.id, items: [item, item] as [MemoryCardItem, MemoryCardItem] }))
      : shuffled(content.related, random)
          .slice(0, cfg.pairs)
          .map((pair) => ({ pairId: pair.id, items: [pair.a, pair.b] as [MemoryCardItem, MemoryCardItem] }));
  const flat = pairs.flatMap((p) => p.items.map((item) => ({ pairId: p.pairId, item })));
  return shuffled(flat, random).map((c, index) => ({ index, ...c }));
}

/** Two different cards of one pair (identical pictures or related ones). */
export function isMatch(a: MemoryCard, b: MemoryCard): boolean {
  return a.index !== b.index && a.pairId === b.pairId;
}

export type CardStatus = 'down' | 'up' | 'matched';

export type PickResult =
  | { kind: 'ignored' }
  | { kind: 'first'; index: number }
  | { kind: 'match'; a: number; b: number; complete: boolean }
  | { kind: 'miss'; a: number; b: number };

/**
 * One round of the game. No timer, no score loss, no fail: a miss only turns both cards face down again once `settle()` is
 * called (the scene waits a moment so the child can look), and counts nothing against the child.
 */
export class MemoryBoard {
  readonly cards: readonly MemoryCard[];
  private readonly state: CardStatus[];
  private firstIndex: number | null = null;
  private pendingMiss: [number, number] | null = null;
  /** Pairs found so far. */
  matchedPairs = 0;
  /** Turns taken (two picks): informational only, never shown or used to reduce anything. */
  turns = 0;

  constructor(cards: readonly MemoryCard[]) {
    this.cards = cards;
    this.state = cards.map(() => 'down');
  }

  get totalPairs(): number {
    return this.cards.length / 2;
  }

  get complete(): boolean {
    return this.matchedPairs === this.totalPairs;
  }

  /** True while a miss is showing and `settle()` has not been called: further picks are ignored. */
  get settling(): boolean {
    return this.pendingMiss !== null;
  }

  status(index: number): CardStatus {
    return this.state[index];
  }

  statuses(): CardStatus[] {
    return [...this.state];
  }

  pick(index: number): PickResult {
    if (this.pendingMiss || this.complete) return { kind: 'ignored' };
    if (index < 0 || index >= this.cards.length) return { kind: 'ignored' };
    if (this.state[index] !== 'down') return { kind: 'ignored' };
    if (this.firstIndex === null) {
      this.firstIndex = index;
      this.state[index] = 'up';
      return { kind: 'first', index };
    }
    const first = this.firstIndex;
    this.firstIndex = null;
    this.turns++;
    this.state[index] = 'up';
    if (isMatch(this.cards[first], this.cards[index])) {
      this.state[first] = 'matched';
      this.state[index] = 'matched';
      this.matchedPairs++;
      return { kind: 'match', a: first, b: index, complete: this.complete };
    }
    this.pendingMiss = [first, index];
    return { kind: 'miss', a: first, b: index };
  }

  /** Turns a pending miss face down again. Returns the two indices, or null when nothing was pending. */
  settle(): [number, number] | null {
    const miss = this.pendingMiss;
    if (!miss) return null;
    this.pendingMiss = null;
    this.state[miss[0]] = 'down';
    this.state[miss[1]] = 'down';
    return miss;
  }
}

/**
 * The names spoken for a found pair: the Hebrew name first, then the French one when the profile's learning language is not
 * English-only (the child understands French). Both are device-TTS fallbacks in Pass 1.
 */
export function nameLines(
  item: MemoryCardItem,
  languages: 'both' | 'en' | 'fr',
): Array<{ lineId: string; lang: 'he' | 'fr'; text: string }> {
  const lines: Array<{ lineId: string; lang: 'he' | 'fr'; text: string }> = [{ lineId: `memory.${item.id}.he`, lang: 'he', text: item.he }];
  if (languages !== 'en') lines.push({ lineId: `memory.${item.id}.fr`, lang: 'fr', text: item.fr });
  return lines;
}

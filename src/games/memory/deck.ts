// Memory Game deck building and the pure board state machine (docs/specs/memory-game.md). No Phaser, no storage, no clock.
import type { MemoryCardItem, MemoryPair } from '../../content/schema';

export const MEMORY_PAIR_COUNTS = [4, 6, 8, 10, 12, 14, 16] as const;
export type MemoryPairCount = (typeof MEMORY_PAIR_COUNTS)[number];

export function isPairCount(n: number): n is MemoryPairCount {
  return (MEMORY_PAIR_COUNTS as readonly number[]).includes(n);
}

export type MemoryMode = 'identical' | 'related';

export function isMemoryMode(value: unknown): value is MemoryMode {
  return value === 'identical' || value === 'related';
}

/** Pairs of one mode; the picker grid, count pool, Start and Surprise use this subset. */
export function pairsOfKind(pairs: readonly MemoryPair[], kind: MemoryMode): MemoryPair[] {
  return pairs.filter((p) => p.kind === kind);
}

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
  /** The picture on this card: unique per card in related pairs, shared by the two partners in identical pairs. */
  item: MemoryCardItem;
}

export function pairById(pairs: readonly MemoryPair[], id: string): MemoryPair | undefined {
  return pairs.find((p) => p.id === id);
}

/** Face ids used by a pair (one for identical, two for related). */
export function faceIdsOf(pair: MemoryPair): string[] {
  if (pair.kind === 'identical') return [pair.faces[0].id];
  return [pair.faces[0].id, pair.faces[1].id];
}

/** Builds the shuffled deck of the chosen pairs. The seed fixes only the card order. */
export function buildDeck(pairs: readonly MemoryPair[], selectedIds: readonly string[], seed: number): MemoryCard[] {
  const byId = new Map(pairs.map((p) => [p.id, p]));
  const chosen: MemoryPair[] = selectedIds.map((id) => {
    const pair = byId.get(id);
    if (!pair) throw new Error(`memory-game: unknown pair ${id}`);
    return pair;
  });
  const flat = chosen.flatMap((p) => p.faces.map((item) => ({ pairId: p.id, item })));
  return shuffled(flat, seededRandom(seed)).map((c, index) => ({ index, ...c }));
}

/** A random selection of `count` pair ids (no repeats). */
export function randomPairIds(pairs: readonly MemoryPair[], count: number, seed: number): string[] {
  if (count < 1 || count > pairs.length) throw new Error(`memory-game: cannot pick ${count} pairs from ${pairs.length}`);
  return shuffled(pairs, seededRandom(seed)).slice(0, count).map((p) => p.id);
}

/** Drops extras or fills from the remaining pool so the selection has exactly `count` ids. */
export function adjustSelection(pairs: readonly MemoryPair[], selected: readonly string[], count: number, seed: number): string[] {
  const valid = new Set(pairs.map((p) => p.id));
  const kept = selected.filter((id) => valid.has(id));
  if (kept.length === count) return kept;
  if (kept.length > count) return shuffled(kept, seededRandom(seed)).slice(0, count);
  const have = new Set(kept);
  const extras = shuffled(pairs.filter((p) => !have.has(p.id)), seededRandom(seed));
  return [...kept, ...extras.slice(0, count - kept.length).map((p) => p.id)];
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
 * The name spoken when a card turns face up (every flip): French, then Hebrew (Maor's Memory-only exception to
 * French-first; docs/specs/memory-game.md AC-14). Recorded clip first, device fr-FR / he-IL TTS when none exists yet.
 */
export function nameLines(item: MemoryCardItem): Array<{ lineId: string; lang: 'fr' | 'he'; text: string }> {
  return [
    { lineId: `memory.${item.id}.fr`, lang: 'fr', text: item.fr },
    { lineId: `memory.${item.id}.he`, lang: 'he', text: item.he },
  ];
}

/** The French sentence said when a related pair is found (AC-18); undefined for identical pairs or a pair without one. */
export function relationLine(pair: MemoryPair): { lineId: string; lang: 'fr'; text: string } | undefined {
  if (pair.kind !== 'related' || !pair.relationFr) return undefined;
  return { lineId: `memory.${pair.id}.relation.fr`, lang: 'fr', text: pair.relationFr };
}

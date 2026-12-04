// Memory Game deck, shuffle, match logic, board rules, voice names (docs/specs/memory-game.md AC-03 to AC-06, AC-14).
import { describe, expect, it } from 'vitest';
import { loadMemoryGame } from '@/content/loadContent';
import { MemoryBoard, buildDeck, isMatch, levelConfig, nameLines, seededRandom, shuffled, type MemoryCard } from '@/games/memory/deck';

const content = loadMemoryGame();
const LEVELS = content.levels.map((l) => l.level);

function partnerOf(cards: readonly MemoryCard[], card: MemoryCard): MemoryCard {
  const other = cards.find((c) => c.pairId === card.pairId && c.index !== card.index);
  if (!other) throw new Error('no partner');
  return other;
}

describe('memory-game deck', () => {
  it.each(LEVELS)('[AC-03] level %i has 2 x pairs cards and every pair id on exactly two cards', (level) => {
    const cfg = levelConfig(content, level);
    const deck = buildDeck(content, level, 1234 + level);
    expect(deck).toHaveLength(cfg.pairs * 2);
    expect(deck.map((c) => c.index)).toEqual(deck.map((_, i) => i));
    const counts = new Map<string, number>();
    for (const c of deck) counts.set(c.pairId, (counts.get(c.pairId) ?? 0) + 1);
    expect(counts.size).toBe(cfg.pairs);
    expect([...counts.values()].every((n) => n === 2)).toBe(true);
  });

  it.each(LEVELS)('[AC-03] level %i: identical pairs show one picture twice, related pairs two different pictures, never a repeat', (level) => {
    const cfg = levelConfig(content, level);
    const deck = buildDeck(content, level, 99 + level);
    const pictures = new Map<string, string[]>();
    for (const c of deck) pictures.set(c.pairId, [...(pictures.get(c.pairId) ?? []), c.item.id]);
    for (const ids of pictures.values()) {
      if (cfg.mode === 'identical') expect(ids[0]).toBe(ids[1]);
      else expect(ids[0]).not.toBe(ids[1]);
    }
    // A picture belongs to one pair only: across pairs no two pairs share a picture.
    const perPair = [...pictures.values()].map((ids) => new Set(ids));
    const all = perPair.flatMap((s) => [...s]);
    expect(new Set(all).size).toBe(all.length);
  });

  it('[AC-03] related levels only use pairs from the related pool, with both partners present', () => {
    const deck = buildDeck(content, 8, 5);
    expect(new Set(deck.map((c) => c.pairId))).toEqual(new Set(content.related.map((r) => r.id)));
    for (const r of content.related) {
      const ids = deck.filter((c) => c.pairId === r.id).map((c) => c.item.id).sort();
      expect(ids).toEqual([r.a.id, r.b.id].sort());
    }
  });

  it('[AC-04] the same seed gives the same deck, another seed another order', () => {
    const a = buildDeck(content, 3, 42).map((c) => `${c.pairId}:${c.item.id}`);
    const b = buildDeck(content, 3, 42).map((c) => `${c.pairId}:${c.item.id}`);
    const c = buildDeck(content, 3, 43).map((c2) => `${c2.pairId}:${c2.item.id}`);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('[AC-04] the shuffle is a permutation and never mutates its input; the PRNG is deterministic', () => {
    const input = Array.from({ length: 20 }, (_, i) => i);
    const copy = [...input];
    const out = shuffled(input, seededRandom(7));
    expect(input).toEqual(copy);
    expect([...out].sort((x, y) => x - y)).toEqual(input);
    expect(out).not.toEqual(input);
    const r1 = seededRandom(5);
    const r2 = seededRandom(5);
    expect([r1(), r1(), r1()]).toEqual([r2(), r2(), r2()]);
    for (let i = 0; i < 50; i++) {
      const v = r1();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('[AC-05] partners match in identical and related levels; other cards and the same card do not', () => {
    for (const level of [1, 8]) {
      const deck = buildDeck(content, level, 11);
      const first = deck[0];
      const partner = partnerOf(deck, first);
      const stranger = deck.find((c) => c.pairId !== first.pairId)!;
      expect(isMatch(first, partner)).toBe(true);
      expect(isMatch(partner, first)).toBe(true);
      expect(isMatch(first, stranger)).toBe(false);
      expect(isMatch(first, first)).toBe(false);
    }
  });
});

describe('memory-game board', () => {
  const deck = () => buildDeck(content, 1, 3);

  it('[AC-06] a miss keeps both cards face up until settle(), then turns them down; nothing is counted against the child', () => {
    const cards = deck();
    const board = new MemoryBoard(cards);
    const a = cards[0];
    const wrong = cards.find((c) => c.pairId !== a.pairId)!;
    expect(board.pick(a.index)).toEqual({ kind: 'first', index: a.index });
    expect(board.pick(wrong.index)).toEqual({ kind: 'miss', a: a.index, b: wrong.index });
    expect(board.status(a.index)).toBe('up');
    expect(board.status(wrong.index)).toBe('up');
    expect(board.settling).toBe(true);
    expect(board.matchedPairs).toBe(0);
    expect(board.settle()).toEqual([a.index, wrong.index]);
    expect(board.status(a.index)).toBe('down');
    expect(board.status(wrong.index)).toBe('down');
    expect(board.settling).toBe(false);
    expect(board.settle()).toBeNull();
  });

  it('[AC-06] picks while settling, on a face-up card or on a kept card are ignored', () => {
    const cards = deck();
    const board = new MemoryBoard(cards);
    const a = cards[0];
    const partner = partnerOf(cards, a);
    const wrong = cards.find((c) => c.pairId !== a.pairId)!;
    const other = cards.find((c) => c.pairId !== a.pairId && c.index !== wrong.index)!;
    board.pick(a.index);
    expect(board.pick(a.index)).toEqual({ kind: 'ignored' }); // already face up
    board.pick(wrong.index); // miss
    expect(board.pick(other.index)).toEqual({ kind: 'ignored' }); // settling
    board.settle();
    expect(board.pick(a.index).kind).toBe('first');
    expect(board.pick(partner.index)).toEqual({ kind: 'match', a: a.index, b: partner.index, complete: false });
    expect(board.pick(a.index)).toEqual({ kind: 'ignored' }); // kept card
    expect(board.pick(-1)).toEqual({ kind: 'ignored' });
    expect(board.pick(999)).toEqual({ kind: 'ignored' });
    expect(board.statuses().filter((s) => s === 'matched')).toHaveLength(2);
  });

  it.each([1, 8])('[AC-06] level %i: matching every pair completes the level on the last match', (level) => {
    const cards = buildDeck(content, level, 21);
    const board = new MemoryBoard(cards);
    const done = new Set<string>();
    let last: ReturnType<MemoryBoard['pick']> = { kind: 'ignored' };
    for (const c of cards) {
      if (done.has(c.pairId)) continue;
      done.add(c.pairId);
      board.pick(c.index);
      last = board.pick(partnerOf(cards, c).index);
    }
    expect(last).toMatchObject({ kind: 'match', complete: true });
    expect(board.complete).toBe(true);
    expect(board.matchedPairs).toBe(board.totalPairs);
    expect(board.pick(0)).toEqual({ kind: 'ignored' });
  });
});

describe('memory-game voice names', () => {
  const item = content.related[0].a;
  it('[AC-14] Hebrew first, then French, unless the learning language is English only', () => {
    expect(nameLines(item, 'both').map((l) => l.lang)).toEqual(['he', 'fr']);
    expect(nameLines(item, 'fr').map((l) => l.lang)).toEqual(['he', 'fr']);
    expect(nameLines(item, 'en').map((l) => l.lang)).toEqual(['he']);
    expect(nameLines(item, 'both')[0].text).toBe(item.he);
    expect(nameLines(item, 'both')[1].text).toBe(item.fr);
  });
});

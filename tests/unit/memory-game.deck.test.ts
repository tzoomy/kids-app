// Memory Game deck, shuffle, match logic, board rules, voice names (docs/specs/memory-game.md AC-03 to AC-06, AC-14, AC-17, AC-18).
import { describe, expect, it } from 'vitest';
import { loadMemoryGame } from '@/content/loadContent';
import { MemoryBoard, adjustSelection, buildDeck, isMatch, nameLines, pairsOfKind, randomPairIds, relationLine, seededRandom, shuffled, type MemoryCard } from '@/games/memory/deck';

const content = loadMemoryGame();
const pairs = content.pairs;
const identical = pairs.filter((p) => p.kind === 'identical');
const related = pairs.filter((p) => p.kind === 'related');

function pick(kind: 'identical' | 'related', n: number, seed: number): string[] {
  const pool = kind === 'identical' ? identical : related;
  return randomPairIds(pool, n, seed);
}

function partnerOf(cards: readonly MemoryCard[], card: MemoryCard): MemoryCard {
  const other = cards.find((c) => c.pairId === card.pairId && c.index !== card.index);
  if (!other) throw new Error('no partner');
  return other;
}

describe('memory-game deck', () => {
  it('[AC-03] a selection of N pairs deals 2N cards and every pair id on exactly two cards', () => {
    for (const n of [4, 8, 16]) {
      const ids = randomPairIds(pairs, n, 1234 + n);
      const deck = buildDeck(pairs, ids, 1234 + n);
      expect(deck).toHaveLength(n * 2);
      expect(deck.map((c) => c.index)).toEqual(deck.map((_, i) => i));
      const counts = new Map<string, number>();
      for (const c of deck) counts.set(c.pairId, (counts.get(c.pairId) ?? 0) + 1);
      expect(counts.size).toBe(n);
      expect([...counts.values()].every((k) => k === 2)).toBe(true);
    }
  });

  it('[AC-03] identical pairs show one picture twice, related pairs two different pictures, never a repeat', () => {
    const identIds = pick('identical', 8, 99);
    const identDeck = buildDeck(pairs, identIds, 99);
    for (const id of identIds) {
      const faces = identDeck.filter((c) => c.pairId === id).map((c) => c.item.id);
      expect(faces[0]).toBe(faces[1]);
    }
    const relIds = pick('related', 8, 100);
    const relDeck = buildDeck(pairs, relIds, 100);
    for (const id of relIds) {
      const faces = relDeck.filter((c) => c.pairId === id).map((c) => c.item.id);
      expect(faces[0]).not.toBe(faces[1]);
    }
    expect(new Set(identDeck.map((c) => c.item.id)).size).toBe(identIds.length);
    expect(new Set(relDeck.map((c) => c.item.id)).size).toBe(relIds.length * 2);
  });

  it('[AC-03] a related-only selection uses both partners of each chosen related pair', () => {
    const ids = related.slice(0, 8).map((p) => p.id);
    const deck = buildDeck(pairs, ids, 5);
    expect(new Set(deck.map((c) => c.pairId))).toEqual(new Set(ids));
    for (const r of related.slice(0, 8)) {
      const itemIds = deck.filter((c) => c.pairId === r.id).map((c) => c.item.id).sort();
      expect(itemIds).toEqual([r.faces[0].id, r.faces[1].id].sort());
    }
  });

  it('[AC-04] the same seed gives the same deck, another seed another order', () => {
    const ids = randomPairIds(pairs, 8, 1);
    const a = buildDeck(pairs, ids, 42).map((c) => `${c.pairId}:${c.item.id}`);
    const b = buildDeck(pairs, ids, 42).map((c) => `${c.pairId}:${c.item.id}`);
    const c = buildDeck(pairs, ids, 43).map((c2) => `${c2.pairId}:${c2.item.id}`);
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

  it('[AC-04] adjustSelection fills or trims to the requested count without inventing ids', () => {
    const seed = 11;
    const eight = randomPairIds(pairs, 8, seed);
    expect(adjustSelection(pairs, eight, 4, seed)).toHaveLength(4);
    expect(adjustSelection(pairs, eight, 4, seed).every((id) => eight.includes(id))).toBe(true);
    const grown = adjustSelection(pairs, eight, 16, seed);
    expect(grown).toHaveLength(16);
    expect(new Set(grown).size).toBe(16);
    expect(eight.every((id) => grown.includes(id))).toBe(true);
  });

  it('[AC-17] each mode pool holds only its kind, and Start/Surprise/count changes never pull the other kind', () => {
    for (const mode of ['identical', 'related'] as const) {
      const pool = pairsOfKind(pairs, mode);
      expect(pool.length).toBeGreaterThanOrEqual(16);
      expect(pool.every((p) => p.kind === mode)).toBe(true);
      const ids = new Set(pool.map((p) => p.id));
      for (const seed of [1, 2, 3]) {
        const sixteen = randomPairIds(pool, 16, seed);
        expect(sixteen.every((id) => ids.has(id))).toBe(true);
        // A selection carried over from the other mode is replaced from this mode's pool only.
        const other = randomPairIds(pairsOfKind(pairs, mode === 'identical' ? 'related' : 'identical'), 8, seed);
        const switched = adjustSelection(pool, other, 8, seed);
        expect(switched).toHaveLength(8);
        expect(switched.every((id) => ids.has(id))).toBe(true);
        const grown = adjustSelection(pool, sixteen.slice(0, 4), 16, seed);
        expect(grown).toHaveLength(16);
        expect(grown.every((id) => ids.has(id))).toBe(true);
      }
    }
  });

  it('[AC-05] partners match in identical and related selections; other cards and the same card do not', () => {
    for (const ids of [pick('identical', 4, 11), pick('related', 4, 12)]) {
      const deck = buildDeck(pairs, ids, 11);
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
  const deck = () => buildDeck(pairs, pick('identical', 4, 3), 3);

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
    expect(board.pick(a.index)).toEqual({ kind: 'ignored' });
    board.pick(wrong.index);
    expect(board.pick(other.index)).toEqual({ kind: 'ignored' });
    board.settle();
    expect(board.pick(a.index).kind).toBe('first');
    expect(board.pick(partner.index)).toEqual({ kind: 'match', a: a.index, b: partner.index, complete: false });
    expect(board.pick(a.index)).toEqual({ kind: 'ignored' });
    expect(board.pick(-1)).toEqual({ kind: 'ignored' });
    expect(board.pick(999)).toEqual({ kind: 'ignored' });
    expect(board.statuses().filter((s) => s === 'matched')).toHaveLength(2);
  });

  it('[AC-06] matching every pair completes the round on the last match', () => {
    for (const ids of [pick('identical', 4, 21), pick('related', 16, 22)]) {
      const cards = buildDeck(pairs, ids, 21);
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
    }
  });
});

describe('memory-game voice names', () => {
  const item = related[0].faces[0];
  it('[AC-14] a face-up card names the item in French, then in Hebrew', () => {
    const lines = nameLines(item);
    expect(lines).toEqual([
      { lineId: `memory.${item.id}.fr`, lang: 'fr', text: item.fr },
      { lineId: `memory.${item.id}.he`, lang: 'he', text: item.he },
    ]);
  });

  it('[AC-18] a related pair has a French relation sentence; an identical pair has none', () => {
    for (const pair of related) {
      expect(relationLine(pair)).toEqual({ lineId: `memory.${pair.id}.relation.fr`, lang: 'fr', text: pair.relationFr });
    }
    for (const pair of identical) expect(relationLine(pair)).toBeUndefined();
    expect(relationLine({ ...related[0], relationFr: undefined })).toBeUndefined();
  });
});

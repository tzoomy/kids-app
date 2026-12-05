// Memory Game progress: last pair count and selection (docs/specs/memory-game.md AC-07, AC-08, AC-15, AC-17).
import { describe, expect, it } from 'vitest';
import { emptyMemoryProgress, loadMemoryProgress, memoryKey, resetMemoryProgress, saveMemoryProgress, seedMemoryProgress } from '@/games/memory/progress';
import { resetProfileProgress } from '@/ui/parentProfileEdits';

function memoryStorage(initial: Record<string, string> = {}): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = String(v);
    },
    removeItem: (k) => {
      delete data[k];
    },
  };
}

describe('memory-game progress', () => {
  it('[AC-07] saves and loads the last count and selection under kids-app-memory:<profileId>, independent per profile', () => {
    const s = memoryStorage();
    saveMemoryProgress(s, 'p-a', 8, ['cat', 'dog-bone']);
    expect(loadMemoryProgress(s, 'p-a')).toEqual({ v: 3, mode: 'identical', pairCount: 8, selected: ['cat', 'dog-bone'] });
    expect(loadMemoryProgress(s, 'p-b')).toEqual(emptyMemoryProgress());
    saveMemoryProgress(s, 'p-b', 4, ['lion']);
    expect(loadMemoryProgress(s, 'p-a').selected).toEqual(['cat', 'dog-bone']);
    expect(loadMemoryProgress(s, 'p-b').pairCount).toBe(4);
  });

  it('[AC-07] garbage, a v1 cleared-level save, and a missing key all read as an empty selection', () => {
    const bad = [
      '{',
      'null',
      '"x"',
      '{"v":2,"pairCount":-1,"selected":[]}',
      '{"v":2,"pairCount":5,"selected":[]}',
      '{"v":2,"pairCount":8,"selected":[1]}',
      '{"v":2,"pairCount":8}',
      '{"v":3,"pairCount":8,"selected":["cat"]}',
      '{"v":3,"mode":"other","pairCount":8,"selected":["cat"]}',
      '{"v":4,"mode":"related","pairCount":8,"selected":["cat"]}',
      '{"v":1,"cleared":3}',
      '{"cleared":3}',
      '',
    ];
    for (const raw of bad) {
      const s = memoryStorage({ [memoryKey('p')]: raw });
      expect(loadMemoryProgress(s, 'p'), raw).toEqual(emptyMemoryProgress());
    }
  });

  it('[AC-07] a later save replaces the previous selection; seed writes the same shape', () => {
    const s = memoryStorage();
    saveMemoryProgress(s, 'p', 6, ['a']);
    saveMemoryProgress(s, 'p', 12, ['b', 'c']);
    expect(loadMemoryProgress(s, 'p')).toEqual({ v: 3, mode: 'identical', pairCount: 12, selected: ['b', 'c'] });
    seedMemoryProgress(s, 'q', 4, ['cat']);
    expect(loadMemoryProgress(s, 'q')).toEqual({ v: 3, mode: 'identical', pairCount: 4, selected: ['cat'] });
  });

  it('[AC-07] a storage that throws never breaks the game', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(loadMemoryProgress(broken, 'p')).toEqual(emptyMemoryProgress());
    expect(saveMemoryProgress(broken, 'p', 8, ['cat'])).toEqual({ v: 3, mode: 'identical', pairCount: 8, selected: ['cat'] });
  });
});

describe('memory-game unlock', () => {
  it('[AC-08] an empty save is 4 pairs and no selection (the picker will randomize)', () => {
    expect(emptyMemoryProgress()).toEqual({ v: 3, mode: 'identical', pairCount: 4, selected: [] });
    expect(loadMemoryProgress(memoryStorage(), 'fresh')).toEqual(emptyMemoryProgress());
  });

  it('[AC-08] resetting one profile clears only that profile', () => {
    const s = memoryStorage();
    saveMemoryProgress(s, 'a', 8, ['cat']);
    saveMemoryProgress(s, 'b', 6, ['lion']);
    resetMemoryProgress(s, 'a');
    expect(loadMemoryProgress(s, 'a')).toEqual(emptyMemoryProgress());
    expect(loadMemoryProgress(s, 'b')).toEqual({ v: 3, mode: 'identical', pairCount: 6, selected: ['lion'] });
  });

  it('[AC-15] the parent progress reset also clears the Memory Game progress of that child only', () => {
    const s = memoryStorage();
    saveMemoryProgress(s, 'a', 16, ['cat', 'lion']);
    saveMemoryProgress(s, 'b', 8, ['frog']);
    const adaptive = { clearSkills: () => {}, persist: () => {} };
    resetProfileProgress(adaptive, 'a', s);
    expect(loadMemoryProgress(s, 'a')).toEqual(emptyMemoryProgress());
    expect(loadMemoryProgress(s, 'b')).toEqual({ v: 3, mode: 'identical', pairCount: 8, selected: ['frog'] });
  });
});

describe('memory-game modes progress', () => {
  it('[AC-17] a valid v2 save (no mode) migrates to v3 in the identical mode', () => {
    const s = memoryStorage({ [memoryKey('p')]: '{"v":2,"pairCount":6,"selected":["cat","lion"]}' });
    expect(loadMemoryProgress(s, 'p')).toEqual({ v: 3, mode: 'identical', pairCount: 6, selected: ['cat', 'lion'] });
  });

  it('[AC-17] the related mode is saved, seeded and loaded per profile', () => {
    const s = memoryStorage();
    saveMemoryProgress(s, 'a', 8, ['dog-bone'], 'related');
    expect(loadMemoryProgress(s, 'a')).toEqual({ v: 3, mode: 'related', pairCount: 8, selected: ['dog-bone'] });
    expect(loadMemoryProgress(s, 'b').mode).toBe('identical');
    seedMemoryProgress(s, 'c', 4, ['dog-bone'], 'related');
    expect(loadMemoryProgress(s, 'c').mode).toBe('related');
    seedMemoryProgress(s, 'd', 4, ['cat']);
    expect(loadMemoryProgress(s, 'd').mode).toBe('identical');
    expect(() => seedMemoryProgress(s, 'e', 4, [], 'other' as never)).toThrow();
  });

  it('[AC-17] a first visit and a reset are the identical mode with no selection', () => {
    const s = memoryStorage();
    expect(loadMemoryProgress(s, 'fresh')).toEqual({ v: 3, mode: 'identical', pairCount: 4, selected: [] });
    saveMemoryProgress(s, 'a', 10, ['dog-bone'], 'related');
    resetMemoryProgress(s, 'a');
    expect(loadMemoryProgress(s, 'a')).toEqual({ v: 3, mode: 'identical', pairCount: 4, selected: [] });
  });
});

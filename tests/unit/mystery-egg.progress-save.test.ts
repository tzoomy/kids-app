// Stale-tab merge + visible save errors (Workshop L2 win loop hardening).
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createProgress,
  formatProgressSaveDebug,
  lastProgressSaveResult,
  loadProgress,
  mysteryEggKey,
  repairProgress,
  resetLastProgressSaveResult,
  saveProgress,
} from '../../src/games/mysteryEgg/progress';

function memory() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

afterEach(() => {
  resetLastProgressSaveResult();
  vi.restoreAllMocks();
});

describe('saveProgress: stale-tab merge and visible errors', () => {
  it('(a) a stale in-memory workshopLevel 2 written over a stored 3 keeps 3', () => {
    const storage = memory();
    saveProgress(storage, 'p', repairProgress({ workshopLevel: 3, worlds: { workshop: { completed: [1] } } }));
    resetLastProgressSaveResult();
    saveProgress(storage, 'p', repairProgress({ workshopLevel: 2 }));
    const stored = loadProgress(storage, 'p');
    expect(stored.workshopLevel).toBe(3);
    expect(stored.worlds.workshop.completed).toEqual([1]);
    expect(lastProgressSaveResult('p')).toEqual({ ok: true });
  });

  it('(b) a normal 2-to-3 advance saves 3', () => {
    const storage = memory();
    saveProgress(storage, 'p', repairProgress({ workshopLevel: 2, worlds: { workshop: { completed: [1] } } }));
    saveProgress(storage, 'p', repairProgress({ workshopLevel: 3, worlds: { workshop: { completed: [1] } } }));
    expect(loadProgress(storage, 'p').workshopLevel).toBe(3);
    expect(JSON.parse(storage.data.get(mysteryEggKey('p')) as string).workshopLevel).toBe(3);
    expect(lastProgressSaveResult('p')).toEqual({ ok: true });
  });

  it('(c) blocked setItem records an error, warns, and does not throw', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(() => saveProgress(storage, 'p', createProgress())).not.toThrow();
    const result = lastProgressSaveResult('p');
    expect(result).toEqual({ ok: false, message: 'quota' });
    expect(warn).toHaveBeenCalled();
    expect(String(warn.mock.calls[0]?.[0])).toMatch(/quota|save|progress/i);
  });

  it('a stale write without completed levels or nest pieces keeps the stored ones', () => {
    const storage = memory();
    saveProgress(storage, 'p', repairProgress({ workshopLevel: 2, worlds: { workshop: { completed: [1] } }, pieces: ['feather'] }));
    saveProgress(storage, 'p', repairProgress({ workshopLevel: 2 }));
    const stored = loadProgress(storage, 'p');
    expect(stored.worlds.workshop.completed).toEqual([1]);
    expect(stored.pieces).toEqual(['feather']);
  });

  it('records lastSave per profile so the debug line is not mixed across children', () => {
    const storage = memory();
    saveProgress(storage, 'a', repairProgress({ workshopLevel: 3 }));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const broken = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(() => saveProgress(broken, 'b', createProgress())).not.toThrow();
    expect(lastProgressSaveResult('a')).toEqual({ ok: true });
    expect(lastProgressSaveResult('b')).toEqual({ ok: false, message: 'quota' });
    expect(formatProgressSaveDebug({ workshopLevel: 3 }, lastProgressSaveResult('a'))).toBe('workshopLevel=3 · save=ok');
    expect(formatProgressSaveDebug({}, lastProgressSaveResult('b'))).toBe('workshopLevel=— · save=error: quota');
    expect(lastProgressSaveResult(null)).toBeNull();
    expect(warn).toHaveBeenCalled();
  });
});

describe('formatProgressSaveDebug', () => {
  it('shows workshopLevel and last save ok/error for the parent debug line', () => {
    expect(formatProgressSaveDebug({ workshopLevel: 2 }, null)).toBe('workshopLevel=2 · save=—');
    expect(formatProgressSaveDebug({ workshopLevel: 3 }, { ok: true })).toBe('workshopLevel=3 · save=ok');
    expect(formatProgressSaveDebug({ workshopLevel: 2 }, { ok: false, message: 'quota' })).toBe('workshopLevel=2 · save=error: quota');
    expect(formatProgressSaveDebug({}, { ok: true })).toBe('workshopLevel=— · save=ok');
  });
});

// AudioManager line listeners: the speaker animation starts when a line's clip is requested and ends when it settles, is
// interrupted by another line, or is cut by stopAll(). A queued line starts only when it takes its turn (docs/specs/game-shell.md AC-31).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioManager, lineSettled } from '@/core/audio';
import type { AudioProvider, SpeechRequest } from '@/core/audio/types';

const line = (id: string, extra: Partial<SpeechRequest> = {}): SpeechRequest => ({ lineId: id, lang: 'fr', text: id, ...extra });

/** A provider whose clips end only when the test says so (or when stop() cuts them, like the real ones). */
function manualProvider() {
  const pending: Array<() => void> = [];
  const provider: AudioProvider = {
    id: 'manual',
    isAvailable: () => true,
    play: () => new Promise<boolean>((resolve) => pending.push(() => resolve(true))),
    warmup: () => undefined,
    stop: () => {
      while (pending.length) pending.shift()?.();
    },
  };
  return { provider, endClip: () => pending.shift()?.() };
}

const flush = async (): Promise<void> => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
};

function record(manager: AudioManager): string[] {
  const log: string[] = [];
  manager.addLineListener({ onLineStart: (r) => log.push(`start:${r.lineId}`), onLineEnd: (r) => log.push(`end:${r.lineId}`) });
  return log;
}

describe('AudioManager line listeners', () => {
  it('[AC-31] announces a line start when its clip is requested and its end when the clip settles', async () => {
    const { provider, endClip } = manualProvider();
    const manager = new AudioManager([provider]);
    const log = record(manager);
    const done = manager.play(line('a'));
    expect(log).toEqual(['start:a']);
    endClip();
    await done;
    expect(log).toEqual(['start:a', 'end:a']);
  });

  it('[AC-31] a line that interrupts another ends the first before the second starts (the speaker never sticks)', async () => {
    const { provider } = manualProvider();
    const manager = new AudioManager([provider]);
    const log = record(manager);
    void manager.play(line('a'));
    void manager.play(line('b'));
    await flush();
    expect(log).toEqual(['start:a', 'end:a', 'start:b']);
  });

  it('[AC-31] stopAll() ends the line that is playing, once', async () => {
    const { provider } = manualProvider();
    const manager = new AudioManager([provider]);
    const log = record(manager);
    void manager.play(line('a'));
    manager.stopAll();
    await flush();
    expect(log).toEqual(['start:a', 'end:a']);
  });

  it('[AC-31] a queued line starts only when it takes its turn, and never while it waits', async () => {
    const { provider, endClip } = manualProvider();
    const manager = new AudioManager([provider]);
    const log = record(manager);
    const first = manager.play(line('a'));
    const second = manager.playQueued(line('b'));
    await flush();
    expect(log).toEqual(['start:a']);
    endClip();
    await first;
    await flush();
    expect(log).toEqual(['start:a', 'end:a', 'start:b']);
    endClip();
    await second;
    expect(log).toEqual(['start:a', 'end:a', 'start:b', 'end:b']);
  });

  it('[AC-31] a line no provider can play ends at once; an unsubscribed listener hears nothing', async () => {
    const dead: AudioProvider = { id: 'dead', isAvailable: () => true, play: async () => false, warmup: () => undefined, stop: () => undefined };
    const manager = new AudioManager([dead]);
    const log = record(manager);
    const off = manager.addLineListener({ onLineStart: () => log.push('late'), onLineEnd: () => log.push('late') });
    off();
    await manager.play(line('a'));
    expect(log).toEqual(['start:a', 'end:a']);
  });
});

describe('lineSettled: a recorded clip is awaited to its end, the cap only bounds device TTS', () => {
  afterEach(() => vi.useRealTimers());
  const LINE_MAX_MS = 2200;

  /** `clips` lists the lineIds that have a recorded file; a line without one is "device TTS" (no `has`). */
  function setup(clips: string[]) {
    const m = manualProvider();
    const provider: AudioProvider = { ...m.provider, has: (id) => clips.includes(id) };
    const manager = new AudioManager([provider]);
    const speak = async (req: SpeechRequest, settled: string[]): Promise<void> => {
      await lineSettled(manager, req, manager.play(req), () => new Promise<void>((r) => setTimeout(r, LINE_MAX_MS)));
      settled.push(req.lineId);
    };
    return { manager, endClip: m.endClip, speak };
  }

  it('a 4 s clip is not cut at 2.2 s: the next line starts only after the clip ended', async () => {
    vi.useFakeTimers();
    const { manager, endClip, speak } = setup(['long']);
    const log = record(manager);
    const settled: string[] = [];
    void (async () => {
      await speak(line('long'), settled);
      await speak(line('next'), settled);
    })();
    await vi.advanceTimersByTimeAsync(4000); // past the cap: the clip is still playing
    expect(settled).toEqual([]);
    expect(log).toEqual(['start:long']);
    endClip();
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toEqual(['long']);
    expect(log).toEqual(['start:long', 'end:long', 'start:next']);
  });

  it('a line without a clip (device TTS) still gives up at the cap', async () => {
    vi.useFakeTimers();
    const { speak } = setup([]);
    const settled: string[] = [];
    void speak(line('tts'), settled);
    await vi.advanceTimersByTimeAsync(LINE_MAX_MS - 1);
    expect(settled).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toEqual(['tts']);
  });
});

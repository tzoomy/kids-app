// Workshop L20 voice chain (AC-09): each line is requested on the previous clip's completion, with no fixed delay between them.
// `speak` resolves when the clip ends (MysteryEggVoiceProvider resolves on 'ended' and stops any clip still playing before it starts one).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playChain, VoiceEpoch } from '../../src/games/mysteryEgg/workshop/voice/voiceChain';
import { AssetAvailability } from '../../src/games/mysteryEgg/assets';
import { MysteryEggVoiceProvider, type VoiceAudio } from '../../src/games/mysteryEgg/voiceProvider';

/** Lets every already-resolved promise continuation run, without touching a timer. */
async function microtasks(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

describe('playChain', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function manualSpeak() {
    const requested: string[] = [];
    const resolvers: Array<() => void> = [];
    const speak = (id: string): Promise<boolean> => {
      requested.push(id);
      return new Promise<boolean>((resolve) => resolvers.push(() => resolve(true)));
    };
    return { requested, resolvers, speak };
  }

  it('[AC-09] requests the next line only after the previous one resolves, in the same tick, with no timer', async () => {
    const { requested, resolvers, speak } = manualSpeak();
    const done = playChain(['a', 'b', 'c'], speak, () => true);
    await microtasks();
    expect(requested).toEqual(['a']);
    expect(vi.getTimerCount()).toBe(0);

    resolvers[0]!();
    await microtasks(); // no timer advance: the next request must already be there
    expect(requested).toEqual(['a', 'b']);
    expect(vi.getTimerCount()).toBe(0);

    resolvers[1]!();
    await microtasks();
    expect(requested).toEqual(['a', 'b', 'c']);
    expect(vi.getTimerCount()).toBe(0);

    let finished = false;
    void done.then(() => (finished = true));
    await microtasks();
    expect(finished).toBe(false); // still waiting for the last clip
    resolvers[2]!();
    await microtasks();
    expect(finished).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('[AC-09] a chain that went stale (a new Play, leaving the scene) stops after the clip in flight and requests nothing more', async () => {
    const { requested, resolvers, speak } = manualSpeak();
    let current = true;
    const done = playChain(['a', 'b', 'c'], speak, () => current);
    await microtasks();
    current = false;
    resolvers[0]!(); // the cut clip settles
    await done;
    expect(requested).toEqual(['a']);
  });

  it('[AC-09] a chain that is stale from the start requests nothing; an empty chain resolves', async () => {
    const { requested, speak } = manualSpeak();
    await playChain(['a'], speak, () => false);
    await playChain([], speak, () => true);
    expect(requested).toEqual([]);
  });

  it('[AC-09] a line whose request rejects does not break the chain', async () => {
    const requested: string[] = [];
    const speak = (id: string): Promise<boolean> => {
      requested.push(id);
      return id === 'a' ? Promise.reject(new Error('boom')) : Promise.resolve(true);
    };
    await playChain(['a', 'b'], speak, () => true);
    expect(requested).toEqual(['a', 'b']);
  });
});

describe('VoiceEpoch (the ear cancels the running chain without touching runToken)', () => {
  it('[AC-09] a captured epoch is current until bump(); every older capture is stale after it, a new capture is current', () => {
    const epoch = new VoiceEpoch();
    const first = epoch.capture();
    expect(first()).toBe(true);
    epoch.bump();
    expect(first()).toBe(false);
    const second = epoch.capture();
    expect(second()).toBe(true);
    epoch.bump();
    epoch.bump();
    expect(second()).toBe(false);
    expect(epoch.capture()()).toBe(true);
  });

  it('[AC-09] the ear cuts the clip in flight: when it settles the stale chain requests nothing more, and the ear line is the only new request', async () => {
    const epoch = new VoiceEpoch();
    const requested: string[] = [];
    const resolvers: Array<() => void> = [];
    const speak = (id: string): Promise<boolean> => {
      requested.push(id);
      return new Promise<boolean>((resolve) => resolvers.push(() => resolve(true)));
    };
    const current = epoch.capture();
    const done = playChain(['which', 'one-bell'], speak, () => current());
    await microtasks();
    // The ear: bump first, then speak the ear line (which cuts the clip in flight, so it settles).
    epoch.bump();
    void speak('ear');
    resolvers[0]!();
    await done;
    expect(requested).toEqual(['which', 'ear']);
  });
});

/** A clip that only ends when the test says so, and that records what is playing. */
class ManualAudio implements VoiceAudio {
  static all: ManualAudio[] = [];
  playing = false;
  muted = false;
  private readonly listeners = new Map<string, Array<() => void>>();
  constructor(readonly url: string) {
    ManualAudio.all.push(this);
  }
  addEventListener(type: string, fn: () => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  removeEventListener(type: string, fn: () => void): void {
    this.listeners.set(type, (this.listeners.get(type) ?? []).filter((f) => f !== fn));
  }
  play(): Promise<void> {
    this.playing = true;
    return Promise.resolve();
  }
  pause(): void {
    this.playing = false;
  }
  end(): void {
    this.playing = false;
    this.listeners.get('ended')?.slice().forEach((f) => f());
  }
}

describe('MysteryEggVoiceProvider chain', () => {
  beforeEach(() => {
    ManualAudio.all = [];
  });

  const BASE = '/kids-app/';
  const req = (lineId: string) => ({ lineId, text: lineId, lang: 'fr' as const, rate: 1.2 });
  const make = () => new MysteryEggVoiceProvider(BASE, { createAudio: (u) => new ManualAudio(u), chime: vi.fn(), availability: new AssetAvailability() });

  it('[AC-09] chained through playChain, the second clip is created only after the first one fires ended, and one clip plays at a time', async () => {
    const provider = make();
    const speak = (id: string): Promise<boolean> => provider.play(req(id));
    const done = playChain(['vo-fr-ws-l20-story', 'vo-he-ws-l20-goal'], speak, () => true);
    await microtasks();
    expect(ManualAudio.all.map((a) => a.url)).toEqual([`${BASE}audio/mystery-egg/vo-fr-ws-l20-story.ogg`]);
    expect(ManualAudio.all[0]!.playing).toBe(true);

    ManualAudio.all[0]!.end();
    await microtasks();
    expect(ManualAudio.all.map((a) => a.url)).toEqual([
      `${BASE}audio/mystery-egg/vo-fr-ws-l20-story.ogg`,
      `${BASE}audio/mystery-egg/vo-he-ws-l20-goal.ogg`,
    ]);
    expect(ManualAudio.all.filter((a) => a.playing)).toHaveLength(1);
    expect(ManualAudio.all[1]!.playing).toBe(true);

    ManualAudio.all[1]!.end();
    await done;
    expect(ManualAudio.all.filter((a) => a.playing)).toHaveLength(0);
  });

  it('[AC-09] a new request while a clip is still playing stops that clip first: two clips never play together', async () => {
    const provider = make();
    void provider.play(req('vo-fr-ws-l20-story'));
    await microtasks();
    const first = ManualAudio.all[0]!;
    expect(first.playing).toBe(true);

    void provider.play(req('vo-he-ws-l20-goal'));
    await microtasks();
    expect(first.playing).toBe(false);
    expect(first.muted).toBe(true);
    expect(ManualAudio.all[1]!.playing).toBe(true);
    expect(ManualAudio.all.filter((a) => a.playing)).toHaveLength(1);
  });
});

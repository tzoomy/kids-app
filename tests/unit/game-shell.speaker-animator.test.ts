// SpeakerAnimator: who is speaking is animated from the line's start to its end, the container itself (and so its hit area) is never
// touched, a narrator line (no on-screen speaker) plays without animation, and cancel / scene shutdown restore everything.
import { describe, expect, it } from 'vitest';
import { AudioManager } from '@/core/audio';
import type { AudioProvider, SpeechRequest } from '@/core/audio/types';
import { SpeakerAnimator, type SpeakerTarget } from '../../src/anim/speakerAnimator';

type Child = { x: number; y: number; scaleX: number; scaleY: number };
const child = (): Child => ({ x: 0, y: 0, scaleX: 1, scaleY: 1 });

/** A container stand-in: its own transform and hit area must stay identical for the whole test. */
function fakeContainer(kids: Child[] = [child(), child()]) {
  const hitArea = { x: -24, y: -24, width: 48, height: 48 };
  const self = { x: 120, y: 340, scaleX: 0.55, scaleY: 0.55, angle: 0, width: 160, height: 180, list: kids, scene: {}, input: { hitArea } };
  return { self, kids, hitArea, own: () => JSON.stringify({ x: self.x, y: self.y, sx: self.scaleX, sy: self.scaleY, a: self.angle, w: self.width, h: self.height, hit: hitArea }) };
}

function fakeScene() {
  const handlers = new Map<string, Array<(...a: number[]) => void>>();
  const events = {
    on: (name: string, fn: (...a: number[]) => void) => void (handlers.get(name) ?? handlers.set(name, []).get(name)!).push(fn),
    off: (name: string, fn: (...a: number[]) => void) => handlers.set(name, (handlers.get(name) ?? []).filter((f) => f !== fn)),
    once: (name: string, fn: (...a: number[]) => void) => events.on(name, fn),
  };
  const emit = (name: string, ...args: number[]) => [...(handlers.get(name) ?? [])].forEach((f) => f(...args));
  const tick = (ms: number) => {
    for (let t = 0; t < ms; t += 16) emit('update', t, 16);
  };
  return { scene: { events } as never, emit, tick };
}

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
const line = (id: string): SpeechRequest => ({ lineId: id, lang: 'he', text: id });
const flush = async (): Promise<void> => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
};
const moved = (kids: Child[]): boolean => kids.some((k) => k.y !== 0 || k.scaleX !== 1 || k.scaleY !== 1);

function setup(resolve: (r: SpeechRequest) => { character: string; targets: SpeakerTarget[] } | null) {
  const { scene, emit, tick } = fakeScene();
  const { provider, endClip } = manualProvider();
  const audio = new AudioManager([provider]);
  const animator = new SpeakerAnimator(scene, audio, resolve, { minMs: 0 });
  return { audio, animator, emit, tick, endClip };
}

describe('SpeakerAnimator', () => {
  it('[AC-31] the speaker animates from the line start, stops when the line ends, and ends with its exact original transform', async () => {
    const bip = fakeContainer();
    const { audio, animator, tick, endClip } = setup((r) => (r.lineId === 'bip-line' ? { character: 'bip', targets: [bip.self as unknown as SpeakerTarget] } : null));
    const before = bip.own();
    const done = audio.play(line('bip-line'));
    tick(400);
    expect(moved(bip.kids)).toBe(true);
    expect(animator.speaking()).toEqual({ lineId: 'bip-line', character: 'bip', targets: 1 });
    endClip();
    await done;
    expect(animator.speaking()).toBeNull();
    tick(800);
    expect(bip.kids.map((k) => ({ ...k }))).toEqual([child(), child()]);
    expect(bip.own()).toBe(before);
  });

  it('[AC-31] only the visuals inside the container move: the container transform and its hit area never change', async () => {
    const bip = fakeContainer();
    const { audio, tick } = setup(() => ({ character: 'bip', targets: [bip.self as unknown as SpeakerTarget] }));
    const before = bip.own();
    void audio.play(line('x'));
    for (let i = 0; i < 30; i++) {
      tick(48);
      expect(bip.own()).toBe(before);
    }
  });

  it('[AC-31] a line with no on-screen speaker (narrator) plays without any animation', async () => {
    const { audio, animator, tick } = setup(() => null);
    const done = audio.play(line('narrator-line'));
    tick(300);
    expect(animator.speaking()).toBeNull();
    audio.stopAll();
    await done;
  });

  it('[AC-31] a cancel (stopAll or another line) stops the old speaker and restores it', async () => {
    const a = fakeContainer();
    const b = fakeContainer();
    const { audio, animator, tick } = setup((r) => ({ character: r.lineId, targets: [(r.lineId === 'a' ? a : b).self as unknown as SpeakerTarget] }));
    void audio.play(line('a'));
    tick(300);
    expect(moved(a.kids)).toBe(true);
    void audio.play(line('b'));
    await flush();
    tick(900);
    expect(a.kids.map((k) => ({ ...k }))).toEqual([child(), child()]);
    expect(animator.speaking()?.character).toBe('b');
    audio.stopAll();
    await flush();
    tick(900);
    expect(b.kids.map((k) => ({ ...k }))).toEqual([child(), child()]);
    expect(animator.speaking()).toBeNull();
  });

  it('[AC-31] a chorus line animates every resolved speaker at once', async () => {
    const all = [fakeContainer(), fakeContainer(), fakeContainer()];
    const { audio, animator, tick } = setup(() => ({ character: 'everyone', targets: all.map((c) => c.self as unknown as SpeakerTarget) }));
    void audio.play(line('chorus'));
    tick(300);
    expect(all.every((c) => moved(c.kids))).toBe(true);
    expect(animator.speaking()?.targets).toBe(3);
  });

  it('[AC-31] scene shutdown restores everything at once and stops listening', async () => {
    const bip = fakeContainer();
    const { audio, animator, emit, tick } = setup(() => ({ character: 'bip', targets: [bip.self as unknown as SpeakerTarget] }));
    void audio.play(line('x'));
    tick(300);
    expect(moved(bip.kids)).toBe(true);
    emit('shutdown');
    expect(bip.kids.map((k) => ({ ...k }))).toEqual([child(), child()]);
    expect(animator.speaking()).toBeNull();
    void audio.play(line('y'));
    tick(300);
    expect(moved(bip.kids)).toBe(false);
  });

  it('[AC-31] a resolver that throws never breaks the line', async () => {
    const { audio, tick } = setup(() => {
      throw new Error('boom');
    });
    const done = audio.play(line('x'));
    tick(100);
    audio.stopAll();
    await expect(done).resolves.toBe(true);
  });
});

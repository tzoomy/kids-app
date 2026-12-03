// One small shared helper: while a character's voice line plays, that character gently bobs and pulses (docs/specs/game-shell.md AC-31).
// A scene gives it a resolver (line -> who is speaking); the animator listens to the AudioManager's line start / end and runs a SpeakerMotion
// on the speaker. Only the speaker's CHILD visuals move (its art), never the container itself, so the container's position, scale and
// interactive hit area stay exactly as they were. A line with no on-screen speaker (a narrator) simply plays without animation.
import type Phaser from 'phaser';
import type { LineListener } from '../core/audio/manager';
import type { SpeechRequest } from '../core/audio/types';
import { SpeakerMotion, type MotionVisual, type SpeakerMotionOptions } from './speakerMotion';

/** What can speak: a container of art (Phaser Container shape; the tests use a plain stand-in). */
export interface SpeakerTarget {
  list: unknown[];
  scene?: unknown;
  height?: number;
}

/** Who speaks a line: a label for the read hook, and the on-screen containers that animate (several for a chorus). */
export interface SpeakerResolution {
  character: string;
  targets: readonly SpeakerTarget[];
}

export type SpeakerResolver = (request: SpeechRequest) => SpeakerResolution | null | undefined;

export interface LineSource {
  addLineListener(listener: LineListener): () => void;
}

/** The scene events the animator uses (Phaser's `scene.events`, or a stand-in). */
export interface SceneEventsLike {
  on(event: string, fn: (...args: number[]) => void): unknown;
  off(event: string, fn: (...args: number[]) => void): unknown;
  once(event: string, fn: (...args: number[]) => void): unknown;
}

export interface SpeakerSnapshot {
  lineId: string;
  character: string;
  targets: number;
}

export interface SpeakerAnimatorOptions {
  /** Overrides the minimum motion time (tests). */
  minMs?: number;
}

const isVisual = (o: unknown): o is MotionVisual =>
  typeof o === 'object' && o !== null && typeof (o as MotionVisual).x === 'number' && typeof (o as MotionVisual).y === 'number' && typeof (o as MotionVisual).scaleX === 'number';

/** Bob height and pulse for a container: about 3.5% of its art height (2..6 local px) and a 4% scale pulse. */
export function motionFor(target: SpeakerTarget): SpeakerMotionOptions {
  const h = typeof target.height === 'number' && target.height > 0 ? target.height : 120;
  return { bobPx: Math.min(6, Math.max(2, h * 0.035)), pulse: 0.04, isAlive: (v) => (v as { scene?: unknown }).scene !== undefined || !('scene' in v) };
}

export class SpeakerAnimator {
  private readonly motions = new Map<SpeakerTarget, SpeakerMotion>();
  private current: (SpeakerSnapshot & { request: SpeechRequest }) | null = null;
  private readonly offAudio: () => void;
  private destroyed = false;

  constructor(
    private readonly scene: Phaser.Scene | { events: SceneEventsLike },
    audio: LineSource,
    private readonly resolve: SpeakerResolver,
    private readonly opts: SpeakerAnimatorOptions = {},
  ) {
    this.offAudio = audio.addLineListener({
      onLineStart: (request) => this.safely(() => this.onStart(request)),
      onLineEnd: (request) => this.safely(() => this.onEnd(request)),
    });
    const events = this.events;
    events.on('update', this.onUpdate);
    events.once('shutdown', this.destroy);
    events.once('destroy', this.destroy);
  }

  /**
   * The line an on-screen character is speaking right now (the e2e read hook), or null. A very short line (a missing-file chime) keeps
   * showing until its speaker has moved for the minimum time, so a poll cannot miss it.
   */
  speaking(): SpeakerSnapshot | null {
    if (!this.current) return null;
    if (![...this.motions.values()].some((m) => m.speaking)) return null;
    return { lineId: this.current.lineId, character: this.current.character, targets: this.current.targets };
  }

  /** Restores every speaker at once and stops listening (the scene shuts down). */
  readonly destroy = (): void => {
    if (this.destroyed) return;
    this.destroyed = true;
    this.offAudio();
    const events = this.events;
    events.off('update', this.onUpdate);
    events.off('shutdown', this.destroy);
    events.off('destroy', this.destroy);
    for (const m of this.motions.values()) m.cancel();
    this.motions.clear();
    this.current = null;
  };

  private get events(): SceneEventsLike {
    return (this.scene as { events: SceneEventsLike }).events;
  }

  private readonly onUpdate = (_time: number, delta: number): void => {
    for (const [target, m] of this.motions) {
      m.update(delta);
      if (!m.active) this.motions.delete(target);
    }
  };

  /** A resolver or an animation problem must never break the voice line itself. */
  private safely(fn: () => void): void {
    try {
      fn();
    } catch {
      // cosmetic only
    }
  }

  private onStart(request: SpeechRequest): void {
    if (this.destroyed) return;
    const who = this.resolve(request);
    if (!who || who.targets.length === 0) {
      this.current = null;
      return;
    }
    const wanted = new Set<SpeakerTarget>(who.targets);
    this.current = { request, lineId: request.lineId, character: who.character, targets: wanted.size };
    for (const target of wanted) {
      let m = this.motions.get(target);
      if (!m || !m.active) {
        const visuals = target.list.filter(isVisual);
        m = new SpeakerMotion(visuals, { ...motionFor(target), ...(this.opts.minMs !== undefined ? { minMs: this.opts.minMs } : {}) });
        this.motions.set(target, m);
      }
      m.start();
    }
  }

  private onEnd(request: SpeechRequest): void {
    if (this.destroyed) return;
    if (this.current?.request === request) for (const m of this.motions.values()) m.release();
  }
}

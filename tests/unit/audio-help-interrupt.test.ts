// Shared voice-channel cancel: AudioManager.play() must silence the prior VO (and settle its promise)
// before the next line, which is how every hud-help game cuts an in-game intro/cue without 18 scene edits.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioManager } from '@/core/audio';
import { DeviceTtsProvider } from '@/core/audio/deviceTtsProvider';
import { StaticFileProvider } from '@/core/audio/staticFileProvider';

class FakeAudio {
  static instances: FakeAudio[] = [];
  listeners: Record<string, Array<() => void>> = {};
  paused = false;
  playbackRate = 1;
  duration = NaN;
  muted = false;
  volume = 1;
  constructor(public src = '') {
    FakeAudio.instances.push(this);
  }
  addEventListener(type: string, fn: () => void) {
    (this.listeners[type] ??= []).push(fn);
  }
  removeEventListener(type: string, fn: () => void) {
    this.listeners[type] = (this.listeners[type] ?? []).filter((f) => f !== fn);
  }
  emit(type: string) {
    for (const fn of [...(this.listeners[type] ?? [])]) fn();
  }
  play() {
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
}

const MANIFEST = {
  'shadow.rabbit.sound.en': 'audio/en/shadow-rabbit-sound.mp3',
  'vo-he-game-shadow-match-hint': 'audio/mystery-egg/vo-he-game-shadow-match-hint.ogg',
  'generic.cue.en': 'audio/en/cue.mp3',
  'generic.help.en': 'audio/en/help.mp3',
};

const hintReq = {
  lineId: 'vo-he-game-shadow-match-hint',
  lang: 'he' as const,
  text: 'Find the animal that matches the shadow.',
};
const rabbitReq = { lineId: 'shadow.rabbit.sound.en', lang: 'en' as const, text: 'Rabbit' };
const introReq = { lineId: 'he.shadow.intro', lang: 'he' as const, text: 'Whose shadow is this?' };

describe('AudioManager hud-help interrupt (shared voice channel)', () => {
  let cancel: ReturnType<typeof vi.fn>;
  let pause: ReturnType<typeof vi.fn>;
  let speak: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    FakeAudio.instances = [];
    vi.stubGlobal('Audio', FakeAudio);
    class FakeUtterance {
      text: string;
      lang = '';
      rate = 1;
      pitch = 1;
      voice: unknown = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    cancel = vi.fn();
    pause = vi.fn();
    speak = vi.fn();
    const heVoice = { lang: 'he-IL', name: 'he', default: false, localService: true, voiceURI: 'he' };
    const synth = { cancel, pause, speak, getVoices: () => [heVoice] };
    vi.stubGlobal('speechSynthesis', synth);
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function manager(): AudioManager {
    return new AudioManager([new StaticFileProvider(MANIFEST, '/kids-app/'), new DeviceTtsProvider()]);
  }

  it('a new play() mutes and settles the prior static VO, then plays the next line', async () => {
    const audio = manager();
    const first = audio.play({ lineId: 'generic.cue.en', lang: 'en', text: 'Cue' });
    const second = audio.play({ lineId: 'generic.help.en', lang: 'en', text: 'Help' });
    await expect(first).resolves.toBe(true);
    expect(FakeAudio.instances[0].src).toContain('cue.mp3');
    expect(FakeAudio.instances[0].paused).toBe(true);
    expect(FakeAudio.instances[0].muted).toBe(true);
    expect(FakeAudio.instances[1].src).toContain('help.mp3');
    expect(FakeAudio.instances[1].paused).toBe(false);
    expect(FakeAudio.instances[1].muted).toBe(false);
    FakeAudio.instances[1].emit('ended');
    await expect(second).resolves.toBe(true);
  });

  it('Shadow Match: help while the rabbit cue is playing mutes that cue and then plays the hint', async () => {
    const audio = manager();
    const cue = audio.play(rabbitReq);
    const help = audio.play(hintReq);
    await expect(cue).resolves.toBe(true);
    expect(FakeAudio.instances[0].src).toContain('shadow-rabbit-sound.mp3');
    expect(FakeAudio.instances[0].paused).toBe(true);
    expect(FakeAudio.instances[0].muted).toBe(true);
    expect(FakeAudio.instances[1].src).toContain('vo-he-game-shadow-match-hint.ogg');
    expect(FakeAudio.instances[1].muted).toBe(false);
    FakeAudio.instances[1].emit('ended');
    await expect(help).resolves.toBe(true);
  });

  it('Shadow Match: help while the intro (device TTS) is playing cancels it at once and then plays the hint', async () => {
    const audio = manager();
    const intro = audio.play(introReq);
    // AudioManager.run() is async (it awaits the static provider declining the intro first).
    await vi.waitFor(() => expect(speak).toHaveBeenCalled());
    const help = audio.play(hintReq);
    // Intro must settle from stop(), not from onend or the 8 s safety cap.
    await expect(intro).resolves.toBe(true);
    expect(cancel).toHaveBeenCalled();
    expect(FakeAudio.instances[0].src).toContain('vo-he-game-shadow-match-hint.ogg');
    FakeAudio.instances[0].emit('ended');
    await expect(help).resolves.toBe(true);
  });
});

import type { AudioProvider, SpeechRequest } from './types';

const BCP47: Record<string, string> = { en: 'en-US', fr: 'fr-FR', he: 'he-IL' };

/** Safety cap so a missing onend/onerror on Android Chrome cannot hang listening forever. */
export const TTS_SAFETY_TIMEOUT_MS = 8000;

/** Device Web Speech API TTS. Fragile on some Android tablets, used as the fallback. */
export class DeviceTtsProvider implements AudioProvider {
  readonly id = 'device-tts';
  private voices: SpeechSynthesisVoice[] = [];
  private settleCurrent: ((played: boolean) => void) | null = null;
  private safetyTimer: number | undefined;

  isAvailable(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  warmup(): void {
    if (!this.isAvailable()) return;
    this.loadVoices();
    window.speechSynthesis.onvoiceschanged = () => this.loadVoices();
  }

  stop(): void {
    if (this.isAvailable()) {
      const synth = window.speechSynthesis;
      try {
        synth.pause();
      } catch {
        // Some engines throw if nothing is speaking.
      }
      try {
        synth.cancel();
      } catch {
        // ignore
      }
    }
    if (this.safetyTimer !== undefined) {
      window.clearTimeout(this.safetyTimer);
      this.safetyTimer = undefined;
    }
    const settle = this.settleCurrent;
    this.settleCurrent = null;
    // An interrupted line counts as handled and must settle at once: cancel() often never fires onend/onerror,
    // and a caller awaiting the intro (Shadow Match speakPrompt, and the same pattern in other home games)
    // must not hang until the 8 s safety cap.
    settle?.(true);
  }

  private hasVoiceFor(lang: string): boolean {
    if (!this.voices.length) this.loadVoices();
    return this.voices.some((v) => v.lang.toLowerCase().startsWith(lang) || (lang === 'he' && v.lang.toLowerCase().startsWith('iw')));
  }

  private loadVoices(): void {
    this.voices = window.speechSynthesis.getVoices();
  }

  play(request: SpeechRequest): Promise<boolean> {
    if (!this.isAvailable() || typeof SpeechSynthesisUtterance === 'undefined') {
      return Promise.resolve(false);
    }
    if (request.lang === 'he' && !this.hasVoiceFor('he')) {
      // Silence is better than Hebrew read by an English voice.
      return Promise.resolve(false);
    }
    // A new line interrupts the previous one (and settles it).
    this.stop();

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean): void => {
        if (settled) return;
        settled = true;
        if (this.safetyTimer !== undefined) {
          window.clearTimeout(this.safetyTimer);
          this.safetyTimer = undefined;
        }
        if (this.settleCurrent === finish) this.settleCurrent = null;
        resolve(ok);
      };

      this.settleCurrent = finish;
      this.safetyTimer = window.setTimeout(() => {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
        finish(false);
      }, TTS_SAFETY_TIMEOUT_MS);

      const lang = BCP47[request.lang] ?? request.lang;
      const utterance = new SpeechSynthesisUtterance(request.text);
      utterance.lang = lang;
      utterance.rate = request.rate ?? 0.9;
      utterance.pitch = 1.1;

      const voice =
        this.voices.find((v) => v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase()) ??
        this.voices.find((v) => v.lang.toLowerCase().startsWith(request.lang));
      if (voice) utterance.voice = voice;

      utterance.onend = () => finish(true);
      utterance.onerror = () => finish(false);
      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        finish(false);
      }
    });
  }
}

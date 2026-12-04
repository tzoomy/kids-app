// The white speech-bubble cue is gone (Maor 2026-12-03): a voice line is shown by its speaker moving (SpeakerAnimator), never by a bubble.
// Phaser scenes cannot be built under jsdom, so this guards the source: the bubble drawing and its timing are removed and nothing calls them.
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(__dirname, '../../src');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? sources(full) : /\.(ts|css)$/.test(name) ? [full] : [];
  });
}

describe('no speech bubble', () => {
  it('[AC-31] the speech-bubble cue and its slide timing no longer exist', () => {
    expect(existsSync(path.join(SRC, 'games/mysteryEgg/cueTiming.ts'))).toBe(false);
    const offenders = sources(SRC).filter((f) => /\b(speechCue|dismissCue|speechCueFor|holdCueWhilePlaying)\b/.test(readFileSync(f, 'utf8')));
    expect(offenders.map((f) => path.relative(SRC, f))).toEqual([]);
  });

  it('[AC-31] the Mystery Egg scenes resolve a speaker per line instead (the shared SpeakerAnimator)', () => {
    for (const f of ['games/mysteryEgg/workshop/WorkshopScene.ts', 'games/mysteryEgg/MysteryEggBuildScene.ts', 'games/mysteryEgg/workshop/WorkshopL20Scene.ts', 'games/mysteryEgg/workshop/WorkshopPackScene.ts']) {
      expect(readFileSync(path.join(SRC, f), 'utf8'), f).toMatch(/speakerTargets|SpeakerAnimator/);
    }
  });
});

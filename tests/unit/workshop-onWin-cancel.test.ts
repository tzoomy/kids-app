// #145 review nit: onWin must cancel in-flight voice (a Bip goal hint) before the finale so it cannot overlap the bell / town-wake.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SCENES = [
  'src/games/mysteryEgg/workshop/WorkshopScene.ts',
  'src/games/mysteryEgg/MysteryEggBuildScene.ts',
] as const;

describe('Workshop onWin cancels in-flight voice', () => {
  for (const file of SCENES) {
    it(`${file.split('/').pop()} calls voice.cancel() at the start of onWin, before playFinale`, () => {
      const src = readFileSync(resolve(file), 'utf8');
      const start = src.search(/protected onWin\(\): void \{/);
      expect(start, `missing onWin in ${file}`).toBeGreaterThanOrEqual(0);
      const body = src.slice(start, start + 1200);
      const cancelAt = Math.max(body.indexOf('this.voice.cancel()'), body.indexOf('this.cancelVoice()'));
      const finaleAt = body.indexOf('playFinale');
      expect(cancelAt, `${file} onWin must call this.cancelVoice() / this.voice.cancel()`).toBeGreaterThanOrEqual(0);
      expect(finaleAt, `${file} onWin must still start the finale`).toBeGreaterThan(cancelAt);
    });
  }
});

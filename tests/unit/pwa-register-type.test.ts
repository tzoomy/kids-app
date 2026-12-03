import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('PWA register type', () => {
  it('uses autoUpdate so a new build activates without a refresh prompt', () => {
    const src = readFileSync('vite.config.ts', 'utf8');
    expect(src).toMatch(/registerType:\s*'autoUpdate'/);
    expect(src).not.toMatch(/registerType:\s*'prompt'/);
  });
});

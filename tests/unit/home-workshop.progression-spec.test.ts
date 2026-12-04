import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SPEC = readFileSync('tests/e2e/home-workshop.progression.spec.ts', 'utf8');
/** The code lines of the spec: no comments, no test titles. */
const CODE = SPEC.split('\n')
  .filter((l) => !l.trim().startsWith('//'))
  .join('\n')
  .replace(/test\('[^']*'/g, "test('title'");

describe('home-workshop progression e2e is derived from the level configs', () => {
  it('[AC-13] [AC-15] the spec takes the expected next level and its scene from the level configs (src/content/workshop-levels, what the registry reads), with no hardcoded level number', () => {
    // The e2e runner cannot evaluate Vite's import.meta.glob (the registry), so the spec reads the same config files from disk.
    expect(CODE).toMatch(/src\/content\/workshop-levels/);
    expect(CODE, 'a literal level number in an assertion, a scene key or the preview URL').not.toMatch(/toBe\(2\)|toContain\(2\)|WorkshopL2Scene|level=2\b/);
  });
});

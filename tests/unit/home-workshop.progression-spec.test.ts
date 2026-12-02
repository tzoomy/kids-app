import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SPEC = readFileSync('tests/e2e/home-workshop.progression.spec.ts', 'utf8');
/** The code lines of the spec: no comments, no test titles. */
const CODE = SPEC.split('\n')
  .filter((l) => !l.trim().startsWith('//'))
  .join('\n')
  .replace(/test\('[^']*'/g, "test('title'");

describe('home-workshop progression e2e is derived from the available-levels registry', () => {
  it('[AC-13] [AC-15] the spec takes the expected next level and its scene from workshopLevelScenes, with no hardcoded level number', () => {
    expect(CODE).toMatch(/workshopLevelScenes|availableWorkshopLevels|nextAvailableLevel/);
    expect(CODE, 'a literal level number in an assertion, a scene key or the preview URL').not.toMatch(/toBe\(20\)|toContain\(20\)|WorkshopL20Scene|level=20/);
  });
});

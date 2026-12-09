// N2 (#251 QA review, lead decision): a re-lifted, already-turned part that goes back to the tray KEEPS its child angle, so the next
// placement arrives at it. Bip's placement still uses the designed (arrival) angle. Source-level check of the base scene (Phaser scene,
// no unit harness), plus the pure angleWhenPlaced rule.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { angleWhenPlaced } from '../../src/games/mysteryEgg/workshop/freePlacement/rotation';

const source = readFileSync('src/games/mysteryEgg/workshop/WorkshopScene.ts', 'utf8');
function body(name: string): string {
  const m = new RegExp(`\\n\\s*(?:(?:private|protected|public)\\s+)?${name}\\([^)]*\\)(?::\\s*[\\w<>|\\[\\] .]+)?\\s*\\{`).exec(source);
  if (!m) return '';
  const open = source.indexOf('{', m.index);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(open, i + 1);
  }
  return '';
}

describe('tray return keeps the child angle (N2)', () => {
  it('(workshop-engine AC-31) returnToTray keeps partAngle and draws the tray part at it; bipPlace still clears it (designed angle)', () => {
    const tray = body('returnToTray');
    expect(tray).not.toBe('');
    expect(tray).not.toMatch(/partAngle\.delete/);
    expect(tray).toMatch(/angle: this\.partAngle\.get\(def\.id\) \?\? 0/);
    expect(body('bipPlace')).toMatch(/this\.partAngle\.delete\(part\.def\.id\)/);
  });

  it('(workshop-engine AC-31) the next placement uses the carried angle, else the arrival angle', () => {
    expect(angleWhenPlaced(330, [0, 30, 330])).toBe(330);
    expect(angleWhenPlaced(undefined, [0, 30, 330])).toBe(0);
  });
});

// Grok's nit (docs/specs/workshop-l2-l4.md AC-06): Bip's placement released the part (which drops its free pose) and then placed it at the
// socket centre WITHOUT writing the pose back, so in free mode the Placement entry lost its `at`. The pure helper `notePlacedPose` writes
// it in free mode only; the base scene's bipPlace calls it before place() (place() rebuilds the Placement through syncPlacement).
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { LevelDef } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import { notePlacedPose } from '../../src/games/mysteryEgg/workshop/engine/placement/free';
import { configFromPlacements, placedPartsOf } from '../../src/games/mysteryEgg/workshop/engine/placement/sockets';
import { FREE_L1_L3 } from './helpers/freeLevels';

const PATH = 'src/games/mysteryEgg/workshop/WorkshopScene.ts';
const source = existsSync(PATH) ? readFileSync(PATH, 'utf8') : '';

function blockAt(text: string, from: number): string {
  const open = text.indexOf('{', from);
  if (from < 0 || open < 0) return '';
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return text.slice(open, i + 1);
  }
  return '';
}
function methodBody(text: string, name: string): string {
  const m = new RegExp(`\\n\\s*(?:(?:private|protected|public)\\s+)?${name}\\([^)]*\\)(?::\\s*[\\w<>|. ]+)?\\s*\\{`).exec(text);
  return m ? blockAt(text, m.index) : '';
}

describe('Bip places a part in free mode (Grok nit)', () => {
  const freeDef: LevelDef = FREE_L1_L3[1]; // the frozen free L1 (the live L1 is a sockets level since PR #237)

  it('[AC-06] notePlacedPose writes the placed pose in free mode and leaves sockets mode alone', () => {
    const freeAt = new Map<string, { x: number; y: number }>();
    notePlacedPose('free', freeAt, 'ramp-slot', { x: 440, y: 430 });
    expect(freeAt.get('ramp-slot')).toEqual({ x: 440, y: 430 });
    const sockets = new Map<string, { x: number; y: number }>();
    notePlacedPose('sockets', sockets, 'R1', { x: 200, y: 440 });
    expect(sockets.size).toBe(0);
  });

  it('[AC-06] after Bip\'s placement the Placement entry carries the pose (and the angle the scene supplies)', () => {
    const freeAt = new Map<string, { x: number; y: number }>();
    // What bipPlace does: the release dropped any old pose, then the pose of the socket Bip chose is noted before the part is placed.
    freeAt.delete('S1');
    notePlacedPose(freeDef.placement.mode, freeAt, 'S1', { x: 440, y: 430 });
    const placed = placedPartsOf(freeDef, [{ kind: 'ramp', socketId: 'S1', flipped: false }], freeAt, () => 0);
    expect(configFromPlacements(placed)).toEqual({ S1: { part: 'ramp', variant: 'down-right', at: { x: 440, y: 430 }, angle: 0 } });
  });

  it('[AC-06] the base scene\'s bipPlace notes the pose after the release and before place()', () => {
    const bip = methodBody(source, 'bipPlace');
    expect(bip).not.toBe('');
    const release = bip.indexOf('this.release(part)');
    const note = bip.search(/notePlacedPose\(this\.def\.placement\.mode, this\.freeAt, socket\.id, \{ x, y \}\)/);
    const place = bip.indexOf('this.place(part, socket.id');
    expect(release).toBeGreaterThanOrEqual(0);
    expect(note).toBeGreaterThan(release);
    expect(place).toBeGreaterThan(note);
  });

  it('bipPlace evicts any other occupant of the target socket (its own or the typed socket a free-socket part counts as, AC-31) back to the tray before place()', () => {
    const bip = methodBody(source, 'bipPlace');
    expect(bip).toMatch(/other !== part && other\.socketId !== null && \(freeTarget\.get\(other\.socketId\) \?\? other\.socketId\) === socket\.id/);
    expect(bip).toMatch(/this\.release\(other\)/);
    expect(bip).toMatch(/this\.returnToTray\(other,/);
    const evict = bip.search(/other !== part && other\.socketId !== null && \(freeTarget\.get\(other\.socketId\) \?\? other\.socketId\) === socket\.id/);
    const evictRelease = bip.indexOf('this.release(other)');
    const evictReturn = bip.indexOf('this.returnToTray(other');
    const place = bip.indexOf('this.place(part, socket.id');
    expect(evictRelease).toBeGreaterThan(evict);
    expect(evictReturn).toBeGreaterThan(evictRelease);
    expect(place).toBeGreaterThan(evictReturn);
  });

  it('(workshop-engine AC-31) bipPlace snapshots the free-socket mapping before it releases anything, so a release cannot re-map another free-socket part onto the target', () => {
    const bip = methodBody(source, 'bipPlace');
    const snap = bip.indexOf('const freeTarget = this.freeTarget;');
    const release = bip.indexOf('this.release(part)');
    expect(snap).toBeGreaterThanOrEqual(0);
    expect(release).toBeGreaterThan(snap);
  });
});

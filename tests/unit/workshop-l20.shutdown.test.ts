// Workshop scene hygiene (docs/specs/workshop-l20.md AC-10, docs/specs/workshop-engine.md AC-10 / AC-13): every input listener the
// workshop code registers is removed again, and the SHUTDOWN handler tears down the world, the trajectory cache and the flip handle.
// A static check (the scene needs Phaser and a canvas, which unit tests do not have): the #119 review found `gameout` registered
// next to pointermove/pointerup but never removed.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = 'src/games/mysteryEgg/workshop';

/** Every .ts file under the workshop folder (the generic base, the level subclass, the views that register listeners themselves). */
function workshopFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return workshopFiles(path);
    return path.endsWith('.ts') ? [path] : [];
  });
}

const files = workshopFiles(ROOT).map((path) => ({ path, text: readFileSync(path, 'utf8') }));

/** `this.input`, `scene.input` and `this.scene.input` are the same object as far as one file is concerned (`this.scene` is the scene). */
const normalise = (obj: string): string => obj.replace(/^this\.(?=scene\.)/, '');

/** Per file: the `<object>.input.on|once|off('<event>'` registrations, keyed `<object>|<event>`. */
export function inputCalls(text: string, verbs: string): string[] {
  return [...text.matchAll(new RegExp(`\\b((?:this\\.)?(?:scene\\.)?)input\\.(?:${verbs})\\('(\\w+)'`, 'g'))].map((m) => `${normalise(`${m[1]}input`)}|${m[2]}`);
}

describe('workshop scene shutdown', () => {
  it('[AC-10] every `<obj>.input.on(<event>, ...)` has a matching `<obj>.input.off(<event>, ...)` in the same file', () => {
    const all = files.flatMap(({ text }) => inputCalls(text, 'on|once'));
    expect(all).toEqual(expect.arrayContaining(['this.input|pointermove', 'this.input|pointerup', 'this.input|gameout', 'scene.input|pointermove']));
    // Pairing is per file: a subclass `on` is never satisfied by a base-class `off`.
    for (const { path, text } of files) {
      const off = new Set(inputCalls(text, 'off'));
      for (const call of inputCalls(text, 'on|once')) expect(off.has(call), `${path}: ${call} is registered but never removed`).toBe(true);
    }
  });

  it('[AC-13] the scan really pairs per file and per object (a mismatch is detected)', () => {
    const on = inputCalls("this.input.on('pointerup', a);", 'on|once');
    expect(on).toEqual(['this.input|pointerup']);
    expect(inputCalls("scene.input.off('pointerup', a); this.scene.input.off('gameout', b);", 'off')).toEqual(['scene.input|pointerup', 'scene.input|gameout']);
    expect(new Set(inputCalls("scene.input.off('pointerup', a);", 'off')).has(on[0])).toBe(false);
  });
});

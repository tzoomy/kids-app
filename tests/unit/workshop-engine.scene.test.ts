// Workshop engine P1: the generic WorkshopScene's lifecycle hygiene (docs/specs/workshop-engine.md AC-10, the scene half).
// A static check of the SOURCE, like workshop-l20.shutdown.test.ts: the scene needs Phaser and a canvas, which unit tests do not have.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const PATH = 'src/games/mysteryEgg/workshop/WorkshopScene.ts';
const source = existsSync(PATH) ? readFileSync(PATH, 'utf8') : '';

/** The text of the `{ ... }` block that opens at the first `{` at or after `from` (brace matching; the scene has no braces in strings that matter here). */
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

/** The body of a class method declared as `<modifiers> name(...)<: type> {`. */
function methodBody(text: string, name: string): string {
  const m = new RegExp(`\\n\\s*(?:(?:private|protected|public)\\s+)?${name}\\([^)]*\\)(?::\\s*[\\w<>| ]+)?\\s*\\{`).exec(text);
  return m ? blockAt(text, m.index) : '';
}

const count = (text: string, needle: string): number => text.split(needle).length - 1;

describe('workshop engine scene', () => {
  it('[AC-10] WorkshopScene cancels the voice player on SHUTDOWN, builds the WorkshopWorld in the Play handler and removes every input listener', () => {
    expect(source, `${PATH} exists`).not.toBe('');

    // SHUTDOWN: the handler ends the keyed voice chain through the player's cancel().
    const shutdown = blockAt(source, source.indexOf('this.events.once(Phaser.Scenes.Events.SHUTDOWN'));
    expect(shutdown).toMatch(/\bvoice\.cancel\(\)/);

    // A fresh world per Play: `new WorkshopWorld(` only in the Play handler, never in create().
    const play = methodBody(source, 'onPlay');
    const create = methodBody(source, 'create');
    expect(play).not.toBe('');
    expect(create).not.toBe('');
    expect(count(source, 'new WorkshopWorld(')).toBe(1);
    expect(count(play, 'new WorkshopWorld(')).toBe(1);
    expect(count(create, 'new WorkshopWorld(')).toBe(0);

    // Every input listener is removed: the SHUTDOWN block has one `this.input.off(<event>` per `this.input.on(<event>` / `once(<event>` in the file.
    const events = (text: string, re: RegExp): string[] => [...text.matchAll(re)].map((m) => m[1]).sort();
    const on = events(source, /this\.input\.(?:on|once)\('(\w+)'/g);
    const off = events(shutdown, /this\.input\.off\('(\w+)'/g);
    expect(on).toEqual(expect.arrayContaining(['gameout', 'pointermove', 'pointerup']));
    expect(off).toEqual(on);
  });
});

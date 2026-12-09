import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// JSON.parse silently keeps the last of two equal keys, so a merge that keeps both sides can hide a duplicate
// (here: gamePicker.sortingBeds and gamePicker.whoIsHiding after merging main into the station trail branch).

/** Dotted paths of object keys that appear twice in the same object of a JSON text. */
function duplicateKeys(text: string): string[] {
  const dups: string[] = [];
  const stack: { keys: Set<string> | null; name: string }[] = [];
  let pendingKey = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      while (text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      const str = text.slice(i + 1, j);
      let k = j + 1;
      while (/\s/.test(text[k] ?? '')) k++;
      const top = stack[stack.length - 1];
      if (text[k] === ':' && top?.keys) {
        if (top.keys.has(str)) dups.push(`${[...stack.map((s) => s.name).filter(Boolean), str].join('.')}`);
        top.keys.add(str);
        pendingKey = str;
      }
      i = j;
    } else if (c === '{') stack.push({ keys: new Set(), name: pendingKey });
    else if (c === '[') stack.push({ keys: null, name: pendingKey });
    else if (c === '}' || c === ']') stack.pop();
  }
  return dups;
}

describe('he.json', () => {
  it('the duplicate-key detector finds a repeated key in the same object only', () => {
    expect(duplicateKeys('{"a":{"x":1,"x":2},"b":{"x":3},"c":[{"y":1},{"y":2}]}')).toEqual(['a.x']);
    expect(duplicateKeys('{"a":"x","b":"x"}')).toEqual([]);
  });

  it('has no duplicate keys (gamePicker.sortingBeds and gamePicker.whoIsHiding exist once)', () => {
    const text = fs.readFileSync(path.join('src', 'content', 'i18n', 'he.json'), 'utf8');
    expect(duplicateKeys(text)).toEqual([]);
  });

  it('has the generic parent profile page strings (per-profile language label, reset progress) and no per-game level strings', () => {
    const he = JSON.parse(fs.readFileSync(path.join('src', 'content', 'i18n', 'he.json'), 'utf8')) as { parent: Record<string, string> };
    for (const key of [
      'profileLanguageLabel',
      'startFrenchHigherLabel',
      'difficultyLabel',
      'difficultyRegular',
      'difficultyChallenging',
      'startFrenchHigherHint',
      'difficultyHint',
      'resetProgress',
      'resetProgressHint',
      'resetProgressConfirm',
      'resetProgressYes',
      'profileBack',
    ]) {
      expect(he.parent[key], key).toBeTruthy();
    }
    expect(he.parent.resetProgress).toBe('איפוס התקדמות');
    for (const key of ['resetProgressHint', 'resetProgressConfirm']) expect(he.parent[key], key).toContain('{name}');
    for (const key of ['levelsTitle', 'levelsHint', 'levelNotStarted', 'levelDown', 'levelUp', 'levelReset']) {
      expect(he.parent, key).not.toHaveProperty(key);
    }
    expect(he.parent).not.toHaveProperty('languagesLabel');
  });

  it('names the app after the island in he.json, the page title and the web manifest, not after the restaurant game', () => {
    const he = JSON.parse(fs.readFileSync(path.join('src', 'content', 'i18n', 'he.json'), 'utf8')) as {
      appTitle: string;
      worldMap: { title: string };
      gamePicker: { animalRestaurant: string };
    };
    const html = fs.readFileSync(path.join('web', 'index.html'), 'utf8');
    const manifest = JSON.parse(fs.readFileSync(path.join('public', 'manifest.json'), 'utf8')) as { name: string; short_name: string };
    const appName = 'האי הקטן שלנו';
    expect(he.worldMap.title).toBe(appName);
    expect({
      appTitle: he.appTitle,
      pageTitle: /<title>(.*?)<\/title>/.exec(html)?.[1],
      name: manifest.name,
      shortName: manifest.short_name,
    }).toEqual({ appTitle: appName, pageTitle: appName, name: appName, shortName: 'האי שלנו' });
    // The restaurant game keeps its own name.
    expect(he.gamePicker.animalRestaurant).toBe('מסעדת החיות');
  });
});

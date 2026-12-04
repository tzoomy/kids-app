// Derived e2e mappings, so picker consumers, helper importers and shared src/art
// reachability cannot drift from a hand-written list.
//
// A spec is a picker consumer if its own source (or a helper it imports other than
// journey.ts) uses enterWorldByTap, tapWorldBuilding, enterPicnic, a game-picker-*
// test id, or the shell-game-picker DOM. Importing journey.ts alone is not enough:
// almost every spec imports it for unrelated helpers.
//
// A spec also reaches a src module when it (or a non-journey helper it imports)
// uses a data-testid or a distinctive i18n string that only that module defines.
// Shared test ids such as hud-back are ignored, so colouring/sticker chrome does
// not pull in every game that uses the shared HUD. renderParentGate exposes
// data-testid="parent-gate-screen", which (along with the gate title) connects those
// specs to parent.ts.
//
// Shared src modules and public/art files are resolved through TypeScript imports
// and art-manifest keys, then mapped to WORLD_PATHS via the src/games/<folder>
// that reaches them. The selector only *widens* an existing world/helper rule
// with these specs; an unmapped shared file still selects the full suite.

import fs from 'node:fs';
import path from 'node:path';

export const PICKER_HINTS =
  /\benterWorldByTap\b|\btapWorldBuilding\b|\benterPicnic\b|game-picker-|\.shell-game-picker\b/;

const IMPORT_RE = /(?:from|import)\s*['"]([^'"]+)['"]/g;
const MANIFEST_RE = /key:\s*['"]([^'"]+)['"]\s*,\s*url:\s*['"]([^'"]+)['"]/g;

function read(root, rel) {
  try {
    return fs.readFileSync(path.join(root, rel), 'utf8');
  } catch {
    return '';
  }
}

function walkFiles(root, rel, match) {
  const out = [];
  const dir = path.join(root, rel);
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const child = `${rel}/${entry.name}`;
    if (entry.isDirectory()) out.push(...walkFiles(root, child, match));
    else if (match(child, entry.name)) out.push(child);
  }
  return out;
}

function resolveExisting(root, base) {
  const noJs = base.replace(/\.js$/, '');
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.json`,
    `${base}/index.ts`,
    `${noJs}.ts`,
    `${noJs}.tsx`,
  ];
  for (const cand of candidates) {
    const abs = path.join(root, cand);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) return cand.replace(/\\/g, '/');
  }
  return null;
}

function resolveImport(root, fromFile, spec) {
  if (spec.startsWith('@/')) return resolveExisting(root, `src/${spec.slice(2)}`);
  if (spec.startsWith('.')) {
    const dir = path.posix.dirname(fromFile);
    return resolveExisting(root, path.posix.normalize(`${dir}/${spec}`));
  }
  return null;
}

function helperImport(fromFile, spec) {
  if (!spec.startsWith('.')) return null;
  const dir = path.posix.dirname(fromFile);
  let resolved = path.posix.normalize(`${dir}/${spec}`).replace(/^\.\//, '');
  if (!resolved.endsWith('.ts')) resolved += '.ts';
  if (resolved.startsWith('tests/e2e/helpers/')) return resolved;
  return null;
}

function collectImports(text) {
  const out = [];
  const re = new RegExp(IMPORT_RE.source, 'g');
  for (const m of text.matchAll(re)) out.push(m[1]);
  return out;
}

function extractTestIds(text) {
  const ids = new Set();
  for (const m of text.matchAll(/dataset\.testid\s*=\s*'([^']+)'/g)) ids.add(m[1]);
  for (const m of text.matchAll(/dataset\.testid\s*=\s*"([^"]+)"/g)) ids.add(m[1]);
  for (const m of text.matchAll(/dataset\.testid\s*=\s*`([^`$]*)/g)) {
    if (m[1]) ids.add(m[1]);
  }
  for (const m of text.matchAll(/data-testid=["']([^"']+)["']/g)) ids.add(m[1]);
  return ids;
}

function lookupPath(obj, parts) {
  let cur = obj;
  for (const part of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[part];
  }
  return cur;
}

/** Distinctive visible copy: skip short/generic labels such as Cancel / Save.
 * Prefixes must be at least 7 characters so a short lead-in like the gate's
 * "כמה זה" (also in number-bridge copy) is not treated as unique to parent.ts.
 */
function distinctiveNeedles(value) {
  if (typeof value !== 'string') return [];
  const needles = [];
  const before = value.split('{')[0].trim();
  const stripped = value.replace(/\{[^}]+\}/g, '').replace(/\s+/g, ' ').trim();
  if (value.includes('{') && before.length >= 7) needles.push(before);
  if (stripped.length >= 8) needles.push(stripped);
  return needles;
}

function extractI18nNeedles(text, he) {
  const aliases = new Map();
  for (const m of text.matchAll(/import\s+(\w+)\s+from\s+['"][^'"]*i18n\/he\.json['"]/g)) {
    aliases.set(m[1], []);
  }
  for (const m of text.matchAll(/\b(?:const|let|var)\s+(\w+)\s*=\s*(\w+)((?:\.\w+)+)/g)) {
    const prefix = aliases.get(m[2]);
    if (!prefix) continue;
    aliases.set(m[1], [...prefix, ...m[3].slice(1).split('.')]);
  }
  const needles = new Set();
  for (const [alias, prefix] of aliases) {
    const re = new RegExp(`\\b${alias}((?:\\.\\w+)+)`, 'g');
    for (const m of text.matchAll(re)) {
      const val = lookupPath(he, [...prefix, ...m[1].slice(1).split('.')]);
      for (const needle of distinctiveNeedles(val)) needles.add(needle);
    }
  }
  return needles;
}

function ownersOfNeedles(entries) {
  const owners = new Map();
  for (const [file, needles] of entries) {
    for (const needle of needles) {
      if (!owners.has(needle)) owners.set(needle, []);
      owners.get(needle).push(file);
    }
  }
  const unique = new Map();
  for (const [needle, files] of owners) {
    if (new Set(files).size !== 1) continue;
    const file = files[0];
    if (!unique.has(file)) unique.set(file, []);
    unique.get(file).push(needle);
  }
  return unique;
}

/**
 * @param {string} root
 * @param {string[]} allSpecs
 * @param {{ id: string, game?: string, specPrefix?: string | string[], extraSpecs?: string[] }[]} worldPaths
 * @param {(prefixes: string | string[], extra?: string[]) => string[]} specsForPrefixes
 */
export function buildDerivedMaps(root, allSpecs, worldPaths, specsForPrefixes) {
  const specText = new Map(allSpecs.map((s) => [s, read(root, s)]));
  const helperFiles = walkFiles(root, 'tests/e2e/helpers', (_p, name) => name.endsWith('.ts'));
  const helperText = new Map(helperFiles.map((h) => [h, read(root, h)]));

  const pickerHelpers = new Set(
    helperFiles.filter((h) => h !== 'tests/e2e/helpers/journey.ts' && PICKER_HINTS.test(helperText.get(h) ?? '')),
  );

  const pickerSpecs = [];
  const helperConsumers = new Map();
  for (const spec of allSpecs) {
    const text = specText.get(spec) ?? '';
    const importedHelpers = collectImports(text)
      .map((s) => helperImport(spec, s))
      .filter(Boolean);
    if (PICKER_HINTS.test(text) || importedHelpers.some((h) => pickerHelpers.has(h))) {
      pickerSpecs.push(spec);
    }
    for (const h of importedHelpers) {
      if (!helperConsumers.has(h)) helperConsumers.set(h, []);
      helperConsumers.get(h).push(spec);
    }
  }
  for (const specs of helperConsumers.values()) specs.sort();
  pickerSpecs.sort();

  const srcFiles = walkFiles(root, 'src', (_p, name) => name.endsWith('.ts') || name.endsWith('.tsx') || name.endsWith('.json'));
  const srcText = new Map(srcFiles.map((f) => [f, read(root, f)]));
  let heStrings = {};
  try {
    heStrings = JSON.parse(srcText.get('src/content/i18n/he.json') || '{}');
  } catch {
    heStrings = {};
  }
  const srcModules = srcFiles.filter((f) => f.endsWith('.ts') || f.endsWith('.tsx'));
  const uniqueSignals = ownersOfNeedles(
    srcModules.map((f) => {
      const src = srcText.get(f) ?? '';
      return [f, [...extractTestIds(src), ...extractI18nNeedles(src, heStrings)]];
    }),
  );
  const specHaystack = new Map();
  for (const spec of allSpecs) {
    const text = specText.get(spec) ?? '';
    const helpers = collectImports(text)
      .map((s) => helperImport(spec, s))
      .filter((h) => h && h !== 'tests/e2e/helpers/journey.ts');
    specHaystack.set(spec, [text, ...helpers.map((h) => helperText.get(h) ?? '')].join('\n'));
  }
  const signalConsumers = new Map();
  for (const [file, needles] of uniqueSignals) {
    const consumers = [];
    for (const spec of allSpecs) {
      const haystack = specHaystack.get(spec) ?? '';
      if (needles.some((n) => haystack.includes(n))) consumers.push(spec);
    }
    if (consumers.length) signalConsumers.set(file, consumers.sort());
  }
  const reverse = new Map();
  for (const file of srcFiles) {
    for (const spec of collectImports(srcText.get(file) ?? '')) {
      const resolved = resolveImport(root, file, spec);
      if (!resolved) continue;
      if (!reverse.has(resolved)) reverse.set(resolved, []);
      reverse.get(resolved).push(file);
    }
  }

  const manifestKeysByUrl = new Map();
  const manifest = srcText.get('src/assets/art/manifest.ts') ?? '';
  for (const m of manifest.matchAll(new RegExp(MANIFEST_RE.source, 'g'))) {
    const [, key, url] = m;
    if (!manifestKeysByUrl.has(url)) manifestKeysByUrl.set(url, []);
    manifestKeysByUrl.get(url).push(key);
  }

  const worldsByGame = new Map();
  for (const world of worldPaths) {
    if (!world.game) continue;
    if (!worldsByGame.has(world.game)) worldsByGame.set(world.game, []);
    worldsByGame.get(world.game).push(world);
  }

  function specsForGames(folders) {
    const out = new Set();
    for (const folder of folders) {
      for (const world of worldsByGame.get(folder) ?? []) {
        for (const s of specsForPrefixes(world.specPrefix, world.extraSpecs ?? [])) out.add(s);
      }
    }
    return [...out].sort();
  }

  // Shared boot/UI hubs import (or re-export) almost everything. Walking through
  // them would mark every game as a consumer of parent.ts or the picker. Only
  // keep walking through a world's own files and non-barrel anim/core modules.
  const SKIP_WALK =
    /^(src\/(game|ui|worlds)\/|src\/main\.ts$|src\/pwa(\.ts|\/)|src\/anim\/index\.ts$|src\/core\/(audio|storage|adaptive)\/)/;

  function gameFoldersImporting(file) {
    const folders = new Set();
    const seen = new Set();
    const stack = [file];
    while (stack.length) {
      const cur = stack.pop();
      for (const importer of reverse.get(cur) ?? []) {
        if (seen.has(importer) || SKIP_WALK.test(importer)) continue;
        seen.add(importer);
        stack.push(importer);
        const m = importer.match(/^src\/games\/([^/]+)\//);
        if (m) folders.add(m[1]);
      }
    }
    return folders;
  }

  function gameFoldersReachingArt(publicFile) {
    const url = publicFile.startsWith('public/') ? publicFile.slice('public/'.length) : '';
    if (!url) return new Set();
    const keys = manifestKeysByUrl.get(url) ?? [];
    const needles = [url, ...keys];
    const folders = new Set();
    const underTrain = url.startsWith('art/train/');
    for (const [src, text] of srcText) {
      if (!src.startsWith('src/games/')) continue;
      if (needles.some((n) => n && text.includes(n)) || (underTrain && text.includes('trainArtKey('))) {
        folders.add(src.split('/')[2]);
      }
    }
    return folders;
  }

  function specsFor(file) {
    const selected = new Set();
    for (const s of helperConsumers.get(file) ?? []) selected.add(s);
    for (const s of signalConsumers.get(file) ?? []) selected.add(s);
    // Only anim modules (not the barrel) and public art are widened this way.
    // Applying it to src/ui or src/game would follow appContext into every world.
    const animModule = file.startsWith('src/anim/') && !file.endsWith('/index.ts');
    if (animModule) {
      for (const s of specsForGames(gameFoldersImporting(file))) selected.add(s);
    }
    if (file.startsWith('public/art/')) {
      for (const s of specsForGames(gameFoldersReachingArt(file))) selected.add(s);
    }
    return [...selected].sort();
  }

  return { pickerSpecs, helperConsumers, specsFor };
}

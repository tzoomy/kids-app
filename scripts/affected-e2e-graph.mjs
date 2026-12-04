// Derived e2e mappings, so picker consumers, helper importers and shared src/art
// reachability cannot drift from a hand-written list.
//
// A spec is a picker consumer if its own source (or a helper it imports other than
// journey.ts) uses enterWorldByTap, tapWorldBuilding, enterPicnic, a game-picker-*
// test id, or the shell-game-picker DOM. Importing journey.ts alone is not enough:
// almost every spec imports it for unrelated helpers.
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

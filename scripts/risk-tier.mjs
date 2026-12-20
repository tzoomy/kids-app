#!/usr/bin/env node
// Risk-tier classifier for pull requests (green < yellow < red). Pure, zero-dependency ESM.
//
// Used by .github/workflows/risk-tier.yml (runs the copy from the PR's BASE commit, never PR code)
// and by bin/merge-pr (which re-runs the copy from origin/main). Keep this file free of imports so
// it can be loaded from a temp file.
//
// CLI: node scripts/risk-tier.mjs --files-json <path> [--pr-json <path>] [--expected-head-sha <sha>]
//        [--target-url <url>] [--format payload|tier]
//   <path> holds a JSON array of `pulls/N/files` objects (or an array of pages, as `gh api --slurp` makes).
//   Prints the commit-status payload (default) or the bare tier. With --pr-json (the `pulls/N` object)
//   the head SHA is re-checked and the listed file count is compared with `changed_files`; a moved head
//   prints nothing (a newer run owns the status), a count mismatch classifies as red.

import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

/** @typedef {'green' | 'yellow' | 'red'} Tier */

export const TIERS = /** @type {const} */ (['green', 'yellow', 'red']);
const RANK = { green: 0, yellow: 1, red: 2 };

/** GitHub caps `pulls/N/files` at 3000 entries; a bigger diff cannot be listed completely. */
export const MAX_LISTED_FILES = 3000;

/** @param {Tier} a @param {Tier} b @returns {Tier} the riskier of the two */
export function maxTier(a, b) {
  if (!(a in RANK) || !(b in RANK)) throw new Error(`maxTier: unknown tier ${String(a)} / ${String(b)}`);
  return RANK[b] > RANK[a] ? b : a;
}

const RED_EXACT = new Set([
  // Shared hot files
  'src/assets/art/manifest.ts',
  'vite.config.ts',
  'src/content/voiceCatalog.ts',
  'scripts/tts/game-lines.json',
  'src/games/mysteryEgg/worlds.ts',
  'src/content/workshopAssets.json',
  // Shared scenes
  'src/worlds/MapScene.ts',
  'src/anim/PreloadScene.ts',
  'src/games/mysteryEgg/MysteryEggScene.ts',
  'src/games/mysteryEgg/workshop/WorkshopScene.ts',
  'src/games/mysteryEgg/workshop/WorkshopLevelScene.ts',
  'src/games/mysteryEgg/workshop/WorkshopFinishedScene.ts',
  'src/games/mysteryEgg/workshop/levelScene.ts',
  // CORE_PATHS boot and shared UI
  'src/game/createGame.ts',
  'src/game/appContext.ts',
  'src/game/launchScenes.ts',
  'src/game/baseSize.ts',
  'src/game/previewRoute.ts',
  'src/game/homeRoutes.ts',
  'src/pwa.ts',
  'src/main.ts',
  'src/styles/shell.css',
  'src/ui/chromeKit.ts',
  'src/ui/chromeKitOverlay.ts',
  // CI / build / tooling
  'vite.config.ts',
  'playwright.config.ts',
  'vitest.config.ts',
  'package.json',
  'package-lock.json',
]);

const RED_PATTERNS = [
  /^src\/pwa\//,
  /^src\/ui\/picker\//,
  // Shared code
  /^src\/core\//,
  /^src\/games\/mysteryEgg\/workshop\/engine\//,
  /^src\/games\/mysteryEgg\/workshop\/freePlacement\//,
  // CI / build / tooling (scripts/tts/** data stays out, except game-lines.json above)
  /^\.github\//,
  /^tsconfig[^/]*\.json$/,
  /^src\/config\//,
  /^build\//,
  /^\.claude\//,
  /^bin\//,
  /^scripts\/[^/]+\.mjs$/,
  /^scripts\/[^/]+\.d\.mts$/,
];

const GREEN_PATTERNS = [
  /^src\/content\/workshop-levels\/l[^/]+\.json$/,
  /^public\/audio\/(?:.+\/)?[^/]+\.mp3$/,
  /^public\/audio\/(?:.+\/)?[^/]+\.ogg$/,
  /^public\/art\/(?:.+\/)?[^/]+\.webp$/,
];

const norm = (p) => String(p ?? '').trim().replace(/\\/g, '/').replace(/^\.\//, '');

/** @param {string} p repo-relative path */
export function isRedPath(p) {
  const f = norm(p);
  return RED_EXACT.has(f) || RED_PATTERNS.some((re) => re.test(f));
}

/** @param {string} p repo-relative path (never `.md`) */
export function isGreenPath(p) {
  const f = norm(p);
  return GREEN_PATTERNS.some((re) => re.test(f));
}

/** Strips control characters (newlines included) so a file name cannot break a status line. */
const oneLine = (s) => String(s).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Classifies a PR diff. Highest risk wins; empty diff is yellow.
 * @param {Array<string | { filename: string, previous_filename?: string, status?: string }>} files
 * @param {{ detail?: boolean }} [opts] `detail: true` returns `{ tier, reasons }` instead of the tier
 * @returns {Tier | { tier: Tier, reasons: string[] }}
 */
export function classifyTier(files, opts = {}) {
  const list = Array.isArray(files) ? files : [];
  /** @type {string[]} */ const redReasons = [];
  /** @type {string[]} */ const yellowReasons = [];
  let allGreen = list.length > 0;

  for (const entry of list) {
    const obj = typeof entry === 'string' ? { filename: entry } : (entry ?? {});
    const filename = norm(obj.filename);
    const previous = obj.previous_filename ? norm(obj.previous_filename) : '';
    // A rename is judged by BOTH names: moving a Red file to a Green path is still touching Red.
    const redHit = [filename, previous].find((p) => p && isRedPath(p));
    if (redHit) {
      redReasons.push(redHit);
      allGreen = false;
      continue;
    }
    // Missing status counts as modified; only added/modified are Green-eligible.
    const status = obj.status ?? 'modified';
    const greenOk = (status === 'added' || status === 'modified') && !previous && filename !== '' && isGreenPath(filename);
    if (!greenOk) {
      allGreen = false;
      yellowReasons.push(filename || '(unnamed file)');
    }
  }

  /** @type {Tier} */ let tier;
  /** @type {string[]} */ let reasons;
  if (redReasons.length) {
    tier = 'red';
    reasons = redReasons.map((p) => `red: ${p}`);
  } else if (!allGreen) {
    tier = 'yellow';
    reasons = list.length ? yellowReasons.map((p) => `yellow: ${p}`) : ['empty diff'];
  } else {
    tier = 'green';
    reasons = [];
  }
  return opts.detail ? { tier, reasons } : tier;
}

/**
 * Builds the commit-status body for the `risk-tier` context. Tier `unknown` (or anything that is not a
 * tier) yields `state: error` with `tier: unknown`.
 * @param {{ tier: string, reasons?: string[], targetUrl?: string }} p
 */
export function formatStatusPayload({ tier, reasons = [], targetUrl }) {
  const known = TIERS.includes(/** @type {any} */ (tier));
  let description = known ? `tier: ${tier}` : 'tier: unknown';
  const first = known ? oneLine(reasons[0] ?? '') : '';
  if (first) {
    const extra = reasons.length > 1 ? ` +${reasons.length - 1} more` : '';
    description += ` (${first}${extra})`;
  }
  description = oneLine(description);
  if (description.length > 140) description = `${description.slice(0, 137)}...`;
  const payload = { context: 'risk-tier', state: known ? 'success' : 'error', description };
  if (targetUrl) payload.target_url = targetUrl;
  return payload;
}

/**
 * Sanity check after listing files (TOCTOU + completeness).
 * @returns {{ action: 'skip' | 'force-red' | 'ok', reason?: string }}
 */
export function checkHeadAndCount({ expectedHeadSha, currentHeadSha, listedCount, changedFiles }) {
  if (currentHeadSha !== expectedHeadSha) {
    return { action: 'skip', reason: `head moved from ${expectedHeadSha} to ${currentHeadSha}; a newer run owns the status` };
  }
  if (listedCount !== changedFiles) {
    return { action: 'force-red', reason: `listed ${listedCount} files but the PR reports ${changedFiles}` };
  }
  if (changedFiles > MAX_LISTED_FILES) {
    return { action: 'force-red', reason: `${changedFiles} changed files exceeds the ${MAX_LISTED_FILES} the API can list` };
  }
  return { action: 'ok' };
}

/** `gh api --paginate --slurp` yields an array of pages; a plain array of files passes through. */
export function flattenPages(data) {
  if (!Array.isArray(data)) throw new Error('files JSON must be an array');
  return data.flatMap((x) => (Array.isArray(x) ? x : [x]));
}

function cliArgs(argv) {
  const out = { format: 'payload' };
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    const val = argv[i + 1];
    const map = {
      '--files-json': 'filesJson',
      '--pr-json': 'prJson',
      '--expected-head-sha': 'expectedHeadSha',
      '--target-url': 'targetUrl',
      '--format': 'format',
    };
    if (!(key in map) || val === undefined) throw new Error(`unknown or incomplete argument: ${key}`);
    out[map[key]] = val;
    i++;
  }
  if (!out.filesJson) throw new Error('usage: risk-tier.mjs --files-json <path> [--pr-json <path>] [--expected-head-sha <sha>] [--target-url <url>] [--format payload|tier]');
  if (!['payload', 'tier'].includes(out.format)) throw new Error('--format must be payload or tier');
  return out;
}

export function main(argv) {
  const args = cliArgs(argv);
  const files = flattenPages(JSON.parse(fs.readFileSync(args.filesJson, 'utf8')));
  let { tier, reasons } = /** @type {{ tier: Tier, reasons: string[] }} */ (classifyTier(files, { detail: true }));
  if (args.prJson) {
    const pr = JSON.parse(fs.readFileSync(args.prJson, 'utf8'));
    const check = checkHeadAndCount({
      expectedHeadSha: args.expectedHeadSha,
      currentHeadSha: pr?.head?.sha,
      listedCount: files.length,
      changedFiles: pr?.changed_files,
    });
    if (check.action === 'skip') {
      process.stderr.write(`risk-tier: ${check.reason}\n`);
      return;
    }
    if (check.action === 'force-red') {
      tier = 'red';
      reasons = [check.reason ?? 'incomplete file list', ...reasons];
    }
  }
  process.stdout.write(
    args.format === 'tier' ? `${tier}\n` : `${JSON.stringify(formatStatusPayload({ tier, reasons, targetUrl: args.targetUrl }))}\n`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`risk-tier: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }
}

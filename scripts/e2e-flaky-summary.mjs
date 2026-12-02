#!/usr/bin/env node
// Summarizes a Playwright JSON report (the merged CI report, see docs/PROCESS.md, "CI: affected tests"):
// final-status counts and the tests that were flaky (failed first, passed on retry).
//
//   node scripts/e2e-flaky-summary.mjs <results.json>
//
// Appends markdown to $GITHUB_STEP_SUMMARY (stdout when unset) and prints one ::warning:: annotation per
// flaky test. Always exits 0: flaky tests are reported, never a failure (the e2e job decides pass/fail
// from the shard results).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STATUS_TO_COUNT = { expected: 'passed', unexpected: 'failed', flaky: 'flaky', skipped: 'skipped' };

/**
 * @param {any} report Playwright JSON reporter output.
 * @param {{ repoRoot?: string }} [opts] Paths are made relative to repoRoot (default: cwd).
 */
export function summarizeResults(report, { repoRoot = process.cwd() } = {}) {
  const counts = { passed: 0, failed: 0, flaky: 0, skipped: 0 };
  const flaky = [];
  const rootDir = report?.config?.rootDir ?? repoRoot;
  const toRepoPath = (file) =>
    path.relative(repoRoot, path.resolve(rootDir, file)).split(path.sep).join('/');

  const walk = (suite, titlePath) => {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        const key = STATUS_TO_COUNT[test.status];
        if (key) counts[key] += 1;
        if (test.status === 'flaky') {
          flaky.push({
            file: toRepoPath(spec.file),
            line: spec.line,
            project: test.projectName,
            title: [...titlePath, spec.title].join(' › '),
          });
        }
      }
    }
    for (const child of suite.suites ?? []) walk(child, [...titlePath, child.title]);
  };
  // Top-level suites are files; their title is the file name, which the location already shows.
  for (const fileSuite of report?.suites ?? []) walk(fileSuite, []);
  return { counts, flaky };
}

const mdCell = (s) => String(s).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

export function formatMarkdown({ counts, flaky }) {
  const lines = [
    '## E2E results',
    '',
    `passed ${counts.passed} · failed ${counts.failed} · flaky ${counts.flaky} · skipped ${counts.skipped}`,
    '',
  ];
  if (flaky.length === 0) {
    lines.push('No flaky tests.');
  } else {
    lines.push('### Flaky tests (passed only on retry)', '', '| Location | Project | Test |', '|---|---|---|');
    for (const t of flaky) lines.push(`| \`${t.file}:${t.line}\` | ${mdCell(t.project)} | ${mdCell(t.title)} |`);
  }
  return lines.join('\n') + '\n';
}

// GitHub workflow-command escaping: data escapes % CR LF; properties also escape : and ,.
const escData = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const escProp = (s) => escData(s).replace(/:/g, '%3A').replace(/,/g, '%2C');

export function formatAnnotations({ flaky }) {
  return flaky.map(
    (t) =>
      `::warning file=${escProp(t.file)},line=${t.line},title=Flaky e2e test::` +
      escData(`[${t.project}] ${t.title} passed only on retry`),
  );
}

function main(argv) {
  const file = argv[0] ?? 'playwright-report/results.json';
  const out = (md) => {
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
    else process.stdout.write(md);
  };
  let report;
  try {
    report = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    out(`## E2E results\n\nNo e2e results to summarize (${file}: ${err.code ?? err.message}).\n`);
    return;
  }
  const summary = summarizeResults(report);
  out(formatMarkdown(summary));
  for (const line of formatAnnotations(summary)) console.log(line);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}

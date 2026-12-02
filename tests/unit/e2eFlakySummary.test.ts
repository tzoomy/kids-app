import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  formatAnnotations,
  formatMarkdown,
  summarizeResults,
} from '../../scripts/e2e-flaky-summary.mjs';

const repoRoot = '/repo';

/** Hand-made subset of Playwright's JSON reporter output (shape of `merge-reports --reporter=json`). */
const fixture = {
  config: { rootDir: '/repo/tests/e2e' },
  suites: [
    {
      title: 'parent-gate.spec.ts',
      file: 'parent-gate.spec.ts',
      specs: [],
      suites: [
        {
          title: 'parent gate',
          file: 'parent-gate.spec.ts',
          specs: [
            {
              title: '[AC-08] hold opens | the gate',
              file: 'parent-gate.spec.ts',
              line: 12,
              tests: [
                {
                  projectName: 'landscape-1280x800',
                  status: 'flaky',
                  results: [{ status: 'failed' }, { status: 'passed' }],
                },
                {
                  projectName: 'portrait-800x1280',
                  status: 'expected',
                  results: [{ status: 'passed' }],
                },
              ],
            },
            {
              title: 'always red',
              file: 'parent-gate.spec.ts',
              line: 30,
              tests: [
                {
                  projectName: 'landscape-1280x800',
                  status: 'unexpected',
                  results: [{ status: 'failed' }, { status: 'failed' }],
                },
              ],
            },
          ],
        },
      ],
    },
    {
      title: 'journey.spec.ts',
      file: 'journey.spec.ts',
      specs: [
        {
          title: 'skipped in portrait',
          file: 'journey.spec.ts',
          line: 5,
          tests: [
            { projectName: 'portrait-800x1280', status: 'skipped', results: [{ status: 'skipped' }] },
            { projectName: 'landscape-1280x800', status: 'expected', results: [{ status: 'passed' }] },
          ],
        },
      ],
    },
  ],
  errors: [],
  stats: { expected: 2, unexpected: 1, flaky: 1, skipped: 1 },
};

describe('e2e flaky summary', () => {
  it('counts final statuses and lists only tests that passed on retry as flaky', () => {
    const summary = summarizeResults(fixture, { repoRoot });
    expect(summary.counts).toEqual({ passed: 2, failed: 1, flaky: 1, skipped: 1 });
    expect(summary.flaky).toEqual([
      {
        file: 'tests/e2e/parent-gate.spec.ts',
        line: 12,
        project: 'landscape-1280x800',
        title: 'parent gate › [AC-08] hold opens | the gate',
      },
    ]);
  });

  it('writes a markdown summary with counts and a flaky table', () => {
    const md = formatMarkdown(summarizeResults(fixture, { repoRoot }));
    expect(md).toContain('passed 2');
    expect(md).toContain('failed 1');
    expect(md).toContain('flaky 1');
    expect(md).toContain('skipped 1');
    expect(md).toContain('`tests/e2e/parent-gate.spec.ts:12`');
    expect(md).toContain('landscape-1280x800');
    // A pipe in a title must not break the table row.
    expect(md).toContain('hold opens \\| the gate');
    expect(md).not.toContain('No flaky tests');
  });

  it('says "No flaky tests" and emits no annotations when nothing was flaky', () => {
    const clean = structuredClone(fixture);
    clean.suites[0]!.suites![0]!.specs[0]!.tests[0]!.status = 'expected';
    const summary = summarizeResults(clean, { repoRoot });
    expect(summary.flaky).toEqual([]);
    expect(formatMarkdown(summary)).toContain('No flaky tests');
    expect(formatAnnotations(summary)).toEqual([]);
  });

  it('emits one ::warning:: annotation per flaky test, with file and line', () => {
    const lines = formatAnnotations(summarizeResults(fixture, { repoRoot }));
    expect(lines).toEqual([
      '::warning file=tests/e2e/parent-gate.spec.ts,line=12,title=Flaky e2e test::' +
        '[landscape-1280x800] parent gate › [AC-08] hold opens | the gate passed only on retry',
    ]);
  });

  it('CLI: appends to $GITHUB_STEP_SUMMARY, prints annotations, and exits 0 even with flaky tests', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flaky-summary-'));
    const results = path.join(dir, 'results.json');
    const stepSummary = path.join(dir, 'summary.md');
    fs.writeFileSync(results, JSON.stringify({ ...fixture, config: { rootDir: path.join(dir, 'tests/e2e') } }));
    const script = path.resolve(__dirname, '../../scripts/e2e-flaky-summary.mjs');
    const out = execFileSync('node', [script, results], {
      cwd: dir,
      env: { ...process.env, GITHUB_STEP_SUMMARY: stepSummary },
      encoding: 'utf8',
    });
    expect(out).toContain('::warning file=tests/e2e/parent-gate.spec.ts,line=12');
    expect(fs.readFileSync(stepSummary, 'utf8')).toContain('flaky 1');
  });

  it('CLI: a missing results file is reported, not a crash', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flaky-summary-'));
    const stepSummary = path.join(dir, 'summary.md');
    const script = path.resolve(__dirname, '../../scripts/e2e-flaky-summary.mjs');
    execFileSync('node', [script, path.join(dir, 'nope.json')], {
      cwd: dir,
      env: { ...process.env, GITHUB_STEP_SUMMARY: stepSummary },
      encoding: 'utf8',
    });
    expect(fs.readFileSync(stepSummary, 'utf8')).toContain('No e2e results');
  });
});

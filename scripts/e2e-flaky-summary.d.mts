export interface FlakyTest {
  file: string;
  line: number;
  project: string;
  title: string;
}
export interface E2eSummary {
  counts: { passed: number; failed: number; flaky: number; skipped: number };
  flaky: FlakyTest[];
}
export declare function summarizeResults(report: unknown, opts?: { repoRoot?: string }): E2eSummary;
export declare function formatMarkdown(summary: E2eSummary): string;
export declare function formatAnnotations(summary: E2eSummary): string[];

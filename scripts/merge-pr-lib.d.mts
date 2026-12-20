import type { PrFile, Tier } from './risk-tier.mjs';

export interface StatusEntry {
  id?: number;
  state?: string;
  context?: string;
  description?: string | null;
  created_at?: string;
  updated_at?: string;
  creator?: { login?: string } | null;
}
export interface CommentEntry {
  id?: number;
  body?: string | null;
  created_at?: string;
  updated_at?: string;
  /** OWNER / MEMBER / COLLABORATOR (any case) make a verdict trusted; anything else does not. */
  author_association?: string | null;
  user?: { login?: string } | null;
  author?: { login?: string } | null;
}
export interface CheckRun {
  name: string;
  status: string;
  conclusion?: string | null;
}
export interface Gate {
  name: string;
  ok: boolean;
  detail: string;
}
export interface PrView {
  state?: string;
  baseRefName?: string;
  isDraft?: boolean;
  mergeable?: string;
  headRefOid?: string;
  changedFiles?: number;
}
export interface Verdict {
  verdict: 'APPROVE' | 'BLOCKERS';
  ts: number;
  id?: number;
  author?: string;
}

export declare const REQUIRED_CHECKS: string[];
export declare const CI_PATHS_IGNORE: string[];
export declare function maxTierOf(...tiers: Array<string | undefined>): Tier;
export declare function isDocsOnly(files: Array<string | PrFile>): boolean;
export declare function readTierStatus(statuses: StatusEntry[]): { ok: boolean; tier?: Tier; reason?: string };
export declare const DEFAULT_REPO_OWNER: string;
/** True for OWNER/MEMBER/COLLABORATOR comments and for comments by the repo owner's login. */
export declare function isTrustedCommenter(comment: CommentEntry, repoOwner?: string): boolean;
/** Verdict comments on the exact head from trusted authors only. */
export declare function parseVerdicts(comments: CommentEntry[], headSha: string, repoOwner?: string): Verdict[];
export declare function evaluateApproval(p: {
  tier: string;
  headSha: string;
  statuses: StatusEntry[];
  comments: CommentEntry[];
  repoOwner?: string;
}): { ok: boolean; via?: string; reason?: string };
export declare function evaluateChecks(p: {
  checkRuns: CheckRun[] | { check_runs: CheckRun[] };
  docsOnly?: boolean;
}): { ok: boolean; reasons: string[]; checks: Gate[] };
export declare function decide(p: {
  pr: PrView;
  files: Array<string | PrFile>;
  statuses: StatusEntry[];
  checkRuns: CheckRun[] | { check_runs: CheckRun[] };
  comments: CommentEntry[];
  localTier: string;
  minTier?: string;
  allowMissingTierStatus?: boolean;
  repoOwner?: string;
}): { ok: boolean; effectiveTier: Tier; reasons: string[]; checks: Gate[] };
export declare function parseArgs(
  argv: string[],
  defaultRepo?: string,
): { pr: number; dryRun: boolean; minTier?: string; deployWatch: boolean; repo: string };
export declare function formatChecklist(result: { ok: boolean; effectiveTier: string; reasons: string[]; checks: Gate[] }): string;

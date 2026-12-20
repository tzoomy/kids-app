// Pure gate logic for bin/merge-pr. Zero dependencies, no I/O, so every rule is unit-testable.
//
// Tier ordering is repeated here on purpose instead of importing scripts/risk-tier.mjs: bin/merge-pr
// loads the classifier from origin/main (never the checkout's copy) and this file must not pull the
// checkout's copy back in.

/** Check runs the PR must have passed (names from .github/workflows/ci.yml). */
export const REQUIRED_CHECKS = ['test-and-build', 'select', 'e2e'];

/**
 * ci.yml `on.pull_request.paths-ignore`, as the same two rules in regex form. A drift-guard unit test
 * compares this list with the real workflow file.
 */
export const CI_PATHS_IGNORE = ['**/*.md', 'docs/**'];
const DOCS_ONLY_PATTERNS = [/\.md$/, /^docs\//];

const TIER_RANK = { green: 0, yellow: 1, red: 2 };
const isTier = (t) => typeof t === 'string' && Object.hasOwn(TIER_RANK, t);
const SHA40 = /^[0-9a-f]{40}$/;

/** Highest tier of the given ones (undefined entries are skipped; none given -> green). */
export function maxTierOf(...tiers) {
  let best = 'green';
  for (const t of tiers) if (isTier(t) && TIER_RANK[t] > TIER_RANK[best]) best = t;
  return best;
}

const filenameOf = (f) => (typeof f === 'string' ? f : f?.filename);
const previousOf = (f) => (typeof f === 'string' ? undefined : f?.previous_filename);
const norm = (p) => String(p ?? '').trim().replace(/\\/g, '/').replace(/^\.\//, '');

/** True ONLY for a non-empty diff where every file (and every rename source) is skipped by ci.yml. */
export function isDocsOnly(files) {
  if (!Array.isArray(files) || files.length === 0) return false;
  return files.every((f) => {
    const names = [filenameOf(f), previousOf(f)].filter((n) => n !== undefined && n !== null && n !== '');
    if (names.length === 0 || filenameOf(f) === undefined) return false;
    return names.every((n) => DOCS_ONLY_PATTERNS.some((re) => re.test(norm(n))));
  });
}

/** Timestamp of a status or comment: the later of created/updated (NaN -> 0). */
function stamp(x) {
  const c = Date.parse(x?.created_at);
  const u = Date.parse(x?.updated_at ?? x?.created_at);
  const t = Math.max(Number.isNaN(c) ? 0 : c, Number.isNaN(u) ? 0 : u);
  return t;
}

/** Newest first; equal timestamps fall back to the larger id. */
function newestFirst(list) {
  return [...list].sort((a, b) => stamp(b) - stamp(a) || (Number(b?.id) || 0) - (Number(a?.id) || 0));
}

/**
 * The tier posted by the risk-tier workflow: newest `risk-tier` status created by github-actions[bot].
 * @returns {{ ok: boolean, tier?: 'green'|'yellow'|'red', reason?: string }}
 */
export function readTierStatus(statuses) {
  const all = (Array.isArray(statuses) ? statuses : []).filter((s) => s?.context === 'risk-tier');
  if (all.length === 0) return { ok: false, reason: 'no risk-tier status on the head commit' };
  const bots = newestFirst(all.filter((s) => s?.creator?.login === 'github-actions[bot]'));
  if (bots.length === 0) return { ok: false, reason: 'risk-tier status was not created by github-actions[bot]' };
  const newest = bots[0];
  if (newest.state === 'pending') return { ok: false, reason: 'risk-tier status is still pending' };
  if (newest.state !== 'success') return { ok: false, reason: `risk-tier status is ${newest.state} (${newest.description ?? 'no description'})` };
  const m = /^tier: (green|yellow|red)\b/.exec(newest.description ?? '');
  if (!m) return { ok: false, reason: `risk-tier description is not a tier: ${JSON.stringify(newest.description)}` };
  return { ok: true, tier: /** @type {'green'|'yellow'|'red'} */ (m[1]) };
}

/** Default repo owner whose own comments are trusted (bin/merge-pr passes the owner of --repo). */
export const DEFAULT_REPO_OWNER = 'tzoomy';
const TRUSTED_ASSOCIATIONS = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

/**
 * The repo is public, so anyone can comment. A verdict counts only from an OWNER / MEMBER / COLLABORATOR
 * (`author_association`) or from the repo owner's own login (`user.login`, or `author.login`).
 * A missing author or association is untrusted.
 */
export function isTrustedCommenter(comment, repoOwner = DEFAULT_REPO_OWNER) {
  const assoc = String(comment?.author_association ?? '').toUpperCase();
  if (TRUSTED_ASSOCIATIONS.has(assoc)) return true;
  const login = String(comment?.user?.login ?? comment?.author?.login ?? '').toLowerCase();
  return login !== '' && login === String(repoOwner ?? '').toLowerCase();
}

const VERDICT_RE = /^(APPROVE|BLOCKERS)\s*\(\s*head\s+([0-9a-f]{40})\s*\)/i;

/**
 * Verdict comments about exactly `headSha` from trusted authors only (see isTrustedCommenter), oldest
 * first (ordered by max(created_at, updated_at)). A verdict is the first non-empty line: `APPROVE (head <40-hex>)` or `BLOCKERS (head <40-hex>)`.
 * On equal timestamps BLOCKERS sorts after APPROVE (the safe reading).
 * @returns {Array<{ verdict: 'APPROVE'|'BLOCKERS', ts: number, id?: number, author?: string }>}
 */
export function parseVerdicts(comments, headSha, repoOwner = DEFAULT_REPO_OWNER) {
  if (!SHA40.test(String(headSha).toLowerCase())) return [];
  const want = String(headSha).toLowerCase();
  const out = [];
  for (const c of Array.isArray(comments) ? comments : []) {
    if (!isTrustedCommenter(c, repoOwner)) continue;
    const firstLine = String(c?.body ?? '').split(/\r?\n/).find((l) => l.trim() !== '');
    const m = firstLine ? VERDICT_RE.exec(firstLine.trim()) : null;
    if (!m || m[2].toLowerCase() !== want) continue;
    out.push({ verdict: /** @type {'APPROVE'|'BLOCKERS'} */ (m[1].toUpperCase()), ts: stamp(c), id: c?.id, author: c?.user?.login ?? c?.author?.login });
  }
  return out.sort(
    (a, b) => a.ts - b.ts || (a.verdict === b.verdict ? 0 : a.verdict === 'APPROVE' ? -1 : 1) || (Number(a.id) || 0) - (Number(b.id) || 0),
  );
}

/**
 * Testerit's approval for the exact head SHA.
 *  - green: not required.
 *  - yellow/red: `qa/approve` = success on the head, or the newest verdict comment on the head is APPROVE.
 *    Only comments from trusted authors count (OWNER/MEMBER/COLLABORATOR or the repo owner); outsiders can
 *    neither approve nor block.
 *    A BLOCKERS comment on the head that is not older than the newest APPROVE comment AND not older than
 *    the `qa/approve` success overrides both. Verdicts about other SHAs never count.
 *  - Stricter than "success OR APPROVE": a newest `qa/approve` of failure/error that is newer than the
 *    newest APPROVE comment also refuses (an explicit negative must not be outvoted by older praise).
 * @returns {{ ok: boolean, via?: string, reason?: string }}
 */
export function evaluateApproval({ tier, headSha, statuses, comments, repoOwner = DEFAULT_REPO_OWNER }) {
  if (tier === 'green') return { ok: true, via: 'green tier: Testerit review not required' };
  if (tier !== 'yellow' && tier !== 'red') return { ok: false, reason: `unknown tier ${JSON.stringify(tier)}` };

  const qa = newestFirst((Array.isArray(statuses) ? statuses : []).filter((s) => s?.context === 'qa/approve'))[0];
  const statusApproved = qa?.state === 'success';
  const qaTs = qa ? stamp(qa) : -Infinity;

  const verdicts = parseVerdicts(comments, headSha, repoOwner);
  const approveTs = Math.max(-Infinity, ...verdicts.filter((v) => v.verdict === 'APPROVE').map((v) => v.ts));
  const blockersTs = Math.max(-Infinity, ...verdicts.filter((v) => v.verdict === 'BLOCKERS').map((v) => v.ts));
  const latest = verdicts[verdicts.length - 1];

  if (blockersTs !== -Infinity && blockersTs >= approveTs && (!statusApproved || blockersTs >= qaTs)) {
    return { ok: false, reason: 'a BLOCKERS comment on this head commit overrides the approval' };
  }
  if (!statusApproved && (qa?.state === 'failure' || qa?.state === 'error') && qaTs >= approveTs) {
    return { ok: false, reason: `qa/approve is ${qa.state} on this head commit` };
  }
  if (statusApproved) return { ok: true, via: 'qa/approve success on the head commit' };
  if (latest?.verdict === 'APPROVE') return { ok: true, via: 'APPROVE comment on the head commit' };
  return { ok: false, reason: `no qa/approve success or APPROVE (head ${headSha}) comment on the exact head commit` };
}

const FAILED = new Set(['failure', 'cancelled', 'timed_out', 'action_required', 'startup_failure', 'stale']);

/**
 * @param {{ checkRuns: any, docsOnly?: boolean }} p `checkRuns`: the array, or the API object with `check_runs`
 * @returns {{ ok: boolean, reasons: string[], checks: Array<{ name: string, ok: boolean, detail: string }> }}
 */
export function evaluateChecks({ checkRuns, docsOnly = false }) {
  const runs = Array.isArray(checkRuns) ? checkRuns : Array.isArray(checkRuns?.check_runs) ? checkRuns.check_runs : [];
  const reasons = [];
  const checks = [];
  if (docsOnly) {
    // ci.yml paths-ignore skips CI for docs-only diffs, so zero check runs is expected.
    for (const r of runs) {
      if (r.status !== 'completed') reasons.push(`check ${r.name} is still ${r.status}`);
      else if (FAILED.has(r.conclusion)) reasons.push(`check ${r.name} ${r.conclusion}`);
    }
    checks.push({ name: 'checks (docs-only: CI skipped by paths-ignore)', ok: reasons.length === 0, detail: `${runs.length} check run(s), none failed` });
    return { ok: reasons.length === 0, reasons, checks };
  }
  for (const name of REQUIRED_CHECKS) {
    const named = runs.filter((r) => r.name === name);
    let detail;
    let ok = false;
    if (named.length === 0) detail = 'missing';
    else if (named.some((r) => r.status !== 'completed')) detail = 'not completed';
    else if (named.every((r) => r.conclusion === 'success')) {
      ok = true;
      detail = 'success';
    } else detail = named.find((r) => r.conclusion !== 'success').conclusion ?? 'no conclusion';
    checks.push({ name: `check ${name}`, ok, detail });
    if (!ok) reasons.push(`required check ${name}: ${detail}`);
  }
  return { ok: reasons.length === 0, reasons, checks };
}

/**
 * All gates for merging one PR.
 * @param {object} p
 * @param {{ state?: string, baseRefName?: string, isDraft?: boolean, mergeable?: string, headRefOid?: string, changedFiles?: number }} p.pr  `gh pr view --json` shape
 * @param {any[]} p.files pulls/N/files
 * @param {any[]} p.statuses commits/<head>/statuses
 * @param {any} p.checkRuns commits/<head>/check-runs
 * @param {any[]} p.comments issues/N/comments
 * @param {string} p.localTier tier recomputed from origin/main's classifier
 * @param {string} [p.minTier] raise-only floor: yellow or red
 * @param {boolean} [p.allowMissingTierStatus] pre-bootstrap dry-run only
 * @param {string} [p.repoOwner] owner of the repo; their verdict comments are trusted (default tzoomy)
 * @returns {{ ok: boolean, effectiveTier: string, reasons: string[], checks: Array<{ name: string, ok: boolean, detail: string }> }}
 */
export function decide({ pr, files, statuses, checkRuns, comments, localTier, minTier, allowMissingTierStatus = false, repoOwner = DEFAULT_REPO_OWNER }) {
  const checks = [];
  const reasons = [];
  const gate = (name, ok, detail) => {
    checks.push({ name, ok, detail });
    if (!ok) reasons.push(`${name}: ${detail}`);
  };

  gate('PR is open', pr?.state === 'OPEN', String(pr?.state));
  gate('base is main', pr?.baseRefName === 'main', String(pr?.baseRefName));
  gate('not a draft', pr?.isDraft === false, pr?.isDraft === true ? 'draft' : 'ready');
  gate('mergeable', pr?.mergeable === 'MERGEABLE', String(pr?.mergeable));
  const headSha = String(pr?.headRefOid ?? '').toLowerCase();
  const headOk = SHA40.test(headSha);
  gate('head commit', headOk, headOk ? headSha : `invalid head ${JSON.stringify(pr?.headRefOid)}`);

  const minOk = minTier === undefined || minTier === 'yellow' || minTier === 'red';
  gate('--min-tier', minOk, minOk ? (minTier ?? 'not set') : `${JSON.stringify(minTier)} is not yellow or red (raise-only)`);

  const posted = readTierStatus(statuses);
  if (posted.ok) gate('posted risk-tier', true, posted.tier);
  else if (allowMissingTierStatus) gate('posted risk-tier', true, `${posted.reason} (allowed: pre-bootstrap dry-run)`);
  else gate('posted risk-tier', false, posted.reason);

  const localOk = isTier(localTier);
  gate('local risk-tier (origin/main classifier)', localOk, localOk ? localTier : `invalid ${JSON.stringify(localTier)}`);

  // A diff the API could not list completely is never trusted below red.
  let completeness = 'ok';
  if (typeof pr?.changedFiles === 'number') {
    const listed = Array.isArray(files) ? files.length : 0;
    if (listed !== pr.changedFiles) completeness = `listed ${listed} of ${pr.changedFiles} files`;
    else if (pr.changedFiles > 3000) completeness = `${pr.changedFiles} files exceeds the 3000 the API can list`;
  }
  const complete = completeness === 'ok';
  gate('file list complete', complete, complete ? `${Array.isArray(files) ? files.length : 0} file(s)` : `${completeness} (treated as red)`);

  const effectiveTier = maxTierOf(
    posted.ok ? posted.tier : undefined,
    localOk ? localTier : undefined,
    minOk && minTier ? minTier : undefined,
    complete ? undefined : 'red',
  );
  // Fail closed: when no tier could be established at all, never present the result as green.
  const tierKnown = (posted.ok || allowMissingTierStatus) && localOk;
  const reported = tierKnown ? effectiveTier : maxTierOf(effectiveTier, 'yellow');

  const docsOnly = isDocsOnly(files);
  if (headOk && tierKnown && minOk) {
    const approval = evaluateApproval({ tier: reported, headSha, statuses, comments, repoOwner });
    gate('Testerit approval', approval.ok, approval.ok ? (approval.via ?? 'approved') : (approval.reason ?? 'not approved'));
  } else {
    gate('Testerit approval', false, 'not evaluated: an earlier gate failed');
  }
  const ci = evaluateChecks({ checkRuns, docsOnly });
  for (const c of ci.checks) gate(c.name, c.ok, c.detail);

  return { ok: reasons.length === 0, effectiveTier: reported, reasons, checks };
}

/**
 * Parses `bin/merge-pr <N> [--dry-run] [--min-tier yellow|red] [--no-deploy-watch] [--repo owner/name]`.
 * @returns {{ pr: number, dryRun: boolean, minTier?: string, deployWatch: boolean, repo: string }}
 */
export function parseArgs(argv, defaultRepo = 'tzoomy/kids-app') {
  const out = { pr: NaN, dryRun: false, minTier: undefined, deployWatch: true, repo: defaultRepo };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') out.dryRun = true;
    else if (a === '--no-deploy-watch') out.deployWatch = false;
    else if (a === '--min-tier' || a === '--repo') {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`${a} needs a value`);
      if (a === '--repo') out.repo = v;
      else out.minTier = v;
    } else if (/^\d+$/.test(a) && Number.isNaN(out.pr)) out.pr = Number(a);
    else throw new Error(`unknown argument: ${a}`);
  }
  if (!Number.isSafeInteger(out.pr) || out.pr <= 0) throw new Error('usage: bin/merge-pr <N> [--dry-run] [--min-tier yellow|red] [--no-deploy-watch] [--repo owner/name]');
  if (out.minTier !== undefined && out.minTier !== 'yellow' && out.minTier !== 'red') throw new Error('--min-tier must be yellow or red (raise-only)');
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(out.repo)) throw new Error(`--repo must look like owner/name, got ${JSON.stringify(out.repo)}`);
  return out;
}

/** Human-readable checklist for the terminal. */
export function formatChecklist(result) {
  const lines = result.checks.map((c) => `  [${c.ok ? 'ok' : 'FAIL'}] ${c.name}: ${c.detail}`);
  lines.push(`  effective tier: ${result.effectiveTier}`);
  lines.push(result.ok ? 'All gates passed.' : `REFUSED (${result.reasons.length} gate${result.reasons.length === 1 ? '' : 's'} failed).`);
  return lines.join('\n');
}

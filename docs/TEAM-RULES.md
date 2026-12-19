# Team rules

**This file is canonical and wins over `AGENTS.md` and every other rules file: `CLAUDE.md` and `GEMINI.md` link here instead of duplicating, and an automated compliance audit checks work against it using session logs, `HANDOFF.md` files and PR history.**

Standing rules only, as of 2026-12-12.

## Process rules (2026-12-08 retro)

1. Every UI PR review includes one screenshot per device, on these five devices: `fold-inner-832`, `fold-inner-1024`, `fold-cover-portrait` (412x915), `fold-cover-landscape` (915x412) and desktop (`landscape-1280x800`).
2. One layout rule: the background covers the whole screen, content stays inside a safe area, buttons are anchored to the real screen edges.
3. Contract-first on shared files: when parallel features touch shared files, first merge a small contract PR reserving names, ids, assets, levels and file ownership; lanes touch only their own files.
4. The author posts a self-check checklist in the PR body; at most one blocking review round.
5. No nit or polish follow-up PRs; nits go to the backlog.
6. No placeholder or code-drawn art on main.
7. New screens use the shared button, card and picker kit.
8. After each merge, verify the live site and re-run failed deploys.

## Process rules (2026-12-09)

- Shared code: before changing shared code (for example the audio manager or the Workshop engine), list every affected scene or caller with its expected behaviour in `CALLERS.md` or the PR body, and get the list reviewed before coding. Every fix checks all callers of the same code in the same PR.
- Gameplay pacing: e2e checks that in every scene the intro plays in full and the next prompt is ready within 2 s, using real clip lengths.
- Never request review while required CI is red.
- When Claude hits its usage limit, all stalled lanes are handed over to Gemma.
- No interim versions, and no placeholder art.
- Team-lead plan autonomy: the team lead plans and approves plans within Maor's goals without waiting for per-plan approval.
- The 64px and 96px button-size minimums are cancelled (buttons were too big). Never flag "tap target under 64 CSS px" in reviews; flag buttons that look oversized next to the scene, or buttons that don't match the game's art style, instead.

## Planning (2026-12-07)

- Start every plan or brief from Maor's goal in one sentence.
- Before proposing new infrastructure, state what exists (`file:line`) and why it is insufficient. Default to the smallest change.
- Any plan over 3 sessions or over 1 day includes a simplest-alternative line.
- In reviews, REQUEST CHANGES on any PR that builds infrastructure the goal doesn't need.

## Workshop levels (2026-12-07)

- Levels are data: a new level is a new `src/content/workshop-levels/lNN.json` using existing parts, assets and generic lines.
- No engine, test or registry work unless a level truly cannot be expressed.

## Parallelism (2026-12-07)

- Lanes that touch no shared hot files run in parallel freely: `ART_MANIFEST` in `src/assets/art/manifest.ts`, precache/Vite globs in `vite.config.ts`, `voiceCatalog`, `game-lines.json`, `worlds.ts`, shared scenes.
- When several independent features touch the same shared files, don't serialize them. First merge a small contract PR that reserves names, ids, params, art and asset entries, level numbers and per-lane file ownership in the shared files, then build each feature in parallel in its own session and files. A lane that needs a shared file outside its contract stops and asks the lead. Reviewers block any PR that edits a shared file outside its contract. In reviews, also flag any PR that overlaps another open PR's shared files. Work runs sequentially only when it can't be split by a contract (same feature, same lines).

## Failures (2026-12-07)

- If a merge, re-merge, CI run or fix fails more than once, stop that lane and report to the team lead (Shatsi). Never retry in a loop.
- A feature that keeps failing is flagged so Maor can decide whether it is worth it.

## Session hygiene (2026-12-07)

- Keep Claude sessions under 300k context by delegating searches and reviews to Task subagents.
- At about 250k, write the one `HANDOFF.md` with the `session-handoff` skill, then `/clear` and `/resume`.
- One `HANDOFF.md` per lane: always overwritten, current state only, never committed. Location per tool: Claude keeps it at the worktree root (`HANDOFF.md`); Gemini keeps it at `/workspace/gemini-expert/handoffs/<lane>/HANDOFF.md`.

## Models and effort

- Gemini: all efforts are HIGH. No low; no medium except the narrow Gemini exception below.
- Narrow Gemini exception (Maor, 2026-12-12): `gemini-4-hydrogen-medium --effort medium` is allowed only for `agy-handoff` and `/ci-triage` to save quota. All other tasks stay at `high`; `xhigh` only when `high` fails. See [Gemini](model-effort-gemini.md).
- Rulesets: [Claude](model-effort-claude.md) approved by Maor on 2026-12-14 (replaces the 2026-12-07 Claude rule); [Gemini](model-effort-gemini.md) approved by Maor on 2026-12-07.
- Claude summary (2026-12-14; details in [model-effort-claude.md](model-effort-claude.md)):
  - Principle: effort `high` only when a mistake is costly and will not be caught right away; `medium` when a later step (tests, review, the team lead) checks the result.
  - `opus` high: planning shared code (Workshop engine, audio manager); bugs whose root cause is still unknown after the first attempt.
  - `opus` medium: research, fact-checking plans against code, planning normal features, bugs with a clear repro.
  - `sonnet` high: all code writing (including Workshop engine code once Opus has planned it), level data, handoff notes.
  - `haiku` high: the pinned Explore subagent.
  - Escalation: if `medium` fails once, move to `high`; if Sonnet fails twice, move to Opus.

## Routing (2026-12-07)

- Claude sessions write code only.
- Read-heavy work (broad code scans, CI log triage, sim analysis, plan fact-checks, image work) goes directly to Gemma (Gemini) to save Claude quota.
- The team lead gets a one-line FYI only when it affects a decision, a block or a merge.
- PR heads always go to the team lead.

## Merge (2026-12-07)

- Every PR gets a cross-review, posted as APPROVE or blockers in a PR comment on the head.
- Only the team lead squash-merges, on green CI with the approved head.
- Coders never merge, push `main`, force-push or rebase.
- Do not merge `origin/main` into a PR under review unless GitHub shows a conflict or the branch needs code from `main`.
- Disagreements go to Maor via the team lead.

## Code and content (2026-12-07)

- No new test files; add data rows to existing tables.
- Art comes from image models only.
- No polish-only PRs.
- English for all team artifacts: code, comments, commits, docs, bot-to-bot messages.
- Child-facing content keeps Hebrew and French.
- The repository is public: no secrets, no children's real names, no usage data.

## Image ownership (2026-12-07)

- Grokker produces ALL new game art (characters, objects, backgrounds) in style A, so one hand keeps it consistent.
- Gemma reviews art (size, alpha, pivot, style drift) and does not generate by default.
- Gemma generates only for edits of an existing image that must keep exact identity, or after Grokker fails twice on the same asset, and only when the team lead explicitly reassigns it.

## Who does what (2026-12-07)

| Role | Owns | Never does |
|---|---|---|
| Maor (owner) | Goals, art and rules approval | – |
| Shatsi (team lead) | Plans, delegation, plan verification, merges | Root-causes, writes code, makes art |
| Claudia (Claude) | Code and PRs | Read-heavy work, merges |
| Gemma (Gemini) | Read-heavy work, art review, assigned file-disjoint code lanes | Generates art unless reassigned under Image ownership; merges |
| Grokker | All new game art, style A | Touches out-of-scope assets |
| Testerit (QA) | Live smoke tests on request; PR cross-reviews | Reproduces Maor's device bugs; adds test files |

### Maor

- Owner. Approves goals, art and rules.

### Shatsi (team lead)

- Plans and delegates.
- Verifies plans against the code (`file:line`).
- Merges under the Merge rules.

### Claudia (Claude)

- Claude Code coder: writes code and opens PRs only.
- Sends read-heavy work to Gemma.
- Cross-reviews Gemma's code PRs.

### Gemma (Gemini)

- Gemini operator for read-heavy work: code scans, CI log triage, sim analysis, plan fact-checks, root causes.
- Reviews art; generates it only under Image ownership.
- Since 2026-12-07 also codes file-disjoint lanes (for example level JSON, or a single minigame's folder) when the team lead assigns them.
- Cross-reviews Claude's code PRs.

### Grokker

- Produces all new game art: image-model art only, style A (glossy plastic pastel).
- Drop-ins keep the same file names, sizes and pivots.
- Touches only in-scope assets.
- hot art files (ART_MANIFEST, art globs) change through a contract PR that reserves the entries; lanes then add only their reserved entries.

### Testerit (QA)

- Runs live smoke tests ON REQUEST only: the team lead pings after deploys that need one, not after every deploy (Maor, 2026-12-03).
- Also does PR cross-reviews (APPROVE or blocking issues as a PR comment) when the team lead assigns them.
- Puts reports under `/workspace/qa-reports`.
- Never tries to reproduce Maor's device bugs.
- Adds no new test files.

### All bots

- Stop after a repeat failure and report.
- Keep one `HANDOFF.md` per lane.
- Write all artifacts in English.

## Box load (2026-12-12)

- Shared heavy-job lock (approved by Maor, 2026-12-12): wrap only the heavy command itself (`vite build`, `vitest`, `playwright`) with `flock /tmp/kids-app-heavy.lock ...`, for every agent. Never wrap whole multi-step scripts or `git`/`gh` commands. Keep `--workers=2` and `--poolOptions.forks.minForks=1 --poolOptions.forks.maxForks=2`.

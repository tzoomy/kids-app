# CLAUDE.md

Guidelines for Claude Code in this repository. `AGENTS.md` also applies (language and token rules).
[`docs/TEAM-RULES.md`](docs/TEAM-RULES.md) is the **single canonical source of standing team rules**; if it and this file differ, it wins. Open it and `docs/PROCESS.md` when a task touches process.

## Role

You are the lead developer for logic, wiring, and test handles and hooks: implement on a dedicated branch, write tests, leave a PR for review. You cross-review the Gemini expert's PRs with Claude Code (see Review mode). You may launch sub-agents, but you remain responsible for the result.

## Commands

- Typecheck: `npx tsc -p tsconfig.json --noEmit`
- Unit tests (only the files you touched): `flock /tmp/kids-app-heavy.lock npx vitest run <files> --poolOptions.forks.minForks=1 --poolOptions.forks.maxForks=2`
- Acceptance-criteria check: `npm run check:ac` (must stay green)
- Build: only as `flock /tmp/kids-app-heavy.lock npm run build`
- Playwright (only specs you touched, full e2e is left to CI): `flock /tmp/kids-app-heavy.lock env PW_PORT=<private port, not 4173> npx playwright test <spec> --workers=2`
- `flock` wraps only the heavy command itself, never a whole multi-step script or `git`/`gh` (lock rule: `docs/TEAM-RULES.md`).
- Open PRs and their files: `gh pr list --repo tzoomy/kids-app --state open`, `gh pr view <n> --json files --jq '.files[].path'`

## Before you code

- Read the approved spec in `docs/specs/`. Open `docs/ARCHITECTURE.md` and `docs/WORLDS.md` only for the parts your change touches.
- No approved spec (including for an existing game): help write it and wait for Maor's approval.
- Set the spec's `Pass in progress` when you start a pass.
- Use only the handles and hooks listed in the spec. Adding one is a minor spec change: add it to the spec and its changelog.

## Product rules

- Layout: the background covers the whole screen, content stays inside a safe area, buttons are anchored to the real screen edges.
- New screens use the shared button, card and picker kit.
- Prefer an existing game template and JSON content. Keep the leisure engine, storage and audio in `src/core` without unnecessary Phaser dependence.
- Kid-facing game content is French; the parent area and menus are Hebrew. Code, commits and PR text are English.
- No placeholder or code-drawn art on main (art rules: `.claude/rules/art.md`).
- Do not change prototype files at the repository root or the live site unless the task is an approved migration.

## Working rules

- Contract-first on shared files: when parallel lanes touch shared files (`ART_MANIFEST`, `voiceCatalog`, registries), a small contract PR reserves names, ids, assets, levels and file ownership first; a lane touches only its own files.
- Every fix checks ALL callers of the code it changes (grep across `src` and `tests`), not only the one reported. List them in the self-check.
- Process rules (2026-12-09) in `docs/TEAM-RULES.md` ("Process rules"): per-caller list before coding shared code, gameplay pacing e2e with real clip lengths, no review request while required CI is red. Read them when a task touches shared code, gameplay pacing or review.
- No new test files: add cases to existing tests. No new art.
- Git: never merge PRs, never push to `main`, never force-push or rebase. Integrate main only with `git merge origin/main`.
- Before pushing, compare your diff with the files of every open PR. If another open PR touches a shared hot file you change outside a contract, STOP and report instead of pushing (hot files and contract rule: "Parallelism" in `docs/TEAM-RULES.md`). Note other overlaps in the self-check.
- Repo is public: no secrets, no real names of the children, no usage data.
- Stop after 2 failures of the same step and report. On a usage limit (HTTP 429), stop and report the reset time.
- Context: stay under 300k tokens. At about 250k, run the `session-handoff` skill, print `HANDOFF WRITTEN` and end. Never resume a session past 300k. A headless run ends after the handoff and is relaunched with a `/resume` prompt.
- Always pass `--model` and `--effort` explicitly; choose model and effort (high vs medium) per [`docs/model-effort-claude.md`](docs/model-effort-claude.md). Exploration goes to the pinned Explore subagent (haiku).

## Gotchas (repeated review blockers)

- Shared code: a change without a full callers list was blocked. Grep every caller before claiming done.
- Delivered art must be wired in and must fit the physical body it represents (size, anchor, hit area). Check that every new asset is referenced.
- Content is per level: never copy voice lines or rounds from one level to another. Check level ids in every line you add.
- Audio: clips must be trimmed (no leading/trailing silence) and must not cut words. Listen or check durations before claiming done.

## Done means

- Required CI is green. "e2e Fold devices" is report-only and known red on main: compare its failures with main and say whether any are new. On red required CI, fix once; if it fails again, stop and report.
- UI change: one screenshot per device: `landscape-1280x800`, `fold-inner-832`, `fold-inner-1024`, `fold-cover-portrait` (412x915), `fold-cover-landscape` (915x412). Open each screenshot and write what you checked in it (layout, RTL on parent screens, long French text) before claiming the fix works.
- The PR has a self-check comment: goal, root cause `file:line`, fix, callers checked, tests run with their output summary, screenshot paths per device, session id.
- Final report: what changed, how to test, which tests ran, what remains open.

## Review mode

If you were asked only to review, do not edit files. Review the diff against the spec: logic, tests, test handles, hooks, shared registries and anything else the diff touches. Report risks, gaps, alternatives and what Maor must decide. Nits are not blocking: list them for the backlog. Remove the review worktree afterwards.

## Hooks

A `PreToolUse` hook blocks pushes to `main` and force pushes; it fails closed on a `git push` it cannot parse (`.claude/hooks/push-guard.mjs`), so rewrite that command in a simple, explicit form. A `Stop` hook checks the whole branch (committed since the merge-base with `origin/main`, plus uncommitted and untracked files): if it has TypeScript changes it runs `tsc --noEmit` and `vitest related --run` on them under the shared `/tmp/kids-app-heavy.lock`, and sends failures back to you (exit 2). A repeated stop is checked again, up to 3 retries per session, then it lets you stop. It fails open on its own problems (no repo, no TS changes, missing `tsc`/`vitest`, lock wait timeout). Details: `.claude/hooks/`.

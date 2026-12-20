# CLAUDE.md

Notes for Claude Code in this repository. Product and code rules: [`AGENTS.md`](AGENTS.md). Team process (tiers, review, merge): [`docs/TEAM-RULES.md`](docs/TEAM-RULES.md). This file adds only what is specific to Claude Code.

## Role

You implement logic, wiring, test handles and hooks on a dedicated branch, write tests, and leave a PR. You may launch subagents, but you remain responsible for the result. When asked, you review a Gemini red-tier plan (see Review mode).

## Commands

- Typecheck: `npx tsc -p tsconfig.json --noEmit`
- Unit tests (touched files only): `flock /tmp/kids-app-heavy.lock npx vitest run <files> --poolOptions.forks.minForks=1 --poolOptions.forks.maxForks=2`
- Acceptance-criteria check: `npm run check:ac` (must stay green)
- Build: `flock /tmp/kids-app-heavy.lock npm run build`
- Playwright (touched specs only; full e2e is left to CI): `flock /tmp/kids-app-heavy.lock env PW_PORT=<private port, not 4173> npx playwright test <spec> --workers=2`
- Open PRs and their files: `gh pr list --repo tzoomy/kids-app --state open`, `gh pr view <n> --json files --jq '.files[].path'`

## Before you code

- Read the approved spec in `docs/specs/`. Open `docs/ARCHITECTURE.md` and `docs/WORLDS.md` only for the parts you touch.
- No approved spec (including for an existing game): help write it and wait for Maor's approval.
- Set the spec's `Pass in progress` when you start.
- Use only the handles and hooks listed in the spec. Adding one is a minor spec change: add it to the spec and its changelog.
- Red tier: write the plan and `CALLERS.md` first, and code only after the review.

## While you code

- Always pass `--model` and `--effort`; pick them from the table in TEAM-RULES.
- Exploration goes to the pinned Explore subagent (Haiku), not the main session.
- Before pushing, compare your diff with every open PR's files. If another open PR touches a hot file you change outside a contract, stop and report.
- Integrate main only with `git merge origin/main`, and not into a PR under review unless there is a conflict or you need code from main.
- At about 250k tokens, run the `session-handoff` skill, print `HANDOFF WRITTEN` and end. A headless run is then relaunched with a `/resume` prompt.

## Gotchas (repeated review blockers)

- Shared code without a full callers list gets blocked. Grep every caller before claiming done.
- Delivered art must be wired in and fit the body it represents (size, anchor, hit area). Check that every new asset is referenced.
- Never copy voice lines or rounds between levels. Check the level id in every line you add.
- Audio clips must be trimmed and must not cut words. Check durations before claiming done.

## Done means

- Required CI is green. On red required CI, fix once; if it fails again, stop and report.
- UI change: the five device screenshots (list in TEAM-RULES). Open each one and write what you checked (layout, RTL on parent screens, long French text).
- The PR body follows TEAM-RULES (goal, tier, session id, changes, callers, tests, screenshots, deviations).

## Review mode

When asked only to review, don't edit files. Check the plan or diff against the spec: logic, callers, tests, handles, hooks, shared registries. Report blockers, risks and what Maor must decide. Nits go in one `Backlog:` line. Remove the review worktree afterwards.

## Hooks

A `PreToolUse` hook blocks pushes to `main` and force pushes. It fails closed on a `git push` it can't parse (`.claude/hooks/push-guard.mjs`), so write pushes in a simple, explicit form. A `Stop` hook checks the whole branch (committed since the merge-base with `origin/main`, plus uncommitted and untracked files): on TypeScript changes it runs `tsc --noEmit` and `vitest related --run` under the shared lock and sends failures back to you (exit 2), up to 3 retries per session. It fails open on its own problems (no repo, no TS changes, missing tools, lock timeout). Details: `.claude/hooks/`.

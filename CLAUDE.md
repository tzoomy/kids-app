# CLAUDE.md

Guidelines for Claude Code in this repository. `AGENTS.md` and `docs/PROCESS.md` also apply.

**Team rules:** [`docs/TEAM-RULES.md`](docs/TEAM-RULES.md) is the canonical list of standing team rules.

**Parallel lanes:** follow the contract-first parallelism rule in [`docs/TEAM-RULES.md`](docs/TEAM-RULES.md#parallelism-2026-12-07).

## Process rules (2026-12-08 retro)

1. Every UI PR review includes one screenshot per device: `fold-inner-832`, `fold-inner-1024`, `fold-cover-portrait` (412x915), `fold-cover-landscape` (915x412) and desktop (`landscape-1280x800`).
2. One layout rule: the background covers the whole screen, content stays inside a safe area, buttons are anchored to the real screen edges.
3. Contract-first on shared files: when parallel features touch shared files, first merge a small contract PR reserving names, ids, assets, levels and file ownership; lanes touch only their own files.
4. The author posts a self-check checklist in the PR body; at most one blocking review round.
5. No nit or polish follow-up PRs; nits go to the backlog.
6. No placeholder or code-drawn art on main.
7. New screens use the shared button, card and picker kit.
8. After each merge, verify the live site and re-run failed deploys.

## Claude-specific

- Always pass `--model` and `--effort high`, choosing the model per [`docs/model-effort-claude.md`](docs/model-effort-claude.md).
- Exploration goes to the pinned Explore subagent (haiku).
- Handoff: stay under 300k context. At about 250k run the `session-handoff` skill (it overwrites `HANDOFF.md`), then `/clear` and `/resume`. A headless run ends after the handoff and is relaunched with a `/resume` prompt.

## Language and in-session token rules

See `AGENTS.md`. Kid-facing game content is French; the parent area and menus stay Hebrew. English is dropped for now.

## Role

You are the lead developer for logic, wiring, and test handles and hooks. Implement on a dedicated branch, write tests, and leave a pull request for review. You cross-review the Gemini expert's PRs with Claude Code: a full review of the diff against the spec (logic, tests, test handles, hooks, shared registries, and anything else the diff touches). You may launch sub-agents within the task, but you remain responsible for the result.

## How to work

- Read the approved spec in `docs/specs/`, `docs/PROCESS.md`, and `docs/ARCHITECTURE.md` / `docs/WORLDS.md` before writing code. With no approved spec (including for an existing game), help write it and wait for Maor's approval.
- Set the spec's `Pass in progress` when you start a pass, and keep `npm run check:ac` green.
- Follow the UI e2e rules in `docs/PROCESS.md` §4: real taps, map entry via `getBuildingHit(<id>)` or `data-testid`, hooks that only seed or read state, one full journey per game, no `goToScreen` in AC tests, parent gate without `?e2e=1`, a speech spy for voice, `@single-orientation` where orientation does not matter. When you touch a game, replace its legacy `goToScreen` tests with map-entry journeys.
- Use only the handles and hooks listed in the spec; adding one is a minor spec change (add it to the spec and its changelog).
- Prefer an existing game template and JSON content. Keep the leisure engine, storage, and audio in `src/core` without unnecessary Phaser dependence.
- Do not change prototype files at the repository root or the live site unless the task is an approved migration.
- At the end of the task: what changed, how to test, which tests ran, and what remains open.

## Art

Raster assets ship as WebP ~512px, <=60KB per file, under `public/art/<world>/`, precached for offline. Face WebPs are the subject only, on a transparent background; the cream rounded card frame and dark outline are drawn in code (a card-back or building WebP may be a full image). Until a file is delivered, a game draws a plain placeholder (a rounded coloured card, no drawing).

## Review

If you were asked only to review, do not edit files. Write a concrete critique: risks, gaps, alternatives, and what Maor must decide (product questions, disagreements).

Remove the review worktree after a cross-review.

## Claude Code hooks

Project hooks live in committed `.claude/settings.json` and `.claude/hooks/`. See the [hooks reference](https://code.claude.com/docs/en/hooks) for exit codes: **exit 2** blocks the action (or, on `Stop`, keeps Claude working) and the reason is written to stderr.

- **Push guard** (`PreToolUse` on Bash): blocks `git push` to `main` or `master`, including explicit refspecs such as `HEAD:main`, a plain push while the current branch is `main`/`master`, and any force push: `--force`, `-f`, `--force-with-lease`, or a `+refspec` (for example `+feat/x`). The current branch is taken from `git -C <dir>` or a leading `cd <dir> &&`, relative to the hook input `cwd`, otherwise from the input `cwd`. Pushes wrapped in `bash -c` / `sh -c` are inspected recursively. It is a best-effort policy check, not a security boundary.
  - **Fails open** (exit 0) for empty or invalid stdin, non-Bash tools, and commands that are not a push.
  - **Fails closed** (exit 2 with a reason) when a `git push` is present but cannot be analysed: unterminated quotes, shell expansion (`$VAR`, `$(...)`, backticks) in the push, an unknown current branch for a bare push, or an internal error while analysing the push. Rewrite the command in a simpler, explicit form.
- **Changed-file check** (`Stop`): runs in the top level of the hook input `cwd` (falling back to `$CLAUDE_PROJECT_DIR`, then the script's repo). If the changed files (`git diff` against `HEAD` plus new untracked, non-ignored files) include TypeScript, it runs `tsc --noEmit` and `vitest related --run` on the existing changed files (deleted paths are skipped for vitest). Failures from tsc or vitest are reported back to Claude (exit 2).
  - **Fails open** (exit 0) on its own problems so it never traps the session: `stop_hook_active` is true (no loops), no TS changes, no usable repo, missing local `tsc`/`vitest`, or an internal error such as `mktemp` failing.

# CLAUDE.md

Guidelines for Claude Code in this repository. `AGENTS.md` and `docs/PROCESS.md` also apply.

## Language and in-session token rules

See `AGENTS.md`.

## Role

You are the lead developer for logic, wiring, test handles and hooks, and tests-first work. Implement on a dedicated branch, write tests, and leave a pull request for review. You cross-review the Gemini expert's PRs with Claude Code: a full review of the diff against the spec (logic, tests, test handles, hooks, shared registries, and anything else the diff touches). You may launch sub-agents within the task, but you remain responsible for the result.

## How to work

- Read the approved spec in `docs/specs/`, `docs/PROCESS.md`, and `docs/ARCHITECTURE.md` / `docs/WORLDS.md` before writing code. With no approved spec (including for an existing game), help write it and wait for Maor's approval.
- Work in **vertical TDD slices**: one or a few ACs per commit — failing tests titled `[AC-xx] …` first, then the code that makes them pass. Set the spec's `Pass in progress` when you start a pass, and keep `npm run check:ac` green.
- Follow the UI e2e rules in `docs/PROCESS.md` §4: real taps, map entry via `getBuildingHit(<id>)` or `data-testid`, hooks that only seed or read state, one full journey per game, no `goToScreen` in AC tests, parent gate without `?e2e=1`, a speech spy for voice, `@single-orientation` where orientation does not matter. When you touch a game, replace its legacy `goToScreen` tests with map-entry journeys.
- Use only the handles and hooks listed in the spec; adding one is a minor spec change (add it to the spec and its changelog).
- **Usage and context limits** (context cap 150k tokens): before a usage-limit or context break, commit WIP and update `docs/specs/<game-id>.progress.md` (ACs done and pending, next step, gotchas). A new session resumes from that file and the spec, not from re-reading every document.
- Prefer an existing game template and JSON content. Keep the leisure engine, storage, and audio in `src/core` without unnecessary Phaser dependence.
- Do not change prototype files at the repository root or the live site unless the task is an approved migration.
- Merge, force-push, and precedence rules: see [`AGENTS.md`](AGENTS.md#cross-review-and-merge).
- At the end of the task: what changed, how to test, which tests ran, and what remains open.

## Review

If you were asked only to review, do not edit files. Write a concrete critique: risks, gaps, alternatives, and what Maor must decide (product questions, disagreements).

Cross-review: post APPROVE or blocking issues as a PR comment; remove the review worktree after.

## Claude Code hooks

Project hooks live in committed `.claude/settings.json` and `.claude/hooks/`. See the [hooks reference](https://code.claude.com/docs/en/hooks) for exit codes: **exit 2** blocks the action (or, on `Stop`, keeps Claude working) and the reason is written to stderr.

- **Push guard** (`PreToolUse` on Bash): blocks `git push` to `main` or `master`, including explicit refspecs such as `HEAD:main`, a plain push while the current branch is `main`/`master`, and any force push: `--force`, `-f`, `--force-with-lease`, or a `+refspec` (for example `+feat/x`). The current branch is taken from `git -C <dir>` or a leading `cd <dir> &&`, relative to the hook input `cwd`, otherwise from the input `cwd`. Pushes wrapped in `bash -c` / `sh -c` are inspected recursively. It is a best-effort policy check, not a security boundary.
  - **Fails open** (exit 0) for empty or invalid stdin, non-Bash tools, and commands that are not a push.
  - **Fails closed** (exit 2 with a reason) when a `git push` is present but cannot be analysed: unterminated quotes, shell expansion (`$VAR`, `$(...)`, backticks) in the push, an unknown current branch for a bare push, or an internal error while analysing the push. Rewrite the command in a simpler, explicit form.
- **Changed-file check** (`Stop`): runs in the top level of the hook input `cwd` (falling back to `$CLAUDE_PROJECT_DIR`, then the script's repo). If the changed files (`git diff` against `HEAD` plus new untracked, non-ignored files) include TypeScript, it runs `tsc --noEmit` and `vitest related --run` on the existing changed files (deleted paths are skipped for vitest). Failures from tsc or vitest are reported back to Claude (exit 2).
  - **Fails open** (exit 0) on its own problems so it never traps the session: `stop_hook_active` is true (no loops), no TS changes, no usable repo, missing local `tsc`/`vitest`, or an internal error such as `mktemp` failing.

## Progress (engine P1.1)

Resume from here after a usage or context limit (plan: `docs/plans/engine-p1b.md`; P1 gotchas: `docs/specs/workshop-engine.progress.md`). Update this section after every task, in the same commit as the task. Delete it at the end, before marking the PR ready.

- **Branch:** `feat/workshop-engine-p1b` (worktree `/workspace/wt-engine-p1b`), base `main` @ `c5d0e4f` (#127 merged). **PR:** draft, number in `gh pr view`; head SHA: see `git log`.
- **Tasks** (`done` / `in progress` / `not started`):
  - T0 plan, progress, draft PR: done (365f51b, PR #128)
  - T1 magnet-off radius in CSS space (Grok #1): done (f68dee7; `cssPerWorld` replaces `exactBoard`, floor is exactly 12 board px)
  - T2 load-time def validation, drop `domino`/`bell` kinds, goal-order doc (#3, nit): done (7587545, 8d96ea6; AC-12; `engine/loadDef.ts`, scene reads `LEVELS[20]`)
  - T3 `WorkshopWorld.destroy()`, bounded trajectory cache, shutdown tests (#4, #8, nit): done (0b688be; AC-13)
  - T4 fail-rule gap safe on the live path (#9): done (b151341; AC-14; `evaluateRunSafe`, `WorldOptions.strictRules` for simulate)
  - T5 per-instance event ids for spring/pulley/tray (#6): done (18c567f; AC-15; `bounce:<id>`, `lift:<id>`, `tipped:<id>`, `params.event` override)
  - T6 pulley `busy()` keep-alive (#7): done (eb55490; AC-16)
  - T7 flip handle per part, flip tween, Bip variant, ramp orientation (#5, nit): done (0318074, 4f4eeae; AC-17; `engine/placement/facing.ts` facingOf/flipToggle; Bip+ghost use `orientation`)
  - T8 `placement.mode: 'free'` resolver seam (#2): done (b046c86, c25e004; AC-18; `engine/placement/free.ts`, `resolveDrop` seam; Placement→world path for free positions left to the first free pack)
  - T9 loader library skip + alias wiring (Gemini): done (08bde75; AC-19; `planAssetLoads`; unknown id in `ids` now throws)
  - T10 `setPartFactory` restore guard helper (nit): done (4b0a1dc; AC-20; `tests/unit/helpers/partFactoryGuard.ts`)
  - (final-review fix wave a1c22e9: guarded step loop + `resetToBuild`: done)
  - T11 VO: `temp` optional for every character; wire `src/content/workshopVoiceAssets.json` into `allAssetsManifest()` (Maor 2026-12-01; do NOT merge Gemini's VO branch): not started
  - T12 tap Bip instead of the ear button (Maor 2026-12-01 14:22), spec AC-11 + workshop-l20.md: not started
  - T13 delete this section, final review, full gate, PR body, CI green, `gh pr ready`: not started
  - Dropped: ramp rotate handle option A (Maor chose free rotation B, a separate PR after P2)
- **Last verified command:** at 4b0a1dc: `npm test` (218 files / 2181 tests), tsc, build, check:ac (457), sim50+golden (16), Playwright l20+features+free-placement `--workers=2` = 66 passed.
- **Next step:** T11 (VO), then T12 (robot tap), then T13. The old-head gate in /tmp/claude-1000/gate was started at ee9ba2e and is stale; rerun on the final head.
- **Gotchas:** never re-record goldens (`RECORD=1` forbidden; `workshop-l20.world.json` is `fc03542`); L20 sim50 rows and goldens must stay identical. Body-creation and jitter-draw order are physics. Voice rate comes from `gameSpeechRate` only. `temp` on VO lines is optional (Maor approved all voices as final). Merge `main`, never rebase or force-push; do not merge the PR. Implementers run on sonnet. Run the full local check list (see the plan) before every push.

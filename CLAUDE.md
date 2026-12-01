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

## Progress (home H1)

Resume from here after a usage or context limit (plan: `docs/plans/home-h1.md`; spec: `docs/specs/home-workshop.md`; SDD ledger: `.superpowers/sdd/home-h1/progress.md`, git-ignored). Update after every task, in the same commit. Delete this section after the merge.

- **Branch:** `feat/home-workshop` (clone `/workspace/wt-home-h1`), base `main` @ `c5d0e4f` + media merge `a719611` (cad1295). **PR:** #129 (draft). Head: see `git log`.
- **Tasks:** T0 plan/spec/progress: done (fa2338a) · T1 navigation core: done (63ae8bd) · T2 workshop chrome + door: done (341b7d1; tap zone clipped to y >= 352) · T3 games room re-skin: done (a532fa6) · T4 learning time: done (b9dd7cc) · T5 e2e helpers + migration: in progress (affected specs) · T6 new H1 e2e + Pass 1: in progress (specs written) · T7 docs: done (5c31242), screenshots: not started · T8 verify/review/CI/ready: not started
- **Last verified command:** `npx vitest run` 219 files / 2148 tests; `tsc --noEmit` clean; `npm run check:ac` 459 covered.
- **Next step:** finish the affected Playwright run (`playwright.h1t5.config.ts`, port 4573, local only), commit T5+T6, push; screenshots; whole-branch review.
- **Gotchas:** do not edit `eggAssetLoader.ts`, `assets.ts`, `MysteryEggBuildScene.ts`, `workshop/**` (P1.1 #128). `gamesDoor` is LAST in `EggTarget`. No `RECORD=1`. Merge `origin/main` when #128 lands (merge commit). Local e2e: `wt-engine-p1b` serves its own preview on port 4173, and the default `playwright.config.ts` would reuse it (wrong app). Use the git-excluded `playwright.h1t5.config.ts` (port 4573; it builds first) and never run `npm run build` while it serves `dist`. Do not run the full suite again unless asked; affected specs only.

## Claude Code hooks

Project hooks live in committed `.claude/settings.json` and `.claude/hooks/`. See the [hooks reference](https://code.claude.com/docs/en/hooks) for exit codes: **exit 2** blocks the action (or, on `Stop`, keeps Claude working) and the reason is written to stderr.

- **Push guard** (`PreToolUse` on Bash): blocks `git push` to `main` or `master`, including explicit refspecs such as `HEAD:main`, a plain push while the current branch is `main`/`master`, and any force push: `--force`, `-f`, `--force-with-lease`, or a `+refspec` (for example `+feat/x`). The current branch is taken from `git -C <dir>` or a leading `cd <dir> &&`, relative to the hook input `cwd`, otherwise from the input `cwd`. Pushes wrapped in `bash -c` / `sh -c` are inspected recursively. It is a best-effort policy check, not a security boundary.
  - **Fails open** (exit 0) for empty or invalid stdin, non-Bash tools, and commands that are not a push.
  - **Fails closed** (exit 2 with a reason) when a `git push` is present but cannot be analysed: unterminated quotes, shell expansion (`$VAR`, `$(...)`, backticks) in the push, an unknown current branch for a bare push, or an internal error while analysing the push. Rewrite the command in a simpler, explicit form.
- **Changed-file check** (`Stop`): runs in the top level of the hook input `cwd` (falling back to `$CLAUDE_PROJECT_DIR`, then the script's repo). If the changed files (`git diff` against `HEAD` plus new untracked, non-ignored files) include TypeScript, it runs `tsc --noEmit` and `vitest related --run` on the existing changed files (deleted paths are skipped for vitest). Failures from tsc or vitest are reported back to Claude (exit 2).
  - **Fails open** (exit 0) on its own problems so it never traps the session: `stop_hook_active` is true (no loops), no TS changes, no usable repo, missing local `tsc`/`vitest`, or an internal error such as `mktemp` failing.

## Progress (engine P1)

Resume from here after a usage or context limit (plan: `docs/plans/engine-p1.md`; gotchas: `docs/specs/workshop-engine.progress.md`). Update this section after every task, in the same commit as the task.

- **Branch:** `feat/workshop-engine-p1` (worktree `/workspace/wt-engine-p1`), base `main` @ `fc03542`. **PR:** #127 (draft until CI is green); head SHA: see `git log`.
- **Tasks** (`done` / `in progress` / `not started`):
  - T0 plan, progress, spec shell: done (84f616e)
  - T1 goldens at fc03542: done (a27e0a0; AC-03/04/11 rows in the spec)
  - T2 LevelDef schema: done (b42cb11; AC-01)
  - T3 material table: done (b6607f3; AC-02)
  - T4 WorkshopWorld core: done (e36b0dc; AC-10 world half; result/reason + goal emission deferred to T6/T7)
  - T5 part factories A (L20 kinds): done (2e61bcb; AC-02; dominoRow needs insertAt: 2; lever bell/release targets not implemented)
  - T6 L20 def + golden equality: done (5bc961d; WorkshopWorld(l20) == fc03542 golden on all 31 world rows; AC-03)
  - T7 rules, simulate, sim50 on the engine: done (1fb0812; AC-06; AC-04 on engine)
  - T7b magnet-off inclusive-boundary rounding (L20, QA 2026-12-01): done (aa4b397; EXACT_EPSILON_BOARD 0.5 in `resolveL20Drop`; T13/T14 must carry it into `engine/placement/sockets.ts`)
  - T8 part factories B (all notes-sim ports) + lever bell/release targets: done (4a1d7b0; AC-05; pulley run-end limitation documented, packs L16/L19 must sim it)
  - T9 trajectory, break point, resolver isolation: done (bf3535f; AC-09, engine AC-11)
  - T10 hints: done (b327b94; engine/hints.ts, l20-fail-plan hook; no l20-next-needed fallback needed; T13 must pass `variant` in part states)
  - T11 VO registry + voice-chain player: done (addc39e; AC-07; T13 carries listed in the SDD ledger: cancel points, id-based playChain for hook output, rate override, catch unknown keys)
  - T12 art registry extensions: done (5b04756; AC-08; library manifest empty; loader LIBRARY skip + alias wiring left to the first pack)
  - T13a scene uses the engine (WorkshopWorld, engine trajectory/breakPoint/hints/sockets, voice player; same class/key/file): done (1bbcc3c; e2e unedited: 93 passed + 3 load flakes that pass alone)
  - T13b generic WorkshopScene base + thin WorkshopL20Scene, `[AC-10]` scene test: done (b41c423; WorkshopScene.ts 1081 lines, WorkshopL20Scene.ts 803; hooks l20-win-finale/l20-info registered; real def passes parseLevelDef cross-checks)
  - T14 delete L20-only modules, docs: done (e1e0031; l20Level -> levels/l20.constants.ts, l20Touch -> engine/placement/touch.ts, docs/workshop-level-authoring.md; partsA records fixture replaces live L20World comparison)
  - T15 Gemini nits (e2e baseURL, main.ts startScene): done (eeacd1e; the registry re-set was redundant and is removed)
  - T16 verify (full local Playwright e2e done), code review done (no Critical; minors fixed in 63431b4), PR body written, CI green, `gh pr ready` done: done
- **Last verified command:** at 63431b4+: `npm test` (213 files / 2116 tests), `tsc --noEmit`, `npm run build`, `npm run check:ac` (448), L20 sim50 (rows identical: 50/50 median 6.17 / 6.25 s, wrong rows 0/50); full `npx playwright test --workers=2` = 608 passed, 7 load flakes (unrelated games + workshop-features :231/:304) all pass alone with `--workers=1` (`--last-failed`).
- **Next step:** PR #127 is READY (CI green on 4c5f914: test-and-build pass, e2e pass). Waiting for the cross-review and the team lead; do not merge from here. After the merge delete this whole section (the durable notes live in `docs/specs/workshop-engine.progress.md`).
- **Gotchas:** the golden JSON (`tests/unit/__golden__/workshop-l20.world.json`, `recordedAt: fc03542`) must never be re-recorded after a refactor (`RECORD=1` only at fc03542 behaviour). Every golden run ends at the 960-step timeout (pinned). Goldens MUST come from `fc03542` code before any refactor. Body-creation and jitter-draw order are physics. Voice rate comes from `gameSpeechRate` / `VOICE_RATE_BY_SPEED` only. New moustache/bruno/grandpere VO entries need `temp: true`. Merge `main`, never rebase or force-push; do not merge the PR. Run the full local check list before every push.

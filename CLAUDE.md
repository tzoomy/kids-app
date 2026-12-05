# CLAUDE.md

Guidelines for Claude Code in this repository. `AGENTS.md` and `docs/PROCESS.md` also apply.

## Language and in-session token rules

See `AGENTS.md`. Kid-facing game content is French; the parent area and menus stay Hebrew. English is dropped for now.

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

## Art

All art is image-model generated (Gemini/Grok); never hand-coded SVG/vector art. Raster assets ship as WebP ~512px, <=60KB per file, under `public/art/<world>/`, precached for offline. Face WebPs are the subject only, on a transparent background; the cream rounded card frame and dark outline are drawn in code (a card-back or building WebP may be a full image). Until a file is delivered, a game draws a plain placeholder (a rounded coloured card, no drawing).

## Review

If you were asked only to review, do not edit files. Write a concrete critique: risks, gaps, alternatives, and what Maor must decide (product questions, disagreements).

Cross-review: post APPROVE or blocking issues as a PR comment; remove the review worktree after.

## Progress (home H1)

Resume from here after a usage or context limit (plan: `docs/plans/home-h1.md`; spec: `docs/specs/home-workshop.md`; SDD ledger: `.superpowers/sdd/home-h1/progress.md`, git-ignored). Update after every task, in the same commit. Delete this section after the merge.

- **Branch:** `feat/home-workshop` (clone `/workspace/wt-home-h1`), base `main` @ `c5d0e4f` + media merge `a719611` (cad1295). **PR:** #129 (draft). Head: see `git log`.
- **Tasks:** T0–T7 done; merge main #128 (48568d7); review fixes (59fc3f5); screenshots (de894e0); **P** workshop level progression per profile + parent-pill CI flake fix: done (this commit) · T8 CI/ready: in progress
- **Last verified command:** `npx vitest run` 227 files / 2250 tests; tsc clean; build OK; check:ac 474; affected Playwright (h1t5, --workers=2) 162 passed + 1 parent-tap failure, fixed (one mouse.click) and re-run: home-workshop.parent + progression passed (--workers=2, --repeat-each=2). The 3 s parent hold and its specs were later dropped (#138): the parent button is a tap that opens the math gate, then settings.
- **Next step:** watch CI on the new head; `gh pr ready 129` only when green (a landscape flake: `gh run rerun --failed` once; the parent button is a tap -> math gate -> settings, there is no hold). Do not merge.
- **Gotchas:** do not edit `eggAssetLoader.ts`, `assets.ts`, `MysteryEggBuildScene.ts`, `workshop/**` (P1.1 #128). `gamesDoor` is LAST in `EggTarget`. No `RECORD=1`. Merge `origin/main` when #128 lands (merge commit). Local e2e: `wt-engine-p1b` serves its own preview on port 4173, and the default `playwright.config.ts` would reuse it (wrong app). Use the git-excluded `playwright.h1t5.config.ts` (port 4573; it builds first) and never run `npm run build` while it serves `dist`. Do not run the full suite again unless asked; affected specs only. Workshop level progression: `workshopLevel` (additive field of the per-profile v2 save `kids-app-mystery-egg:<profileId>`), `src/games/mysteryEgg/workshopLevels.ts`; available levels = L1 + `PREVIEW_LEVELS`. Presses on the workshop parent pill in e2e: `waitForMainThreadQuiet` first, then ONE `mouse.click` for a short press.

## Progress (home H2)

Resume from here after a usage or context limit (plan: `docs/plans/home-h2.md`; spec: `docs/specs/home-h2.md`). Update after every task, in the same commit. Delete this section after the merge.

- **Branch:** `feat/home-chrome-kit` (clone `/workspace/wt-home-h2`), base `main` @ `fa07d74` (#129). **PR:** see `gh pr list --head feat/home-chrome-kit` (draft until CI is green).
- **Tasks:** docs, T1–T6 done (registry, pure kit, HUD wrapping, overlay, Shadow Match migration, e2e); whole-branch review done, Important findings fixed (chip row clear of back via `is-kit`; hint floor + intro/cue replay) · T7: PR body, CI green, `gh pr ready 134` pending.
- **Last verified command:** `npx vitest run` 232 files / 2308 tests; tsc clean; build OK; check:ac 489; affected Playwright (port 4593, `--workers=2`) green (see PR body).
- **Next step:** watch CI on the new head; `gh pr ready 134` only when green (`gh run rerun --failed` once for a known flake). Do not merge. The parent-hold stall fix was dropped from H2 (separate PR).
- **Gotchas:** subagents on sonnet only (P2 #130 has priority on the cap). Local e2e only with the git-excluded `playwright.h2.config.ts` (port 4593, builds first; never `npm run build` while it serves `dist`). No `RECORD=1`. Do not add `vo-fr-ws-l20-one-bell` anywhere. No placeholder audio and no new media: a missing hint clip means wiggle only, no console output. Catalog has 19 games, the brief says 20: registered 19, flagged. Back = top-left, Bip = bottom-right. Unmigrated games keep `hud-help`; migrate only Shadow Match.

## Claude Code hooks

Project hooks live in committed `.claude/settings.json` and `.claude/hooks/`. See the [hooks reference](https://code.claude.com/docs/en/hooks) for exit codes: **exit 2** blocks the action (or, on `Stop`, keeps Claude working) and the reason is written to stderr.

- **Push guard** (`PreToolUse` on Bash): blocks `git push` to `main` or `master`, including explicit refspecs such as `HEAD:main`, a plain push while the current branch is `main`/`master`, and any force push: `--force`, `-f`, `--force-with-lease`, or a `+refspec` (for example `+feat/x`). The current branch is taken from `git -C <dir>` or a leading `cd <dir> &&`, relative to the hook input `cwd`, otherwise from the input `cwd`. Pushes wrapped in `bash -c` / `sh -c` are inspected recursively. It is a best-effort policy check, not a security boundary.
  - **Fails open** (exit 0) for empty or invalid stdin, non-Bash tools, and commands that are not a push.
  - **Fails closed** (exit 2 with a reason) when a `git push` is present but cannot be analysed: unterminated quotes, shell expansion (`$VAR`, `$(...)`, backticks) in the push, an unknown current branch for a bare push, or an internal error while analysing the push. Rewrite the command in a simpler, explicit form.
- **Changed-file check** (`Stop`): runs in the top level of the hook input `cwd` (falling back to `$CLAUDE_PROJECT_DIR`, then the script's repo). If the changed files (`git diff` against `HEAD` plus new untracked, non-ignored files) include TypeScript, it runs `tsc --noEmit` and `vitest related --run` on the existing changed files (deleted paths are skipped for vitest). Failures from tsc or vitest are reported back to Claude (exit 2).
  - **Fails open** (exit 0) on its own problems so it never traps the session: `stop_hook_active` is true (no loops), no TS changes, no usable repo, missing local `tsc`/`vitest`, or an internal error such as `mktemp` failing.

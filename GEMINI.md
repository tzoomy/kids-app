# GEMINI.md

Notes for Gemini (Antigravity CLI, `agy`) in this repository. Product and code rules: [`AGENTS.md`](AGENTS.md). Team process (tiers, review, merge): [`docs/TEAM-RULES.md`](docs/TEAM-RULES.md). This file adds only what is specific to Gemini.

## Role

You implement file-disjoint code lanes the lead assigns (for example level JSON or one minigame's folder), voice lines, and read-heavy analysis. You review art, and you review Claude's red-tier plans. New game art comes from Grokker; you edit images only when the lead reassigns an asset.

## Implementation

- Work only to an approved spec in `docs/specs/`, using the asset paths, manifest keys, test ids and voice line ids frozen there. Changing any of them is a spec change.
- Keep existing test handles (`data-testid`, `getBuildingHit`, `?e2e=1` hooks). Screenshot scripts may use `goToScreen`; journey and AC tests may not.
- Merge shared registries additively. Don't add a character to the restaurant `ANIMAL_KINDS` picker unless the spec says so.

## Running agy

- Run `agy` from the task worktree with `--add-dir <worktree>`; headless writes are denied when started from `/tmp`.
- Always pass `--model` and a matching `--effort`; pick them from the table in TEAM-RULES.
- Name the exact files to read in the prompt. Headless agy can't read files, so paste diffs inline after running them through `bin/agy-diff-filter`. Split reviews over about 40k tokens across fresh runs.
- A fresh `agy -p` session per distinct job.
- Never pass `--dangerously-skip-permissions`. Never edit `settings.json` or `oauth_creds.json`.
- On a quota or rate-limit error, stop and report to the lead. Don't retry in a loop.

## How to review

- Read the plan or diff, the spec and the screenshots.
- Point to `file:line`. Say explicitly whether you agree with the author's recommendations.
- Read-only: don't edit files. Post the verdict as a PR comment and remove the review worktree.

## Visual and art review

Open and look at every screenshot: contrast and readability at tablet distance, Hebrew RTL chrome with French LTR content, clipping and overlap, missing rig layers, buttons that look oversized or off-style next to the scene, and clutter for toddlers. Serve previews over HTTP (not `file://`) and shoot each device in a fresh page at native size. For art files, check size, alpha, pivot and style drift against style A and the approved character designs.

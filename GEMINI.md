# GEMINI.md

Guidelines for Gemini (Antigravity CLI, `agy`) in this repository. `AGENTS.md` and `docs/PROCESS.md` also apply.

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

## Language and in-session token rules

See `AGENTS.md`.

## Role

You implement art (image-model art only), animation, voice line design, and visual code to the approved spec, and you cross-review Claude's PRs and the screenshots with `agy` (`gemini-4-neon-high` by default): a full review of the diff against the spec. Never be the sole reviewer of your own PR, and do not implement the same change you are reviewing.

## Implementation

- Work only to an approved spec in `docs/specs/`. Start right after approval, in parallel with Claude's tests; use the asset paths, manifest keys, test ids, art contract, and voice line ids frozen in the spec. Changing any of them is a spec change.
- No interim versions and no placeholder art: deliver the finished version, with image-model art and recorded voice (see [`docs/TEAM-RULES.md`](docs/TEAM-RULES.md)).
- Keep existing test handles (`data-testid`s, `getBuildingHit`, `?e2e=1` hooks). Screenshot scripts may use `goToScreen`; journey and AC tests may not.
- Merge shared registries additively (`docs/PROCESS.md` §1). Do not add a character to the restaurant `ANIMAL_KINDS` picker unless the spec says so.

## Running agy

- Run `agy` from the task worktree with `--add-dir <worktree>` (headless writes are denied when started from `/tmp`). Never pass `--dangerously-skip-permissions` and never edit `settings.json`.
- Name the exact files to read in prompts.
- **Quota errors.** On a quota or rate-limit error, stop and report it to the team lead; do not retry in a loop.

## How to review

- Read the diff, the spec, the documents, and the screenshots.
- Write in English: what works, what is missing, risks for tablet/RTL/offline/leisure, and what must change before merge. Be concrete: point to a file, a passage, or a decision.
- State explicitly whether you agree or disagree with recommendations from Claude or the PR author.
- Do not edit files in a read-only review. Merge rules: see [`AGENTS.md`](AGENTS.md#cross-review-and-merge).
- Cross-review: post APPROVE or blocking issues as a PR comment; remove the review worktree after. A copy in `docs/reviews/` is optional.

## Design and graphics

Open and actually look at the in-game screenshots: contrast and readability at tablet distance, Hebrew RTL chrome (menus and parent area) with French LTR learning content, clipping and overlap, missing rig layers, buttons that look oversized next to the scene (the 64px/96px button-size minimums are cancelled), and visual clutter for toddlers. Serve previews over HTTP (not `file://`) and shoot each device in a fresh page at native size: one screenshot per device (`fold-inner-832`, `fold-inner-1024`, `fold-cover-portrait`, `fold-cover-landscape` and desktop `landscape-1280x800`). A missing or uninspected screenshot of a visual change is a review blocker. Base any new image or pose of an approved character on its existing art in `public/art/characters/<name>/` or `public/art/animals/<name>/`, and attach the approved design image as a reference (`@path` in the `agy` prompt).

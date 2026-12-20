# Development process

Status: **approved** (v2, with the owner's decisions of 2026-11-12). Updated for team rules v2 ([`docs/TEAM-RULES.md`](TEAM-RULES.md), Switchover Phase 2, 2026-12-20): risk tiers, review by tier, and the team roles below follow that file, which wins if the two differ. Every agent follows this cycle for every new game or feature and for every fix to a game. The spec is the source of truth.

Direction for worlds and architecture stays in `docs/WORLDS.md` and `docs/ARCHITECTURE.md`; tools and how to run the agents are in `docs/TEAM.md`. Precedence between these files, and the merge and force-push rules, are in [`docs/TEAM-RULES.md`](TEAM-RULES.md). The game spec template is `docs/specs/TEMPLATE.md`.

## Approval labels

Two labels mark something Maor has not approved; use only these in new and edited text:

- `Status: **draft — pending owner approval**` on a spec (or other document) that is not approved yet.
- `**Open decision for the owner:**` on a single undecided item.

Older direction documents (`docs/ARCHITECTURE.md`, `docs/WORLDS.md`) still say **proposal — pending owner approval**; treat that like an open decision. Do not treat any of these as approved.

One label marks an item Maor has resolved:

- `**Decided by the owner (YYYY-MM-DD):**` on a single resolved item. When Maor decides an open item, change `**Open decision for the owner:**` in place to this label with the decision date, keep the item's text (reworded only to state the decision), and add a line under the spec's `## Changelog`.

## 1. Team, roles, and branches

Approved by Maor on 2026-11-11.

| Who | Role |
|---|---|
| Shatsi (team lead) | Writes briefs (and specs with Claude or Gemini), assigns lanes, approves plans within Maor's goals, may raise a PR's tier, and merges per [`docs/TEAM-RULES.md`](TEAM-RULES.md). |
| Claudia (Claude Code) | Code lanes through the Claude Code CLI: logic, wiring, test handles and hooks, and tests (Vitest and Playwright) on a dedicated branch. Reviews Gemma's red-tier plans. |
| Gemma (Gemini, `agy`) | Read-heavy work, file-disjoint code lanes, voice lines, and art review. Reviews Claudia's red-tier plans. |
| Grokker | All new game art, in style A. |
| Testerit (QA) | The review verdict on yellow and red PRs; smoke tests on request. |
| GitHub Actions | CI on PRs: affected tests only — a world path runs that world's e2e specs, core or unmapped paths run the full e2e suite, docs-only changes skip CI; e2e in 4 shards behind one `e2e` check, skipped on draft PRs; full suite also via `workflow_dispatch` and nightly. Unit tests, AC coverage check, build, Playwright journeys (one retry in CI, flaky tests reported), merged Playwright report and screenshots as artifacts. |
| Maor | Approves specs, decides product questions, new games, force-push, and disagreements, runs the functional tablet check, reports feedback from use at home, and sets the conversion ratio, caps, and world order. |

Branch rules:

- One branch per task (`docs/…`, `feat/…`, `fix/…`, `chore/…`); never work on `main` and never rewrite `main` history.
- Two agents must not write the same files on the same branch without coordination.
- Shared registries are merged **additively**: keep every game's entries, knobs, helpers, and tests. This covers `src/assets/art/manifest.ts`, `src/assets/art/rigs.ts`, `src/anim/profiles.ts`, `src/anim/artRegistry.ts`, `src/anim/registerArt.ts`, `src/anim/index.ts`, `src/anim/worldMotion.ts`, `tests/unit/artAssets.test.ts`, `src/content/schema.ts`, `src/content/loadContent.ts`, `src/content/worlds.json`, and `src/pwa/updatePolicy.ts`.
- The author of a PR is never its sole reviewer.
- Merge and force-push rules: see [`docs/TEAM-RULES.md`](TEAM-RULES.md).
- **Decided by the owner (2026-12-19):** no GitHub Branch Protection on `main` for now. The branch rules above (never work on `main`, never rewrite `main` history) and the no-force-push rule are followed by the agents, not enforced by GitHub.

## 2. Spec first

Every new game or feature starts with `docs/specs/<game-id>.md` (copied from the template), written by the team lead with Claude or Gemini as needed. Maor approves it **before any code**.

**Existing games** (Animal Restaurant, Kitchen Orchestra, Who's Hiding? from PR #29) get a retroactive spec, approved by Maor, before their next fix or feature PR.

**Spec changes.** Feedback and new requirements update the spec first, then the code in a fix PR. Every edit adds a line under the spec's `## Changelog`.

- A **substantive** change sets `Status` back to **draft — pending owner approval** and needs Maor's re-approval before code: learning goals, world, mechanic, difficulty curve or start levels, leisure rules, acceptance criteria added, removed, or changed in meaning, or scope (including what moves between Pass 1, Pass 2, and out of scope).
- A **minor** change (wording, clarification, a typo, a test name, a new hook listed for an existing criterion) does not need re-approval.

**Frozen at approval** so Claude and Gemini can work in parallel: asset paths and manifest keys, test ids and hooks (including `getBuildingHit(<id>)`), the art contract, and voice line ids. Changing any of these later is a spec change.

## 3. Two passes

Each spec is split into:

- **Pass 1 — working game:** the mechanic, adaptive difficulty, leisure, finished image-model art, **basic** animation (existing motion helpers and simple tweens), and **basic** voice: device TTS, or recorded clips that already exist. No new recordings and no polish.
- **Pass 2 — polish:** polished art and animation, and new recorded Gemini TTS clips (Leda; device TTS stays the fallback). Pass 2 starts only after Maor has approved the finished Pass 1.

**Decided by the owner (2026-11-13):** by default, a new game or a big change is built first with basic animation and basic voice (device TTS or existing recorded clips only). Polished animation and new recorded clips come only after the change is done and Maor approves it. This saves time and tokens. An explicit owner decision in a spec can override the default for a specific item. For example, Maor put the Animal Restaurant `attr.*`/`not.*` clips (#32 AC-41) and the Who's Hiding intro and help clips (#33 AC-34) in Pass 1 on 2026-11-13. Record such an override as a `**Decided by the owner (YYYY-MM-DD):**` item in the spec. In practice:

- **Spec approval (§2):** unless Maor has explicitly decided otherwise for an item, the approved spec lists polished animation and new clips under Pass 2 (or Out of scope), not under Pass 1, and a Pass-1 acceptance criterion does not require polished animation or a new recording.
- **`Pass in progress` (§4):** `Pass in progress: 1` gates only the basic Pass-1 criteria. Pass-2 criteria (for example, "recorded clips exist for every line") get tests, and `Pass in progress` moves to `2`, only after Maor approves Pass 1 and the Pass-2 work starts.
- **Asset requests:** new art comes from Grokker, and voice lines from Gemma (Gemini). **Superseded:** placeholder art and basic interim versions are no longer allowed; each feature is built once, in its final form, with image-model art (see [`AGENTS.md`](../AGENTS.md)). Polished animation and new Leda clips are requested only for Pass 2.
- **Big changes to an existing game** follow the same two steps: a basic working version first, polish after approval. **Superseded** for what ships: no interim versions reach `main` ([`AGENTS.md`](../AGENTS.md)).

Each acceptance criterion names its pass. Each pass is gated only against its own criteria. The spec's `Pass in progress` line (`none`, `1`, or `2`) tells the AC coverage check which criteria must already have tests.

## 4. Plan and parallel work

After approval the team lead splits tasks. Then, in parallel:

- **Claude** implements logic from the acceptance criteria in vertical slices (one or a few ACs per commit).
- **Grokker** starts new art right away, to the frozen paths and art contract in the spec. **Gemma (Gemini)** handles voice lines and animation code. Neither waits for Claude's code.
- Parallel work follows the parallelism and contract rules in [`docs/TEAM-RULES.md`](TEAM-RULES.md): lanes run in parallel unless they touch the same hot files, in which case a contract PR comes first.

Prefer an existing game template and JSON content. Keep the leisure engine, storage, and audio in `src/core` without unnecessary Phaser dependence.

### Acceptance criteria and test mapping

- Every criterion has a stable id `AC-01`, `AC-02`, … that is never renumbered or reused. A removed criterion stays in the table, struck through (`~~AC-07~~`).
- The spec's table states for each criterion: Pass, Verified by (`unit`, `e2e`, `e2e+seed`, or `device`), Orientation, and Hooks used.
- Test titles start with the id: `test('[AC-04] level rises after 3 clean answers', …)`. One test may cover several ids.
- Tests for a game live in files named after the game id (`tests/e2e/<game-id>.spec.ts`, `tests/unit/<game-id>.<topic>.test.ts`) or in a `<game-id>/` folder, because AC ids repeat across specs.
- CI runs `npm run check:ac` (`scripts/check-ac-coverage.mjs`). It fails if a criterion of a pass at or below `Pass in progress`, verified by `unit`, `e2e`, or `e2e+seed`, has no non-skipped test titled with its tag in that game's test files. `device` criteria are exempt.

Default split of verification:

| Verified by | Use for |
|---|---|
| `unit` | Adaptive rules, start levels, leisure accrual and no penalty, content and language selection |
| `e2e` | Map entry, correct and wrong feedback, exit, voice (speech spy), a smoke test on the device projects, offline, the parent gate |
| `e2e+seed` | High levels, plus one real-tap level change at a low level |
| `device` | Touch, rotation, audible voice, visuals (Maor's tablet check, §7) |

### UI e2e rules

- **Real tap** means a pointer click on an on-screen element or a canvas hit target. Map buildings are Phaser canvas objects, so tests tap the centre of the rectangle returned by a `getBuildingHit(<id>)` hook under `?e2e=1` (implementers add it); DOM elements use a `data-testid`.
- **Hooks** under `?e2e=1` may only seed persisted state (level, balance) and read state. They never perform a game action or navigate between scenes. Every hook a criterion uses is listed in the spec.
- **One full journey per game** by real taps from the profile screen: profile → world building → game → play → exit to the map. Other criteria may seed state, but still enter the game through the map building.
- `__testHooks__.goToScreen` is not allowed in journey or AC tests. Screenshot and preview scripts may use it. Existing `goToScreen` tests are legacy: a PR that touches a game replaces that game's ones with map-entry journeys.
- **Parent-gate** tests run without `?e2e=1`, because `?e2e=1` bypasses the gate.
- **Voice:** assert through a speech spy that the correct line id and language were requested. Whether it is audible is checked on the device.
- **Devices:** the main Playwright project is `landscape-1280x800`. `fold-inner-832` (832x750), `fold-inner-1024` (1024x923) and `fold-cover-landscape` (915x412) run the layout/smoke tests selected in `playwright.config.ts`; `fold-cover-portrait` (412x915) checks the rotate cover, as the game is landscape only. A new layout or smoke test goes into an existing spec with a title the Fold filter matches. Tag a test `@single-orientation` (and skip it outside `landscape-1280x800`) when it does not depend on the screen. Mid-game rotation is a device check.
- Implementers add `data-testid`s and hooks the tests need and never remove ones that tests rely on.

## 5. Ready-for-merge gate

A merge to `main` publishes to GitHub Pages, so this gate comes before merge. Review and merge follow the risk tier of the PR ([`docs/TEAM-RULES.md`](TEAM-RULES.md), "Risk tiers"): green PRs need no review, yellow and red PRs need Testerit's `qa/approve` on the head sha, and red PRs also need a reviewed plan with a callers list. Every merge also needs green required CI. **Decided by the owner (2026-12-19):** `.md` docs are yellow, not green; green is only Workshop level JSON (`src/content/workshop-levels/l*.json`), voice clips (`public/audio/**/*.mp3`, `public/audio/**/*.ogg`) and drop-in images (`public/art/**/*.webp`). For the pass in progress:

- CI is green, including the Playwright journeys named in the spec and the AC coverage check.
- In-game screenshots (not only art-preview boards) on the five devices listed in [`docs/TEAM-RULES.md`](TEAM-RULES.md) (`fold-inner-832`, `fold-inner-1024`, `fold-cover-portrait`, `fold-cover-landscape`, `landscape-1280x800`), each taken in a fresh page at that size (resizing a Phaser FIT canvas letterboxes): age-2 start, age-5 start if it looks different, one correct-feedback frame, and one hint or retry frame. Produce them with `tools/art-preview` — `node tools/art-preview/shoot-in-game.mjs` writes the current journey frames (profiles, map, restaurant, bubbles, parent) to `docs/screenshots/`; other preview scripts write boards to `tools/art-preview/shots/` (gitignored local output; never commit it). Never take screenshots in committed Playwright specs. CI uploads the committed files in `docs/screenshots/` as the `screenshots` artifact; it does not regenerate them.
- A named reviewer has actually inspected the screenshots for contrast, Hebrew RTL chrome with LTR learning tokens, clipping and overlap, missing rig layers, and buttons that look oversized next to the scene. A file existing is not a review.
- The change has the review its tier requires (above), posted as a PR comment on the head sha. A copy in `docs/reviews/` is optional.

### CI: affected tests

CI (`.github/workflows/ci.yml`) runs only what the change affects. PRs that touch only `*.md` or `docs/**` do not trigger it.

- **Unit tests:** `vitest run --changed <base>` (Vitest's own import graph). `<base>` is the PR base SHA on `pull_request`, and `github.event.before` on push to `main`. Zero related tests is fine for a usable base. `tests/unit/affectedE2e.test.ts` always runs as well, so a PR that only adds a spec still hits the orphan check. **If the base is empty, all zeros, or not a fetchable commit, CI runs the full unit suite (`npm test`) and prints a `::warning::`** (decided by `scripts/unit-tests-mode.mjs`); it is never a vacuous pass. `npm run check:ac` and `npm run build` always run in `test-and-build`.
- **E2E:** `scripts/affected-e2e.mjs` maps changed files to Playwright specs with an explicit world path map (`WORLD_PATHS`) plus shared/feature rules (`GAME_RULES`):
  - a world's folder (`src/games/<world>/**`), `src/worlds/<world>*`, content JSON, unit tests and e2e helpers select only that world's specs (`tests/e2e/<world>*.spec.ts`);
  - `PICKER_SPECS` is scanned from the e2e specs (`enterWorldByTap`, `game-picker-*`, and related helpers). A mapped shared helper, `src/anim/*` module or `public/art/` file is *widened* by the specs/worlds that import or reference it, so those lists cannot drift;
  - a changed spec selects itself;
  - **core paths** — the engine (`src/game/createGame.ts` and boot files, `src/games/templates/`, `MapScene`, `PreloadScene`, `src/pwa*`, `src/main.ts`), `src/ui/shell.ts` + `src/ui/hud.ts` (and the shell-adjacent press guard / profile select / `shell.css`), audio (`src/core/audio/`), storage/save (`src/core/storage/`), feature flags (`src/config/`), vite/playwright/package/tsconfig, and `.github/**` — select the **full e2e suite**;
  - **an unmapped changed path (new top-level trees, `tools/`, other `scripts/*`, odd config names, unknown paths) also selects the full e2e suite**;
  - only `*.md`, `docs/**`, root prototype files (`index.html`, `app.js`, `style.css`, `sw.js`, `manifest.json`, icons), the PWA web manifest `public/manifest.json` (unit-tested only) and unit-only tests (`tests/unit/**` not mapped to a world or to core) select nothing, and then Playwright is not installed or run;
  - **a missing/all-zeros diff base or a failing `git diff` (`base...HEAD`) selects the full e2e suite and prints a `::warning::`; it is never `run=false`**. The script handles this itself (`selectAffectedE2eOrFullOnDiffFailure`), so the workflow has no skip branch;
  - the parent screen (`src/ui/parent.ts`) maps to every e2e spec that reaches it: specs that use its test ids, the gate title/question copy, or the `parentGate` helper (including `parent-gate.spec.ts`, `home-workshop.parent.spec.ts`, `credits.spec.ts`, and journey/platform tests that open the gate), plus `time-economy-flag.spec.ts`.
  - A unit test (`tests/unit/affectedE2e.test.ts`) fails if a `tests/e2e/*.spec.ts` is not reachable from the map, so add every new spec to `WORLD_PATHS` / `GAME_RULES` (or the named smoke pair, which is no longer a fallback).
  - Try it locally: `node scripts/affected-e2e.mjs --base origin/main`, or `node scripts/affected-e2e.mjs --files src/games/sorting/sortingLogic.ts`.
- **E2E jobs:** `select` (the selection above) → `e2e-shard` (a 4-way matrix, `npx playwright test <specs> --project=landscape-1280x800 --shard=N/4`, `fail-fast: false`) and `e2e-fold` (`--project='fold-*'`, the fixed Fold layout/smoke set, run only on the nightly `schedule` and manual `workflow_dispatch` runs) → `e2e`. The **`e2e` job is the single check to require**: it merges the blob reports (Fold included), publishes the report and flaky summary, and fails unless every shard passed. **`e2e-fold` is report-only until the layout lane lands** (`continue-on-error: true`): read its failures, but they do not block. When e2e is not needed (draft PR, or no affected specs) it prints "e2e skipped (no affected specs or draft PR)" and is green. A shard that gets no tests from a small selection passes.
- **Draft PRs:** only `test-and-build` runs (unit tests, check:ac, build); e2e is skipped. Marking the PR ready for review (`ready_for_review`) triggers the real e2e run.
- **Retries and failures:** in CI Playwright retries a failed test once (`retries: 1`) and stops after 10 failures (`maxFailures: 10`); locally both are off. A test that fails and then passes on the retry is **flaky**: the run stays green but the test is reported, never hidden.
- **Reading the results:** open the run's **`e2e`** job. Its summary shows the final counts (passed, failed, flaky, skipped) and a table of flaky tests (`file:line`, project, title), or "No flaky tests"; each flaky test is also a `::warning::` annotation on the run. The merged HTML report (traces of failed tests included) is the **`playwright-report`** artifact (14 days): download it and open `index.html`, or run `npx playwright show-report <folder>`. Each shard also uploads `screenshots-<N>`. Fix or report a flaky test instead of relying on the retry.
- **Cancelled runs:** a new push to a PR cancels that PR's older CI run that is still running. Runs on `main`, manual and nightly runs are never cancelled or superseded (each gets its own concurrency group), so a queued deploy is never dropped.
- **Push to `main`:** `test-and-build` (related unit tests, check:ac, build) gates `deploy`. The e2e shards and Fold do not run on a push to main (the PR run already tested the change); the `e2e` check reports success there, and the nightly full suite covers main.
- **Playwright browsers** are cached (`~/.cache/ms-playwright`, keyed by OS and the installed `@playwright/test` version); on a cache hit only `playwright install-deps chromium` runs.
- **Full suite:** Actions tab → CI → "Run workflow" (`workflow_dispatch`: all unit tests, all e2e, build, check:ac; never deploys), or locally `npm test` and `npm run test:e2e`. Run it before a ready-for-merge gate when a PR touches shared code. The same full suite runs **nightly at 01:00 UTC** (about 03:00 Israel time in winter, 04:00 in summer) on `main` (`schedule`); it never deploys, and flaky tests are reported there but do not fail the run.

#### CI changelog

- **2026-12-04:** e2e selection is scoped per world. A world's own paths run only that world's specs; core paths (engine, shell+hud, audio, storage, main.ts, vite/playwright/package config, `.github/**`) and unmapped paths run the full e2e suite; docs-only changes still select none. An unusable diff base also runs the full e2e suite (with a `::warning::`). The workflow shape is unchanged: `select` → 4 shards → one required `e2e` gate (green when nothing is selected). Changes to `src/ui/parent.ts` also select every spec that reaches that module (unique test ids or the gate title/question), not only the previously hand-listed parent/workshop specs.
- **2026-12-02:** one retry and `maxFailures: 10` in CI with a flaky-test summary (`scripts/e2e-flaky-summary.mjs`) and a merged HTML report; e2e split into 4 shards behind a single `e2e` check; draft PRs skip e2e until `ready_for_review`; superseded PR runs are cancelled; nightly full suite at 01:00 UTC.

## 6. Merge

Only the team lead merges, per tier, as described in [`docs/TEAM-RULES.md`](TEAM-RULES.md) ("Flow"). Coders never merge, push `main`, force-push or rebase.

## 7. Functional tablet check and feedback

After merge, Maor runs a short functional check on the tablet: touch, rotation, audible voice, and visuals. There are no enjoyment metrics and no observational playtests. A failed check or feedback from use at home becomes a spec update first (§2), then a fix PR.

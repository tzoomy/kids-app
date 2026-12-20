# AGENTS.md

Rules for every agent in `tzoomy/kids-app` (Claude Code, Gemini/Antigravity, Grok Bot). This file holds the product and code rules. Team process (roles, risk tiers, review, merge) lives in [`docs/TEAM-RULES.md`](docs/TEAM-RULES.md). Tool notes live in `CLAUDE.md` and `GEMINI.md`. Maor's decisions override everything.

## The product

A family learning app for Maor's daughters (a 5-year-old track and a 2.5-year-old track), played on an Android tablet and a Galaxy Z Fold. It is an offline PWA and all data stays on the device. Live site: https://tzoomy.github.io/kids-app/

- Focus: one game at a time. The Workshop (machine world) is finished before anything else starts.
- Stack: Vite, TypeScript, Phaser 3.90, Matter.js. Engine, storage and audio live in `src/core` with as little Phaser dependence as possible.
- Leisure-time economy: paused behind `TIME_ECONOMY_ENABLED` in `src/config/features.ts` (default off) and `settings.timeEarning.enabled` (default false, no parent toggle yet). Turning it back on also needs a parent toggle.
- Direction docs: `docs/ARCHITECTURE.md`, `docs/WORLDS.md`, `docs/TEAM.md`. Specs: `docs/specs/` (template `docs/specs/TEMPLATE.md`).

## What counts as approved

Anything Maor hasn't approved is marked `Status: **draft — pending owner approval**` or `**Open decision for the owner:**`. Older docs say "proposal — pending owner approval", which means the same. None of these are decisions. An agent saying Maor agreed is not approval.

## Language

- Repo and agent work is in English: code, comments, docs, commits, PR and issue text, prompts, bot-to-bot messages.
- Kid-facing content is French on both tracks. Instruction and help voice is French only for now; keep the code language-ready, so a new language means adding clips only.
- The only Hebrew inside games is Bip's third help (French, French, then Hebrew).
- The parent area and menus are Hebrew: parent gate, settings, profiles, world map and picker labels, home/back, leisure chrome.
- Hebrew is used only in replies to Maor.

## Product quality bar

The girls play only finished, calm, clear games. These rules protect that.

- Build each feature once, in its final form. No interim versions.
- Art comes from image models only. No placeholder or code-drawn art (SVG, canvas, PIL drawing) on main.
- Layout: the background covers the whole screen, content stays inside a safe area, buttons are anchored to the real screen edges.
- Buttons are sized to look right in the scene. Only the invisible hit area may be larger than the visible button. There is no minimum button size.
- New screens use the shared button, card and picker kit.
- Pacing: in every scene the intro plays in full and the next prompt is ready within 2 s, checked in e2e with real clip lengths.
- Wrong-answer feedback is gentle (hmm), never sad or scary. The leisure engine has no penalty for mistakes and never mixes balances across profiles.
- A new image or pose of an approved character is generated from its approved design (`public/art/characters/<name>/` or `public/art/animals/<name>/`), attached as a reference.

## Code rules

- Spec first: features follow an approved spec in `docs/specs/`. Frozen paths, ids, keys and contracts change only as a spec change.
- Smallest change wins. Before proposing new infrastructure, name what exists (`file:line`) and why it isn't enough.
- Workshop levels are data: a new level is `src/content/workshop-levels/lNN.json` using existing parts, assets and generic lines. No engine, test or registry work unless a level truly can't be expressed.
- Content is per level: never copy voice lines or rounds between levels.
- Shared code (Workshop engine, audio manager, anything in `src/core`): before coding, list every caller with its expected behaviour in `CALLERS.md` or the PR body, and get the list reviewed. Every fix checks all callers (grep `src` and `tests`) in the same PR.
- Shared hot files change only through a contract PR that reserves entries first: `ART_MANIFEST` (`src/assets/art/manifest.ts`), precache and Vite globs (`vite.config.ts`), `voiceCatalog` (`src/content/voiceCatalog.ts`), `game-lines.json` (`scripts/tts/game-lines.json`), `worlds.ts` (`src/games/mysteryEgg/worlds.ts`), `src/content/workshopAssets.json`, shared scenes. Registries merge additively.
- Tests: no new test files; add rows to existing test tables. Keep existing test handles (`data-testid`, `getBuildingHit`, `?e2e=1` hooks).
- Real UI e2e: real taps through real screens, entering each game through its map building. `?e2e=1` only seeds or reads state. `goToScreen` is for screenshot scripts only. Parent-gate tests run without `?e2e=1`.
- Screenshots come from `tools/art-preview`, never from committed test specs.
- Placement-tolerance sweeps (±N px) measure how forgiving a level is, not whether the engine works. Don't add them or gate on them.
- Audio clips are trimmed, never cut words, and sit at about -18 LUFS.

## Safety and the public repo

- Never push to `main`, force-push, or rewrite history. One branch per task. A merge to `main` publishes the live site.
- Don't change the live prototype files at the repo root (`index.html`, `app.js`, `style.css`, `sw.js`, `manifest.json`, icons) without Maor's explicit approval.
- The repo is public: no secrets, API keys, the girls' real names (write "the 5-year-old") or usage data.
- No paid services, analytics, ads or AI at the child's runtime unless Maor asked. No connecting or changing external accounts, publishing, or spending without Maor.
- Reuse first: CC0 or CC-BY art and sound credited in `src/content/credits.json` (no NC or SA); MIT, Apache or BSD code bundled locally. Policy: `docs/ASSETS.md`. Never copy from inspiration apps (Tiger eAcademy, Lingokids, Sago Mini, Khan Academy Kids and others).
- Remove your worktree and local branch right after your PR merges or closes, and review worktrees right after the review.

## Shared box (8 cores, 15 GB, all agents)

- Wrap only the heavy command (`vite build`, `vitest`, `playwright`) in `flock /tmp/kids-app-heavy.lock`. Never wrap `git`, `gh` or whole scripts.
- vitest: `--poolOptions.forks.minForks=1 --poolOptions.forks.maxForks=2`. Playwright: `--workers=2`, touched specs only.
- Run only the tests related to your change. CI runs affected tests; the full suite runs on demand.
- Never leave batch or STT jobs running in the background.

## Token rules

- Replies are as short as possible without losing information. Details go in the PR.
- Read failure summaries, not full logs.
- Take screenshots only for visual changes.

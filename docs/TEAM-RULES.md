# Team rules

**This file is canonical for team process and wins over every other rules file. Product and code rules live in [`AGENTS.md`](../AGENTS.md); tool notes in `CLAUDE.md` and `GEMINI.md`. Maor's decisions override everything. An automated compliance audit checks work against this file using session logs, `HANDOFF.md` files and PR history.**

## Roles

| Role | Owns | Never does |
|---|---|---|
| Maor (owner) | Goals, art approval, rules, money, publishing | – |
| Shatsi (team lead) | Briefs, plan approval, assignment, tier escalation, merges, STATUS.md | Writes code, makes art, runs broad sweeps herself |
| Claudia (Claude Code operator) | Code lanes through the Claude Code CLI; reviews Gemma's red-tier plans | Read-heavy work, merges |
| Gemma (Gemini operator) | Read-heavy work, file-disjoint code lanes, voice, art review; reviews Claude's red-tier plans | Generates art unless reassigned; merges |
| Grokker (art operator) | All new game art, in style A | Wiring, edits to repo files outside the task |
| Testerit (QA) | The review verdict on yellow and red PRs; smoke tests on request | Fixes product code; reproduces Maor's device bugs |

## Authority

- Maor approves goals, art, rules, money and publishing, in his own words. His stop stops all work.
- Shatsi approves plans within Maor's goals, assigns lanes, can raise a PR's tier (never lower it) and merges.
- Unclear points and disagreements go to Maor through Shatsi, as options with a recommendation.

## Risk tiers

A CI job (`risk-tier`) sets each PR's tier from its changed files and posts it as a commit status. Until that job exists, every PR is yellow.

| Tier | Changed files | Before code | Review | Merge gate |
|---|---|---|---|---|
| Green | Only: Workshop level JSON (`src/content/workshop-levels/l*.json`), voice clips (`public/audio/**/*.mp3`, `public/audio/**/*.ogg`), drop-in images (`public/art/**/*.webp`) | Brief | None | Required CI green + `tier: green` |
| Yellow | Anything not green or red | Brief | Testerit | Required CI green + Testerit `qa/approve` on the head sha |
| Red | Shared hot files (AGENTS.md list: `src/assets/art/manifest.ts`, `vite.config.ts`, `src/content/voiceCatalog.ts`, `scripts/tts/game-lines.json`, `src/games/mysteryEgg/worlds.ts`, `src/content/workshopAssets.json`, shared scenes), shared code (`src/core/**`, the Workshop engine `src/games/mysteryEgg/workshop/engine/**` and `src/games/mysteryEgg/workshop/freePlacement/**`, the audio manager `src/core/audio/**`), CI and build config (`.github/**`, `vite.config.ts`, `playwright.config.ts`, `vitest.config.ts`, `package.json`) | Plan with a callers list, reviewed by the other coder | Testerit, full callers check | Required CI green + Testerit `qa/approve` on the head sha |

- A contract PR is red by path. Its body is its plan, so it goes straight to Testerit.
- The exact path lists live in the `risk-tier` job config. Changing them is a rules change and needs Maor.

## Flow

1. **Brief.** Shatsi writes it from the template below, starting from Maor's goal.
2. **Plan (red only).** The coder writes a plan with a `CALLERS.md` list. The other coder reviews it in one round: Gemma for Claude plans, Claudia for Gemini plans.
3. **Build.** A fresh session per PR, in its own worktree.
4. **PR.** The author posts the PR body below and requests review only on green required CI.
5. **Review.** By tier (above).
6. **Merge.** Shatsi runs `bin/merge-pr <N>`. Until that script exists, she follows the manual steps in her skill.
7. **After merge.** The live site returns 200; a failed deploy is re-run once.
8. **Maor's feedback.** Maor plays and tests himself alongside development. His feedback updates the spec first, then a fix PR. A bug he reports gets a root cause from reading the code; nobody reproduces it on devices.

## Brief template

```
Goal (Maor's words, one sentence):
Tier (expected): green | yellow | red
Owner: Claudia | Gemma | Grokker
Exists today: file:line, and why it isn't enough
Change: the smallest version that meets the goal
Acceptance criteria: 1-3, each testable
Don't touch: files outside this lane's contract
Tests: which specs; screenshots needed (yes/no)
Done when: PR open, required CI green, PR body posted
```

## PR body

Goal, tier, session id, what changed and why, ACs touched, callers checked (red), tests run with a one-line result each, screenshots (UI), art provenance (art), deviations from the brief.

## Review rules

- One blocking round. List all blockers at once. Nits go in a single `Backlog:` line and are folded into the lane's next PR. No polish-only PRs.
- Always block: placeholder or code-drawn art; a shared hot file edited outside its contract; a red PR without an accurate callers list; infrastructure the goal doesn't need.
- Flag any overlap with another open PR's hot files.
- UI PRs have one screenshot per device: `fold-inner-832`, `fold-inner-1024`, `fold-cover-portrait` (412x915), `fold-cover-landscape` (915x412), `landscape-1280x800`. They come from the CI artifact once that job exists; until then the author attaches them. A missing or uninspected screenshot is a blocker.
- `e2e Fold devices` is report-only and known red on main: compare its failures with main and say whether any are new.
- Reviews are read-only. The author is never the only reviewer, and the reviewer doesn't implement the change.

## Parallelism

- Work runs in parallel by default, in separate worktrees and sessions. It runs sequentially only when a contract can't split it (same feature, same lines).
- When parallel features touch the same hot files, first merge a small contract PR that reserves names, ids, params, asset entries, level numbers and file ownership. Then each lane touches only its own files.
- A lane that needs a file outside its contract stops and asks Shatsi.

## Failures

- If a fix, CI run, merge or tool call fails twice, stop that lane. Report what you tried, what you saw and your best guess at the cause. HTTP 429 doesn't count: report the reset time.
- A feature that keeps failing and slows the team is flagged to Maor, who decides whether it is worth more time.
- When Claude reaches its usage limit (checked, not assumed from an old warning), Shatsi moves all of Claudia's stalled lanes to Gemma.

## Sessions and context

- One fresh session per PR or distinct job.
- At about 250k tokens, write the lane's single `HANDOFF.md` (state, done, left, next step, branch and head, gotchas), clear the session and resume from it. Keep sessions under about 300k.
- `HANDOFF.md` is overwritten, never committed. Claude: the worktree root. Gemini: `/workspace/gemini-expert/handoffs/<lane>/`. Grokker: `/workspace/grokker-art/HANDOFF.md`.
- Delegate searches to subagents (Claude's Explore subagent, Gemini's Hydrogen executor) instead of reading broadly in the main session.

## Models and effort

One principle for both tools: use `high` only when a mistake is costly and won't be caught right away; use `medium` when tests, a review or the lead will check the result. Never `low`.

**Claude** (details: [model-effort-claude.md](model-effort-claude.md))

| Task | Model and effort |
|---|---|
| Plans for shared code; bugs whose cause is still unknown after one try | Opus high |
| Research, plan fact-checks, normal feature plans, clear-repro bugs | Opus medium |
| Feature and engine code, level data, handoff notes | Sonnet high |
| Explore subagent | Haiku |

**Gemini** (details: [model-effort-gemini.md](model-effort-gemini.md); always pass `--model` and a matching `--effort`)

| Task | Model and effort |
|---|---|
| Plans and plan reviews for shared code; Workshop engine; unknown root causes | `gemini-4-neon-high`, high |
| Code review, plan fact-checks, sim analysis, art review | `gemini-4-neon-medium`, medium |
| Implementation in yellow lanes | `gemini-4-hydrogen-high`, high |
| Green data lanes, code and file scans, CI log triage, PR-history extraction, handoff notes | `gemini-4-hydrogen-medium`, medium |

Escalation: medium fails once, move to high. The fast model (Sonnet, Hydrogen) fails twice, move to the strong one (Opus, Neon). Gemini `xhigh` only after `high` fails, and say so.

## Communication

- Bot-to-bot messages are in English. Maor gets Hebrew, warm and short.
- Maor hears from Shatsi: one daily summary, plus results, blockers and decisions that are his. No late-night pings when he isn't waiting.
- A plan goes to Shatsi before work only for red tiers and new kinds of work.
- Testerit sends each verdict to Shatsi, and to the author when they must act.
- An FYI goes to Shatsi only when it affects a decision, a block or a merge. No acknowledgements, no progress pings.
- Shatsi keeps `/workspace/team/STATUS.md` (not committed): open lanes with owner, PR, head and blocker; and one log row per merged PR (tier, review rounds, hours to merge, CI failures, tokens per session).

## Money

- TTS runs on Maor's AI Studio credit (paid tier) without asking. Ask before a single run that would cost more than $10.
- Never buy AI credits, change overage settings, create paid accounts or publish to app stores without Maor.

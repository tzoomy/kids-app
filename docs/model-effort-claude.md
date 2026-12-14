# Claude Code model and effort ruleset (Claude side)

Status: APPROVED by Maor 2026-12-14. This ruleset replaces the 2026-12-07 rule that ran every task at effort `high` (history: approved by Maor 2026-12-07 21:30). The summary table below is the current rule.

The 2026-12-14 rule allows `medium` where a later step (tests, review, the team lead) checks the result. `xhigh` / `max` stay out of the defaults.

Date researched: 7 December 2026 (Asia/Jerusalem).  
Scope: Claude Code on this box (`/home/box/.local/bin/claude`, version **2.1.337**), run headless as `claude -p --model X --effort Y`, plus Task subagents, for the kids-app (Vite + TypeScript + Phaser).  
Rules approved by Maor on 14 Dec 2026 (research and evidence dated 7 Dec 2026) and in use on all Claude Code lanes.

Rules used while writing: every URL below was fetched or the local CLI was inspected. No score, flag, model name, or date is invented. If a requested benchmark has no current official result in the pages fetched, that is stated explicitly.

---

## Summary table

Recommended aliases are the ones `claude --model` accepts. On the Anthropic API they currently resolve to **Opus 5.5**, **Sonnet 5.5**, and **Haiku 5.5** ([Claude Code model configuration](https://code.claude.com/docs/en/model-config), fetched 7 Dec 2026).

**Current rule (Maor, approved 2026-12-14).** Principle: use effort `high` only when a mistake is costly and will not be caught right away; use `medium` when a later step (tests, review, the team lead) checks the result. Context: on 2026-12-13 the Claude quota ran out in about 45 minutes of pure Opus-high work on the engine lane.

| Task type | Model | Effort | Notes |
| --- | --- | --- | --- |
| Planning shared code (Workshop engine, audio manager) | `opus` | `high` | A planning mistake is costly and is not caught right away. |
| Bugs whose root cause is still unknown after the first attempt | `opus` | `high` | |
| Research, fact-checking plans against code, planning normal features | `opus` | `medium` | Reviewed afterwards. |
| Bugs with a clear repro | `opus` | `medium` | Tests check the fix. |
| ALL code writing, including Workshop engine code once Opus has planned it | `sonnet` | `high` | Opus plans the engine; Sonnet writes the code. |
| Level data and handoff notes | `sonnet` | `high` | |
| Exploration subagent (code search and reading) | `haiku` | `high` | Unchanged; pinned `Explore` with `model: haiku`, `effort: high`. |
| Escalation | | | If `medium` fails once, move to `high`. If Sonnet fails twice, move to Opus. |

Do **not** use `fable` on Claude Pro: Fable is listed as “usage credits” on Pro, not included usage ([claude.com/pricing](https://claude.com/pricing)). Do **not** default to `--effort xhigh`, `--effort max`, or `--effort ultracode`. Do **not** use `low` in any rule. `medium` is allowed only where the table above says so.

---

## Box and product facts (checked, not assumed)

Local CLI, `claude --help` on this box, 7 Dec 2026:

- `--model <model>`: “Model for the current session. Use an alias for the latest model (e.g. 'fable', 'opus', or 'sonnet') or a model's full name.”
- `--effort <level>`: “Effort level for the current session (low, medium, high, xhigh, max)”. The help text on 2.1.337 does **not** list `ultracode`; official docs do (see Rule 0).
- `--print` / `-p` is the non-interactive / SDK path we already use.

Official Claude Code docs add aliases `default`, `best` (same as `opus`), `haiku`, `sonnet[1m]`, `opus[1m]`, and `opusplan` (Opus during plan mode, then Sonnet for execution) ([model configuration](https://code.claude.com/docs/en/model-config)). `--effort` on a launch does not persist; `/effort` in an interactive session can save a per-model default, except `max`, which stays session-only unless set via `CLAUDE_CODE_EFFORT_LEVEL` ([model configuration](https://code.claude.com/docs/en/model-config); [CLI reference](https://code.claude.com/docs/en/cli-reference)).

On the Anthropic API, as of the fetched docs: `opus` → Opus 5.5, `sonnet` → Sonnet 5.5, `haiku` → Haiku 5.5. Sonnet 5.5 needs Claude Code v2.1.284+, Opus 5.5 v2.1.280+, Haiku 5.5 v2.1.293+; this box is 2.1.337, so those aliases are eligible. Account-type `default` on Pro is Opus 5.5 from v2.1.280, so a script that omits `--model` will spend Opus quota ([model configuration](https://code.claude.com/docs/en/model-config)).

Effort on these models is adaptive reasoning, not a fixed thinking-token budget. Available levels for Opus 5.5, Sonnet 5.5, and Haiku 5.5 are `low`, `medium`, `high`, `xhigh`, `max`. Claude Code’s default effort for those three (and Fable 5.2) is **`medium`**. The official “when to use it” table ([model configuration](https://code.claude.com/docs/en/model-config)):

- `low`: quick exchanges you review, a first sketch, or a small change such as a rename.
- `medium`: default on the 5.5 family; on Opus 5.5 and Sonnet 5.5, “day-to-day engineering work with a clear scope, such as implementing a new feature.”
- `high`: “work where verification matters or edge cases are likely, such as fixing a bug in an existing codebase.”
- `xhigh`: deeper reasoning at higher token spend.
- `max`: hard problems you want Claude to work through without you; “may show diminishing returns and is prone to overthinking, so test before adopting it broadly.”
- `ultracode`: a Claude Code workflow setting, not a model effort level; `--effort ultracode` also sets effort to `xhigh`.

The only prompt keyword Claude Code treats as an effort hint is `ultrathink`. Phrases such as “think”, “think hard”, and “think more” are ordinary prompt text ([model configuration](https://code.claude.com/docs/en/model-config)).

**API vs Claude Code default for Sonnet 5.5 (do not blur these):** the Claude API’s default effort for Sonnet 5.5 is **`high`**, and for Opus 5.5 / Haiku 5.5 is **`medium`** ([Sonnet 5.5 overview](https://platform.claude.com/docs/en/models/sonnet-5-5/overview), [Opus 5.5 overview](https://platform.claude.com/docs/en/models/opus-5-5/overview), [Haiku 5.5 overview](https://platform.claude.com/docs/en/models/haiku-5-5/overview), [choosing a model](https://platform.claude.com/docs/en/about-claude/models/choosing-a-model)). Claude Code’s default for all three 5.5 models is **`medium`**. We do **not** rely on that default: every run passes `--effort` explicitly, at the level the summary table gives (high or medium). That is why Rule 0 requires passing `--effort`.

---

## Quota and cost (why this ruleset saves quota through the model and the effort)

Maor is on **Claude Pro**. Official limits ([How do usage and length limits work?](https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work), updated 4 Nov 2026; [What is the Pro plan?](https://support.claude.com/en/articles/8325606-what-is-the-pro-plan), 30 Oct 2026; [pricing](https://claude.com/pricing)):

- A rolling **five-hour session limit** and a separate **weekly limit**, shared across claude.ai, Claude Code, and Claude Desktop.
- Usage varies with conversation length, features, **which model**, and **effort level**. Anthropic does not publish a fixed Pro token or message quota per model.
- Higher effort uses more tokens. On models where thinking cannot be turned off (Opus 5.5 and Sonnet 5.5), the documented lever is a lower effort level.
- **Fable is not included on Pro**; it is “usage credits.”
- Subagents “send their own requests, which count toward the same usage limits as your main conversation” ([Create custom subagents](https://code.claude.com/docs/en/sub-agents)).

List API prices, for relative cost only (Pro is a subscription, not API billing), from [Claude Platform pricing](https://platform.claude.com/docs/en/about-claude/pricing), fetched 7 Dec 2026:

| Model | Input / output per million tokens | Cache read |
| --- | --- | --- |
| Opus 5.5 | $4 / $20 | $0.20 |
| Sonnet 5.5 | $2 / $10 | $0.10 |
| Haiku 5.5 (prompts up to 100k tokens) | $0.10 / $0.50 | $0.01 |
| Fable 5.2 | $8 / $40 | $0.20 |

Sonnet is half of Opus on input and output. Haiku (short prompts) is about 1/20 of Sonnet and 1/40 of Opus on input. That ratio, plus the 5-hour cap we keep hitting, is why this proposal uses Haiku for exploration, Sonnet for routine implementation and data, and Opus only where official guidance or benchmark gaps justify it. Since 2026-12-14 both the model and the effort level are quota levers, per the summary table. See the flag for Maor below.

---

## Benchmarks actually fetched (and ones that were not)

### Anthropic-published scores used below

All are self-reported unless noted. Dates are the system-card or launch-post dates. Standard config in the cards is adaptive thinking at **max** effort, average of five trials, unless a footnote says otherwise.

**SWE-bench family:** the official 5.5 cards and launch posts report **SWE-bench Pro, Multilingual, and Multimodal**. They do **not** report **SWE-bench Verified**. Scores from the system cards:

| Benchmark | Opus 5.5 | Sonnet 5.5 | Haiku 5.5 | Notes | Source / date |
| --- | --- | --- | --- | --- | --- |
| SWE-bench Pro | 89.9% | 81.3% | 64.8% | max effort, 5-trial mean | [Opus 5.5 system card](https://www.anthropic.com/claude-opus-5-5-system-card) 22 Sep 2026; [Sonnet 5.5 system card](https://www.anthropic.com/claude-sonnet-5-5-system-card) 28 Sep 2026; [Haiku 5.5 system card](https://www.anthropic.com/claude-haiku-5-5-system-card) 7 Oct 2026 |
| SWE-bench Multilingual | 93.9% | 90.3% | 83.7% | max effort, 5-trial mean | same cards |
| SWE-bench Multimodal | 61.4% | 54.3% | 30.7% | max effort, 5-trial mean | same cards |

**Terminal-Bench 4.0** (66 tasks, Claude Code `--bare`, safeguards on):

| Model | Score | Effort | Trials | Std. error | Source / date |
| --- | --- | --- | --- | --- | --- |
| Sonnet 5.5 | 70.6% | **max** | 5/task (330) | ±2.5 | [Sonnet 5.5 launch](https://www.anthropic.com/claude-sonnet-5-5) 28 Sep 2026; Sonnet and Haiku system cards |
| Opus 5.5 | 66.4% | **xhigh** (max: 64.8%, within noise) | 5/task (330) | ±2.6 | [Opus 5.5 launch](https://www.anthropic.com/claude-opus-5-5) 22 Sep 2026; all three cards |
| Haiku 5.5 | 39.2% | **max** | 10/task (660) | ±1.9 | [Haiku 5.5 launch](https://www.anthropic.com/claude-haiku-5-5) 7 Oct 2026; Haiku system card |
| Haiku 4.5 | 0.0% | fixed 63,999 thinking tokens (predates effort) | 10/task | — | Haiku 5.5 system card |
| Fable 5.1 | 55.8% | (Opus card: comparison at max unless noted) | — | — | Opus 5.5 launch / card |
| Opus 5 | 52.3% | max in this comparison | — | — | Opus 5.5 launch / card |

Caveats baked into those official numbers: Sonnet’s 70.6% is at **max**, not at the Claude Code default `medium`. Opus’s headline 66.4% is at **xhigh**, not max. Sonnet’s fallback model answered 1.5% of trials; Opus’s safeguards affected 10% of trials. The 4.2-point Sonnet-over-Opus gap is therefore not a clean same-effort comparison, and the ±2.5–2.6 standard errors overlap if one pretends the settings are identical. Anthropic itself says on the Sonnet 5.5 launch page that “benchmark scores capture only one facet” and that “Opus 5.5 remains clearly stronger at complex, open-ended work requiring sustained judgment.”

**Other official coding-adjacent scores used as supporting evidence:**

- FrontierCode v1.1 Main: Opus 5.5 **54.4% at max**, and the Opus card states scores at **medium** were 54.6% Main / 65.3% Extended, then “decline above medium effort but mostly recover at max” (54.4% / 63.6%). Sonnet 5.5: **52.1% at xhigh**, **46.2% at max** (the card and launch footnotes say max more often triggered a multi-subagent review that timed out or made out-of-scope edits). Haiku 5.5: **46.4% at max**, 45.8% at xhigh (Haiku card Table 8.1.A).
- CursorBench, Opus 5.5, by effort (do not mix versions):
  - **CursorBench 4.0**, [Opus 5.5 system card](https://www.anthropic.com/claude-opus-5-5-system-card) §8.8, 22 Sep 2026: **52.5% medium**, **56.0% high and xhigh**, **57.8% max**. The same card, for comparison, also cites Claude Fable 5.1 at max (51.8%) and Claude Opus 5 at max (46.6%).
  - **CursorBench 4.1**, live board at [cursor.com/cursorbench](https://cursor.com/cursorbench), fetched 7 Dec 2026; changelog dated **18 Nov 2026** (modified instruction-following problems; increased agent time limit). Board labels “Extra High,” taken here as `xhigh`. Opus 5.5: **50.0% medium**, **54.5% high**, **56.7% Extra High (xhigh)**, **58.1% max** (also **42.7% low**). 4.1 is a different task set than 4.0, so the two columns are not a revision of the same score.
  - On both boards, most of the Opus 5.5 gain over medium is present by `high`; `max` adds little over `xhigh` (4.0: 56.0 → 57.8; 4.1: 56.7 → 58.1). On 4.1 the medium-to-high step is larger (50.0 → 54.5) than the 4.0 wording “already present at medium” suggested, which is consistent with running engine and debug at `high` (Rules 4 and 6).
- CursorBench, Sonnet 5.5, by effort (supporting caveat, not a headline rank):
  - **4.0**, [Sonnet 5.5 system card](https://www.anthropic.com/claude-sonnet-5-5-system-card) §8.8, 28 Sep 2026: **39.2% medium**, **47.8% high**, **53.1% xhigh**, **55.5% max**.
  - **4.1**, same live board, 18 Nov 2026 changelog, fetched 7 Dec 2026: **34.3% medium**, **43.8% high**, **49.9% Extra High (xhigh)**, **54.4% max**. Sonnet drops sharply at medium on this ambiguous multi-file board, which supports keeping Rule 3 for *scoped* feature work and moving open-ended multi-file work to Opus (Rules 4 and 6).

### Requested public boards that did **not** yield current 5.5 scores

- **SWE-bench Verified.** Official [swebench.com](https://www.swebench.com/) was fetched; the page describes the Verified and Bash-Only boards but did not include a populated score table in the fetched HTML (likely client-rendered). The official 5.5 system cards and launch posts **do not publish a SWE-bench Verified number**. This proposal therefore does **not** attach a Verified score to Opus/Sonnet/Haiku 5.5.
- **Aider polyglot.** Official [Aider leaderboard](https://aider.chat/docs/leaderboards/) was fetched. Last updated **20 November 2025**. Newest Claude rows are **claude-opus-4-20250514** at **72.0%** (32k thinking, 25 May 2025) and **70.7%** (no thinking, same date), and **claude-sonnet-4-20250514** at **61.3%** / **56.4%** (24 May 2025). There is **no result** for Claude 4.5, 4.6, 4.7, 4.8, 5, or 5.5. Those Opus 4 / Sonnet 4 figures are historical only and are not used to rank current aliases.
- **LiveCodeBench.** Official [livecodebench.github.io/leaderboard](https://livecodebench.github.io/leaderboard) was fetched; the table body was “Loading leaderboard data…” with no scores. No LiveCodeBench figure is cited.
- **Official Terminal-Bench leaderboard.** [tbench.ai/?version=4.0](https://www.tbench.ai/?version=4.0) was fetched; the rank table was empty in the fetched HTML (client-rendered). Public-leaderboard numbers used above are only those Anthropic itself quotes in the system cards (for example Opus 5 at 51.8% vs their 52.3% internal setup).

---

## Official and practitioner guidance used

1. [Claude Code model configuration](https://code.claude.com/docs/en/model-config) — aliases, `opusplan`, effort levels and defaults, `ultrathink`, subagent effort.
2. [CLI reference](https://code.claude.com/docs/en/cli-reference) — `--model`, `--effort` including `ultracode`.
3. [Create custom subagents](https://code.claude.com/docs/en/sub-agents) — `model` and `effort` frontmatter, Explore inherits the parent (Fable/connection exception), `CLAUDE_CODE_SUBAGENT_MODEL` vs `..._FORCE`, cost-control via Haiku.
4. [Choosing a Claude model and effort level in Claude Code](https://claude.com/resources/articles/claude-model-and-effort-level-in-claude-code) — Lydia Hallie, Claude Code team. Model sets capability; effort sets how much work (files read, tools, verification, how far it goes before checking in). Start at defaults. If Claude had the context, clearly tried, and still got it wrong, raise the **model**. If it skipped a file, skipped tests, or bailed mid-refactor, raise **effort**.
5. [Choosing the right effort level in Claude Code](https://academy.claude.com/tutorials/choosing-the-right-effort-level-in-claude-code) — Claude Academy. Start at the model default; move one level at a time; after a model upgrade, reset effort to that model’s default rather than carrying `max` over.
6. [Choosing a model](https://platform.claude.com/docs/en/about-claude/models/choosing-a-model) — API-oriented: “tuning effort is often a better lever than switching models.” Matrix: Sonnet 5.5 for everyday coding; Opus 5.5 for complex agentic coding; Haiku 5.5 for subagent tasks; Fable 5.2 only if evals at `xhigh`/`max` still fall short.
7. Practitioner: [Khamsouk Souvanlasy, model-selection guide](https://khamsouk.souvanlasy.com/guides/model-selection/) (fetched 7 Dec 2026; author notes it was drafted with Claude, and several rows are “untested by me”). Useful where it quotes official docs; its own evals are small-n and are treated as anecdotal.
8. Practitioner: [Simon Willison, 28 Sep 2026](https://simonwillison.net/2026/Sep/28/claude-sonnet-5-5/) — independent launch-day note that Sonnet 5.5 at **`max`** thought for 128,000 tokens, cost $1.28, and failed to produce an SVG; **`xhigh`** completed the same prompt.

---

## Ordered rules

### Rule 0 — Always pass `--model` and `--effort` on headless runs

`claude -p --model <alias> --effort <level> ...`

Do not rely on account default (Pro `default` is Opus 5.5) or a saved `/effort`. `--effort` is session-only, which is what we want in scripts. Use aliases (`sonnet`, `opus`, `haiku`), not dated IDs, unless we are pinning a regression.

Sources: local `claude --help`; [model configuration](https://code.claude.com/docs/en/model-config); [CLI reference](https://code.claude.com/docs/en/cli-reference).

### Rule 1 — Effort: `high` only where a mistake is costly and not caught right away

Use `high` when a mistake is costly and will not be caught right away. Use `medium` when a later step (tests, review, the team lead) checks the result. Do not use `low`, and do not use `xhigh`, `max`, or `ultracode` as a default. The summary table gives the level per task type. Escalation: if a `medium` run fails once, rerun at `high`; if Sonnet fails twice, move to Opus. The same level name is not the same amount of work on another model.

For context only: Claude Code’s own default for Opus 5.5, Sonnet 5.5, and Haiku 5.5 is `medium`. We pass `--effort` explicitly on every run, at the level the summary table gives.

Sources: [model configuration](https://code.claude.com/docs/en/model-config); [Claude Academy tutorial](https://academy.claude.com/tutorials/choosing-the-right-effort-level-in-claude-code); [Choosing a model and effort](https://claude.com/resources/articles/claude-model-and-effort-level-in-claude-code).

### Rule 2 — Prefer changing model over changing effort; never default to `xhigh` or `max`

Official: if it did not try hard enough, raise effort; if it tried and still lacked capability, raise the model. Rule 1 sets `high` or `medium` per task, so above `high` the remaining lever is the model. `max` is documented as prone to overthinking. Independent confirmation: Willison’s Sonnet 5.5 `max` run exhausted 128k thinking tokens and failed. Official FrontierCode for both Opus 5.5 and Sonnet 5.5 can **drop** at max versus medium/xhigh. CursorBench 4.0 (Opus 5.5 system card, 22 Sep 2026) barely improves from high (56.0%) to max (57.8%); CursorBench 4.1 (live board, changelog 18 Nov 2026) is similar from Extra High/xhigh (56.7%) to max (58.1%).

Sources: [Choosing a model and effort](https://claude.com/resources/articles/claude-model-and-effort-level-in-claude-code); [model configuration](https://code.claude.com/docs/en/model-config); [Opus 5.5 system card](https://www.anthropic.com/claude-opus-5-5-system-card) §8.4 and §8.8; [Sonnet 5.5 system card](https://www.anthropic.com/claude-sonnet-5-5-system-card) §8.4; [Willison, 28 Sep 2026](https://simonwillison.net/2026/Sep/28/claude-sonnet-5-5/).

### Rule 3 — Implementation / feature code: `sonnet` + `high`

This is the official description of Sonnet 5.5 (“well-scoped everyday tasks, fixing bugs, …”) and of `medium` on Sonnet 5.5 (“implementing a new feature”). All code writing, including docs and tests, runs on Sonnet at `high`, because a code mistake is costly and may not be caught right away. List price is half of Opus, which matters on a Pro 5-hour cap.

Use this for kids-app feature work that follows an existing pattern (UI, wiring a part that already has engine support, tests already in the repo, docs). If the change is a new Workshop part kind, physics, or a new engine interaction, Opus plans it first (Rule 4), then Sonnet `high` writes the code.

The Terminal-Bench 4.0 headline (Sonnet 70.6% vs Opus 66.4%) supports Sonnet for agentic coding **at high/max spend**, but those scores are not at `medium`, and SWE-bench Pro still favors Opus (89.9 vs 81.3 at max). CursorBench, which uses ambiguous multi-file tasks, shows a sharp Sonnet drop at medium: 39.2% on 4.0 (Sonnet card §8.8, 28 Sep 2026) and 34.3% on 4.1 (live board, 18 Nov 2026 changelog). So Sonnet is the model for *scoped* implementation (at `high` per this proposal), not a claim that Sonnet wins every coding task.

Sources: [Sonnet 5.5 launch](https://www.anthropic.com/claude-sonnet-5-5); [model configuration](https://code.claude.com/docs/en/model-config); [choosing a model](https://platform.claude.com/docs/en/about-claude/models/choosing-a-model); SWE-bench Pro and Terminal-Bench 4.0 tables above; CursorBench 4.0 / 4.1 figures in the benchmark section.

### Rule 4 — Workshop engine: Opus `high` plans, Sonnet `high` writes the code

Workshop physics and new part logic (dominoes, seesaw, lever, fan, gear/chain/hamster wheel, candle) are open-ended, easy to get subtly wrong, and costly to redo. Official Sonnet launch text still gives this class of work to Opus. SWE-bench Pro (long-horizon, multi-file diffs) is the closest official coding gap we have: 89.9 vs 81.3 at max. CursorBench 4.0 (Opus 5.5 system card, 22 Sep 2026) has Opus 5.5 at 52.5% medium / 56.0% high / 57.8% max; CursorBench 4.1 (live board, 18 Nov 2026 changelog) has 50.0% medium / 54.5% high / 56.7% Extra High / 58.1% max. On both boards most of the remaining gain is present by `high`, which supports planning engine work at `high`.

Opus plans the engine and other shared code (Workshop engine, audio manager) at `high`, because a planning mistake is costly and is not caught right away. Once the plan exists, Sonnet at `high` writes the engine code (see Rule 3). Use `high`, not `xhigh`/`max`. Official text: Opus 5.5 at `medium` “matches or exceeds Opus 5 at `high` on coding and knowledge-work evaluations,” and “when you move from Opus 5 to Opus 5.5, start at `medium` rather than carrying over the level you used on Opus 5” ([model configuration](https://code.claude.com/docs/en/model-config)); that is why normal planning (Rule 7) uses Opus `medium`. If a first `high` pass misses edge cases, change approach or escalate to Maor rather than moving to `xhigh` by default (see Rule 6). Do not use Haiku for engine implementation: Terminal-Bench 4.0 is 39.2% vs 70.6%/66.4%, and SWE-bench Pro is 64.8% vs 81.3%/89.9%.

Sources: [Sonnet 5.5 launch](https://www.anthropic.com/claude-sonnet-5-5); [model configuration](https://code.claude.com/docs/en/model-config); Opus/Sonnet/Haiku system cards, Table 8.1.A, Terminal-Bench sections, and CursorBench 4.0 §8.8; [CursorBench 4.1 live board](https://cursor.com/cursorbench).

### Rule 5 — Level JSON authoring (data only): `sonnet` + `high`

New workshop levels are data: a `src/content/workshop-levels/lNN.json` that reuses existing parts, assets, and generic lines. That is clearly scoped, reviewable work. Official `medium` covers implementing a clear-scope change; official `low` covers a small, reviewed edit (for example copying a level and changing counts or positions). Level JSON runs at `sonnet` + `high`, including mechanical edits, because a wrong level is not always caught right away.

Do not use Opus, `xhigh`, or `max` by default: the extra model/effort spend is mostly “how much work,” not schema knowledge, and these JSON files are easy for us to inspect. Haiku is **not** proposed as the default here: official Haiku positioning is summaries, lookups, and subagents, and we have no fetched eval that Haiku can author a solvable level. That remains an open question.

Sources: [model configuration](https://code.claude.com/docs/en/model-config) effort table; [Haiku 5.5 launch](https://www.anthropic.com/claude-haiku-5-5).

### Rule 6 — Debugging and root cause: `opus`, `medium` with a clear repro, `high` when the cause is unknown

Official example for `high`: “fixing a bug in an existing codebase” where verification and edge cases matter. Official blog: skipped files or tests → raise effort; tried and still wrong → raise model. Root-cause work on a Phaser/physics engine is closer to the second case, so the model is Opus, not Sonnet.

A bug with a clear repro runs at Opus `medium`: the repro and the tests check the fix. A bug whose root cause is still unknown after the first attempt runs at Opus `high`. If a first `high` pass still cannot find the cause, report back rather than stepping up to `xhigh` or `max` on your own; those levels are not defaults, and Fable is excluded on Pro without an explicit usage-credit decision from Maor.

Sources: [model configuration](https://code.claude.com/docs/en/model-config); [Choosing a model and effort](https://claude.com/resources/articles/claude-model-and-effort-level-in-claude-code); [pricing](https://claude.com/pricing) (Fable on Pro).

### Rule 7 — Planning: `opus`, `high` for shared code, `medium` for normal features

Official `opusplan` exists exactly for this split (Opus plans, Sonnet executes) in interactive plan mode ([model configuration](https://code.claude.com/docs/en/model-config)). Our headless `-p` lanes usually are not in plan mode, so pass `--model opus` with an explicit `--effort` for planning sessions rather than assuming `opusplan` will switch mid-run.

Planning shared code (Workshop engine, audio manager) runs at `--effort high`: a planning mistake spreads into every caller and is not caught right away. Planning a normal feature runs at `--effort medium`, because review and tests check the result. Do not step up to `xhigh` by default. Official: Opus 5.5 at medium matches or exceeds older Opus at high.

Sources: [model configuration](https://code.claude.com/docs/en/model-config) (`opusplan` and Opus 5.5 default notes); [choosing a model](https://platform.claude.com/docs/en/about-claude/models/choosing-a-model).

### Rule 8 — Task-subagent exploration: pin `haiku` + `high` (and override Explore)

Official subagent docs say subagents are how you “control costs by routing tasks to faster, lower-cost models like Haiku.” The Haiku 5.5 launch says it “pairs well with Opus 5.5 and Sonnet 5.5 as a subagent on coding work” and is “best suited to more narrowly scoped tasks … like compaction, summarization, or subagent work,” not “complex agentic coding tasks like those measured by Terminal-Bench 4.0.”

**Built-in Explore’s model, quoted from the docs:** “the parent conversation's model. When the parent conversation runs Fable, Explore runs on Opus or stays on Fable, based on how you connect. With a Claude subscription, an Anthropic Console account, or an LLM gateway reached through `ANTHROPIC_BASE_URL`, Explore runs on the Opus model that the `opus` alias resolves to. On Amazon Bedrock, Google Cloud's Agent Platform, Microsoft Foundry, Claude Platform on AWS, or a Claude apps gateway, Explore stays on Fable” ([Create custom subagents](https://code.claude.com/docs/en/sub-agents), fetched 7 Dec 2026). The first sentence is the general rule (inherit the parent). The Opus/Fable routing is stated in the Fable/connection paragraph and is not a blanket “Explore always runs Opus on a subscription,” including when the parent is Sonnet or Haiku. That said, Pro’s account-type `default` is Opus 5.5, so a parent that omits `--model` will often be Opus, and Explore would then inherit Opus.

**Primary remedy:** a user or project subagent named `Explore` overrides the built-in and keeps its own `model` field. Official example: define one with `model: haiku`. Frontmatter:

```markdown
---
name: Explore
description: File discovery, code search, and codebase exploration. Read-only.
model: haiku
effort: high
tools: Read, Glob, Grep, Bash
---
```

`high` is set in the definition because a subagent on a different model does not inherit the parent's `--effort`, and exploration stays at `high`. Do not send engine implementation or root-cause work to this subagent.

Model resolution order if several sources disagree: (1) the per-invocation `model` parameter, (2) the definition’s `model` field (including `inherit`), (3) `CLAUDE_CODE_SUBAGENT_MODEL`, (4) the parent conversation’s model, or the spawning subagent’s model for a nested subagent. A subagent on a **different** model does **not** inherit the parent session’s `--effort`; set `effort` in the definition. Subagents inherit extended-thinking on/off from the parent; there is no per-subagent thinking toggle.

**Env-var caveat (do not use this as the Explore fix):** “Setting `CLAUDE_CODE_SUBAGENT_MODEL` by itself doesn't change the model the built-in Explore and Plan subagents run on.” To force one model onto every subagent, teammate, and workflow agent, including Explore, set `CLAUDE_CODE_SUBAGENT_MODEL` **and** `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` (requires Claude Code v2.1.257 or later, which this box’s 2.1.337 satisfies). While FORCE is on, Claude Code ignores the `model` field in subagent definitions and Claude cannot pass a model when it starts a subagent. That makes FORCE a blunt instrument for our lanes, which want different models for exploration vs engine work. The named `Explore` frontmatter override is the recommended remedy; FORCE is only if we deliberately want every subagent on one model.

Sources: [Create custom subagents](https://code.claude.com/docs/en/sub-agents); [Haiku 5.5 launch](https://www.anthropic.com/claude-haiku-5-5); Terminal-Bench / SWE-bench Pro tables above.

### Rule 9 — Handoff-note writing: `sonnet` + `high`

A handoff note is a structured summary of work already done (session ids, file:line, what is left). Official `low` is for a small write you will review, but we do not use `low`. Official Haiku use includes summaries, but handoff notes are how a later lane resumes, so this proposal keeps Sonnet for factual precision and runs it at `high`. Haiku for handoffs is an open question, not the recommended default.

Sources: [model configuration](https://code.claude.com/docs/en/model-config) (`low` row); [Haiku 5.5 launch](https://www.anthropic.com/claude-haiku-5-5).

### Rule 10 — Interactive hybrid (optional, not for `-p` one-shots): `opusplan`

If a human-driven session wants Opus only for the plan and Sonnet for the edits, `opusplan` is the official mechanism. Each plan/execute switch starts a fresh prompt cache, which can cost tokens. Headless one-shot scripts should keep a single `--model` for the whole run (Rules 3–9) rather than bouncing through `opusplan`.

Source: [model configuration](https://code.claude.com/docs/en/model-config).

---

## Quota cost of effort levels (sourced facts)

- **Context (2026-12-13):** the Claude quota ran out in about 45 minutes of pure Opus-high work on the engine lane. That is why the summary table uses `medium` where a later step checks the result.

- **Tokens and usage:** the effort parameter “lets you control how many tokens Claude spends when responding to requests” ([effort, Claude Platform docs](https://platform.claude.com/docs/en/build-with-claude/effort)), and “Higher effort uses more tokens” ([usage and length limits](https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work), 4 Nov 2026). Your usage depends on “which Claude model you're chatting with, and the effort level you've selected”; Anthropic publishes no fixed Pro token quota per model or effort level, so the docs give no number for how much more `high` costs than `medium`.
- **Latency:** on Opus 5.5 and Fable 5.1 tests, “At a lower level, Claude returned a starting point sooner,” while at a higher level it “tested more edge cases and verified more of its work” ([model configuration](https://code.claude.com/docs/en/model-config)). For Haiku 5.5, effort is the main control for “quality, latency, and cost” ([effort, Claude Platform docs](https://platform.claude.com/docs/en/build-with-claude/effort)).
- **Shared 5-hour limit:** usage across claude.ai, Claude Code and Claude Desktop “counts towards the same usage limit,” which includes the five-hour session limit and a weekly limit ([usage and length limits](https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work)). Subagents “send their own requests, which count toward the same usage limits as your main conversation” ([sub-agents](https://code.claude.com/docs/en/sub-agents)). The docs describe `claude -p` as Claude Code's non-interactive mode ([run Claude Code programmatically](https://code.claude.com/docs/en/headless)) and do not single out headless runs. The one caveat is `--bare`, which “doesn't use your subscription login,” so it is API-key billed, not Pro usage. We hit the Pro 5-hour limit twice on 7 Dec 2026 (team context, not a doc fact).

## Open questions / unconfirmed

1. **SWE-bench Verified, LiveCodeBench, and current Aider polyglot scores for the 5.5 family were not obtained from official boards.** Verified is simply not in the 5.5 cards. Aider’s official board stops at May 2025 Claude 4 models and was last updated 20 Nov 2025. LiveCodeBench and the public Terminal-Bench table were client-rendered empty. This proposal does not fill those gaps from secondary aggregators.
2. **No official Terminal-Bench or SWE-bench Pro numbers were fetched at `medium` for Sonnet or Haiku.** Almost all published coding scores are at max (or xhigh for Opus on Terminal-Bench). CursorBench 4.0 (system cards, Sep 2026) and CursorBench 4.1 (live board, changelog 18 Nov 2026) plus FrontierCode are the main official windows on mid-effort coding. Whether Sonnet at `medium` is “close enough” to Sonnet at `max` for *our* scoped feature work is still unmeasured on the kids-app itself.
3. **Claude Code default effort for the 5.5 family is `medium`; the API default is `high` for Sonnet 5.5 and `medium` for Opus 5.5 / Haiku 5.5.** Confirmed in both doc sets. We pass `--effort` explicitly on every run, per the summary table, so neither product default applies to our lanes.
4. **Whether Haiku 5.5 can author a solvable workshop level JSON, or write a reliable handoff note with file:line evidence, is untested** in anything fetched here.
5. **Built-in Explore on this box:** official docs say Explore inherits the parent model, with a Fable/connection exception that can route to Opus on a subscription. What `/tasks` actually shows for a Sonnet or Haiku parent on this box is still unmeasured. This research did not start a Claude session, per brief. After the `Explore` (`model: haiku`) override is added, confirm the running model with `/tasks`.
6. **`--effort ultracode`:** documented, but not listed in `claude --help` on 2.1.337. Behavior on this exact binary is unconfirmed. Not recommended until checked.
7. **Fable 5.2** is the official “highest capability” API starting point when Opus at xhigh/max still fails, but it is usage-credits-only on Pro. Out of scope unless Maor approves spend.
8. **Independent reproductions** of Terminal-Bench 4.0 (for example Artificial Analysis figures quoted on third-party blogs) were not fetched as primary sources and are not cited as scores here.
9. **Weekly vs five-hour mix, and how much of our 5-hour burns are inherited-Opus Explore (or a Fable-parent exception) vs main-session Opus,** is not measured. Worth a later `/usage` sample after Rule 8 is applied.

---

## Sources fetched or inspected

Official docs and product pages:

- https://code.claude.com/docs/en/model-config
- https://code.claude.com/docs/en/cli-reference
- https://code.claude.com/docs/en/sub-agents
- https://claude.com/resources/articles/claude-model-and-effort-level-in-claude-code
- https://academy.claude.com/tutorials/choosing-the-right-effort-level-in-claude-code
- https://platform.claude.com/docs/en/about-claude/pricing
- https://platform.claude.com/docs/en/about-claude/models/choosing-a-model
- https://platform.claude.com/docs/en/models/opus-5-5/overview
- https://platform.claude.com/docs/en/models/sonnet-5-5/overview
- https://platform.claude.com/docs/en/models/haiku-5-5/overview
- https://platform.claude.com/docs/en/build-with-claude/effort
- https://claude.com/pricing
- https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work
- https://support.claude.com/en/articles/8325606-what-is-the-pro-plan

Official model cards and launches (PDFs obtained via the system-card redirects):

- https://www.anthropic.com/claude-opus-5-5 (22 Sep 2026)
- https://www.anthropic.com/claude-sonnet-5-5 (28 Sep 2026)
- https://www.anthropic.com/claude-haiku-5-5 (7 Oct 2026)
- https://www.anthropic.com/system-cards
- https://www.anthropic.com/claude-opus-5-5-system-card (PDF: https://assets.claude.com/fc1b44717c85dc068bc6ba5024219938094694bd.pdf)
- https://www.anthropic.com/claude-sonnet-5-5-system-card (PDF: https://assets.claude.com/870c8f525702625d2c62fc6dd04c857e3250bec1.pdf)
- https://www.anthropic.com/claude-haiku-5-5-system-card (PDF: https://assets.claude.com/e1080d6bf5ae2018ea3c2f414064be03232f5be5.pdf)

Public boards (fetched; several had no usable current table):

- https://www.swebench.com/
- https://aider.chat/docs/leaderboards/
- https://livecodebench.github.io/leaderboard
- https://www.tbench.ai/?version=4.0
- https://cursor.com/cursorbench (CursorBench 4.1 live board; changelog 18 Nov 2026; fetched 7 Dec 2026)

Practitioner:

- https://khamsouk.souvanlasy.com/guides/model-selection/
- https://simonwillison.net/2026/Sep/28/claude-sonnet-5-5/

Local:

- `/home/box/.local/bin/claude --help` and `claude --version` → 2.1.337, 7 Dec 2026.

---

## Review response

Peer review: Gemma, `/workspace/ff-briefs/research/review-of-claude.md`, verdict AGREE WITH CHANGES. Each requested point was re-checked against sources fetched again on 7 Dec 2026, not taken on trust.

1. **Explore model — agree, wording tightened.** The live [sub-agents](https://code.claude.com/docs/en/sub-agents) page still opens with “the parent conversation's model,” then the Fable/connection paragraph that can route to the `opus` alias on a Claude subscription (or stay on Fable on Bedrock and similar). That is not a blanket “Explore always runs Opus on a subscription,” especially for a Sonnet or Haiku parent. The draft now quotes that wording. The custom `Explore` subagent with `model: haiku` remains the remedy. Open question 5 was updated to match.

2. **Pinning vs env var — agree, and added.** The same page confirms, verbatim, that `CLAUDE_CODE_SUBAGENT_MODEL` alone “doesn't change the model the built-in Explore and Plan subagents run on,” and that forcing every subagent, Explore included, requires `CLAUDE_CODE_SUBAGENT_MODEL` **and** `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` (v2.1.257+). The draft also notes an official consequence Gemma did not need to raise: while FORCE is on, definition `model` fields are ignored. That is why FORCE is documented as a blunt alternative, not the recommended fix for our mixed-model lanes.

3. **CursorBench dating — agree, figures confirmed.** 52.5 / 56.0 / 57.8 are CursorBench **4.0** from the Opus 5.5 system card §8.8 (22 Sep 2026). The live board at [cursor.com/cursorbench](https://cursor.com/cursorbench), fetched 7 Dec 2026, is **4.1**, changelog **18 Nov 2026**. Confirmed Opus 5.5 4.1 rows: 50.0% medium, 54.5% high, 56.7% Extra High (xhigh), 58.1% max. Both versions are now labeled and dated; “already present at medium” was softened because the 4.1 medium-to-high step is larger. Independently confirmed Sonnet 5.5 curves (4.0 card and 4.1 board) were added as a Rule 3 caveat; that was optional in the review, not a disagreement.

No remaining disagreements with the review on these three points.


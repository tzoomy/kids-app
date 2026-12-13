# agy model and effort rules (kids-app)

**APPROVED by Maor 2026-12-07 (relayed by the team lead); all efforts high, with one narrow `medium` exception since 2026-12-12**

Maor approved this ruleset on 2026-12-07 with one change: every task runs at `high` effort. There is no `low` anywhere, and `medium` only under the [narrow exception](#narrow-exception-maor-2026-12-12) of 2026-12-12 (`gemini-4-hydrogen-medium --effort medium` for `agy-handoff` and `/ci-triage` only). `xhigh` is allowed only when `high` fails, and that escalation must be stated. Images use Nano Banana in the Gemini app on the AI Pro plan only. No paid API.

Written 2026-12-07 (Asia/Jerusalem) by merging two research tracks:

- **Track A** (web research, this author): notes at `/workspace/gemini-expert/research/model-effort-track-a.md`
- **Track B** (`agy` `gemini-4-neon-high --effort high`, Google Search grounding): `/workspace/gemini-expert/research/model-effort-agy.md` (tmux `gemini:mer-research-2`, 21:07:20–21:13:50 Asia/Jerusalem). A first attempt in `gemini:mer-research` produced no report (headless `command` permission auto-denied at 21:06:53); the successful retry is the Track B source.

This document is the approved self-contained ruleset (this repo copy is canonical; the local box copies at `/workspace/ff-briefs/research/model-effort-gemini.md` and `/workspace/gemini-expert/model-effort-rules.md` are superseded or slimmed pointers, and this file wins if they differ). A figure is included only if a source was actually opened in Track A or, for Track B, was spot-checked (HTTP and/or a fetched page). Unchecked or contradictory Track B figures are marked **UNCONFIRMED** and are not used as the recommended default. Several blog.google URLs cited by Track B returned **HTTP 404** on 2026-12-07 and are not used as sources here.

## Narrow exception (Maor, 2026-12-12)

Maor approved one narrow exception to the all-high rule on 2026-12-12: `gemini-4-hydrogen-medium --effort medium` is allowed **only** for `agy-handoff` (handoff notes) and `/ci-triage` (CI log triage), to save quota. Every other task stays at `high`; `xhigh` only when `high` fails, and say so. `low` stays disallowed everywhere. Where this file says "all efforts high" or "no medium" for these two tasks, this exception wins.

## Status and activation

- Approved 2026-12-07 by Maor, relayed by the team lead (שצי), with the change that all efforts are `high` (narrow `medium` exception added 2026-12-12, below).
- The `--task` wrappers (`bin/agy-handoff`, `bin/agy-resume`, `bin/agy-lane-lib.sh`) are activated as part of this approval. Backups of the previous live wrappers remain at `bin/*.bak-20261207`.

## Cross-cutting rules

1. **All efforts are `high`** (Maor, approved 2026-12-07, relayed by the team lead), **except** handoff notes (`agy-handoff`) and CI log triage (`/ci-triage`), which may run `gemini-4-hydrogen-medium --effort medium` (Maor, 2026-12-12). No `low` anywhere, and no `medium` for any other task, including level JSON and file scans. Save quota by choosing the Hydrogen family instead of Neon where the task allows, not by lowering effort. `xhigh` only when `high` fails, and say so. Official docs do describe lower levels for summarization and general coding ([Gemini thinking](https://aistudio.google.com/docs/thinking); [Hydrogen developer guide](https://docs.cloud.google.com/gemini/platform/models/guides/gemini-4-hydrogen), both fetched 2026-12-07). Those recommendations are background only; Maor's approval overrides them for this team.
2. **Always pass explicit `--model` and `--effort`.** The effort must match the model id suffix when the id ends in `-low`, `-medium`, `-high`, `-xhigh`, or `-max` (Maor; confirmed against `agy models` on 2026-12-07).
3. **Start at `high` for every task. Reserve `xhigh` for cases where `high` fails, and say so** ([Gemini thinking](https://aistudio.google.com/docs/thinking); [Choosing a model](https://aistudio.google.com/docs/choosing-a-model)).
4. **Split long diffs.** If an inlined review diff is over about 40k tokens, split the review across fresh `agy -p` runs. This ~40k threshold is **team hygiene**, not an official Gemini source. A 1M context window is not a reason to dump a huge diff in one shot.
5. **Images use Nano Banana in the Gemini app on the AI Pro plan only. No paid API.** Never hand-coded SVG/vector. Nano Banana is not an `agy` slug (`agy models` on 2026-12-07 lists Neon, Carbon, Hydrogen, orchestrators, and Claude 5.5 only). `agy-handoff` / `agy-resume` must refuse image tasks. The API id `gemini-nano-banana-2.1` in the ruleset marks the image-model row; it is not a paid-API path.
6. **No hidden wrapper default.** The wrappers error if neither `--task` nor an explicit `--model`/`--effort` pair is given.
7. **Workshop levels are JSON only** (`src/content/workshop-levels/lNN.json`); a level PR should touch only those files (existing team rule).

Models available on this box (`agy models`, 2026-12-07): `gemini-4-neon-*`, `gemini-4-carbon-*`, `gemini-4-hydrogen-*`, orchestrators, and Claude 5.5 slugs. `gemini-3.8-flash` is not in this list.

## Machine-readable table

Pending wrappers parse only the `ruleset` fence below (ignore the rest of this file). Columns: `task|model|effort`. `n/a` means "not an agy text-model run".

```ruleset
task|model|effort
code-review|gemini-4-neon-high|high
plan-fact-check|gemini-4-neon-high|high
sim-analysis|gemini-4-neon-high|high
long-diff-review|gemini-4-neon-high|high
workshop-engine|gemini-4-neon-high|high
debugging|gemini-4-neon-high|high
planning|gemini-4-neon-high|high
ci-log-triage|gemini-4-hydrogen-medium|medium
code-file-scan|gemini-4-hydrogen-high|high
implementation|gemini-4-hydrogen-high|high
level-json|gemini-4-hydrogen-high|high
subagent-explore|gemini-4-hydrogen-high|high
handoff-notes|gemini-4-hydrogen-medium|medium
image-generation|gemini-nano-banana-2.1|n/a
image-editing|gemini-nano-banana-2.1|n/a
```

Accepted `--task` aliases: `file-scan` → `code-file-scan`; `ci-logs` / `ci-log` → `ci-log-triage`; `plan-check` → `plan-fact-check`; `long-diff` → `long-diff-review`; `feature-code` / `implementation-feature` → `implementation`; `workshop-engine-code` → `workshop-engine`; `level-json-authoring` → `level-json`; `root-cause` / `debug` → `debugging`; `plan` → `planning`; `subagent-exploration` / `explore` → `subagent-explore`; `handoff-writing` / `handoff` → `handoff-notes`.

## Summary table

| Task | Model | Effort | One-line reason | Key benchmark + date |
| --- | --- | --- | --- | --- |
| code-review | gemini-4-neon-high | high | Official default for complex coding; Neon leads Hydrogen on AA Engineering and Terminal-Bench 4.1 at high. | AA TB 4.1 Neon high 63.6% vs Hydrogen high 56.1% (comparison page fetched 2026-12-07). Vendor card TB 4.1 65.2% and CursorBench 4.1 65.4% omit the thinking level; live CursorBench labels 65.4% as Neon Extra High and Neon High as 63.7%. |
| plan-fact-check | gemini-4-neon-high | high | Knowledge-work judgment; keep Neon at official default `high`. | Vendor Neon Agents' Last Exam v1.1 75.8% (Nov 2026 card). No dedicated "plan fact-check" board. |
| sim-analysis | gemini-4-neon-high | high | Multimodal QA judgment; official `high` for multimodal work; Neon cheaper than Carbon on the shared Pro quota. | Vendor MKA 56.5% / Chartography 73.5% Neon vs Hydrogen 53.4% / 66.6% (Nov 2026 cards). Track B's MMMU-Pro ~89% is UNCONFIRMED (not opened). |
| long-diff-review | gemini-4-neon-high | high | Split diffs over ~40k tokens first (team hygiene, not an official source), then Neon high. | Vendor GraphWalks 256k–1M BFS F1 95.2% (Nov 2026 Neon card, level not stated) — not a reason to skip splitting. |
| workshop-engine | gemini-4-neon-high | high | Shared engine TypeScript is complex coding, not content JSON. Keep Neon high, not Carbon, unless Maor approves the cost. | Same TB/Engineering evidence as code review. Track B's LiveBench Coding 91.0 for Carbon is UNCONFIRMED (table not opened). |
| debugging | gemini-4-neon-high | high | Official Neon use case is repository-wide debugging. Escalate to `gemini-4-neon-xhigh` only if high falls short. | AA TB 4.1 Neon high 63.6%, xhigh 65.2% (fetched 2026-12-07). Vendor TB 4.1 65.2% and SWE-sweep 39.0% (Nov 2026 Neon card) do not state the thinking level. |
| planning | gemini-4-neon-high | high | Design/judgment at official `high`. Carbon leads some text arenas but costs more quota; not the default here. | Vendor Neon Agents' Last Exam v1.1 75.8% (Nov 2026). Third-party LMArena text 2026-12-07: Carbon 1539, Neon 1523 (High). |
| ci-log-triage | gemini-4-hydrogen-medium | medium | Maor's 2026-12-12 exception: medium on Hydrogen to save quota (agy `/ci-triage`). | Measured check 2026-12-07: medium matched high on one CI log and was faster (10s vs 14s); Maor still chose high. |
| code-file-scan | gemini-4-hydrogen-high | high | Approved: Hydrogen family, high effort. The medium check is background evidence only. | Measured check 2026-12-07: medium matched high on the globPatterns scan and was faster (8s vs 10s); Maor still chose high. |
| implementation | gemini-4-hydrogen-high | high | Official Hydrogen role is everyday coding. Escalate to Neon high for multi-file or architectural features. | Official Hydrogen card (12 Nov 2026). AA Engineering Hydrogen high 57 vs Neon high 65 (fetched 2026-12-07). |
| level-json | gemini-4-hydrogen-high | high | JSON-only content in `lNN.json`; approved at Hydrogen high. | No published JSON-authoring benchmark (UNCONFIRMED). |
| subagent-explore | gemini-4-hydrogen-high | high | Official Hydrogen role includes running as a sub-agent. Keep `high`, not medium. | Hydrogen card intended usage (12 Nov 2026). No dedicated code-search board (UNCONFIRMED as a dedicated score). |
| handoff-notes | gemini-4-hydrogen-medium | medium | Maor's 2026-12-12 exception: medium on Hydrogen to save quota (`agy-handoff`, `/handoff`). No low. | No dedicated handoff benchmark (UNCONFIRMED). |
| image-generation | gemini-nano-banana-2.1 | n/a | Nano Banana in the Gemini app on the AI Pro plan only. No paid API. Not an agy slug. Never SVG. | Gemini app image overview fetched 2026-12-07: Google AI Pro unlocks Nano Banana 2.1. |
| image-editing | gemini-nano-banana-2.1 | n/a | Same: Nano Banana in the Gemini app on the AI Pro plan only. No paid API. Not an agy slug. | Same Gemini app overview (fetched 2026-12-07). |

## Ordered rules by task

Each rule has a one-line reason, official URLs actually fetched in Track A (and spot-checked where Track B added a new official page), and benchmark evidence with dates.

### 1. Code review — `gemini-4-neon-high --effort high`

One-line reason: official default for complex coding; Neon leads Hydrogen at `high` on the opened coding-agent numbers.

Official URLs fetched: [Choosing a model](https://aistudio.google.com/docs/choosing-a-model), [Gemini thinking](https://aistudio.google.com/docs/thinking), [Neon model card](https://deepmind.google/models/model-cards/gemini-4-neon/) (published 18 Nov 2026).

Benchmarks: For Neon at `high`, lead with AA Terminal-Bench 4.1 Neon high 63.6% vs Hydrogen high 56.1%, and AA Engineering Neon high 65 vs Hydrogen high 57 (AA comparison page fetched 2026-12-07; the page has no per-row publish date). The Neon model card (published 18 Nov 2026) lists Terminal-bench 4.1 cheating-adjusted 65.2% and CursorBench 4.1 65.4%, and **does not state the thinking level**. The live [CursorBench 4.1](https://cursor.com/cursorbench) board (changelog 18 Nov 2026, fetched 2026-12-07) lists Gemini 4 Neon Extra High at 65.4% and Gemini 4 Neon High at 63.7%. AA lists Neon xhigh Terminal-Bench 4.1 at 65.2% and Neon high at 63.6%. Those vendor headlines therefore line up with xhigh / Extra High, not with high, and are not cited here as Neon-high evidence. SWE-sweep on the Neon card: 39.0% provider / 12.8% Mini-SWE, level not stated. Track B also cited an AA Coding Agent Index of 58.6 (2026-11-18); that index page was not opened here (**UNCONFIRMED**, not used).

### 2. Plan fact-check — `gemini-4-neon-high --effort high`

One-line reason: factual checking of a plan is knowledge-work judgment, which official docs put on Neon / `high`.

Official URLs fetched: [Neon model card](https://deepmind.google/models/model-cards/gemini-4-neon/), [Gemini thinking](https://aistudio.google.com/docs/thinking).

Benchmarks: Neon Agents' Last Exam v1.1 75.8% (Nov 2026 card). Hydrogen Agents' Last Exam v1.1 71.6% (Hydrogen card, 12 Nov 2026). No dedicated plan-fact-check leaderboard. Track B's LiveBench 2.0 Coding 89.7 was not independently opened on livebench.ai (**UNCONFIRMED** as used here; not copied into the default rationale).

### 3. Sim analysis — `gemini-4-neon-high --effort high`

One-line reason: screenshot / simulation QA is multimodal judgment; official `high` covers multimodal knowledge work, and Neon is cheaper than Carbon on the shared Pro quota.

Official URLs fetched: [Gemini thinking](https://aistudio.google.com/docs/thinking), [Neon model card](https://deepmind.google/models/model-cards/gemini-4-neon/), [Hydrogen model card](https://deepmind.google/models/model-cards/gemini-4-hydrogen/), [Carbon model card](https://deepmind.google/models/model-cards/gemini-4-carbon/).

Benchmarks: Neon MKA Climb WSR 56.5% and Chartography 73.5%; Hydrogen 53.4% and 66.6% (Nov 2026 cards). Carbon OSWorld-2.1 offline 81.5% is on the Carbon card (results as of Oct 2026) but is a computer-use benchmark, not screenshot-sim QA. Track B recommended Carbon medium and cited MMMU-Pro ~89%; that MMMU figure was not opened (**UNCONFIRMED**). Resolution: keep Neon high (see A vs B).

### 4. Long-diff review (>40k tokens) — split, then `gemini-4-neon-high --effort high`

One-line reason: split first (team hygiene); then the same Neon high pair as code review.

Official URLs fetched: [Neon model card](https://deepmind.google/models/model-cards/gemini-4-neon/) (GraphWalks), [What's new in Gemini 4 Neon](https://aistudio.google.com/docs/whats-new-gemini-4-neon/) (1M unified context).

Benchmarks: GraphWalks 256k–1M BFS F1 95.2% (Nov 2026 Neon card). Track A and Track B agree on Neon high plus splitting.

### 5. Workshop engine code — `gemini-4-neon-high --effort high`

One-line reason: shared engine TypeScript is complex / multi-file software engineering, not level JSON.

Official URLs fetched: [Choosing a model](https://aistudio.google.com/docs/choosing-a-model), [Neon model card](https://deepmind.google/models/model-cards/gemini-4-neon/).

Benchmarks: inherit code-review evidence (TB 4.1, AA Engineering). No dedicated "workshop engine" score (**UNCONFIRMED** as a dedicated board). Track B recommended Carbon high and cited LiveBench 2.0 Coding 91.0 and a 0.0% cheating rate; those LiveBench / bypass figures were not opened (**UNCONFIRMED**). Carbon is slower and costs more of the Pro quota (paid API list price $4 / $20 vs Neon $3 / $15, [pricing](https://ai.google.dev/gemini-api/docs/pricing) fetched 2026-12-07). Resolution: Neon high; escalate to Carbon only if Maor approves or Neon high is clearly not enough.

### 6. Debugging / root cause — `gemini-4-neon-high --effort high`

One-line reason: official Neon use case includes repository-wide debugging; reserve `xhigh` for when `high` fails.

Official URLs fetched: [Choosing a model](https://aistudio.google.com/docs/choosing-a-model), [Gemini thinking](https://aistudio.google.com/docs/thinking), [Neon model card](https://deepmind.google/models/model-cards/gemini-4-neon/).

Benchmarks: Neon TB 4.1 65.2%, SWE-sweep 39.0% (Nov 2026 card). Track B also claimed Terminal-Bench 4.1 at `xhigh` of 61.2% "Antigravity CLI", which conflicts with AA's Neon xhigh 65.2% (opened 2026-12-07). The 61.2% figure is **UNCONFIRMED** and is not used. Official guidance remains: start at high, use xhigh only if high falls short.

### 7. Planning — `gemini-4-neon-high --effort high`

One-line reason: planning is design/judgment; use official-default `high` on Neon, not Carbon, as the default (quota).

Official URLs fetched: [Gemini thinking](https://aistudio.google.com/docs/thinking), [Neon model card](https://deepmind.google/models/model-cards/gemini-4-neon/), [Choosing a model](https://aistudio.google.com/docs/choosing-a-model).

Benchmarks: Neon Agents' Last Exam v1.1 75.8% (Nov 2026). Third-party LMArena text snapshots on 2026-12-07: Carbon 1539, Neon 1523, Hydrogen 1502, with ChangeRadar labeling the Gemini 4 rows as High ([ChangeRadar](https://changeradar.ai/tools/lmarena), [LLMBenchmark](https://llmbenchmark.ai/benchmarks/lmarena-text)). A first-party LMArena HTML table was not loaded. Track B recommended Carbon high using those text-arena ranks plus an unopened LiveBench 91.0 and an unopened GraphWalks 96.2% for Carbon. Resolution: Neon high as the default; Carbon high is an optional escalation if Maor wants maximum text-arena reasoning and accepts the quota cost.

### 8. CI log triage — `gemini-4-hydrogen-medium --effort medium`

One-line reason: Maor's narrow 2026-12-12 exception allows `gemini-4-hydrogen-medium --effort medium` for `/ci-triage` to save quota (approved at Hydrogen high on 2026-12-07).

Official URLs fetched: [Hydrogen developer guide](https://docs.cloud.google.com/gemini/platform/models/guides/gemini-4-hydrogen) (`MEDIUM`: general coding, tool use, document Q&A), [Gemini thinking](https://aistudio.google.com/docs/thinking), [AA Neon vs Hydrogen](https://artificialanalysis.ai/models/comparisons/gemini-4-neon-vs-gemini-4-hydrogen).

Benchmarks: measured check 2026-12-07, run 47880570285. Both `gemini-4-hydrogen-high --effort high` and `gemini-4-hydrogen-medium --effort medium` named the same failed jobs, tests, expected/received values, and root cause. Wall time 14s high vs 10s medium. AA TB 4.1 Hydrogen high 56.1% / medium 28.3% / low 6.6% (fetched 2026-12-07) is an agentic terminal bench and is not the basis for this row. One paired sample only.

### 9. Code / file scan — `gemini-4-hydrogen-high --effort high`

One-line reason: approved Hydrogen high for mechanical reading. The measured medium check is background evidence only.

Official URLs fetched: [Choosing a model](https://aistudio.google.com/docs/choosing-a-model) (`medium` is a good fit on Neon and Hydrogen for interactive coding; `low` includes summarization), [Hydrogen developer guide](https://docs.cloud.google.com/gemini/platform/models/guides/gemini-4-hydrogen).

Benchmarks: measured check 2026-12-07. Question: where is the Workbox `globPatterns` list and which art folders does it cover (origin/main `a8e0efc`). Both Hydrogen high and Hydrogen medium gave the same correct answer. Wall time 10s high vs 8s medium. No dedicated file-scan board.

### 10. Implementation / feature code — `gemini-4-hydrogen-high --effort high`

One-line reason: official Hydrogen role is everyday coding; escalate to Neon high when the change is multi-file or architectural.

Official URLs fetched: [Hydrogen model card](https://deepmind.google/models/model-cards/gemini-4-hydrogen/) (published 12 Nov 2026; "everyday coding and agentic workflows", "iterative repository coding"), [Choosing a model](https://aistudio.google.com/docs/choosing-a-model) (Neon for complex / multi-file work).

Benchmarks: AA Engineering Hydrogen high 57 vs Neon high 65 (fetched 2026-12-07). Track B recommended Neon high as "Antigravity's default paid coding model" and cited CursorBench 65.4% / TB 65.2% (those two vendor figures are real, on the Neon card). Resolution: Hydrogen high as the default for ordinary features (quota + official everyday-coding role); escalate to `gemini-4-neon-high` when the work is complex. Do not start at `xhigh`.

### 11. Level JSON authoring — `gemini-4-hydrogen-high --effort high`

One-line reason: workshop levels are JSON only (`src/content/workshop-levels/lNN.json`); approved at Hydrogen high. No medium and no low.

Official URLs fetched: [Hydrogen developer guide](https://docs.cloud.google.com/gemini/platform/models/guides/gemini-4-hydrogen) (updated 2026-12-07), [Gemini thinking](https://aistudio.google.com/docs/thinking) (warns `xhigh` can overthink simpler prompts such as text or JSON extraction; pick the lowest level that meets the quality bar). Team rule on JSON-only level PRs.

Benchmarks: no published JSON-authoring score (**UNCONFIRMED** as a dedicated score). This row was not part of the four-run measured check.

### 12. Subagent exploration (code search / reading) — `gemini-4-hydrogen-high --effort high`

One-line reason: official Hydrogen intended usage includes fast execution "as sub-agents"; keep `high`, not medium.

Official URLs fetched: [Hydrogen model card](https://deepmind.google/models/model-cards/gemini-4-hydrogen/).

Benchmarks: no dedicated code-search board (**UNCONFIRMED** as a dedicated score). Track B recommended Hydrogen medium, citing AA Index ~41 and ~$0.80/task vs ~$1.87 at high. The AA cost/time at Hydrogen high ($1.87 / 8.6 min) and medium ($0.80 / 3.8 min) were on the AA comparison page fetched 2026-12-07 and are real, but the TB 4.1 drop at medium is also real. Resolution: keep high.

### 13. Handoff-note writing — `gemini-4-hydrogen-medium --effort medium`

One-line reason: short six-section current-state notes; Maor's narrow 2026-12-12 exception allows `gemini-4-hydrogen-medium --effort medium` for `agy-handoff` (approved at Hydrogen high on 2026-12-07). No low.

Official URLs fetched: [Hydrogen developer guide](https://docs.cloud.google.com/gemini/platform/models/guides/gemini-4-hydrogen) (`LOW`: classification, routing, summarization, and structured metadata extraction), [Choosing a model](https://aistudio.google.com/docs/choosing-a-model) (`low`: cost- and latency-sensitive chat, summarization, and straightforward tool calls).

Benchmarks: no dedicated handoff-note board (**UNCONFIRMED** as a dedicated score). Not part of the four-run measured check.

### 14. Image generation and editing — Nano Banana in the Gemini app (AI Pro only)

One-line reason: images use Nano Banana in the Gemini app on the AI Pro plan only. No paid API. Never hand-coded SVG. Not an `agy` slug; wrappers must refuse.

Official URLs fetched: [Gemini Nano Banana 2.1](https://aistudio.google.com/docs/models/gemini-nano-banana-2.1) (model code `gemini-nano-banana-2.1`, latest update October 2026; conversational editing; thinking levels on the image model are `minimal` / `medium` default / `high` — not `agy --effort`), [Gemini 3.1 Flash image / Nano Banana 2](https://aistudio.google.com/docs/models/gemini-3.1-flash-image) (`gemini-3.1-flash-image`), [Build with Nano Banana 2](https://blog.google/innovation-and-ai/technology/developers-tools/build-with-nano-banana-2/) (26 Feb 2026), [Latest models](https://aistudio.google.com/docs/latest-model) (lists `gemini-nano-banana-2.1` as the default high-efficiency image id).

Benchmarks: AA-Image-T2I v2.1, page fetched 2026-12-07: Nano Banana 2.1 Elo 1173±11 (7,224 samples); Nano Banana 2 (Gemini 3.1 Flash Image) 1145±10 (17,122 samples). [AA T2I leaderboard](https://artificialanalysis.ai/image/leaderboard/text-to-image). LMArena T2I was not loaded first-party; third-party mirrors checked 6 Dec / 20 Nov 2026 listed Nano Banana 2.1 around 1305 and Nano Banana 2 around 1256–1257. Track B's LMArena edit ~1428–1431 and AA edit ~1151–1152 were not opened (**UNCONFIRMED**, not used).

## Quota-cost note (Google AI Pro and the free API tier)

This team's `agy` path is **Google AI Pro / Antigravity**, which is a different product from the **Gemini Developer API** free tier. Official pages fetched 2026-12-07:

### Google AI Pro / Antigravity (`agy`)

- [Plans](https://antigravity.google/docs/plans/), [Pricing](https://antigravity.google/pricing/), [Models](https://antigravity.google/docs/models/).
- Paid Google AI Pro: "a high, generous quota, refreshed every five hours until the weekly limit is reached," with Neon, Carbon, and Hydrogen "within your shared Gemini quota." Official docs **do not publish a numeric prompt or token cap**.
- Quota is work-based: straightforward, fast tasks yield more prompts; more complex tasks consume more quota.
- Neon and Carbon are **not** on Free / Google AI Plus. Hydrogen is on all plans, including Free.
- Overages on Pro/Ultra can use purchased AI credits. **Do not purchase credits or change overage toggles unless Maor explicitly asks.**
- Exact remaining 5-hour and weekly usage is only in the Antigravity Settings / model selector (**UNCONFIRMED** as a published number).

Implication: Hydrogen high for mechanical work (CI logs, scans, exploration, handoff notes, ordinary implementation, level JSON) spends less of the shared compute-based quota than Neon high or Carbon. AA (fetched 2026-12-07) also measured API-style cost/time per Intelligence Index task of Neon high $3.74 / 15.1 min vs Hydrogen high $1.87 / 8.6 min — that is AA's harness, not the Pro quota unit, but the direction matches.

### Gemini Developer API free tier

- [Pricing](https://ai.google.dev/gemini-api/docs/pricing), [Rate limits](https://ai.google.dev/gemini-api/docs/rate-limits), Hydrogen and Neon model pricing tables (fetched 2026-12-07).
- Hydrogen: Free tier input, output (including thinking), and implicit cache are **free of charge**; paid $1.50 / $7.50 per 1M input/output. Grounding with Google Search is **not available** on the free tier. Free-tier content may be used to improve Google products.
- Neon: **not available** on the Free tier; paid $3.00 / $15.00 per 1M input/output.
- Carbon: not on the Free tier; paid $4.00 / $20.00; implicit cache $0.20 per 1M (same pricing page).
- Official rate limits are per project (RPM / TPM / RPD), vary by model and usage tier, and must be read in [AI Studio rate limits](https://aistudio.google.com/rate-limit). RPD resets at midnight Pacific Time. This run did **not** sign in to AI Studio, so no project-specific RPM/RPD is claimed. Third-party "5 RPM / 20 RPD" figures for Hydrogen are **UNCONFIRMED** in official tables and are not used.
- Nano Banana 2.1 (`gemini-nano-banana-2.1`) paid image output, official model page and [pricing](https://ai.google.dev/gemini-api/docs/pricing) fetched 2026-12-07: $0.0336 per 1K image, $0.0504 per 2K, $0.113 per 4K; API Free Tier input and output **Not available**.
- Nano Banana 2 (`gemini-3.1-flash-image`) API Free Tier input and output are also **Not available** on the same pricing page (fetched 2026-12-07). A footnote says it "Can be tested in Google AI Studio." The Gemini app overview says Nano Banana 2 is available for free and that a Google AI plan unlocks Nano Banana 2.1 ([image generation overview](https://gemini.google/overview/image-generation/), fetched 2026-12-07). Those are different products: app free access is not Developer API free-tier access.

## Track A vs Track B differences

How disagreements were resolved. Track B's first tmux window (`mer-research`) failed with a headless `command` permission deny and produced no report. Track B below means the successful retry (`mer-research-2`).

| Topic | Track A | Track B | Resolution |
| --- | --- | --- | --- |
| Code review, plan fact-check, long-diff, level-json, debugging | Neon high (except level-json Hydrogen high; debugging Neon high with xhigh escalate) | Same model/effort for those rows | **Agree on family for review/fact-check/long-diff/debugging.** Level JSON is `gemini-4-hydrogen-high --effort high` after Maor's approval. |
| CI log triage, file scan, subagent explore, handoff notes | Hydrogen **high** | Hydrogen **medium** (to save time/quota, while avoiding `low`) | **Resolved by Maor's approval (2026-12-07): all efforts high.** Hydrogen medium was not used then; since Maor's narrow 2026-12-12 exception, CI log triage (`/ci-triage`) and handoff notes (`agy-handoff`) may run `gemini-4-hydrogen-medium --effort medium`. File scan and subagent exploration stay Hydrogen high. The measured medium check is background evidence only. |
| Implementation / feature code | Hydrogen high, escalate to Neon high if complex | Neon high for all implementation | **A, with B's escalate path.** Official Hydrogen role is everyday coding; official Neon is for complex / multi-file work. Default Hydrogen high; escalate to Neon high when the feature is architectural or a first Hydrogen pass is not enough. |
| Workshop engine | Neon high | Carbon high | **A wins, with an escalation note.** Carbon is officially the slower, costlier frontier model. B's LiveBench Coding 91.0 and "0.0% cheating" were not opened. Default Neon high; Carbon high only if Maor approves or Neon high fails. |
| Planning | Neon high | Carbon high (LMArena text #1) | **A wins, with an escalation note.** Third-party text-arena snapshots do put Carbon first (1539 vs Neon 1523 on 2026-12-07), but planning does not by itself justify Carbon's quota cost as the default. |
| Sim analysis | Neon high | Carbon medium, citing MMMU-Pro ~89% and OSWorld 81.5% | **A wins.** OSWorld 81.5% is a real Carbon-card computer-use number (Oct 2026) but is not screenshot-sim QA. MMMU-Pro ~89% was not opened (**UNCONFIRMED**). Official multimodal `high` + opened MKA/Chartography favor Neon over Hydrogen; Carbon is not the default. |
| Image model id | `gemini-3.1-flash-image` (Nano Banana 2), from the Feb 2026 blog and that model page | `gemini-nano-banana-2.1` (Nano Banana 2.1) | **B, after a fetch.** Official 2.1 docs were opened on 2026-12-07: `gemini-nano-banana-2.1` is the current high-efficiency default and an update to Nano Banana 2. Both ids are documented. Wrappers refuse image tasks either way. |
| Image arena edit scores | AA T2I opened (2.1 = 1173±11; 2.0 = 1145±10); LMArena T2I only via third-party mirrors; edit board not opened | LMArena T2I ~1305 (2.1) and edit ~1428–1431; AA edit ~1151–1152 | **Use only opened T2I numbers.** Edit Elo from B is **UNCONFIRMED**. Third-party T2I ~1305 is mentioned as a mirror, not as a first-party export. |
| Neon `xhigh` Terminal-Bench | AA: xhigh 65.2%, high 63.6% (opened) | B: high 65.2% vs xhigh 61.2% "Antigravity CLI" | **Do not use B's 61.2%.** It was not opened and conflicts with the opened AA table. Official advice stays: reserve xhigh for when high falls short. |
| SWE-bench Verified, Aider, LiveCodeBench | No Gemini 4 scores found | Track B also reported no published Verified / Aider / LiveCodeBench Gemini 4 scores | **Agree** on the absence. |
| Source URLs | DeepMind cards, aistudio thinking/pricing/models, Antigravity plans, AA comparison, AA T2I | Several `blog.google/technology/ai/gemini-4-*.md` links | **Those blog URLs returned HTTP 404** on 2026-12-07 and are not used. Working official URLs from both tracks (aistudio, DeepMind, Antigravity plans, swebench.com, aider.chat, tbench.ai, livebench.ai, pricing, thinking) are used instead. |
| AA Intelligence Index version | v5.0.2 on the comparison page: Neon high 60, Hydrogen high 51, Hydrogen medium 41 | v5.0.1: Neon ~59.6–60, Hydrogen high ~50.8–51, medium ~41.2 | **Immaterial.** The opened AA page is v5.0.2; the integers match closely. This draft cites the opened page. |
| Quota | Pro 5-hour + weekly, no published numeric cap; API Hydrogen free of charge / Neon not on free tier; no official static RPM/RPD | Same official conclusions, including that RPM/RPD must be read in AI Studio | **Agree** on official quota facts. Track B's AA token-volume breakdown (e.g. "283M output tokens at xhigh") was not opened (**UNCONFIRMED**, not used). |

## Benchmarks considered

Checked 2026-12-07. Only numbers actually read at a source are listed.

### SWE-bench Verified

No published SWE-bench Verified score for Gemini 4 Neon, Hydrogen, or Carbon was found. Official page: https://www.swebench.com/verified.html (static HTML had no Gemini 4 rows). A `site:swebench.com` search for Gemini 4 Neon returned no results. Both tracks agree on the absence. Vendor cards instead publish **SWE-sweep** (not Verified): Neon 39.0% provider / 12.8% Mini-SWE (Neon card, published 18 Nov 2026); Hydrogen 13.5%; Carbon 9.6% (Carbon card, published 10 Nov 2026, results as of October 2026). Carbon SWE-sweep 9.6% was re-opened on the [Carbon model card](https://deepmind.google/models/model-cards/gemini-4-carbon/) on 2026-12-07 and is confirmed.

### Terminal-Bench

Vendor cards, Nov 2026, Terminal-Bench 4.1 cheating-adjusted (level not stated): Neon 65.2%; Hydrogen 57.0%. Carbon is reported on Terminal-Bench 4.0 (AA) at 65.2% (different edition; do not mix).

AA comparison page, fetched 2026-12-07, Terminal-Bench 4.1 by thinking level:

| Model | xhigh | high | medium | low |
| --- | --- | --- | --- | --- |
| Gemini 4 Neon | 65.2% | 63.6% | 55.1% | 32.8% |
| Gemini 4 Hydrogen | 55.1% | 56.1% | 28.3% | 6.6% |

Source: https://artificialanalysis.ai/models/comparisons/gemini-4-neon-vs-gemini-4-hydrogen

Google cards do **not** break official tables out by thinking level. The level split above is Artificial Analysis, not Google.

### Aider polyglot

Official leaderboard https://aider.chat/docs/leaderboards/ last updated 20 Nov 2025: no Gemini 4 entry (page searched). Leader: gpt-5 (high) 88.0%, dated 2025-08-23. Both tracks: no Gemini 4 Aider score.

### LiveCodeBench

No published LiveCodeBench score for Gemini 4 Neon, Hydrogen, or Carbon was found. Do not confuse this with **LiveBench 2.0** (different benchmark). Track B cited LiveBench figures; the LiveBench table was not opened in Track A, so those scores are **UNCONFIRMED** here and are not used in the defaults.

### LMArena (text) and WebDev Arena

WebDev, official LMArena Hugging Face snapshot, publish date 2026-12-04: Carbon (High) 1759.24 rank 6; Neon (xHigh) 1758.57 rank 7; Hydrogen (xHigh) 1700.69 rank 14. https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset

Text arena: first-party HTML was not loaded (and arena.ai returned HTTP 403 to this run's fetch). Third-party captures on 2026-12-07 agree: Carbon 1539, Argon 1528, Neon 1523, Hydrogen 1502, with High labels on the Gemini 4 rows (ChangeRadar, LLMBenchmark).

### Image arenas

AA-Image-T2I v2.1, fetched 2026-12-07: Nano Banana 2.1 1173±11 (7,224 samples); Nano Banana 2 1145±10 (17,122 samples). https://artificialanalysis.ai/image/leaderboard/text-to-image

LMArena T2I first-party board not loaded. Third-party: GenMagic 6 Dec 2026 (scores last changed 1 Dec) Nano Banana 2.1 1305, Nano Banana 2 1257; CogHut 20 Nov 2026 Nano Banana 2 1256±4. Image-edit first-party board not loaded; Track B's edit Elo is **UNCONFIRMED**.

### Vendor scores by thinking level

Not published on the DeepMind cards. The usable level split is the AA comparison page above.

## Official sources (effort, CLI, models, quota)

- [Gemini thinking](https://aistudio.google.com/docs/thinking)
- [Choosing a model](https://aistudio.google.com/docs/choosing-a-model)
- [What's new in Gemini 4 Neon](https://aistudio.google.com/docs/whats-new-gemini-4-neon/)
- [What's new in Gemini 4 Hydrogen](https://aistudio.google.com/docs/whats-new-gemini-4-hydrogen/)
- [Neon model card](https://deepmind.google/models/model-cards/gemini-4-neon/)
- [Hydrogen model card](https://deepmind.google/models/model-cards/gemini-4-hydrogen/)
- [Carbon model card](https://deepmind.google/models/model-cards/gemini-4-carbon/)
- [Antigravity plans](https://antigravity.google/docs/plans/), [pricing](https://antigravity.google/pricing/), [models](https://antigravity.google/docs/models.md)
- [agy /effort](https://antigravity.google/docs/cli/commands/effort/), [Headless mode](https://antigravity.google/docs/cli/headless/)
- [API pricing](https://ai.google.dev/gemini-api/docs/pricing), [API rate limits](https://ai.google.dev/gemini-api/docs/rate-limits)
- [Nano Banana 2.1](https://aistudio.google.com/docs/models/gemini-nano-banana-2.1), [Nano Banana 2](https://aistudio.google.com/docs/models/gemini-3.1-flash-image)
- `agy models` on this box, 2026-12-07

Note: the Antigravity App selector text describes a Medium default for some models; the API thinking docs and this draft use `high` as the Neon/Hydrogen default, matching Maor's "no low by default" correction and suffix-matched `--effort`.

## Measured check: Hydrogen high vs Hydrogen medium (2026-12-07)

Four `agy -p` runs, visible in tmux `gemini`, windows `mer-check-ci-high`, `mer-check-ci-med`, `mer-check-scan-high`, `mer-check-scan-med`. Started 21:21:48 Asia/Jerusalem. Model ids match the effort suffix: `gemini-4-hydrogen-high --effort high` and `gemini-4-hydrogen-medium --effort medium` (`agy models`, 2026-12-07). Prompts were inlined snapshots (no tool calls), so this checks reading and extraction, not a long agentic loop. One pair per task. Outputs: `/workspace/gemini-expert/research/mer-check/`.

### CI log triage

Source: `gh run view 47880570285 --repo tzoomy/kids-app --log-failed` (PR "Workshop levels 05-12 (JSON only)", branch `feat/workshop-levels-05-12`, started 2026-12-07 19:35 Asia/Jerusalem). The prompt used a failure excerpt of that log, not the full 175 KB log.

Ground truth, verified from the log:
- Failed jobs: `test-and-build`, `e2e shard 2/4`, and the aggregate `e2e` job.
- Unit: `tests/unit/workshop-l2-l4.registry.test.ts`, 3 failed. LEVELS / progression: expected `[1, 2, 3, 4]`, received `[1, 2, 3, 4, 5, 6, 7, 8, 11]`. PREVIEW_LEVELS: expected scenes for 1–4, received extra `WorkshopL5Scene` … `WorkshopL8Scene` and `WorkshopL11Scene`.
- E2E: `tests/e2e/workshop-l2-l4.spec.ts:148` AC-10 journey by taps, assertion "the hub after Continue": expected `4`, received `5` (including retry).
- Likely cause: the branch added workshop levels 5, 6, 7, 8, and 11, so the registry and resume progression go past L4, while the older L2–L4 tests still expect only L1–L4 and treat L4 as the end.

| Run | Model | Effort | Wall time | Correct vs ground truth |
| --- | --- | --- | --- | --- |
| mer-check-ci-high | gemini-4-hydrogen-high | high | 14s | Yes. Same jobs, tests, expected/received, and cause. |
| mer-check-ci-medium | gemini-4-hydrogen-medium | medium | 10s | Yes. Same jobs, tests, expected/received, and cause. |

### Code / file scan

Question: where is the Workbox `globPatterns` list, and which art folders does it cover? Snapshots from `origin/main` `a8e0efc`.

Ground truth:
- `vite.config.ts`, `VitePWA` → `workbox.globPatterns`: `['**/*.{js,css,html,woff,woff2,json,svg,png,webmanifest,ico,mp3}']`.
- The glob is by file extension (`**/*`), not by folder name. `webp` is not in the list.
- `public/art` folders that are `.svg` only (covered): animals, buildings, characters, coloring, colouring, flowers, foods, fx, homes, instruments, items, magnet, palette, props, puppet, scenes, stickers, train, ui, wardrobe, word-train.
- `public/art` folders that are `.webp` only (not covered by `globPatterns`): game-shell, mystery-egg. Runtime caching in the same file does match webp, but that is not precache `globPatterns`.

| Run | Model | Effort | Wall time | Correct vs ground truth |
| --- | --- | --- | --- | --- |
| mer-check-scan-high | gemini-4-hydrogen-high | high | 10s | Yes. File, glob, extension-based, 21 svg folders covered, game-shell and mystery-egg not covered. |
| mer-check-scan-medium | gemini-4-hydrogen-medium | medium | 8s | Yes. Same answer. |

**Background evidence only.** Medium matched high on both tasks and was slightly faster (CI 10s vs 14s; scan 8s vs 10s). Maor approved all efforts at `high` on 2026-12-07, so this check did not set the ruleset then; since 2026-12-12, CI log triage (`/ci-triage`) may run Hydrogen medium under the narrow exception. Caveat: one sample each, inlined inputs, short wall times that include CLI startup.

## Peer review resolution

Review: `/workspace/ff-briefs/research/review-of-gemini.md` (Claudia, verdict AGREE WITH CHANGES). Sources below were re-opened on 2026-12-07.

1. **Narrow "always high".** **Accept.** Re-opened [Gemini thinking](https://aistudio.google.com/docs/thinking): Neon and Hydrogen default to `high`; the page says "Start with `high` for most complex tasks" and "pick the lowest `thinking_level` that meets your quality bar"; `xhigh` can overthink simpler prompts such as text or JSON extraction. Re-opened [Choosing a model](https://aistudio.google.com/docs/choosing-a-model): `low` includes summarization; `medium` is a good fit on Neon and Hydrogen for interactive coding; same "lowest level that passes your quality bar". Re-opened [Hydrogen developer guide](https://docs.cloud.google.com/gemini/platform/models/guides/gemini-4-hydrogen) (updated 2026-12-07): `LOW` for summarization and structured metadata extraction; `MEDIUM` for general coding, tool use, document Q&A; `HIGH` default for multi-step agentic tool loops, code generation, architectural refactoring. Re-opened [AA Neon vs Hydrogen](https://artificialanalysis.ai/models/comparisons/gemini-4-neon-vs-gemini-4-hydrogen): Terminal-Bench 4.1 Hydrogen high 56.1%, medium 28.3%, low 6.6%, xhigh 55.1% (xhigh slightly below high). AutomationBench-AA Hydrogen high 74.4% / medium 72.0% is much flatter. That peer-review change allowed `medium`. **Superseded by Maor's approval on 2026-12-07:** all efforts are `high`; no `medium` and no `low`. Since 2026-12-12, `medium` is allowed only under the narrow exception (`agy-handoff`, `/ci-triage`).

2. **Do not cite vendor Neon TB 4.1 65.2% or CursorBench 65.4% as Neon high.** **Accept.** Re-opened [Neon model card](https://deepmind.google/models/model-cards/gemini-4-neon/) (published 18 Nov 2026): TB 4.1 65.2% and CursorBench 4.1 65.4%, thinking level not stated. Re-opened [CursorBench 4.1](https://cursor.com/cursorbench) (changelog 18 Nov 2026): Gemini 4 Neon Extra High 65.4%, Gemini 4 Neon High 63.7%. AA: Neon xhigh TB 4.1 65.2%, Neon high 63.6%. The summary table now leads with the AA high figures and labels the vendor headlines as level-not-stated / Extra High.

3. **Image rule: 2.1 not on API free tier; name free-API fallback `gemini-3.1-flash-image`; say it is not an agy slug.** **Accept in part; push back on the free-API fallback.** Re-opened [Nano Banana 2.1](https://aistudio.google.com/docs/models/gemini-nano-banana-2.1) and [pricing](https://ai.google.dev/gemini-api/docs/pricing): 2.1 API Free Tier input/output **Not available**. Re-opened [Nano Banana 2 / gemini-3.1-flash-image](https://aistudio.google.com/docs/models/gemini-3.1-flash-image) and the pricing page section for it: API Free Tier input/output **Not available** as well (footnote: "Can be tested in Google AI Studio"). Re-opened [Gemini image overview](https://gemini.google/overview/image-generation/): Nano Banana 2 is the free Gemini-app image model; Google AI Pro, Plus, and Ultra unlock Nano Banana 2.1. `agy models` on 2026-12-07 has no Nano Banana slug. So: state that 2.1 is not on the API free tier, that it is not an agy slug, and that AI Pro covers 2.1 in the Gemini app. Do **not** call `gemini-3.1-flash-image` a free Developer API fallback.

4. **Move handoff notes and level JSON to Hydrogen medium; measured check for CI triage and scans; implementation stays Hydrogen high.** **Superseded by Maor's approval.** The peer-review acceptance of medium is reversed: on 2026-12-07 Maor approved all efforts at `high`. The four medium rows (`ci-log-triage`, `code-file-scan`, `level-json`, `handoff-notes`) were set to `gemini-4-hydrogen-high --effort high`; since 2026-12-12, `ci-log-triage` and `handoff-notes` may run `gemini-4-hydrogen-medium --effort medium` under the narrow exception. Implementation stays Hydrogen high. The measured medium check is background evidence only.

5. **Label the ~40k diff split as team hygiene, not an official source.** **Accept.** Cross-cutting rule 4 and the long-diff summary row now say the ~40k threshold is team hygiene, not an official Gemini source.

6. **Carbon SWE-sweep 9.6%.** **Verified; keep the figure.** Re-opened [Carbon model card](https://deepmind.google/models/model-cards/gemini-4-carbon/) (published 10 Nov 2026; results as of October 2026): Agentic coding, SWE-sweep, Gemini 4 Carbon **9.6%**. Not marked UNCONFIRMED.

## Disagreements for Maor — resolved

Maor approved the ruleset on 2026-12-07 (relayed by the team lead) with one change: everything runs at `high` effort, with no `medium` and no `low` anywhere (since 2026-12-12, `medium` only under the narrow exception for `agy-handoff` and `/ci-triage`).

1. **Free Developer API image fallback.** **Resolved:** images use Nano Banana in the Gemini app on the AI Pro plan only. No paid API. There is no free Developer API image fallback in this ruleset.
2. **Medium for handoff notes, level JSON, CI triage, and file scans.** **Resolved:** all four rows are `gemini-4-hydrogen-high --effort high` (since 2026-12-12, `ci-log-triage` and `handoff-notes` may run `gemini-4-hydrogen-medium --effort medium` under the narrow exception). The measured medium check stays in this file as background evidence only.


# Voice-clip rendering (Gemini TTS)

Renders the app's spoken lines with the free Gemini TTS tier (`gemini-3.8-flash-tts`, voice Leda) into `public/audio/{lang}/*.mp3` and lists only clips that exist in `src/content/audio-manifest.json`. Lines without a clip fall back to device TTS. This does not write Workshop (`public/audio/mystery-egg/`) or shell (`public/audio/game-shell/`) files.

## Setup

From the repo root, with `GEMINI_API_KEY` in the environment (the same key `generate_voice.py` already expects; do not create a new key or use a paid tier):

```bash
python scripts/tts/generate_voice.py --dry-run --lang fr
```

The script never prints the key. It waits 25 seconds between requests (~3 RPM) and **stops immediately on HTTP 429 / quota errors**, keeping any clips already written.

## French-first queue

`fr-queue.json` is the prioritized list of French lines whose text is already on main but have no current clip. Order:

1. Picnic high-frequency asks (`picnic.ask.one-each`, `missing`, `load.*`)
2. Sorting Beds rules, switches, and words
3. Memory card names and relation sentences (`memory.*.fr`, listed in `game-lines.json` from the Memory game's own line builders)
4. Picnic numbers
5. Restaurant gaps (`countattr.*`, then two-item `pair.*`)
6. Picnic add/sub asks
7. Other non-combo game asks and success lines
8. Combinatorial leftovers (`seq.*`, suitcase two-item requests, …)

Rebuild the queue after new texts land on main:

```bash
python scripts/tts/generate_voice.py --refresh-queue
```

## Batch 2 (2026-12-06)

89 free-tier requests, then **HTTP 429 at about 11:06 Asia/Jerusalem on 2026-12-06** ("100 requests per day on Tier 1", retry in ~22h53m, so after about 10:00 on 2026-12-07). Rendered 119 ids (118 clip files): the 37 ids #189 dropped, the 4 `hiding.lion` roar ids, the #191 Memory lines, and 54 of the rest. 572 clips remain pending on main text (`fr-queue.json`). Resume: `python scripts/tts/generate_voice.py --lang fr --max-requests 90` with a fresh `VOICE_RAW_DIR`.

- `RENDER_TEXT` in `generate_voice.py` overrides the text sent to the TTS for four lion ids ("Grrr" instead of "Rrrah"); the app text and its hash are unchanged.
- Since #191 merged, all Memory lines (names, `memory.{pairId}.relation.fr`, praise) are listed in `game-lines.json`; `memory_lines` skips ids already listed there. The 24 Memory clips rendered in this batch, plus `memory.praise.fr`, matched main's text and are registered in the manifest (`--bootstrap-hashes`, then `--resplit-only`, no API calls).

## Resume a quota-limited run

Request batching (since 2026-12-05, after Who's Hiding and Balloon takes drifted by one line and ad-libbed "Wouf ! Wouf !"):

- A line with an onomatopoeia or short exclamation (`Ouaf !`, `Miaou, miaou !`, `Grrr ! Il est grand…`) or a line of at most two words always gets **its own request**, never a batch with sentences.
- Other lines go **at most 4 per request** (`--batch-max` lowers it), and near-identical lines (`Où est le chat ?` / `Où est le lion ?`, `Éclate le nombre douze / treize !`) never share a request.
- Each take is all or nothing: if the confident speech-segment count does not equal the line count (or a duration / RMS check fails), it is logged as `SPLIT UNSURE` and nothing from it is published. A doubtful fresh take is retried once, each line alone; a second doubtful take leaves the line on device TTS.
- `--ids-file FILE` limits a run to given ids, in file order (a `#` line starts a new section that is never batched with the previous one). Use a fresh `VOICE_RAW_DIR` for a re-render so old raw takes are kept.

The script stops immediately on HTTP 429; do not raise the tier or use a paid key. On 2026-12-05 a shared free key completed more than 50 requests in one day without a 429, so the older ~10 RPD assumption may be low — still treat 429 as the cap and resume the next day. To continue where a previous run stopped (current clips are skipped):

```bash
python scripts/tts/generate_voice.py --lang fr --max-requests 8
```

Optional: keep raw API takes out of the repo with `VOICE_RAW_DIR` (default `../voice-p1/raw`). After a 429 (the script exits with code 3), wait until the next daily reset and run the same command again, with the same `VOICE_RAW_DIR` and `--ids-file`: published clips are skipped (their hashes are saved after each take) and cached raw takes are re-split without a new request. A failed silence-split can be retried without a new request using `--resplit-only` if the raw wav is still in `VOICE_RAW_DIR`.

Hand-checked split points live in `verified-splits.json` and are applied with `apply_verified_splits.py` (no API calls).

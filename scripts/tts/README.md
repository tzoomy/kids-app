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
3. Memory card names (`memory.{item}.fr` from `src/content/memory-pairs.json`)
4. Picnic numbers
5. Restaurant gaps (`countattr.*`, then two-item `pair.*`)
6. Picnic add/sub asks
7. Other non-combo game asks and success lines
8. Combinatorial leftovers (`seq.*`, suitcase two-item requests, …)

Rebuild the queue after new texts land on main:

```bash
python scripts/tts/generate_voice.py --refresh-queue
```

## Resume a quota-limited run

Short words (memory names, numbers) go in batches of 8; longer lines in batches of 16. The script stops immediately on HTTP 429; do not raise the tier or use a paid key. On 2026-12-05 a shared free key completed more than 50 requests in one day without a 429, so the older ~10 RPD assumption may be low — still treat 429 as the cap and resume the next day. To continue where a previous run stopped (current clips are skipped):

```bash
python scripts/tts/generate_voice.py --lang fr --max-requests 8
```

Optional: keep raw API takes out of the repo with `VOICE_RAW_DIR` (default `../voice-p1/raw`). After a 429, wait until the next daily reset and run the same command again. A failed silence-split can be retried without a new request using `--resplit-only` if the raw wav is still in `VOICE_RAW_DIR`.

Hand-checked split points live in `verified-splits.json` and are applied with `apply_verified_splits.py` (no API calls).

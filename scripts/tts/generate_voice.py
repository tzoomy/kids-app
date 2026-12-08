#!/usr/bin/env python3
"""Render the app's voice lines with Gemini TTS (gemini-3.8-flash-tts, voice Leda).

Usage (from the repo root, with GEMINI_API_KEY in the environment):
    python scripts/tts/generate_voice.py [--dry-run] [--max-requests N] [--resplit-only]
    python scripts/tts/generate_voice.py --lang fr --max-requests 8
    python scripts/tts/generate_voice.py --refresh-queue

- Line list comes from src/content/games/animal-restaurant.json (food prompts,
  thanks, and attr.* / not.* colour lines, en + fr), src/content/voice-lines-he.json
  (Hebrew guidance), and the decided Kitchen Orchestra French pan line
  (orchestra.play.pan.fr = "Joue sur la poêle !"), plus every game line in
  scripts/tts/game-lines.json (generated from the games' own line builders by
  tests/unit/gameVoiceLines.test.ts; lines with the same language and text share one clip).
  Memory lines (memory.{item}.fr / .he and memory.{pairId}.relation.fr) come from there too:
  game-lines.json is their single source, so each id is emitted exactly once.
- French lines that still need a clip are ordered by scripts/tts/fr-queue.json
  (picnic asks, sorting, memory names, restaurant gaps, then the rest). Rebuild the
  queue with --refresh-queue. Use --lang fr to request only French clips.
- Lines that still need a clip are requested in priority order, one API
  request per batch. Request-time rule (needs_own_request / chunk_lines): a line
  with an onomatopoeia or short exclamation ("Ouaf !", "Miaou, miaou !"), or a
  line of at most two words, always gets its own request; other lines go at most
  REQUEST_BATCH_MAX (4) per request (--batch-max lowers it), and near-identical
  lines never share a request. --ids-file limits a
  run to given ids, in file order. The free tier is treated as ~3 RPM / ~10 RPD; this script
  waits SLEEP_BETWEEN_S seconds between requests and stops immediately on 429.
  Resume later by running the same --lang fr command; current clips are skipped.
- Batches are separated by pause tags, then split locally (split_points): lines
  are aligned to the take's speech segments by text length, with onomatopoeia
  ("Ouaf !", "Miaou,") as their own units so the long pause after them stays
  inside the line. A batch whose speech segments do not match its lines, or whose
  alignment is ambiguous, is logged as SPLIT UNSURE and not published. A
  single-line take is refused when it has more confident speech segments than
  the line has phrases, or a duration far from its text. A take is all or
  nothing; a doubtful fresh take is retried once smaller (each line alone),
  then left on device TTS. The run exits with code 3 when a 429 / quota error
  stopped it. Always listen to new clips. When a boundary
  is wrong, record hand-checked points in scripts/tts/verified-splits.json and
  re-cut with scripts/tts/apply_verified_splits.py (no API calls).
- Each clip is trimmed, loudness-normalized and encoded as mono 24 kHz 48 kbps
  MP3 into public/audio/{lang}/. src/content/audio-manifest.json is rewritten to
  list only clips that exist, so missing lines fall back to device TTS.
- Raw API takes are cached outside the repo (VOICE_RAW_DIR, default
  ../voice-p1/raw) so a re-split never needs another request.
- src/content/audio-text-hashes.json records the text each clip was rendered from;
  editing a sentence makes its batch re-render on the next run (and fails CI until then).
- Requires Python 3.9+ and ffmpeg (already used for existing clips). Talks to the
  Gemini API over HTTPS with urllib; never prints the API key; no extra Python
  packages.
"""
from __future__ import annotations

import argparse
import base64
import array
import hashlib
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
import wave
from collections import defaultdict, deque
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CONTENT = ROOT / "src/content/games/animal-restaurant.json"
HE_LINES = ROOT / "src/content/voice-lines-he.json"
MANIFEST = ROOT / "src/content/audio-manifest.json"
HASHES = ROOT / "src/content/audio-text-hashes.json"
GAME_LINES = ROOT / "scripts/tts/game-lines.json"
QUEUE = ROOT / "scripts/tts/fr-queue.json"
OVERRIDES_FILE = ROOT / "scripts/tts/voice-overrides.json"
AUDIO_DIR = ROOT / "public/audio"
RAW_DIR = Path(os.environ.get("VOICE_RAW_DIR", ROOT.parent / "voice-p1" / "raw"))
REPORT = RAW_DIR.parent / "report.json"

MODEL_ID = "gemini-3.8-flash-tts"
VOICE = "Leda"
STYLE = "warm, cheerful, slow and clear, speaking to a 2 to 5 year old"
LANG_CODES = {"en": "en-US", "fr": "fr-FR", "he": "he-IL"}
PAUSE_TAG = "<long pause>"
# Legacy batch size, only used by --resplit-only to find old cached takes.
BATCH_MAX = {"en": 16, "fr": 16, "he": 15}
# Request-time batching (decided 2026-12-05 after the Who's Hiding / Balloon
# drift, where 16-line takes shifted lines by one and ad-libbed onomatopoeia):
# - a line with an onomatopoeia / short exclamation, or a short line (at most
#   SOLO_MAX_WORDS words), always gets its own request, never a batch;
# - other lines are batched at most REQUEST_BATCH_MAX per request.
# - near-identical lines (word similarity >= SIMILAR_LINES, e.g. "Où est le
#   chat ?" / "Où est le lion ?", "Éclate le nombre douze / treize !") never
#   share a request: the model swaps or shifts their one differing word, and
#   no split check can see that.
REQUEST_BATCH_MAX = 4
SOLO_MAX_WORDS = 2
SIMILAR_LINES = 0.5
SLEEP_BETWEEN_S = 25
SAMPLE_RATE = 24000
API_URL = "https://generativelanguage.googleapis.com/v1beta/interactions"

# Decided 2026-11-12: French pan name is poêle. The game JSON on main still says
# tambour; this clip is recorded to the decided text. Do not read the stale JSON
# string or the clip will be wrong.
POELE_LINE = {
    "id": "orchestra.play.pan.fr",
    "lang": "fr",
    "text": "Joue sur la poêle !",
    "path": "audio/fr/orchestra-play-pan.mp3",
}

MIN_DURATION_S = 0.5
MIN_DURATION_EXCL_S = 0.3  # "Toc !" alone can be shorter than a word
MAX_DURATION_S = 18.0
MIN_RMS = 200.0
MIN_PEAK = 1000


# Per-id render-text overrides: the TTS request says this instead of the app text.
# The app text (and its recorded hash) is unchanged. Maor wants the lion roar as "Grrr", not "Rrrah".
RENDER_TEXT = {
    "hiding.lion.sound.fr": "Grrr, grrr !",
    "hiding.lion.hint.name-sound.fr": "Où est le lion ? Grrr, grrr !",
    "hiding.lion.name-sound.fr": "Où est le lion ? Grrr, grrr !",
    "hiding.lion.hint.clue.fr": "Grrr, grrr ! Il est grand et il a une crinière.",
}


def render_text(line: dict) -> str:
    return RENDER_TEXT.get(line["id"], line["text"])


def log(msg: str) -> None:
    print(msg, flush=True)


def redact(text: str) -> str:
    key = os.environ.get("GEMINI_API_KEY") or ""
    text = re.sub(r"AIza[0-9A-Za-z_-]{20,}", "[REDACTED]", text or "")
    return text.replace(key, "[REDACTED]") if key else text


# ---------------------------------------------------------------- line list

def food_slug(item_id: str, count: str) -> str:
    return f"{item_id}-{count}"


def collect_lines() -> list[dict]:
    content = json.loads(CONTENT.read_text(encoding="utf-8"))
    lines: list[dict] = []
    for lang in ("en", "fr"):
        for item in content["items"]:
            for count, text in item["prompts"].get(lang, {}).items():
                lines.append({
                    "id": f"food.{item['id']}.{count}.{lang}",
                    "lang": lang,
                    "text": text,
                    "path": f"audio/{lang}/{food_slug(item['id'], count)}.mp3",
                })
            for variant in item.get("variants") or []:
                color = variant["color"]
                lines.append({
                    "id": f"attr.{item['id']}.{color}.{lang}",
                    "lang": lang,
                    "text": variant[lang]["pick"],
                    "path": f"audio/{lang}/attr-{item['id']}-{color}.mp3",
                })
                lines.append({
                    "id": f"not.{item['id']}.{color}.{lang}",
                    "lang": lang,
                    "text": variant[lang]["not"],
                    "path": f"audio/{lang}/not-{item['id']}-{color}.mp3",
                })
        for i, text in enumerate(content["thanks"][lang]):
            lines.append({"id": f"thanks.{lang}.{i}", "lang": lang, "text": text, "path": f"audio/{lang}/thanks-{i}.mp3"})
    he = json.loads(HE_LINES.read_text(encoding="utf-8"))
    for key, text in he.items():
        if key.startswith("_"):
            continue
        slug = re.sub(r"([a-z])([A-Z])", r"\1-\2", key).replace(".", "-").lower()
        lines.append({"id": f"he.{key}", "lang": "he", "text": text, "path": f"audio/he/{slug}.mp3"})
    lines.append(dict(POELE_LINE))
    lines.extend(game_lines(lines))
    return lines


def game_slug(line_id: str, lang: str) -> str:
    base = line_id[: -len(lang) - 1] if line_id.endswith(f".{lang}") else line_id
    if base.startswith("he."):
        base = base[3:]
    base = re.sub(r"([a-z0-9])([A-Z])", r"\1-\2", base).lower()
    return re.sub(r"[^a-z0-9]+", "-", base).strip("-")


def game_lines(existing: list[dict]) -> list[dict]:
    """Game lines from scripts/tts/game-lines.json (kept in sync by tests/unit/gameVoiceLines.test.ts).

    Lines with the same language and text share one clip: the first line's path (or an existing clip's).
    Combinatorial pair requests get priority 9 so they render last.
    """
    if not GAME_LINES.exists():
        return []
    data = json.loads(GAME_LINES.read_text(encoding="utf-8"))
    by_text = {(l["lang"], l["text"]): l["path"] for l in existing}
    used_paths = {l["path"] for l in existing}
    out = []
    for g in data["lines"]:
        key = (g["lang"], g["text"])
        path = by_text.get(key)
        if path is None:
            path = f"audio/{g['lang']}/{game_slug(g['id'], g['lang'])}.mp3"
            if path in used_paths:
                raise RuntimeError(f"clip path collision for {g['id']}: {path}")
            by_text[key] = path
            used_paths.add(path)
        out.append({"id": g["id"], "lang": g["lang"], "text": g["text"], "path": path, "game": g["game"], "combo": bool(g.get("combo"))})
    return out


def classify_fr_line(line: dict) -> tuple[int, str]:
    """Priority (lower first) and group for a French line in fr-queue.json."""
    lid = line["id"]
    if (
        lid.startswith("picnic.ask.one-each.")
        or lid.startswith("picnic.ask.missing.")
        or lid.startswith("picnic.ask.load.")
    ):
        return 10, "picnic-asks"
    if lid.startswith("sorting.") or line.get("game") == "sorting-beds":
        return 20, "sorting"
    if lid.startswith("memory."):
        return 30, "memory-names"
    if lid.startswith("picnic.number."):
        return 40, "picnic-numbers"
    if lid.startswith("countattr."):
        return 50, "restaurant-countattr"
    if lid.startswith("pair."):
        return 51, "restaurant-pairs"
    if lid.startswith("picnic.ask.add.") or lid.startswith("picnic.ask.sub."):
        return 60, "picnic-add-sub"
    if line.get("combo") or lid.startswith("seq."):
        return 90, "combo-rest"
    return 80, "other"


def unique_stale(lines: list[dict], hashes: dict) -> list[dict]:
    stale: list[dict] = []
    seen_paths: set[str] = set()
    for line in lines:
        if is_pending(line["id"]):
            continue
        if not clip_is_current(line, hashes) and line["path"] not in seen_paths:
            seen_paths.add(line["path"])
            stale.append(line)
    return stale


def lines_by_path(lines: list[dict]) -> dict[str, list[dict]]:
    grouped: dict[str, list[dict]] = defaultdict(list)
    for line in lines:
        grouped[line["path"]].append(line)
    return grouped


def best_fr_class(path_lines: list[dict]) -> tuple[int, str, dict]:
    """Lowest priority wins so a shared Memory name is not left in a later group."""
    ranked = [(classify_fr_line(l), l) for l in path_lines]
    (priority, group), chosen = min(ranked, key=lambda item: (item[0][0], item[1]["id"]))
    return priority, group, chosen


def write_fr_queue(lines: list[dict], hashes: dict) -> dict:
    """Rewrite scripts/tts/fr-queue.json from French texts that have no current clip."""
    by_path = lines_by_path(lines)
    entries = []
    for line in unique_stale(lines, hashes):
        if line["lang"] != "fr":
            continue
        path_lines = [l for l in by_path[line["path"]] if l["lang"] == "fr"]
        priority, group, chosen = best_fr_class(path_lines)
        shared = sorted({l["id"] for l in path_lines})
        entry = {
            "id": chosen["id"],
            "lang": "fr",
            "text": chosen["text"],
            "path": chosen["path"],
            "game": chosen.get("game") or "core",
            "priority": priority,
            "group": group,
            "combo": bool(chosen.get("combo")),
            "status": "pending",
        }
        if len(shared) > 1:
            entry["sharedIds"] = shared
        entries.append(entry)
    entries.sort(key=lambda e: (e["priority"], e["combo"], e["id"]))
    by_group: dict[str, int] = {}
    for e in entries:
        by_group[e["group"]] = by_group.get(e["group"], 0) + 1
    payload = {
        "_comment": (
            "Prioritized French TTS queue for the French-first work. Lists FR lines "
            "whose text is already on main but have no current clip. Resume with: "
            "python scripts/tts/generate_voice.py --lang fr --max-requests 8 "
            "(requires GEMINI_API_KEY; stops on 429; never use a paid key). "
            "Rebuild with --refresh-queue after new texts land on main. See scripts/tts/README.md."
        ),
        "updated": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "totals": {"pending": len(entries), "byGroup": by_group},
        "lines": entries,
    }
    QUEUE.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return payload


def refresh_queue_statuses(lines: list[dict], hashes: dict) -> None:
    """Mark queue rows done when their clip is current; keep pending rows in order."""
    if not QUEUE.exists():
        write_fr_queue(lines, hashes)
        return
    data = json.loads(QUEUE.read_text(encoding="utf-8"))
    current_paths = {l["path"] for l in lines if clip_is_current(l, hashes)}
    current_ids = {l["id"] for l in lines if clip_is_current(l, hashes)}
    known = {e["id"] for e in data.get("lines", [])}
    known_paths = {e.get("path") for e in data.get("lines", [])}
    for e in data.get("lines", []):
        done = e["id"] in current_ids or e.get("path") in current_paths or any(
            sid in current_ids for sid in e.get("sharedIds", [])
        )
        e["status"] = "done" if done else "pending"
    # Append newly discovered missing FR lines (e.g. after a content update).
    # Skip ids or paths already in the queue (shared clips must stay one row).
    for line in unique_stale(lines, hashes):
        if line["lang"] != "fr" or line["id"] in known or line["path"] in known_paths:
            continue
        priority, group = classify_fr_line(line)
        data["lines"].append({
            "id": line["id"],
            "lang": "fr",
            "text": line["text"],
            "path": line["path"],
            "game": line.get("game") or "core",
            "priority": priority,
            "group": group,
            "combo": bool(line.get("combo")),
            "status": "pending",
        })
        known.add(line["id"])
    data["lines"].sort(key=lambda e: (e["priority"], e.get("combo", False), e["id"]))
    by_group: dict[str, int] = {}
    pending = 0
    done = 0
    for e in data["lines"]:
        if e.get("status") == "done":
            done += 1
        else:
            pending += 1
            by_group[e["group"]] = by_group.get(e["group"], 0) + 1
    data["updated"] = time.strftime("%Y-%m-%dT%H:%M:%S%z")
    data["totals"] = {"pending": pending, "done": done, "byGroup": by_group}
    QUEUE.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def queue_priorities() -> dict[str, int]:
    if not QUEUE.exists():
        return {}
    data = json.loads(QUEUE.read_text(encoding="utf-8"))
    out: dict[str, int] = {}
    for e in data.get("lines", []):
        if "priority" not in e:
            continue
        pri = int(e["priority"])
        for lid in [e["id"], *e.get("sharedIds", [])]:
            if lid not in out or pri < out[lid]:
                out[lid] = pri
    return out


def propagate_shared(lines: list[dict], hashes: dict) -> None:
    """A line whose (path, text) is shared with a current clip is current too."""
    current = {(l["path"], l["text"]) for l in lines if clip_is_current(l, hashes)}
    for l in lines:
        if (l["path"], l["text"]) in current:
            hashes[l["id"]] = text_hash(l["text"], l["id"])


def override_for(line_id: str | None) -> dict | None:
    """The "overrides" entry of voice-overrides.json listing this exact recorded id, else None."""
    if line_id and OVERRIDES_FILE.exists():
        data = json.loads(OVERRIDES_FILE.read_text(encoding="utf-8"))
        for o in data.get("overrides", []):
            if line_id in o.get("ids", []):
                return o
    return None


def is_pending(line_id: str) -> bool:
    """Reserved for another speaker's voice but not recorded yet: never rendered by this script."""
    if OVERRIDES_FILE.exists():
        for o in json.loads(OVERRIDES_FILE.read_text(encoding="utf-8")).get("pending", []):
            if line_id in o.get("ids", []):
                return True
    return False


def voice_config(line_id: str | None) -> tuple[str, str, str]:
    """(model, voice, style) for a line: its voice-overrides.json entry, else the flash/Leda default."""
    o = override_for(line_id)
    if o:
        return o["model"], o["voice"], o.get("style", "")
    return MODEL_ID, VOICE, STYLE


def batch_voice(batch: list[dict]) -> tuple[str, str, str]:
    """Voice of a request batch; batches never mix voices (see make_stale_batches / chunk_lines)."""
    configs = {voice_config(l["id"]) for l in batch}
    if len(configs) != 1:
        raise RuntimeError(f"batch mixes voices: {sorted(configs)}")
    return configs.pop()


def hash_prefix(line_id: str | None) -> str:
    """model|voice|style| for a line (same lookup as the request: voice-overrides.json, else flash/Leda)."""
    return "|".join(voice_config(line_id)) + "|"


def text_hash(text: str, line_id: str | None = None) -> str:
    """Must match tests/unit/audioStaticFile.test.ts (sha1 of model|voice|style|text, 12 hex chars)."""
    return hashlib.sha1((hash_prefix(line_id) + text).encode("utf-8")).hexdigest()[:12]


def load_hashes() -> dict:
    return json.loads(HASHES.read_text(encoding="utf-8")) if HASHES.exists() else {}


def clip_is_current(line: dict, hashes: dict) -> bool:
    return (ROOT / "public" / line["path"]).exists() and hashes.get(line["id"]) == text_hash(line["text"], line["id"])


_QUEUE_PRI: dict[str, int] | None = None


def line_priority(line: dict) -> int:
    global _QUEUE_PRI
    if line["lang"] == "fr":
        if _QUEUE_PRI is None:
            _QUEUE_PRI = queue_priorities()
        if line["id"] in _QUEUE_PRI:
            return _QUEUE_PRI[line["id"]]
        return classify_fr_line(line)[0]
    lid = line["id"]
    if lid == POELE_LINE["id"]:
        return 0
    if lid.startswith("he.hiding."):
        return 1
    if lid.startswith("attr.") or lid.startswith("not."):
        return 2
    if line.get("combo"):
        return 9
    return 3


def make_batches(lines: list[dict]) -> list[list[dict]]:
    batches = []
    for lang in ("en", "fr", "he"):
        group = [l for l in lines if l["lang"] == lang]
        size = BATCH_MAX[lang]
        n = -(-len(group) // size)
        per = -(-len(group) // n) if n else 0
        for i in range(n):
            batches.append(group[i * per:(i + 1) * per])
    return [b for b in batches if b]


def needs_own_request(line: dict) -> bool:
    """Onomatopoeia / exclamations and short lines are never batched with other lines.

    The model stretches, repeats and ad-libs them ("Wouf ! Wouf !"), and a run of
    near-identical short lines drifts (each clip holding the next line), so a
    batch containing them cannot be split with confidence.
    """
    text = line["text"]
    if any(excl for _, excl in line_units(text)):
        return True
    return len(words(text)) <= SOLO_MAX_WORDS


def words(text: str) -> list[str]:
    return [w.lower() for w in re.findall(r"[\w'’-]+", text)]


def similar_lines(a: dict, b: dict) -> bool:
    import difflib

    return difflib.SequenceMatcher(None, words(a["text"]), words(b["text"])).ratio() >= SIMILAR_LINES


def chunk_lines(lines: list[dict], size: int = REQUEST_BATCH_MAX) -> list[list[dict]]:
    """Request batches in the given order: own-request lines alone, the rest by <= size.

    A line that is near-identical to one already in the open batch starts a new batch.
    """
    size = max(1, min(size, REQUEST_BATCH_MAX))
    batches: list[list[dict]] = []
    chunk: list[dict] = []
    for line in lines:
        if needs_own_request(line):
            batches.append([line])
            continue
        if chunk and (chunk[0]["lang"] != line["lang"] or voice_config(chunk[0]["id"]) != voice_config(line["id"]) or any(similar_lines(line, x) for x in chunk)):
            batches.append(chunk)
            chunk = []
        chunk.append(line)
        if len(chunk) >= size:
            batches.append(chunk)
            chunk = []
    if chunk:
        batches.append(chunk)
    return batches


def make_stale_batches(stale: list[dict], size: int = REQUEST_BATCH_MAX) -> list[list[dict]]:
    """Batch only lines that still need a clip, in the agreed priority order."""
    groups: dict[tuple[int, str], list[dict]] = defaultdict(list)
    for line in stale:
        groups[(line_priority(line), line["lang"], voice_config(line["id"]))].append(line)
    batches: list[list[dict]] = []
    for key in sorted(groups):
        batches.extend(chunk_lines(groups[key], size))
    return batches


def batch_key(batch: list[dict]) -> str:
    h = hashlib.sha1(json.dumps([*batch_voice(batch), [render_text(l) for l in batch]], ensure_ascii=False).encode()).hexdigest()[:10]
    return f"{batch[0]['lang']}-{h}"


def legacy_batch_key(batch: list[dict]) -> str:
    """Key of the old packed takes that --resplit-only re-cuts: always the flash/Leda constants, as on main.

    It never looks at voice-overrides.json, so it cannot raise on a mixed or override batch.
    """
    h = hashlib.sha1(json.dumps([MODEL_ID, VOICE, STYLE, [render_text(l) for l in batch]], ensure_ascii=False).encode()).hexdigest()[:10]
    return f"{batch[0]['lang']}-{h}"


def reserved_ids() -> set[str]:
    """Ids listed in voice-overrides.json, recorded (overrides) or not yet (pending): never touched by --resplit-only."""
    if not OVERRIDES_FILE.exists():
        return set()
    data = json.loads(OVERRIDES_FILE.read_text(encoding="utf-8"))
    return {i for o in data.get("overrides", []) + data.get("pending", []) for i in o.get("ids", [])}


# ---------------------------------------------------------------- API

def build_request(batch: list[dict]) -> tuple[str, dict, bool]:
    """(url, body, is_generate_content) for a batch, with the batch's model/voice/style (voice-overrides.json).

    Flash (default) uses the interactions API; an override model uses generateContent, as the Pro clips were recorded.
    """
    model, voice, style = batch_voice(batch)
    if model != MODEL_ID:
        txt = f" {PAUSE_TAG} ".join(render_text(l) for l in batch)
        if style:
            txt = f"{style}: {txt}"
        body = {
            "contents": [{"parts": [{"text": txt}]}],
            "generationConfig": {"responseModalities": ["AUDIO"], "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice}}}},
        }
        return f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent", body, True
    content = []
    for i, line in enumerate(batch):
        base = render_text(line)
        text = base if i == len(batch) - 1 else f"{base} {PAUSE_TAG}"
        c: dict = {"type": "text", "text": text}
        if style:
            c["annotations"] = [{"type": "speech_metadata", "style": style}]
        content.append(c)
    body = {
        "model": model,
        "input": [{"type": "user_input", "content": content}],
        "response_format": {"type": "audio", "mime_type": "audio/wav", "sample_rate": SAMPLE_RATE},
        "generation_config": {"speech_config": [{"voice": voice, "language": LANG_CODES[batch[0]["lang"]]}]},
    }
    return API_URL, body, False


def extract_generate_content_audio(payload: dict) -> bytes:
    cand = (payload.get("candidates") or [{}])[0]
    for part in (cand.get("content") or {}).get("parts", []):
        if "inlineData" in part:
            return base64.b64decode(part["inlineData"]["data"])
    raise RuntimeError(f"no audio: finishReason={cand.get('finishReason')}")


def request_audio(batch: list[dict]) -> bytes:
    key = os.environ.get("GEMINI_API_KEY") or ""
    if not key:
        raise RuntimeError("GEMINI_API_KEY is not set")
    url, body, generate_content = build_request(batch)
    request = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
            "x-goog-api-key": key,
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=180) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {exc.code}: {redact(err_body)[:800]}") from None
    except urllib.error.URLError as exc:
        raise RuntimeError(redact(str(exc.reason))) from None
    return extract_generate_content_audio(payload) if generate_content else extract_audio(payload)


def extract_audio(obj) -> bytes:
    import base64

    def walk(o, depth=0):
        if depth > 8 or o is None:
            return None
        if isinstance(o, (bytes, bytearray)) and len(o) > 1000:
            return bytes(o)
        if isinstance(o, str) and len(o) > 1000:
            try:
                return base64.b64decode(o)
            except Exception:
                return None
        if isinstance(o, dict):
            for k in ("data", "audio", "inline_data", "inlineData", "outputs", "output", "content", "parts"):
                if k in o:
                    r = walk(o[k], depth + 1)
                    if r:
                        return r
            for v in o.values():
                r = walk(v, depth + 1)
                if r:
                    return r
        if isinstance(o, (list, tuple)):
            for v in o:
                r = walk(v, depth + 1)
                if r:
                    return r
        if hasattr(o, "model_dump"):
            return walk(o.model_dump(), depth + 1)
        return None

    data = walk(obj)
    if not data:
        raise RuntimeError("no audio found in response")
    return data


def save_wav(data: bytes, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if data[:4] == b"RIFF":
        path.write_bytes(data)
        return
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(data)


# ---------------------------------------------------------------- splitting

def ffmpeg(args: list[str]) -> None:
    p = subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", *args], capture_output=True, text=True)
    if p.returncode != 0:
        raise RuntimeError(p.stderr)


def wav_duration(path: Path) -> float:
    with wave.open(str(path), "rb") as wf:
        return wf.getnframes() / float(wf.getframerate())


def silences(path: Path, noise_db: str = "-38dB", min_dur: float = 0.18) -> list[tuple[float, float]]:
    p = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(path), "-af", f"silencedetect=noise={noise_db}:d={min_dur}", "-f", "null", "-"],
                       capture_output=True, text=True)
    txt = p.stderr
    starts = [float(x) for x in re.findall(r"silence_start:\s*(-?[0-9.]+)", txt)]
    ends = [float(x) for x in re.findall(r"silence_end:\s*([0-9.]+)", txt)]
    dur = wav_duration(path)
    out = []
    for i, s in enumerate(starts):
        e = ends[i] if i < len(ends) else dur
        out.append((max(0.0, s), e))
    return out


# Onomatopoeia and short exclamations inside a line ("Ouaf ! Il remue la queue",
# "Qui a disparu ? Miaou, miaou !") are aligned as their own units: the model
# stretches them freely and often leaves a pause after them as long as its pause
# between lines, so that pause must stay inside the line. The rest of a line is
# one unit whose speech duration should follow its text length.
PHRASE_BREAK = re.compile(r"(?<=[!?.…;:,])\s+(?=\S)")
SPLIT_FIT = 20.0         # cost weight of log(duration / expected duration)^2
SPLIT_FIT_HALF = 15.0    # text weight at which a unit gets half of SPLIT_FIT
SPLIT_CUT = 2.0          # reward weight of log(inter-line gap length)
SPLIT_INSIDE = 3.0       # cost per second of silence inside an exclamation
SPLIT_MAX_SPAN = 30      # islands per unit group (keeps the search small)
SPLIT_MIN_MARGIN = 1.0   # cost an alternative alignment must lose by
SPLIT_BLIP = 0.3         # seconds of speech; moving a cut across less is the same cut
SPLIT_SEPARATION = 0.85  # a silence inside an exclamation must be < this x the shortest cut
SPLIT_EXTRA = 1.0        # a silence inside a line's text must be < this x the median cut
SPLIT_MIN_CUT = 0.25     # seconds; a shorter cut means two lines run together
# Single-line takes (own-request lines): no cut to choose, but the take must
# still hold one line. A silence >= SOLO_GAP separates confident speech
# segments; a line may have at most one segment per phrase (split at
# punctuation), so a repeated "Wouf ! Wouf !" or a doubled sentence is refused.
SOLO_GAP = 0.4
SOLO_RATE = 0.106        # s per text_weight unit (median of the 2026-12-05 French takes)


def phrases(text: str) -> list[str]:
    return [p for p in PHRASE_BREAK.split(text.strip()) if p]


def line_units(text: str) -> list[tuple[str, bool]]:
    """(text, is exclamation) units of a line: each exclamation alone, the rest merged."""
    out: list[tuple[str, bool]] = []
    for ph in phrases(text) or [text]:
        excl = is_exclamation(ph)
        if out and not excl and not out[-1][1]:
            out[-1] = (out[-1][0] + " " + ph, False)
        else:
            out.append((ph, excl))
    return out


def is_exclamation(phrase: str) -> bool:
    """Onomatopoeia or a one- or two-word exclamation ("Grrr !", "Miaou,", "Toc !").

    The model stretches these freely (a growl can last two seconds), so their
    duration says little about where a line ends.
    """
    words = re.findall(r"[\w'’-]+", phrase)
    return bool(re.search(r"[!,]\s*$", phrase)) and len(words) <= 2 and text_weight(phrase) <= 9


def merge_silences(sil: list[tuple[float, float]]) -> list[tuple[float, float]]:
    out: list[tuple[float, float]] = []
    for s, e in sil:
        if out and s - out[-1][1] < 0.03:
            out[-1] = (out[-1][0], max(out[-1][1], e))
        else:
            out.append((s, e))
    return out


def _align(units, islands, gaps, rate, forbid=frozenset()):
    """Monotone alignment of line units to speech islands (dynamic programming).

    units: (line index, weight, exclamation, last unit of its line).
    Consecutive units of one line may share islands (spoken without a pause).
    A boundary between lines must sit on a gap (an inter-line cut, rewarded by
    its length, as before); a gap inside an exclamation costs SPLIT_INSIDE per
    second, so "Wouf ! ... Wouf !" is not absorbed silently.
    Returns (cost, groups) with groups = [(first unit, end unit, first island, end island)].
    """
    import math

    P, K = len(units), len(islands)
    speech = [0.0]
    for s, e in islands:
        speech.append(speech[-1] + (e - s))
    gsum = [0.0]
    for g in gaps:
        gsum.append(gsum[-1] + g)

    def fit(w: float, d: float, excl: bool) -> float:
        r = max(d, 0.05) / (w * rate)
        if excl:  # free inside a wide band
            lo, hi = 0.4, 4.0
            return SPLIT_FIT / 4 * (math.log(r / lo) ** 2 if r < lo else math.log(r / hi) ** 2 if r > hi else 0.0)
        return SPLIT_FIT * w / (w + SPLIT_FIT_HALF) * math.log(r) ** 2  # long lines keep their pace better

    INF = float("inf")
    best = [[INF] * (K + 1) for _ in range(P + 1)]
    back: list[list[tuple[int, int] | None]] = [[None] * (K + 1) for _ in range(P + 1)]
    best[0][0] = 0.0
    for p in range(P):
        for k in range(K):
            base = best[p][k]
            if base == INF:
                continue
            w = 0.0
            excl = True
            for q in range(p + 1, P + 1):
                if q - 1 > p and units[q - 1][0] != units[p][0]:
                    break
                w += units[q - 1][1]
                excl = excl and units[q - 1][2]
                line_end = units[q - 1][3]
                for k2 in range(k + 1, min(K, k + SPLIT_MAX_SPAN) + 1):
                    if (q == P) != (k2 == K):
                        continue
                    # exclamations: speech only; text: the whole span, pauses included (as before)
                    d = speech[k2] - speech[k] if excl else islands[k2 - 1][1] - islands[k][0]
                    c = base + fit(w, d, excl)
                    if excl:
                        c += SPLIT_INSIDE * (gsum[k2 - 1] - gsum[k])
                    if q < P and line_end:
                        if k2 - 1 in forbid:
                            continue
                        c -= SPLIT_CUT * math.log(gaps[k2 - 1])
                    if c < best[q][k2]:
                        best[q][k2] = c
                        back[q][k2] = (p, k)
    if best[P][K] == INF:
        return INF, []
    groups = []
    q, k2 = P, K
    while q:
        p, k = back[q][k2]
        groups.append((p, q, k, k2))
        q, k2 = p, k
    groups.reverse()
    return best[P][K], groups


def split_plan(path: Path, texts: list[str]) -> dict:
    """Best unit-to-island alignment of a batched take, with the evidence for it.

    Keys: intervals (one per line), cut_gaps, inside (silences inside a unit as
    (seconds, inside an exclamation)), ratios ((duration / text-predicted
    duration, text weight) of each line's text units, None for exclamation-only
    lines), margin (how much worse the best alignment that avoids one of the
    chosen cuts is), error (set when no alignment exists).
    """
    n = len(texts)
    dur = wav_duration(path)
    sil = merge_silences(silences(path))
    lead = sil[0][1] if sil and sil[0][0] <= 0.05 else 0.0
    tail = sil[-1][0] if sil and sil[-1][1] >= dur - 0.05 else dur
    inner = [s for s in sil if s[0] > lead + 0.05 and s[1] < tail - 0.05]
    bounds = [lead] + [x for s in inner for x in s] + [tail]
    islands = [(bounds[2 * i], bounds[2 * i + 1]) for i in range(len(inner) + 1)]
    gaps = [e - s for s, e in inner]
    plan: dict = {"intervals": [], "cut_gaps": [], "inside": [], "ratios": [], "margin": 0.0, "error": ""}
    if n == 1:
        plan.update(intervals=[(lead, tail)], margin=99.0, inside=[(g, False) for g in gaps])
        return plan
    if len(islands) < n:
        plan["error"] = f"only {len(islands)} speech segments for {n} lines"
        return plan

    units = []
    for li, text in enumerate(texts):
        lu = line_units(text)
        for j, (t, excl) in enumerate(lu):
            units.append((li, text_weight(t), excl, j == len(lu) - 1))

    def span(k: int, k2: int) -> float:
        return islands[k2 - 1][1] - islands[k][0]

    def ordinary(groups) -> tuple[float, float]:
        sp = sum(span(k, k2) for p, q, k, k2 in groups if not all(u[2] for u in units[p:q]))
        wt = sum(sum(u[1] for u in units[p:q]) for p, q, k, k2 in groups if not all(u[2] for u in units[p:q]))
        return sp, wt

    rate = ((tail - lead) - sum(sorted(gaps)[-(n - 1):])) / sum(u[1] for u in units)
    cost, groups = _align(units, islands, gaps, rate)
    sp, wt = ordinary(groups)
    if groups and wt and sp > 0:  # re-estimate the speaking rate from ordinary phrases only
        rate = sp / wt
        cost, groups = _align(units, islands, gaps, rate)
    if not groups:
        plan["error"] = "no alignment"
        return plan

    cuts = [k2 - 1 for p, q, k, k2 in groups if units[q - 1][3] and q < len(units)]
    plan["cut_gaps"] = [gaps[c] for c in cuts]
    plan["inside"] = [(gaps[g], all(u[2] for u in units[p:q])) for p, q, k, k2 in groups for g in range(k, k2 - 1)]
    by_line: dict[int, list] = defaultdict(list)
    for grp in groups:
        by_line[units[grp[0]][0]].append(grp)
    for li in range(n):
        sp, wt = ordinary(by_line[li])
        plan["ratios"].append((sp / (wt * rate), wt) if wt else None)
    plan["intervals"] = [(islands[by_line[li][0][2]][0], islands[by_line[li][-1][3] - 1][1]) for li in range(n)]

    def same_cut(c: int) -> frozenset:
        """Gap c plus neighbours reachable across islands with < SPLIT_BLIP s of speech."""
        out = {c}
        for step in (-1, 1):
            j, sp = c, 0.0
            while 0 <= j + step < len(gaps):
                isl = islands[j + 1] if step == 1 else islands[j]
                sp += isl[1] - isl[0]
                if sp >= SPLIT_BLIP:
                    break
                j += step
                out.add(j)
        return frozenset(out)

    plan["margin"] = min(_align(units, islands, gaps, rate, same_cut(c))[0] - cost for c in cuts)
    return plan


def split_points(path: Path, texts: list[str]) -> tuple[list[tuple[float, float]], float, str]:
    """Return (one speech interval per line, margin, reason); no intervals when unsure.

    The take is cut into speech islands at every silence. Each line is split at
    mid-line punctuation; onomatopoeia / short exclamations become their own
    units and the rest of the line stays one unit, and units are aligned to
    islands with text-length weights while long gaps are preferred as cuts. The
    long pause after an opening "Ouaf !" / "Rrrah !" is therefore a boundary
    inside the line and cannot become the cut between lines.
    Nothing is guessed: the batch is refused (reason set) when the number of
    confident speech segments does not match the number of lines, i.e.
    - an exclamation contains a silence about as long as the shortest cut
      (ad-libbed "Wouf ! Wouf ! Wouf !"), or a silence inside a line's text is
      at least as long as the median cut (an extra or repeated line, a growl
      after the line);
    - a cut is shorter than SPLIT_MIN_CUT (two lines run together);
    or when a line's duration is far from what its text predicts, or when the
    best alignment that avoids any one chosen cut is almost as good (margin <
    SPLIT_MIN_MARGIN: the take is ambiguous).
    """
    import statistics

    plan = split_plan(path, texts)
    if plan["error"]:
        return [], 0.0, plan["error"]
    if len(texts) == 1:
        reason = solo_check(texts[0], plan)
        return ([], 0.0, reason) if reason else (plan["intervals"], plan["margin"], "")
    cut_gaps = plan["cut_gaps"]
    shortest, med = min(cut_gaps), statistics.median(cut_gaps)
    extra = [round(g, 2) for g, excl in plan["inside"]
             if (excl and g >= SPLIT_SEPARATION * shortest) or g >= SPLIT_EXTRA * med]
    if extra:
        return [], 0.0, (f"{len(texts) + len(extra)} confident speech segments for {len(texts)} lines: "
                         f"silence(s) {extra}s inside a phrase (shortest cut {shortest:.2f}s, median {med:.2f}s)")
    short = [round(g, 2) for g in cut_gaps if g < SPLIT_MIN_CUT]
    if short:
        return [], 0.0, f"fewer confident speech segments than lines: cut(s) {short}s < {SPLIT_MIN_CUT}s"
    bad = [(i, round(rw[0], 2)) for i, rw in enumerate(plan["ratios"])
           if rw is not None and (rw[0] < 0.6 - 2 / rw[1] or rw[0] > 1.65 + 6 / rw[1])]  # short lines vary more
    if bad:
        return [], 0.0, f"speech duration far from text length for line(s) {bad}"
    if plan["margin"] < SPLIT_MIN_MARGIN:
        return [], plan["margin"], f"ambiguous: avoiding one chosen cut costs only {plan['margin']:.2f}"
    return plan["intervals"], plan["margin"], ""


def solo_check(text: str, plan: dict) -> str:
    """Reason a single-line take is doubtful ('' when it looks like exactly one line)."""
    allowed = len(phrases(text)) or 1
    segments = 1 + sum(1 for g, _ in plan["inside"] if g >= SOLO_GAP)
    if segments > allowed:
        long_gaps = [round(g, 2) for g, _ in plan["inside"] if g >= SOLO_GAP]
        return (f"{segments} confident speech segments for 1 line with {allowed} phrase(s): "
                f"silence(s) {long_gaps}s (an extra, repeated or ad-libbed part)")
    s, e = plan["intervals"][0]
    units = line_units(text)
    w_text = sum(text_weight(t) for t, excl in units if not excl)
    w_excl = sum(text_weight(t) for t, excl in units if excl)
    lo = SOLO_RATE * (0.45 * w_text + 0.3 * w_excl)
    hi = SOLO_RATE * ((2.2 + 6 / max(w_text, 1)) * w_text + 4.0 * w_excl) + 0.9 * (allowed - 1)
    if not lo <= e - s <= hi:
        return f"speech duration {e - s:.2f}s outside {lo:.2f}-{hi:.2f}s expected for the text"
    return ""


def is_exclamation_only(text: str) -> bool:
    return all(excl for _, excl in line_units(text))


def text_weight(text: str) -> float:
    return len(re.sub(r"[^\w]", "", text)) + 2


def encode_clip(src: Path, start: float, end: float, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    s = max(0.0, start - 0.06)
    e = end + 0.10
    ffmpeg(["-i", str(src), "-ss", f"{s:.3f}", "-to", f"{e:.3f}", "-af",
            "afade=t=in:d=0.02,areverse,afade=t=in:d=0.04,areverse,loudnorm=I=-16:TP=-1.5:LRA=11",
            "-ac", "1", "-ar", "24000", "-codec:a", "libmp3lame", "-b:a", "48k", str(dest)])


def clip_stats(path: Path) -> dict:
    """Duration, RMS and peak of an MP3, decoded to 24 kHz 16-bit mono PCM."""
    p = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", str(path),
         "-f", "s16le", "-acodec", "pcm_s16le", "-ac", "1", "-ar", str(SAMPLE_RATE), "-"],
        capture_output=True,
    )
    if p.returncode != 0:
        raise RuntimeError(redact(p.stderr.decode("utf-8", "replace")))
    samples = array.array("h")
    samples.frombytes(p.stdout)
    if not samples:
        return {"duration": 0.0, "rms": 0.0, "peak": 0, "bytes": path.stat().st_size}
    acc = 0
    peak = 0
    for s in samples:
        acc += s * s
        a = s if s >= 0 else -s
        if a > peak:
            peak = a
    return {
        "duration": len(samples) / SAMPLE_RATE,
        "rms": (acc / len(samples)) ** 0.5,
        "peak": peak,
        "bytes": path.stat().st_size,
    }


def clip_is_plausible(stats: dict, text: str = "") -> bool:
    min_dur = MIN_DURATION_EXCL_S if text and is_exclamation_only(text) else MIN_DURATION_S
    return (
        min_dur <= stats["duration"] <= MAX_DURATION_S
        and stats["rms"] >= MIN_RMS
        and stats["peak"] >= MIN_PEAK
    )


# ---------------------------------------------------------------- main

def write_manifest(lines: list[dict]) -> int:
    manifest = {"_comment": "lineId -> path under public/ (generated by scripts/tts/generate_voice.py; Gemini TTS gemini-3.8-flash-tts, voice Leda). Only clips that exist are listed; anything missing falls back to device TTS. lineId formats: food.{id}.{count}.{lang}, attr.{id}.{color}.{lang}, not.{id}.{color}.{lang}, thanks.{lang}.{index}, he.{key}, orchestra.play.pan.fr, memory.{item}.fr, plus game line ids from scripts/tts/game-lines.json."}
    n = 0
    for l in lines:
        if (ROOT / "public" / l["path"]).exists():
            manifest[l["id"]] = l["path"]
            n += 1
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return n


def publish_batch(raw: Path, batch: list[dict], hashes: dict, min_conf: float = 0.0) -> str:
    """Split a take and publish all of its clips, or none ('' on success, else the reason).

    A take is all or nothing: if the split is unsure or any clip fails the
    duration / RMS check, no clip from it is written and existing clips stay.
    """
    import shutil
    import tempfile

    intervals, conf, unsure = split_points(raw, [render_text(l) for l in batch])
    if not intervals or conf < min_conf:
        return unsure or f"margin {conf:.2f} < --min-conf"
    if len(intervals) != len(batch):
        return f"{len(intervals)} segments for {len(batch)} lines"
    with tempfile.TemporaryDirectory() as tmp:
        staged = []
        for i, (l, (s, e)) in enumerate(zip(batch, intervals)):
            out = Path(tmp) / f"{i}.mp3"
            encode_clip(raw, s, e, out)
            stats = clip_stats(out)
            log(f"  {l['id']}: dur={stats['duration']:.2f}s rms={stats['rms']:.0f} peak={stats['peak']} bytes={stats['bytes']}")
            if not clip_is_plausible(stats, l["text"]):
                return f"{l['id']}: duration or RMS not plausible"
            staged.append((l, out))
        for l, out in staged:
            dest = ROOT / "public" / l["path"]
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(out), dest)
            hashes[l["id"]] = text_hash(l["text"], l["id"])
    # Save hashes right away so an interrupted run does not re-request published clips.
    HASHES.write_text(json.dumps(dict(sorted(hashes.items())), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    log(f"{raw.stem}: split ok, margin={conf:.2f}, published {len(batch)} clip(s)")
    return ""


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--resplit-only", action="store_true")
    ap.add_argument("--verify-only", action="store_true", help="check duration and RMS of existing clips, do not call the API")
    ap.add_argument("--bootstrap-hashes", action="store_true", help="record hashes for existing clips without re-rendering")
    ap.add_argument("--max-requests", type=int, default=8)
    ap.add_argument("--min-conf", type=float, default=0.0, help="extra margin required on top of the splitter's own checks")
    ap.add_argument("--lang", choices=("en", "fr", "he"), help="only request clips in this language")
    ap.add_argument("--refresh-queue", action="store_true", help="rebuild scripts/tts/fr-queue.json from missing French lines and exit")
    ap.add_argument("--ids-file", type=Path, help="only request these line ids (one per line, # comments), in file order")
    ap.add_argument("--batch-max", type=int, default=REQUEST_BATCH_MAX,
                    help=f"lines per request for batchable lines (1-{REQUEST_BATCH_MAX}); own-request lines are always alone")
    args = ap.parse_args()

    lines = collect_lines()
    hashes = load_hashes()
    propagate_shared(lines, hashes)
    if args.refresh_queue:
        payload = write_fr_queue(lines, hashes)
        log(f"wrote {QUEUE.relative_to(ROOT)}: {payload['totals']['pending']} pending French clips, groups={payload['totals']['byGroup']}")
        return 0
    stale = unique_stale(lines, hashes)
    if args.lang:
        stale = [l for l in stale if l["lang"] == args.lang]
    if args.ids_file:
        # One id per line; a "#" comment line starts a new section (never batched with the previous one).
        wanted: list[tuple[int, str]] = []
        section = 0
        for raw_line in args.ids_file.read_text(encoding="utf-8").splitlines():
            if raw_line.strip().startswith("#"):
                section += 1
            lid = raw_line.split("#")[0].strip()
            if lid:
                wanted.append((section, lid))
        path_of = {l["id"]: l["path"] for l in lines}
        unknown = [x for _, x in wanted if x not in path_of]
        if unknown:
            log(f"unknown ids in {args.ids_file}: {unknown}")
            return 2
        order: dict[str, tuple[int, int]] = {}
        for i, (sec, lid) in enumerate(wanted):
            order.setdefault(path_of[lid], (sec, i))  # a shared clip renders once, at its first id
        stale = sorted((l for l in stale if l["path"] in order), key=lambda l: order[l["path"]])
        request_batches = []
        for sec in sorted({order[l["path"]][0] for l in stale}):
            request_batches.extend(chunk_lines([l for l in stale if order[l["path"]][0] == sec], args.batch_max))
    else:
        request_batches = make_stale_batches(stale, args.batch_max)
    log(f"{len(lines)} lines, {len(stale)} need a clip, {len(request_batches)} request batches")
    if args.dry_run:
        for b in request_batches:
            url, body, _ = build_request(b)
            model, voice, _style = batch_voice(b)
            log(f"  {batch_key(b)}: {len(b)} lines, first={b[0]['id']}, ids={[x['id'] for x in b]}, model={model}, voice={voice}")
        return 0

    if args.verify_only:
        failed = []
        for l in lines:
            path = ROOT / "public" / l["path"]
            if not path.exists():
                continue
            stats = clip_stats(path)
            ok = clip_is_plausible(stats)
            log(f"{'ok' if ok else 'BAD'} {l['id']}: dur={stats['duration']:.2f}s rms={stats['rms']:.0f} peak={stats['peak']} bytes={stats['bytes']}")
            if not ok:
                failed.append(l["id"])
        log(f"verify failed: {failed or 'none'}")
        return 1 if failed else 0

    if args.bootstrap_hashes:
        for l in lines:
            if (ROOT / "public" / l["path"]).exists():
                hashes.setdefault(l["id"], text_hash(l["text"], l["id"]))
        HASHES.write_text(json.dumps(dict(sorted(hashes.items())), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        log(f"bootstrapped {len(hashes)} hashes")
        return 0

    report = json.loads(REPORT.read_text()) if REPORT.exists() else {"requests": []}
    used = 0
    stopped_for_quota = False
    if args.resplit_only:
        # Legacy packed batches, as on main; a batch that holds a reserved id (pending or override) is left alone,
        # because re-cutting its old Leda take would overwrite that speaker's clip.
        reserved = reserved_ids()
        batches = []
        for b in make_batches(lines):
            if any(l["id"] in reserved for l in b):
                log(f"skip legacy batch {legacy_batch_key(b)}: holds a reserved id (voice-overrides.json)")
                continue
            batches.append(b)
    else:
        batches = request_batches
    # (batch, attempt): a doubtful fresh take is retried once, smaller: a batch
    # as single-line requests, a single line as one new request. A second
    # doubtful take leaves the line on device TTS.
    work = deque((b, 1) for b in batches)
    while work:
        b, attempt = work.popleft()
        key = legacy_batch_key(b) if args.resplit_only else batch_key(b)
        raw = RAW_DIR / (f"{key}.wav" if attempt == 1 else f"{key}-r{attempt}.wav")
        if all(clip_is_current(l, hashes) for l in b) and not args.resplit_only:
            log(f"skip {key}: all clips exist and match their text")
            continue
        if not raw.exists():
            if args.resplit_only:
                log(f"missing raw {key}, skipping (resplit-only)")
                continue
            if used >= args.max_requests:
                log(f"request budget reached, leaving {key} for later")
                continue
            if used:
                time.sleep(SLEEP_BETWEEN_S)
            log(f"request {used + 1}: {raw.stem} ({len(b)} lines, attempt {attempt}) ids={[l['id'] for l in b]}")
            used += 1
            entry = {"batch": raw.stem, "lines": len(b), "ids": [l["id"] for l in b], "attempt": attempt,
                     "at": time.strftime("%Y-%m-%dT%H:%M:%S%z")}
            try:
                save_wav(request_audio(b), raw)
                entry["ok"] = True
            except Exception as exc:  # noqa: BLE001
                msg = redact(str(exc))
                entry.update(ok=False, error=msg[:500])
                report["requests"].append(entry)
                RAW_DIR.mkdir(parents=True, exist_ok=True)
                REPORT.write_text(json.dumps(report, indent=2, ensure_ascii=False))
                log(f"ERROR {key}: {msg[:400]}")
                if "429" in msg or "RESOURCE_EXHAUSTED" in msg or "quota" in msg.lower():
                    log("quota reached, stopping requests")
                    stopped_for_quota = True
                    break
                continue
            report["requests"].append(entry)
            RAW_DIR.mkdir(parents=True, exist_ok=True)
            REPORT.write_text(json.dumps(report, indent=2, ensure_ascii=False))

        reason = publish_batch(raw, b, hashes, args.min_conf)
        if not reason:
            continue
        log(f"SPLIT UNSURE {raw.stem}: {reason} — not publishing this take")
        if attempt == 1 and not args.resplit_only:
            retry = [[l] for l in b] if len(b) > 1 else [b]
            log(f"  retrying once as {len(retry)} single-line request(s)")
            work.extendleft((r, 2) for r in reversed(retry))
    propagate_shared(lines, hashes)
    HASHES.write_text(json.dumps(dict(sorted(hashes.items())), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    n = write_manifest(lines)
    refresh_queue_statuses(lines, hashes)
    remaining = [l["id"] for l in lines if not clip_is_current(l, hashes) and (not args.lang or l["lang"] == args.lang)]
    log(f"requests used this run: {used}; clips in manifest: {n}/{len(lines)}; remaining: {len(remaining)}")
    if stopped_for_quota:
        log("stopped because of a quota / 429 error; keep the clips already written")
        return 3
    return 0


if __name__ == "__main__":
    sys.exit(main())

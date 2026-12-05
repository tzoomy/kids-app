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
  tests/unit/gameVoiceLines.test.ts; lines with the same language and text share one clip),
  plus Memory card names in French from src/content/memory-pairs.json (memory.{item}.fr).
- French lines that still need a clip are ordered by scripts/tts/fr-queue.json
  (picnic asks, sorting, memory names, restaurant gaps, then the rest). Rebuild the
  queue with --refresh-queue. Use --lang fr to request only French clips.
- Lines that still need a clip are requested in priority order, one API
  request per batch. The free tier is treated as ~3 RPM / ~10 RPD; this script
  waits SLEEP_BETWEEN_S seconds between requests and stops immediately on 429.
  Resume later by running the same --lang fr command; current clips are skipped.
- Batches are separated by pause tags, then split locally on the n-1 longest
  silences (a single-line batch is just trimmed). The split can land on a pause
  inside a sentence: always listen to new clips. When a boundary is wrong, record
  hand-checked points in scripts/tts/verified-splits.json and re-cut with
  scripts/tts/apply_verified_splits.py (no API calls).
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
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CONTENT = ROOT / "src/content/games/animal-restaurant.json"
HE_LINES = ROOT / "src/content/voice-lines-he.json"
MANIFEST = ROOT / "src/content/audio-manifest.json"
HASHES = ROOT / "src/content/audio-text-hashes.json"
GAME_LINES = ROOT / "scripts/tts/game-lines.json"
MEMORY_PAIRS = ROOT / "src/content/memory-pairs.json"
QUEUE = ROOT / "scripts/tts/fr-queue.json"
AUDIO_DIR = ROOT / "public/audio"
RAW_DIR = Path(os.environ.get("VOICE_RAW_DIR", ROOT.parent / "voice-p1" / "raw"))
REPORT = RAW_DIR.parent / "report.json"

MODEL_ID = "gemini-3.8-flash-tts"
VOICE = "Leda"
STYLE = "warm, cheerful, slow and clear, speaking to a 2 to 5 year old"
LANG_CODES = {"en": "en-US", "fr": "fr-FR", "he": "he-IL"}
PAUSE_TAG = "<long pause>"
BATCH_MAX = {"en": 16, "fr": 16, "he": 15}
# Short words (memory names, numbers) split more reliably in smaller batches.
BATCH_MAX_SHORT = 8
SHORT_TEXT_LIMIT = 28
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
MAX_DURATION_S = 18.0
MIN_RMS = 200.0
MIN_PEAK = 1000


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
    lines.extend(memory_lines(lines))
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


def memory_lines(existing: list[dict]) -> list[dict]:
    """French Memory card names from memory-pairs.json (texts already on main).

    The game asks for memory.{itemId}.fr (and the Hebrew twin, which is not recorded
    here). Lines with the same French text share one clip. Hebrew Memory names stay
    on device TTS; Bip's Hebrew help is owned by other lanes.
    """
    if not MEMORY_PAIRS.exists():
        return []
    data = json.loads(MEMORY_PAIRS.read_text(encoding="utf-8"))
    by_text = {(l["lang"], l["text"]): l["path"] for l in existing}
    used_paths = {l["path"] for l in existing}
    out: list[dict] = []
    seen_ids: set[str] = set()
    for pair in data.get("pairs") or []:
        for face in pair.get("faces") or []:
            item_id = face.get("id")
            text = (face.get("fr") or "").strip()
            if not item_id or not text or item_id in seen_ids:
                continue
            seen_ids.add(item_id)
            line_id = f"memory.{item_id}.fr"
            key = ("fr", text)
            path = by_text.get(key)
            if path is None:
                path = f"audio/fr/{game_slug(line_id, 'fr')}.mp3"
                if path in used_paths:
                    raise RuntimeError(f"clip path collision for {line_id}: {path}")
                by_text[key] = path
                used_paths.add(path)
            out.append({
                "id": line_id,
                "lang": "fr",
                "text": text,
                "path": path,
                "game": "memory-game",
            })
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
            hashes[l["id"]] = text_hash(l["text"])


def text_hash(text: str) -> str:
    """Must match tests/unit/audioStaticFile.test.ts (sha1 of model|voice|style|text, 12 hex chars)."""
    return hashlib.sha1(f"{MODEL_ID}|{VOICE}|{STYLE}|{text}".encode("utf-8")).hexdigest()[:12]


def load_hashes() -> dict:
    return json.loads(HASHES.read_text(encoding="utf-8")) if HASHES.exists() else {}


def clip_is_current(line: dict, hashes: dict) -> bool:
    return (ROOT / "public" / line["path"]).exists() and hashes.get(line["id"]) == text_hash(line["text"])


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


def batch_size_for(group: list[dict]) -> int:
    size = BATCH_MAX[group[0]["lang"]]
    if group[0]["lang"] == "fr" and all(len(l["text"]) <= SHORT_TEXT_LIMIT for l in group):
        return BATCH_MAX_SHORT
    return size


def make_stale_batches(stale: list[dict]) -> list[list[dict]]:
    """Batch only lines that still need a clip, in the agreed priority order."""
    groups: dict[tuple[int, str], list[dict]] = defaultdict(list)
    for line in stale:
        groups[(line_priority(line), line["lang"])].append(line)
    batches: list[list[dict]] = []
    for key in sorted(groups):
        group = groups[key]
        size = batch_size_for(group)
        for i in range(0, len(group), size):
            batches.append(group[i : i + size])
    return batches


def batch_key(batch: list[dict]) -> str:
    h = hashlib.sha1(json.dumps([MODEL_ID, VOICE, STYLE, [l["text"] for l in batch]], ensure_ascii=False).encode()).hexdigest()[:10]
    return f"{batch[0]['lang']}-{h}"


# ---------------------------------------------------------------- API

def request_audio(batch: list[dict]) -> bytes:
    key = os.environ.get("GEMINI_API_KEY") or ""
    if not key:
        raise RuntimeError("GEMINI_API_KEY is not set")
    content = []
    for i, line in enumerate(batch):
        text = line["text"] if i == len(batch) - 1 else f"{line['text']} {PAUSE_TAG}"
        content.append({
            "type": "text",
            "text": text,
            "annotations": [{"type": "speech_metadata", "style": STYLE}],
        })
    body = {
        "model": MODEL_ID,
        "input": [{"type": "user_input", "content": content}],
        "response_format": {"type": "audio", "mime_type": "audio/wav", "sample_rate": SAMPLE_RATE},
        "generation_config": {"speech_config": [{"voice": VOICE, "language": LANG_CODES[batch[0]["lang"]]}]},
    }
    request = urllib.request.Request(
        API_URL,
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
    return extract_audio(payload)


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


def split_points(path: Path, n: int, weights: list[float] | None = None) -> tuple[list[tuple[float, float]], float]:
    """Return n speech intervals and a confidence score.

    Chooses n-1 internal silences with dynamic programming: prefer long silences
    (the model's inter-line pauses) while keeping each segment's duration close to
    what its text length predicts. Short intra-line pauses ("Yummy! Thank you!")
    therefore do not get picked just because they happen to be long.
    """
    import math

    dur = wav_duration(path)
    sil = silences(path)
    lead = sil[0][1] if sil and sil[0][0] <= 0.05 else 0.0
    tail = sil[-1][0] if sil and sil[-1][1] >= dur - 0.05 else dur
    cands = [s for s in sil if s[0] > lead + 0.05 and s[1] < tail - 0.05]
    m = len(cands)
    if m < n - 1:
        return [], 0.0
    weights = weights or [1.0] * n
    top = sorted((e - s for s, e in cands), reverse=True)[: n - 1]
    rate = ((tail - lead) - sum(top)) / sum(weights)
    A, B = 6.0, 1.0

    def seg_cost(i: int, start: float, end: float) -> float:
        d = max(end - start, 0.05)
        return A * math.log(d / (weights[i] * rate)) ** 2

    INF = float("inf")
    # best[k][j]: cost with segments 0..k ending at candidate j (segment k ends at cands[j] start)
    best = [[INF] * m for _ in range(n - 1)]
    back = [[-1] * m for _ in range(n - 1)]
    for j in range(m):
        best[0][j] = seg_cost(0, lead, cands[j][0]) - B * math.log(cands[j][1] - cands[j][0])
    for k in range(1, n - 1):
        for j in range(k, m):
            for i in range(k - 1, j):
                if best[k - 1][i] == INF:
                    continue
                c = best[k - 1][i] + seg_cost(k, cands[i][1], cands[j][0]) - B * math.log(cands[j][1] - cands[j][0])
                if c < best[k][j]:
                    best[k][j], back[k][j] = c, i
    if n == 1:
        return [(lead, tail)], 99.0
    final = [(best[n - 2][j] + seg_cost(n - 1, cands[j][1], tail), j) for j in range(m) if best[n - 2][j] < INF]
    if not final:
        return [], 0.0
    final.sort()
    _, j = final[0]
    chosen = []
    for k in range(n - 2, -1, -1):
        chosen.append(cands[j])
        j = back[k][j]
    chosen.reverse()
    bounds = [lead] + [x for s in chosen for x in s] + [tail]
    intervals = [(bounds[2 * i], bounds[2 * i + 1]) for i in range(n)]
    margin = (final[1][0] - final[0][0]) if len(final) > 1 else 99.0
    return intervals, margin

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


def clip_is_plausible(stats: dict) -> bool:
    return (
        MIN_DURATION_S <= stats["duration"] <= MAX_DURATION_S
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


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--resplit-only", action="store_true")
    ap.add_argument("--verify-only", action="store_true", help="check duration and RMS of existing clips, do not call the API")
    ap.add_argument("--bootstrap-hashes", action="store_true", help="record hashes for existing clips without re-rendering")
    ap.add_argument("--max-requests", type=int, default=8)
    ap.add_argument("--min-conf", type=float, default=0.0)
    ap.add_argument("--lang", choices=("en", "fr", "he"), help="only request clips in this language")
    ap.add_argument("--refresh-queue", action="store_true", help="rebuild scripts/tts/fr-queue.json from missing French lines and exit")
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
    request_batches = make_stale_batches(stale)
    log(f"{len(lines)} lines, {len(stale)} need a clip, {len(request_batches)} request batches")
    if args.dry_run:
        for b in request_batches:
            log(f"  {batch_key(b)}: {len(b)} lines, first={b[0]['id']}, ids={[x['id'] for x in b]}")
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
                hashes.setdefault(l["id"], text_hash(l["text"]))
        HASHES.write_text(json.dumps(dict(sorted(hashes.items())), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        log(f"bootstrapped {len(hashes)} hashes")
        return 0

    report = json.loads(REPORT.read_text()) if REPORT.exists() else {"requests": []}
    used = 0
    stopped_for_quota = False
    batches = request_batches if not args.resplit_only else make_batches(lines)
    for b in batches:
        key = batch_key(b)
        raw = RAW_DIR / f"{key}.wav"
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
            log(f"request {used + 1}: {key} ({len(b)} lines) ids={[l['id'] for l in b]}")
            used += 1
            entry = {"batch": key, "lines": len(b), "ids": [l["id"] for l in b], "at": time.strftime("%Y-%m-%dT%H:%M:%S%z")}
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

        intervals, conf = split_points(raw, len(b), [text_weight(l['text']) for l in b])
        if not intervals:
            log(f"SPLIT FAILED {key}: not enough pauses")
            continue
        durs = [e - s for s, e in intervals]
        weights = [text_weight(l["text"]) for l in b]
        rate = sum(durs) / sum(weights)
        ratios = [d / (w * rate) for d, w in zip(durs, weights)]
        bad = [i for i, r in enumerate(ratios) if r < 0.6 - 2 / weights[i] or r > 1.65 + 6 / weights[i]]  # short lines vary more
        log(f"{key}: conf={conf:.2f} ratios={[round(r, 2) for r in ratios]}")
        if conf < args.min_conf or bad:
            log(f"SPLIT UNSURE {key}: conf={conf:.2f} bad={[b[i]['id'] for i in bad]} — not publishing this batch")
            continue
        for l, (s, e) in zip(b, intervals):
            dest = ROOT / "public" / l["path"]
            encode_clip(raw, s, e, dest)
            stats = clip_stats(dest)
            log(f"  {l['id']}: dur={stats['duration']:.2f}s rms={stats['rms']:.0f} peak={stats['peak']} bytes={stats['bytes']}")
            if not clip_is_plausible(stats):
                log(f"  REJECT {l['id']}: duration or RMS not plausible")
                dest.unlink(missing_ok=True)
                continue
            hashes[l["id"]] = text_hash(l["text"])
    propagate_shared(lines, hashes)
    HASHES.write_text(json.dumps(dict(sorted(hashes.items())), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    n = write_manifest(lines)
    refresh_queue_statuses(lines, hashes)
    remaining = [l["id"] for l in lines if not clip_is_current(l, hashes) and (not args.lang or l["lang"] == args.lang)]
    log(f"requests used this run: {used}; clips in manifest: {n}/{len(lines)}; remaining: {len(remaining)}")
    if stopped_for_quota:
        log("stopped because of a quota / 429 error; keep the clips already written")
    return 0


if __name__ == "__main__":
    sys.exit(main())

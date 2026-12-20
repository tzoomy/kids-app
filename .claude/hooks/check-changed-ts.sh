#!/bin/sh
# Stop hook: typecheck and run related unit tests when this branch has TypeScript changes.
# Official hooks reference (https://code.claude.com/docs/en/hooks):
# exit 2 on Stop prevents Claude from stopping and feeds stderr back so it can fix failures.
#
# Changes from the previous version:
# - Scope is the whole branch (diff against the merge-base with origin/main, plus uncommitted
#   and untracked files), not only uncommitted changes. Lanes commit and push before they stop,
#   so `git diff HEAD` was usually empty and the check was skipped.
# - A repeated stop is checked again, up to MAX_RETRIES per session. Before, a second stop after
#   a failure (stop_hook_active=true) always passed, so a still-red tsc could end the run.
# - tsc and vitest run under a shared lock with low parallelism (box load rules), and tsc is
#   incremental with a per-worktree build-info file in /tmp.
#
# Failure policy (deliberate):
# - FAILS OPEN (exit 0) on the hook's own problems: no usable repo, no changed TypeScript, missing
#   local tsc/vitest, lock wait timeout (one shared 220s budget for both commands), mktemp
#   failure, retry budget used up.
# - Reports real tsc / vitest failures with exit 2 (stderr only).

MAX_RETRIES=3
# KIDS_APP_HEAVY_LOCK overrides the lock file (tests use a private one, avoiding nested-flock deadlock); a missing parent dir falls back to /tmp.
LOCK=${KIDS_APP_HEAVY_LOCK:-/tmp/kids-app-heavy.lock}
[ -d "$(dirname "$LOCK")" ] || LOCK=/tmp/kids-app-heavy.lock
# Total lock-wait budget across tsc AND vitest. The Stop timeout in .claude/settings.json is 300s,
# so the waits must leave room for the commands themselves, or the hook is killed instead of
# failing open.
LOCK_BUDGET=220
DEADLINE=$(( $(date +%s) + LOCK_BUDGET ))

INPUT=''
if [ ! -t 0 ]; then
  INPUT=$(cat 2>/dev/null) || INPUT=''
fi

ACTIVE=0
IN_CWD=''
SESSION=''
if [ -n "$INPUT" ] && command -v node >/dev/null 2>&1; then
  PARSED=$(printf '%s' "$INPUT" | node -e '
let s = "";
process.stdin.on("data", (d) => { s += d; }).on("end", () => {
  try {
    const j = JSON.parse(s);
    console.log(j.stop_hook_active === true ? "1" : "0");
    console.log(typeof j.cwd === "string" ? j.cwd.split("\n")[0] : "");
    console.log(typeof j.session_id === "string" ? j.session_id.replace(/[^A-Za-z0-9_-]/g, "") : "");
  } catch { console.log("0"); console.log(""); console.log(""); }
});' 2>/dev/null) || PARSED=''
  ACTIVE=$(printf '%s\n' "$PARSED" | sed -n 1p)
  IN_CWD=$(printf '%s\n' "$PARSED" | sed -n 2p)
  SESSION=$(printf '%s\n' "$PARSED" | sed -n 3p)
elif [ -n "$INPUT" ]; then
  if printf '%s' "$INPUT" | grep -Eq '"stop_hook_active"[[:space:]]*:[[:space:]]*true'; then
    ACTIVE=1
  fi
fi

# Retry budget: a fresh stop resets it; a stop forced by this hook uses one retry.
COUNTER="/tmp/kids-app-stophook-${SESSION:-nosession}"
if [ "$ACTIVE" = "1" ]; then
  TRIES=$(cat "$COUNTER" 2>/dev/null || echo 0)
  case "$TRIES" in ''|*[!0-9]*) TRIES=0 ;; esac
  TRIES=$((TRIES + 1))
  if [ "$TRIES" -gt "$MAX_RETRIES" ]; then
    rm -f "$COUNTER"
    exit 0
  fi
  echo "$TRIES" >"$COUNTER" 2>/dev/null || true
else
  echo 0 >"$COUNTER" 2>/dev/null || true
fi

SCRIPT_DIR=$(cd "$(dirname "$0")" 2>/dev/null && pwd) || SCRIPT_DIR=''
START=''
for candidate in "$IN_CWD" "${CLAUDE_PROJECT_DIR:-}" "$SCRIPT_DIR"; do
  if [ -n "$candidate" ] && [ -d "$candidate" ]; then
    START=$candidate
    break
  fi
done
[ -n "$START" ] || exit 0

ROOT=$(git -C "$START" rev-parse --show-toplevel 2>/dev/null) || exit 0
[ -n "$ROOT" ] || exit 0
cd "$ROOT" || exit 0

# Whole branch: committed since the merge-base with origin/main, plus uncommitted and untracked.
BASE=$(git merge-base HEAD origin/main 2>/dev/null) || BASE=''
[ -n "$BASE" ] || BASE=HEAD
CHANGED=$( { git diff --name-only "$BASE" 2>/dev/null || true; git ls-files --others --exclude-standard 2>/dev/null || true; } | sort -u)
[ -n "$CHANGED" ] || exit 0

TS_FILES=$(printf '%s\n' "$CHANGED" | grep -E '\.(ts|tsx|mts|cts)$' || true)
[ -n "$TS_FILES" ] || exit 0

PATH="$ROOT/node_modules/.bin:$PATH"
export PATH
if ! command -v tsc >/dev/null 2>&1 || ! command -v vitest >/dev/null 2>&1; then
  exit 0
fi

REPORT=$(mktemp 2>/dev/null) || exit 0
trap 'rm -f "$REPORT"' EXIT

EXISTING=''
OLD_IFS=$IFS
IFS='
'
for f in $TS_FILES; do
  if [ -f "$f" ]; then
    EXISTING="${EXISTING}${f}
"
  fi
done
IFS=$OLD_IFS

# One build-info file per worktree (node_modules is shared between worktrees, so not there).
ROOT_KEY=$(printf '%s' "$ROOT" | cksum | cut -d' ' -f1)
BUILDINFO="/tmp/kids-app-tsc-${ROOT_KEY}.tsbuildinfo"

# Run under the shared lock if flock exists; otherwise run directly.
run_locked() {
  if command -v flock >/dev/null 2>&1; then
    WAIT=$(( DEADLINE - $(date +%s) ))
    [ "$WAIT" -ge 1 ] || WAIT=1
    flock -E 75 -w "$WAIT" "$LOCK" "$@"
  else
    "$@"
  fi
}

STATUS=0
{
  echo "Changed TypeScript files on this branch:"
  printf '%s\n' "$TS_FILES"
  echo
  echo "+ tsc -p tsconfig.json --noEmit --incremental"
} >"$REPORT"
run_locked tsc -p tsconfig.json --noEmit --incremental --tsBuildInfoFile "$BUILDINFO" >>"$REPORT" 2>&1
RC=$?
# 75 = flock gave up waiting for the lock: do not block the turn because the box is busy.
[ "$RC" -ne 75 ] || exit 0
[ "$RC" -eq 0 ] || STATUS=1

if [ -n "$EXISTING" ]; then
  echo "+ vitest related --run <changed files> (maxForks=2)" >>"$REPORT"
  OLD_IFS=$IFS
  IFS='
'
  set -f
  # shellcheck disable=SC2086
  set -- $EXISTING
  set +f
  IFS=$OLD_IFS
  run_locked vitest related --run --poolOptions.forks.minForks=1 --poolOptions.forks.maxForks=2 "$@" >>"$REPORT" 2>&1
  RC=$?
  [ "$RC" -ne 75 ] || exit 0
  [ "$RC" -eq 0 ] || STATUS=1
fi

if [ "$STATUS" -ne 0 ]; then
  cat "$REPORT" >&2
  exit 2
fi
rm -f "$COUNTER"
exit 0

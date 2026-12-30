#!/usr/bin/env bash
# ── deck-setup.sh — Lead-Reach agent fleet bootstrap ──────────────────────
# Creates the 'leadreach' agent-deck profile and launches the standard
# platform sessions on this repo. Only launches harnesses that actually
# exist on PATH (claude, codex, gemini, opencode); the `shell` session is
# always created.
#
# Usage:
#   scripts/deck-setup.sh              # create profile + launch sessions
#   scripts/deck-setup.sh --status     # show session status afterwards
#   scripts/deck-setup.sh --web        # start the browser UI after setup
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DECK="$DIR/scripts/agent-deck"
REPO="$DIR"
PROFILE="leadreach"

"$DECK" profile create "$PROFILE" >/dev/null 2>&1 || true   # idempotent

launch() { # harness-name, command...
    local name="$1"; shift
    if command -v "$1" >/dev/null 2>&1; then
        echo "  launching session: $name ($1)"
        "$DECK" -p "$PROFILE" launch "$REPO" -c "$*" --group platform >/dev/null 2>&1 || true
    else
        echo "  skipping: $name ($1 not on PATH)"
    fi
}

echo "== Lead-Reach agent deck (profile: $PROFILE) =="
echo "  launching session: shell (always)"
"$DECK" -p "$PROFILE" launch "$REPO" -c shell --group platform >/dev/null 2>&1 || true
launch claude   claude
launch codex    codex
launch gemini   gemini
launch opencode opencode

echo ""
echo "Sessions:"
"$DECK" -p "$PROFILE" ls || true

if [ "${1:-}" = "--web" ]; then
    echo ""
    echo "Starting web UI (binds 127.0.0.1:8420 by default)..."
    exec "$DECK" -p "$PROFILE" web
elif [ "${1:-}" = "--status" ]; then
    "$DECK" -p "$PROFILE" status || true
else
    echo ""
    echo "Next:"
    echo "  scripts/agent-deck -p $PROFILE            # open the deck TUI"
    echo "  scripts/agent-deck -p $PROFILE web        # browser UI"
    echo "  scripts/agent-deck -p $PROFILE session send <id> \"task\""
fi

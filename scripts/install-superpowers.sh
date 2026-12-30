#!/usr/bin/env bash
# ── install-superpowers.sh ────────────────────────────────────────────────
# Installs the two vendored "superpower" binaries into <repo>/vendor/local/bin:
#
#   • blood-browser  (release binary, ~26 MB) — headless browser written from
#     scratch in Blood: HTML, Markdown, screenshots, Playwright/Puppeteer/
#     Selenium bridge and MCP in one file, no Chromium.
#     Upstream: https://github.com/context-dot-dev/blood-browser (MIT)
#     Requires: Linux x86-64 with AVX2 (or Arm64 with Armv8.2 dot-product),
#     glibc >= 2.28; or Apple silicon.
#
#   • agent-deck  (release binary, Go) — terminal session manager for AI
#     coding agents (Claude, Codex, Gemini, OpenCode, ... in tmux).
#     Upstream: https://github.com/asheshgoplani/agent-deck (MIT)
#     Requires tmux — a static tmux 3.8a is downloaded when no tmux exists
#     (hosts without root).
#
# Binaries are NOT committed to git (vendor/local/ is gitignored); every
# checkout runs this once. Sources are committed at vendor/{blood-browser,agent-deck}.
#
# Usage: scripts/install-superpowers.sh
# Env:   AGENT_DECK_VERSION=v1.16.48  (pinned default; latest lookup needs GitHub API)
#        TMUX_VERSION=v3.8a          (static build tag from tmux/tmux-builds)
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PREFIX="$DIR/vendor/local"
BIN="$PREFIX/bin"
mkdir -p "$BIN"

echo "== Lead-Reach superpowers installer =="
echo "   prefix: $PREFIX"

# ── 1. Blood Browser ──────────────────────────────────────────────────────
if [ -x "$BIN/blood-browser" ] && "$BIN/blood-browser" version >/dev/null 2>&1; then
    echo "[1/3] blood-browser already installed: $("$BIN/blood-browser" version)"
else
    echo "[1/3] installing blood-browser from vendored installer..."
    "$DIR/vendor/blood-browser/install.sh" install --prefix "$PREFIX"
fi

# ── 2. Agent Deck ─────────────────────────────────────────────────────────
if [ -x "$BIN/agent-deck" ] && "$BIN/agent-deck" version >/dev/null 2>&1; then
    echo "[2/3] agent-deck already installed: $("$BIN/agent-deck" version | head -1)"
else
    AGENT_DECK_VERSION="${AGENT_DECK_VERSION:-v1.16.48}"
    echo "[2/3] installing agent-deck $AGENT_DECK_VERSION from vendored installer..."
    "$DIR/vendor/agent-deck/install.sh" --dir "$BIN" --version "$AGENT_DECK_VERSION" --non-interactive || {
        echo "      pinned install failed; trying latest..."
        "$DIR/vendor/agent-deck/install.sh" --dir "$BIN" --non-interactive
    }
fi

# ── 3. tmux (static, only if missing) ─────────────────────────────────────
if command -v tmux >/dev/null 2>&1; then
    echo "[3/3] tmux already available: $(tmux -V)"
elif [ -x "$BIN/tmux" ] && "$BIN/tmux" -V >/dev/null 2>&1; then
    echo "[3/3] vendored static tmux already present: $("$BIN/tmux" -V)"
else
    TMUX_VERSION="${TMUX_VERSION:-v3.8a}"
    echo "[3/3] downloading static tmux $TMUX_VERSION (tmux/tmux-builds)..."
    TMP="$(mktemp -d)"
    trap 'rm -rf "$TMP"' EXIT
    curl -fsSL -o "$TMP/tmux.tar.gz" \
        "https://github.com/tmux/tmux-builds/releases/download/${TMUX_VERSION}/tmux-${TMUX_VERSION#v}-linux-x86_64.tar.gz"
    tar xzf "$TMP/tmux.tar.gz" -C "$BIN"
    chmod +x "$BIN/tmux"
    "$BIN/tmux" -V
fi

# ── Verify ────────────────────────────────────────────────────────────────
echo ""
echo "== Verify =="
"$BIN/blood-browser" version
"$BIN/agent-deck" version | head -1
echo ""
echo "Done. Use the wrappers:"
echo "  scripts/blood html example.com"
echo "  scripts/agent-deck launch . -c shell"

#!/bin/bash
# LeadReach — Wiki Publisher
# ============================
# Publishes docs/wiki/*.md to the repository's GitHub wiki.
#
# WHY A SCRIPT: GitHub wikis are a separate git repository
# (https://github.com/<owner>/<repo>.wiki.git) that CANNOT be initialized
# programmatically — it only comes into existence after the first page is
# saved in the web UI. Once it exists, this script is the only publishing
# path you need: it clones the wiki fresh, syncs every page from
# docs/wiki/, commits, and pushes. No-op when nothing changed.
#
# Usage:   bash scripts/sync-wiki.sh
# Env:     GITHUB_TOKEN in .env or environment (repo scope required)
# Exit:    0 = pushed or already in sync
#          1 = wiki not yet initialized (open the wiki tab and save any
#              first page in the web UI, then re-run)
#          2 = other failure (credentials, network)

set -u
cd "$(dirname "$0")/.."

WIKI_SRC="docs/wiki"
WIKI_REMOTE="https://github.com/getleads-humain/Lead-Reach.wiki.git"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# ── Credentials ──────────────────────────────────────────────────
TOKEN="${GITHUB_TOKEN:-}"
if [ -z "$TOKEN" ] && [ -f .env ]; then
  TOKEN=$(grep -E '^GITHUB_TOKEN=' .env 2>/dev/null | head -1 | cut -d= -f2- | tr -d '"' | tr -d "'" | tr -d ' ')
fi
if [ -z "$TOKEN" ]; then
  echo "[sync-wiki] ERROR: no GITHUB_TOKEN (set it in .env)" >&2
  exit 2
fi
AUTH_REMOTE="https://x-access-token:${TOKEN}@github.com/getleads-humain/Lead-Reach.wiki.git"

# ── Is the wiki initialized? ─────────────────────────────────────
if ! git ls-remote "$AUTH_REMOTE" >/dev/null 2>&1; then
  echo "[sync-wiki] wiki git repo does not exist yet (not initialized)."
  echo "[sync-wiki] ACTION: open the wiki tab in the web UI and save any"
  echo "[sync-wiki] first page, then re-run this script."
  exit 1
fi

# ── Clone + sync ─────────────────────────────────────────────────
git clone -q "$AUTH_REMOTE" "$WORK/wiki" || { echo "[sync-wiki] clone failed" >&2; exit 2; }
cd "$WORK/wiki"

git config user.name  "LeadReach Platform"
git config user.email "noreply@leadreach.ai"

cp "$OLDPWD/$WIKI_SRC"/*.md .
# Drop pages deleted from the source (never _Sidebar/_Footer unless deleted there too)
for f in *.md; do
  [ -f "$OLDPWD/$WIKI_SRC/$f" ] || { echo "[sync-wiki] removing page no longer in source: $f"; rm -f "$f"; }
done

if git diff --quiet 2>/dev/null && [ -z "$(git status --porcelain)" ]; then
  echo "[sync-wiki] already in sync (no changes)."
  exit 0
fi

git add -A
git commit -qm "wiki: sync from docs/wiki ($(date -u +%Y-%m-%dT%H:%M:%SZ))"
if git push -q origin HEAD; then
  echo "[sync-wiki] published:"
  git show --stat --oneline HEAD | tail -n +2
  exit 0
fi
echo "[sync-wiki] push FAILED" >&2
exit 2

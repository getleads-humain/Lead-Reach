#!/bin/bash
# Assemble the ZCode Sites deploy stage for LeadReach AI.
#
# Stage layout (root becomes /app in the cloud):
#   server.js / package.json / .next/ / node_modules/ / public/  — Next standalone
#   knowledge/ .knowledge-steward/ agents/ data/                — runtime cwd sources (knowledge base)
#   db/custom.db                                                 — SQLite seed
#   start.sh                                                      — from scripts/site-start.sh
#
# Requires a fresh production build (node scripts/spawn-build.js) first.
set -euo pipefail
ROOT="/home/z/my-project"
STAGE="$ROOT/.zcode-site/stage"

if [ ! -f "$ROOT/.next/standalone/server.js" ]; then
  echo "ERROR: .next/standalone/server.js missing — run the production build first" >&2
  exit 1
fi

rm -rf "$STAGE"
mkdir -p "$STAGE"

# 1. Next.js standalone essentials (build output + traced node_modules)
cp -r "$ROOT/.next/standalone/." "$STAGE/"

# 1b. Prune traced artifacts the runtime never loads. Turbopack's file
#     tracing pulls vendor/, lib/, src/, upload/, docs/, data/, knowledge/
#     etc. into standalone whenever server code references them; the
#     deployed server reads none of them (verified live). Whitelist keeps
#     the package ~95MB instead of ~200MB+.
find "$STAGE" -mindepth 1 -maxdepth 1 \
  ! -name 'server.js' ! -name 'package.json' \
  ! -name '.next' ! -name 'node_modules' ! -name 'public' \
  -exec rm -rf {} +

# 2. Runtime filesystem sources the knowledge base reads from process.cwd()
cp -r "$ROOT/knowledge" "$STAGE/knowledge"
cp -r "$ROOT/.knowledge-steward" "$STAGE/.knowledge-steward"
cp -r "$ROOT/agents" "$STAGE/agents"
cp -r "$ROOT/data" "$STAGE/data"

# 3. SQLite seed database
mkdir -p "$STAGE/db"
cp "$ROOT/db/custom.db" "$STAGE/db/custom.db"

# 4. Cloud start script
cp "$ROOT/scripts/site-start.sh" "$STAGE/start.sh"
chmod +x "$STAGE/start.sh"

echo "Stage assembled:"
du -sh "$STAGE"
find "$STAGE" -type f | wc -l | xargs echo "files:"

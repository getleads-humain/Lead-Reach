#!/bin/bash
# LeadReach AI — cloud start script (ZCode Sites runtime)
# Runs from the stage root (=/app in the cloud). The Next.js standalone
# server boots in the foreground on 0.0.0.0:${PORT:-3000}.
set -e
cd "$(dirname "$0")"

export PORT="${PORT:-3000}"
export HOSTNAME=0.0.0.0
export NODE_ENV=production

# Public (non-secret) Supabase config — needed by server-side API routes.
# Client bundles already have these inlined at build time.
export NEXT_PUBLIC_SUPABASE_URL="https://ssaskkftdpidfwvpgdwl.supabase.co"
export NEXT_PUBLIC_SUPABASE_ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNzYXNra2Z0ZHBpZGZ3dnBnZHdsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk5OTMyOTYsImV4cCI6MjA5NTU2OTI5Nn0.9B2yYStYtOVTHAAbJn3_czl7F5laVH6rT0VXX0MVScg"

# Background loops are disabled in the cloud (single small instance).
export OPS_LOOP_ENABLED=0
export EMAIL_OPS_LOOP_ENABLED=0
export AGENTICMAIL_COMMS_LOOP_ENABLED=0

# SQLite must live on writable storage: $DATA_DIR (/data) in the cloud,
# else a local .data directory (used by the local stage check).
if [ -n "${DATA_DIR:-}" ] && [ -d "${DATA_DIR}" ]; then
  DATA_ROOT="${DATA_DIR}"
elif [ -d /data ] && [ -w /data ]; then
  DATA_ROOT=/data
else
  DATA_ROOT="$PWD/.data"
fi
mkdir -p "$DATA_ROOT"

# Seed the database on first boot of each instance.
if [ ! -f "$DATA_ROOT/custom.db" ]; then
  cp db/custom.db "$DATA_ROOT/custom.db"
fi
export DATABASE_URL="file:$DATA_ROOT/custom.db"

exec node server.js

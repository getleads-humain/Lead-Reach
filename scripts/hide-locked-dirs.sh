#!/bin/bash
# The platform's snapshot-restore re-materializes root-owned unreadable dirs
# (repos/, mini-services/scraper-service/venv) on every sandbox recycle, and
# Turbopack panics with EACCES while walking them. Rename them out of the
# walkers' sight (dot-prefixed names are skipped by the scanner). Idempotent;
# safe to run before every build.
cd "$(dirname "$0")/.." || exit 1
hide() {
  local src="$1" prefix="$2" n=0 tgt
  [ -d "$src" ] || return 0
  while [ -e "$prefix$n" ]; do n=$((n+1)); done
  tgt="$prefix$n"
  mv "$src" "$tgt" 2>/dev/null && echo "[hide-locked-dirs] $src -> $tgt"
  return 0
}
hide repos .platform-repos
hide mini-services/scraper-service/venv mini-services/scraper-service/.venv-rootlocked
exit 0

#!/bin/bash
# One release build, four file shards, two workers per shard. Preserve test
# failures (exit 1) but never aggregate incomplete or stale shards.
set -eu
cd "$(dirname "$0")/../.."
d=${1:-out/262-full}
mkdir -p "$d"
python3 -c 'import sys; sys.path.insert(0,"tests/test262"); import run; run.prepare()'
export d
seq 0 3 | xargs -P4 -n1 bash -ec '
    f="$d/shard-$1.json"
    if test -e "$f"; then echo "Use a fresh output directory" >&2; exit 2; fi
    python3 tests/test262/run.py --no-build --full --shard "$1/4" --jobs 2 --report "$f" >"$d/$1.log" || test "$?" = 1
    test -s "$f"
' _
python3 tests/test262/summary.py "$d"

#!/bin/sh
# Compares the engine's pure algorithms with Node's over generated cases.
#   tests/jsnum/run.sh [count per group] [seed] [group...]
# Builds only the files that need no JavaScript heap, so it doesn't wait for the rest of the engine.
# Each group is split into shards with their own seeds, and shards run side by side (JOBS at once).
set -eu
export TZ=${JSNUM_TZ:-UTC}
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
out="$root/out/jsnum"
if [ "${1:-}" = --shard ]; then
  g=$2; count=$3; seed=$4; f="$out/$g.$seed"
  node "$here/gen.js" "$g" "$count" "$f.cases" "$f.expected" "$seed"
  if ! "$out/jsnum" "$f.cases" "$f.actual" "${TZ:-UTC}" 2> "$f.err"; then
    echo "$g seed $seed: STOPPED"; head -3 "$f.err"; exit 1
  fi
  if cmp -s "$f.expected" "$f.actual"; then echo "$g seed $seed: $count cases, 0 differ"; rm -f "$f".*; exit 0; fi
  paste -d '|' "$f.cases" "$f.expected" "$f.actual" | awk -F'|' '$2 != $3' > "$f.diff"
  echo "$g seed $seed: $count cases, $(wc -l < "$f.diff") differ"; head -${SHOW:-8} "$f.diff" | cut -c1-400
  exit 1
fi
count=${1:-200000}
seed=${2:-1}
if [ $# -gt 2 ]; then shift 2; groups=$*; else groups="num parse math big date zone json"; fi
shards=${SHARDS:-2}
rm -rf "$out"
mkdir -p "$out/pkg"
cp "$here"/*.blood "$out/pkg/"
for f in num num_math num_pow num_sum bigint date date_parse json; do cp "$root/pkg/engine/js/$f.blood" "$out/pkg/"; done
printf 'Workspace { members: ["."], toolchain: "0.0.21" }\n' > "$out/pkg/workspace.blood"
(cd "$out/pkg" && blood build jsnum.main -o "$out/jsnum")
if [ "$groups" = bench ]; then exec "$out/jsnum" bench; fi
for g in $groups; do
  i=0
  while [ $i -lt "$shards" ]; do echo "$g $((count / shards)) $((seed * 1000 + i))"; i=$((i + 1)); done
done | xargs -P "${JOBS:-6}" -L 1 "$here/run.sh" --shard

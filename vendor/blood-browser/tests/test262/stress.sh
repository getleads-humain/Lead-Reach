#!/bin/bash
# Change the default even for runtimes created deep inside Page tests.
set -eu
cd "$(dirname "$0")/../.."
file=pkg/engine/js/runtime.blood
grep -q 'pub gc_stress: bool = false' "$file"
trap 'sed -i "s/pub gc_stress: bool = true/pub gc_stress: bool = false/" "$file"' EXIT
sed -i 's/pub gc_stress: bool = false/pub gc_stress: bool = true/' "$file"
status=0
timeout 420 blood test pkg/engine --timeout 90 || status=1
timeout 420 tests/test262/run.py --full language built-ins/Array --shard 0/100 --report out/gc.json || status=1
exit "$status"

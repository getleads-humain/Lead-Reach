#!/bin/bash
# The fastest release build: ThinLTO, optimized for what an instrumented build does on public pages.
#   bench/pgo/build.sh OUT [PROFILE]     with PROFILE, an earlier OUT.profdata, only the last step
# Two builds of 3 to 4 minutes and 12 GB each, one after the other: never two at once on 16 GB.
set -euo pipefail
cd "$(dirname "$0")/../.."
out=$(realpath -m "$1"); profile=${2:-}
# The wrapper puts the functions that ordinary use calls next to each other (tools/order).
export ORDER_CLANG=${BLOOD_CC:-clang} BLOOD_CC=$PWD/tools/order/clang BLOOD_DIRECT_LD=0 BLOOD_LTO=thin BLOOD_QUERY_V2_COLD=1
export BLOOD_THREADS=${BLOOD_THREADS:-$(nproc)} BLOOD_JOBS=${BLOOD_JOBS:-$(nproc)}
merge=${LLVM_PROFDATA:-$(command -v "llvm-profdata-$("$BLOOD_CC" -dumpversion | cut -d. -f1)" || command -v llvm-profdata)}
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
build() { BLOOD_DB=$(mktemp -d -p "$tmp") timeout "${BUILD_LIMIT:-1200}" blood build pkg/app --release -o "$1"; }
if [[ -z $profile ]]; then
  mkdir "$tmp/raw"
  BLOOD_PGO_GENERATE=$tmp/raw build "$tmp/instrumented"
  for _ in 1 2; do LLVM_PROFILE_FILE=$tmp/raw/%8m.profraw timeout 600 node bench/pgo/train.mjs "$tmp/instrumented"; done
  profile=$out.profdata
  "$merge" merge -o "$profile" "$tmp/raw"
fi
BLOOD_PGO_USE=$(realpath "$profile") build "$out"

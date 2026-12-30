#!/bin/bash
set -eu
cd "$(dirname "$0")"
export BB_LAB=$(realpath -m "${BB_LAB:-$HOME/.cache/bb-lab}")
legacy=${BB_APPS_SVELTE4_LAB:-}
if [[ -n $legacy ]]; then
  legacy=$(realpath -m "$legacy")
  case "$BB_LAB/" in "$legacy/"*) echo "tests/apps/build.sh: BB_APPS_SVELTE4_LAB must be a separate trusted lab, not BB_LAB or its parent" >&2; exit 2;; esac
  case "$legacy/" in "$BB_LAB/"*) echo "tests/apps/build.sh: BB_APPS_SVELTE4_LAB must be a separate trusted lab, not inside BB_LAB" >&2; exit 2;; esac
  export BB_APPS_SVELTE4_LAB="$legacy"
fi
reuse=${1:-}
if [[ $reuse != --reuse ]]; then
  ../corpus/apps/build.sh
fi
lab="$BB_LAB/script-build"
install_stamp="$lab/.installed-package-lock.json"
if [[ $reuse == --reuse ]]; then
  if [[ ! -f "$install_stamp" ]] || ! cmp -s package-lock.json "$install_stamp"; then
    echo "tests/apps/build.sh: --reuse requires a lab built with this package-lock.json; run without --reuse" >&2
    exit 2
  fi
  if [[ ! -d "$lab/node_modules" ]]; then
    echo "tests/apps/build.sh: --reuse requires installed dependencies; run without --reuse" >&2
    exit 2
  fi
else
  mkdir -p "$lab"
  rm -f "$install_stamp"
fi
# Validation above makes reuse safe; always refresh generator code afterwards.
cp package*.json build.mjs cases.mjs "$lab/"
cd "$lab"
if [[ $reuse != --reuse ]]; then
  timeout 600 npm ci --no-fund --no-audit --ignore-scripts --legacy-peer-deps
  cp package-lock.json "$install_stamp"
fi
export PARCEL_WORKERS=2 PARCEL_MAX_CONCURRENT_CALLS=2
timeout 240 node build.mjs

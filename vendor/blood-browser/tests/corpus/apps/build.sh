#!/bin/bash
set -eu
cd "$(dirname "$0")"
export BB_LAB=${BB_LAB:-"$HOME/.cache/bb-lab"}
export BB_LAB=$(realpath -m "$BB_LAB")
mkdir -p "$BB_LAB/build"
cp package*.json build.mjs "$BB_LAB/build/"
cd "$BB_LAB/build"
if [[ ${1:-} != --reuse ]]; then
  timeout 600 npm ci --no-fund --no-audit --ignore-scripts --legacy-peer-deps
fi
export NEXT_TELEMETRY_DISABLED=1 NUXT_TELEMETRY_DISABLED=1 ASTRO_TELEMETRY_DISABLED=1
timeout 500 node build.mjs

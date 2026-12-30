#!/bin/bash
set -eu
cd "$(dirname "$0")/../.."
d=out/jsparse
mkdir -p "$d"
cd "$d"
timeout 120 npm install --ignore-scripts --no-audit --no-fund --no-save \
  react@18.3.1 vue@3.5.13 jquery@3.7.1 lodash@4.17.21 three@0.170.0 \
  d3@7.9.0 typescript@5.7.3 acorn@8.15.0

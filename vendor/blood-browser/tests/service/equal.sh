#!/bin/bash
# Keep workers on loopback.
set -euo pipefail
cd "$(dirname "$0")/../.."
[[ $# -ge 3 && ( $1 == --generated || $1 == --static ) ]] || exit 2
exec timeout 3600 node tests/service/equal.mjs "$@" 3>&1

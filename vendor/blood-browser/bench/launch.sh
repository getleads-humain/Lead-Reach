#!/bin/bash
# From start to picture, memory and processor time for one small page, in Blood Browser,
# headless Chromium and Chrome with a window (under Xvfb). bench/setup.sh --speed first.
set -euo pipefail
cd "$(dirname "$0")/.."
export TZ=UTC LC_ALL=C.UTF-8
case "${1:---run}" in
  --smoke|--run) ;;
  *) echo 'usage: bench/launch.sh [--smoke|--run]' >&2; exit 2;;
esac
test -x out/blood-browser || { echo 'Run bench/setup.sh --speed first';exit 2; }
command -v Xvfb >/dev/null || { echo 'Needs Xvfb: sudo apt-get install xvfb';exit 2; }
exec 9>out/bench.lock
flock -n 9 || exit 2
export BB_RESULT_DIR="$PWD/out/launch-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir "$BB_RESULT_DIR"
echo "$BB_RESULT_DIR"
if [[ ${1:-} != --smoke ]]; then timeout 600 node bench/accept.mjs idle;fi
exec timeout 1200 sudo -n systemd-run --quiet --pipe --collect --wait --uid="$(id -u)" \
  --working-directory="$PWD" --setenv=PATH="$PATH" --setenv=TZ=UTC --setenv=BB_RESULT_DIR="$BB_RESULT_DIR" \
  -p PrivateNetwork=yes -p PrivateTmp=yes -p Delegate=yes -p RuntimeMaxSec=1150 -p TimeoutStopSec=3 \
  /bin/bash bench/launch/isolated.sh "${1:---run}"

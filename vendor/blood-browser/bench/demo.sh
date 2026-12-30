#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH" TZ=UTC LC_ALL=C.UTF-8
case "${1:---run}" in
  --smoke|--run) ;;
  *) echo 'usage: bench/demo.sh [--smoke|--run]' >&2; exit 2;;
esac
test -x out/blood-browser || { echo 'Run bench/setup.sh --speed first';exit 2; }
exec 9>out/bench.lock
flock -n 9 || exit 2
if ! command -v go >/dev/null; then
  timeout 450 sudo -n env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends golang-go
fi
timeout 850 bench/demo/deps.sh
export BB_RESULT_DIR="$PWD/out/demo-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir "$BB_RESULT_DIR"
echo "$BB_RESULT_DIR"
if [[ ${1:-} != --smoke ]]; then timeout 600 node bench/accept.mjs idle;fi
remain=2170
if [[ -n ${BB_END:-} ]]; then
  remain=$((BB_END-$(date +%s)))
  (( remain>60 )) || exit 124
fi
exec timeout 2200 sudo -n systemd-run --quiet --pipe --collect --wait --uid="$(id -u)" \
  --working-directory="$PWD" --setenv=PATH="$PATH" --setenv=TZ=UTC \
  --setenv=BB_RESULT_DIR="$BB_RESULT_DIR" --setenv=BB_DEMO_ENGINES="${BB_DEMO_ENGINES:-blood,shell,chrome}" --setenv=BB_BIN="${BB_BIN:-out/blood-browser}" \
  -p PrivateNetwork=yes -p PrivateTmp=yes -p Delegate=yes -p RuntimeMaxSec="$remain" -p TimeoutStopSec=3 \
  /bin/bash bench/demo/isolated.sh "${1:---run}"

#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH"
case "${1:-}" in
  --quick) limit=119 ;;
  --profile|--ab) limit=1200 ;;
  --webdriver|--check-webdriver|--cdp|--check-cdp|--audit|--verify|--stress) limit=1900 ;;
  ""|--full|--latency|--throughput|--service-load|--manuals|--pilot) limit=21600 ;;
  *) echo 'usage: bench/run.sh [--quick|--full|--latency|--throughput|--service-load|--manuals|--pilot|--webdriver|--check-webdriver|--cdp|--check-cdp|--profile|--audit|--verify|--stress|--ab]' >&2; exit 2 ;;
esac
test -x out/blood-browser || { echo 'Run bench/setup.sh first' >&2; exit 1; }
# systemd creates a loopback-only netns, delegates a new cgroup, drops
# privileges and removes the entire scope (including orphans) on exit.
exec sudo -n systemd-run --quiet --pipe --collect --wait --uid="$(id -u)" \
  --working-directory="$PWD" --setenv=PATH="$PATH" --setenv=TZ=UTC \
  --setenv=BB_LAB="${BB_LAB:-$HOME/.cache/bb-lab}" \
  --setenv=BB_RESULT_DIR="${BB_RESULT_DIR:-}" \
  -p PrivateNetwork=yes -p Delegate=yes -p RuntimeMaxSec="$limit" -p TimeoutStopSec=3 \
  /bin/bash bench/isolated.sh "${1:---full}"

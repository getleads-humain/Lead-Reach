#!/bin/bash
# lab revision = current directory. Probe implementation = this checkout.
set -euo pipefail
export PATH="$HOME/.blood/bin:$PATH"
here=$(cd "$(dirname "$0")" && pwd)
case "${1:-}" in
  reductions|audit-pilot|inspect-pilot|literal) script=$here/$1.mjs;;
  *) echo 'usage: path/to/bench/probe.sh reductions|audit-pilot|inspect-pilot|literal [binary]' >&2; exit 2;;
esac
exec sudo -n systemd-run --quiet --pipe --collect --wait --uid="$(id -u)" \
  --working-directory="$PWD" --setenv=PATH="$PATH" --setenv=TZ=UTC \
  -p PrivateNetwork=yes -p Delegate=yes -p RuntimeMaxSec=850 -p TimeoutStopSec=3 \
  bash -ec 'cg=/sys/fs/cgroup$(cut -d : -f3 /proc/self/cgroup)
test "$(ls /sys/class/net)" = lo
mkdir "$cg"/{driver,blood,chrome,shell}
echo 0 >"$cg/driver/cgroup.procs"
echo "+cpu +memory" >"$cg/cgroup.subtree_control"
export BB_CGROUP="$cg"
exec node "$1" "$2"' -- "$script" "${2:-out/blood-browser}"

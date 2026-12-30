#!/bin/bash
set -euo pipefail
cg=/sys/fs/cgroup$(cut -d : -f3 /proc/self/cgroup)
test "$(ls /sys/class/net)" = lo
mkdir "$cg"/{driver,blood,chrome,shell}
echo 0 >"$cg/driver/cgroup.procs"
echo '+cpu +memory' >"$cg/cgroup.subtree_control"
export BB_CGROUP="$cg"
exec node bench/main.mjs "$1"

#!/bin/bash
set -euo pipefail
cg=/sys/fs/cgroup$(cut -d : -f3 /proc/self/cgroup)
test "$(ls /sys/class/net)" = lo
mkdir "$cg"/{driver,blood,shell,chrome}
echo 0 >"$cg/driver/cgroup.procs"
echo '+cpu +memory' >"$cg/cgroup.subtree_control"
# Chrome's window goes to a virtual screen. Xvfb stays in the driver's cgroup, outside Chrome's figures,
# as a desktop's display server would be.
Xvfb :99 -screen 0 1920x1080x24 -nolisten tcp -noreset >/dev/null 2>&1 &
for _ in $(seq 100); do [[ -S /tmp/.X11-unix/X99 ]] && break; sleep 0.05; done
test -S /tmp/.X11-unix/X99
export BB_CGROUP="$cg" DISPLAY=:99 XDG_CACHE_HOME=$(mktemp -d)
exec node bench/launch/main.mjs "$1"

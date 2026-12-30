#!/bin/bash
# Sourced only by final.sh on a dedicated, disposable Noble worker.
# Online setup only; browser phases run as the invoking user in PrivateNetwork.
if [[ $(uname -m) != x86_64 ]] || ! grep -qx 'VERSION_ID="24.04"' /etc/os-release; then
  echo 'Use Ubuntu 24.04 x86-64' >&2; exit 2
fi
if [[ $EUID = 0 ]]; then echo 'Run as an ordinary user with passwordless sudo' >&2; exit 2; fi
sudo -n true
[[ -f /sys/fs/cgroup/cgroup.controllers ]] || { echo 'cgroup v2 required' >&2; exit 2; }
# Prefer an operational test of delegation and memory.peak reset to guessing by OS release.
timeout 35 sudo -n systemd-run --quiet --pipe --collect --wait --uid="$(id -u)" \
  -p PrivateNetwork=yes -p Delegate=yes -p RuntimeMaxSec=25 /bin/bash -ec '
  test "$(ls /sys/class/net)" = lo
  unshare -Ur true || { echo "Sandboxed headless shell requires user namespaces" >&2; exit 2; }
  cd /sys/fs/cgroup$(cut -d : -f3 /proc/self/cgroup)
  mkdir harness empty; echo 0 > harness/cgroup.procs
  echo "+cpu +memory" >cgroup.subtree_control
  echo 0 >empty/memory.peak
  grep -q usage_usec empty/cpu.stat
  test -w empty/cgroup.kill
  grep -q ^Pss: /proc/self/smaps_rollup'
packages=(time openssl ca-certificates curl git clang-18 lld-18 libc6-dev python3 unzip xz-utils fontconfig fonts-liberation fonts-dejavu-core)
missing=()
for pkg in "${packages[@]}"; do
  [[ $(dpkg-query -W -f='${Status}' "$pkg" 2>/dev/null || :) = 'install ok installed' ]] || missing+=("$pkg")
done
apt_cmd=(sudo -n env DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=l apt-get -o Acquire::Retries=2 -o DPkg::Lock::Timeout=120)
cache="$HOME/.cache/bb-bench"
mkdir -p "$cache"
if [[ ${#missing[@]} -gt 0 || ! -x /opt/google/chrome/chrome || ! -f /usr/local/share/fonts/bb-lab/OK2 ]]; then
  timeout 480 "${apt_cmd[@]}" update
  if [[ ${#missing[@]} -gt 0 ]]; then
    timeout 900 "${apt_cmd[@]}" install -y --no-install-recommends "${missing[@]}"
  fi
fi
fetch() {
  local url=$1 file=$2 digest=$3
  if ! echo "$digest  $file" | sha256sum --status -c -; then
    curl -fsSL --proto '=https' --proto-redir '=https' --retry 2 --max-time 300 -o "$file.part" "$url"
    echo "$digest  $file.part" | sha256sum -c -
    mv "$file.part" "$file"
  fi
}
if [[ ! -x /opt/google/chrome/chrome ]]; then
  deb=google-chrome-stable_151.0.7922.108-1_amd64.deb
  fetch "https://dl.google.com/linux/chrome/deb/pool/main/g/google-chrome-stable/$deb" \
    "$cache/$deb" bfb6e6d345055eb481a50db423256fa2732ce010f785a56c327e213a638efdef
  timeout 900 "${apt_cmd[@]}" install -y --no-install-recommends "$cache/$deb"
fi
for browser in google-chrome /opt/google/chrome/chrome; do
  timeout 20 "$browser" --version | grep -F '151.0.7922.108' || {
    echo 'Chrome version mismatch; refusing to replace an installed browser' >&2; exit 2;
  }
done
if [[ $(node -v 2>/dev/null || :) != v24.22.1 ]] || ! command -v npm >/dev/null; then
  # Pinned runtime + npm packages. Extract only in the user cache;
  # dependency install scripts never participate in bootstrapping Node.
  dir="$cache/runtime-24.22.1"
  mkdir -p "$dir"/{bin,npm}
  for part in node-linux-x64-24.22.1 npm-11.19.1; do
    if [[ $part == npm-* ]]; then
      digest=9f58bff01604cb1b14008fef14dceb14d836a49225e45c6c2e37de3be3e707f0
    else
      digest=ca7d16d263263ffaa9e8133de2cc138152afb8177f984df31bb255492513d8c8
    fi
    fetch "https://registry.npmjs.org/${part%-*}/-/$part.tgz" "$cache/$part.tgz" "$digest"
  done
  tar xzf "$cache/node-linux-x64-24.22.1.tgz" --strip-components=1 -C "$dir" package/bin/node
  tar xzf "$cache/npm-11.19.1.tgz" --strip-components=1 -C "$dir/npm"
  ln -sfn ../npm/bin/npm-cli.js "$dir/bin/npm"
  export PATH="$dir/bin:$PATH"
fi
node -v
export BLOOD_CC=/usr/bin/clang-18

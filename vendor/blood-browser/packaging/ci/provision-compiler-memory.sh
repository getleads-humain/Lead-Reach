#!/usr/bin/env bash
# Provision enough Linux memory for a compiler build.
set -euo pipefail
minimum_kb=$((20 * 1024 * 1024))
memory_kb() { awk '/^(MemTotal|SwapTotal):/ { n += $2 } END { print n + 0 }' /proc/meminfo; }

if (( $(memory_kb) >= minimum_kb )); then free -h; exit 0; fi

best= free_kb=0
for dir in / /mnt; do
  kb=$(df -Pk "$dir" 2>/dev/null | awk 'NR == 2 { print $4 }') || continue
  if [[ -n $kb ]] && (( kb > free_kb )); then best=$dir free_kb=$kb; fi
done
size_gib=$(( free_kb / 1048576 - 8 ))
(( size_gib > 24 )) && size_gib=24
if (( size_gib < 2 )); then echo '::error::too little disk for compiler swap'; exit 1; fi

# Use the selected filesystem and a private mktemp path, rather than a predictable shared swap filename.
file=$(sudo mktemp "${best%/}/blood-swap.XXXXXXXX")
retry_with_dd() {
  echo '::warning::fallocate swap failed; retrying with a fully allocated file'
  sudo dd if=/dev/zero of="$file" bs=1M count=$(( size_gib * 1024 )) status=none || return
  sudo chmod 600 "$file" || return
  sudo mkswap "$file" >/dev/null || return
  sudo swapon "$file"
}
enable_swap() {
  sudo fallocate -l "${size_gib}G" "$file" &&
    sudo chmod 600 "$file" &&
    sudo mkswap "$file" >/dev/null &&
    sudo swapon "$file"
}
if ! enable_swap; then
  retry_with_dd
fi
free -h
have_kb=$(memory_kb)
if (( have_kb < minimum_kb )); then
  echo "::error::memory and swap together are $((have_kb / 1024 / 1024)) GiB, below the 20 GiB required for this build"
  exit 1
fi

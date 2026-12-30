#!/bin/sh
# Optional system setup, Ubuntu 22.04 only. Inspect before running as root.
set -eu
grep -qx 'VERSION_CODENAME=jammy' /etc/os-release || { echo "Expected Ubuntu Jammy" >&2; exit 1; }
key=$(mktemp)
trap 'rm -f "$key"' EXIT
curl --max-time 60 -fsSL https://apt.llvm.org/llvm-snapshot.gpg.key -o "$key"
echo "8b2a587ffd672c4687e7581dad4b2f6c1bb2ad6b480cd9771ba2ff48e0b8c75d  $key" | sha256sum -c -
install -m 644 "$key" /usr/share/keyrings/llvm.asc
echo 'deb [signed-by=/usr/share/keyrings/llvm.asc] https://apt.llvm.org/jammy/ llvm-toolchain-jammy-18 main' >/etc/apt/sources.list.d/llvm.list
apt-get update
apt-get install -y clang-18 lld-18

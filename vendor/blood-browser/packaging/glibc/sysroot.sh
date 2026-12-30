#!/bin/sh
# A glibc 2.28 sysroot from Debian 10 for linking a Linux program that runs on older systems
# (Ubuntu 20.04+, Debian 10+, RHEL/Rocky/Alma 8+, Amazon Linux 2023):
#
#   packaging/glibc/sysroot.sh x64|arm64 DIR
#
# Only the link changes: the compiler output is the same, and libc's string and memory functions
# come from the system the program runs on, as before. The packages are checked against SHA-256s
# taken from Debian's signed archive, so the download needs no trust beyond this file.
set -eu
test $# -eq 2 || { sed -n '4,5p' "$0" >&2; exit 2; }
case $1 in
    x64) arch=amd64 triple=x86_64-linux-gnu
        sums='0ee0f0bfcd7b59ffda1dbc76ef58fa79512913204f2a336206467bfbf45bc69f  libc6_2.28-10+deb10u1_amd64.deb
76b8413920d91a9a4289f99839933d0d30095e0ec12b05bb4f1a7f27e5ef4a55  libc6-dev_2.28-10+deb10u1_amd64.deb
c512f30f5abe413464b79ed23b54958df8cc104446c3ae93d83d28e23728a571  linux-libc-dev_4.19.249-2_amd64.deb
a52d5216858c7185bc245e52ad95a6ad515d087bc25e8556df06c5626b41a837  libgcc-8-dev_8.3.0-6_amd64.deb
b1bb7611f3372732889d502cb1d09fe572b5fbb5288a4a8b1ed0363fecc3555a  libgcc1_8.3.0-6_amd64.deb' ;;
    arm64) arch=arm64 triple=aarch64-linux-gnu
        sums='09f5e92b1527cdc06b757499bb4d97ddf1b064fc3d163f978e5de18b131cd330  libc6_2.28-10+deb10u1_arm64.deb
04097716018288cef8b82339faa1a9847838b89f39574b5b169f4657da8bf269  libc6-dev_2.28-10+deb10u1_arm64.deb
e9a92d71d62655f673433c345a03fecaa4292f93c6572b28fd3d16dcfd1cc7f6  linux-libc-dev_4.19.249-2_arm64.deb
d8385c0106d4ac559ada75b162aecb9d507a67da3ac8742eb32258f501d07c7e  libgcc-8-dev_8.3.0-6_arm64.deb
2851ac25d12958586c035de5ec4f2fc17272dec48f776dd0dd24c62f62674fd9  libgcc1_8.3.0-6_arm64.deb' ;;
    *) echo "x64 or arm64, not $1" >&2; exit 2 ;;
esac
mirror=${DEBIAN_ARCHIVE:-https://archive.debian.org/debian}
mkdir -p "$2"
root=$(cd "$2" && pwd)
test ! -e "$root/.complete-$arch" || { echo "$root"; exit 0; }
work=$(mktemp -d "${TMPDIR:-/tmp}/sysroot.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
cd "$work"
printf '%s\n' "$sums" >SHA256SUMS
while read -r _ deb; do
    case $deb in
        libc6*) dir=g/glibc ;;
        linux-libc-dev*) dir=l/linux ;;
        *) dir=g/gcc-8 ;;
    esac
    curl -fsSL --retry 3 --max-time 300 -o "$deb" "$mirror/pool/main/$dir/$deb"
done <SHA256SUMS
if command -v sha256sum >/dev/null; then sha256sum -c --quiet SHA256SUMS; else shasum -a 256 -c --quiet SHA256SUMS; fi
while read -r _ deb; do
    mkdir x && (cd x && ar x "../$deb")
    tar -xf x/data.tar.* -C "$root"
    rm -rf x
done <SHA256SUMS
# Absolute symbolic links point into the host; make them relative to the sysroot.
find "$root" -type l | while read -r link; do
    target=$(readlink "$link")
    case $target in /*) ln -sfn "$root$target" "$link" ;; esac
done
# Debian puts crt files and libraries under the multiarch triple, where Clang finds them with --sysroot.
test -e "$root/usr/lib/$triple/crt1.o" && test -e "$root/lib/$triple/libc.so.6" || { echo "incomplete sysroot" >&2; exit 1; }
touch "$root/.complete-$arch"
echo "$root"

#!/usr/bin/env bash
# Build native Windows x64 Blood Browser from Blood's emitted MSVC-targeted IR.
# Usage: packaging/windows/build-x64.sh IR_DIR OUT_EXE
set -euo pipefail
ir=${1:?IR directory}; out=$(realpath -m "${2:?output .exe}")
[ -d "$ir" ] && [ -f "$ir/MANIFEST.txt" ] || { echo "missing IR manifest: $ir" >&2; exit 2; }
grep -qx 'target: x86_64-pc-windows-msvc' "$ir/MANIFEST.txt" || { echo "IR target is not x86_64-pc-windows-msvc" >&2; exit 2; }
root=$(cd "$(dirname "$0")/../.." && pwd)
: "${CC:=clang}"; : "${JOBS:=8}"
trip=x86_64-w64-mingw32
gcc_lib=$("$trip-gcc" -print-libgcc-file-name); gcc_dir=$(dirname "$gcc_lib")
syslib=/usr/x86_64-w64-mingw32/lib
cd "$ir"
obj=$(mktemp -d "${TMPDIR:-/tmp}/blood-win-obj.XXXXXX")
trap 'rm -rf "$obj"' EXIT
cflags=$(sed -n 's/^cflags: //p' MANIFEST.txt)
mapfile -t shards < <(sed -n 's/^\([0-9][0-9][0-9][0-9]-[^ ]*\.ll\) [0-9].*/\1/p' MANIFEST.txt)
export CC cflags obj
printf '%s\0' "${shards[@]}" | xargs -0 -r -n1 -P "$JOBS" sh -c 'set -f; exec "$CC" -c $cflags "$1" -o "$obj/$1.o"' sh
# Compile the generated native sources using their manifest flags.
flags="-O3 -fms-runtime-lib=dll --target=x86_64-pc-windows-msvc"
while IFS= read -r line; do
  case "$line" in
    'native-cflags: '*) flags=${line#native-cflags: };;
    'native-src: '*) src=${line#native-src: }; src=${src%% *}; "$CC" -c $flags "$src" -o "$obj/native-${src##*/}.o";;
  esac
done < MANIFEST.txt
"$trip-gcc" -c "$root/packaging/windows/stack-probe.S" -o "$obj/stack-probe.o"
"$trip-gcc" -O2 -c "$root/packaging/windows/roots.c" -o "$obj/roots.o"
"$trip-gcc" -c "$root/packaging/windows/fltused.c" -o "$obj/fltused.o"
# blood0.res names the compiler and its version, but it also holds the manifest that turns on UTF-8 and long paths.
# Link both files. LLD keeps the first of two equal resources, so version.res must stay before blood0.res.
version=$(sed -n 's/^pub const VERSION: str = "\([0-9]*\.[0-9]*\.[0-9]*\)"$/\1/p' "$root/pkg/app/main.blood")
IFS=. read -r major minor patch <<<"$version"
"$trip-windres" -DMAJOR="${major:?no VERSION in pkg/app/main.blood}" -DMINOR="$minor" -DPATCH="$patch" \
  -O res "$root/packaging/windows/version.rc" "$obj/version.res"
"$CC" --target=x86_64-w64-windows-gnu -fuse-ld=lld -O3 -Wl,--stack,8388608 -Wl,-Xlink=-force:multipleres -static -o "$out" \
  "$obj"/*.o "$obj/version.res" blood0.res -L"$gcc_dir" -L"$syslib" \
  -lmingw32 -lgcc -lmingwex -lsynchronization -lbcrypt -lws2_32 -lcrypt32 -lucrt -lmsvcrt -lkernel32

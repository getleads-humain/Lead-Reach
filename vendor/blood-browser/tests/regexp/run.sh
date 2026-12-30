#!/bin/sh
# Build the matcher on its own, without the rest of the JS heap or a workspace edit.
set -eu
cd "$(dirname "$0")"/../..
out="$PWD/out/regexp"
mkdir -p "$out/pkg" "$out/base"
rm -f "$out/pkg/"*.blood "$out/base/"*.blood
cp tests/regexp/*.blood pkg/engine/js/regexp.blood "$out/pkg/"
for f in compile data exec parse scan unicode; do cp "pkg/engine/js/regexp_$f.blood" "$out/pkg/"; done
cp pkg/base/*.blood "$out/base/"
printf 'Workspace { members: ["pkg", "base"], toolchain: "0.0.21" }\n' > "$out/workspace.blood"
(cd "$out" && timeout 120 blood build rxcheck.main -o "$out/check")
exec timeout 240 node tests/regexp/check.mjs "$@"

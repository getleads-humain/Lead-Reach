#!/bin/bash
# Build the release driver against main's parser and RegExp sources, without
# adding test-only host capabilities to engine or changing the workspace.
set -eu
cd "$(dirname "$0")/../.."
d=out/jsparse/driver
mkdir -p "$d"
rm -f "$d"/*.blood
cp pkg/unorm/{properties,unidata}.blood pkg/base/base.blood pkg/engine/js/{ast,lexer*,parser*,scope*,early*,regexp,regexp_{compile,data,exec,parse,scan,unicode}}.blood tests/test262/parse.blood "$d/"
echo 'Workspace { members: ["."], toolchain: "0.0.21" }' > "$d/workspace.blood"
echo 'Package { name: "parsecheck", entry: "parsecheck.main" }' > "$d/package.blood"
(cd "$d" && timeout 180 blood build parsecheck.main -o ../parse)
exec python3 tests/test262/parse.py "$@"
